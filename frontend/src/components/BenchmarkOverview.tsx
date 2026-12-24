"use client";

import React, { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BrainCircuit,
  Cloud,
  Cpu,
  Crown,
  Database,
  Download,
  FileSpreadsheet,
  Globe,
  Layers,
  Newspaper,
  PieChart,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { BenchmarkItem, MarketStockItem, StatisticalTestsReport } from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";
import { NavTab } from "@/components/Navbar";

const SHORT_CATEGORY: Record<string, string> = {
  VCB_VN: "Cổ phiếu ổn định",
  GC_F: "Vàng quốc tế",
  FPT_VN: "Cổ phiếu tăng trưởng",
  EURUSD_X: "Ngoại hối FX",
};

function signed(v: number | null | undefined, digits = 2, suffix = "%") {
  if (v == null) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(digits)}${suffix}`;
}

function SparklineSvg({ values, positive }: { values?: number[]; positive: boolean }) {
  if (!values || values.length < 2) return null;
  const vmin = Math.min(...values);
  const vmax = Math.max(...values);
  const span = vmax - vmin || 1;
  const w = 96;
  const h = 34;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - vmin) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" L ");
  const stroke = positive ? "#10B981" : "#EF4444";
  return (
    <svg className="h-8 w-24 shrink-0 overflow-visible" viewBox="0 0 96 34">
      <path
        d={`M ${pts}`}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="spark-draw"
      />
    </svg>
  );
}

/** Dải 4 thẻ Ticker phong cách FireAnt với Sparkline SVG tự vẽ nét */
export function AssetStrip({
  items,
  selected,
  onSelect,
}: {
  items: BenchmarkItem[];
  selected: string;
  onSelect: (folder: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((it, idx) => {
        const active = it.folder === selected;
        const isFx = it.folder === "EURUSD_X";
        const pos = (it.return_pct ?? 0) >= 0;
        return (
          <button
            key={it.folder}
            onClick={() => onSelect(it.folder)}
            style={{ animationDelay: `${idx * 0.06}s` }}
            className={`bento-card fade-up relative overflow-hidden rounded-2xl border p-4 text-left ${
              active
                ? "border-sky-400/60 bg-white shadow-lg shadow-blue-600/15 dark:bg-obsidian-900/95"
                : "border-slate-200/90 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/85"
            }`}
          >
            {active && (
              <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-sky-400 via-cyan-300 to-blue-500" />
            )}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div
                  className={`font-mono text-sm font-extrabold ${
                    active ? "text-sky-600 dark:text-sky-400" : "text-slate-900 dark:text-white"
                  }`}
                >
                  {it.ticker}
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {SHORT_CATEGORY[it.folder] ?? it.category}
                </div>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  pos
                    ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                    : "border-red-500/30 bg-red-500/12 text-red-600 dark:text-red-400"
                }`}
              >
                {signed(it.return_pct)}
              </span>
            </div>

            <div className="mt-3 flex items-end justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {it.test_end_date ? `Giá chốt tập Test (${it.test_end_date})` : "Giá chốt tập Test 20%"}
                </div>
                <div className="font-mono text-lg font-bold leading-tight text-slate-900 dark:text-white">
                  {it.last_close != null ? fmtPrice(it.last_close, isFx) : fmtPrice(it.rmse, isFx)}
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  MAPE <b className="text-sky-600 dark:text-sky-400">{it.mape?.toFixed(2)}%</b> •
                  Sharpe <b className="text-slate-800 dark:text-slate-200">{it.sharpe?.toFixed(2) ?? "—"}</b>
                </div>
              </div>
              <SparklineSvg values={it.spark} positive={pos} />
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** Băng chuyền Ticker Tape chạy ngang vô tận ở đầu Trang chủ */
export function HomeTickerMarquee({
  marketStocks,
  onSelectStock,
}: {
  marketStocks: MarketStockItem[];
  onSelectStock: (st: MarketStockItem) => void;
}) {
  const defaultTape = [
    { code: "VCB", price: 92400, change_pct: 0.85, sector: "Ngân hàng" },
    { code: "FPT", price: 138500, change_pct: 2.52, sector: "Công nghệ" },
    { code: "HPG", price: 27450, change_pct: 1.48, sector: "Thép" },
    { code: "TCB", price: 24650, change_pct: 2.28, sector: "Ngân hàng" },
    { code: "MBB", price: 25400, change_pct: 1.85, sector: "Ngân hàng" },
    { code: "MWG", price: 61200, change_pct: 2.34, sector: "Bán lẻ" },
    { code: "SSI", price: 27100, change_pct: 1.69, sector: "Chứng khoán" },
    { code: "GAS", price: 71500, change_pct: 3.47, sector: "Năng lượng" },
    { code: "VIC", price: 42800, change_pct: 2.15, sector: "BĐS" },
    { code: "VNM", price: 65400, change_pct: -0.46, sector: "Thực phẩm" },
  ];

  const sourceList = marketStocks.length >= 6 ? marketStocks.slice(0, 12) : defaultTape;
  const doubled = [...sourceList, ...sourceList];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 py-2 shadow-sm backdrop-blur dark:border-white/[0.07] dark:bg-[#0B0F18]/90">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-[#F6F8FC] to-transparent dark:from-[#070A10]" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-[#F6F8FC] to-transparent dark:from-[#070A10]" />

      <div className="ticker-marquee-track items-center gap-3 px-4">
        {doubled.map((item, idx) => {
          const up = item.change_pct >= 0;
          return (
            <button
              key={`${item.code}-${idx}`}
              type="button"
              onClick={() => {
                const found = marketStocks.find((s) => s.code === item.code);
                if (found) onSelectStock(found);
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-1 font-mono text-xs transition hover:border-sky-400 dark:border-white/[0.06] dark:bg-white/[0.03]"
            >
              <span className="font-extrabold text-slate-900 dark:text-white">{item.code}</span>
              <span className="text-slate-600 dark:text-slate-300">{fmtPrice(item.price)}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                  up
                    ? "bg-emerald-500/15 text-emerald-500 dark:text-emerald-400"
                    : "bg-rose-500/15 text-rose-500 dark:text-rose-400"
                }`}
              >
                {up ? "+" : ""}
                {item.change_pct.toFixed(2)}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * KHỐI GIỚI THIỆU KIẾN TRÚC AI & 6 TRỤ CỘT HỆ SINH THÁI TRÊN TRANG CHỦ
 * Có hiệu ứng dòng chảy dữ liệu động (Animated SVG Data Stream) & Thẻ Bento phát sáng.
 */
export function HomeSystemShowcase({
  onNavigateTab,
  onOpenCopilot,
}: {
  onNavigateTab: (tab: NavTab) => void;
  onOpenCopilot: () => void;
}) {
  const [activeStage, setActiveStage] = useState<number>(0);

  const pipelineStages = [
    {
      step: "STAGE 01",
      title: "Thu thập Đa Thị trường & Vĩ mô",
      subtitle: "Yahoo Finance Realtime • Zero-Delay",
      desc: "Đồng bộ dữ liệu OHLCV của Cổ phiếu VN30, Vàng (GC=F), Ngoại hối (EURUSD=X), Crypto 24/7 cùng biến ngoại sinh S&P 500, DXY, US10Y, VIX và 5 chỉ báo kỹ thuật chuẩn hóa dừng.",
      badge: "7 Đặc trưng Dừng",
      color: "from-sky-500 to-blue-600",
      icon: <Globe className="h-5 w-5 text-sky-400" />,
    },
    {
      step: "STAGE 02",
      title: "Rolling Log-Prophet Khử Xu Hướng",
      subtitle: "Cửa sổ Cuốn chiếu 90 Phiên • Zero Leakage",
      desc: "Tách thành phần xu hướng phi tuyến và chu kỳ mùa vụ trên miền Logarit theo cửa sổ trượt, ngăn chặn triệt để hiện tượng rò rỉ dữ liệu tương lai vào tập kiểm định.",
      badge: "Khử Tính Không Dừng",
      color: "from-indigo-500 to-purple-600",
      icon: <Layers className="h-5 w-5 text-indigo-400" />,
    },
    {
      step: "STAGE 03",
      title: "Mạng Bi-LSTM Phần Dư & Optuna",
      subtitle: "Huber Loss • Bayesian Hyper-Tuning",
      desc: "Mạng nơ-ron hồi quy hai chiều học động lượng phần dư dừng (Res_Ret) kết hợp tối ưu siêu tham số tự động bằng giải thuật Bayesian Optuna qua 3 chu kỳ Walk-Forward.",
      badge: "Tối ưu Bayesian",
      color: "from-cyan-400 to-teal-500",
      icon: <BrainCircuit className="h-5 w-5 text-cyan-400" />,
    },
    {
      step: "STAGE 04",
      title: "Monte Carlo 95% & Đám mây Azure",
      subtitle: "50 Kịch bản Bất định • Cloud Native",
      desc: "Phóng 50 quỹ đạo Monte Carlo Dropout để định lượng dải tin cậy CI 95%, đồng bộ toàn bộ lịch sử dự báo, cảnh báo giá và cộng đồng lên Microsoft Azure SQL & Cloudinary CDN.",
      badge: "Azure SQL + CDN",
      color: "from-emerald-500 to-teal-600",
      icon: <Cloud className="h-5 w-5 text-emerald-400" />,
    },
  ];

  const ecosystemPillars: {
    title: string;
    tag: string;
    desc: string;
    tab: NavTab;
    accent: string;
    icon: React.ReactNode;
  }[] = [
    {
      title: "Toàn cảnh Thị trường & Bảng giá SSE",
      tag: "REALTIME STREAM",
      desc: "Bản đồ nhiệt Treemap toàn sàn, độ rộng dòng tiền, giao dịch khối ngoại và đèn nháy khớp lệnh thời gian thực.",
      tab: "market",
      accent: "text-emerald-400 bg-emerald-500/12 border-emerald-500/30",
      icon: <TrendingUp className="h-5 w-5 text-emerald-400" />,
    },
    {
      title: "Huấn luyện & Dự báo Live AI Mọi Mã",
      tag: "PROPHET + LSTM",
      desc: "Nhập bất kỳ mã cổ phiếu VN, Quốc tế, Vàng hay Bitcoin để huấn luyện mô hình mới và vẽ quạt Monte Carlo 95%.",
      tab: "live",
      accent: "text-sky-400 bg-sky-500/12 border-sky-500/30",
      icon: <Zap className="h-5 w-5 text-sky-400" />,
    },
    {
      title: "Phân bổ vốn Markowitz Đa tài sản",
      tag: "MAX SHARPE",
      desc: "Chọn từ toàn bộ 96 mã 3 sàn & Vàng/BTC, mô phỏng 900 kịch bản, vẽ Đường biên Hiệu quả (Efficient Frontier) và phân bổ tỷ trọng tối ưu.",
      tab: "portfolio",
      accent: "text-purple-400 bg-purple-500/12 border-purple-500/30",
      icon: <PieChart className="h-5 w-5 text-purple-400" />,
    },
    {
      title: "Biểu đồ Nến OHLCV & Chỉ báo Kỹ thuật",
      tag: "TECHNICAL PRO",
      desc: "Phân tích nến Nhật chuyên sâu kết hợp SMA20, EMA50, Bollinger Bands, RSI (14) và MACD Histogram đồng bộ đa tầng.",
      tab: "technical",
      accent: "text-amber-400 bg-amber-500/12 border-amber-500/30",
      icon: <BarChart3 className="h-5 w-5 text-amber-400" />,
    },
    {
      title: "Trợ lý AI Tài chính FinQuant Copilot",
      tag: "GEMINI AI",
      desc: "Hỏi đáp trực tiếp dữ liệu thực 96 mã cổ phiếu, VN-Index, Vàng, Bitcoin, tỷ giá và giải thích chỉ báo tài chính.",
      tab: "copilot",
      accent: "text-cyan-400 bg-cyan-500/12 border-cyan-500/30",
      icon: <Sparkles className="h-5 w-5 text-cyan-400" />,
    },
    {
      title: "Tin tức Báo chí, Cộng đồng & Đám mây",
      tag: "AZURE SQL & CDN",
      desc: "Tin tức thị trường tự động cập nhật kèm ảnh báo chí, diễn đàn gắn biểu đồ AI, khôi phục mật khẩu Gmail OTP và lưu ảnh Cloudinary.",
      tab: "news",
      accent: "text-rose-400 bg-rose-500/12 border-rose-500/30",
      icon: <Newspaper className="h-5 w-5 text-rose-400" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KHỐI 1: SƠ ĐỒ DÒNG CHẢY KIẾN TRÚC AI 4 TẦNG CÓ HIỆU ỨNG LUỒNG SÁNG ĐỘNG */}
      <section className="bento-card glow-border-pulse relative overflow-hidden rounded-3xl border border-sky-500/30 bg-white/95 p-6 shadow-2xl dark:bg-[#0B101C]">
        <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />

        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4 dark:border-white/[0.08]">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-400">
              <span className="live-pulse-dot" />
              <span>KIẾN TRÚC HỆ THỐNG ĐỊNH LƯỢNG ĐÁM MÂY</span>
            </div>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Quy trình 4 Tầng Stationary Hybrid Prophet–LSTM &amp; Hạ tầng Cloud
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenCopilot}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/10 px-4 py-1.5 text-xs font-bold text-sky-400 transition hover:bg-sky-500/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Hỏi Trợ lý AI về Kiến trúc Hệ thống</span>
          </button>
        </div>

        {/* Đường dẫn SVG luồng dữ liệu chạy động giữa 4 tầng (Desktop) */}
        <div className="relative mt-5 hidden lg:block">
          <svg viewBox="0 0 1000 28" className="h-7 w-full overflow-visible">
            <line
              x1="120"
              y1="14"
              x2="880"
              y2="14"
              stroke="rgba(56,189,248,0.18)"
              strokeWidth="2"
            />
            <line
              x1="120"
              y1="14"
              x2="880"
              y2="14"
              stroke="#05e6fd"
              strokeWidth="2.5"
              className="stream-line-anim"
            />
            {[125, 375, 625, 875].map((cx, i) => (
              <g key={i}>
                <circle
                  cx={cx}
                  cy="14"
                  r="7"
                  fill={activeStage === i ? "#05e6fd" : "#0F172A"}
                  stroke="#05e6fd"
                  strokeWidth="2"
                />
              </g>
            ))}
          </svg>
        </div>

        {/* 4 Thẻ Tầng Kiến Trúc */}
        <div className="mt-2 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {pipelineStages.map((st, idx) => {
            const isAct = activeStage === idx;
            return (
              <div
                key={st.step}
                onMouseEnter={() => setActiveStage(idx)}
                style={{ animationDelay: `${idx * 0.08}s` }}
                className={`bento-card fade-up cursor-pointer rounded-2xl border p-4 transition-all ${
                  isAct
                    ? "border-sky-400/70 bg-gradient-to-b from-sky-500/[0.11] to-transparent shadow-lg shadow-sky-500/10"
                    : "border-slate-200/80 bg-slate-50/70 dark:border-white/[0.07] dark:bg-[#101626]/80"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-[10.5px] font-extrabold text-sky-400">
                    {st.step}
                  </span>
                  <div className="float-gentle flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                    {st.icon}
                  </div>
                </div>

                <h3 className="mt-3 text-sm font-extrabold text-slate-900 dark:text-white">
                  {st.title}
                </h3>
                <div className="mt-0.5 font-mono text-[10.5px] font-semibold text-sky-400">
                  {st.subtitle}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {st.desc}
                </p>

                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                  <ShieldCheck className="h-3 w-3 text-emerald-400" />
                  <span>{st.badge}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* KHỐI 2: 6 PHÂN HỆ CHỨC NĂNG CỐT LÕI (BENTO INTERACTIVE CARDS) */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
              KHÁM PHÁ TOÀN DIỆN HỆ SINH THÁI
            </div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              6 Phân hệ Chức năng Tích hợp trên Một Nền tảng
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400">
            Nhấp vào bất kỳ phân hệ nào để trải nghiệm trực tiếp →
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ecosystemPillars.map((p, idx) => (
            <button
              key={p.title}
              type="button"
              onClick={() => onNavigateTab(p.tab)}
              style={{ animationDelay: `${idx * 0.06}s` }}
              className="bento-card fade-up group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/95 p-5 text-left dark:border-white/[0.08] dark:bg-obsidian-900/90"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="float-gentle flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-100 dark:bg-white/[0.05]">
                    {p.icon}
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-extrabold ${p.accent}`}
                  >
                    {p.tag}
                  </span>
                </div>

                <h3 className="mt-3.5 text-base font-extrabold text-slate-900 transition group-hover:text-[#2898f1] dark:text-white">
                  {p.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {p.desc}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs font-bold text-[#2898f1] dark:border-white/[0.06]">
                <span>Mở phân hệ chức năng</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Khối Bento 3 cột "Tổng quan Thực nghiệm 4 Thị trường" kiểu FireAnt */
export function FireAntBentoSummary({
  items,
  selectedTicker,
  predCount,
  csvUrl,
  summaryXlsx,
  onSelect,
}: {
  items: BenchmarkItem[];
  selectedTicker: string;
  predCount: number;
  csvUrl: string;
  summaryXlsx?: string | null;
  onSelect: (folder: string) => void;
}) {
  if (items.length === 0) return null;
  const wins = items.filter((i) => (i.return_pct ?? 0) > (i.bh_return_pct ?? 0)).length;
  const ranked = [...items].sort((a, b) => (b.sharpe ?? -99) - (a.sharpe ?? -99));
  const maxSharpe = Math.max(...ranked.map((r) => Math.abs(r.sharpe ?? 0)), 1);
  const byFolder = Object.fromEntries(items.map((i) => [i.folder, i]));

  const barGradients = [
    "from-orange-500 to-amber-400",
    "from-blue-600 to-sky-400",
    "from-cyan-500 to-teal-300",
    "from-indigo-500 to-blue-400",
  ];

  return (
    <section className="space-y-4 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-sky-600 dark:text-sky-400">
            <span className="live-pulse-dot" /> Tổng hợp Thực nghiệm Đa thị trường
          </div>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Tổng quan Thực nghiệm 4 Thị trường.
          </h2>
        </div>

        <div className="flex flex-wrap gap-6">
          <div>
            <div className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {items.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Thị trường</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              5
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Mô hình đối chứng</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {wins}/{items.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Thắng Buy &amp; Hold</div>
          </div>
        </div>
      </div>

      <div className="bento-card grid gap-6 rounded-2xl border border-slate-200/90 bg-white/90 p-6 shadow-xl dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:grid-cols-12">
        {/* Cột 1: Thanh tiến trình ngang tự chạy xếp hạng 4 mã */}
        <div className="lg:col-span-4">
          <div className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Xếp hạng Sharpe Ratio &amp; MAPE
          </div>
          <div className="space-y-3.5">
            {ranked.map((s, idx) => {
              const pct = Math.max(16, Math.min(100, Math.round(((Math.max(0, s.sharpe ?? 0)) / maxSharpe) * 100)));
              return (
                <button
                  key={s.folder}
                  onClick={() => onSelect(s.folder)}
                  className="block w-full text-left group"
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-slate-900 group-hover:text-sky-500 dark:text-white">
                      {idx + 1}. {s.ticker}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300">
                      Sharpe {s.sharpe?.toFixed(2) ?? "—"} • MAPE {s.mape?.toFixed(2)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.07]">
                    <div
                      className={`prog-grow h-full rounded-full bg-gradient-to-r ${barGradients[idx % barGradients.length]}`}
                      style={{ width: `${pct}%`, animationDelay: `${idx * 0.08}s` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cột 2: 3 điểm nhấn thực nghiệm (VCB.VN, GC=F, EURUSD=X) */}
        <div className="lg:col-span-5">
          <div className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Điểm nhấn Thực nghiệm Nổi bật
          </div>
          <div className="space-y-2.5">
            {(["VCB_VN", "GC_F", "EURUSD_X"] as const).map((fk) => {
              const s = byFolder[fk];
              if (!s) return null;
              const imp =
                s.prophet_rmse && s.rmse != null
                  ? ((s.prophet_rmse - s.rmse) / s.prophet_rmse) * 100
                  : null;
              const alpha =
                s.return_pct != null && s.bh_return_pct != null
                  ? s.return_pct - s.bh_return_pct
                  : null;
              return (
                <div
                  key={fk}
                  onClick={() => onSelect(fk)}
                  className="cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 transition hover:-translate-y-0.5 hover:border-sky-400/50 dark:border-white/[0.07] dark:bg-obsidian-950/60"
                >
                  <div className="flex items-center justify-between font-mono text-xs font-bold">
                    <span className="text-slate-900 dark:text-white">
                      {s.ticker} • {SHORT_CATEGORY[fk]}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {signed(s.return_pct)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {imp != null && (
                      <>
                        Giảm <b className="text-slate-900 dark:text-slate-200">{imp.toFixed(1)}%</b>{" "}
                        RMSE vs Prophet (MAPE <b>{s.mape?.toFixed(2)}%</b>),{" "}
                      </>
                    )}
                    vượt Buy &amp; Hold{" "}
                    <b className="text-emerald-600 dark:text-emerald-400">{signed(alpha)}</b> với
                    Max DD {s.max_dd?.toFixed(2)}%.
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cột 3: Xuất báo cáo nhanh + Nút Pill trắng */}
        <div className="flex flex-col justify-between lg:col-span-3">
          <div>
            <div className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Xuất Báo cáo &amp; Dữ liệu
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-950/60">
              <div className="flex items-center justify-between font-mono text-xs font-bold">
                <span className="text-slate-600 dark:text-slate-400">Mã đang chọn</span>
                <span className="text-sky-600 dark:text-sky-400">{selectedTicker}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Gồm đầy đủ <b className="text-slate-900 dark:text-white">{predCount} phiên</b> tập
                Test (5 mô hình, CI 95% và Equity Curve), định dạng UTF-8 chuẩn Excel.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <a
              href={csvUrl}
              className="cta-white-pill flex h-11 w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-4 text-xs font-bold text-white shadow-lg dark:bg-white dark:text-[#090C12]"
            >
              <Download className="h-4 w-4" />
              Tải CSV kết quả {selectedTicker}
            </a>
            {summaryXlsx && (
              <a
                href={summaryXlsx}
                download
                className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 transition hover:border-sky-400 hover:text-sky-500 dark:border-white/[0.16] dark:text-slate-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                Tải Excel tổng hợp 4 mã
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Bảng xếp hạng chi tiết 4 tài sản chuẩn (dùng trong tab Đối chứng) */
export function MultiAssetOverview({
  items,
  summaryXlsx,
  selected,
  onSelect,
}: {
  items: BenchmarkItem[];
  summaryXlsx?: string | null;
  selected: string;
  onSelect: (folder: string) => void;
}) {
  if (items.length === 0) return null;

  const withImp = items.map((it) => {
    const impPro =
      it.prophet_rmse && it.rmse != null ? ((it.prophet_rmse - it.rmse) / it.prophet_rmse) * 100 : null;
    const alpha =
      it.return_pct != null && it.bh_return_pct != null ? it.return_pct - it.bh_return_pct : null;
    return { ...it, impPro, alpha };
  });

  const bestBy = (key: "mape" | "da" | "sharpe" | "alpha", lowerIsBetter = false) => {
    let best: string | null = null;
    let bestVal = lowerIsBetter ? Infinity : -Infinity;
    withImp.forEach((it) => {
      const v = it[key] as number | null | undefined;
      if (v == null) return;
      if (lowerIsBetter ? v < bestVal : v > bestVal) {
        bestVal = v;
        best = it.folder;
      }
    });
    return best;
  };

  const bestMape = bestBy("mape", true);
  const bestDa = bestBy("da");
  const bestSharpe = bestBy("sharpe");
  const bestAlpha = bestBy("alpha");

  const rankOf = (key: "mape" | "da" | "sharpe" | "alpha", lower = false) => {
    const sorted = [...withImp]
      .filter((x) => x[key] != null)
      .sort((a, b) => ((a[key] as number) - (b[key] as number)) * (lower ? 1 : -1));
    const m = new Map<string, number>();
    sorted.forEach((x, i) => m.set(x.folder, i + 1));
    return m;
  };
  const rMape = rankOf("mape", true);
  const rDa = rankOf("da");
  const rSh = rankOf("sharpe");
  const rAl = rankOf("alpha");
  const scored = withImp
    .map((it) => ({
      ...it,
      score:
        ((rMape.get(it.folder) ?? 4) + (rDa.get(it.folder) ?? 4) + (rSh.get(it.folder) ?? 4) + (rAl.get(it.folder) ?? 4)) / 4,
    }))
    .sort((a, b) => a.score - b.score);

  const cell = (folder: string, best: string | null) =>
    folder === best ? "text-sky-600 dark:text-sky-400 font-extrabold" : "";

  return (
    <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-6 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900/90">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-500">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Bảng Xếp hạng &amp; So sánh Chéo 4 Tài sản Chuẩn
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mô hình Hybrid + Vĩ mô trên tập Test 20% — bấm vào dòng để chuyển nhanh
            </p>
          </div>
        </div>
        {summaryXlsx && (
          <a
            href={summaryXlsx}
            download
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white dark:text-emerald-400"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel tổng hợp 4 mã
          </a>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="bg-slate-100 font-bold uppercase text-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
            <tr>
              <th className="px-3 py-3">Hạng</th>
              <th className="px-3 py-3">Tài sản</th>
              <th className="px-3 py-3 text-right">RMSE</th>
              <th className="px-3 py-3 text-right">MAE</th>
              <th className="px-3 py-3 text-right">MAPE</th>
              <th className="px-3 py-3 text-right">DA (%)</th>
              <th className="px-3 py-3 text-right">Giảm sai số vs Prophet</th>
              <th className="px-3 py-3 text-right">Lợi nhuận AI</th>
              <th className="px-3 py-3 text-right">Alpha vs B&amp;H</th>
              <th className="px-3 py-3 text-right">Sharpe</th>
              <th className="px-3 py-3 text-right">Max DD</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 font-mono dark:divide-white/[0.06]">
            {scored.map((it, idx) => {
              const isFx = it.folder === "EURUSD_X";
              const active = it.folder === selected;
              return (
                <tr
                  key={it.folder}
                  onClick={() => onSelect(it.folder)}
                  className={`cursor-pointer transition ${
                    active ? "bg-sky-500/[0.10]" : "hover:bg-slate-50 dark:hover:bg-obsidian-850"
                  }`}
                >
                  <td className="px-3 py-3">
                    {idx === 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 px-2 py-0.5 font-sans text-[11px] font-extrabold text-white">
                        <Crown className="h-3 w-3" /> 1
                      </span>
                    ) : (
                      <span className="pl-2 font-bold text-slate-500">{idx + 1}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 font-sans">
                    <div className="font-bold text-slate-900 dark:text-white">{it.ticker}</div>
                    <div className="text-[10.5px] text-slate-500">
                      {SHORT_CATEGORY[it.folder] ?? it.category}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right">{fmtPrice(it.rmse, isFx)}</td>
                  <td className="px-3 py-3 text-right">{it.mae != null ? fmtPrice(it.mae, isFx) : "—"}</td>
                  <td className={`px-3 py-3 text-right ${cell(it.folder, bestMape)}`}>{it.mape?.toFixed(2)}%</td>
                  <td className={`px-3 py-3 text-right ${cell(it.folder, bestDa)}`}>
                    {it.da != null ? `${it.da.toFixed(2)}%` : "—"}
                  </td>
                  <td className={`px-3 py-3 text-right ${(it.impPro ?? 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                    {it.impPro != null ? `${it.impPro >= 0 ? "-" : "+"}${Math.abs(it.impPro).toFixed(1)}%` : "—"}
                  </td>
                  <td className="px-3 py-3 text-right">{signed(it.return_pct)}</td>
                  <td className={`px-3 py-3 text-right ${cell(it.folder, bestAlpha)} ${(it.alpha ?? 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                    {signed(it.alpha)}
                  </td>
                  <td className={`px-3 py-3 text-right ${cell(it.folder, bestSharpe)}`}>{it.sharpe?.toFixed(2) ?? "—"}</td>
                  <td className="px-3 py-3 text-right text-slate-600 dark:text-slate-400">
                    {it.max_dd != null ? `${it.max_dd.toFixed(2)}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Khối Kiểm định Thống kê Diebold–Mariano (HLN) & Hiệu chuẩn Bất định CI 95% (PICP / MPIW) */
export function StatisticalValidationCard({
  ticker,
  isFx = false,
  report,
}: {
  ticker: string;
  isFx?: boolean;
  report?: StatisticalTestsReport | null;
}) {
  if (!report) return null;
  const cal = report.uncertainty_calibration;
  const dms = report.dm_comparisons || [];

  return (
    <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900/95 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-500">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Kiểm định Ý nghĩa Thống kê Diebold–Mariano &amp; Hiệu chuẩn Split Conformal CI 95% — {ticker}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hiệu chỉnh Harvey–Leybourne–Newbold (1997) &amp; {cal?.method || "MC Dropout + Split Conformal (ACI)"} — Zero Data Leakage
            </p>
          </div>
        </div>
        {cal && (
          <div className="flex flex-wrap items-center gap-2">
            {cal.conformal_q95 != null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/12 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400">
                Conformal q95: {cal.conformal_q95.toFixed(2)}
                {cal.effective_q95_mean != null && Math.abs(cal.effective_q95_mean - cal.conformal_q95) >= 0.02
                  ? ` → ACI ${cal.effective_q95_mean.toFixed(2)}`
                  : ""}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
              PICP 95%: {cal.picp_pct.toFixed(2)}% ({cal.covered_sessions}/{cal.total_sessions} phiên)
            </span>
          </div>
        )}
      </div>

      {cal && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Độ bao phủ thực tế (PICP)
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-emerald-500">
              {cal.picp_pct.toFixed(2)}%
            </div>
            <div className="text-[10.5px] text-slate-400">
              Mục tiêu danh nghĩa: {cal.nominal_pct}% ({cal.coverage_gap_pct >= 0 ? "+" : ""}
              {cal.coverage_gap_pct.toFixed(2)}%)
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Độ rộng tuyệt đối (MPIW)
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
              {fmtPrice(cal.mpiw, isFx)}
            </div>
            <div className="text-[10.5px] text-slate-400">
              Độ rộng tương đối: ±{(cal.relative_width_pct / 2).toFixed(2)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Độ rộng chuẩn hóa (PINAW)
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-sky-500">
              {cal.pinaw_pct.toFixed(2)}%
            </div>
            <div className="text-[10.5px] text-slate-400">Chuẩn hóa theo biên độ tập Test</div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/60">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Xếp hạng Hiệu chuẩn CI 95%
            </div>
            <div className="mt-1 text-xs font-extrabold text-amber-500 dark:text-amber-400">
              {cal.calibration_grade}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {cal.conformal_q95 != null
                ? `Split Conformal q95 = ${cal.conformal_q95.toFixed(2)} (vs 1.96 Gauss)`
                : "50 kịch bản MC Dropout + Aleatoric"}
            </div>
          </div>
        </div>
      )}

      {dms.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-slate-100 font-bold uppercase text-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
              <tr>
                <th className="px-3.5 py-2.5">Mô hình Đối chứng</th>
                <th className="px-3.5 py-2.5 text-right">Thống kê DM (HLN)</th>
                <th className="px-3.5 py-2.5 text-right">p-value</th>
                <th className="px-3.5 py-2.5 text-right">Giảm RMSE</th>
                <th className="px-3.5 py-2.5">Mức ý nghĩa</th>
                <th className="px-3.5 py-2.5">Kết luận Học thuật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 font-mono dark:divide-white/[0.06]">
              {dms.map((dm) => (
                <tr key={dm.baseline_col} className="hover:bg-slate-50/70 dark:hover:bg-obsidian-850">
                  <td className="px-3.5 py-2.5 font-sans font-bold text-slate-900 dark:text-white">
                    {dm.baseline_model}
                  </td>
                  <td
                    className={`px-3.5 py-2.5 text-right font-bold ${
                      dm.dm_stat < 0 ? "text-emerald-500" : "text-slate-500"
                    }`}
                  >
                    {dm.dm_stat.toFixed(3)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    {dm.p_value <= 0.0001 ? "< 0.0001" : dm.p_value.toFixed(4)}
                  </td>
                  <td
                    className={`px-3.5 py-2.5 text-right font-bold ${
                      dm.loss_reduction_pct >= 0 ? "text-emerald-500" : "text-rose-500"
                    }`}
                  >
                    {dm.loss_reduction_pct >= 0 ? `-${dm.loss_reduction_pct.toFixed(1)}%` : `+${Math.abs(dm.loss_reduction_pct).toFixed(1)}%`}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        dm.significant_95 && dm.candidate_better
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-slate-500/15 text-slate-400"
                      }`}
                    >
                      {dm.significance_code}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 font-sans text-slate-600 dark:text-slate-300">
                    {dm.conclusion}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
