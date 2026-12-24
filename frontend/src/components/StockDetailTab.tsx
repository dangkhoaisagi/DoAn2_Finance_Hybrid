"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, Monitor, Sparkles, Star, TrendingUp, Zap } from "lucide-react";
import { MarketHistoryPoint, MarketStockItem } from "@/types/finance";
import { fmtCompact, fmtPrice } from "@/components/FinancialCharts";

function pctCls(v: number): string {
  if (v > 0.03) return "text-[#0B9E5E] dark:text-[#10B981]";
  if (v < -0.03) return "text-[#EF4444]";
  return "text-[#EAB308]";
}

function RangeMarkerBar({
  low,
  high,
  current,
  isSmall,
}: {
  low: number;
  high: number;
  current: number;
  isSmall: boolean;
}) {
  const pct = Math.max(2, Math.min(98, ((current - low) / (high - low || 1)) * 100));
  return (
    <div>
      <div className="relative h-1.5 w-full rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-500">
        <span
          style={{ left: `${pct}%` }}
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#090C12] bg-white shadow"
        />
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400">
        <span>{fmtPrice(low, isSmall)}</span>
        <span>{fmtPrice(high, isSmall)}</span>
      </div>
    </div>
  );
}

/** Biểu đồ Nến + Volume + MA10/MA20 chuẩn TradingView trên trang Chi tiết mã FireAnt */
function StockLightweightSvgChart({
  candles,
  isSmall,
  onOpenPtkt,
}: {
  candles: MarketHistoryPoint[];
  isSmall: boolean;
  onOpenPtkt: () => void;
}) {
  const [tf, setTf] = useState<"1m" | "3m" | "6m">("3m");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const rows = useMemo(() => {
    if (tf === "1m") return candles.slice(-22);
    if (tf === "3m") return candles.slice(-55);
    return candles;
  }, [candles, tf]);

  const ma10 = useMemo(
    () =>
      rows.map((_, i) => {
        const sl = rows.slice(Math.max(0, i - 9), i + 1);
        return sl.reduce((a, b) => a + b.close, 0) / Math.max(1, sl.length);
      }),
    [rows]
  );
  const ma20 = useMemo(
    () =>
      rows.map((_, i) => {
        const sl = rows.slice(Math.max(0, i - 19), i + 1);
        return sl.reduce((a, b) => a + b.close, 0) / Math.max(1, sl.length);
      }),
    [rows]
  );

  const W = 680;
  const H = 370;
  const padL = 12;
  const padR = 62;
  const pTop = 38;
  const pBot = 268;
  const vTop = 282;
  const vBot = 342;
  const plotW = W - padL - padR;

  const { pMin, pMax, vMax } = useMemo(() => {
    if (rows.length === 0) return { pMin: 0, pMax: 100, vMax: 1 };
    let min = Infinity;
    let max = -Infinity;
    let vm = 1;
    rows.forEach((r) => {
      const lo = r.low ?? r.close;
      const hi = r.high ?? r.close;
      if (lo < min) min = lo;
      if (hi > max) max = hi;
      if (r.volume > vm) vm = r.volume;
    });
    const sp = max - min || 1;
    return { pMin: min - sp * 0.06, pMax: max + sp * 0.06, vMax: vm };
  }, [rows]);

  const xOf = (i: number) =>
    rows.length <= 1 ? padL + plotW / 2 : padL + ((i + 0.5) / rows.length) * plotW;
  const yP = (v: number) => pTop + (1 - (v - pMin) / (pMax - pMin || 1)) * (pBot - pTop);
  const yV = (v: number) => vBot - (v / (vMax || 1)) * (vBot - vTop);

  const cw = Math.max(2.5, Math.min(9, (plotW / Math.max(1, rows.length)) * 0.66));
  const activeIdx = hoverIdx !== null && rows[hoverIdx] ? hoverIdx : rows.length - 1;
  const cur = rows[activeIdx];
  const last = rows[rows.length - 1];
  const lastUp = last ? last.close >= (last.open ?? last.close) : true;

  const ma10Path = ma10
    .map((v, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yP(v).toFixed(1)}`)
    .join(" ");
  const ma20Path = ma20
    .map((v, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yP(v).toFixed(1)}`)
    .join(" ");

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-[#0D1119] p-3.5 text-slate-200 shadow-lg dark:border-white/[0.08]">
      <div className="relative w-full overflow-hidden">
        {/* Dòng OHLC + MA góc trái trên kiểu TradingView */}
        {cur && (
          <div className="pointer-events-none absolute left-2 top-1 z-10 space-y-0.5 font-mono text-[11px]">
            <div>
              <span className="text-slate-400">O </span>
              <span className="text-emerald-400">{fmtPrice(cur.open ?? cur.close, isSmall)}</span>{" "}
              <span className="text-slate-400">H </span>
              <span className="text-emerald-400">{fmtPrice(cur.high ?? cur.close, isSmall)}</span>{" "}
              <span className="text-slate-400">L </span>
              <span className="text-red-400">{fmtPrice(cur.low ?? cur.close, isSmall)}</span>{" "}
              <span className="text-slate-400">C </span>
              <span className="text-emerald-400">{fmtPrice(cur.close, isSmall)}</span>{" "}
              <span className="text-slate-400">Vol </span>
              <span className="text-sky-400">{fmtCompact(cur.volume)}</span>
            </div>
            <div>
              <span className="text-purple-400">
                MA10 {fmtPrice(ma10[activeIdx], isSmall)}
              </span>{" "}
              <span className="ml-2 text-sky-400">
                MA20 {fmtPrice(ma20[activeIdx], isSmall)}
              </span>
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rx = ((e.clientX - rect.left) / rect.width) * W;
            const r = Math.max(0, Math.min(0.999, (rx - padL) / plotW));
            setHoverIdx(Math.floor(r * rows.length));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 1, 2, 3, 4].map((k) => {
            const tv = pMin + ((pMax - pMin) * k) / 4;
            const y = yP(tv);
            return (
              <g key={k}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.05)" />
                <text
                  x={W - padR + 6}
                  y={y + 3.5}
                  fill="#94A3B8"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {fmtPrice(tv, isSmall)}
                </text>
              </g>
            );
          })}

          {rows.map((r, i) => {
            const op = r.open ?? r.close;
            const hi = r.high ?? Math.max(op, r.close);
            const lo = r.low ?? Math.min(op, r.close);
            const up = r.close >= op;
            const col = up ? "#0B9E5E" : "#EF4444";
            const x = xOf(i);
            const yT = yP(Math.max(op, r.close));
            const yB = yP(Math.min(op, r.close));
            return (
              <g key={i}>
                <line x1={x} x2={x} y1={yP(hi)} y2={yP(lo)} stroke={col} strokeWidth={1.1} />
                <rect
                  x={x - cw / 2}
                  y={yT}
                  width={cw}
                  height={Math.max(1.5, yB - yT)}
                  fill={col}
                />
                <rect
                  x={x - cw / 2}
                  y={yV(r.volume || 0)}
                  width={cw}
                  height={Math.max(1, vBot - yV(r.volume || 0))}
                  fill={col}
                  opacity={0.48}
                />
              </g>
            );
          })}

          {ma10Path && <path d={ma10Path} fill="none" stroke="#A855F7" strokeWidth={1.3} />}
          {ma20Path && <path d={ma20Path} fill="none" stroke="#38BDF8" strokeWidth={1.3} />}

          {/* Nhãn giá hiện tại bên phải trục Y kiểu TradingView */}
          {last && (
            <g>
              <line
                x1={padL}
                x2={W - padR}
                y1={yP(last.close)}
                y2={yP(last.close)}
                stroke={lastUp ? "#0B9E5E" : "#EF4444"}
                strokeDasharray="2 2"
                strokeOpacity={0.75}
              />
              <rect
                x={W - padR + 2}
                y={yP(last.close) - 8}
                width={58}
                height={16}
                rx={3}
                fill={lastUp ? "#0B9E5E" : "#EF4444"}
              />
              <text
                x={W - padR + 31}
                y={yP(last.close) + 3.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="9.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {fmtPrice(last.close, isSmall)}
              </text>
            </g>
          )}

          {[0, Math.floor(rows.length * 0.5), rows.length - 1]
            .filter((v, idx, a) => v >= 0 && a.indexOf(v) === idx)
            .map((idx, pos, a) => (
              <text
                key={idx}
                x={xOf(idx)}
                y={H - 8}
                textAnchor={pos === 0 ? "start" : pos === a.length - 1 ? "end" : "middle"}
                fill="#94A3B8"
                fontSize="10"
              >
                {rows[idx]?.date}
              </text>
            ))}

          {hoverIdx !== null && (
            <line
              x1={xOf(hoverIdx)}
              x2={xOf(hoverIdx)}
              y1={pTop}
              y2={vBot}
              stroke="rgba(255,255,255,0.35)"
              strokeDasharray="3 3"
            />
          )}
        </svg>
      </div>

      {/* Thanh chọn khung thời gian 1m / 3m / 6m + nút Vào phần mềm xem PTKT */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs">
        <div className="flex items-center gap-1">
          {(["1m", "3m", "6m"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTf(k)}
              className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold transition ${
                tf === k ? "bg-[#157cff] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <button
          onClick={onOpenPtkt}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 transition hover:text-sky-400"
        >
          <Monitor className="h-3.5 w-3.5" />
          Vào Terminal để xem PTKT &amp; Dự báo
        </button>
      </div>
    </div>
  );
}

/** Giao diện Chi tiết Cổ phiếu 3 cột bất đối xứng chuẩn FireAnt (/ma-chung-khoan/<MÃ>) */
export default function StockDetailTab({
  stock,
  peers,
  starred,
  onToggleStar,
  onSelectPeer,
  onBackMarket,
  onRunForecast,
  onAskCopilot,
}: {
  stock: MarketStockItem;
  peers: MarketStockItem[];
  starred: boolean;
  onToggleStar: (ticker: string) => void;
  onSelectPeer: (s: MarketStockItem) => void;
  onBackMarket: () => void;
  onRunForecast: (ticker: string, bmFolder?: string | null) => void;
  onAskCopilot: (prompt: string) => void;
}) {
  const [leftTab, setLeftTab] = useState<"sum" | "tech" | "fgn">("sum");
  const [centerTab, setCenterTab] = useState<"overview" | "ai" | "data">("overview");

  const isSmall = stock.price < 10;
  const lowDay = stock.low ?? stock.price * 0.985;
  const highDay = stock.high ?? stock.price * 1.015;
  const low52 = stock.low_52w ?? lowDay * 0.82;
  const high52 = stock.high_52w ?? highDay * 1.18;
  const rsi = stock.rsi14 ?? 52;
  const aboveMa20 = stock.price >= (stock.sma20 ?? stock.price);
  const aboveEma50 = stock.price >= (stock.ema50 ?? stock.price);

  return (
    <div className="space-y-4">
      <button
        onClick={onBackMarket}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-sky-400 dark:text-slate-400"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Toàn cảnh Thị trường
      </button>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* ================= CỘT TRÁI (3 COLS): VỐN HÓA, DẢI GIÁ 52W/NGÀY, THỐNG KÊ ================= */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-3">
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="text-xs text-slate-500 dark:text-slate-400">Giá trị khớp lệnh phiên</div>
            <div className="mt-0.5 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {stock.value_bn.toLocaleString("en-US")}{" "}
              <span className="text-xs font-normal text-slate-400">tỷ</span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="mb-1.5 text-[11px] text-slate-400">Vùng 52 tuần</div>
                <RangeMarkerBar
                  low={low52}
                  high={high52}
                  current={stock.price}
                  isSmall={isSmall}
                />
              </div>
              <div>
                <div className="mb-1.5 text-[11px] text-slate-400">Vùng giá hôm nay</div>
                <RangeMarkerBar
                  low={lowDay}
                  high={highDay}
                  current={stock.price}
                  isSmall={isSmall}
                />
              </div>
            </div>

            <div className="mt-3 divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              <div className="flex justify-between py-2">
                <span className="text-slate-400">% 1 tuần</span>
                <span className={`font-mono font-bold ${pctCls(stock.ret_1w ?? 0)}`}>
                  {(stock.ret_1w ?? 0) >= 0 ? "+" : ""}
                  {(stock.ret_1w ?? 0).toFixed(2)}%
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-400">% 1 tháng</span>
                <span className={`font-mono font-bold ${pctCls(stock.ret_1m ?? 0)}`}>
                  {(stock.ret_1m ?? 0) >= 0 ? "+" : ""}
                  {(stock.ret_1m ?? 0).toFixed(2)}%
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-400">KL / TB 20 ngày</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {(stock.vol_ratio ?? 1).toFixed(2)}x
                </span>
              </div>
            </div>
          </div>

          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="mb-3 grid grid-cols-3 rounded-[10px] bg-slate-100 p-[3px] text-xs dark:bg-obsidian-950">
              {(
                [
                  { id: "sum", l: "Tổng hợp" },
                  { id: "tech", l: "Kỹ thuật" },
                  { id: "fgn", l: "Khối ngoại" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setLeftTab(t.id)}
                  className={`rounded-[7px] py-1.5 font-bold transition ${
                    leftTab === t.id
                      ? "bg-white text-slate-900 shadow-sm dark:bg-obsidian-800 dark:text-white"
                      : "text-slate-400"
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>

            {leftTab === "sum" && (
              <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Tham chiếu</span>
                  <span className="font-mono font-bold text-amber-400">
                    {fmtPrice(stock.ref_price ?? stock.price, isSmall)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Mở cửa</span>
                  <span className={`font-mono font-bold ${pctCls((stock.open ?? stock.price) - (stock.ref_price ?? stock.price))}`}>
                    {fmtPrice(stock.open ?? stock.price, isSmall)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Thấp - Cao</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {fmtPrice(lowDay, isSmall)} - {fmtPrice(highDay, isSmall)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Khối lượng</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {stock.volume.toLocaleString("en-US")}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Giá trị</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {stock.value_bn.toFixed(2)} tỷ
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">KLTB 20 ngày</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {stock.vol_avg20.toLocaleString("en-US")}
                  </span>
                </div>
              </div>
            )}

            {leftTab === "tech" && (
              <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">SMA (20)</span>
                  <span className="font-mono font-bold text-amber-400">
                    {fmtPrice(stock.sma20, isSmall)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">EMA (50)</span>
                  <span className="font-mono font-bold text-sky-400">
                    {fmtPrice(stock.ema50, isSmall)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">RSI (14)</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {rsi.toFixed(1)}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Xu hướng ngắn hạn</span>
                  <span className={`font-bold ${aboveMa20 ? "text-emerald-400" : "text-red-400"}`}>
                    {aboveMa20 ? "Trên SMA 20" : "Dưới SMA 20"}
                  </span>
                </div>
              </div>
            )}

            {leftTab === "fgn" && (
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Giá trị ròng phiên</span>
                  <span
                    className={`font-mono font-bold ${
                      stock.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {stock.foreign_net_bn >= 0 ? "+" : ""}
                    {stock.foreign_net_bn.toFixed(1)} tỷ
                  </span>
                </div>
                <div className="rounded-xl bg-slate-100 p-3 text-[11.5px] text-slate-500 dark:bg-obsidian-950 dark:text-slate-400">
                  Khối ngoại đang{" "}
                  <b className={stock.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"}>
                    {stock.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"}
                  </b>{" "}
                  cổ phiếu {stock.code} thuộc nhóm ngành <b>{stock.sector}</b>.
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* ================= CỘT GIỮA (6 COLS): HEADER GIÁ, TABS, BIỂU ĐỒ NẾN, THÔNG TIN NHANH ================= */}
        <div className="space-y-4 lg:col-span-6">
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {stock.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-slate-400">{stock.code}:HOSE</span>
                  <button
                    onClick={() => onToggleStar(stock.ticker)}
                    className="text-slate-400 hover:text-amber-400"
                    title="Theo dõi trong Watchlist"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        starred ? "fill-amber-400 text-amber-400" : ""
                      }`}
                    />
                  </button>
                  <button
                    onClick={() => onRunForecast(stock.ticker, stock.benchmark_folder)}
                    className="rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400 transition hover:bg-emerald-500 hover:text-white"
                  >
                    Dự báo AI
                  </button>
                  <button
                    onClick={() =>
                      onAskCopilot(`Phân tích xu hướng kỹ thuật và dòng tiền của cổ phiếu ${stock.code}?`)
                    }
                    className="rounded-md border border-sky-500/50 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-400 transition hover:bg-sky-500 hover:text-white"
                  >
                    Hỏi Copilot
                  </button>
                </div>
              </div>

              <div className="text-right">
                <div className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                  {fmtPrice(stock.price, isSmall)}
                </div>
                <div className={`mt-0.5 font-mono text-xs font-bold ${pctCls(stock.change_pct)}`}>
                  {stock.change >= 0 ? "+" : ""}
                  {fmtPrice(stock.change, isSmall)} / {stock.change_pct >= 0 ? "+" : ""}
                  {stock.change_pct.toFixed(2)}%
                </div>
                <div className="mt-1 text-[10.5px] text-slate-400">Việt Nam (GMT+7)</div>
              </div>
            </div>

            {/* Segmented Sub-tabs */}
            <div className="mt-4 inline-flex rounded-[10px] bg-slate-100 p-[3px] text-xs dark:bg-obsidian-950">
              {(
                [
                  { id: "overview", l: "Tổng quan" },
                  { id: "ai", l: "Nhận định AI" },
                  { id: "data", l: "Dữ liệu phiên" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setCenterTab(t.id)}
                  className={`rounded-[7px] px-3.5 py-1.5 font-bold transition ${
                    centerTab === t.id
                      ? "bg-white text-slate-900 shadow-sm dark:bg-obsidian-800 dark:text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>

            <div className="mt-4">
              {centerTab === "data" ? (
                <div className="max-h-80 overflow-auto rounded-xl border border-white/[0.08]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-obsidian-950 font-bold uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-2.5">Ngày</th>
                        <th className="px-3 py-2.5 text-right">Mở cửa</th>
                        <th className="px-3 py-2.5 text-right">Cao</th>
                        <th className="px-3 py-2.5 text-right">Thấp</th>
                        <th className="px-3 py-2.5 text-right">Đóng cửa</th>
                        <th className="px-3 py-2.5 text-right">KL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] font-mono">
                      {[...(stock.candles ?? [])].reverse().slice(0, 30).map((c) => (
                        <tr key={c.date}>
                          <td className="px-3 py-2">{c.date}</td>
                          <td className="px-3 py-2 text-right">{fmtPrice(c.open, isSmall)}</td>
                          <td className="px-3 py-2 text-right">{fmtPrice(c.high, isSmall)}</td>
                          <td className="px-3 py-2 text-right">{fmtPrice(c.low, isSmall)}</td>
                          <td className="px-3 py-2 text-right font-bold">{fmtPrice(c.close, isSmall)}</td>
                          <td className="px-3 py-2 text-right text-slate-400">{fmtCompact(c.volume)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <StockLightweightSvgChart
                  candles={stock.candles ?? []}
                  isSmall={isSmall}
                  onOpenPtkt={() => onRunForecast(stock.ticker, stock.benchmark_folder)}
                />
              )}
            </div>
          </div>

          {/* Khối Thông tin nhanh & Nhận định tự động */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Thông tin nhanh về {stock.code}
              </h3>
              <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-400">
                Tự động
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Cổ phiếu <b>{stock.code}</b> ({stock.name} — ngành <b>{stock.sector}</b>) đang giao
              dịch tại <b className="font-mono">{fmtPrice(stock.price, isSmall)}</b>,{" "}
              {aboveMa20 ? "nằm trên" : "điều chỉnh dưới"} đường trung bình động{" "}
              <b className="font-mono">SMA20 ({fmtPrice(stock.sma20, isSmall)})</b> với chỉ báo động
              lượng <b className="font-mono">RSI(14) = {rsi.toFixed(1)}</b>. Khối lượng khớp lệnh đạt{" "}
              <b className="font-mono">{(stock.vol_ratio ?? 1).toFixed(2)} lần</b> trung bình 20
              phiên.
            </p>
            <div className="mt-4">
              <button
                onClick={() => onRunForecast(stock.ticker, stock.benchmark_folder)}
                className="cta-white-pill inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-5 text-xs font-bold text-white dark:bg-white dark:text-[#090C12]"
              >
                <Zap className="h-3.5 w-3.5" />
                {stock.is_benchmark
                  ? `Mở Kiểm định Chuẩn Optuna cho ${stock.code}`
                  : `Huấn luyện Live Prophet–LSTM 14 phiên cho ${stock.code}`}
              </button>
            </div>
          </div>
        </div>

        {/* ================= CỘT PHẢI (3 COLS): TÍN HIỆU AI & CÙNG NGÀNH ================= */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-3">
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Góc nhìn Định lượng AI
                </h3>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                  aboveMa20 && rsi >= 45
                    ? "bg-emerald-500/15 text-emerald-400"
                    : rsi < 35
                      ? "bg-amber-500/15 text-amber-400"
                      : "bg-red-500/15 text-red-400"
                }`}
              >
                {aboveMa20 && rsi >= 45 ? "Tích cực" : rsi < 35 ? "Quá bán" : "Thận trọng"}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200/70 bg-slate-50 p-3 dark:border-white/[0.06] dark:bg-obsidian-950/70">
                <div className="font-bold text-slate-900 dark:text-white">
                  1. Cấu trúc Xu hướng MA
                </div>
                <p className="mt-1 leading-relaxed text-slate-500 dark:text-slate-400">
                  {aboveMa20 && aboveEma50 ? (
                    <>
                      Giá giữ vững trên cả SMA20 ({fmtPrice(stock.sma20, isSmall)}) và EMA50 (
                      {fmtPrice(stock.ema50, isSmall)}).
                    </>
                  ) : !aboveMa20 && !aboveEma50 ? (
                    <>
                      Giá đang điều chỉnh dưới cả SMA20 ({fmtPrice(stock.sma20, isSmall)}) và EMA50 (
                      {fmtPrice(stock.ema50, isSmall)}).
                    </>
                  ) : aboveMa20 ? (
                    <>
                      Giá nằm trên SMA20 ({fmtPrice(stock.sma20, isSmall)}) nhưng vẫn dưới ngưỡng
                      EMA50 ({fmtPrice(stock.ema50, isSmall)}).
                    </>
                  ) : (
                    <>
                      Giá lùi dưới SMA20 ({fmtPrice(stock.sma20, isSmall)}) nhưng vẫn giữ trên nền
                      EMA50 ({fmtPrice(stock.ema50, isSmall)}).
                    </>
                  )}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/70 bg-slate-50 p-3 dark:border-white/[0.06] dark:bg-obsidian-950/70">
                <div className="font-bold text-slate-900 dark:text-white">
                  2. Xung lực Thanh khoản
                </div>
                <p className="mt-1 leading-relaxed text-slate-500 dark:text-slate-400">
                  Hệ số đột biến khối lượng đạt <b>{(stock.vol_ratio ?? 1).toFixed(2)}x</b> TB20;
                  khối ngoại {stock.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"}{" "}
                  <b>{Math.abs(stock.foreign_net_bn).toFixed(1)} tỷ</b>.
                </p>
              </div>
            </div>
          </div>

          {peers.length > 0 && (
            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <TrendingUp className="h-3.5 w-3.5 text-sky-400" />
                Cùng ngành {stock.sector}
              </div>
              <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
                {peers.map((p) => (
                  <button
                    key={p.ticker}
                    onClick={() => onSelectPeer(p)}
                    className="flex w-full items-center justify-between py-2 text-left hover:text-sky-400"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {p.code}
                      </span>
                      <span className="ml-1.5 text-[11px] text-slate-400">{p.name}</span>
                    </div>
                    <span className={`font-mono font-bold ${pctCls(p.change_pct)}`}>
                      {p.change_pct >= 0 ? "+" : ""}
                      {p.change_pct.toFixed(2)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
