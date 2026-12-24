"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  Filter,
  Flame,
  Layers,
  Loader2,
  Monitor,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  MarketHistoryPoint,
  MarketIndexCard,
  MarketOverviewResponse,
  MarketStockItem,
} from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";
import {
  getMarketSessionInfo,
  MarketSessionInfo,
  subViewToSessionScope,
} from "@/lib/marketSession";
import {
  CommoditiesSubPage,
  CryptoSubPage,
  DerivativesSubPage,
  EventsSubPage,
  WatchlistSubPage,
} from "@/components/MarketSubPages";

type SubView =
  | "all"
  | "stocks"
  | "derivatives"
  | "commodities"
  | "crypto"
  | "events"
  | "watchlist";
type ExchangeFilter = "ALL" | "HOSE" | "HNX" | "UPCoM" | "VN30";
type BoardCriteria =
  | "cap"
  | "liquidity"
  | "gainers"
  | "losers"
  | "fgn_buy"
  | "fgn_sell"
  | "vol_spike"
  | "watched";

function fmtPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function pctColor(v: number): string {
  if (v >= 6.5) return "text-purple-400";
  if (v > 0.03) return "text-emerald-400";
  if (v < -6.5) return "text-cyan-400";
  if (v < -0.03) return "text-red-400";
  return "text-amber-400";
}

/** Chuẩn 5 màu bảng giá chứng khoán Việt Nam (HOSE ±7%, HNX ±10%, UPCoM ±15%) */
function stockPriceColor(s: MarketStockItem): string {
  if (s.is_ceiling) return "text-purple-400";
  if (s.is_floor) return "text-cyan-400";
  if (s.change_pct > 0.03) return "text-emerald-400";
  if (s.change_pct < -0.03) return "text-red-400";
  return "text-amber-400";
}

function stockStrokeHex(s: MarketStockItem): string {
  if (s.is_ceiling) return "#C084FC";
  if (s.is_floor) return "#22D3EE";
  if (s.change_pct > 0.03) return "#10B981";
  if (s.change_pct < -0.03) return "#EF4444";
  return "#EAB308";
}

function fmtStockThousand(v: number): string {
  return (v / 1000).toFixed(2);
}

function fmtCompactVol(vol: number): string {
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)} tr`;
  if (vol >= 1e3) return `${Math.round(vol / 1e3).toLocaleString("en-US")}K`;
  return `${Math.round(vol)}`;
}

/** Sparkline 80×26 có đường tham chiếu đứt nét giống bảng cổ phiếu FireAnt */
function BoardSparkline({ values, stroke }: { values: number[]; stroke: string }) {
  if (!values || values.length < 2) {
    return <span className="text-[10px] text-slate-500">—</span>;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 80;
  const h = 26;
  const refVal = values.length >= 2 ? values[values.length - 2] : values[0];
  const refY = h - 3 - ((refVal - min) / span) * (h - 6);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" L ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[26px] w-[80px] shrink-0 overflow-visible">
      <line
        x1={0}
        x2={w}
        y1={refY}
        y2={refY}
        stroke="rgba(234,179,8,0.45)"
        strokeWidth={1}
        strokeDasharray="2 2"
      />
      <path
        d={`M ${pts}`}
        fill="none"
        stroke={stroke}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MiniSpark({ values, up }: { values: number[]; up: boolean }) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 84;
  const h = 30;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" L ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-20 shrink-0 overflow-visible">
      <path
        d={`M ${pts}`}
        fill="none"
        stroke={up ? "#10B981" : "#EF4444"}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="spark-draw"
      />
    </svg>
  );
}

/** Biểu đồ Phiên kiểu FireAnt (Đường miền xanh/đỏ + đường tham chiếu vàng đứt nét + cột thanh khoản) */
function SessionAreaChart({
  history,
  isPositive,
  isSmall,
  isDark,
}: {
  history: MarketHistoryPoint[];
  isPositive: boolean;
  isSmall: boolean;
  isDark: boolean;
}) {
  const [range, setRange] = useState<"1M" | "3M" | "ALL">("1M");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = `mktArea-${React.useId().replace(/:/g, "")}`;

  const rows = useMemo(() => {
    if (range === "1M") return history.slice(-25);
    if (range === "3M") return history.slice(-65);
    return history;
  }, [history, range]);

  const W = 760;
  const H = 290;
  const padL = 12;
  const padR = 68;
  const pTop = 14;
  const pBot = 212;
  const vTop = 224;
  const vBot = 266;
  const plotW = W - padL - padR;

  const { pMin, pMax, vMax, refPrice } = useMemo(() => {
    if (rows.length === 0) return { pMin: 0, pMax: 100, vMax: 1, refPrice: 0 };
    const closes = rows.map((r) => r.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const span = max - min || 1;
    const vm = Math.max(...rows.map((r) => r.volume || 0), 1);
    const ref = rows.length >= 2 ? rows[rows.length - 2].close : rows[0].close;
    return { pMin: min - span * 0.08, pMax: max + span * 0.08, vMax: vm, refPrice: ref };
  }, [rows]);

  const xOf = (i: number) =>
    rows.length <= 1 ? padL + plotW / 2 : padL + (i / (rows.length - 1)) * plotW;
  const yOf = (v: number) => pTop + (1 - (v - pMin) / (pMax - pMin || 1)) * (pBot - pTop);
  const yVol = (v: number) => vBot - (v / (vMax || 1)) * (vBot - vTop);

  const strokeColor = isPositive ? "#10B981" : "#EF4444";
  const lineD = rows
    .map((r, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(r.close).toFixed(1)}`)
    .join(" ");
  const areaD =
    rows.length > 0
      ? `${lineD} L ${xOf(rows.length - 1).toFixed(1)} ${pBot} L ${xOf(0).toFixed(1)} ${pBot} Z`
      : "";

  const gridCol = isDark ? "rgba(148,163,184,0.08)" : "rgba(148,163,184,0.2)";
  const axisCol = isDark ? "#94A3B8" : "#64748B";
  const barW = Math.max(2, Math.min(8, (plotW / Math.max(1, rows.length)) * 0.62));
  const hovered = hoverIdx !== null && rows[hoverIdx] ? rows[hoverIdx] : null;

  return (
    <div>
      <div className="mb-2 flex items-center justify-end gap-1">
        {(["1M", "3M", "ALL"] as const).map((rk) => (
          <button
            key={rk}
            onClick={() => setRange(rk)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              range === rk
                ? "bg-white/15 text-slate-900 ring-1 ring-slate-300 dark:bg-white/[0.12] dark:text-white dark:ring-white/15"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {rk === "ALL" ? "1 năm" : rk === "1M" ? "Trong tháng" : "3 tháng"}
          </button>
        ))}
      </div>

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rx = ((e.clientX - rect.left) / rect.width) * W;
            const ratio = Math.max(0, Math.min(1, (rx - padL) / plotW));
            setHoverIdx(Math.round(ratio * Math.max(0, rows.length - 1)));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 1, 2, 3].map((k) => {
            const tv = pMin + ((pMax - pMin) * k) / 3;
            const y = yOf(tv);
            return (
              <g key={k}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke={gridCol} />
                <text
                  x={W - padR + 6}
                  y={y + 4}
                  fill={axisCol}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {fmtPrice(tv, isSmall)}
                </text>
              </g>
            );
          })}

          {/* Đường tham chiếu vàng đứt nét kiểu FireAnt */}
          {rows.length > 0 && (
            <g>
              <line
                x1={padL}
                x2={W - padR}
                y1={yOf(refPrice)}
                y2={yOf(refPrice)}
                stroke="#F59E0B"
                strokeDasharray="3 3"
                strokeOpacity={0.75}
              />
              <rect
                x={W - padR + 3}
                y={yOf(refPrice) - 8}
                width={62}
                height={16}
                rx={4}
                fill="#78350F"
              />
              <text
                x={W - padR + 34}
                y={yOf(refPrice) + 3.5}
                textAnchor="middle"
                fill="#FDE68A"
                fontSize="9.5"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {fmtPrice(refPrice, isSmall)}
              </text>
            </g>
          )}

          {areaD && <path d={areaD} fill={`url(#${gradId})`} />}
          {lineD && <path d={lineD} fill="none" stroke={strokeColor} strokeWidth={2.2} />}

          {rows.length > 0 && (
            <circle
              cx={xOf(rows.length - 1)}
              cy={yOf(rows[rows.length - 1].close)}
              r={3.8}
              fill={strokeColor}
            />
          )}

          {/* Thanh khoản phía dưới */}
          {rows.map((r, i) => {
            const up = i === 0 ? true : r.close >= rows[i - 1].close;
            return (
              <rect
                key={i}
                x={xOf(i) - barW / 2}
                y={yVol(r.volume || 0)}
                width={barW}
                height={Math.max(1, vBot - yVol(r.volume || 0))}
                fill={up ? "#10B981" : "#EF4444"}
                opacity={0.55}
              />
            );
          })}

          {[0, Math.floor(rows.length * 0.5), rows.length - 1]
            .filter((v, idx, arr) => v >= 0 && arr.indexOf(v) === idx)
            .map((idx, pos, arr) => (
              <text
                key={idx}
                x={xOf(idx)}
                y={H - 6}
                textAnchor={pos === 0 ? "start" : pos === arr.length - 1 ? "end" : "middle"}
                fill={axisCol}
                fontSize="10.5"
              >
                {rows[idx]?.date}
              </text>
            ))}

          {hoverIdx !== null && hovered && (
            <g>
              <line
                x1={xOf(hoverIdx)}
                x2={xOf(hoverIdx)}
                y1={pTop}
                y2={vBot}
                stroke="#38BDF8"
                strokeDasharray="3 3"
              />
              <circle
                cx={xOf(hoverIdx)}
                cy={yOf(hovered.close)}
                r={4}
                fill={strokeColor}
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />
            </g>
          )}
        </svg>

        {hovered && (
          <div className="pointer-events-none absolute left-3 top-2 rounded-xl border border-white/10 bg-obsidian-950/90 px-3 py-2 font-mono text-[11px] text-white shadow-xl backdrop-blur">
            <div className="text-sky-400">{hovered.date}</div>
            <div>
              Giá: <b>{fmtPrice(hovered.close, isSmall)}</b>
            </div>
            {hovered.volume > 0 && (
              <div className="text-slate-400">
                KL: {(hovered.volume / 1e6).toFixed(2)}M
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function partitionTreemap<T>(
  items: { item: T; weight: number }[],
  box: RectBox
): { item: T; rect: RectBox }[] {
  if (items.length === 0) return [];
  if (items.length === 1) return [{ item: items[0].item, rect: box }];
  const sorted = [...items].sort((a, b) => b.weight - a.weight);
  const total = sorted.reduce((s, x) => s + Math.max(0.1, x.weight), 0);
  let acc = 0;
  let splitIdx = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    acc += Math.max(0.1, sorted[i].weight);
    splitIdx = i;
    if (acc >= total * 0.5) break;
  }
  const left = sorted.slice(0, splitIdx + 1);
  const right = sorted.slice(splitIdx + 1);
  const ratio = acc / (total || 1);
  if (box.w >= box.h) {
    const w1 = box.w * ratio;
    return [
      ...partitionTreemap(left, { x: box.x, y: box.y, w: w1, h: box.h }),
      ...partitionTreemap(right, { x: box.x + w1, y: box.y, w: box.w - w1, h: box.h }),
    ];
  }
  const h1 = box.h * ratio;
  return [
    ...partitionTreemap(left, { x: box.x, y: box.y, w: box.w, h: h1 }),
    ...partitionTreemap(right, { x: box.x, y: box.y + h1, w: box.w, h: box.h - h1 }),
  ];
}

function treemapTileFill(st: MarketStockItem): string {
  const v = st.change_pct;
  if (st.is_ceiling || v >= 6.6) return "#7c3aed";
  if (v >= 2.2) return "rgb(25, 119, 77)";
  if (v >= 0.8) return "rgb(27, 98, 67)";
  if (v > 0.05) return "rgb(30, 74, 57)";
  if (st.is_floor || v <= -6.6) return "#0891b2";
  if (v <= -1.8) return "#dc2626";
  if (v < -0.05) return "#991b1b";
  return "#3f3f46";
}

/** Bản đồ nhiệt SVG Treemap chuẩn cấu trúc FireAnt (<svg viewBox="0 0 1268 470">) */
function FireAntSvgTreemap({
  sectorGroups,
  sectorsMeta,
  heatMode,
  onSelectStock,
}: {
  sectorGroups: [string, MarketStockItem[]][];
  sectorsMeta: { name: string; change_pct: number }[];
  heatMode: "cap" | "val";
  onSelectStock: (s: MarketStockItem) => void;
}) {
  const W = 1268;
  const H = 470;
  const sectorWeights = useMemo(
    () =>
      sectorGroups.map(([name, arr]) => ({
        item: { name, arr },
        weight: arr.reduce((s, x) => s + (heatMode === "cap" ? x.weight : Math.max(5, x.value_bn)), 0),
      })),
    [sectorGroups, heatMode]
  );

  const sectorBoxes = useMemo(
    () => partitionTreemap(sectorWeights, { x: 0, y: 0, w: W, h: H }),
    [sectorWeights]
  );

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none rounded-lg bg-[#0B0E12]">
      {sectorBoxes.map(({ item: { name, arr }, rect }) => {
        const meta = sectorsMeta.find((m) => m.name === name);
        const pad = 2.5;
        const headerH = rect.h > 55 ? 20 : 0;
        const inner: RectBox = {
          x: rect.x + pad,
          y: rect.y + headerH + pad,
          w: Math.max(4, rect.w - pad * 2),
          h: Math.max(4, rect.h - headerH - pad * 2),
        };
        const tiles = partitionTreemap(
          arr.map((st) => ({
            item: st,
            weight: heatMode === "cap" ? st.weight : Math.max(5, st.value_bn),
          })),
          inner
        );
        return (
          <g key={name}>
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              fill="#0B0E12"
              stroke="#18202C"
              strokeWidth={1}
            />
            {headerH > 0 && rect.w > 85 && (
              <text x={rect.x + 6} y={rect.y + 14} fontSize="11" fontWeight="700" fill="#AAB6C6">
                {name}{" "}
                {meta && (
                  <tspan
                    fill={
                      meta.change_pct > 0.03
                        ? "rgb(11, 158, 94)"
                        : meta.change_pct < -0.03
                          ? "#ef4444"
                          : "#eab308"
                    }
                  >
                    {fmtPct(meta.change_pct)}
                  </tspan>
                )}
              </text>
            )}
            {tiles.map(({ item: st, rect: tr }) => {
              const tw = Math.max(2, tr.w - 2);
              const th = Math.max(2, tr.h - 2);
              const showCode = tw >= 34 && th >= 22;
              const showPct = tw >= 44 && th >= 38;
              const codeSize = tw >= 110 && th >= 75 ? 16 : tw >= 70 && th >= 48 ? 13 : 11;
              return (
                <g
                  key={st.ticker}
                  onClick={() => onSelectStock(st)}
                  className="cursor-pointer transition-opacity hover:opacity-85"
                >
                  <title>{`${st.code} [${st.exchange || "HOSE"}] (${st.name}) — Giá: ${fmtPrice(st.price)} (${fmtPct(st.change_pct)}) • GT: ${st.value_bn.toFixed(1)} tỷ • Bấm xem nhanh`}</title>
                  <rect
                    x={tr.x + 1}
                    y={tr.y + 1}
                    width={tw}
                    height={th}
                    rx={2}
                    fill={treemapTileFill(st)}
                  />
                  {showCode && (
                    <text
                      x={tr.x + 1 + tw / 2}
                      y={tr.y + 1 + th / 2 + (showPct ? -3 : 4)}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={codeSize}
                      fontWeight="700"
                      fontFamily="var(--font-inter)"
                    >
                      {st.code}
                    </text>
                  )}
                  {showPct && (
                    <text
                      x={tr.x + 1 + tw / 2}
                      y={tr.y + 1 + th / 2 + 12}
                      textAnchor="middle"
                      fill="rgba(255,255,255,0.92)"
                      fontSize="10.5"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      {fmtPct(st.change_pct)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

const UPCOMING_EVENTS = [
  { day: "30", dow: "T2 • 11", code: "VCB", desc: "Chốt danh sách lấy ý kiến cổ đông & kế hoạch tăng vốn 2026" },
  { day: "02", dow: "T4 • 12", code: "FPT", desc: "Tạm ứng cổ tức đợt 1 bằng tiền mặt, tỷ lệ 10% (1,000đ/CP)" },
  { day: "04", dow: "T6 • 12", code: "FED", desc: "Công bố dữ liệu việc làm Non-Farm Payrolls Mỹ & biến động DXY" },
  { day: "08", dow: "T3 • 12", code: "HPG", desc: "Báo cáo sản lượng tiêu thụ thép xây dựng & HRC tháng 11" },
  { day: "11", dow: "T6 • 12", code: "CPI", desc: "Công bố chỉ số lạm phát CPI Mỹ — biến ngoại sinh cho Vàng GC=F" },
];

const MARKET_NEWS = [
  { cat: "Thị trường", title: "Chiến lược phân bổ danh mục đa tài sản: Kết hợp Cổ phiếu tăng trưởng và Vàng phòng thủ", ago: "25 phút trước" },
  { cat: "Định lượng AI", title: "Vì sao tách xu hướng Log-Prophet giúp mạng LSTM không bị lệch pha khi thị trường vượt đỉnh?", ago: "42 phút trước" },
  { cat: "Vĩ mô", title: "Tỷ giá USD/VND và lợi suất trái phiếu ổn định hỗ trợ dòng tiền nhóm Ngân hàng & Chứng khoán", ago: "1 giờ trước" },
  { cat: "Hàng hóa", title: "Vàng quốc tế (GC=F) duy trì nền giá cao trước kỳ họp chính sách tiền tệ cuối năm", ago: "2 giờ trước" },
  { cat: "Tài sản số", title: "Thanh khoản Bitcoin 24/7 tăng tốc: Cách đọc dải bất định Monte Carlo 95% trong phiên biến động", ago: "3 giờ trước" },
];

export interface HotMarketNewsItem {
  id: string;
  cat: string;
  catLabel: string;
  title: string;
  summary: string;
  time: string;
  source: string;
  url?: string;
  imageUrl?: string;
  fallbackImageUrl?: string;
  tickers: string[];
  impactTone?: "positive" | "negative" | "watch";
  impactLabel?: string;
  aiBullets?: string[];
  paragraphs?: string[];
  isLive?: boolean;
}

export default function MarketTab({
  isDark,
  watchlist: externalWatchlist,
  initialData = null,
  onDataLoaded,
  initialHotNews,
  initialNewsUpdatedAt = "",
  onHotNewsLoaded,
  onToggleWatchlist,
  onForecastTicker,
  onSelectStock,
  onOpenTerminal,
  onOpenNews,
  onAskCopilot,
}: {
  isDark: boolean;
  watchlist?: string[];
  initialData?: MarketOverviewResponse | null;
  onDataLoaded?: (d: MarketOverviewResponse) => void;
  initialHotNews?: HotMarketNewsItem[];
  initialNewsUpdatedAt?: string;
  onHotNewsLoaded?: (items: HotMarketNewsItem[], updatedAt: string) => void;
  onToggleWatchlist?: (ticker: string) => void;
  onForecastTicker: (ticker: string, benchmarkFolder?: string | null) => void;
  onSelectStock: (stock: MarketStockItem) => void;
  onOpenTerminal: () => void;
  onOpenNews?: () => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const [data, setData] = useState<MarketOverviewResponse | null>(initialData ?? null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const [hotNews, setHotNews] = useState<HotMarketNewsItem[]>(initialHotNews ?? []);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState<string>(initialNewsUpdatedAt);
  const [loadingNews, setLoadingNews] = useState<boolean>(false);
  const [newsError, setNewsError] = useState<boolean>(false);
  const [highlightMode, setHighlightMode] = useState<"news" | "flow">("news");
  const [activeNewsModal, setActiveNewsModal] = useState<HotMarketNewsItem | null>(null);

  const [subView, setSubView] = useState<SubView>("all");
  const [selectedCardId, setSelectedCardId] = useState<string>("VNINDEX");
  const [heatMode, setHeatMode] = useState<"cap" | "val">("cap");

  // Chuyên trang Bảng cổ phiếu 3 sàn chuẩn FireAnt (/thi-truong/co-phieu)
  const [exchangeTab, setExchangeTab] = useState<ExchangeFilter>("ALL");
  const [boardCrit, setBoardCrit] = useState<BoardCriteria>("cap");
  const [minVal1Bn, setMinVal1Bn] = useState<boolean>(true);
  const [boardSearch, setBoardSearch] = useState<string>("");
  const [sectorFilter, setSectorFilter] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(30);
  const [quickStock, setQuickStock] = useState<MarketStockItem | null>(null);
  const [boardInsightTab, setBoardInsightTab] = useState<"auto" | "news">("auto");

  const [localWatchlist, setLocalWatchlist] = useState<string[]>(["VCB.VN", "FPT.VN", "HPG.VN", "GC=F"]);
  const watchlist = externalWatchlist ?? localWatchlist;
  const [liveStream, setLiveStream] = useState<boolean>(true);
  const [lastTickTs, setLastTickTs] = useState<string | null>(null);
  const [flashMap, setFlashMap] = useState<Record<string, "up" | "down">>({});
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const heatmapRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const impactRef = useRef<HTMLDivElement>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (externalWatchlist) return;
    try {
      const saved = localStorage.getItem("finquant_watchlist");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) setLocalWatchlist(parsed);
      }
    } catch {}
  }, [externalWatchlist]);

  const toggleWatch = (ticker: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (onToggleWatchlist) {
      onToggleWatchlist(ticker);
      return;
    }
    setLocalWatchlist((prev) => {
      const next = prev.includes(ticker) ? prev.filter((x) => x !== ticker) : [...prev, ticker];
      try {
        localStorage.setItem("finquant_watchlist", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const fetchHotNews = useCallback(async (force = false) => {
    setLoadingNews(true);
    setNewsError(false);
    const ctrl = new AbortController();
    const timerId = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch(`/api/news${force ? "?refresh=1" : ""}`, {
        signal: ctrl.signal,
      });
      if (res.ok) {
        const d = await res.json();
        const highlights: HotMarketNewsItem[] =
          Array.isArray(d.market_highlights) && d.market_highlights.length > 0
            ? d.market_highlights
            : Array.isArray(d.articles)
              ? d.articles.slice(0, 10)
              : [];
        if (highlights.length > 0) {
          setHotNews(highlights);
          if (d.updated_at) setNewsUpdatedAt(d.updated_at);
          onHotNewsLoaded?.(highlights, d.updated_at || "");
        } else {
          setNewsError(true);
        }
      } else {
        setNewsError(true);
      }
    } catch {
      setNewsError(true);
    } finally {
      clearTimeout(timerId);
      setLoadingNews(false);
    }
  }, [onHotNewsLoaded]);

  useEffect(() => {
    if (initialData && !data) {
      setData(initialData);
      setLoading(false);
    }
  }, [initialData, data]);

  useEffect(() => {
    if (initialHotNews && initialHotNews.length > 0 && hotNews.length === 0) {
      setHotNews(initialHotNews);
      if (initialNewsUpdatedAt) setNewsUpdatedAt(initialNewsUpdatedAt);
      setNewsError(false);
    }
  }, [initialHotNews, initialNewsUpdatedAt, hotNews.length]);

  const fetchMarket = async (force = false) => {
    if (force) {
      setRefreshing(true);
      fetchHotNews(true);
    }
    try {
      const res = await fetch(`/api/market-overview${force ? "?refresh=1" : ""}`);
      if (res.ok) {
        const d: MarketOverviewResponse = await res.json();
        setData(d);
        onDataLoaded?.(d);
      }
    } catch {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!initialData) {
      fetchMarket(false);
    }
    if (!initialHotNews || initialHotNews.length === 0) {
      fetchHotNews(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchHotNews]);

  useEffect(() => {
    if (!liveStream) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/market-stream");
      es.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          const ticks: {
            ticker: string;
            price: number;
            change: number;
            change_pct: number;
            vol_delta: number;
            direction: "up" | "down";
          }[] = payload.ticks || [];
          if (!ticks.length) return;
          setLastTickTs(payload.ts || null);
          const tickByTk = new Map(ticks.map((t) => [t.ticker, t]));
          const nextFlash: Record<string, "up" | "down"> = {};
          ticks.forEach((t) => {
            nextFlash[t.ticker] = t.direction;
          });
          setFlashMap(nextFlash);
          if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
          flashTimerRef.current = setTimeout(() => setFlashMap({}), 850);

          setData((prev) => {
            if (!prev) return prev;
            const updatedStocks = prev.stocks.map((s) => {
              const tk = tickByTk.get(s.ticker);
              if (!tk) return s;
              const newVol = s.volume + tk.vol_delta;
              return {
                ...s,
                price: tk.price,
                change: tk.change,
                change_pct: tk.change_pct,
                volume: newVol,
                value_bn: Number(((tk.price * newVol) / 1e9).toFixed(1)),
              };
            });
            const updatedCards = prev.index_cards.map((c) => {
              const tk = tickByTk.get(c.id);
              if (!tk) return c;
              return {
                ...c,
                price: tk.price,
                change: tk.change,
                change_pct: tk.change_pct,
              };
            });
            return {
              ...prev,
              stocks: updatedStocks,
              index_cards: updatedCards,
            };
          });
        } catch {}
      };
    } catch {}
    return () => {
      if (es) es.close();
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, [liveStream]);

  useEffect(() => {
    if (!autoRefresh) return;
    const tMarket = setInterval(() => fetchMarket(false), 60000);
    const tNews = setInterval(() => fetchHotNews(false), 120000);
    return () => {
      clearInterval(tMarket);
      clearInterval(tNews);
    };
  }, [autoRefresh, fetchHotNews]);

  const activeCard: MarketIndexCard | null = useMemo(() => {
    if (!data?.index_cards?.length) return null;
    return data.index_cards.find((c) => c.id === selectedCardId) || data.index_cards[0];
  }, [data, selectedCardId]);

  const sectorGroups = useMemo(() => {
    const map = new Map<string, MarketStockItem[]>();
    (data?.stocks ?? []).forEach((s) => {
      const arr = map.get(s.sector) ?? [];
      arr.push(s);
      map.set(s.sector, arr);
    });
    return Array.from(map.entries());
  }, [data]);

  const impactPos = useMemo(
    () =>
      [...(data?.stocks ?? [])]
        .filter((s) => s.impact > 0)
        .sort((a, b) => b.impact - a.impact)
        .slice(0, 4),
    [data]
  );
  const impactNeg = useMemo(
    () =>
      [...(data?.stocks ?? [])]
        .filter((s) => s.impact < 0)
        .sort((a, b) => a.impact - b.impact)
        .slice(0, 4),
    [data]
  );

  const foreignBuyers = useMemo(
    () =>
      [...(data?.stocks ?? [])]
        .filter((s) => s.foreign_net_bn > 0)
        .sort((a, b) => b.foreign_net_bn - a.foreign_net_bn)
        .slice(0, 8),
    [data]
  );
  const foreignSellers = useMemo(
    () =>
      [...(data?.stocks ?? [])]
        .filter((s) => s.foreign_net_bn < 0)
        .sort((a, b) => a.foreign_net_bn - b.foreign_net_bn)
        .slice(0, 8),
    [data]
  );

  const trendingStocks = useMemo(
    () => [...(data?.stocks ?? [])].sort((a, b) => b.value_bn - a.value_bn).slice(0, 8),
    [data]
  );

  // Tập cổ phiếu thanh khoản GT ≥ 1 tỷ (hoặc toàn bộ nếu đầu phiên chưa khớp tới 1 tỷ)
  const liquidPool = useMemo(() => {
    const all = data?.stocks ?? [];
    const over1Bn = all.filter((s) => s.value_bn >= 1);
    return over1Bn.length >= 5 ? over1Bn : all;
  }, [data]);

  const topGainer1Bn = useMemo(() => {
    if (!liquidPool.length) return null;
    return [...liquidPool].sort((a, b) => b.change_pct - a.change_pct)[0] || null;
  }, [liquidPool]);

  const topLoser1Bn = useMemo(() => {
    if (!liquidPool.length) return null;
    return [...liquidPool].sort((a, b) => a.change_pct - b.change_pct)[0] || null;
  }, [liquidPool]);

  const volSpikeTop6 = useMemo(() => {
    return [...liquidPool]
      .sort((a, b) => (b.vol_ratio ?? 1) - (a.vol_ratio ?? 1))
      .slice(0, 6);
  }, [liquidPool]);

  const exchangeCounts = useMemo(() => {
    const all = data?.stocks ?? [];
    return {
      ALL: all.length,
      HOSE: all.filter((s) => (s.exchange || "HOSE") === "HOSE").length,
      HNX: all.filter((s) => s.exchange === "HNX").length,
      UPCoM: all.filter((s) => s.exchange === "UPCoM").length,
      VN30: all.filter((s) => s.is_vn30).length,
    };
  }, [data]);

  const filteredBoardStocks = useMemo(() => {
    let rows = [...(data?.stocks ?? [])];

    // 1. Lọc theo Sàn / Rổ
    if (exchangeTab === "HOSE") rows = rows.filter((s) => (s.exchange || "HOSE") === "HOSE");
    else if (exchangeTab === "HNX") rows = rows.filter((s) => s.exchange === "HNX");
    else if (exchangeTab === "UPCoM") rows = rows.filter((s) => s.exchange === "UPCoM");
    else if (exchangeTab === "VN30") rows = rows.filter((s) => s.is_vn30);

    // 2. Lọc theo ngành nếu có chọn nhanh từ biểu đồ ngành
    if (sectorFilter) {
      rows = rows.filter((s) => s.sector === sectorFilter);
    }

    // 3. Lọc theo từ khóa tìm kiếm
    const q = boardSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q)
      );
    }

    // 4. Lọc GT ≥ 1 tỷ (trừ khi tất cả mã đang = 0 ngoài giờ/reset phiên)
    if (minVal1Bn && rows.some((s) => s.value_bn >= 1)) {
      rows = rows.filter((s) => s.value_bn >= 1);
    }

    // 5. Tiêu chí lọc & sắp xếp chuẩn 8 pill FireAnt
    if (boardCrit === "cap") {
      rows.sort((a, b) => (b.market_cap_bn ?? b.weight) - (a.market_cap_bn ?? a.weight));
    } else if (boardCrit === "liquidity") {
      rows.sort((a, b) => b.value_bn - a.value_bn);
    } else if (boardCrit === "gainers") {
      rows.sort((a, b) => b.change_pct - a.change_pct);
    } else if (boardCrit === "losers") {
      rows.sort((a, b) => a.change_pct - b.change_pct);
    } else if (boardCrit === "fgn_buy") {
      const pos = rows.filter((s) => s.foreign_net_bn > 0);
      rows = (pos.length > 0 ? pos : rows).sort((a, b) => b.foreign_net_bn - a.foreign_net_bn);
    } else if (boardCrit === "fgn_sell") {
      const neg = rows.filter((s) => s.foreign_net_bn < 0);
      rows = (neg.length > 0 ? neg : rows).sort((a, b) => a.foreign_net_bn - b.foreign_net_bn);
    } else if (boardCrit === "vol_spike") {
      rows.sort((a, b) => (b.vol_ratio ?? 1) - (a.vol_ratio ?? 1));
    } else if (boardCrit === "watched") {
      rows.sort((a, b) => {
        const aw = watchlist.includes(a.ticker) ? 1 : 0;
        const bw = watchlist.includes(b.ticker) ? 1 : 0;
        if (bw !== aw) return bw - aw;
        return b.value_bn + Math.abs(b.change_pct) * 35 - (a.value_bn + Math.abs(a.change_pct) * 35);
      });
    }

    return rows;
  }, [data, exchangeTab, sectorFilter, boardSearch, minVal1Bn, boardCrit, watchlist]);

  const activeQuickStock = useMemo(() => {
    if (!quickStock || !data?.stocks) return quickStock;
    return data.stocks.find((s) => s.ticker === quickStock.ticker) || quickStock;
  }, [quickStock, data]);

  const [sessionNow, setSessionNow] = useState<Date | null>(null);
  useEffect(() => {
    setSessionNow(new Date());
    const id = setInterval(() => setSessionNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  const sessionInfo: MarketSessionInfo | null = useMemo(() => {
    if (!sessionNow) return null;
    return getMarketSessionInfo(sessionNow, subViewToSessionScope(subView));
  }, [sessionNow, subView]);

  if (loading || !data) {
    return (
      <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/90">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
          Đang tải toàn cảnh thị trường 3 sàn (HOSE, HNX, UPCoM) &amp; liên thị trường...
        </div>
      </div>
    );
  }

  const { breadth, sectors } = data;
  const topSector = sectors[0];
  const worstSector = sectors[sectors.length - 1];
  const maxImpact = Math.max(
    ...impactPos.map((x) => Math.abs(x.impact)),
    ...impactNeg.map((x) => Math.abs(x.impact)),
    0.5
  );
  const maxFgn = Math.max(
    ...foreignBuyers.map((x) => Math.abs(x.foreign_net_bn)),
    ...foreignSellers.map((x) => Math.abs(x.foreign_net_bn)),
    10
  );
  const maxSectorAbs = Math.max(...sectors.map((s) => Math.abs(s.change_pct)), 1);
  const maxVolSpike = Math.max(...volSpikeTop6.map((s) => s.vol_ratio ?? 1), 1.5);

  const jumpToBoardCriteria = (crit: BoardCriteria, ex: ExchangeFilter = "ALL") => {
    setExchangeTab(ex);
    setBoardCrit(crit);
    setVisibleCount(30);
    setTimeout(() => {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  };

  const headerMeta: Record<SubView, { badge: string; title: string; subtitle: string }> = {
    all: {
      badge: data.live_source
        ? `Trực tuyến 3 sàn (${data.stocks.length} mã HOSE · HNX · UPCoM)`
        : "Dữ liệu kiểm định & tham chiếu",
      title: "Thị trường chứng khoán hôm nay",
      subtitle: `Tổng hợp ${data.stocks.length} mã niêm yết 3 sàn (HOSE, HNX, UPCoM), Phái sinh, Hàng hóa & Tài sản số • Bấm vào mã bất kỳ để Xem nhanh hoặc chạy Dự đoán AI.`,
    },
    stocks: {
      badge: `3 sàn trực tuyến (${data.stocks.length} mã HOSE · HNX · UPCoM)`,
      title: "Cổ phiếu hôm nay",
      subtitle:
        "Tăng mạnh, thanh khoản, khối ngoại và đột biến khối lượng trên HOSE, HNX, UPCoM — chọn tiêu chí để lọc nhanh hoặc bấm Dự đoán ở cuối dòng.",
    },
    derivatives: {
      badge: data.derivatives?.live_feed
        ? "Khớp lệnh Phái sinh HNX trực tuyến"
        : "Lịch kỳ hạn HNX & Chỉ số cơ sở VN30",
      title: "Phái sinh",
      subtitle:
        "Hợp đồng tương lai chỉ số VN30, VN100: giá khớp, độ lệch basis (F1M − VN30), khối lượng khớp và lịch đáo hạn Thứ Năm tuần thứ ba.",
    },
    commodities: {
      badge: `Giao dịch quốc tế (${(data.commodities ?? []).length} mặt hàng MXV / Quốc tế)`,
      title: "Hàng hóa",
      subtitle:
        "Nông sản, nguyên liệu công nghiệp, kim loại, năng lượng giao dịch quốc tế: mỗi hàng hóa một dòng, kỳ hạn, đơn vị và nhóm cổ phiếu Việt Nam liên quan.",
    },
    crypto: {
      badge: "Giao dịch liên tục 24/7 • Định giá USD",
      title: "Tài sản số",
      subtitle:
        "Các tài sản số vốn hóa lớn nhất thị trường: giá USD, biến động 24 giờ, tỷ trọng Bitcoin (BTC Dominance). Mặc định bỏ stablecoin khỏi bảng tăng, giảm.",
    },
    events: {
      badge: "Cập nhật 30–45 ngày tới • Cổng sự kiện VSD & Sở GDCK",
      title: "Lịch sự kiện và chia cổ tức",
      subtitle:
        "Lịch chia cổ tức tiền mặt, cổ phiếu, phát hành thêm và lịch thị trường: đáo hạn phái sinh, hạn công bố báo cáo tài chính.",
    },
    watchlist: {
      badge: `Danh sách theo dõi cá nhân (${watchlist.length} mã đã lưu)`,
      title: "Watchlist",
      subtitle:
        "Các mã bạn theo dõi: giá, biến động, khối ngoại, sự kiện sắp tới và nút Dự đoán AI trực tiếp trên từng mã.",
    },
  };

  const curHdr = headerMeta[subView];
  const updatedHmMatch = (data.updated_at || "").match(/\d{2}:\d{2}/);
  const updatedHm = updatedHmMatch ? updatedHmMatch[0] : data.updated_at;

  return (
    <div className="space-y-6">
      {/* ================= 1. HEADER THỊ TRƯỜNG + 7 SUB-TABS CHUẨN FIREANT ================= */}
      <section className="fade-up space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="mb-2.5 inline-flex flex-wrap items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3.5 py-1 text-[11.5px] font-medium text-slate-600 shadow-sm dark:border-white/[0.1] dark:bg-obsidian-900/95 dark:text-slate-300">
              {sessionInfo ? (
                <>
                  {sessionInfo.tone === "open" ? (
                    <span className="live-pulse-dot" />
                  ) : sessionInfo.tone === "lunch" ? (
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
                  ) : sessionInfo.tone === "after_hours" ? (
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.65)]" />
                  ) : (
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500" />
                  )}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {sessionInfo.statusLabel}
                  </span>
                  <span className="text-slate-300 dark:text-white/20">|</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {sessionInfo.detailLabel}
                  </span>
                </>
              ) : (
                <>
                  <span className="live-pulse-dot" />
                  <span>{curHdr.badge}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {curHdr.title}
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              {sessionInfo
                ? `${sessionInfo.dateLine} · cập nhật ${updatedHm}`
                : `Cập nhật lúc ${data.updated_at}`}{" "}
              · {curHdr.badge}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500/90 dark:text-slate-400/90 sm:text-[13px]">
              {curHdr.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onOpenTerminal}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:border-sky-400 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-200"
            >
              <Monitor className="h-3.5 w-3.5 text-sky-400" />
              Mở FinQuant Terminal
            </button>
            <button
              onClick={() => setSubView("watchlist")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:border-amber-400 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-200"
            >
              <Star className="h-3.5 w-3.5 text-amber-400" />
              Watchlist ({watchlist.length})
            </button>
            <button
              onClick={() => setLiveStream((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                liveStream
                  ? "border-sky-500/45 bg-sky-500/12 text-sky-600 dark:text-sky-400"
                  : "border-slate-300 bg-white text-slate-500 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-400"
              }`}
              title="Luồng đẩy giá SSE Realtime liên tục"
            >
              ⚡ SSE Live{lastTickTs && liveStream ? ` (${lastTickTs})` : liveStream ? ": BẬT" : ": TẮT"}
            </button>
            <button
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                autoRefresh
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-slate-300 bg-white text-slate-500 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-400"
              }`}
            >
              Auto 60s: {autoRefresh ? "BẬT" : "TẮT"}
            </button>
            <button
              onClick={() => fetchMarket(true)}
              disabled={refreshing}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:border-sky-400 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-200"
              title="Làm mới ngay"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-sky-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* Thanh 7 Sub-tabs chuẩn FireAnt (Tổng quan | Cổ phiếu | Phái sinh | Hàng hóa | Tài sản số | Sự kiện | Watchlist) */}
        <nav
          aria-label="Thị trường"
          className="flex items-center gap-6 overflow-x-auto border-b border-slate-200 dark:border-white/[0.08]"
        >
          {(
            [
              { id: "all", label: "Tổng quan" },
              { id: "stocks", label: "Cổ phiếu" },
              { id: "derivatives", label: "Phái sinh" },
              { id: "commodities", label: "Hàng hóa" },
              { id: "crypto", label: "Tài sản số" },
              { id: "events", label: "Sự kiện" },
              { id: "watchlist", label: "Watchlist" },
            ] as { id: SubView; label: string }[]
          ).map((t) => {
            const on = subView === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubView(t.id)}
                className={`whitespace-nowrap border-b-2 pb-3 text-[13px] font-bold transition ${
                  on
                    ? "border-[#157cff] text-slate-900 dark:border-[#157cff] dark:text-white"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </section>

      {/* ================= CÁC CHUYÊN TRANG CON CHUẨN FIREANT ================= */}
      {subView === "derivatives" && (
        <DerivativesSubPage
          derivatives={data.derivatives}
          stocks={data.stocks}
          onForecastTicker={onForecastTicker}
          onSelectStock={onSelectStock}
        />
      )}

      {subView === "commodities" && (
        <CommoditiesSubPage
          commodities={data.commodities}
          stocks={data.stocks}
          onForecastTicker={onForecastTicker}
          onSelectStock={onSelectStock}
        />
      )}

      {subView === "crypto" && (
        <CryptoSubPage
          cryptoAssets={data.crypto_assets}
          watchlist={watchlist}
          onToggleWatch={toggleWatch}
          onForecastTicker={onForecastTicker}
        />
      )}

      {subView === "events" && (
        <EventsSubPage
          eventsFeed={data.events_feed}
          stocks={data.stocks}
          watchlist={watchlist}
          onForecastTicker={onForecastTicker}
          onSelectStock={onSelectStock}
        />
      )}

      {subView === "watchlist" && (
        <WatchlistSubPage
          data={data}
          watchlist={watchlist}
          onToggleWatch={toggleWatch}
          onForecastTicker={onForecastTicker}
          onSelectStock={onSelectStock}
        />
      )}

      {/* ================= 2. DẢI 6 THẺ CHỈ SỐ & ĐA TÀI SẢN (TỔNG QUAN) ================= */}
      {subView === "all" && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {data.index_cards.map((c, idx) => {
            const selected = activeCard?.id === c.id;
            const hasPx = c.price > 0;
            const up = c.change_pct >= 0;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedCardId(c.id)}
                style={{ animationDelay: `${idx * 0.05}s` }}
                className={`bento-card fade-up rounded-2xl border p-3.5 text-left ${
                  selected
                    ? "border-blue-500 bg-blue-500/[0.06] ring-1 ring-blue-500/40 dark:bg-[#131B2E]"
                    : "border-slate-200/90 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/90"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {c.title}
                    </div>
                    <div className="mt-0.5 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                      {hasPx ? fmtPrice(c.price, c.is_small) : "—"}
                    </div>
                  </div>
                  <MiniSpark values={c.spark} up={up} />
                </div>
                <div
                  className={`mt-1 font-mono text-xs font-bold ${
                    hasPx ? pctColor(c.change_pct) : "text-slate-400"
                  }`}
                >
                  {hasPx
                    ? `${c.change >= 0 ? "+" : ""}${fmtPrice(c.change, c.is_small)} (${fmtPct(c.change_pct)})`
                    : "Chờ cổng sàn"}
                </div>
                <div className="mt-1 truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                  {c.subtitle}
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* ================= 3. BIỂU ĐỒ PHIÊN + NHỊP THỊ TRƯỜNG + ĐIỂM NHẤN PHIÊN ================= */}
      {activeCard && subView === "all" && (
        <section className="grid gap-4 lg:grid-cols-12">
          {/* Cột trái 8 cols */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {activeCard.title}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <span className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                    {activeCard.price > 0 ? fmtPrice(activeCard.price, activeCard.is_small) : "—"}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                      activeCard.price <= 0
                        ? "bg-slate-500/15 text-slate-400"
                        : activeCard.change_pct >= 0
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-red-500/15 text-red-400"
                    }`}
                  >
                    {activeCard.price > 0
                      ? `${activeCard.change >= 0 ? "+" : ""}${fmtPrice(activeCard.change, activeCard.is_small)} • ${fmtPct(activeCard.change_pct)}`
                      : "Chờ cổng sàn"}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {activeCard.subtitle}
                  </span>
                </div>
              </div>

              <button
                onClick={() =>
                  onForecastTicker(
                    activeCard.forecast_ticker,
                    activeCard.forecast_ticker === "VCB.VN"
                      ? "VCB_VN"
                      : activeCard.forecast_ticker === "FPT.VN"
                        ? "FPT_VN"
                        : activeCard.forecast_ticker === "GC=F"
                          ? "GC_F"
                          : null
                  )
                }
                className="cta-white-pill inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-xs font-bold text-white dark:bg-white dark:text-[#090C12]"
              >
                <Zap className="h-3.5 w-3.5" />
                Dự báo AI (
                {activeCard.forecast_ticker === "VNINDEX"
                  ? "VN-Index"
                  : activeCard.forecast_ticker === "VN30"
                    ? "VN30-Index"
                    : activeCard.forecast_ticker}
                )
              </button>
            </div>

            <div className="mt-2">
              <SessionAreaChart
                history={activeCard.history}
                isPositive={activeCard.change_pct >= 0}
                isSmall={activeCard.is_small}
                isDark={isDark}
              />
            </div>

            {/* Khối NHỊP THỊ TRƯỜNG kiểu FireAnt */}
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-950/65">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-sky-500">
                  <Sparkles className="h-3.5 w-3.5" /> Nhịp thị trường
                </span>
                <span className="text-slate-400">Tự động tổng hợp • Không phải khuyến nghị đầu tư</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Rổ cổ phiếu lớn ghi nhận{" "}
                <b className="text-slate-900 dark:text-white">
                  {breadth.adv} mã tăng / {breadth.dec} mã giảm
                </b>{" "}
                với tổng giá trị giao dịch đạt{" "}
                <b className="font-mono">{breadth.total_val_bn.toLocaleString("en-US")} tỷ đồng</b>{" "}
                ({breadth.liq_ratio_pct}% trung bình 20 phiên).
                {data.foreign_real ? (
                  <>
                    {" "}Khối ngoại{" "}
                    <b className={breadth.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"}>
                      {breadth.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"}{" "}
                      {Math.abs(breadth.foreign_net_bn).toFixed(1)} tỷ
                    </b>
                    {foreignBuyers[0]
                      ? `, tâm điểm tại ${foreignBuyers[0].code} (+${foreignBuyers[0].foreign_net_bn} tỷ)`
                      : ""}
                    .
                  </>
                ) : (
                  " Dữ liệu giá & khối lượng lấy trực tiếp từ Yahoo Finance."
                )}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                {topSector && (
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 dark:border-white/[0.08] dark:bg-obsidian-900">
                    Ngành dẫn dắt: <b>{topSector.name}</b>{" "}
                    <span className="font-mono text-emerald-400">{fmtPct(topSector.change_pct)}</span>
                  </span>
                )}
                {worstSector && (
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 dark:border-white/[0.08] dark:bg-obsidian-900">
                    Ngành yếu nhất: <b>{worstSector.name}</b>{" "}
                    <span className={`font-mono ${pctColor(worstSector.change_pct)}`}>
                      {fmtPct(worstSector.change_pct)}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Cột phải 4 cols: Điểm nhấn & Tin nóng Chứng khoán liên tục */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-4">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/15 text-rose-500 dark:text-rose-400">
                    <Flame className="h-3.5 w-3.5" />
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Điểm nhấn Chứng khoán
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9.5px] font-bold text-emerald-500 dark:text-emerald-400">
                    <span className="live-pulse-dot !h-1.5 !w-1.5" />
                    LIVE
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <div className="inline-flex rounded-lg border border-slate-200/90 bg-slate-100 p-0.5 text-[10.5px] font-bold dark:border-white/[0.08] dark:bg-obsidian-950">
                    <button
                      type="button"
                      onClick={() => setHighlightMode("news")}
                      className={`rounded-md px-2 py-0.5 transition ${
                        highlightMode === "news"
                          ? "bg-rose-500 text-white shadow-sm"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      Tin nóng
                    </button>
                    <button
                      type="button"
                      onClick={() => setHighlightMode("flow")}
                      className={`rounded-md px-2 py-0.5 transition ${
                        highlightMode === "flow"
                          ? "bg-sky-500 text-white shadow-sm"
                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      Dòng tiền
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchHotNews(true)}
                    disabled={loadingNews}
                    title="Quét tin nóng mới nhất ngay"
                    className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-sky-400 hover:text-sky-400 dark:border-white/[0.08] dark:bg-obsidian-950 dark:text-slate-300"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingNews ? "animate-spin text-sky-400" : ""}`} />
                  </button>
                </div>
              </div>

              {highlightMode === "news" ? (
                <div className="max-h-[385px] space-y-2.5 overflow-y-auto pr-1">
                  {hotNews.length === 0 ? (
                    loadingNews ? (
                      <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                        Đang quét tin nóng tác động chứng khoán...
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-center text-xs text-slate-400">
                        <span>
                          {newsError
                            ? "Không kết nối được luồng tin RSS lúc này."
                            : "Chưa có tin nóng phù hợp trong phiên."}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fetchHotNews(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[11px] font-bold text-sky-400 transition hover:bg-sky-500/20"
                          >
                            <RefreshCw className="h-3 w-3" /> Thử quét lại
                          </button>
                          <button
                            type="button"
                            onClick={() => setHighlightMode("flow")}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-500 hover:border-sky-400 dark:border-white/[0.1] dark:text-slate-300"
                          >
                            Xem Dòng tiền
                          </button>
                        </div>
                      </div>
                    )
                  ) : (
                    hotNews.slice(0, 7).map((item, idx) => {
                      const tone = item.impactTone || "watch";
                      const badgeCls =
                        tone === "positive"
                          ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-500 dark:text-emerald-400"
                          : tone === "negative"
                            ? "border-rose-500/35 bg-rose-500/12 text-rose-500 dark:text-rose-400"
                            : "border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-400";
                      const badgeIcon = tone === "positive" ? "▲" : tone === "negative" ? "▼" : "⚡";

                      return (
                        <div
                          key={item.id || idx}
                          onClick={() => setActiveNewsModal(item)}
                          className="group cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/75 p-2.5 transition hover:border-sky-400/50 hover:bg-white dark:border-white/[0.07] dark:bg-obsidian-950/70 dark:hover:border-sky-400/40 dark:hover:bg-obsidian-950"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-bold ${badgeCls}`}>
                              <span>{badgeIcon}</span>
                              <span>{item.impactLabel || "Tác động CK"}</span>
                            </span>
                            <span className="truncate text-slate-400">
                              {item.source} • {item.time}
                            </span>
                          </div>

                          <div className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-900 transition group-hover:text-sky-500 dark:text-slate-100 dark:group-hover:text-sky-400">
                            {item.title}
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              {(item.tickers || []).slice(0, 3).map((code) => {
                                const st = data.stocks.find(
                                  (s) => s.code === code || s.ticker === `${code}.VN`
                                );
                                return (
                                  <button
                                    key={code}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (st) {
                                        onSelectStock(st);
                                      } else {
                                        onForecastTicker(`${code}.VN`, null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold transition hover:border-sky-400 dark:border-white/[0.09] dark:bg-obsidian-900"
                                  >
                                    <span className="text-slate-800 dark:text-white">{code}</span>
                                    {st && (
                                      <span className={pctColor(st.change_pct)}>
                                        {fmtPct(st.change_pct)}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-2 text-[10.5px] font-semibold">
                              {onAskCopilot && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onAskCopilot(
                                      `Phân tích tác động của tin tức "${item.title}" lên cổ phiếu ${(item.tickers || []).join(", ")} và VN-Index`
                                    );
                                  }}
                                  className="text-sky-500 hover:underline dark:text-sky-400"
                                >
                                  Hỏi AI
                                </button>
                              )}
                              {item.url && (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 text-slate-400 hover:text-sky-400"
                                  title="Đọc bài báo gốc"
                                >
                                  <span>Gốc</span>
                                  <ArrowUpRight className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-xs leading-relaxed">
                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-400">
                      <RefreshCw className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-slate-700 dark:text-slate-200">
                        <b>
                          Khối ngoại {breadth.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"}{" "}
                          {Math.abs(breadth.foreign_net_bn).toFixed(0)} tỷ
                        </b>
                        , tập trung tại{" "}
                        {foreignBuyers.slice(0, 2).map((b, i) => (
                          <span key={b.code}>
                            {i > 0 && " và "}
                            <b>{b.code}</b>{" "}
                            <span className="font-mono text-emerald-400">(+{b.foreign_net_bn} tỷ)</span>
                          </span>
                        ))}
                        .
                      </p>
                      <button
                        onClick={() => jumpToBoardCriteria("fgn_buy")}
                        className="mt-0.5 font-semibold text-sky-400 hover:underline"
                      >
                        Khối ngoại →
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-400">
                      <TrendingUp className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-slate-700 dark:text-slate-200">
                        {impactPos.slice(0, 3).map((s, i) => (
                          <span key={s.code}>
                            {i > 0 && ", "}
                            <b>{s.code}</b>{" "}
                            <span className="font-mono text-emerald-400">(+{s.impact.toFixed(2)})</span>
                          </span>
                        ))}{" "}
                        đóng góp tích cực nhất lên chỉ số chung.
                      </p>
                      <button
                        onClick={() => impactRef.current?.scrollIntoView({ behavior: "smooth" })}
                        className="mt-0.5 font-semibold text-sky-400 hover:underline"
                      >
                        Tác động lên chỉ số →
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-400">
                      <Layers className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-slate-700 dark:text-slate-200">
                        <b>{topSector?.name}</b>{" "}
                        <span className="font-mono text-emerald-400">
                          ({fmtPct(topSector?.change_pct ?? 0)})
                        </span>{" "}
                        dẫn đầu hiệu suất ngành; chiều ngược lại là <b>{worstSector?.name}</b>{" "}
                        <span className={`font-mono ${pctColor(worstSector?.change_pct ?? 0)}`}>
                          ({fmtPct(worstSector?.change_pct ?? 0)})
                        </span>
                        .
                      </p>
                      <button
                        onClick={() => heatmapRef.current?.scrollIntoView({ behavior: "smooth" })}
                        className="mt-0.5 font-semibold text-sky-400 hover:underline"
                      >
                        Bản đồ ngành →
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-400">
                      <Activity className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-slate-700 dark:text-slate-200">
                        <b>Thanh khoản đạt {breadth.total_val_bn.toLocaleString("en-US")} tỷ</b>, tương
                        đương <b className="font-mono">{breadth.liq_ratio_pct}%</b> mức trung bình 20
                        phiên gần nhất.
                      </p>
                      <button
                        onClick={() => onForecastTicker("VCB.VN", "VCB_VN")}
                        className="mt-0.5 font-semibold text-sky-400 hover:underline"
                      >
                        Mở mô hình dự báo AI →
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[10.5px] text-slate-400 dark:border-white/[0.06]">
              <span>
                {highlightMode === "news"
                  ? `Tự động quét 2 phút • ${newsUpdatedAt ? newsUpdatedAt.split(" ")[0] : data.updated_at}`
                  : `Tự động từ số liệu ${data.updated_at}`}
              </span>
              {onOpenNews && (
                <button
                  type="button"
                  onClick={onOpenNews}
                  className="font-semibold text-sky-500 hover:underline dark:text-sky-400"
                >
                  Tất cả tin nóng →
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================= 4A. DẢI 5 THẺ TỔNG QUAN 3 SÀN CHUẨN FIREANT (/thi-truong/co-phieu) ================= */}
      {(subView === "all" || subView === "stocks") && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Card 1: Độ rộng (3 sàn) */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {breadth.is_full_3_exchanges ? "Độ rộng (3 sàn)" : "Độ rộng rổ niêm yết"}
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                <span className="text-emerald-400">{breadth.adv}</span>
                <span className="text-slate-400">·</span>
                <span className="text-red-400">{breadth.dec}</span>
                <span className="font-sans text-[11px] font-medium text-slate-400">
                  tăng · giảm
                </span>
              </div>
              <div className="mt-1.5 inline-flex items-center rounded-md bg-amber-500/12 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-500 dark:text-amber-400">
                {breadth.unch} đứng giá
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
              HOSE{" "}
              <b className="font-mono text-emerald-400">{breadth.hose_adv ?? breadth.adv}</b> tăng ·{" "}
              <b className="font-mono text-red-400">{breadth.hose_dec ?? breadth.dec}</b> giảm
            </div>
          </div>

          {/* Card 2: Thanh khoản (3 sàn) */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {breadth.is_full_3_exchanges ? "Thanh khoản (3 sàn)" : "Thanh khoản khớp lệnh"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {breadth.total_val_bn.toLocaleString("en-US", { maximumFractionDigits: 1 })}{" "}
                <span className="font-sans text-xs font-medium text-slate-400">tỷ</span>
              </div>
              <div
                className={`mt-1.5 inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                  breadth.liq_ratio_pct >= 100
                    ? "bg-emerald-500/12 text-emerald-400"
                    : "bg-amber-500/12 text-amber-400"
                }`}
              >
                {breadth.liq_ratio_pct >= 100 ? "+" : ""}
                {(breadth.liq_ratio_pct - 100).toFixed(0)}% so với TB20
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
              HOSE{" "}
              <b className="font-mono text-slate-800 dark:text-slate-200">
                {(breadth.hose_val_bn ?? breadth.total_val_bn).toLocaleString("en-US", {
                  maximumFractionDigits: 0,
                })}{" "}
                tỷ
              </b>{" "}
              · TB20{" "}
              <b className="font-mono text-slate-800 dark:text-slate-200">
                {(breadth.hose_avg20_val_bn ?? breadth.avg20_val_bn).toLocaleString("en-US", {
                  maximumFractionDigits: 0,
                })}{" "}
                tỷ
              </b>
            </div>
          </div>

          {/* Card 3: Khối ngoại (HOSE) */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Khối ngoại (HOSE)
              </div>
              {data.foreign_real ? (
                <>
                  <div
                    className={`mt-1.5 font-mono text-xl font-extrabold ${
                      breadth.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {breadth.foreign_net_bn >= 0 ? "+" : ""}
                    {breadth.foreign_net_bn.toFixed(1)}{" "}
                    <span className="font-sans text-xs font-medium text-slate-400">tỷ</span>
                  </div>
                  <div
                    className={`mt-1.5 inline-flex items-center rounded-md px-2 py-0.5 text-[10.5px] font-bold ${
                      breadth.foreign_net_bn >= 0
                        ? "bg-emerald-500/12 text-emerald-400"
                        : "bg-red-500/12 text-red-400"
                    }`}
                  >
                    {breadth.foreign_net_bn >= 0 ? "Mua ròng" : "Bán ròng"}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1.5 font-mono text-base font-extrabold text-slate-500 dark:text-slate-300">
                    Chờ cổng sàn
                  </div>
                  <div className="mt-1.5 inline-flex items-center rounded-md bg-slate-500/15 px-2 py-0.5 text-[10.5px] font-bold text-slate-400">
                    Không tự ước lượng
                  </div>
                </>
              )}
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
              {data.foreign_real ? (
                <>
                  Mua{" "}
                  <b className="font-mono text-emerald-400">
                    {breadth.foreign_buy_bn.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </b>{" "}
                  · bán{" "}
                  <b className="font-mono text-red-400">
                    {breadth.foreign_sell_bn.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </b>{" "}
                  tỷ
                </>
              ) : (
                "Chỉ hiển thị khi API sàn HOSE phản hồi"
              )}
            </div>
          </div>

          {/* Card 4: Tăng mạnh nhất (GT ≥ 1 tỷ) */}
          <button
            type="button"
            onClick={() => topGainer1Bn && setQuickStock(topGainer1Bn)}
            className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 text-left transition hover:border-emerald-500/50 dark:border-white/[0.08] dark:bg-obsidian-900/90"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <span>Tăng mạnh nhất (GT ≥ 1 tỷ)</span>
                {topGainer1Bn?.exchange && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400">
                    {topGainer1Bn.exchange}
                  </span>
                )}
              </div>
              {topGainer1Bn ? (
                <>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                      {topGainer1Bn.code}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                        topGainer1Bn.is_ceiling
                          ? "bg-purple-500/20 text-purple-300"
                          : "bg-emerald-500/15 text-emerald-400"
                      }`}
                    >
                      {fmtPct(topGainer1Bn.change_pct)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-400">
                    {topGainer1Bn.name}
                  </div>
                </>
              ) : (
                <div className="mt-2 text-xs text-slate-400">Đang cập nhật</div>
              )}
            </div>
            {topGainer1Bn && (
              <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                Giá <b className="text-slate-800 dark:text-slate-200">{fmtStockThousand(topGainer1Bn.price)}</b> · GT{" "}
                <b className="text-slate-800 dark:text-slate-200">{topGainer1Bn.value_bn.toFixed(1)} tỷ</b>
              </div>
            )}
          </button>

          {/* Card 5: Giảm mạnh nhất (GT ≥ 1 tỷ) */}
          <button
            type="button"
            onClick={() => topLoser1Bn && setQuickStock(topLoser1Bn)}
            className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 text-left transition hover:border-red-500/50 dark:border-white/[0.08] dark:bg-obsidian-900/90"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <span>Giảm mạnh nhất (GT ≥ 1 tỷ)</span>
                {topLoser1Bn?.exchange && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400">
                    {topLoser1Bn.exchange}
                  </span>
                )}
              </div>
              {topLoser1Bn ? (
                <>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                      {topLoser1Bn.code}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                        topLoser1Bn.is_floor
                          ? "bg-cyan-500/20 text-cyan-300"
                          : "bg-red-500/15 text-red-400"
                      }`}
                    >
                      {fmtPct(topLoser1Bn.change_pct)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-400">
                    {topLoser1Bn.name}
                  </div>
                </>
              ) : (
                <div className="mt-2 text-xs text-slate-400">Đang cập nhật</div>
              )}
            </div>
            {topLoser1Bn && (
              <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                Giá <b className="text-slate-800 dark:text-slate-200">{fmtStockThousand(topLoser1Bn.price)}</b> · GT{" "}
                <b className="text-slate-800 dark:text-slate-200">{topLoser1Bn.value_bn.toFixed(1)} tỷ</b>
              </div>
            )}
          </button>
        </section>
      )}

      {/* ================= 4B. BA CỘT PHÂN TÍCH: ĐIỂM NHẤN 3 SÀN / ĐỘT BIẾN KHỐI LƯỢNG / HIỆU SUẤT NGÀNH ================= */}
      {(subView === "all" || subView === "stocks") && (
        <section className="grid gap-4 lg:grid-cols-12">
          {/* Cột 1 (4 cols): Điểm nhấn 3 sàn + Tin nóng CK */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-4">
            <div>
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Điểm nhấn</h3>
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-400">
                    {boardInsightTab === "auto" ? "Tự động" : "Tin nóng 45s"}
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10.5px] font-bold dark:border-white/[0.08] dark:bg-obsidian-950">
                  <button
                    type="button"
                    onClick={() => setBoardInsightTab("auto")}
                    className={`rounded-md px-2 py-0.5 transition ${
                      boardInsightTab === "auto"
                        ? "bg-sky-500 text-white"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    Tự động 3 sàn
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoardInsightTab("news")}
                    className={`rounded-md px-2 py-0.5 transition ${
                      boardInsightTab === "news"
                        ? "bg-rose-500 text-white"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    Tin nóng CK
                  </button>
                </div>
              </div>

              {boardInsightTab === "auto" ? (
                <div className="space-y-3.5 text-xs leading-relaxed">
                  {/* Bullet 1: Độ rộng 3 sàn */}
                  <div className="flex gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                    <p className="text-slate-700 dark:text-slate-200">
                      Độ rộng {breadth.is_full_3_exchanges ? "3 sàn" : "rổ niêm yết"}{" "}
                      <b>{breadth.adv >= breadth.dec ? "nghiêng về bên mua" : "nghiêng về bên bán"}</b> (
                      <span className="font-mono text-emerald-400">{breadth.adv}</span> mã tăng /{" "}
                      <span className="font-mono text-red-400">{breadth.dec}</span> mã giảm); thanh khoản
                      đạt{" "}
                      <b className="font-mono">
                        {breadth.total_val_bn.toLocaleString("en-US", { maximumFractionDigits: 1 })} tỷ
                      </b>{" "}
                      ({breadth.liq_ratio_pct}% TB20).
                    </p>
                  </div>

                  {/* Bullet 2: Mã dẫn đầu chiều tăng */}
                  {topGainer1Bn && (
                    <div className="flex gap-2.5">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-purple-400" />
                      <div>
                        <p className="text-slate-700 dark:text-slate-200">
                          <b className="font-mono">{topGainer1Bn.code}</b> (
                          <span className={`font-mono font-bold ${stockPriceColor(topGainer1Bn)}`}>
                            {fmtPct(topGainer1Bn.change_pct)}
                            {topGainer1Bn.is_ceiling ? ", trần" : ""}
                          </span>
                          ) dẫn đầu chiều tăng trong nhóm GT ≥ 1 tỷ, thanh khoản{" "}
                          <b className="font-mono">{topGainer1Bn.value_bn.toFixed(1)} tỷ</b>.
                        </p>
                        <button
                          type="button"
                          onClick={() => setQuickStock(topGainer1Bn)}
                          className="mt-0.5 font-semibold text-sky-400 hover:underline"
                        >
                          Xem nhanh →
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bullet 3: Đột biến khối lượng */}
                  {volSpikeTop6.length >= 3 && (
                    <div className="flex gap-2.5">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                      <div>
                        <p className="text-slate-700 dark:text-slate-200">
                          Khối lượng khớp lệnh đột biến tại{" "}
                          {volSpikeTop6.slice(0, 3).map((s, idx) => (
                            <span key={s.ticker}>
                              {idx > 0 && ", "}
                              <b className="font-mono">{s.code}</b>{" "}
                              <span className="font-mono text-amber-400">
                                ({(s.vol_ratio ?? 1).toFixed(1)}×)
                              </span>
                            </span>
                          ))}{" "}
                          so với TB20.
                        </p>
                        <button
                          type="button"
                          onClick={() => jumpToBoardCriteria("vol_spike")}
                          className="mt-0.5 font-semibold text-sky-400 hover:underline"
                        >
                          Xem đột biến khối lượng →
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bullet 4: Khối ngoại */}
                  <div className="flex gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-sky-400" />
                    <div>
                      {data.foreign_real && foreignBuyers.length > 0 ? (
                        <>
                          <p className="text-slate-700 dark:text-slate-200">
                            Khối ngoại mua ròng mạnh nhất tại{" "}
                            {foreignBuyers.slice(0, 2).map((b, idx) => (
                              <span key={b.ticker}>
                                {idx > 0 && " và "}
                                <b className="font-mono">{b.code}</b>{" "}
                                <span className="font-mono text-emerald-400">
                                  (+{b.foreign_net_bn.toFixed(1)} tỷ)
                                </span>
                              </span>
                            ))}
                            .
                          </p>
                          <button
                            type="button"
                            onClick={() => jumpToBoardCriteria("fgn_buy")}
                            className="mt-0.5 font-semibold text-sky-400 hover:underline"
                          >
                            Lọc NN mua ròng →
                          </button>
                        </>
                      ) : (
                        <p className="text-slate-500 dark:text-slate-400">
                          Dòng tiền khối ngoại đang chờ phiên khớp lệnh trực tiếp từ cổng sàn HOSE.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="max-h-[275px] space-y-2 overflow-y-auto pr-1">
                  {hotNews.slice(0, 5).map((item, idx) => (
                    <div
                      key={item.id || idx}
                      onClick={() => setActiveNewsModal(item)}
                      className="cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/75 p-2.5 transition hover:border-sky-400/50 dark:border-white/[0.07] dark:bg-obsidian-950/70"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-bold text-rose-400">
                          {item.impactLabel || "Tác động CK"}
                        </span>
                        <span>
                          {item.source} • {item.time}
                        </span>
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 border-t border-slate-200/70 pt-2.5 text-[10.5px] text-slate-400 dark:border-white/[0.06]">
              Tự động từ số liệu {data.updated_at}. Không phải khuyến nghị đầu tư.
            </div>
          </div>

          {/* Cột 2 (4 cols): Đột biến khối lượng (KL khớp so với TB20) */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-4">
            <div>
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div>
                  <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
                    Đột biến khối lượng
                  </h3>
                  <span className="ml-2 text-xs text-slate-400">KL khớp so với TB20</span>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToBoardCriteria("vol_spike")}
                  className="text-xs font-semibold text-sky-400 hover:underline"
                >
                  Xem tất cả →
                </button>
              </div>

              <div className="space-y-2.5">
                {volSpikeTop6.map((s) => {
                  const ratio = s.vol_ratio ?? 1;
                  const barPct = Math.max(12, Math.min(100, (ratio / maxVolSpike) * 100));
                  return (
                    <button
                      key={s.ticker}
                      type="button"
                      onClick={() => setQuickStock(s)}
                      className="group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left text-xs transition hover:bg-white/[0.05]"
                    >
                      <span className="w-11 shrink-0 font-mono font-bold text-slate-900 group-hover:text-sky-400 dark:text-white">
                        {s.code}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.07]">
                        <div
                          className="prog-grow h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right font-mono font-bold text-amber-400">
                        {ratio.toFixed(1)}×
                      </span>
                      <span
                        className={`w-16 shrink-0 text-right font-mono font-bold ${stockPriceColor(s)}`}
                      >
                        {fmtPct(s.change_pct)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 border-t border-slate-200/70 pt-2.5 text-[10.5px] text-slate-400 dark:border-white/[0.06]">
              Trong nhóm thanh khoản cao, GT ≥ 1 tỷ · cột giữa: số lần TB20
            </div>
          </div>

          {/* Cột 3 (4 cols): Hiệu suất ngành (ICB cấp 2) */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-4">
            <div>
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div>
                  <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
                    Hiệu suất ngành
                  </h3>
                  <span className="ml-2 text-xs text-slate-400">ICB cấp 2</span>
                </div>
                <button
                  type="button"
                  onClick={() => heatmapRef.current?.scrollIntoView({ behavior: "smooth" })}
                  className="text-xs font-semibold text-sky-400 hover:underline"
                >
                  Bản đồ nhiệt theo ngành →
                </button>
              </div>

              <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1">
                {sectors.map((sec) => {
                  const pos = sec.change_pct >= 0;
                  const wPct = Math.min(48, (Math.abs(sec.change_pct) / maxSectorAbs) * 48);
                  const isFiltered = sectorFilter === sec.name;
                  return (
                    <button
                      key={sec.name}
                      type="button"
                      onClick={() => {
                        setSectorFilter((prev) => (prev === sec.name ? null : sec.name));
                        setVisibleCount(30);
                        boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-1.5 py-0.5 text-left text-xs transition hover:bg-white/[0.05] ${
                        isFiltered ? "bg-sky-500/10 ring-1 ring-sky-500/40" : ""
                      }`}
                      title={`Bấm để lọc ngành ${sec.name} trên Bảng cổ phiếu`}
                    >
                      <span className="w-28 shrink-0 truncate text-slate-700 dark:text-slate-300">
                        {sec.name}
                      </span>
                      <div className="relative h-2 flex-1 rounded-full bg-slate-200 dark:bg-white/[0.06]">
                        <div className="absolute left-1/2 top-0 h-full w-px bg-slate-400/40 dark:bg-white/20" />
                        <div
                          className={`absolute top-0 h-full rounded-full ${
                            pos ? "bg-emerald-500" : "bg-red-500"
                          }`}
                          style={{
                            left: pos ? "50%" : `${50 - wPct}%`,
                            width: `${wPct}%`,
                          }}
                        />
                      </div>
                      <span className={`w-14 shrink-0 text-right font-mono font-bold ${pctColor(sec.change_pct)}`}>
                        {fmtPct(sec.change_pct)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 border-t border-slate-200/70 pt-2.5 text-[10.5px] text-slate-400 dark:border-white/[0.06]">
              Bấm vào một ngành bất kỳ để lọc nhanh trên Bảng cổ phiếu bên dưới
            </div>
          </div>
        </section>
      )}

      {/* ================= 5. BẢNG CỔ PHIẾU 3 SÀN (13 CỘT CHUẨN FIREANT /thi-truong/co-phieu) ================= */}
      {(subView === "all" || subView === "stocks") && (
        <section
          ref={boardRef}
          className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90"
        >
          {/* Thanh tiêu đề + 5 Tab Sàn (Tất cả / HOSE / HNX / UPCoM / VN30) + Tìm kiếm nhanh */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5 dark:border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Bảng cổ phiếu
              </h2>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-slate-300">
                {filteredBoardStocks.length} mã
              </span>
              {sectorFilter && (
                <button
                  type="button"
                  onClick={() => setSectorFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/12 px-2.5 py-0.5 text-xs font-bold text-sky-400"
                >
                  <span>Ngành: {sectorFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* 5 Tab Sàn / Rổ */}
              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-white/[0.08] dark:bg-obsidian-950">
                {(
                  [
                    { id: "ALL", label: "Tất cả", cnt: exchangeCounts.ALL },
                    { id: "HOSE", label: "HOSE", cnt: exchangeCounts.HOSE },
                    { id: "HNX", label: "HNX", cnt: exchangeCounts.HNX },
                    { id: "UPCoM", label: "UPCoM", cnt: exchangeCounts.UPCoM },
                    { id: "VN30", label: "VN30", cnt: exchangeCounts.VN30 },
                  ] as { id: ExchangeFilter; label: string; cnt: number }[]
                ).map((tab) => {
                  const active = exchangeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setExchangeTab(tab.id);
                        setVisibleCount(30);
                      }}
                      className={`rounded-lg px-2.5 py-1 font-bold transition ${
                        active
                          ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white"
                          : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      {tab.label}{" "}
                      <span className="font-mono text-[10px] opacity-70">({tab.cnt})</span>
                    </button>
                  );
                })}
              </div>

              {/* Ô tìm nhanh mã / tên doanh nghiệp */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={boardSearch}
                  onChange={(e) => {
                    setBoardSearch(e.target.value);
                    setVisibleCount(30);
                  }}
                  placeholder="Tìm mã, tên công ty, ngành..."
                  className="h-8 w-52 rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
                />
                {boardSearch && (
                  <button
                    type="button"
                    onClick={() => setBoardSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 8 Pill Tiêu chí lọc + Công tắc GT ≥ 1 tỷ */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: "cap", label: "Vốn hóa lớn" },
                  { id: "liquidity", label: "Thanh khoản" },
                  { id: "gainers", label: "Tăng mạnh" },
                  { id: "losers", label: "Giảm mạnh" },
                  { id: "fgn_buy", label: "NN mua ròng" },
                  { id: "fgn_sell", label: "NN bán ròng" },
                  { id: "vol_spike", label: "Đột biến KL" },
                  { id: "watched", label: "Được quan tâm" },
                ] as { id: BoardCriteria; label: string }[]
              ).map((pill) => {
                const active = boardCrit === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setBoardCrit(pill.id);
                      setVisibleCount(30);
                    }}
                    className={`rounded-full border px-3 py-1 font-bold transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                        : "border-slate-200 bg-white/60 text-slate-600 hover:border-slate-400 dark:border-white/[0.1] dark:bg-obsidian-950/60 dark:text-slate-300 dark:hover:border-white/30"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Công tắc GT ≥ 1 tỷ chuẩn FireAnt */}
            <button
              type="button"
              role="switch"
              aria-checked={minVal1Bn}
              onClick={() => {
                setMinVal1Bn((v) => !v);
                setVisibleCount(30);
              }}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <span
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                  minVal1Bn ? "bg-sky-500" : "bg-slate-300 dark:bg-white/15"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                    minVal1Bn ? "translate-x-4" : "translate-x-1"
                  }`}
                />
              </span>
              <span>GT ≥ 1 tỷ</span>
            </button>
          </div>

          {/* Bảng dữ liệu 14 cột (cột cuối cùng: Dự đoán) */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[1210px] text-left text-xs">
              <thead className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/[0.08]">
                <tr>
                  <th className="w-9 py-2.5 pl-1">#</th>
                  <th className="py-2.5">Mã</th>
                  <th className="py-2.5 text-right">Giá (1,000đ)</th>
                  <th className="py-2.5 text-right">+/-</th>
                  <th className="py-2.5 text-right">%</th>
                  <th className="py-2.5 text-center">Trong phiên</th>
                  <th className="py-2.5 text-right">KL</th>
                  <th className="py-2.5 text-right">GT (tỷ)</th>
                  <th className="py-2.5 text-right">KL/TB20</th>
                  <th className="py-2.5 text-right">NN ròng (tỷ)</th>
                  <th className="py-2.5 text-right">1 tuần</th>
                  <th className="py-2.5 text-right">1 tháng</th>
                  <th className="py-2.5 text-right">Vốn hóa (tỷ)</th>
                  <th className="py-2.5 pr-1 text-right">Dự đoán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {filteredBoardStocks.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="py-10 text-center text-xs text-slate-400">
                      Không tìm thấy mã cổ phiếu phù hợp với bộ lọc hiện tại. Thử tắt công tắc{" "}
                      <b>GT ≥ 1 tỷ</b> hoặc đổi từ khóa tìm kiếm.
                    </td>
                  </tr>
                ) : (
                  filteredBoardStocks.slice(0, visibleCount).map((s, idx) => {
                    const starred = watchlist.includes(s.ticker);
                    const pCol = stockPriceColor(s);
                    const ratio = s.vol_ratio ?? 1;
                    const ex = s.exchange || "HOSE";
                    return (
                      <tr
                        key={s.ticker}
                        onClick={() => setQuickStock(s)}
                        className="group cursor-pointer transition hover:bg-sky-500/[0.06]"
                      >
                        <td className="py-2.5 pl-1 font-mono text-[11px] text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => toggleWatch(s.ticker, e)}
                              className="text-slate-400 hover:text-amber-400"
                              title="Thêm/Bỏ khỏi Watchlist"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  starred ? "fill-amber-400 text-amber-400" : ""
                                }`}
                              />
                            </button>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectStock(s);
                                  }}
                                  className="font-mono text-[13px] font-extrabold text-slate-900 hover:text-sky-400 hover:underline dark:text-white"
                                  title={`Mở trang phân tích chi tiết ${s.code}`}
                                >
                                  {s.code}
                                </button>
                                {ex !== "HOSE" && (
                                  <span className="rounded border border-slate-300 px-1 py-0.2 font-mono text-[9.5px] font-semibold text-slate-500 dark:border-white/15 dark:text-slate-300">
                                    {ex}
                                  </span>
                                )}
                                {Boolean(s.is_vn30) && exchangeTab !== "VN30" && (
                                  <span className="rounded bg-blue-500/15 px-1 py-0.2 font-mono text-[9px] font-bold text-blue-400">
                                    VN30
                                  </span>
                                )}
                                {s.is_ceiling ? (
                                  <span className="rounded bg-purple-500/25 px-1.5 py-0.2 text-[9.5px] font-bold text-purple-300">
                                    TRẦN
                                  </span>
                                ) : s.is_floor ? (
                                  <span className="rounded bg-cyan-500/25 px-1.5 py-0.2 text-[9.5px] font-bold text-cyan-300">
                                    SÀN
                                  </span>
                                ) : ratio >= 1.7 ? (
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.2 font-mono text-[9.5px] font-bold text-amber-300">
                                    KL {ratio.toFixed(1)}×
                                  </span>
                                ) : null}
                              </div>
                              <div className="max-w-[210px] truncate text-[10.5px] text-slate-400">
                                {s.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={`py-2.5 text-right font-mono font-bold ${pCol}`}>
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 ${
                              flashMap[s.ticker] === "up"
                                ? "tick-flash-up"
                                : flashMap[s.ticker] === "down"
                                  ? "tick-flash-down"
                                  : ""
                            }`}
                          >
                            {fmtStockThousand(s.price)}
                          </span>
                        </td>
                        <td className={`py-2.5 text-right font-mono ${pCol}`}>
                          {s.change >= 0 ? "+" : ""}
                          {fmtStockThousand(s.change)}
                        </td>
                        <td className={`py-2.5 text-right font-mono font-bold ${pCol}`}>
                          {fmtPct(s.change_pct)}
                        </td>
                        <td className="py-2.5">
                          <div className="flex justify-center">
                            <BoardSparkline values={s.spark ?? []} stroke={stockStrokeHex(s)} />
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                          {fmtCompactVol(s.volume)}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {s.value_bn.toFixed(1)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono ${
                            ratio >= 1.5
                              ? "font-bold text-amber-400"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {ratio.toFixed(1)}×
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          {data.foreign_real ? (
                            s.foreign_net_bn === 0 ? (
                              <span className="text-slate-500">0.0</span>
                            ) : (
                              <span
                                className={
                                  s.foreign_net_bn > 0 ? "text-emerald-400" : "text-red-400"
                                }
                              >
                                {s.foreign_net_bn > 0 ? "+" : ""}
                                {s.foreign_net_bn.toFixed(1)}
                              </span>
                            )
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono ${pctColor(s.ret_1w ?? 0)}`}
                        >
                          {fmtPct(s.ret_1w ?? 0)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-mono ${pctColor(s.ret_1m ?? 0)}`}
                        >
                          {fmtPct(s.ret_1m ?? 0)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                          {(s.market_cap_bn ?? 0).toLocaleString("en-US", {
                            maximumFractionDigits: 0,
                          })}
                        </td>
                        <td className="py-2.5 pr-1 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onForecastTicker(s.ticker, s.benchmark_folder);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/12 px-2.5 py-1 text-[11px] font-bold text-sky-600 transition hover:border-sky-500 hover:bg-sky-500 hover:text-white dark:text-sky-300 dark:hover:bg-sky-500 dark:hover:text-white"
                            title={`Chạy mô hình Dự đoán AI cho cổ phiếu ${s.code}`}
                          >
                            <span>Dự đoán</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Nút Xem thêm 30 mã + Chú thích đơn vị chuẩn FireAnt */}
          <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 pt-3.5 sm:flex-row dark:border-white/[0.08]">
            <p className="text-[11px] text-slate-400">
              Giá: nghìn đồng · GT, khối ngoại, vốn hóa: tỷ đồng · KL so với TB20: số lần trung bình
              20 phiên · Bấm vào dòng bất kỳ để <b>Xem nhanh</b> hoặc bấm <b>Mã</b> để mở Chi tiết
            </p>

            {visibleCount < filteredBoardStocks.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 30)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-900 transition hover:border-sky-400 dark:border-white/[0.15] dark:bg-obsidian-950 dark:text-white"
              >
                <span>
                  Xem thêm {Math.min(30, filteredBoardStocks.length - visibleCount)} mã
                </span>
                <span className="font-mono text-[10.5px] text-slate-400">
                  ({visibleCount}/{filteredBoardStocks.length})
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* ================= 5B. BẢN ĐỒ NHIỆT THỊ TRƯỜNG 3 SÀN (INTERACTIVE TREEMAP) ================= */}
      {(subView === "all" || subView === "stocks") && (
        <section
          ref={heatmapRef}
          className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline text-base font-bold text-slate-900 dark:text-white">
                Bản đồ nhiệt thị trường
              </h2>
              <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                {data.stocks.length} mã niêm yết 3 sàn (HOSE, HNX, UPCoM) • kích thước theo{" "}
                {heatMode === "cap" ? "tỷ trọng vốn hóa" : "giá trị giao dịch"} • màu theo % thay đổi
              </span>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-white/[0.08] dark:bg-obsidian-950">
              <button
                onClick={() => setHeatMode("cap")}
                className={`rounded-lg px-3 py-1 font-bold ${
                  heatMode === "cap" ? "bg-white/15 text-slate-900 dark:text-white" : "text-slate-400"
                }`}
              >
                Vốn hóa
              </button>
              <button
                onClick={() => setHeatMode("val")}
                className={`rounded-lg px-3 py-1 font-bold ${
                  heatMode === "val" ? "bg-white/15 text-slate-900 dark:text-white" : "text-slate-400"
                }`}
              >
                GTGD
              </button>
            </div>
          </div>

          <FireAntSvgTreemap
            sectorGroups={sectorGroups}
            sectorsMeta={sectors}
            heatMode={heatMode}
            onSelectStock={(st) => setQuickStock(st)}
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <span>Giảm sàn</span>
              <span className="h-2.5 w-4 rounded-sm bg-[#0891b2]" />
              <span className="h-2.5 w-4 rounded-sm bg-[#dc2626]" />
              <span className="h-2.5 w-4 rounded-sm bg-[#3f3f46]" />
              <span className="h-2.5 w-4 rounded-sm bg-[rgb(30,74,57)]" />
              <span className="h-2.5 w-4 rounded-sm bg-[rgb(25,119,77)]" />
              <span className="h-2.5 w-4 rounded-sm bg-[#7c3aed]" />
              <span>Tăng trần</span>
            </div>
            <span>Bấm một ô để mở ngăn kéo Xem nhanh &amp; Dự báo AI</span>
          </div>
        </section>
      )}

      {/* ================= 6. TÁC ĐỘNG LÊN CHỈ SỐ & DÒNG TIỀN KHỐI NGOẠI (2 CỘT CÂN ĐỐI) ================= */}
      {(subView === "all" || subView === "stocks") && (
        <section ref={impactRef} className="grid gap-4 lg:grid-cols-12">
          {/* Tác động lên VN-Index (6 cols) */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Tác động lên Chỉ số
              </h3>
              <span className="text-xs text-slate-400">điểm quy đổi</span>
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Kéo tăng
            </div>
            <div className="mt-2 space-y-2.5">
              {impactPos.map((s) => (
                <div
                  key={s.code}
                  onClick={() => onForecastTicker(s.ticker, s.benchmark_folder)}
                  className="flex cursor-pointer items-center gap-3 text-xs transition hover:opacity-85"
                  title={`Bấm để chạy Dự đoán AI cho ${s.code}`}
                >
                  <span className="w-10 font-mono font-bold text-slate-900 dark:text-white">
                    {s.code}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                    <div
                      className="prog-grow h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, (Math.abs(s.impact) / maxImpact) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono font-bold text-emerald-400">
                    +{s.impact.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Ghì giảm
            </div>
            <div className="mt-2 space-y-2.5">
              {impactNeg.length === 0 ? (
                <div className="text-xs text-slate-400">Không có mã vốn hóa lớn ghì giảm đáng kể.</div>
              ) : (
                impactNeg.map((s) => (
                  <div
                    key={s.code}
                    onClick={() => onForecastTicker(s.ticker, s.benchmark_folder)}
                    className="flex cursor-pointer items-center gap-3 text-xs transition hover:opacity-85"
                    title={`Bấm để chạy Dự đoán AI cho ${s.code}`}
                  >
                    <span className="w-10 font-mono font-bold text-slate-900 dark:text-white">
                      {s.code}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                      <div
                        className="prog-grow h-full rounded-full bg-red-500"
                        style={{ width: `${Math.min(100, (Math.abs(s.impact) / maxImpact) * 100)}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono font-bold text-red-400">
                      {s.impact.toFixed(2)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Dòng tiền khối ngoại (6 cols) */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-6">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Dòng tiền khối ngoại • HOSE
                </h3>
                <span className="text-xs text-slate-400">tỷ đồng</span>
              </div>

              {!data.foreign_real ||
              (breadth.foreign_buy_bn === 0 &&
                breadth.foreign_sell_bn === 0 &&
                foreignBuyers.length === 0 &&
                foreignSellers.length === 0) ? (
                <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs leading-relaxed text-slate-500 dark:border-white/[0.07] dark:bg-obsidian-950/65 dark:text-slate-400">
                  Dữ liệu mua/bán ròng khối ngoại trực tiếp từ cổng sàn HOSE chưa ghi nhận phát sinh mới hoặc đang ngoài khung giờ cập nhật dữ liệu cuối ngày. Hệ thống giữ nguyên số thực tế thay vì tự ước lượng.
                </div>
              ) : (
                <>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                    <span
                      className={`font-mono text-lg font-extrabold ${
                        breadth.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {breadth.foreign_net_bn >= 0 ? "+" : ""}
                      {breadth.foreign_net_bn.toFixed(1)} tỷ{" "}
                      {breadth.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"}
                    </span>
                    <span className="text-xs text-slate-400">
                      Mua {breadth.foreign_buy_bn.toFixed(1)} • Bán{" "}
                      {breadth.foreign_sell_bn.toFixed(1)}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div>
                      <div className="mb-2 text-[10.5px] font-bold uppercase text-slate-400">
                        Mua ròng nhiều nhất
                      </div>
                      <div className="space-y-2">
                        {foreignBuyers.length === 0 ? (
                          <div className="text-[11px] text-slate-500">Không có mã mua ròng đáng kể</div>
                        ) : (
                          foreignBuyers.map((b) => (
                            <div
                              key={b.code}
                              onClick={() => onForecastTicker(b.ticker, b.benchmark_folder)}
                              className="flex cursor-pointer items-center gap-2 text-xs transition hover:opacity-85"
                              title={`Bấm để chạy Dự đoán AI cho ${b.code}`}
                            >
                              <span className="w-10 font-mono font-bold text-slate-900 dark:text-white">
                                {b.code}
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                  className="prog-grow h-full rounded-full bg-emerald-500"
                                  style={{ width: `${(b.foreign_net_bn / maxFgn) * 100}%` }}
                                />
                              </div>
                              <span className="w-11 text-right font-mono text-[11px] text-emerald-400">
                                +{b.foreign_net_bn.toFixed(1)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-[10.5px] font-bold uppercase text-slate-400">
                        Bán ròng nhiều nhất
                      </div>
                      <div className="space-y-2">
                        {foreignSellers.length === 0 ? (
                          <div className="text-[11px] text-slate-500">Không có mã bán ròng đáng kể</div>
                        ) : (
                          foreignSellers.map((b) => (
                            <div
                              key={b.code}
                              onClick={() => onForecastTicker(b.ticker, b.benchmark_folder)}
                              className="flex cursor-pointer items-center gap-2 text-xs transition hover:opacity-85"
                              title={`Bấm để chạy Dự đoán AI cho ${b.code}`}
                            >
                              <span className="w-10 font-mono font-bold text-slate-900 dark:text-white">
                                {b.code}
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                  className="prog-grow h-full rounded-full bg-red-500"
                                  style={{ width: `${(Math.abs(b.foreign_net_bn) / maxFgn) * 100}%` }}
                                />
                              </div>
                              <span className="w-11 text-right font-mono text-[11px] text-red-400">
                                {b.foreign_net_bn.toFixed(1)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="mt-3 flex justify-end border-t border-slate-200/60 pt-2.5 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => jumpToBoardCriteria("fgn_buy")}
                className="text-xs font-semibold text-sky-400 hover:underline"
              >
                Lọc khối ngoại trên Bảng cổ phiếu →
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ================= 8. 3 THẺ LIÊN THỊ TRƯỜNG: BENCHMARK AI / CHỈ SỐ THẾ GIỚI / HÀNG HÓA & CRYPTO ================= */}
      {subView === "all" && (
        <section className="grid gap-4 lg:grid-cols-3">
          {/* Card 1: Rổ chuẩn AI & Phái sinh */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            {(() => {
              const vn30Official = data.vn_indices?.VN30;
              const hasVn30 = Boolean(vn30Official && vn30Official.price > 0);
              return (
                <div>
                  <div className="text-xs font-bold text-slate-400">Chỉ số Đại diện &amp; Chuẩn AI</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <div>
                      <div className="text-[11px] text-slate-400">VN30-Index</div>
                      <div className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                        {hasVn30 && vn30Official ? fmtPrice(vn30Official.price) : "—"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Biến động phiên</div>
                      <div
                        className={`font-mono text-sm font-bold ${
                          hasVn30 && vn30Official
                            ? pctColor(vn30Official.change_pct)
                            : "text-slate-400"
                        }`}
                      >
                        {hasVn30 && vn30Official ? fmtPct(vn30Official.change_pct) : "Chờ cổng sàn"}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    4 tài sản chuẩn đã tối ưu siêu tham số Bayesian Optuna &amp; kiểm định Walk-Forward:
                    <b className="text-slate-800 dark:text-slate-200"> VCB.VN, FPT.VN, GC=F, EURUSD=X</b>.
                  </p>
                </div>
              );
            })()}
            <div className="mt-4 flex justify-end">
              <button
                onClick={onOpenTerminal}
                className="text-xs font-bold text-sky-400 hover:underline"
              >
                Bảng kiểm định chuẩn →
              </button>
            </div>
          </div>

          {/* Card 2: Chỉ số thế giới */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Chỉ số thế giới</h3>
              <span className="text-[11px] text-slate-400">Phiên gần nhất</span>
            </div>
            <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              {data.global_indices.map((g) => (
                <div
                  key={g.ticker}
                  onClick={() => onForecastTicker(g.ticker, null)}
                  className="flex cursor-pointer items-center justify-between py-2 hover:text-sky-400"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{g.name}</span>{" "}
                    <span className="text-[11px] text-slate-400">{g.country}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-slate-700 dark:text-slate-200">{fmtPrice(g.price)}</span>
                    <span className={`w-14 text-right font-bold ${pctColor(g.change_pct)}`}>
                      {fmtPct(g.change_pct)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 3: Hàng hóa, tỷ giá, tiền số */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Hàng hóa, tỷ giá, tiền số
              </h3>
              <span className="text-[11px] text-slate-400">Giá gần nhất</span>
            </div>
            <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              {data.macro_cross.map((m) => (
                <div
                  key={m.ticker}
                  onClick={() => onForecastTicker(m.ticker, m.benchmark_folder)}
                  className="flex cursor-pointer items-center justify-between py-2 hover:text-sky-400"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{m.name}</span>{" "}
                    <span className="text-[11px] text-slate-400">{m.unit}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className="text-slate-700 dark:text-slate-200">
                      {fmtPrice(m.price, m.price < 10)}
                    </span>
                    <span className={`w-14 text-right font-bold ${pctColor(m.change_pct)}`}>
                      {fmtPct(m.change_pct)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ================= 9. SỰ KIỆN SẮP TỚI + CỘNG ĐỒNG ĐANG BÀN + TIN THỊ TRƯỜNG ================= */}
      {subView === "all" && (
        <section className="grid gap-4 lg:grid-cols-3">
          {/* Sự kiện sắp tới */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sự kiện &amp; Lịch Vĩ mô
              </h3>
              <span className="text-[11px] text-sky-400">Sắp diễn ra</span>
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {UPCOMING_EVENTS.map((ev, i) => (
                <div key={i} className="flex gap-3 py-2.5 text-xs">
                  <div className="w-12 shrink-0 rounded-lg bg-slate-100 py-1 text-center dark:bg-obsidian-950">
                    <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                      {ev.day}
                    </div>
                    <div className="text-[9.5px] text-slate-400">{ev.dow}</div>
                  </div>
                  <div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {ev.code}
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">
                      {ev.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Mã được quan tâm hôm nay */}
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Tâm điểm Dòng tiền hôm nay
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400">
                  <Flame className="h-3.5 w-3.5" /> Sôi động nhất
                </span>
              </div>
              <div className="space-y-2.5">
                {trendingStocks.map((s, idx) => {
                  const maxV = trendingStocks[0]?.value_bn || 1;
                  return (
                    <div
                      key={s.code}
                      onClick={() => onForecastTicker(s.ticker, s.benchmark_folder)}
                      className="flex cursor-pointer items-center gap-2.5 text-xs"
                    >
                      <span className="w-4 font-mono text-[11px] text-slate-400">{idx + 1}</span>
                      <span className="w-10 font-mono font-bold text-slate-900 dark:text-white">
                        {s.code}
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                        <div
                          className="prog-grow h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                          style={{ width: `${Math.max(18, (s.value_bn / maxV) * 100)}%` }}
                        />
                      </div>
                      <span className={`w-14 text-right font-mono font-bold ${pctColor(s.change_pct)}`}>
                        {fmtPct(s.change_pct)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/70 bg-slate-50 p-3 text-[11.5px] text-slate-600 dark:border-white/[0.06] dark:bg-obsidian-950/70 dark:text-slate-400">
              <b className="text-slate-900 dark:text-slate-200">FinQuant Signal:</b> Nhóm cổ phiếu
              thanh khoản cao có dữ liệu dày giúp dải hội tụ Monte Carlo 95% ổn định hơn khi dự báo
              đa phiên.
            </div>
          </div>

          {/* Tin thị trường trực tuyến */}
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tin thị trường &amp; Tiêu điểm
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                <span className="live-pulse-dot !h-1.5 !w-1.5" /> Trực tuyến
              </span>
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {(hotNews.length > 0
                ? hotNews.slice(0, 5).map((h) => ({
                    cat: `${h.catLabel} • ${h.source}`,
                    title: h.title,
                    ago: h.time,
                    raw: h,
                  }))
                : MARKET_NEWS.map((m) => ({ ...m, raw: null }))
              ).map((n, i) => (
                <div
                  key={i}
                  onClick={() => {
                    if (n.raw) setActiveNewsModal(n.raw);
                  }}
                  className={`py-2.5 ${n.raw ? "cursor-pointer transition hover:opacity-85" : ""}`}
                >
                  <div className="text-[10.5px] font-bold text-sky-400">{n.cat}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-900 hover:text-sky-400 dark:text-slate-100">
                    {n.title}
                  </div>
                  <div className="mt-1 text-[10.5px] text-slate-400">{n.ago}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ================= MODAL ĐỌC NHANH TIN NÓNG & PHÂN TÍCH TÁC ĐỘNG CỔ PHIẾU ================= */}
      {activeNewsModal && (
        <div
          onClick={() => setActiveNewsModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/[0.12] dark:bg-obsidian-900"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 font-bold text-rose-500 dark:text-rose-400">
                  {activeNewsModal.impactLabel || "Tác động Chứng khoán"}
                </span>
                <span className="font-semibold text-sky-500 dark:text-sky-400">
                  {activeNewsModal.source}
                </span>
                <span className="text-slate-400">• {activeNewsModal.time}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveNewsModal(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="mt-3 text-lg font-extrabold leading-snug text-slate-900 dark:text-white">
              {activeNewsModal.title}
            </h3>

            {activeNewsModal.imageUrl && (
              <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
                <img
                  src={activeNewsModal.imageUrl}
                  alt={activeNewsModal.title}
                  onError={(e) => {
                    if (activeNewsModal.fallbackImageUrl) {
                      (e.currentTarget as HTMLImageElement).src = activeNewsModal.fallbackImageUrl;
                    }
                  }}
                  className="h-48 w-full object-cover"
                />
              </div>
            )}

            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {activeNewsModal.summary}
            </p>

            {Array.isArray(activeNewsModal.aiBullets) && activeNewsModal.aiBullets.length > 0 && (
              <div className="mt-4 rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-sky-500 dark:text-sky-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Đánh giá Tác động Định lượng lên Cổ phiếu
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeNewsModal.aiBullets.map((b, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-sky-400">•</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 dark:border-white/[0.08]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400">Mã ảnh hưởng:</span>
                {(activeNewsModal.tickers || []).map((code) => {
                  const st = data.stocks.find(
                    (s) => s.code === code || s.ticker === `${code}.VN`
                  );
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setActiveNewsModal(null);
                        if (st) {
                          onSelectStock(st);
                        } else {
                          onForecastTicker(`${code}.VN`, null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold hover:border-sky-400 dark:border-white/[0.1] dark:bg-obsidian-950"
                    >
                      <span className="text-slate-900 dark:text-white">{code}</span>
                      {st && (
                        <span className={pctColor(st.change_pct)}>
                          {fmtPct(st.change_pct)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {onAskCopilot && (
                  <button
                    type="button"
                    onClick={() => {
                      const item = activeNewsModal;
                      setActiveNewsModal(null);
                      onAskCopilot(
                        `Phân tích chuyên sâu tác động của tin "${item.title}" đối với cổ phiếu ${(item.tickers || []).join(", ")} và chiến lược giao dịch ngắn hạn`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-500 hover:bg-sky-500/25 dark:text-sky-300"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Hỏi Copilot AI
                  </button>
                )}
                {activeNewsModal.url && (
                  <a
                    href={activeNewsModal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 dark:bg-white dark:text-slate-950"
                  >
                    <Newspaper className="h-3.5 w-3.5" />
                    Đọc bài báo gốc
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= NGĂN KÉO XEM NHANH CỔ PHIẾU (SLIDE-OVER QUICK-VIEW DRAWER KIỂU FIREANT) ================= */}
      {activeQuickStock && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem nhanh cổ phiếu ${activeQuickStock.code}`}
          onClick={() => setQuickStock(null)}
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-white/[0.12] dark:bg-[#0D111A]"
          >
            <div className="space-y-4">
              {/* Header ngăn kéo */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-3.5 dark:border-white/[0.08]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                      {activeQuickStock.code}
                    </span>
                    <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-bold text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200">
                      {activeQuickStock.exchange || "HOSE"}
                    </span>
                    {activeQuickStock.is_vn30 && (
                      <span className="rounded-md bg-blue-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-blue-400">
                        VN30
                      </span>
                    )}
                    {activeQuickStock.is_ceiling && (
                      <span className="rounded-md bg-purple-500/25 px-2 py-0.5 text-[10.5px] font-bold text-purple-300">
                        TĂNG TRẦN
                      </span>
                    )}
                    {activeQuickStock.is_floor && (
                      <span className="rounded-md bg-cyan-500/25 px-2 py-0.5 text-[10.5px] font-bold text-cyan-300">
                        GIẢM SÀN
                      </span>
                    )}
                    <span className="text-xs font-medium text-slate-400">
                      • {activeQuickStock.sector}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {activeQuickStock.name}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => toggleWatch(activeQuickStock.ticker, e)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-amber-400 hover:text-amber-400 dark:border-white/[0.1]"
                    title="Theo dõi mã này"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        watchlist.includes(activeQuickStock.ticker)
                          ? "fill-amber-400 text-amber-400"
                          : ""
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickStock(null)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:border-white/[0.1] dark:hover:bg-white/[0.08] dark:hover:text-white"
                    title="Đóng ngăn kéo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Khối Giá & Trần / Tham chiếu / Sàn */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/[0.08] dark:bg-obsidian-950/75">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <span
                      className={`font-mono text-3xl font-extrabold ${stockPriceColor(activeQuickStock)}`}
                    >
                      {fmtStockThousand(activeQuickStock.price)}
                    </span>
                    <span
                      className={`font-mono text-sm font-bold ${stockPriceColor(activeQuickStock)}`}
                    >
                      {activeQuickStock.change >= 0 ? "+" : ""}
                      {fmtStockThousand(activeQuickStock.change)} (
                      {fmtPct(activeQuickStock.change_pct)})
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {fmtPrice(activeQuickStock.price)} đ/CP
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-4 border-t border-slate-200/60 pt-2 font-mono text-[11px] dark:border-white/[0.06]">
                  {activeQuickStock.ceiling_price ? (
                    <span>
                      Trần:{" "}
                      <b className="text-purple-400">
                        {fmtStockThousand(activeQuickStock.ceiling_price)}
                      </b>
                    </span>
                  ) : null}
                  <span>
                    TC:{" "}
                    <b className="text-amber-400">
                      {fmtStockThousand(activeQuickStock.price - activeQuickStock.change)}
                    </b>
                  </span>
                  {activeQuickStock.floor_price ? (
                    <span>
                      Sàn:{" "}
                      <b className="text-cyan-400">
                        {fmtStockThousand(activeQuickStock.floor_price)}
                      </b>
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Biểu đồ lịch sử 3 tháng ngay trong ngăn kéo */}
              {Array.isArray(activeQuickStock.candles) && activeQuickStock.candles.length > 1 && (
                <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 dark:border-white/[0.08] dark:bg-obsidian-900/75">
                  <SessionAreaChart
                    history={activeQuickStock.candles}
                    isPositive={activeQuickStock.change_pct >= 0}
                    isSmall={false}
                    isDark={isDark}
                  />
                </div>
              )}

              {/* Lưới 6 chỉ tiêu định lượng chuẩn ngăn kéo Xem nhanh FireAnt */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
                  <div className="text-[10.5px] text-slate-400">KL · GT khớp lệnh</div>
                  <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                    {fmtCompactVol(activeQuickStock.volume)} ·{" "}
                    {activeQuickStock.value_bn.toFixed(1)} tỷ
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
                  <div className="text-[10.5px] text-slate-400">KL so với TB20</div>
                  <div className="mt-1 font-mono font-bold text-amber-400">
                    {(activeQuickStock.vol_ratio ?? 1).toFixed(2)}×
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
                  <div className="text-[10.5px] text-slate-400">Khối ngoại ròng</div>
                  <div
                    className={`mt-1 font-mono font-bold ${
                      !data.foreign_real
                        ? "text-slate-400"
                        : activeQuickStock.foreign_net_bn >= 0
                          ? "text-emerald-400"
                          : "text-red-400"
                    }`}
                  >
                    {data.foreign_real
                      ? `${activeQuickStock.foreign_net_bn >= 0 ? "+" : ""}${activeQuickStock.foreign_net_bn.toFixed(1)} tỷ`
                      : "Chờ cổng sàn"}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
                  <div className="text-[10.5px] text-slate-400">1 tuần · 1 tháng</div>
                  <div className="mt-1 font-mono font-bold">
                    <span className={pctColor(activeQuickStock.ret_1w ?? 0)}>
                      {fmtPct(activeQuickStock.ret_1w ?? 0)}
                    </span>
                    <span className="mx-1 text-slate-500">·</span>
                    <span className={pctColor(activeQuickStock.ret_1m ?? 0)}>
                      {fmtPct(activeQuickStock.ret_1m ?? 0)}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
                  <div className="text-[10.5px] text-slate-400">Vốn hóa thị trường</div>
                  <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                    {(activeQuickStock.market_cap_bn ?? 0).toLocaleString("en-US", {
                      maximumFractionDigits: 0,
                    })}{" "}
                    tỷ
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
                  <div className="text-[10.5px] text-slate-400">Cao · thấp 1 năm</div>
                  <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                    {fmtStockThousand(activeQuickStock.high_52w ?? activeQuickStock.price)} ·{" "}
                    {fmtStockThousand(activeQuickStock.low_52w ?? activeQuickStock.price)}
                  </div>
                </div>
              </div>
            </div>

            {/* Cụm nút hành động dưới ngăn kéo */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-200/80 pt-4 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  const st = activeQuickStock;
                  setQuickStock(null);
                  onSelectStock(st);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-90 dark:bg-white dark:text-slate-950"
              >
                <span>Trang chi tiết {activeQuickStock.code}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const st = activeQuickStock;
                  setQuickStock(null);
                  onForecastTicker(st.ticker, st.benchmark_folder);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-500 transition hover:bg-sky-500/25 dark:text-sky-300"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Dự đoán AI ({activeQuickStock.code})</span>
              </button>

              {onAskCopilot && (
                <button
                  type="button"
                  onClick={() => {
                    const st = activeQuickStock;
                    setQuickStock(null);
                    onAskCopilot(
                      `Đánh giá nhanh cổ phiếu ${st.code} (${st.exchange || "HOSE"} - ${st.name}): giá hiện tại ${fmtPrice(st.price)} (${fmtPct(st.change_pct)}), thanh khoản ${st.value_bn} tỷ (${st.vol_ratio}x TB20).`
                    );
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:border-sky-400 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-slate-200"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  <span>Hỏi Copilot AI về {activeQuickStock.code}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= 9B. BANNER TERMINAL 4 TÍNH NĂNG KIỂU FIREANT ================= */}
      {(subView === "all" || subView === "stocks") && (
        <section className="bento-card rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50 to-sky-500/[0.06] p-6 dark:border-white/[0.09] dark:from-[#0E131F] dark:via-[#0B0F18] dark:to-sky-500/[0.08]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10.5px] font-bold text-sky-400">
                <Filter className="h-3 w-3" /> FinQuant Quantitative Suite
              </div>
              <h3 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
                Lọc sâu hơn &amp; kiểm định mô hình trên FinQuant Terminal
              </h3>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Kết hợp bảng giá 3 sàn trực tuyến (HOSE, HNX, UPCoM) với dự báo Stationary Hybrid
                Prophet-LSTM, dải bất định Monte Carlo 95% và tối ưu danh mục Markowitz.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenTerminal}
              className="cta-white-pill inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white transition hover:opacity-90 dark:bg-white dark:text-slate-950"
            >
              <Monitor className="h-4 w-4" />
              <span>Mở FinQuant Terminal</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "Lọc cổ phiếu 3 sàn",
                desc: "8 bộ lọc nhanh theo vốn hóa, thanh khoản, khối ngoại ròng và đột biến khối lượng TB20.",
              },
              {
                title: "Dự báo AI Hybrid Prophet-LSTM",
                desc: "Tách xu hướng Log-Prophet + phần dư LSTM đa biến vĩ mô với kiểm định Walk-Forward 3 chu kỳ.",
              },
              {
                title: "Bảng giá & Ngăn kéo Xem nhanh",
                desc: "Tra cứu trần/sàn chuẩn HOSE (±7%), HNX (±10%), UPCoM (±15%) kèm đồ thị 3 tháng tức thì.",
              },
              {
                title: "Phân bổ vốn & Cảnh báo giá",
                desc: "Theo dõi Watchlist cá nhân, phân bổ tỷ trọng Markowitz toàn sàn và đối chứng dự báo lưu trên Azure SQL.",
              },
            ].map((ft, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-white/[0.07] dark:bg-obsidian-950/65"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">{ft.title}</div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {ft.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ================= 10. CÂU HỎI THƯỜNG GẶP (ACCORDION 4 CÂU CHUẨN /thi-truong/co-phieu) ================= */}
      <section className="space-y-2.5 pt-2">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Câu hỏi thường gặp</h3>
        {[
          {
            q: "Thị trường cổ phiếu hôm nay thế nào?",
            a: `Độ rộng ${breadth.is_full_3_exchanges ? "3 sàn (HOSE, HNX, UPCoM)" : "rổ niêm yết"} ghi nhận ${breadth.adv} mã tăng, ${breadth.dec} mã giảm và ${breadth.unch} mã đứng giá. Tổng giá trị khớp lệnh đạt ${breadth.total_val_bn.toLocaleString("en-US", { maximumFractionDigits: 1 })} tỷ đồng (bằng ${breadth.liq_ratio_pct}% mức trung bình 20 phiên).`,
          },
          {
            q: "Màu giá trên bảng cổ phiếu nghĩa là gì?",
            a: "Bảng giá áp dụng chuẩn 5 màu chứng khoán Việt Nam: Tím là tăng kịch trần, Xanh lá là tăng giá so với tham chiếu, Vàng là đứng giá (bằng giá tham chiếu), Đỏ là giảm giá và Xanh lơ là giảm kịch sàn. Biên độ dao động trần/sàn theo quy định từng sàn: HOSE ±7%, HNX ±10% và UPCoM ±15%.",
          },
          {
            q: "Đột biến khối lượng (KL/TB20) là gì?",
            a: "Chỉ số KL/TB20 đo lường tỷ lệ giữa khối lượng khớp lệnh của cổ phiếu trong phiên hiện tại so với khối lượng trung bình 20 phiên gần nhất. Ví dụ 2.5× nghĩa là khối lượng hôm nay cao gấp 2.5 lần bình thường — tín hiệu dòng tiền tham gia mạnh đáng chú ý.",
          },
          {
            q: "Khối ngoại mua ròng / bán ròng được tính thế nào?",
            a: data.foreign_real
              ? `Giá trị khối ngoại ròng bằng tổng giá trị mua trừ tổng giá trị bán của nhà đầu tư nước ngoài trong phiên (hiện ghi nhận ${breadth.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"} ${Math.abs(breadth.foreign_net_bn).toFixed(1)} tỷ đồng: Mua ${breadth.foreign_buy_bn.toFixed(1)} tỷ · Bán ${breadth.foreign_sell_bn.toFixed(1)} tỷ).`
              : "Giá trị khối ngoại ròng bằng tổng giá trị mua trừ tổng giá trị bán của nhà đầu tư nước ngoài trực tiếp từ cổng dữ liệu sàn chứng khoán. Khi cổng sàn ngoại tuyến, hệ thống giữ nguyên trạng thái chờ thay vì tự ước lượng.",
          },
        ].map((item, idx) => {
          const open = openFaq === idx;
          return (
            <div
              key={idx}
              className="rounded-xl border border-slate-200/90 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/90"
            >
              <button
                onClick={() => setOpenFaq(open ? null : idx)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-bold text-slate-900 dark:text-white"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform ${
                    open ? "rotate-180 text-sky-400" : ""
                  }`}
                />
              </button>
              {open && (
                <div className="border-t border-slate-200/70 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-white/[0.06] dark:text-slate-300">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
