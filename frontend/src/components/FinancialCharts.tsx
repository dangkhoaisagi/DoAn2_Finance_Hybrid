"use client";

import React, { useMemo, useState } from "react";
import { LiveForecastPoint, OhlcvRow, PredictionRow } from "@/types/finance";

export function fmtPrice(val: number | null | undefined, isFx = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: isFx ? 4 : 2,
    maximumFractionDigits: isFx ? 4 : 2,
  });
}

export function fmtCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  const a = Math.abs(val);
  if (a >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toFixed(0);
}

type RangeKey = "1M" | "3M" | "6M" | "ALL";

function sliceByRange<T>(arr: T[], range: RangeKey): T[] {
  if (range === "1M") return arr.slice(-22);
  if (range === "3M") return arr.slice(-66);
  if (range === "6M") return arr.slice(-132);
  return arr;
}

/** Chọn chỉ số mốc trục X cách đều, không trùng lặp */
function pickTicks(len: number, count = 6): number[] {
  if (len <= 0) return [];
  const c = Math.min(count, len);
  const out: number[] = [];
  for (let k = 0; k < c; k++) {
    out.push(Math.round((k * (len - 1)) / Math.max(1, c - 1)));
  }
  return Array.from(new Set(out));
}

/** Neo chữ thông minh: mốc đầu căn trái, mốc cuối căn phải → không bị cắt chữ ở mép */
function anchorFor(pos: number, total: number): "start" | "middle" | "end" {
  if (total <= 1) return "middle";
  if (pos === 0) return "start";
  if (pos === total - 1) return "end";
  return "middle";
}

function tooltipSide(ratio: number): React.CSSProperties {
  return ratio > 0.55 ? { left: "84px" } : { right: "24px" };
}

function useThemeColors(isDark: boolean) {
  return {
    grid: isDark ? "rgba(148,163,184,0.09)" : "rgba(148,163,184,0.22)",
    axis: isDark ? "#94A3B8" : "#64748B",
    actual: isDark ? "#F8FAFC" : "#0F172A",
  };
}

const TOOLTIP_CLS =
  "pointer-events-none absolute top-3 z-20 rounded-2xl border border-sky-400/30 bg-white/95 p-3.5 text-xs text-slate-800 shadow-2xl backdrop-blur-md dark:border-sky-400/35 dark:bg-obsidian-950/95 dark:text-slate-100";

function RangePills({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-white/[0.08] dark:bg-obsidian-950/90">
      {(["1M", "3M", "6M", "ALL"] as RangeKey[]).map((rk) => (
        <button
          key={rk}
          onClick={() => onChange(rk)}
          className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
            value === rk
              ? "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-sky-500/30"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          }`}
        >
          {rk === "ALL" ? "Tất cả" : rk}
        </button>
      ))}
    </div>
  );
}

export const MODEL_SERIES = [
  { key: "naive", label: "Naive Baseline", short: "Naive", color: "#94A3B8", dash: "4 4", width: 1.5 },
  { key: "prophet", label: "Prophet (Rolling)", short: "Prophet", color: "#F59E0B", dash: "6 4", width: 1.7 },
  { key: "lstm", label: "LSTM (Đơn lẻ)", short: "LSTM", color: "#A855F7", dash: "3 3", width: 1.7 },
  { key: "hybrid_tech", label: "Hybrid Kỹ thuật", short: "Hybrid Tech", color: "#22D3EE", dash: "6 3 2 3", width: 1.8 },
  { key: "hybrid_macro", label: "Hybrid + Vĩ mô", short: "Hybrid + Vĩ mô", color: "#38BDF8", dash: "", width: 2.8 },
] as const;

/* =========================================================================
 * 1. BIỂU ĐỒ ĐỐI CHIẾU DỰ BÁO TẬP TEST
 * ========================================================================= */
export function ForecastChart({
  data,
  isFx,
  isDark,
  visibleModels,
  showCi,
}: {
  data: PredictionRow[];
  isFx: boolean;
  isDark: boolean;
  visibleModels: string[];
  showCi: boolean;
}) {
  const [range, setRange] = useState<RangeKey>("ALL");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const rows = useMemo(() => sliceByRange(data, range), [data, range]);
  const c = useThemeColors(isDark);

  const W = 1000;
  const H = 385;
  const pad = { l: 76, r: 28, t: 18, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const { yMin, yMax } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    const upd = (v: number | null | undefined) => {
      if (v == null) return;
      if (v < min) min = v;
      if (v > max) max = v;
    };
    for (const r of rows) {
      upd(r.actual);
      if (showCi) {
        upd(r.ci_lower);
        upd(r.ci_upper);
      }
      for (const m of MODEL_SERIES) {
        if (visibleModels.includes(m.key)) upd(r[m.key as keyof PredictionRow] as number | null);
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { yMin: 0, yMax: 100 };
    const span = max - min || 1;
    return { yMin: min - span * 0.06, yMax: max + span * 0.06 };
  }, [rows, visibleModels, showCi]);

  const xOf = (i: number) =>
    rows.length <= 1 ? pad.l + plotW / 2 : pad.l + (i / (rows.length - 1)) * plotW;
  const yOf = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

  const buildPath = (getter: (r: PredictionRow) => number | null) => {
    let d = "";
    rows.forEach((r, i) => {
      const v = getter(r);
      if (v != null) d += `${d ? " L " : "M "}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`;
    });
    return d;
  };

  const ciPolygon = (() => {
    if (!showCi || rows.length === 0) return "";
    const upper: string[] = [];
    const lower: string[] = [];
    rows.forEach((r, i) => {
      if (r.ci_upper != null && r.ci_lower != null) {
        const x = xOf(i).toFixed(1);
        upper.push(`${x},${yOf(r.ci_upper).toFixed(1)}`);
        lower.unshift(`${x},${yOf(r.ci_lower).toFixed(1)}`);
      }
    });
    return [...upper, ...lower].join(" ");
  })();

  const yTicks = [0, 1, 2, 3, 4].map((k) => yMin + ((yMax - yMin) * k) / 4);
  const xTicks = pickTicks(rows.length, 6);
  const hovered = hoverIdx !== null && rows[hoverIdx] ? rows[hoverIdx] : null;

  return (
    <div className="relative select-none">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <RangePills value={range} onChange={setRange} />
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: c.actual }} />
            Thực tế (Actual)
          </span>
          {MODEL_SERIES.filter((m) => visibleModels.includes(m.key)).map((m) => (
            <span key={m.key} className="inline-flex items-center gap-1.5 font-semibold">
              <span className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: m.color }} />
              {m.label}
            </span>
          ))}
          {showCi && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="inline-block h-2.5 w-3.5 rounded-sm border border-sky-400/50 bg-sky-400/20" />
              CI 95%
            </span>
          )}
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const ratio = Math.max(0, Math.min(1, (relX - pad.l) / plotW));
            setHoverIdx(Math.round(ratio * Math.max(0, rows.length - 1)));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <filter id="skyGlow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#38BDF8" floodOpacity="0.4" />
            </filter>
          </defs>

          {yTicks.map((tv, idx) => (
            <g key={idx}>
              <line x1={pad.l} x2={W - pad.r} y1={yOf(tv)} y2={yOf(tv)} stroke={c.grid} />
              <text x={pad.l - 8} y={yOf(tv) + 4} textAnchor="end" fill={c.axis} fontSize="11" fontFamily="var(--font-mono), monospace">
                {fmtPrice(tv, isFx)}
              </text>
            </g>
          ))}

          {xTicks.map((idx, k) => (
            <text key={idx} x={xOf(idx)} y={H - 8} textAnchor={anchorFor(k, xTicks.length)} fill={c.axis} fontSize="11">
              {rows[idx]?.date}
            </text>
          ))}

          {showCi && ciPolygon && (
            <polygon points={ciPolygon} fill="rgba(56, 189, 248, 0.14)" stroke="rgba(56, 189, 248, 0.34)" strokeWidth={0.8} />
          )}

          <path d={buildPath((r) => r.actual)} fill="none" stroke={c.actual} strokeWidth={2.2} />

          {MODEL_SERIES.filter((m) => visibleModels.includes(m.key)).map((m) => (
            <path
              key={m.key}
              d={buildPath((r) => r[m.key as keyof PredictionRow] as number | null)}
              fill="none"
              stroke={m.color}
              strokeWidth={m.width}
              strokeDasharray={m.dash || undefined}
              filter={m.key === "hybrid_macro" ? "url(#skyGlow)" : undefined}
            />
          ))}

          {hoverIdx !== null && hovered && (
            <g>
              <line x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={pad.t} y2={H - pad.b} stroke="#38BDF8" strokeDasharray="3 3" strokeWidth={1.2} />
              {hovered.actual != null && (
                <circle cx={xOf(hoverIdx)} cy={yOf(hovered.actual)} r={4.2} fill={c.actual} stroke="#38BDF8" strokeWidth={2} />
              )}
            </g>
          )}
        </svg>

        {hovered && hoverIdx !== null && (
          <div className={TOOLTIP_CLS} style={tooltipSide(hoverIdx / Math.max(1, rows.length - 1))}>
            <div className="mb-1.5 font-mono font-bold text-sky-600 dark:text-sky-400">{hovered.date}</div>
            <div className="space-y-1 font-mono">
              <div className="flex justify-between gap-5">
                <span>Thực tế:</span>
                <span className="font-bold">{fmtPrice(hovered.actual, isFx)}</span>
              </div>
              {MODEL_SERIES.filter((m) => visibleModels.includes(m.key)).map((m) => (
                <div key={m.key} className="flex justify-between gap-5" style={{ color: m.color }}>
                  <span>{m.label}:</span>
                  <span className="font-semibold">
                    {fmtPrice(hovered[m.key as keyof PredictionRow] as number | null, isFx)}
                  </span>
                </div>
              ))}
              {showCi && (
                <div className="mt-1 border-t border-slate-200 pt-1 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  CI 95%: {fmtPrice(hovered.ci_lower, isFx)} – {fmtPrice(hovered.ci_upper, isFx)}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * 2. BIỂU ĐỒ NẾN OHLC + KHỐI LƯỢNG + RSI + MACD
 * ========================================================================= */
export function CandlestickTechChart({
  data,
  isFx,
  isDark,
  indicators,
}: {
  data: OhlcvRow[];
  isFx: boolean;
  isDark: boolean;
  indicators: string[];
}) {
  const [barsCount, setBarsCount] = useState<number>(150);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const rows = useMemo(() => data.slice(-barsCount), [data, barsCount]);
  const c = useThemeColors(isDark);

  const hasVolume = useMemo(() => rows.some((r) => (r.volume ?? 0) > 0), [rows]);

  const W = 1000;
  const padL = 76;
  const padR = 28;
  const plotW = W - padL - padR;

  const p1 = { t: 14, b: hasVolume ? 250 : 276 };
  const pv = { t: 258, b: 312 };
  const p2 = hasVolume ? { t: 340, b: 428 } : { t: 304, b: 400 };
  const p3 = hasVolume ? { t: 454, b: 540 } : { t: 426, b: 512 };
  const H = p3.b + 28;

  const { pMin, pMax, macdMax, volMax } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    let mMax = 0.0001;
    let vMax = 1;
    for (const r of rows) {
      if (r.low != null && r.low < min) min = r.low;
      if (r.high != null && r.high > max) max = r.high;
      if (indicators.includes("Bollinger Bands")) {
        if (r.bb_lower != null && r.bb_lower < min) min = r.bb_lower;
        if (r.bb_upper != null && r.bb_upper > max) max = r.bb_upper;
      }
      if (r.macd != null && Math.abs(r.macd) > mMax) mMax = Math.abs(r.macd);
      if (r.volume != null && r.volume > vMax) vMax = r.volume;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { pMin: 0, pMax: 100, macdMax: 1, volMax: 1 };
    const sp = max - min || 1;
    return { pMin: min - sp * 0.05, pMax: max + sp * 0.05, macdMax: mMax * 1.15, volMax: vMax };
  }, [rows, indicators]);

  const xOf = (i: number) => (rows.length <= 1 ? padL + plotW / 2 : padL + ((i + 0.5) / rows.length) * plotW);
  const yPrice = (v: number) => p1.t + (1 - (v - pMin) / (pMax - pMin || 1)) * (p1.b - p1.t);
  const yVol = (v: number) => pv.b - (v / (volMax || 1)) * (pv.b - pv.t);
  const yRsi = (v: number) => p2.t + (1 - v / 100) * (p2.b - p2.t);
  const yMacd = (v: number) => p3.t + (0.5 - v / (2 * macdMax)) * (p3.b - p3.t);

  const linePath = (getter: (r: OhlcvRow) => number | null, yFn: (v: number) => number) => {
    let d = "";
    rows.forEach((r, i) => {
      const v = getter(r);
      if (v != null) d += `${d ? " L " : "M "}${xOf(i).toFixed(1)} ${yFn(v).toFixed(1)}`;
    });
    return d;
  };

  const bbPoly = (() => {
    if (!indicators.includes("Bollinger Bands")) return "";
    const up: string[] = [];
    const lo: string[] = [];
    rows.forEach((r, i) => {
      if (r.bb_upper != null && r.bb_lower != null) {
        const x = xOf(i).toFixed(1);
        up.push(`${x},${yPrice(r.bb_upper).toFixed(1)}`);
        lo.unshift(`${x},${yPrice(r.bb_lower).toFixed(1)}`);
      }
    });
    return [...up, ...lo].join(" ");
  })();

  const candleW = Math.max(2, Math.min(9, (plotW / Math.max(1, rows.length)) * 0.68));
  const hovered = hoverIdx !== null && rows[hoverIdx] ? rows[hoverIdx] : null;
  const xTicks = pickTicks(rows.length, 5);

  return (
    <div className="relative select-none">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-white/[0.08] dark:bg-obsidian-950/90">
          {[80, 150, 200].map((cnt) => (
            <button
              key={cnt}
              onClick={() => setBarsCount(cnt)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                barsCount === cnt
                  ? "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-sky-500/30"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {cnt} phiên
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          {indicators.includes("SMA_20") && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="inline-block h-0.5 w-4 bg-amber-500" /> SMA 20
            </span>
          )}
          {indicators.includes("EMA_50") && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="inline-block h-0.5 w-4 bg-sky-400" /> EMA 50
            </span>
          )}
          {indicators.includes("Bollinger Bands") && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="inline-block h-2.5 w-3.5 rounded-sm border border-slate-400 bg-slate-400/20" /> Bollinger
            </span>
          )}
          {hasVolume && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-400/60" /> Khối lượng
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-0.5 w-4 bg-rose-500" /> RSI (14)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" /> MACD
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const ratio = Math.max(0, Math.min(0.999, (relX - padL) / plotW));
            setHoverIdx(Math.floor(ratio * rows.length));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 1, 2, 3, 4].map((k) => {
            const tv = pMin + ((pMax - pMin) * k) / 4;
            return (
              <g key={`p-${k}`}>
                <line x1={padL} x2={W - padR} y1={yPrice(tv)} y2={yPrice(tv)} stroke={c.grid} />
                <text x={padL - 8} y={yPrice(tv) + 4} textAnchor="end" fill={c.axis} fontSize="11" fontFamily="var(--font-mono), monospace">
                  {fmtPrice(tv, isFx)}
                </text>
              </g>
            );
          })}

          {bbPoly && <polygon points={bbPoly} fill="rgba(148,163,184,0.10)" stroke="rgba(148,163,184,0.35)" strokeDasharray="3 3" />}

          {rows.map((r, i) => {
            if (r.open == null || r.close == null || r.high == null || r.low == null) return null;
            const col = r.close >= r.open ? "#10B981" : "#E11D48";
            const x = xOf(i);
            const yTop = yPrice(Math.max(r.open, r.close));
            const yBot = yPrice(Math.min(r.open, r.close));
            return (
              <g key={i}>
                <line x1={x} x2={x} y1={yPrice(r.high)} y2={yPrice(r.low)} stroke={col} strokeWidth={1.1} />
                <rect x={x - candleW / 2} y={yTop} width={candleW} height={Math.max(1.5, yBot - yTop)} fill={col} rx={1} />
              </g>
            );
          })}

          {indicators.includes("SMA_20") && <path d={linePath((r) => r.sma20, yPrice)} fill="none" stroke="#F59E0B" strokeWidth={1.6} />}
          {indicators.includes("EMA_50") && <path d={linePath((r) => r.ema50, yPrice)} fill="none" stroke="#38BDF8" strokeWidth={1.6} />}

          {hasVolume && (
            <g>
              <text x={padL - 8} y={pv.t + 10} textAnchor="end" fill={c.axis} fontSize="10" fontFamily="var(--font-mono)">
                {fmtCompact(volMax)}
              </text>
              <text x={padL - 8} y={pv.b} textAnchor="end" fill={c.axis} fontSize="10" fontWeight="700">
                VOL
              </text>
              {rows.map((r, i) => {
                if (r.volume == null || r.open == null || r.close == null) return null;
                const up = r.close >= r.open;
                return (
                  <rect
                    key={`v-${i}`}
                    x={xOf(i) - candleW / 2}
                    y={yVol(r.volume)}
                    width={candleW}
                    height={Math.max(0.5, pv.b - yVol(r.volume))}
                    fill={up ? "#10B981" : "#E11D48"}
                    opacity={0.35}
                  />
                );
              })}
            </g>
          )}

          <text x={padL} y={p2.t - 6} fill={c.axis} fontSize="10.5" fontWeight="700">
            RSI (14)
          </text>
          {[30, 70].map((rv) => (
            <g key={rv}>
              <line x1={padL} x2={W - padR} y1={yRsi(rv)} y2={yRsi(rv)} stroke={rv === 70 ? "#E11D48" : "#10B981"} strokeDasharray="3 3" strokeOpacity={0.6} />
              <text x={padL - 8} y={yRsi(rv) + 3} textAnchor="end" fill={c.axis} fontSize="10" fontFamily="var(--font-mono)">
                {rv}
              </text>
            </g>
          ))}
          <path d={linePath((r) => r.rsi14, yRsi)} fill="none" stroke="#E11D48" strokeWidth={1.7} />

          <text x={padL} y={p3.t - 6} fill={c.axis} fontSize="10.5" fontWeight="700">
            MACD
          </text>
          <line x1={padL} x2={W - padR} y1={yMacd(0)} y2={yMacd(0)} stroke={c.grid} />
          {rows.map((r, i) => {
            if (r.macd == null) return null;
            const y0 = yMacd(0);
            const yV = yMacd(r.macd);
            return (
              <rect
                key={`m-${i}`}
                x={xOf(i) - candleW / 2}
                y={Math.min(y0, yV)}
                width={candleW}
                height={Math.max(1, Math.abs(yV - y0))}
                fill={r.macd >= 0 ? "#10B981" : "#E11D48"}
                opacity={0.85}
              />
            );
          })}

          {xTicks.map((idx, k) => (
            <text key={idx} x={xOf(idx)} y={H - 6} textAnchor={anchorFor(k, xTicks.length)} fill={c.axis} fontSize="11">
              {rows[idx]?.date}
            </text>
          ))}

          {hoverIdx !== null && (
            <line x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={p1.t} y2={p3.b} stroke="#E11D48" strokeDasharray="3 3" strokeWidth={1} />
          )}
        </svg>

        {hovered && hoverIdx !== null && (
          <div className={TOOLTIP_CLS} style={tooltipSide(hoverIdx / Math.max(1, rows.length - 1))}>
            <div className="mb-1 font-mono font-bold text-rose-600 dark:text-rose-400">{hovered.date}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[11px]">
              <span>Open: <b>{fmtPrice(hovered.open, isFx)}</b></span>
              <span>High: <b>{fmtPrice(hovered.high, isFx)}</b></span>
              <span>Low: <b>{fmtPrice(hovered.low, isFx)}</b></span>
              <span>Close: <b>{fmtPrice(hovered.close, isFx)}</b></span>
              {hasVolume && (
                <span className="col-span-2 text-slate-500 dark:text-slate-400">
                  Khối lượng: <b>{fmtCompact(hovered.volume)}</b>
                </span>
              )}
              <span className="text-rose-500">RSI(14): <b>{hovered.rsi14?.toFixed(1) ?? "—"}</b></span>
              <span className="text-emerald-500">MACD: <b>{fmtPrice(hovered.macd, isFx)}</b></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * 3. ĐƯỜNG CONG VỐN (EQUITY CURVE) — dùng chung cho Backtest & Bộ mô phỏng
 * ========================================================================= */
export interface EquityPoint {
  date: string;
  cum_strat: number | null;
  cum_bh: number | null;
}

export function EquityCurveChart({
  data,
  isDark,
  stratLabel = "Stationary Hybrid + Vĩ mô",
  bhLabel = "Buy & Hold",
  showRange = true,
}: {
  data: EquityPoint[];
  isDark: boolean;
  stratLabel?: string;
  bhLabel?: string;
  showRange?: boolean;
}) {
  const [range, setRange] = useState<RangeKey>("ALL");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const rows = useMemo(() => sliceByRange(data, range), [data, range]);
  const c = useThemeColors(isDark);

  const W = 1000;
  const H = 360;
  const pad = { l: 64, r: 28, t: 16, b: 36 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const { yMin, yMax } = useMemo(() => {
    let min = 0;
    let max = 0;
    for (const r of rows) {
      for (const v of [r.cum_strat, r.cum_bh]) {
        if (v != null) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    }
    const span = max - min || 10;
    return { yMin: min - span * 0.08, yMax: max + span * 0.08 };
  }, [rows]);

  const xOf = (i: number) => (rows.length <= 1 ? pad.l + plotW / 2 : pad.l + (i / (rows.length - 1)) * plotW);
  const yOf = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

  const pathOf = (key: "cum_strat" | "cum_bh") => {
    let d = "";
    rows.forEach((r, i) => {
      const v = r[key];
      if (v != null) d += `${d ? " L " : "M "}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`;
    });
    return d;
  };

  const stratLine = pathOf("cum_strat");
  const zeroY = yOf(0);
  const stratArea =
    stratLine && rows.length > 0
      ? `${stratLine} L ${xOf(rows.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${xOf(0).toFixed(1)} ${zeroY.toFixed(1)} Z`
      : "";

  const xTicks = pickTicks(rows.length, 6);
  const hovered = hoverIdx !== null && rows[hoverIdx] ? rows[hoverIdx] : null;
  const last = rows[rows.length - 1];
  const gradId = `crimsonArea-${React.useId().replace(/:/g, "")}`;

  return (
    <div className="relative select-none">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        {showRange ? <RangePills value={range} onChange={setRange} /> : <span />}
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-sky-600 dark:text-sky-400">
            <span className="inline-block h-0.5 w-4 bg-sky-500" /> {stratLabel}
            {last?.cum_strat != null && <span className="font-mono">({last.cum_strat >= 0 ? "+" : ""}{last.cum_strat.toFixed(2)}%)</span>}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-block h-0.5 w-4 bg-slate-400" /> {bhLabel}
            {last?.cum_bh != null && <span className="font-mono">({last.cum_bh >= 0 ? "+" : ""}{last.cum_bh.toFixed(2)}%)</span>}
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const ratio = Math.max(0, Math.min(1, (relX - pad.l) / plotW));
            setHoverIdx(Math.round(ratio * Math.max(0, rows.length - 1)));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 1, 2, 3, 4].map((k) => {
            const tv = yMin + ((yMax - yMin) * k) / 4;
            return (
              <g key={k}>
                <line x1={pad.l} x2={W - pad.r} y1={yOf(tv)} y2={yOf(tv)} stroke={c.grid} />
                <text x={pad.l - 8} y={yOf(tv) + 4} textAnchor="end" fill={c.axis} fontSize="11" fontFamily="var(--font-mono)">
                  {tv.toFixed(1)}%
                </text>
              </g>
            );
          })}

          {/* Đường hòa vốn 0% có nhãn rõ ràng */}
          <line x1={pad.l} x2={W - pad.r} y1={zeroY} y2={zeroY} stroke="#94A3B8" strokeDasharray="4 4" strokeOpacity={0.7} />
          <rect x={W - pad.r - 64} y={zeroY - 9} width={60} height={17} rx={8} fill={isDark ? "#151C2C" : "#F1F5F9"} stroke="rgba(148,163,184,0.5)" />
          <text x={W - pad.r - 34} y={zeroY + 3.5} textAnchor="middle" fill={c.axis} fontSize="10" fontWeight="700" fontFamily="var(--font-mono)">
            0% hòa vốn
          </text>

          {xTicks.map((idx, k) => (
            <text key={idx} x={xOf(idx)} y={H - 10} textAnchor={anchorFor(k, xTicks.length)} fill={c.axis} fontSize="11">
              {rows[idx]?.date}
            </text>
          ))}

          {stratArea && <path d={stratArea} fill={`url(#${gradId})`} />}
          <path d={pathOf("cum_bh")} fill="none" stroke="#94A3B8" strokeWidth={1.8} strokeDasharray="5 4" />
          <path d={stratLine} fill="none" stroke="#38BDF8" strokeWidth={2.8} />

          {hoverIdx !== null && hovered && (
            <g>
              <line x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={pad.t} y2={H - pad.b} stroke="#38BDF8" strokeDasharray="3 3" />
              {hovered.cum_strat != null && <circle cx={xOf(hoverIdx)} cy={yOf(hovered.cum_strat)} r={4} fill="#38BDF8" />}
              {hovered.cum_bh != null && <circle cx={xOf(hoverIdx)} cy={yOf(hovered.cum_bh)} r={3.5} fill="#94A3B8" />}
            </g>
          )}
        </svg>

        {hovered && hoverIdx !== null && (
          <div className={TOOLTIP_CLS} style={tooltipSide(hoverIdx / Math.max(1, rows.length - 1))}>
            <div className="mb-1 font-mono font-bold text-sky-600 dark:text-sky-400">{hovered.date}</div>
            <div className="space-y-1 font-mono">
              <div className="flex justify-between gap-4 text-sky-600 dark:text-sky-400">
                <span>{stratLabel}:</span>
                <b>{hovered.cum_strat?.toFixed(2)}%</b>
              </div>
              <div className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
                <span>{bhLabel}:</span>
                <b>{hovered.cum_bh?.toFixed(2)}%</b>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * 4. BIỂU ĐỒ LIVE FORECAST: NẾN LỊCH SỬ + QUẠT MONTE CARLO + XU HƯỚNG PROPHET
 * ========================================================================= */
export function LiveForecastChart({
  ohlcv,
  forecast,
  prophetTrend,
  isSmall,
  isDark,
}: {
  ohlcv: OhlcvRow[];
  forecast: LiveForecastPoint[];
  prophetTrend?: { date: string; trend: number }[];
  isSmall: boolean;
  isDark: boolean;
}) {
  const [histBars, setHistBars] = useState<number>(110);
  const [showTrend, setShowTrend] = useState<boolean>(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const c = useThemeColors(isDark);

  const hist = useMemo(() => ohlcv.slice(-histBars), [ohlcv, histBars]);
  const totalCount = hist.length + forecast.length;

  // Ghép trục thời gian: ngày lịch sử + ngày tương lai
  const allDates = useMemo(
    () => [...hist.map((h) => h.date), ...forecast.map((f) => f.date)],
    [hist, forecast]
  );

  const trendByDate = useMemo(() => {
    const m = new Map<string, number>();
    (prophetTrend ?? []).forEach((p) => m.set(p.date, p.trend));
    return m;
  }, [prophetTrend]);

  const W = 1000;
  const H = 400;
  const pad = { l: 76, r: 28, t: 18, b: 36 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const { yMin, yMax } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const r of hist) {
      if (r.low != null && r.low < min) min = r.low;
      if (r.high != null && r.high > max) max = r.high;
    }
    for (const f of forecast) {
      if (f.ci_lower < min) min = f.ci_lower;
      if (f.ci_upper > max) max = f.ci_upper;
    }
    if (showTrend) {
      allDates.forEach((d) => {
        const t = trendByDate.get(d);
        if (t != null) {
          if (t < min) min = t;
          if (t > max) max = t;
        }
      });
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { yMin: 0, yMax: 100 };
    const sp = max - min || 1;
    return { yMin: min - sp * 0.06, yMax: max + sp * 0.06 };
  }, [hist, forecast, showTrend, allDates, trendByDate]);

  const xOf = (idx: number) => pad.l + ((idx + 0.5) / Math.max(1, totalCount)) * plotW;
  const yOf = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

  const lastClose = hist.length > 0 ? hist[hist.length - 1].close : null;

  const ciFan = (() => {
    if (forecast.length === 0) return "";
    const up: string[] = [];
    const lo: string[] = [];
    if (lastClose != null) {
      const x0 = xOf(hist.length - 1).toFixed(1);
      const y0 = yOf(lastClose).toFixed(1);
      up.push(`${x0},${y0}`);
      lo.unshift(`${x0},${y0}`);
    }
    forecast.forEach((f, k) => {
      const x = xOf(hist.length + k).toFixed(1);
      up.push(`${x},${yOf(f.ci_upper).toFixed(1)}`);
      lo.unshift(`${x},${yOf(f.ci_lower).toFixed(1)}`);
    });
    return [...up, ...lo].join(" ");
  })();

  const fcLine = (() => {
    let d = lastClose != null ? `M ${xOf(hist.length - 1).toFixed(1)} ${yOf(lastClose).toFixed(1)}` : "";
    forecast.forEach((f, k) => {
      d += `${d ? " L " : "M "}${xOf(hist.length + k).toFixed(1)} ${yOf(f.mean).toFixed(1)}`;
    });
    return d;
  })();

  const trendLine = (() => {
    if (!showTrend) return "";
    let d = "";
    allDates.forEach((dt, i) => {
      const t = trendByDate.get(dt);
      if (t != null) d += `${d ? " L " : "M "}${xOf(i).toFixed(1)} ${yOf(t).toFixed(1)}`;
    });
    return d;
  })();

  const candleW = Math.max(2.2, Math.min(8, (plotW / Math.max(1, totalCount)) * 0.65));
  const xTicks = pickTicks(totalCount, 7);
  const ratio = hoverIdx !== null ? hoverIdx / Math.max(1, totalCount - 1) : 0;
  const fIdx = hoverIdx !== null ? hoverIdx - hist.length : -1;

  return (
    <div className="relative select-none">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-white/[0.08] dark:bg-obsidian-950/90">
            {[60, 110, 180].map((n) => (
              <button
                key={n}
                onClick={() => setHistBars(n)}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                  histBars === n
                    ? "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-sky-500/30"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {n} phiên
              </button>
            ))}
          </div>
          {(prophetTrend?.length ?? 0) > 0 && (
            <button
              onClick={() => setShowTrend((v) => !v)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                showTrend
                  ? "border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  : "border-slate-200 bg-slate-100 text-slate-500 dark:border-white/[0.08] dark:bg-obsidian-800 dark:text-slate-400"
              }`}
            >
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" />
              Xu hướng Prophet
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Nến lịch sử
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-sky-400" /> Kỳ vọng Hybrid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-sm border border-sky-400/50 bg-sky-400/20" /> Quạt MC 95%
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * W;
            const r = Math.max(0, Math.min(0.999, (relX - pad.l) / plotW));
            setHoverIdx(Math.floor(r * totalCount));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Nền vùng tương lai */}
          {hist.length > 0 && forecast.length > 0 && (
            <rect
              x={xOf(hist.length - 1) + candleW}
              y={pad.t}
              width={W - pad.r - (xOf(hist.length - 1) + candleW)}
              height={plotH}
              fill="rgba(225,29,72,0.04)"
            />
          )}

          {[0, 1, 2, 3, 4].map((k) => {
            const tv = yMin + ((yMax - yMin) * k) / 4;
            return (
              <g key={k}>
                <line x1={pad.l} x2={W - pad.r} y1={yOf(tv)} y2={yOf(tv)} stroke={c.grid} />
                <text x={pad.l - 8} y={yOf(tv) + 4} textAnchor="end" fill={c.axis} fontSize="11" fontFamily="var(--font-mono)">
                  {fmtPrice(tv, isSmall)}
                </text>
              </g>
            );
          })}

          {xTicks.map((idx, k) => (
            <text
              key={idx}
              x={xOf(idx)}
              y={H - 10}
              textAnchor={anchorFor(k, xTicks.length)}
              fill={idx >= hist.length ? "#E11D48" : c.axis}
              fontSize="11"
              fontWeight={idx >= hist.length ? 700 : 400}
            >
              {allDates[idx]}
            </text>
          ))}

          {hist.map((r, i) => {
            if (r.open == null || r.close == null || r.high == null || r.low == null) return null;
            const col = r.close >= r.open ? "#10B981" : "#E11D48";
            const x = xOf(i);
            const yTop = yOf(Math.max(r.open, r.close));
            const yBot = yOf(Math.min(r.open, r.close));
            return (
              <g key={i}>
                <line x1={x} x2={x} y1={yOf(r.high)} y2={yOf(r.low)} stroke={col} strokeWidth={1.1} />
                <rect x={x - candleW / 2} y={yTop} width={candleW} height={Math.max(1.5, yBot - yTop)} fill={col} rx={1} />
              </g>
            );
          })}

          {trendLine && <path d={trendLine} fill="none" stroke="#F59E0B" strokeWidth={1.6} strokeDasharray="6 4" strokeOpacity={0.9} />}

          {hist.length > 0 && (
            <g>
              <line
                x1={xOf(hist.length - 1) + candleW}
                x2={xOf(hist.length - 1) + candleW}
                y1={pad.t}
                y2={H - pad.b}
                stroke="#E11D48"
                strokeDasharray="4 4"
                strokeOpacity={0.65}
              />
              <text x={xOf(hist.length - 1) + candleW + 6} y={pad.t + 12} fill="#E11D48" fontSize="10.5" fontWeight="700">
                DỰ BÁO →
              </text>
            </g>
          )}

          {ciFan && <polygon points={ciFan} fill="rgba(56, 189, 248, 0.18)" stroke="rgba(56, 189, 248, 0.45)" strokeWidth={1} />}
          <path d={fcLine} fill="none" stroke="#38BDF8" strokeWidth={2.8} />
          {forecast.map((f, k) => (
            <circle key={k} cx={xOf(hist.length + k)} cy={yOf(f.mean)} r={3.2} fill="#38BDF8" />
          ))}

          {hoverIdx !== null && (
            <line x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={pad.t} y2={H - pad.b} stroke="#38BDF8" strokeDasharray="3 3" />
          )}
        </svg>

        {hoverIdx !== null && (
          <div className={TOOLTIP_CLS} style={tooltipSide(ratio)}>
            {fIdx < 0 ? (
              <>
                <div className="mb-1 font-mono font-bold text-slate-700 dark:text-slate-200">Lịch sử: {hist[hoverIdx]?.date}</div>
                <div className="grid grid-cols-2 gap-x-4 font-mono text-[11px]">
                  <span>Open: <b>{fmtPrice(hist[hoverIdx]?.open, isSmall)}</b></span>
                  <span>High: <b>{fmtPrice(hist[hoverIdx]?.high, isSmall)}</b></span>
                  <span>Low: <b>{fmtPrice(hist[hoverIdx]?.low, isSmall)}</b></span>
                  <span>Close: <b>{fmtPrice(hist[hoverIdx]?.close, isSmall)}</b></span>
                </div>
                {showTrend && trendByDate.get(allDates[hoverIdx]) != null && (
                  <div className="mt-1 font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    Xu hướng Prophet: <b>{fmtPrice(trendByDate.get(allDates[hoverIdx]), isSmall)}</b>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="mb-1 font-mono font-bold text-rose-600 dark:text-rose-400">
                  Dự báo T+{fIdx + 1} ({forecast[fIdx]?.display_date})
                </div>
                <div className="space-y-0.5 font-mono">
                  <div>
                    Kỳ vọng: <b className="text-rose-600 dark:text-rose-400">{fmtPrice(forecast[fIdx]?.mean, isSmall)}</b>
                    {lastClose != null && forecast[fIdx] && (
                      <span className={`ml-2 text-[11px] ${forecast[fIdx].mean >= lastClose ? "text-emerald-500" : "text-rose-500"}`}>
                        {forecast[fIdx].mean >= lastClose ? "+" : ""}
                        {(((forecast[fIdx].mean - lastClose) / lastClose) * 100).toFixed(2)}%
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    CI 95%: {fmtPrice(forecast[fIdx]?.ci_lower, isSmall)} – {fmtPrice(forecast[fIdx]?.ci_upper, isSmall)}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
