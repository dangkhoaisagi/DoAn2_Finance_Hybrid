"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  CandlestickChart,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  Monitor,
  Zap,
} from "lucide-react";
import {
  AuthUser,
  BenchmarkDetailResponse,
  BenchmarkItem,
  BenchmarksResponse,
  DbStatus,
  LiveForecastResponse,
  LiveJobStatus,
  MarketOverviewResponse,
  MarketStockItem,
  PortfolioOptimizationResponse,
} from "@/types/finance";
import {
  CandlestickTechChart,
  ForecastChart,
  MODEL_SERIES,
  fmtPrice,
} from "@/components/FinancialCharts";
import Navbar, { NavTab } from "@/components/Navbar";
import {
  AssetStrip,
  FireAntBentoSummary,
} from "@/components/BenchmarkOverview";
import { FireAntHomeTab } from "@/components/FireAntHomeTab";
import FireAntCopilotSection from "@/components/FireAntCopilotSection";
import LiveForecastTab from "@/components/LiveForecastTab";
import CopilotTab from "@/components/CopilotTab";
import MarketTab, { HotMarketNewsItem } from "@/components/MarketTab";
import CommunityTab from "@/components/CommunityTab";
import NewsTab from "@/components/NewsTab";
import StockDetailTab from "@/components/StockDetailTab";
import CopilotDrawer from "@/components/CopilotDrawer";
import AuthModal from "@/components/AuthModal";
import ProfileModal from "@/components/ProfileModal";
import AdminTab from "@/components/AdminTab";
import PortfolioTab from "@/components/PortfolioTab";
import QuantReportModal from "@/components/QuantReportModal";
import Footer from "@/components/Footer";

const DEFAULT_WATCHLIST = ["VCB.VN", "FPT.VN", "HPG.VN", "GC=F"];

export default function FinQuantProApp() {
  const [isDark, setIsDark] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<NavTab>("forecast");

  const [benchmarks, setBenchmarks] = useState<BenchmarkItem[]>([]);
  const [summaryXlsx, setSummaryXlsx] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>("VCB_VN");
  const [bmDetail, setBmDetail] = useState<BenchmarkDetailResponse | null>(null);
  const [loadingBm, setLoadingBm] = useState<boolean>(true);
  const [refreshingForward, setRefreshingForward] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const bmCacheRef = useRef<Record<string, BenchmarkDetailResponse>>({});

  const [visibleModels, setVisibleModels] = useState<string[]>([
    "prophet",
    "lstm",
    "hybrid_macro",
  ]);
  const [showCi, setShowCi] = useState<boolean>(true);
  const [techIndicators, setTechIndicators] = useState<string[]>(["SMA_20", "EMA_50"]);

  const [liveTicker, setLiveTicker] = useState<string>("VNM.VN");
  const [liveYears, setLiveYears] = useState<number>(5);
  const [liveHorizon, setLiveHorizon] = useState<number>(14);
  const [liveForceRetrain, setLiveForceRetrain] = useState<boolean>(false);
  const [liveUseMacro, setLiveUseMacro] = useState<boolean>(true);
  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveJob, setLiveJob] = useState<LiveJobStatus | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveResult, setLiveResult] = useState<LiveForecastResponse | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeJobIdRef = useRef<string | null>(null);

  const [marketStocks, setMarketStocks] = useState<MarketStockItem[]>([]);
  const [marketOverview, setMarketOverview] = useState<MarketOverviewResponse | null>(null);
  const [hotNewsCache, setHotNewsCache] = useState<HotMarketNewsItem[]>([]);
  const [hotNewsUpdatedAt, setHotNewsUpdatedAt] = useState<string>("");
  const [portfolioResult, setPortfolioResult] = useState<PortfolioOptimizationResponse | null>(null);
  const [portfolioTickers, setPortfolioTickers] = useState<string[] | undefined>(undefined);
  const [portfolioCapital, setPortfolioCapital] = useState<number>(100_000_000);
  const [activeStock, setActiveStock] = useState<MarketStockItem | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerPrompt, setDrawerPrompt] = useState<string | null>(null);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<DbStatus | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [reportOpen, setReportOpen] = useState<boolean>(false);
  const [reportMode, setReportMode] = useState<"benchmark" | "live">("benchmark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("finquant_theme");
      if (saved === "light") setIsDark(false);
      else if (saved === "dark") setIsDark(true);
    } catch {}
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("finquant_theme", isDark ? "dark" : "light");
    } catch {}
  }, [isDark]);

  useEffect(() => {
    fetch("/api/benchmarks")
      .then((r) => {
        if (!r.ok) throw new Error("Không kết nối được Backend API (port 8000).");
        return r.json();
      })
      .then((d: BenchmarksResponse) => {
        setBenchmarks(d.items || []);
        setSummaryXlsx(d.summary_xlsx ?? null);
        setApiError(null);
      })
      .catch((err) => setApiError(err.message));

    fetch("/api/market-overview")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: MarketOverviewResponse | null) => {
        if (d) {
          setMarketOverview(d);
          if (d.stocks) setMarketStocks(d.stocks);
        }
      })
      .catch(() => {});

    fetch("/api/news")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        const arr: HotMarketNewsItem[] =
          Array.isArray(d.market_highlights) && d.market_highlights.length > 0
            ? d.market_highlights
            : Array.isArray(d.articles)
              ? d.articles.slice(0, 10)
              : [];
        if (arr.length > 0) setHotNewsCache(arr);
        if (d.updated_at) setHotNewsUpdatedAt(d.updated_at);
      })
      .catch(() => {});

    try {
      const savedWl = localStorage.getItem("finquant_watchlist");
      if (savedWl) {
        const parsed = JSON.parse(savedWl);
        if (Array.isArray(parsed)) setWatchlist(parsed);
      }
      const savedTok =
        localStorage.getItem("finquant_auth_token") ||
        sessionStorage.getItem("finquant_auth_token");
      if (savedTok) {
        setAuthToken(savedTok);
        fetch("/api/auth/me", { headers: { Authorization: `Bearer ${savedTok}` } })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.db) setDbStatus(d.db);
            if (d?.user) {
              setAuthUser(d.user);
              if (d.user.is_admin) {
                setActiveTab("admin");
              }
              const nextWl = Array.isArray(d.watchlist) ? d.watchlist : [];
              setWatchlist(nextWl);
              try {
                localStorage.setItem("finquant_watchlist", JSON.stringify(nextWl));
              } catch {}
            } else {
              // Token đã hết hạn, bị thu hồi hoặc tài khoản bị khóa -> xóa sạch trạng thái cục bộ
              setAuthToken(null);
              setAuthUser(null);
              try {
                localStorage.removeItem("finquant_auth_token");
                sessionStorage.removeItem("finquant_auth_token");
              } catch {}
            }
          })
          .catch(() => {});
      } else {
        fetch("/api/db/status")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d) setDbStatus(d);
          })
          .catch(() => {});
      }
    } catch {}
  }, []);

  useEffect(() => {
    const cached = bmCacheRef.current[selectedFolder];
    if (cached) {
      setBmDetail(cached);
      setLoadingBm(false);
      return;
    }
    setLoadingBm(true);
    fetch(`/api/benchmark/${selectedFolder}`)
      .then((r) => {
        if (!r.ok) throw new Error("Không tải được dữ liệu Benchmark.");
        return r.json();
      })
      .then((d: BenchmarkDetailResponse) => {
        bmCacheRef.current[selectedFolder] = d;
        setBmDetail(d);
        setApiError(null);
      })
      .catch((err) => setApiError(err.message))
      .finally(() => setLoadingBm(false));
  }, [selectedFolder]);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  const refreshForwardForecast = async () => {
    setRefreshingForward(true);
    try {
      const [bmRes, detRes] = await Promise.all([
        fetch("/api/benchmarks"),
        fetch(`/api/benchmark/${selectedFolder}?refresh=1`),
      ]);
      if (bmRes.ok) {
        const d: BenchmarksResponse = await bmRes.json();
        setBenchmarks(d.items || []);
      }
      if (detRes.ok) {
        const det: BenchmarkDetailResponse = await detRes.json();
        bmCacheRef.current[selectedFolder] = det;
        setBmDetail(det);
      }
    } catch {
    } finally {
      setRefreshingForward(false);
    }
  };

  const toggleModel = (key: string) => {
    setVisibleModels((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const toggleWatchlist = (tk: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(tk) ? prev.filter((x) => x !== tk) : [...prev, tk];
      try {
        localStorage.setItem("finquant_watchlist", JSON.stringify(next));
      } catch {}
      return next;
    });
    if (authToken) {
      fetch("/api/watchlist/toggle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ ticker: tk }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.watchlist)) {
            setWatchlist(d.watchlist);
            try {
              localStorage.setItem("finquant_watchlist", JSON.stringify(d.watchlist));
            } catch {}
          }
        })
        .catch(() => {});
    }
  };

  const toggleIndicator = (ind: string) => {
    setTechIndicators((prev) =>
      prev.includes(ind) ? prev.filter((x) => x !== ind) : [...prev, ind]
    );
  };

  const stopLivePolling = (cancelServerJob = true) => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    const runningId = activeJobIdRef.current;
    activeJobIdRef.current = null;
    if (cancelServerJob && runningId) {
      fetch(`/api/live-forecast/jobs/${runningId}/cancel`, { method: "POST" }).catch(() => {});
    }
    setLiveLoading(false);
  };

  const runLiveForecast = async () => {
    const sym = liveTicker.trim().toUpperCase();
    if (!sym) return;
    stopLivePolling();
    setLiveLoading(true);
    setLiveError(null);
    setLiveJob({
      id: "",
      ticker: sym,
      status: "running",
      progress: 3,
      stage: "Đang gửi yêu cầu tới Backend AI...",
      elapsed: 0,
      error: null,
      result: null,
    });

    try {
      const safeJson = async (res: Response) => {
        const text = await res.text();
        try {
          return JSON.parse(text);
        } catch {
          return { error: text || `HTTP ${res.status}` };
        }
      };

      const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (authToken) reqHeaders["Authorization"] = `Bearer ${authToken}`;

      const startRes = await fetch("/api/live-forecast/jobs", {
        method: "POST",
        headers: reqHeaders,
        body: JSON.stringify({
          ticker: sym,
          years: liveYears,
          horizon: liveHorizon,
          force_retrain: liveForceRetrain,
          use_macro: liveUseMacro,
        }),
      });

      if (startRes.status === 404) {
        setLiveJob((prev) =>
          prev
            ? {
                ...prev,
                progress: 35,
                stage: "Đang huấn luyện Prophet – LSTM & 50 kịch bản Monte Carlo...",
              }
            : prev
        );
        const directRes = await fetch("/api/live-forecast", {
          method: "POST",
          headers: reqHeaders,
          body: JSON.stringify({
            ticker: sym,
            years: liveYears,
            horizon: liveHorizon,
            force_retrain: liveForceRetrain,
            use_macro: liveUseMacro,
          }),
        });
        const directData = await safeJson(directRes);
        if (!directRes.ok) {
          throw new Error(directData.error || "Lỗi khi chạy dự báo trực tuyến.");
        }
        setLiveResult(directData as LiveForecastResponse);
        setLiveLoading(false);
        return;
      }

      const startData = await safeJson(startRes);
      if (!startRes.ok || !startData.job_id) {
        throw new Error(startData.error || "Không khởi tạo được tác vụ dự báo.");
      }

      const jobId = startData.job_id as string;
      activeJobIdRef.current = jobId;
      const poll = async () => {
        try {
          const r = await fetch(`/api/live-forecast/jobs/${jobId}`);
          const st = await safeJson(r);
          if (!r.ok) {
            throw new Error(st.error || "Mất kết nối tác vụ.");
          }
          setLiveJob(st as LiveJobStatus);
          if (st.status === "done" && st.result) {
            setLiveResult(st.result as LiveForecastResponse);
            stopLivePolling(false);
          } else if (st.status === "cancelled") {
            stopLivePolling(false);
          } else if (st.status === "error") {
            setLiveError(st.error || "Lỗi khi huấn luyện dự báo trực tuyến.");
            stopLivePolling(false);
          }
        } catch (err: unknown) {
          setLiveError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ.");
          stopLivePolling(false);
        }
      };

      await poll();
      pollTimerRef.current = setInterval(poll, 900);
    } catch (err: unknown) {
      setLiveError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ.");
      setLiveLoading(false);
    }
  };

  const downloadLiveCsv = () => {
    if (!liveResult) return;
    const isSmall = liveResult.last_close < 10;
    const dec = isSmall ? 4 : 2;
    const header = "Ngày dự báo,Giá dự báo (Hybrid),Cận dưới 95%,Cận trên 95%\n";
    const body = liveResult.forecast
      .map(
        (f) =>
          `${f.display_date},${f.mean.toFixed(dec)},${f.ci_lower.toFixed(dec)},${f.ci_upper.toFixed(dec)}`
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `live_forecast_${liveResult.ticker}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = bmDetail?.summary;
  const isFx = summary?.ticker === "EURUSD=X";
  const mHyb = summary?.final_test_metrics["Hybrid + Vĩ mô (Full)"];
  const mPro = summary?.final_test_metrics["Prophet (Đơn lẻ)"];
  const btHyb = summary?.backtest.hybrid;
  const btBh = summary?.backtest.buy_and_hold;

  const rmseDiff = mHyb && mPro ? mHyb.RMSE - mPro.RMSE : 0;
  const mapeDiff = mHyb && mPro ? mHyb.MAPE - mPro.MAPE : 0;
  const retDiff = btHyb && btBh ? btHyb["Total_Return_%"] - btBh["Total_Return_%"] : 0;

  return (
    <div className="fintech-grid-bg relative flex min-h-screen flex-col overflow-x-hidden bg-[#F6F8FC] text-slate-900 dark:bg-obsidian-950 dark:text-slate-100">
      {/* 2 Vầng sáng nền thở (Ambient Glow Drift) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-35 dark:opacity-100">
        <div className="ambient-orb-blue absolute -top-28 left-[10%] h-[420px] w-[560px] rounded-full blur-2xl" />
        <div className="ambient-orb-cyan absolute -top-20 right-[8%] h-[380px] w-[500px] rounded-full blur-2xl" />
      </div>

      <Navbar
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        benchmarks={benchmarks}
        marketStocks={marketStocks}
        onSelectBenchmark={(folder) => setSelectedFolder(folder)}
        onSelectStock={(st) => {
          setActiveStock(st);
          setActiveTab("stock");
        }}
        onSearchLive={(ticker) => {
          setLiveTicker(ticker);
          setActiveTab("live");
        }}
        onOpenCopilotDrawer={() => setDrawerOpen(true)}
        authUser={authUser}
        authToken={authToken}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onLogout={() => {
          if (authToken) {
            fetch("/api/auth/logout", {
              method: "POST",
              headers: { Authorization: `Bearer ${authToken}` },
            }).catch(() => {});
          }
          setAuthUser(null);
          setAuthToken(null);
          setWatchlist(DEFAULT_WATCHLIST);
          if (activeTab === "admin") setActiveTab("forecast");
          try {
            localStorage.removeItem("finquant_auth_token");
            sessionStorage.removeItem("finquant_auth_token");
            localStorage.removeItem("finquant_watchlist");
          } catch {}
        }}
      />

      <main className="relative z-10 mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6">
        {apiError && (
          <div className="mb-6 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-500 dark:text-red-300">
            <strong>Chưa kết nối Backend API:</strong> {apiError} — Hãy chạy{" "}
            <code className="rounded bg-black/20 px-1.5 py-0.5 font-mono">.\start_dev.bat</code>
          </div>
        )}

        {activeTab === "stock" && activeStock ? (
          <StockDetailTab
            stock={activeStock}
            peers={marketStocks
              .filter((x) => x.sector === activeStock.sector && x.ticker !== activeStock.ticker)
              .slice(0, 5)}
            starred={watchlist.includes(activeStock.ticker)}
            onToggleStar={toggleWatchlist}
            onSelectPeer={(p) => setActiveStock(p)}
            onBackMarket={() => setActiveTab("market")}
            onRunForecast={(ticker, bmFolder) => {
              if (bmFolder) {
                setSelectedFolder(bmFolder);
                setActiveTab("forecast");
              } else {
                setLiveTicker(ticker);
                setActiveTab("live");
              }
            }}
            onAskCopilot={(prompt) => {
              setDrawerOpen(true);
              setDrawerPrompt(prompt);
            }}
          />
        ) : activeTab === "market" ? (
          <MarketTab
            isDark={isDark}
            watchlist={watchlist}
            initialData={marketOverview}
            onDataLoaded={(d) => {
              setMarketOverview(d);
              if (d?.stocks) setMarketStocks(d.stocks);
            }}
            initialHotNews={hotNewsCache}
            initialNewsUpdatedAt={hotNewsUpdatedAt}
            onHotNewsLoaded={(items, updatedAt) => {
              setHotNewsCache(items);
              if (updatedAt) setHotNewsUpdatedAt(updatedAt);
            }}
            onToggleWatchlist={toggleWatchlist}
            onOpenTerminal={() => setActiveTab("forecast")}
            onOpenNews={() => setActiveTab("news")}
            onAskCopilot={(prompt) => {
              setDrawerOpen(true);
              setDrawerPrompt(prompt);
            }}
            onSelectStock={(st) => {
              setActiveStock(st);
              setActiveTab("stock");
            }}
            onForecastTicker={(ticker, bmFolder) => {
              if (bmFolder) {
                setSelectedFolder(bmFolder);
                setActiveTab("forecast");
              } else {
                setLiveTicker(ticker);
                setActiveTab("live");
              }
            }}
          />
        ) : activeTab === "community" ? (
          <CommunityTab
            marketStocks={marketStocks}
            authUser={authUser}
            authToken={authToken}
            dbStatus={dbStatus}
            onDbStatusChange={setDbStatus}
            liveResult={liveResult}
            onOpenAuth={() => setAuthModalOpen(true)}
            onSelectStock={(st) => {
              setActiveStock(st);
              setActiveTab("stock");
            }}
            onForecastTicker={(ticker, bmFolder) => {
              if (bmFolder) {
                setSelectedFolder(bmFolder);
                setActiveTab("forecast");
              } else {
                setLiveTicker(ticker);
                setActiveTab("live");
              }
            }}
          />
        ) : activeTab === "admin" ? (
          <AdminTab authUser={authUser} authToken={authToken} />
        ) : activeTab === "portfolio" ? (
          <PortfolioTab
            watchlist={watchlist}
            marketStocks={marketStocks}
            initialResult={portfolioResult}
            onResultChange={setPortfolioResult}
            savedTickers={portfolioTickers}
            onTickersChange={setPortfolioTickers}
            savedCapital={portfolioCapital}
            onCapitalChange={setPortfolioCapital}
          />
        ) : activeTab === "news" ? (
          <NewsTab
            marketStocks={marketStocks}
            onSelectStock={(st) => {
              setActiveStock(st);
              setActiveTab("stock");
            }}
            onForecastTicker={(ticker, bmFolder) => {
              if (bmFolder) {
                setSelectedFolder(bmFolder);
                setActiveTab("forecast");
              } else {
                setLiveTicker(ticker);
                setActiveTab("live");
              }
            }}
          />
        ) : activeTab === "live" ? (
          <LiveForecastTab
            liveTicker={liveTicker}
            setLiveTicker={setLiveTicker}
            liveYears={liveYears}
            setLiveYears={setLiveYears}
            liveHorizon={liveHorizon}
            setLiveHorizon={setLiveHorizon}
            liveForceRetrain={liveForceRetrain}
            setLiveForceRetrain={setLiveForceRetrain}
            liveUseMacro={liveUseMacro}
            setLiveUseMacro={setLiveUseMacro}
            liveLoading={liveLoading}
            liveJob={liveJob}
            liveError={liveError}
            liveResult={liveResult}
            onRun={runLiveForecast}
            onCancel={stopLivePolling}
            onDownloadCsv={downloadLiveCsv}
            onOpenReport={() => {
              setReportMode("live");
              setReportOpen(true);
            }}
            onShareCommunity={() => setActiveTab("community")}
            isDark={isDark}
          />
        ) : loadingBm || !bmDetail || !summary ? (
          <div className="flex h-72 items-center justify-center rounded-2xl border border-slate-200 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
              Đang nạp dữ liệu kiểm định chuẩn...
            </div>
          </div>
        ) : activeTab === "forecast" ? (
          <FireAntHomeTab
            benchmarks={benchmarks}
            selectedFolder={selectedFolder}
            onSelectFolder={(f) => setSelectedFolder(f)}
            bmDetail={bmDetail}
            marketStocks={marketStocks}
            marketOverview={marketOverview}
            isDark={isDark}
            isFx={isFx}
            visibleModels={visibleModels}
            onToggleModel={toggleModel}
            showCi={showCi}
            onToggleCi={() => setShowCi((v) => !v)}
            techIndicators={techIndicators}
            onToggleIndicator={toggleIndicator}
            summaryXlsx={summaryXlsx}
            onNavigateTab={(t) => setActiveTab(t)}
            onSelectStock={(st) => {
              setActiveStock(st);
              setActiveTab("stock");
            }}
            onAskCopilot={(prompt) => {
              setDrawerOpen(true);
              setDrawerPrompt(prompt);
            }}
            onOpenReport={() => {
              setReportMode("benchmark");
              setReportOpen(true);
            }}
          />
        ) : (
          <div className="space-y-6">
            {/* A2. DẢI 4 THẺ TICKER TÀI SẢN CÓ SPARKLINE TỰ VẼ NÉT */}
            <AssetStrip
              items={benchmarks}
              selected={selectedFolder}
              onSelect={(f) => setSelectedFolder(f)}
            />

            {/* C1. 4 THẺ KPI PHÂN TẦNG (STAGGERED ENTRANCE) */}
            <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              {[
                {
                  label: `RMSE • ${summary.ticker} (Hybrid + Vĩ mô)`,
                  value: fmtPrice(mHyb?.RMSE, isFx),
                  delta: `${fmtPrice(rmseDiff, isFx)} vs Prophet`,
                  tone: rmseDiff <= 0 ? "good" : "bad",
                  icon: <Activity className="h-4 w-4" />,
                },
                {
                  label: "MAPE (Hybrid + Vĩ mô)",
                  value: `${mHyb?.MAPE.toFixed(2)}%`,
                  delta: `${mapeDiff >= 0 ? "+" : ""}${mapeDiff.toFixed(2)}% vs Prophet`,
                  tone: mapeDiff <= 0 ? "good" : "bad",
                  icon: <Layers className="h-4 w-4" />,
                },
                {
                  label: "Độ chính xác chiều (DA)",
                  value: mHyb?.DA != null ? `${mHyb.DA.toFixed(2)}%` : "N/A",
                  delta: `Tập Test 20% (${bmDetail.predictions.length} phiên)`,
                  tone: "neutral",
                  icon: <CheckCircle2 className="h-4 w-4" />,
                },
                {
                  label: "Lợi nhuận Backtest",
                  value: btHyb
                    ? `${btHyb["Total_Return_%"] >= 0 ? "+" : ""}${btHyb["Total_Return_%"].toFixed(2)}%`
                    : "—",
                  delta: `${retDiff >= 0 ? "+" : ""}${retDiff.toFixed(2)}% vs Buy & Hold`,
                  tone: retDiff >= 0 ? "good" : "bad",
                  icon: <BarChart3 className="h-4 w-4" />,
                },
              ].map((k, idx) => (
                <div
                  key={k.label}
                  style={{ animationDelay: `${0.06 * (idx + 1)}s` }}
                  className="bento-card fade-up rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>{k.label}</span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/12 text-sky-500">
                      {k.icon}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {k.value}
                  </div>
                  <div
                    className={`mt-1 font-mono text-xs font-semibold ${
                      k.tone === "good"
                        ? "text-emerald-500"
                        : k.tone === "bad"
                          ? "text-red-500"
                          : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {k.delta}
                  </div>
                </div>
              ))}
            </div>

            {/* C2. KHUNG TERMINAL BENTO FRAME (CHẤM ĐỎ/VÀNG/XANH + LIVE PULSE) */}
            <section className="fade-up rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-2xl backdrop-blur dark:border-white/[0.08] dark:bg-obsidian-900/90 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5 dark:border-white/[0.07]">
                <div className="flex items-center gap-3.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  </div>
                  <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span className="live-pulse-dot" />
                    FINQUANT TERMINAL — {summary.ticker}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Vĩ mô: {summary.macro_features.join(", ")} • {bmDetail.predictions[0]?.date} →{" "}
                    {bmDetail.predictions[bmDetail.predictions.length - 1]?.date}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("technical")}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                      activeTab === "technical"
                        ? "border-sky-500 bg-sky-500/15 text-sky-400"
                        : "border-slate-200 text-slate-500 hover:border-sky-400 dark:border-white/[0.1] dark:text-slate-300"
                    }`}
                  >
                    Nến PTKT
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportMode("benchmark");
                      setReportOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/10 px-3 py-1 text-[11px] font-bold text-sky-500 transition hover:bg-sky-500/20 dark:text-sky-300"
                  >
                    <FileText className="h-3 w-3" /> Xuất Báo cáo PDF
                  </button>
                </div>
              </div>

              {/* TAB 2: NẾN & KỸ THUẬT */}
              {activeTab === "technical" && (
                <div>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-500">
                        <CandlestickChart className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          Cấu trúc Giá OHLC, Khối lượng, RSI (14) &amp; MACD — {summary.ticker}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Đồng bộ con trỏ thời gian trên cả 4 tầng phân tích kỹ thuật
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {["SMA_20", "EMA_50", "Bollinger Bands"].map((ind) => {
                        const on = techIndicators.includes(ind);
                        return (
                          <button
                            key={ind}
                            onClick={() => toggleIndicator(ind)}
                            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                              on
                                ? "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400"
                                : "border-slate-200 bg-slate-100 text-slate-500 dark:border-white/[0.08] dark:bg-obsidian-850 dark:text-slate-400"
                            }`}
                          >
                            {ind.replace("_", " ")}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <CandlestickTechChart
                    data={bmDetail.ohlcv}
                    isFx={isFx}
                    isDark={isDark}
                    indicators={techIndicators}
                  />
                </div>
              )}

              {/* TAB 5: TRỢ LÝ AI ĐẦY ĐỦ */}
              {activeTab === "copilot" && (
                <CopilotTab
                  bmDetail={bmDetail}
                  benchmarks={benchmarks}
                  liveResult={liveResult}
                  isFx={isFx}
                />
              )}
            </section>

            {/* D. KHỐI FINQUANT COPILOT 2 CỘT (KIỂU FIREANT COPILOT) */}
            {activeTab !== "copilot" && (
              <FireAntCopilotSection
                bmDetail={bmDetail}
                isFx={isFx}
                onOpenFullCopilot={() => setActiveTab("copilot")}
              />
            )}

            {/* E. KHỐI BENTO 3 CỘT TỔNG QUAN THỰC NGHIỆM 4 THỊ TRƯỜNG */}
            <FireAntBentoSummary
              items={benchmarks}
              selectedTicker={summary.ticker}
              predCount={bmDetail.predictions.length}
              csvUrl={bmDetail.csv_url}
              summaryXlsx={summaryXlsx}
              onSelect={(f) => setSelectedFolder(f)}
            />
          </div>
        )}
      </main>

      <CopilotDrawer
        open={drawerOpen}
        onOpen={() => setDrawerOpen(true)}
        onClose={() => setDrawerOpen(false)}
        contextTicker={
          activeTab === "stock" && activeStock
            ? activeStock.code
            : activeTab === "live"
              ? liveTicker
              : summary?.ticker || ""
        }
        activeStock={activeTab === "stock" ? activeStock : null}
        bmDetail={bmDetail}
        marketOverview={marketOverview}
        externalPrompt={drawerPrompt}
        onClearExternalPrompt={() => setDrawerPrompt(null)}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        dbStatus={dbStatus}
        onSuccess={(tok, usr, remember = true) => {
          setAuthToken(tok);
          setAuthUser(usr);
          if (usr.is_admin) {
            setActiveTab("admin");
          } else if (activeTab === "admin") {
            setActiveTab("forecast");
          }
          try {
            if (remember) {
              localStorage.setItem("finquant_auth_token", tok);
              sessionStorage.removeItem("finquant_auth_token");
            } else {
              sessionStorage.setItem("finquant_auth_token", tok);
              localStorage.removeItem("finquant_auth_token");
            }
          } catch {}
          fetch("/api/auth/me", { headers: { Authorization: `Bearer ${tok}` } })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.db) setDbStatus(d.db);
              const nextWl = Array.isArray(d?.watchlist) ? d.watchlist : [];
              setWatchlist(nextWl);
              try {
                localStorage.setItem("finquant_watchlist", JSON.stringify(nextWl));
              } catch {}
            })
            .catch(() => {});
        }}
      />

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        authUser={authUser}
        authToken={authToken}
        onUpdatedUser={(u) => setAuthUser(u)}
      />

      <QuantReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        bmDetail={bmDetail}
        liveResult={liveResult}
        mode={reportMode}
      />

      <Footer />
    </div>
  );
}
