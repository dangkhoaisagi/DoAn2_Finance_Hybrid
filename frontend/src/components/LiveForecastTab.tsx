"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Clock,
  Cpu,
  Database,
  Download,
  FileText,
  History,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  Square,
  Zap,
} from "lucide-react";
import {
  ForecastHistoryItem,
  LiveForecastResponse,
  LiveJobStatus,
} from "@/types/finance";
import { LiveForecastChart, fmtPrice } from "@/components/FinancialCharts";
import { StatisticalValidationCard } from "@/components/BenchmarkOverview";

const QUICK_LIVE_TICKERS = ["VNINDEX", "VNM.VN", "HPG.VN", "VN30F1M", "GC=F", "BTC-USD", "ETH-USD", "AAPL"];

export default function LiveForecastTab({
  liveTicker,
  setLiveTicker,
  liveYears,
  setLiveYears,
  liveHorizon,
  setLiveHorizon,
  liveForceRetrain = false,
  setLiveForceRetrain,
  liveUseMacro = true,
  setLiveUseMacro,
  liveLoading,
  liveJob,
  liveError,
  liveResult,
  onRun,
  onCancel,
  onDownloadCsv,
  onOpenReport,
  onShareCommunity,
  isDark,
}: {
  liveTicker: string;
  setLiveTicker: (v: string) => void;
  liveYears: number;
  setLiveYears: (v: number) => void;
  liveHorizon: number;
  setLiveHorizon: (v: number) => void;
  liveForceRetrain?: boolean;
  setLiveForceRetrain?: (v: boolean) => void;
  liveUseMacro?: boolean;
  setLiveUseMacro?: (v: boolean) => void;
  liveLoading: boolean;
  liveJob: LiveJobStatus | null;
  liveError: string | null;
  liveResult: LiveForecastResponse | null;
  onRun: () => void;
  onCancel: () => void;
  onDownloadCsv: () => void;
  onOpenReport?: () => void;
  onShareCommunity?: () => void;
  isDark: boolean;
}) {
  const [historyItems, setHistoryItems] = useState<ForecastHistoryItem[]>([]);
  const [selectedHist, setSelectedHist] = useState<ForecastHistoryItem | null>(null);
  const [loadingHist, setLoadingHist] = useState<boolean>(false);

  const fetchHistory = useCallback(async () => {
    setLoadingHist(true);
    try {
      const res = await fetch("/api/forecast-history");
      if (res.ok) {
        const d = await res.json();
        const items: ForecastHistoryItem[] = d.items || [];
        setHistoryItems(items);
        if (items.length > 0) {
          setSelectedHist((prev) => prev ?? items[0]);
        }
      }
    } catch {
    } finally {
      setLoadingHist(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory, liveResult]);
  return (
    <div className="space-y-6">
      <section className="luxury-card relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:border-white/[0.08] dark:bg-gradient-to-br dark:from-obsidian-900 dark:via-obsidian-950 dark:to-[#1C0910] dark:shadow-2xl sm:p-8">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/12 px-3.5 py-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                <Zap className="h-3.5 w-3.5" /> Động cơ Đa biến: 7 Kỹ thuật + Vĩ mô &amp; Fast Cache (&lt;1s)
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-[11px] font-bold uppercase text-slate-600 dark:border-white/[0.08] dark:bg-obsidian-800 dark:text-slate-300">
                {/^(?:VN(?:30|100)F|F1M|F2M|F1Q|F2Q)/i.test(liveTicker.trim())
                  ? "PHÁI SINH HNX · BASIS & ĐÁO HẠN"
                  : /^(?:VNINDEX|VN30)$/i.test(liveTicker.trim())
                    ? "CHỈ SỐ SÀN HOSE · SSI & VNDIRECT"
                    : liveTicker.trim().toUpperCase().endsWith("-USD")
                      ? "CRYPTO 24/7 · PARKINSON & BTC LEAD"
                      : "NGÀY LÀM VIỆC MON–FRI"}
              </span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Dự Báo Trực Tuyến{" "}
              <span className="bg-gradient-to-r from-rose-500 to-red-600 bg-clip-text text-transparent">
                {liveTicker || "Yahoo Finance"}
              </span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Huấn luyện Rolling Log-Prophet + LSTM đa biến kết hợp 7 chỉ báo kỹ thuật dừng với biến
              ngoại sinh vĩ mô liên thị trường (S&amp;P 500, USD/VND, DXY, US10Y), lưu cache trọng số
              trên đĩa để suy luận tức thì &lt; 1 giây và kiểm định Diebold–Mariano + PICP 95%.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-500">Chọn nhanh:</span>
              {QUICK_LIVE_TICKERS.map((sym) => (
                <button
                  key={sym}
                  onClick={() => setLiveTicker(sym)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition ${
                    liveTicker === sym
                      ? "border-rose-600 bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-sm shadow-rose-600/30"
                      : "border-slate-200 bg-slate-100 text-slate-700 hover:border-rose-500/60 dark:border-white/[0.08] dark:bg-obsidian-800 dark:text-slate-300"
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-850/90 lg:col-span-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Mã tài sản
                </label>
                <input
                  type="text"
                  value={liveTicker}
                  onChange={(e) => setLiveTicker(e.target.value.toUpperCase())}
                  placeholder="VNM.VN"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm font-bold text-slate-900 focus:border-rose-500 focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Lịch sử huấn luyện
                </label>
                <select
                  value={liveYears}
                  onChange={(e) => setLiveYears(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-white"
                >
                  <option value={2}>2 năm gần nhất</option>
                  <option value={3}>3 năm gần nhất</option>
                  <option value={5}>5 năm gần nhất</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Chu kỳ:{" "}
                  <span className="text-rose-600 dark:text-rose-400">{liveHorizon} phiên</span>
                </label>
                <input
                  type="range"
                  min={7}
                  max={30}
                  value={liveHorizon}
                  onChange={(e) => setLiveHorizon(Number(e.target.value))}
                  className="mt-2.5 w-full accent-rose-600"
                />
                <div className="flex justify-between font-mono text-[10px] text-slate-400">
                  <span>7 phiên</span>
                  <span>30 phiên</span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs dark:border-white/[0.07] dark:bg-obsidian-900/70">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={liveUseMacro}
                  onChange={(e) => setLiveUseMacro?.(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-rose-600"
                />
                <span>Ghép biến ngoại sinh Vĩ mô (S&amp;P500 / USDVND / DXY / US10Y)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={liveForceRetrain}
                  onChange={(e) => setLiveForceRetrain?.(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-rose-600"
                />
                <span>Huấn luyện lại từ đầu (bỏ qua Fast Cache)</span>
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
              <button
                onClick={onRun}
                disabled={liveLoading}
                className="cta-white-pill inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-slate-900 px-6 text-sm font-bold text-white shadow-lg transition disabled:opacity-60 dark:bg-white dark:text-[#090C12]"
              >
                {liveLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang huấn luyện ({liveJob?.progress ?? 5}%)...</span>
                  </>
                ) : (
                  <>
                    <span>Chạy Dự Báo Live AI</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {liveLoading && (
                <button
                  onClick={onCancel}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:border-rose-500 hover:text-rose-600 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-200"
                >
                  <Square className="h-3.5 w-3.5" /> Dừng theo dõi
                </button>
              )}

              {liveResult && !liveLoading && (
                <>
                  <button
                    onClick={onDownloadCsv}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:border-rose-500 dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-slate-200"
                  >
                    <Download className="h-4 w-4 text-rose-500" />
                    CSV
                  </button>
                  {onOpenReport && (
                    <button
                      type="button"
                      onClick={onOpenReport}
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 text-xs font-bold text-sky-500 hover:bg-sky-500/20 dark:text-sky-300"
                    >
                      <FileText className="h-4 w-4" />
                      Báo cáo PDF
                    </button>
                  )}
                  {onShareCommunity && (
                    <button
                      type="button"
                      onClick={onShareCommunity}
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 text-xs font-bold text-emerald-500 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <Share2 className="h-4 w-4" />
                      Đăng Cộng đồng
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-rose-500" /> Thời gian dự kiến: ~15–35 giây (cache 30 phút)
              </span>
              {liveJob && liveLoading && (
                <span className="font-mono text-rose-600 dark:text-rose-400">
                  {liveJob.elapsed.toFixed(1)}s
                </span>
              )}
            </div>

            {/* Thanh tiến trình từng bước theo dõi từ Backend */}
            {liveLoading && (
              <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-rose-600 dark:text-rose-400">
                  <span>{liveJob?.stage || "Đang khởi tạo pipeline..."}</span>
                  <span className="font-mono">{liveJob?.progress ?? 5}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-obsidian-950">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 via-red-600 to-rose-400 transition-all duration-300"
                    style={{ width: `${Math.max(4, liveJob?.progress ?? 5)}%` }}
                  />
                </div>
              </div>
            )}

            {liveError && (
              <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {liveError}
              </div>
            )}
          </div>
        </div>
      </section>

      {!liveResult ? (
        /* Trạng thái chờ: giới thiệu quy trình 4 bước để màn hình không bị trống */
        <section className="luxury-card rounded-3xl border border-dashed border-slate-300/90 bg-white/80 p-6 dark:border-white/[0.12] dark:bg-obsidian-900/70 sm:p-8">
          <div className="mb-5 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/12 text-rose-500">
              <Cpu className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Quy trình Huấn luyện Trực tuyến 4 Giai đoạn (Zero Data Leakage)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chọn mã tài sản phía trên và nhấn <b>Chạy Dự Báo Live AI</b> để khởi động
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Tải dữ liệu & 7 Chỉ báo",
                desc: "Kéo OHLCV từ Yahoo Finance, tính động SMA_20, EMA_50, MACD, Bollinger Bands và RSI_14 chuẩn hóa dừng.",
              },
              {
                step: "02",
                title: "Rolling Log-Prophet",
                desc: "Tách xu hướng vĩ mô theo cửa sổ cuốn chiếu mỗi 90 phiên, không rò rỉ dữ liệu tương lai vào tập kiểm định.",
              },
              {
                step: "03",
                title: "Mạng LSTM Đa biến",
                desc: "Học phần dư dừng (Res_Ret) kết hợp 6 đặc trưng kỹ thuật với Huber Loss và EarlyStopping chống quá khớp.",
              },
              {
                step: "04",
                title: "50 Kịch bản Monte Carlo",
                desc: "Mô phỏng bất định cập nhật lại toàn bộ 7 chỉ báo kỹ thuật ở từng bước T+1…T+N để dựng dải tin cậy CI 95%.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-white/[0.07] dark:bg-obsidian-850/70"
              >
                <div className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold text-rose-600 dark:text-rose-400">
                  <Sparkles className="h-3.5 w-3.5" /> BƯỚC {item.step}
                </div>
                <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {liveResult.fast_cache_hit && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 font-mono font-bold text-emerald-500">
                <Zap className="h-3.5 w-3.5" /> Fast Inference:{" "}
                {liveResult.inference_ms != null ? `${liveResult.inference_ms} ms` : "< 1 giây"} (nạp trọng số đã lưu)
              </span>
            )}
            {liveResult.domain_features && liveResult.domain_features.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 font-mono font-bold text-amber-500 dark:text-amber-400">
                {liveResult.asset_class === "derivatives"
                  ? "Đặc trưng Phái sinh: "
                  : "Vi cấu trúc Crypto: "}
                {liveResult.domain_features.join(" + ")}
              </span>
            )}
            {liveResult.macro_features && liveResult.macro_features.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/12 px-3 py-1 font-mono font-bold text-sky-500">
                Vĩ mô ngoại sinh: {liveResult.macro_features.join(" + ")}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {(() => {
              const isSm = liveResult.last_close < 10;
              const endPx = liveResult.forecast[liveResult.forecast.length - 1]?.mean ?? 0;
              const pct =
                ((endPx - liveResult.last_close) / (liveResult.last_close + 1e-9)) * 100;
              return [
                {
                  label: `Kỳ vọng T+${liveResult.horizon} (${liveResult.ticker})`,
                  value: fmtPrice(endPx, isSm),
                  sub: `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}% vs Hiện tại (${fmtPrice(liveResult.last_close, isSm)})`,
                  good: pct >= 0,
                },
                {
                  label: "RMSE (Tập Test 20%)",
                  value: fmtPrice(liveResult.metrics.RMSE, isSm),
                  sub: `MAE: ${fmtPrice(liveResult.metrics.MAE, isSm)}`,
                  good: true,
                },
                {
                  label: "MAPE (Tập Test 20%)",
                  value: `${liveResult.metrics.MAPE.toFixed(2)}%`,
                  sub: "Sai số phần trăm tuyệt đối",
                  good: liveResult.metrics.MAPE < 3.5,
                },
                {
                  label: "Độ chính xác chiều (DA)",
                  value: `${liveResult.metrics.DA.toFixed(2)}%`,
                  sub: liveResult.is_crypto ? "Lịch Crypto 24/7" : "Lịch ngày làm việc",
                  good: liveResult.metrics.DA >= 50,
                },
              ].map((k, idx) => (
                <div
                  key={idx}
                  className="luxury-card rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm hover:border-rose-500/40 dark:border-white/[0.08] dark:bg-obsidian-900"
                >
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {k.label}
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {k.value}
                  </div>
                  <div
                    className={`mt-1 font-mono text-xs font-semibold ${
                      k.good ? "text-emerald-500" : "text-rose-500"
                    }`}
                  >
                    {k.sub}
                  </div>
                </div>
              ));
            })()}
          </div>

          {liveResult.derivatives_analytics && (() => {
            const da = liveResult.derivatives_analytics;
            const toneCls =
              da.action === "LONG"
                ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                : da.action === "SHORT"
                  ? "border-rose-500/40 bg-rose-500/12 text-rose-600 dark:text-rose-400"
                  : "border-amber-500/40 bg-amber-500/12 text-amber-600 dark:text-amber-400";
            return (
              <div className="luxury-card rounded-3xl border border-amber-500/30 bg-white p-5 shadow-sm dark:bg-obsidian-900 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Chiến lược Phái sinh 2 chiều — {da.contract_code} ({da.alias})
                      </h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-obsidian-800 dark:text-slate-300">
                        Đáo hạn {da.expiry_date} · còn {da.sessions_to_expiry} phiên
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Định giá lý thuyết Cost-of-Carry (Fair Value) &amp; Quản trị ký quỹ 17% chuẩn HNX / VSD
                    </p>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs font-extrabold ${toneCls}`}>
                    {da.action_label}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-850/70">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      VN30 Spot &amp; Basis
                    </div>
                    <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                      {fmtPrice(da.vn30_spot, false)}
                    </div>
                    <div className={`mt-0.5 font-mono text-[11.5px] font-bold ${da.basis_points >= 0 ? "text-emerald-500" : "text-amber-500"}`}>
                      Basis: {da.basis_points >= 0 ? "+" : ""}
                      {da.basis_points.toFixed(2)} đ ({da.basis_pct >= 0 ? "+" : ""}
                      {da.basis_pct.toFixed(2)}%)
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-850/70">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Fair Value (Cost-of-Carry)
                    </div>
                    <div className="mt-1 font-mono text-lg font-extrabold text-sky-600 dark:text-sky-400">
                      {fmtPrice(da.fair_value, false)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Lệch {da.mispricing_points >= 0 ? "+" : ""}
                      {da.mispricing_points.toFixed(2)} đ · {da.valuation_status}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-850/70">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Chốt lời / Cắt lỗ (CI 95%)
                    </div>
                    <div className="mt-1 font-mono text-sm font-extrabold text-emerald-500">
                      TP: {fmtPrice(da.take_profit_price, false)}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-extrabold text-rose-500">
                      SL: {fmtPrice(da.stop_loss_price, false)}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-850/70">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Ký quỹ (17%) &amp; Lãi/Lỗ dự kiến / 1 HĐ
                    </div>
                    <div className="mt-1 font-mono text-base font-extrabold text-slate-900 dark:text-white">
                      {da.est_margin_per_contract_vnd.toLocaleString("en-US")} đ
                    </div>
                    <div className="mt-0.5 font-mono text-[11.5px] font-bold text-amber-500 dark:text-amber-400">
                      Kỳ vọng: {da.expected_pnl_per_contract_vnd.toLocaleString("en-US")} đ (ROI {da.expected_margin_roi_pct.toFixed(1)}%)
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                  * Lưu ý học thuật: Tín hiệu được tính trên khung nến Ngày (1D), nhân hệ số HNX 100,000đ/điểm; với đòn bẩy ~5.9x, kết quả chỉ mang tính định hướng xu hướng qua ngày &amp; quản trị rủi ro ký quỹ, không thay thế giao dịch lướt sóng Intraday (1m/5m).
                </p>
              </div>
            );
          })()}

          <div className="luxury-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900">
            <div className="mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Quỹ đạo Dự báo {liveResult.horizon} Phiên Tới &amp; Dải Tin cậy 95% —{" "}
                {liveResult.ticker}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nến lịch sử OHLC kết nối trực tiếp vùng quạt bất định Monte Carlo 50 kịch bản và xu
                hướng dài hạn Prophet
              </p>
            </div>
            <LiveForecastChart
              ohlcv={liveResult.ohlcv}
              forecast={liveResult.forecast}
              prophetTrend={liveResult.prophet_trend}
              isSmall={liveResult.last_close < 10}
              isDark={isDark}
            />
          </div>

          {liveResult.statistical_tests && (
            <StatisticalValidationCard
              ticker={liveResult.ticker}
              isFx={liveResult.last_close < 10}
              report={liveResult.statistical_tests}
            />
          )}

          <div className="luxury-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Bảng Chi tiết Giá Dự báo {liveResult.horizon} Phiên Tới
              </h3>
              <button
                onClick={onDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600/12 px-3.5 py-1.5 text-xs font-bold text-rose-600 transition hover:bg-rose-600 hover:text-white dark:text-rose-400"
              >
                <Download className="h-3.5 w-3.5" /> Tải CSV
              </button>
            </div>
            <div className="max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 font-bold uppercase text-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Phiên</th>
                    <th className="px-4 py-3">Ngày dự báo</th>
                    <th className="px-4 py-3 text-right">Giá kỳ vọng (Hybrid)</th>
                    <th className="px-4 py-3 text-right">Cận dưới 95%</th>
                    <th className="px-4 py-3 text-right">Cận trên 95%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 font-mono dark:divide-white/[0.06]">
                  {liveResult.forecast.map((f, i) => {
                    const sm = liveResult.last_close < 10;
                    return (
                      <tr key={f.date} className="hover:bg-rose-50/40 dark:hover:bg-obsidian-850">
                        <td className="px-4 py-2.5 font-sans font-semibold text-slate-500">
                          T+{i + 1}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{f.display_date}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-rose-600 dark:text-rose-400">
                          {fmtPrice(f.mean, sm)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-400">
                          {fmtPrice(f.ci_lower, sm)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-400">
                          {fmtPrice(f.ci_upper, sm)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* KHỐI MỚI: LỊCH SỬ DỰ BÁO TRÊN AZURE SQL & ĐỐI CHIẾU GIÁ THỰC TẾ ĐÃ XẢY RA */}
      <section className="luxury-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-400">
              <History className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Nhật ký Dự báo Đám mây &amp; Đối chiếu Giá Thực tế
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                  <Database className="h-3 w-3" /> Azure SQL
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mỗi lần chạy Live Forecast được lưu tự động lên Azure SQL để hậu kiểm đường Dự báo cũ so với Giá đóng cửa thực tế xảy ra sau đó
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-sky-400 dark:border-white/[0.1] dark:text-slate-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingHist ? "animate-spin text-sky-400" : ""}`} />
            Làm mới lịch sử
          </button>
        </div>

        {historyItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Chưa có bản ghi lịch sử nào. Nhấn Chạy Dự Báo Live AI để lưu bản ghi đầu tiên lên Azure SQL.
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Danh sách các lần dự báo đã lưu */}
            <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1 lg:col-span-5">
              {historyItems.map((item) => {
                const active = selectedHist?.id === item.id;
                const sm = item.last_close < 10;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedHist(item)}
                    className={`w-full rounded-2xl border p-3 text-left text-xs transition ${
                      active
                        ? "border-sky-500 bg-sky-500/[0.09]"
                        : "border-slate-200 bg-slate-50/70 hover:border-sky-400/50 dark:border-white/[0.07] dark:bg-obsidian-950/70"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                        {item.ticker} • T+{item.horizon}
                      </span>
                      <span className="text-[10.5px] text-slate-400">{item.created_at}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[11px]">
                      <span className="text-slate-400">
                        Mốc {item.base_date}: <b>{fmtPrice(item.last_close, sm)}</b> →{" "}
                        <b className="text-rose-400">{fmtPrice(item.pred_final, sm)}</b>
                      </span>
                      <span
                        className={`font-bold ${
                          item.expected_ret_pct >= 0 ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {item.expected_ret_pct >= 0 ? "+" : ""}
                        {item.expected_ret_pct.toFixed(2)}%
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
                      <span className="text-slate-400">MAPE test: {item.mape.toFixed(2)}%</span>
                      {item.realized_mape != null ? (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono font-bold text-emerald-400">
                          Đã khớp {item.matched_days} phiên • Sai số thực: {item.realized_mape}%
                        </span>
                      ) : (
                        <span className="text-amber-400">Đang chờ phiên tương lai mở cửa</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Biểu đồ Đối chiếu Đường Dự báo cũ vs Giá thực tế đã xảy ra */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-white/[0.08] dark:bg-[#0B0F18] lg:col-span-7">
              {selectedHist && (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        Đối chiếu Thực chiến: {selectedHist.ticker} (Mốc gốc {selectedHist.base_date})
                      </span>
                      <div className="mt-0.5 flex items-center gap-4 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-4 rounded bg-rose-500" /> Dự báo Hybrid
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-4 rounded bg-emerald-400" /> Giá Thực tế đã xảy ra
                        </span>
                      </div>
                    </div>
                    {selectedHist.realized_mape != null && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-bold text-emerald-400">
                        MAPE hậu kiểm: {selectedHist.realized_mape.toFixed(2)}%
                      </div>
                    )}
                  </div>

                  {(() => {
                    const rawPts = selectedHist.forecast;
                    if (!rawPts.length) return null;
                    const fmtDateLabel = (d: string) => {
                      if (!d) return "";
                      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.trim());
                      return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
                    };
                    const baseLabel = fmtDateLabel(selectedHist.base_date);
                    const hasAnchor =
                      rawPts[0]?.display_date === baseLabel ||
                      rawPts[0]?.date === selectedHist.base_date;
                    const pts = hasAnchor
                      ? rawPts
                      : [
                          {
                            date: selectedHist.base_date,
                            display_date: baseLabel,
                            mean: selectedHist.last_close,
                            ci_lower: selectedHist.last_close,
                            ci_upper: selectedHist.last_close,
                            actual: selectedHist.last_close,
                          },
                          ...rawPts,
                        ];

                    const isVnStock = selectedHist.ticker.toUpperCase().endsWith(".VN");
                    const sm = selectedHist.last_close < 10;
                    const fmtAxisPrice = (v: number) => {
                      if (isVnStock) {
                        return Math.round(v).toLocaleString("en-US");
                      }
                      if (sm) {
                        return v.toLocaleString("en-US", {
                          minimumFractionDigits: 4,
                          maximumFractionDigits: 4,
                        });
                      }
                      if (Math.abs(v) >= 1000) {
                        return v.toLocaleString("en-US", {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 1,
                        });
                      }
                      return v.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      });
                    };

                    const allNums: number[] = [];
                    pts.forEach((p) => {
                      allNums.push(p.mean, p.ci_lower, p.ci_upper);
                      if (p.actual != null) allNums.push(p.actual);
                    });
                    const rawMin = Math.min(...allNums);
                    const rawMax = Math.max(...allNums);
                    const rawSpan = rawMax - rawMin || 1;
                    const mn = rawMin - rawSpan * 0.04;
                    const mx = rawMax + rawSpan * 0.04;
                    const sp = mx - mn || 1;
                    const W = 560;
                    const H = 196;
                    const padL = 14;
                    const padR = 74;
                    const pT = 14;
                    const pB = 168;
                    const xOf = (i: number) =>
                      pts.length <= 1
                        ? padL + (W - padL - padR) / 2
                        : padL + (i / (pts.length - 1)) * (W - padL - padR);
                    const yOf = (v: number) => pT + (1 - (v - mn) / sp) * (pB - pT);

                    const predPath = pts
                      .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p.mean).toFixed(1)}`)
                      .join(" ");
                    const ciArea = [
                      ...pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p.ci_upper).toFixed(1)}`),
                      ...[...pts]
                        .reverse()
                        .map((p, i) => `L ${xOf(pts.length - 1 - i).toFixed(1)} ${yOf(p.ci_lower).toFixed(1)}`),
                      "Z",
                    ].join(" ");
                    const actPts = pts
                      .map((p, i) => (p.actual != null ? { i, v: p.actual } : null))
                      .filter((x): x is { i: number; v: number } => x !== null);
                    const actPath = actPts
                      .map((a, idx) => `${idx === 0 ? "M" : "L"} ${xOf(a.i).toFixed(1)} ${yOf(a.v).toFixed(1)}`)
                      .join(" ");

                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
                        {[0, 0.5, 1].map((r, idx) => {
                          const v = rawMin + rawSpan * r;
                          const y = yOf(v);
                          return (
                            <g key={idx}>
                              <line
                                x1={padL}
                                x2={W - padR}
                                y1={y}
                                y2={y}
                                stroke="rgba(148,163,184,0.12)"
                              />
                              <text
                                x={W - padR + 8}
                                y={y + 3.5}
                                fill="#94A3B8"
                                fontSize="9.5"
                                fontFamily="var(--font-mono)"
                              >
                                {fmtAxisPrice(v)}
                              </text>
                            </g>
                          );
                        })}
                        <line
                          x1={xOf(0)}
                          x2={xOf(0)}
                          y1={pT}
                          y2={pB}
                          stroke="rgba(148,163,184,0.2)"
                          strokeDasharray="3 3"
                        />
                        <path d={ciArea} fill="rgba(244,63,94,0.14)" />
                        <path d={predPath} fill="none" stroke="#F43F5E" strokeWidth={2.2} />
                        {actPts.length >= 2 && (
                          <path d={actPath} fill="none" stroke="#10B981" strokeWidth={2.4} />
                        )}
                        {actPts.map((a) => (
                          <circle
                            key={a.i}
                            cx={xOf(a.i)}
                            cy={yOf(a.v)}
                            r={a.i === 0 ? 3.6 : 3.2}
                            fill={a.i === 0 ? "#F8FAFC" : "#10B981"}
                            stroke={a.i === 0 ? "#10B981" : "#090C12"}
                            strokeWidth={a.i === 0 ? 1.6 : 1}
                          />
                        ))}
                        <text x={padL} y={H - 6} fill="#94A3B8" fontSize="9.5">
                          {pts[0]?.display_date}
                        </text>
                        <text x={W - padR} y={H - 6} textAnchor="end" fill="#94A3B8" fontSize="9.5">
                          {pts[pts.length - 1]?.display_date}
                        </text>
                      </svg>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
