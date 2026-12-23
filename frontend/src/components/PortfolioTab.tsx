"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  PieChart,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  MarketStockItem,
  PortfolioAllocation,
  PortfolioOptimizationResponse,
} from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

const MACRO_ASSETS = [
  {
    ticker: "GC=F",
    code: "GC=F",
    name: "Vàng quốc tế (USD/oz)",
    sector: "Hàng hóa",
    exchange: "MACRO",
  },
  {
    ticker: "BTC-USD",
    code: "BTC",
    name: "Bitcoin (BTC/USD)",
    sector: "Tài sản số",
    exchange: "MACRO",
  },
  {
    ticker: "EURUSD=X",
    code: "EUR/USD",
    name: "Tỷ giá EUR/USD",
    sector: "Ngoại hối",
    exchange: "MACRO",
  },
];

const FALLBACK_QUICK_CODES = [
  { ticker: "VCB.VN", code: "VCB", name: "Vietcombank", sector: "Ngân hàng", exchange: "HOSE", is_vn30: true },
  { ticker: "FPT.VN", code: "FPT", name: "CTCP FPT", sector: "Công nghệ", exchange: "HOSE", is_vn30: true },
  { ticker: "HPG.VN", code: "HPG", name: "Hòa Phát", sector: "Thép", exchange: "HOSE", is_vn30: true },
  { ticker: "GAS.VN", code: "GAS", name: "PV Gas", sector: "Dầu khí", exchange: "HOSE", is_vn30: true },
  { ticker: "MWG.VN", code: "MWG", name: "Thế Giới Di Động", sector: "Bán lẻ", exchange: "HOSE", is_vn30: true },
  { ticker: "SSI.VN", code: "SSI", name: "Chứng khoán SSI", sector: "Chứng khoán", exchange: "HOSE", is_vn30: true },
  { ticker: "VNM.VN", code: "VNM", name: "Vinamilk", sector: "Tiêu dùng", exchange: "HOSE", is_vn30: true },
];

type BoardFilter = "ALL" | "VN30" | "HOSE" | "HNX" | "UPCoM" | "MACRO";

interface SelectableAsset {
  ticker: string;
  code: string;
  name: string;
  sector: string;
  exchange: string;
  is_vn30?: boolean;
  change_pct?: number;
}

const BAR_COLORS = [
  "from-[#157cff] to-[#05e6fd]",
  "from-emerald-500 to-teal-400",
  "from-amber-500 to-orange-400",
  "from-purple-500 to-indigo-400",
  "from-rose-500 to-pink-400",
  "from-sky-500 to-blue-400",
  "from-lime-500 to-emerald-400",
  "from-fuchsia-500 to-purple-400",
];

export default function PortfolioTab({
  watchlist,
  marketStocks,
  initialResult = null,
  onResultChange,
  savedTickers,
  onTickersChange,
  savedCapital,
  onCapitalChange,
}: {
  watchlist: string[];
  marketStocks: MarketStockItem[];
  initialResult?: PortfolioOptimizationResponse | null;
  onResultChange?: (d: PortfolioOptimizationResponse | null) => void;
  savedTickers?: string[];
  onTickersChange?: (tks: string[]) => void;
  savedCapital?: number;
  onCapitalChange?: (cap: number) => void;
}) {
  const [selectedTickers, setSelectedTickers] = useState<string[]>(() =>
    savedTickers && savedTickers.length >= 2
      ? savedTickers
      : watchlist.length >= 2
        ? watchlist.slice(0, 6)
        : ["VCB.VN", "FPT.VN", "HPG.VN", "GC=F"]
  );
  const [capital, setCapital] = useState<number>(savedCapital ?? 100_000_000);
  const [maxWeightPct, setMaxWeightPct] = useState<number>(45);
  const [useAiViews, setUseAiViews] = useState<boolean>(false);
  const [activeMode, setActiveMode] = useState<"max_sharpe" | "min_volatility" | "equal_weight">(
    "max_sharpe"
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filterBoard, setFilterBoard] = useState<BoardFilter>("ALL");
  const [selectionHint, setSelectionHint] = useState<string | null>(null);
  const [data, setData] = useState<PortfolioOptimizationResponse | null>(initialResult ?? null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const updateSelectedTickers = (nextOrUpdater: string[] | ((prev: string[]) => string[])) => {
    setSelectedTickers((prev) => {
      const next = typeof nextOrUpdater === "function" ? nextOrUpdater(prev) : nextOrUpdater;
      onTickersChange?.(next);
      return next;
    });
  };

  const runOptimize = useCallback(
    async (tks: string[], cap: number, maxWPct = maxWeightPct, aiViews = useAiViews) => {
      if (tks.length < 2) {
        setError("Vui lòng chọn ít nhất 2 mã tài sản để tối ưu hóa hiệp phương sai.");
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/portfolio/optimize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tickers: tks,
            capital: cap,
            max_weight: maxWPct / 100.0,
            use_ai_views: aiViews,
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || "Không tối ưu được phân bổ vốn.");
        const typed = d as PortfolioOptimizationResponse;
        setData(typed);
        onResultChange?.(typed);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ.");
      } finally {
        setLoading(false);
      }
    },
    [onResultChange, maxWeightPct, useAiViews]
  );

  const allAssets = useMemo<SelectableAsset[]>(() => {
    const byTk = new Map<string, SelectableAsset>();
    const sourceStocks =
      marketStocks.length > 0
        ? marketStocks
        : FALLBACK_QUICK_CODES.map((x) => ({ ...x, change_pct: undefined }));

    sourceStocks.forEach((s) => {
      const key = s.ticker.toUpperCase();
      if (!byTk.has(key)) {
        byTk.set(key, {
          ticker: s.ticker,
          code: s.code,
          name: s.name,
          sector: s.sector,
          exchange: s.exchange || "HOSE",
          is_vn30: s.is_vn30,
          change_pct: s.change_pct,
        });
      }
    });

    MACRO_ASSETS.forEach((m) => {
      if (!byTk.has(m.ticker.toUpperCase())) {
        byTk.set(m.ticker.toUpperCase(), m);
      }
    });

    [...watchlist, ...selectedTickers].forEach((tk) => {
      const norm = tk.toUpperCase();
      if (!byTk.has(norm)) {
        byTk.set(norm, {
          ticker: tk,
          code: tk.replace(".VN", ""),
          name: tk,
          sector: "Tùy chọn",
          exchange: "HOSE",
        });
      }
    });

    return Array.from(byTk.values());
  }, [marketStocks, watchlist, selectedTickers]);

  const assetByTicker = useMemo(() => {
    const m = new Map<string, SelectableAsset>();
    allAssets.forEach((a) => m.set(a.ticker.toUpperCase(), a));
    return m;
  }, [allAssets]);

  const boardCounts = useMemo(() => {
    let vn30 = 0;
    let hose = 0;
    let hnx = 0;
    let upcom = 0;
    let macro = 0;
    allAssets.forEach((a) => {
      if (a.is_vn30) vn30++;
      if (a.exchange === "HOSE") hose++;
      else if (a.exchange === "HNX") hnx++;
      else if (a.exchange === "UPCoM") upcom++;
      else if (a.exchange === "MACRO") macro++;
    });
    return { all: allAssets.length, vn30, hose, hnx, upcom, macro };
  }, [allAssets]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAssets.filter((a) => {
      if (filterBoard === "VN30" && !a.is_vn30) return false;
      if (filterBoard === "HOSE" && a.exchange !== "HOSE") return false;
      if (filterBoard === "HNX" && a.exchange !== "HNX") return false;
      if (filterBoard === "UPCoM" && a.exchange !== "UPCoM") return false;
      if (filterBoard === "MACRO" && a.exchange !== "MACRO") return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.ticker.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.sector.toLowerCase().includes(q) ||
        a.exchange.toLowerCase().includes(q)
      );
    });
  }, [allAssets, filterBoard, searchQuery]);

  const toggleAsset = (tk: string) => {
    updateSelectedTickers((prev) => {
      if (prev.includes(tk)) {
        if (prev.length <= 2) {
          setSelectionHint("Cần giữ tối thiểu 2 mã để tính ma trận hiệp phương sai.");
          return prev;
        }
        setSelectionHint(null);
        return prev.filter((x) => x !== tk);
      }
      if (prev.length >= 8) {
        setSelectionHint("Rổ phân bổ vốn hỗ trợ tối đa 8 mã cùng lúc. Hãy bấm × bỏ bớt mã cũ trước.");
        return prev;
      }
      setSelectionHint(null);
      return [...prev, tk];
    });
  };

  const currentAlloc: PortfolioAllocation | null = data
    ? activeMode === "max_sharpe"
      ? data.max_sharpe
      : activeMode === "min_volatility"
        ? data.min_volatility
        : data.equal_weight
    : null;

  return (
    <div className="space-y-6">
      {/* Header & Cấu hình Vốn + Chọn Mã (đủ 96 mã 3 sàn & Vĩ mô) */}
      <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-6 dark:border-white/[0.08] dark:bg-obsidian-900/95">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-500 dark:text-sky-400">
              <Sparkles className="h-3.5 w-3.5" /> Markowitz 252 Phiên • Ledoit–Wolf Shrinkage &amp; SLSQP
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Tối ưu hóa Phân bổ vốn Đa Tài sản
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Khớp lịch giao dịch chuẩn 1 năm (252 phiên), quy đổi tỷ giá USD/VND, co rút hiệp phương sai{" "}
              <b className="text-slate-700 dark:text-slate-200">Ledoit–Wolf</b>, giới hạn trần tỷ trọng và đo rủi ro đuôi{" "}
              <b className="text-rose-500 dark:text-rose-400">CVaR 95%</b>
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-[10.5px] font-bold uppercase text-slate-400">
                Tổng vốn phân bổ (VNĐ)
              </label>
              <select
                value={capital}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setCapital(v);
                  onCapitalChange?.(v);
                }}
                className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-bold text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              >
                <option value={50_000_000}>50,000,000 ₫</option>
                <option value={100_000_000}>100,000,000 ₫</option>
                <option value={200_000_000}>200,000,000 ₫</option>
                <option value={500_000_000}>500,000,000 ₫</option>
                <option value={1_000_000_000}>1,000,000,000 ₫</option>
                <option value={5_000_000_000}>5,000,000,000 ₫</option>
              </select>
            </div>

            <div className="min-w-[140px]">
              <label className="mb-1 block text-[10.5px] font-bold uppercase text-slate-400">
                Trần tỷ trọng / mã: <span className="font-mono text-sky-400">{maxWeightPct}%</span>
              </label>
              <input
                type="range"
                min={25}
                max={100}
                step={5}
                value={maxWeightPct}
                onChange={(e) => setMaxWeightPct(Number(e.target.value))}
                className="h-2.5 w-full accent-[#157cff]"
              />
            </div>

            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-slate-200">
              <input
                type="checkbox"
                checked={useAiViews}
                onChange={(e) => setUseAiViews(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#157cff]"
              />
              <span>Black–Litterman AI</span>
            </label>

            <button
              type="button"
              disabled={loading}
              onClick={() => runOptimize(selectedTickers, capital, maxWeightPct, useAiViews)}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#157cff] px-5 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#2898f1] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Tính Tỷ trọng Tối ưu</span>
            </button>
          </div>
        </div>

        {/* Rổ đang chọn + Nạp nhanh từ Watchlist */}
        <div className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-950/60">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Rổ phân bổ đang chọn (<span className="font-mono font-bold text-[#2898f1]">{selectedTickers.length}/8</span> mã · tối thiểu 2 mã):
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {watchlist.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    const wl = watchlist.slice(0, 8);
                    updateSelectedTickers(wl);
                    setSelectionHint(null);
                  }}
                  className="font-semibold text-sky-500 hover:underline dark:text-sky-400"
                >
                  ★ Nạp nhanh từ Watchlist ({watchlist.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const def = ["VCB.VN", "FPT.VN", "HPG.VN", "GC=F"];
                  updateSelectedTickers(def);
                  setSelectionHint(null);
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Khôi phục mặc định
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {selectedTickers.map((tk) => {
              const info = assetByTicker.get(tk.toUpperCase());
              return (
                <span
                  key={tk}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#157cff]/40 bg-[#157cff]/15 px-2.5 py-1 font-mono text-xs font-bold text-[#2898f1]"
                >
                  <span>{info?.code || tk.replace(".VN", "")}</span>
                  {info?.exchange && (
                    <span className="rounded bg-white/10 px-1 py-0.5 text-[9px] text-sky-300">
                      {info.exchange === "MACRO" ? "Vĩ mô" : info.exchange}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Bỏ ${tk}`}
                    onClick={() => toggleAsset(tk)}
                    className="rounded p-0.5 transition hover:bg-[#157cff]/30"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </div>

        {/* Bộ tìm kiếm & Lọc sàn trong đủ 96 mã */}
        <div className="mt-4 space-y-3">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Tìm trong ${allAssets.length} mã (VD: VCB, SHS, BSR, Thép, Ngân hàng, Vàng...)`}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: `Tất cả (${boardCounts.all})` },
                  { id: "VN30", label: `VN30 (${boardCounts.vn30})` },
                  { id: "HOSE", label: `HOSE (${boardCounts.hose})` },
                  { id: "HNX", label: `HNX (${boardCounts.hnx})` },
                  { id: "UPCoM", label: `UPCoM (${boardCounts.upcom})` },
                  { id: "MACRO", label: `Vàng/Crypto (${boardCounts.macro})` },
                ] as { id: BoardFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterBoard(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                    filterBoard === tab.id
                      ? "bg-[#157cff] text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-400 dark:border-white/[0.08] dark:bg-obsidian-950 dark:text-slate-400"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Đang hiển thị <b className="font-mono text-slate-600 dark:text-slate-200">{filteredAssets.length}</b> / {allAssets.length} tài sản — bấm để thêm hoặc bỏ khỏi rổ phân bổ vốn
            </span>
          </div>

          {filteredAssets.length > 0 ? (
            <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {filteredAssets.map((asset) => {
                const on = selectedTickers.includes(asset.ticker);
                const chg = asset.change_pct;
                return (
                  <button
                    key={asset.ticker}
                    type="button"
                    onClick={() => toggleAsset(asset.ticker)}
                    title={`${asset.code} • ${asset.name} (${asset.sector})`}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                      on
                        ? "border-[#157cff] bg-[#157cff]/15 ring-1 ring-[#157cff]/40"
                        : "border-slate-200/80 bg-slate-50/70 hover:border-sky-400/70 dark:border-white/[0.07] dark:bg-obsidian-950/75"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono text-xs font-extrabold ${
                          on ? "text-[#2898f1]" : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {asset.code}
                      </span>
                      <span className="rounded bg-slate-200/80 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-600 dark:bg-white/[0.07] dark:text-slate-400">
                        {asset.exchange === "MACRO" ? "Vĩ mô" : asset.exchange}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {asset.name}
                      </span>
                      {chg != null && (
                        <span
                          className={`shrink-0 font-mono text-[10px] font-bold ${
                            chg >= 0 ? "text-emerald-500" : "text-rose-500"
                          }`}
                        >
                          {chg >= 0 ? "+" : ""}
                          {chg.toFixed(1)}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-white/[0.1]">
              Không tìm thấy mã nào khớp với từ khóa &ldquo;{searchQuery}&rdquo;.
            </div>
          )}
        </div>

        {selectionHint && (
          <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-500 dark:text-amber-300">
            {selectionHint}
          </div>
        )}

        {data?.skipped_tickers && data.skipped_tickers.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-500 dark:text-amber-300">
            Một số mã tạm bỏ qua do chưa đủ tối thiểu 15 phiên dữ liệu: {data.skipped_tickers.join(", ")}.
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            {error}
          </div>
        )}
      </section>

      {!data && (
        <section className="bento-card flex flex-col items-center justify-between gap-4 rounded-2xl border border-dashed border-sky-400/35 bg-sky-500/[0.04] p-6 text-center sm:flex-row sm:text-left">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Sẵn sàng tính tỷ trọng phân bổ vốn ({selectedTickers.length} mã đã chọn)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Trang chỉ tính toán khi bạn bấm nút để giữ tốc độ mở trang tức thì. Bạn có thể chọn thêm mã trong danh sách 96 mã phía trên rồi bắt đầu.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => runOptimize(selectedTickers, capital)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#157cff] px-5 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#2898f1] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>Tính Tỷ trọng Tối ưu ngay</span>
          </button>
        </section>
      )}

      {data && currentAlloc && (
        <>
          {/* 3 Chế độ Chiến lược Phân bổ */}
          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                {
                  id: "max_sharpe",
                  alloc: data.max_sharpe,
                  icon: <TrendingUp className="h-4 w-4 text-emerald-400" />,
                  badge: "Khuyên dùng AI",
                },
                {
                  id: "min_volatility",
                  alloc: data.min_volatility,
                  icon: <ShieldCheck className="h-4 w-4 text-sky-400" />,
                  badge: "Phòng thủ Rủi ro",
                },
                {
                  id: "equal_weight",
                  alloc: data.equal_weight,
                  icon: <PieChart className="h-4 w-4 text-amber-400" />,
                  badge: "Đối chứng 1/N",
                },
              ] as const
            ).map((card) => {
              const active = activeMode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setActiveMode(card.id)}
                  className={`bento-card rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-[#157cff] bg-[#157cff]/[0.08] ring-1 ring-[#157cff]/40"
                      : "border-slate-200/90 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/90"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      {card.icon}
                      {card.alloc.name}
                    </span>
                    {active && <CheckCircle2 className="h-4 w-4 text-[#2898f1]" />}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 font-mono">
                    <div>
                      <div className="text-[10px] text-slate-400">Lợi suất năm</div>
                      <div className="text-sm font-extrabold text-emerald-400">
                        {card.alloc.expected_return_pct >= 0 ? "+" : ""}
                        {card.alloc.expected_return_pct.toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Độ biến động</div>
                      <div className="text-sm font-extrabold text-amber-400">
                        {card.alloc.volatility_pct.toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Sharpe / Sortino</div>
                      <div className="text-sm font-extrabold text-sky-400">
                        {card.alloc.sharpe.toFixed(2)}
                        {card.alloc.sortino != null ? ` / ${card.alloc.sortino.toFixed(2)}` : ""}
                      </div>
                    </div>
                  </div>
                  {card.alloc.cvar_95_vnd != null && (
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/60 pt-2 font-mono text-[10.5px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                      <span>
                        CVaR 95%/ngày:{" "}
                        <b className="text-rose-400">
                          -{card.alloc.cvar_95_daily_pct?.toFixed(2)}% ({card.alloc.cvar_95_vnd.toLocaleString("en-US")} ₫)
                        </b>
                      </span>
                      {card.alloc.max_drawdown_pct != null && (
                        <span>MDD: {card.alloc.max_drawdown_pct.toFixed(1)}%</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Biểu đồ Đường biên Hiệu quả SVG + Bảng Phân bổ Tiền mặt */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Đường biên Hiệu quả Markowitz (Efficient Frontier)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Trục ngang: Rủi ro biến động năm (%) • Trục dọc: Tỷ suất sinh lời kỳ vọng năm (%)
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  Rf = {data.rf_rate_pct}%/năm
                </span>
              </div>

              {(() => {
                const pts = data.frontier;
                const vols = pts.map((p) => p.vol);
                const rets = pts.map((p) => p.ret);
                const vMin = Math.min(...vols, data.min_volatility.volatility_pct) * 0.92;
                const vMax = Math.max(...vols, data.equal_weight.volatility_pct) * 1.06;
                const rMin = Math.min(...rets, data.min_volatility.expected_return_pct) - 1.5;
                const rMax = Math.max(...rets, data.max_sharpe.expected_return_pct) + 1.5;
                const W = 580;
                const H = 300;
                const padL = 44;
                const padR = 20;
                const padT = 18;
                const padB = 34;
                const xOf = (v: number) =>
                  padL + ((v - vMin) / (vMax - vMin || 1)) * (W - padL - padR);
                const yOf = (r: number) =>
                  padT + (1 - (r - rMin) / (rMax - rMin || 1)) * (H - padT - padB);

                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl bg-[#0B0F18] p-2">
                    {[0, 1, 2, 3, 4].map((k) => {
                      const rv = rMin + ((rMax - rMin) * k) / 4;
                      const y = yOf(rv);
                      return (
                        <g key={k}>
                          <line
                            x1={padL}
                            x2={W - padR}
                            y1={y}
                            y2={y}
                            stroke="rgba(255,255,255,0.06)"
                          />
                          <text
                            x={padL - 6}
                            y={y + 3.5}
                            textAnchor="end"
                            fill="#94A3B8"
                            fontSize="9.5"
                            fontFamily="var(--font-mono)"
                          >
                            {rv.toFixed(1)}%
                          </text>
                        </g>
                      );
                    })}
                    {[0, 1, 2, 3, 4].map((k) => {
                      const vv = vMin + ((vMax - vMin) * k) / 4;
                      const x = xOf(vv);
                      return (
                        <text
                          key={k}
                          x={x}
                          y={H - 10}
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="9.5"
                          fontFamily="var(--font-mono)"
                        >
                          {vv.toFixed(1)}%
                        </text>
                      );
                    })}

                    {pts.map((p, idx) => {
                      const col =
                        p.sharpe >= data.max_sharpe.sharpe * 0.85
                          ? "#10B981"
                          : p.sharpe >= data.max_sharpe.sharpe * 0.55
                            ? "#38BDF8"
                            : "#6366F1";
                      return (
                        <circle
                          key={idx}
                          cx={xOf(p.vol)}
                          cy={yOf(p.ret)}
                          r={2.8}
                          fill={col}
                          opacity={0.55}
                        />
                      );
                    })}

                    {/* Điểm Min Volatility */}
                    <g>
                      <circle
                        cx={xOf(data.min_volatility.volatility_pct)}
                        cy={yOf(data.min_volatility.expected_return_pct)}
                        r={6.5}
                        fill="#38BDF8"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      <text
                        x={xOf(data.min_volatility.volatility_pct) + 9}
                        y={yOf(data.min_volatility.expected_return_pct) + 4}
                        fill="#38BDF8"
                        fontSize="10"
                        fontWeight="bold"
                      >
                        Min Risk
                      </text>
                    </g>

                    {/* Điểm Max Sharpe */}
                    <g>
                      <circle
                        cx={xOf(data.max_sharpe.volatility_pct)}
                        cy={yOf(data.max_sharpe.expected_return_pct)}
                        r={7.5}
                        fill="#10B981"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      <text
                        x={xOf(data.max_sharpe.volatility_pct) + 10}
                        y={yOf(data.max_sharpe.expected_return_pct) - 6}
                        fill="#10B981"
                        fontSize="10.5"
                        fontWeight="bold"
                      >
                        ★ Max Sharpe ({data.max_sharpe.sharpe.toFixed(2)})
                      </text>
                    </g>
                  </svg>
                );
              })()}
            </div>

            {/* Cột phải: Tỷ trọng phân bổ vốn chi tiết */}
            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-5">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Tỷ trọng Giải ngân — {currentAlloc.name}
              </h3>
              <p className="text-xs text-slate-400">
                Quy mô vốn: <b className="font-mono text-white">{capital.toLocaleString("en-US")} ₫</b>
              </p>

              <div className="mt-4 space-y-3">
                {[...currentAlloc.weights]
                  .sort((a, b) => b.weight_pct - a.weight_pct)
                  .map((w, idx) => (
                    <div key={w.ticker} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                            {w.ticker.replace(".VN", "")}
                          </span>{" "}
                          <span className="text-[11px] text-slate-400">• {w.name}</span>
                        </div>
                        <div className="font-mono">
                          <span className="font-extrabold text-sky-400">
                            {w.weight_pct.toFixed(1)}%
                          </span>{" "}
                          <span className="text-[11px] text-slate-400">
                            ({w.amount_vnd.toLocaleString("en-US")} ₫)
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.07]">
                        <div
                          className={`prog-grow h-full rounded-full bg-gradient-to-r ${
                            BAR_COLORS[idx % BAR_COLORS.length]
                          }`}
                          style={{ width: `${Math.max(2, w.weight_pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          {/* Ma trận Tương quan Đa tài sản */}
          <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Ma trận Hệ số Tương quan Lợi suất (Correlation Matrix)
                </h3>
                <p className="text-xs text-slate-400">
                  Các cặp tài sản có tương quan thấp (&lt; 0.35) như Cổ phiếu VN và Vàng (GC=F) giúp giảm mạnh Max Drawdown danh mục
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                Mẫu: {data.sessions_used} phiên •{" "}
                {data.covariance_method || "Ledoit–Wolf"}
                {data.shrinkage_delta != null ? ` (δ=${data.shrinkage_delta.toFixed(3)})` : ""} • Trần{" "}
                {data.max_weight_pct ?? maxWeightPct}%
                {data.use_ai_views ? " • Black–Litterman AI" : ""}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-center font-mono text-xs">
                <thead>
                  <tr className="text-slate-400">
                    <th className="p-2 text-left">Tài sản</th>
                    {data.tickers.map((tk) => (
                      <th key={tk} className="p-2">
                        {tk.replace(".VN", "")}
                      </th>
                    ))}
                    <th className="p-2 text-right">Giá hiện tại</th>
                    <th className="p-2 text-right">Kỳ vọng năm</th>
                    <th className="p-2 text-right">Biến động năm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {data.assets.map((asset, rIdx) => (
                    <tr key={asset.ticker}>
                      <td className="p-2 text-left font-bold text-slate-900 dark:text-white">
                        {asset.ticker.replace(".VN", "")}
                      </td>
                      {data.correlation[rIdx]?.map((corr, cIdx) => {
                        const bg =
                          rIdx === cIdx
                            ? "bg-sky-500/20 text-sky-300"
                            : corr > 0.55
                              ? "bg-rose-500/15 text-rose-300"
                              : corr < 0.2
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "text-slate-400";
                        return (
                          <td key={cIdx} className={`rounded p-2 font-semibold ${bg}`}>
                            {corr.toFixed(2)}
                          </td>
                        );
                      })}
                      <td className="p-2 text-right text-slate-700 dark:text-slate-200">
                        {fmtPrice(asset.last_price, asset.last_price < 10)}
                      </td>
                      <td
                        className={`p-2 text-right font-semibold ${
                          asset.ann_return_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {asset.ann_return_pct >= 0 ? "+" : ""}
                        {asset.ann_return_pct.toFixed(1)}%
                      </td>
                      <td className="p-2 text-right text-amber-400">
                        {asset.ann_vol_pct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
