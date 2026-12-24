"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  CandlestickChart,
  Check,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  Flame,
  Globe,
  GraduationCap,
  Layers,
  Monitor,
  Newspaper,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  BenchmarkDetailResponse,
  BenchmarkItem,
  MarketOverviewResponse,
  MarketStockItem,
} from "@/types/finance";
import { getMarketSessionInfo, MarketSessionInfo } from "@/lib/marketSession";
import {
  CandlestickTechChart,
  EquityCurveChart,
  ForecastChart,
  MODEL_SERIES,
  fmtPrice,
} from "@/components/FinancialCharts";
import { NavTab } from "@/components/Navbar";
import {
  AssetStrip,
  FireAntBentoSummary,
  StatisticalValidationCard,
} from "@/components/BenchmarkOverview";

interface FireAntHomeTabProps {
  benchmarks: BenchmarkItem[];
  selectedFolder: string;
  onSelectFolder: (folder: string) => void;
  bmDetail: BenchmarkDetailResponse;
  marketStocks: MarketStockItem[];
  marketOverview?: MarketOverviewResponse | null;
  isDark: boolean;
  isFx: boolean;
  visibleModels: string[];
  onToggleModel: (key: string) => void;
  showCi: boolean;
  onToggleCi: () => void;
  techIndicators: string[];
  onToggleIndicator: (ind: string) => void;
  summaryXlsx: string | null;
  onNavigateTab: (tab: NavTab) => void;
  onSelectStock: (stock: MarketStockItem) => void;
  onAskCopilot: (prompt: string) => void;
  onOpenReport: () => void;
}

type ChartFeatureTab = "chart" | "backtest" | "forecast" | "alert" | "copilot";

const FALLBACK_STOCKS: MarketStockItem[] = [
  {
    code: "FPT",
    ticker: "FPT.VN",
    name: "FPT Corp",
    sector: "Công nghệ",
    weight: 10.5,
    price: 134500,
    change: 3300,
    change_pct: 2.53,
    volume: 8420000,
    vol_avg20: 6200000,
    value_bn: 1132.5,
    foreign_net_bn: 145.2,
    impact: 1.42,
    rsi14: 63.4,
    spark: [128000, 129000, 131000, 130000, 132000, 133000, 134500],
    is_benchmark: true,
    benchmark_folder: "FPT_VN",
  },
  {
    code: "VCB",
    ticker: "VCB.VN",
    name: "Vietcombank",
    sector: "Ngân hàng",
    weight: 12.4,
    price: 62400,
    change: 540,
    change_pct: 0.87,
    volume: 2350000,
    vol_avg20: 2100000,
    value_bn: 217.1,
    foreign_net_bn: 64.8,
    impact: 1.05,
    rsi14: 56.2,
    spark: [61400, 61600, 61800, 62000, 62100, 62200, 62400],
    is_benchmark: true,
    benchmark_folder: "VCB_VN",
  },
  {
    code: "HPG",
    ticker: "HPG.VN",
    name: "Tập đoàn Hòa Phát",
    sector: "Thép",
    weight: 8.2,
    price: 27450,
    change: 400,
    change_pct: 1.48,
    volume: 24500000,
    vol_avg20: 19500000,
    value_bn: 672.5,
    foreign_net_bn: 82.4,
    impact: 0.78,
    rsi14: 59.1,
    spark: [26500, 26700, 26900, 27100, 27000, 27200, 27450],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "SSI",
    ticker: "SSI.VN",
    name: "Chứng khoán SSI",
    sector: "Chứng khoán",
    weight: 4.5,
    price: 34200,
    change: 650,
    change_pct: 1.94,
    volume: 16800000,
    vol_avg20: 14200000,
    value_bn: 574.5,
    foreign_net_bn: 41.2,
    impact: 0.44,
    rsi14: 61.0,
    spark: [33100, 33400, 33600, 33800, 34000, 34100, 34200],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "MWG",
    ticker: "MWG.VN",
    name: "Thế Giới Di Động",
    sector: "Bán lẻ",
    weight: 5.1,
    price: 61800,
    change: -400,
    change_pct: -0.64,
    volume: 6900000,
    vol_avg20: 6500000,
    value_bn: 426.4,
    foreign_net_bn: -18.5,
    impact: -0.22,
    rsi14: 48.5,
    spark: [62500, 62300, 62100, 62000, 61900, 61850, 61800],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "TCB",
    ticker: "TCB.VN",
    name: "Techcombank",
    sector: "Ngân hàng",
    weight: 7.4,
    price: 24650,
    change: 350,
    change_pct: 1.44,
    volume: 14200000,
    vol_avg20: 12100000,
    value_bn: 350.0,
    foreign_net_bn: 52.0,
    impact: 0.64,
    rsi14: 60.4,
    spark: [24000, 24100, 24200, 24350, 24500, 24600, 24650],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "VIC",
    ticker: "VIC.VN",
    name: "Tập đoàn Vingroup",
    sector: "Bất động sản",
    weight: 6.8,
    price: 42350,
    change: 900,
    change_pct: 2.17,
    volume: 4100000,
    vol_avg20: 3600000,
    value_bn: 173.6,
    foreign_net_bn: 19.4,
    impact: 0.85,
    rsi14: 57.9,
    spark: [41200, 41500, 41700, 41900, 42100, 42200, 42350],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "VNM",
    ticker: "VNM.VN",
    name: "Vinamilk",
    sector: "Tiêu dùng",
    weight: 6.2,
    price: 65900,
    change: -200,
    change_pct: -0.3,
    volume: 3200000,
    vol_avg20: 3100000,
    value_bn: 210.8,
    foreign_net_bn: -12.1,
    impact: -0.14,
    rsi14: 46.8,
    spark: [66300, 66200, 66100, 66000, 66000, 65950, 65900],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "MBB",
    ticker: "MBB.VN",
    name: "MBBank",
    sector: "Ngân hàng",
    weight: 5.8,
    price: 25400,
    change: 300,
    change_pct: 1.2,
    volume: 15600000,
    vol_avg20: 14100000,
    value_bn: 396.2,
    foreign_net_bn: 39.0,
    impact: 0.49,
    rsi14: 58.3,
    spark: [24900, 25000, 25100, 25200, 25300, 25350, 25400],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "GAS",
    ticker: "GAS.VN",
    name: "PV GAS",
    sector: "Năng lượng",
    weight: 5.5,
    price: 74200,
    change: -500,
    change_pct: -0.67,
    volume: 1120000,
    vol_avg20: 1200000,
    value_bn: 83.1,
    foreign_net_bn: -9.8,
    impact: -0.28,
    rsi14: 44.2,
    spark: [75000, 74800, 74600, 74500, 74400, 74300, 74200],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "PNJ",
    ticker: "PNJ.VN",
    name: "Vàng bạc Đá quý PNJ",
    sector: "Bán lẻ",
    weight: 3.2,
    price: 98500,
    change: 0,
    change_pct: 0.0,
    volume: 1450000,
    vol_avg20: 1400000,
    value_bn: 142.8,
    foreign_net_bn: 14.2,
    impact: 0.0,
    rsi14: 51.0,
    spark: [98200, 98400, 98500, 98500, 98600, 98500, 98500],
    is_benchmark: false,
    benchmark_folder: null,
  },
  {
    code: "ACB",
    ticker: "ACB.VN",
    name: "Ngân hàng Á Châu",
    sector: "Ngân hàng",
    weight: 4.9,
    price: 26100,
    change: 250,
    change_pct: 0.97,
    volume: 9800000,
    vol_avg20: 9100000,
    value_bn: 255.7,
    foreign_net_bn: 28.4,
    impact: 0.36,
    rsi14: 57.0,
    spark: [25700, 25800, 25900, 25950, 26000, 26050, 26100],
    is_benchmark: false,
    benchmark_folder: null,
  },
];

export function FireAntHomeTab({
  benchmarks,
  selectedFolder,
  onSelectFolder,
  bmDetail,
  marketStocks,
  marketOverview = null,
  isDark,
  isFx,
  visibleModels,
  onToggleModel,
  showCi,
  onToggleCi,
  techIndicators,
  onToggleIndicator,
  summaryXlsx,
  onNavigateTab,
  onSelectStock,
  onAskCopilot,
}: FireAntHomeTabProps) {
  const [featureTab, setFeatureTab] = useState<ChartFeatureTab>("chart");
  const [copilotInput, setCopilotInput] = useState("");
  const [terminalActiveCode, setTerminalActiveCode] = useState("FPT");
  const [homeSession, setHomeSession] = useState<MarketSessionInfo | null>(null);

  useEffect(() => {
    const sync = () => setHomeSession(getMarketSessionInfo(new Date(), "vn_equity"));
    sync();
    const id = setInterval(sync, 30000);
    return () => clearInterval(id);
  }, []);

  // -------------------------------------------------------------------------
  // 3D PERSPECTIVE SCROLL TILT + 2D CURSOR PARALLAX (AUTHENTIC FIREANT HERO)
  // At scrollY = 0: perspective(2200px) scale(0.92) rotateX(19.3deg)
  // Smoothly flattens to scale(1) rotateX(0deg) as user scrolls down to ~780px
  // Coupled with mouse parallax on the 3 floating overlapping cards & 3D rotateY
  // -------------------------------------------------------------------------
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const [scrollRotateX, setScrollRotateX] = useState<number>(18.8);
  const [mouseOffset, setMouseOffset] = useState<{
    nx: number; // normalized -1..1
    ny: number; // normalized -1..1
    px: number; // cursor pixel x
    py: number; // cursor pixel y
  }>({ nx: 0, ny: 0, px: 640, py: 260 });

  useEffect(() => {
    let rafId: number | null = null;
    const updateScrollTilt = () => {
      const y = window.scrollY || 0;
      // Progress from 0 at top to 1 at 780px scroll
      const progress = Math.min(1, Math.max(0, y / 780));
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - progress, 2.2);
      const nextRotateX = Number((19.3 * (1 - eased)).toFixed(3));
      setScrollRotateX(nextRotateX);
    };

    const onScroll = () => {
      if (rafId != null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateScrollTilt);
    };

    updateScrollTilt();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId != null) cancelAnimationFrame(rafId);
    };
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const nx = ((px / Math.max(1, rect.width)) - 0.5) * 2; // -1 .. +1
    const ny = ((py / Math.max(1, rect.height)) - 0.5) * 2; // -1 .. +1
    setMouseOffset({ nx, ny, px, py });
  };

  const handleHeroMouseLeave = () => {
    setMouseOffset((prev) => ({ ...prev, nx: 0, ny: 0 }));
  };

  // Exact FireAnt formula: scale = 1 - (rotateX / 240)
  const heroScale = Number((1 - scrollRotateX / 240).toFixed(4));
  const heroRotateY = Number((mouseOffset.nx * 3.2).toFixed(2));
  const heroRotateXTotal = Number(
    Math.max(0, scrollRotateX - mouseOffset.ny * 1.8).toFixed(2)
  );

  // 3D interactive tilt state for Section 3 (Terminal showcase) & Section 4 (Copilot)
  const [termTilt, setTermTilt] = useState({ rx: 0, ry: 0 });
  const [copilotTilt, setCopilotTilt] = useState({ rx: 0, ry: 0 });

  // Live data streams synced 1-to-1 with Thị trường (/api/market-overview + /api/market-stream)
  const [liveMkt, setLiveMkt] = useState<MarketOverviewResponse | null>(
    marketOverview ?? null
  );
  const [livePosts, setLivePosts] = useState<
    {
      id: string;
      author: string;
      initials: string;
      avatarBg: string;
      time: string;
      tickers: string[];
      title: string;
      content: string;
    }[]
  >([]);
  const [liveNews, setLiveNews] = useState<
    {
      id: string;
      title: string;
      summary: string;
      source: string;
      time: string;
      url?: string;
      imageUrl?: string;
      tickers: string[];
    }[]
  >([]);

  useEffect(() => {
    if (marketOverview) {
      setLiveMkt(marketOverview);
    }
  }, [marketOverview]);

  useEffect(() => {
    const fetchLiveMarket = () => {
      fetch("/api/market-overview")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.stocks)) setLiveMkt(d);
        })
        .catch(() => {});
    };

    if (!marketOverview) {
      fetchLiveMarket();
    }
    const refreshTimer = setInterval(fetchLiveMarket, 60000);

    fetch("/api/community/posts")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.posts)) setLivePosts(d.posts);
      })
      .catch(() => {});
    fetch("/api/news")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const arr = d?.market_highlights || d?.articles;
        if (Array.isArray(arr)) setLiveNews(arr);
      })
      .catch(() => {});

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
          }[] = payload.ticks || [];
          if (!ticks.length) return;
          const tickByTk = new Map(ticks.map((t) => [t.ticker, t]));
          setLiveMkt((prev) => {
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
      clearInterval(refreshTimer);
      if (es) es.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summary = bmDetail.summary;
  const mHyb =
    summary.final_test_metrics["Hybrid + Vĩ mô (Full)"] ||
    Object.values(summary.final_test_metrics)[0];
  const mPro = summary.final_test_metrics["Prophet (Đơn lẻ)"];
  const btHyb = summary.backtest.hybrid;
  const btBh = summary.backtest.buy_and_hold;
  const rmseDiff = mHyb && mPro ? mHyb.RMSE - mPro.RMSE : 0;
  const retDiff =
    btHyb && btBh ? btHyb["Total_Return_%"] - btBh["Total_Return_%"] : 0;

  const effectiveMkt = liveMkt || marketOverview || null;

  const allLiveStocks = useMemo(() => {
    if (effectiveMkt?.stocks && effectiveMkt.stocks.length > 0) {
      return effectiveMkt.stocks;
    }
    if (marketStocks && marketStocks.length > 0) return marketStocks;
    return FALLBACK_STOCKS;
  }, [effectiveMkt, marketStocks]);

  const heatmapStocks = useMemo(() => {
    return allLiveStocks.slice(0, 12);
  }, [allLiveStocks]);

  const topTradedStock = useMemo(() => {
    return [...allLiveStocks].sort((a, b) => b.value_bn - a.value_bn)[0] || heatmapStocks[0];
  }, [allLiveStocks, heatmapStocks]);

  const activeTerminalStock = useMemo(() => {
    return (
      heatmapStocks.find((s) => s.code === terminalActiveCode) ||
      heatmapStocks[0]
    );
  }, [heatmapStocks, terminalActiveCode]);

  const computedWeightedPct = useMemo(() => {
    const wSum = allLiveStocks.reduce((acc, s) => acc + (s.weight || 1), 0) || 1;
    return (
      allLiveStocks.reduce((acc, s) => acc + s.change_pct * (s.weight || 1), 0) /
      wSum
    );
  }, [allLiveStocks]);

  const mainIdxCard = effectiveMkt?.index_cards?.[0] || null;
  const vnIdxOfficial = effectiveMkt?.vn_indices?.VNINDEX || null;
  const heroIdxTitle = vnIdxOfficial
    ? "VN-Index · HOSE"
    : mainIdxCard?.title || "VN-Index · HOSE";
  const heroIdxPrice = vnIdxOfficial
    ? fmtPrice(vnIdxOfficial.price, false)
    : mainIdxCard
      ? fmtPrice(mainIdxCard.price, false)
      : "Đang đồng bộ";
  const heroIdxPct = vnIdxOfficial
    ? vnIdxOfficial.change_pct
    : mainIdxCard
      ? mainIdxCard.change_pct
      : computedWeightedPct;
  const heroIdxSpark =
    mainIdxCard?.spark && mainIdxCard.spark.length > 3
      ? mainIdxCard.spark
      : heatmapStocks[0]?.spark || [1250, 1255, 1260, 1258, 1264];

  // 5-Column Glass Ticker Strip items (100% live data synced with Thị trường)
  const fiveStripItems = useMemo(() => {
    const stockByTicker = new Map(allLiveStocks.map((s) => [s.ticker, s]));
    const cards = effectiveMkt?.index_cards;
    if (cards && cards.length > 0) {
      return cards.slice(0, 5).map((c, idx) => {
        const matchedStock = stockByTicker.get(c.id) || null;
        if (idx === 0) {
          const isUp = heroIdxPct >= 0;
          const chgPts = vnIdxOfficial
            ? vnIdxOfficial.change
            : c.change || 0;
          return {
            name: vnIdxOfficial ? "VN-Index" : c.title,
            sub: vnIdxOfficial ? "Sàn HOSE • Live" : c.subtitle,
            price: heroIdxPrice,
            changeText: `${isUp ? "+" : ""}${heroIdxPct.toFixed(2)}%${chgPts ? ` (${chgPts >= 0 ? "+" : ""}${chgPts.toFixed(1)}đ)` : ""}`,
            up: isUp,
            spark: heroIdxSpark,
            stock: null as MarketStockItem | null,
          };
        }
        const livePrice = matchedStock ? matchedStock.price : c.price;
        const livePct = matchedStock ? matchedStock.change_pct : c.change_pct;
        const liveChg = matchedStock ? matchedStock.change : c.change;
        const liveSpark =
          matchedStock?.spark && matchedStock.spark.length > 3
            ? matchedStock.spark
            : c.spark;
        const isUp = livePct >= 0;
        const changeText = matchedStock
          ? `${isUp ? "+" : ""}${livePct.toFixed(2)}% (KL ${(matchedStock.volume / 1e6).toFixed(1)}M)`
          : `${isUp ? "+" : ""}${livePct.toFixed(2)}%${liveChg ? ` (${liveChg >= 0 ? "+" : ""}${liveChg.toFixed(1)})` : ""}`;
        return {
          name: c.title,
          sub: c.subtitle,
          price: fmtPrice(livePrice, c.is_small),
          changeText,
          up: isUp,
          spark:
            liveSpark && liveSpark.length > 1
              ? liveSpark
              : [livePrice * 0.99, livePrice],
          stock: matchedStock,
        };
      });
    }

    // Fallback trước khi /api/market-overview phản hồi xong (chỉ dùng dữ liệu thị trường hiện có)
    const vcbLive = stockByTicker.get("VCB.VN") || null;
    const fptLive = stockByTicker.get("FPT.VN") || null;
    const goldMacro = effectiveMkt?.macro_cross?.find((m) => m.ticker === "GC=F");
    const btcMacro = effectiveMkt?.macro_cross?.find((m) => m.ticker === "BTC-USD");

    return [
      {
        name: "VN-Index",
        sub: "Đang đồng bộ HOSE...",
        price: heroIdxPrice,
        changeText: `${heroIdxPct >= 0 ? "+" : ""}${heroIdxPct.toFixed(2)}%`,
        up: heroIdxPct >= 0,
        spark: heroIdxSpark,
        stock: null as MarketStockItem | null,
      },
      {
        name: "VCB.VN",
        sub: vcbLive ? `Ngân hàng • GT ${vcbLive.value_bn.toFixed(1)} tỷ` : "Thị trường Live",
        price: vcbLive ? fmtPrice(vcbLive.price, false) : "—",
        changeText: vcbLive
          ? `${vcbLive.change_pct >= 0 ? "+" : ""}${vcbLive.change_pct.toFixed(2)}% (KL ${(vcbLive.volume / 1e6).toFixed(1)}M)`
          : "Đang đồng bộ...",
        up: vcbLive ? vcbLive.change_pct >= 0 : true,
        spark: vcbLive?.spark && vcbLive.spark.length > 1 ? vcbLive.spark : [55000, 55500, 56000],
        stock: vcbLive,
      },
      {
        name: "FPT.VN",
        sub: fptLive ? `Công nghệ • GT ${fptLive.value_bn.toFixed(1)} tỷ` : "Thị trường Live",
        price: fptLive ? fmtPrice(fptLive.price, false) : "—",
        changeText: fptLive
          ? `${fptLive.change_pct >= 0 ? "+" : ""}${fptLive.change_pct.toFixed(2)}% (KL ${(fptLive.volume / 1e6).toFixed(1)}M)`
          : "Đang đồng bộ...",
        up: fptLive ? fptLive.change_pct >= 0 : true,
        spark: fptLive?.spark && fptLive.spark.length > 1 ? fptLive.spark : [46000, 46400, 46800],
        stock: fptLive,
      },
      {
        name: "Vàng (GC=F)",
        sub: "Hàng hóa • USD/ounce",
        price: goldMacro ? fmtPrice(goldMacro.price, false) : "—",
        changeText: goldMacro
          ? `${goldMacro.change_pct >= 0 ? "+" : ""}${goldMacro.change_pct.toFixed(2)}%`
          : "Đang đồng bộ...",
        up: goldMacro ? goldMacro.change_pct >= 0 : true,
        spark: [2650, 2665, 2680],
        stock: null as MarketStockItem | null,
      },
      {
        name: "Bitcoin (BTC)",
        sub: "Tài sản số • Giao dịch 24/7",
        price: btcMacro ? fmtPrice(btcMacro.price, false) : "—",
        changeText: btcMacro
          ? `${btcMacro.change_pct >= 0 ? "+" : ""}${btcMacro.change_pct.toFixed(2)}%`
          : "Đang đồng bộ...",
        up: btcMacro ? btcMacro.change_pct >= 0 : true,
        spark: [94000, 95500, 96200],
        stock: null as MarketStockItem | null,
      },
    ];
  }, [effectiveMkt, allLiveStocks, vnIdxOfficial, heroIdxPrice, heroIdxPct, heroIdxSpark]);

  const buildMiniSparkPath = (values: number[]) => {
    const pts = values.slice(-16);
    if (pts.length < 2) return "";
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const rng = max - min || 1;
    const w = 88;
    const h = 30;
    return pts
      .map((v, i) => {
        const x = (i / (pts.length - 1)) * w;
        const y = h - ((v - min) / rng) * (h - 6) - 3;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  };

  const activeSpark = activeTerminalStock.spark || [
    128, 129, 131, 130, 132, 133, 134.5,
  ];
  const activeRsi = activeTerminalStock.rsi14 ?? 58.4;
  const activeSignal =
    activeTerminalStock.change_pct >= 1.2
      ? "MUA MẠNH"
      : activeTerminalStock.change_pct >= 0
        ? "TÍCH LŨY"
        : "QUAN SÁT";

  return (
    <div className="space-y-20 pb-12">
      {/* =====================================================================
          SECTION 1: FIREANT 3D PERSPECTIVE HERO STAGE + 3 FLOATING PARALLAX CARDS
          ===================================================================== */}
      <section
        ref={heroSectionRef}
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
        style={
          {
            "--mx": `${mouseOffset.px}px`,
            "--my": `${mouseOffset.py}px`,
          } as React.CSSProperties
        }
        className="relative pt-3 sm:pt-6"
      >
        {/* Centered Announcement Badge */}
        <div className="fade-up flex justify-center">
          <button
            type="button"
            onClick={() =>
              onAskCopilot(
                `Phân tích tổng quan tín hiệu AI và định lượng cho ${summary.ticker}`
              )
            }
            className="group inline-flex items-center gap-2.5 rounded-full border border-sky-400/30 bg-white/85 px-4 py-1.5 text-xs font-medium text-slate-700 shadow-lg shadow-sky-500/10 backdrop-blur transition hover:border-sky-400/60 dark:border-white/[0.12] dark:bg-[#111622]/90 dark:text-slate-200"
          >
            <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
              Mới
            </span>
            <span>
              FinQuant Copilot &amp; Dự báo AI đa biến có mặt trên mọi nền tảng
              FinQuant PRO
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-sky-400 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>

        {/* Display H1 Title */}
        <div className="fade-up mt-6 text-center">
          <h1 className="mx-auto max-w-4xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
            <span className="block text-slate-900 dark:text-white">
              Cả thị trường chứng khoán.
            </span>
            <span className="hero-gradient-text mt-1 block">
              Trong một tài khoản.
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
            Dữ liệu realtime, FinQuant Terminal, mô hình Stationary Hybrid
            Prophet–LSTM, trợ lý AI FinQuant Copilot và cộng đồng nhà đầu tư
            định lượng Việt Nam.
          </p>

          {/* Dual Primary CTAs with FireAnt Shine Sweep */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => onNavigateTab("market")}
              className="cta-white-pill fireant-cta-shine inline-flex h-12 items-center gap-2.5 rounded-full bg-slate-900 px-7 text-sm font-bold text-white shadow-xl dark:bg-white dark:text-[#090C12]"
            >
              <Monitor className="h-4 w-4" />
              Mở FinQuant Terminal
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("live")}
              className="inline-flex h-12 items-center gap-2.5 rounded-full border border-slate-300 bg-white/75 px-7 text-sm font-semibold text-slate-800 backdrop-blur transition hover:-translate-y-0.5 hover:border-sky-400 hover:bg-sky-500/10 dark:border-white/[0.15] dark:bg-[#131926]/85 dark:text-white dark:hover:border-sky-400"
            >
              <Zap className="h-4 w-4 text-sky-400" />
              Chạy Dự báo Live AI
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Miễn phí với gói cơ bản · Đồng bộ đám mây Microsoft Azure SQL &amp;
            Cloudinary CDN
          </p>

          {/* Social Proof Pill Bar */}
          <div className="mt-5 flex justify-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-slate-200/80 bg-white/85 px-4 py-1.5 text-xs text-slate-600 shadow-sm backdrop-blur dark:border-white/[0.08] dark:bg-[#111622]/90 dark:text-slate-300">
              <div className="flex -space-x-1.5">
                {[
                  { label: "Q", bg: "from-sky-500 to-blue-600" },
                  { label: "A", bg: "from-emerald-500 to-teal-600" },
                  { label: "K", bg: "from-amber-500 to-orange-600" },
                ].map((av, i) => (
                  <span
                    key={i}
                    className={`flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br ${av.bg} text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#111622]`}
                  >
                    {av.label}
                  </span>
                ))}
              </div>
              <span className="font-semibold text-slate-900 dark:text-white">
                4 bộ chuẩn
              </span>
              <span>kiểm định Walk-Forward</span>
              <span className="text-slate-300 dark:text-white/20">|</span>
              <span
                className="inline-flex items-center gap-1.5"
                title={homeSession ? `${homeSession.statusLabel} · ${homeSession.detailLabel}` : "Trực tuyến"}
              >
                {!homeSession || homeSession.tone === "open" ? (
                  <span className="live-pulse-dot" />
                ) : homeSession.tone === "lunch" ? (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.75)]" />
                ) : homeSession.tone === "after_hours" ? (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.65)]" />
                ) : (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500" />
                )}
                <strong className="text-slate-900 dark:text-white">
                  {allLiveStocks.length} mã 3 sàn
                </strong>{" "}
                {homeSession ? homeSession.statusLabel : "trực tuyến"}
              </span>
              <span className="text-slate-300 dark:text-white/20">|</span>
              <button
                type="button"
                onClick={() => onSelectStock(topTradedStock)}
                className="inline-flex items-center gap-1 font-semibold text-amber-500 hover:underline dark:text-amber-400"
              >
                <Flame className="h-3.5 w-3.5" />
                {topTradedStock.code} dẫn đầu thanh khoản ({topTradedStock.value_bn.toFixed(1)} tỷ)
              </button>
            </div>
          </div>
        </div>

        {/* =================================================================
            3D PERSPECTIVE STAGE (Exact FireAnt perspective(2200px) + rotateX + 3 Floating Cards)
            ================================================================= */}
        <div className="relative mx-auto mt-10 max-w-6xl px-2 sm:px-4">
          {/* Ambient 3D Stage Backlight Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-6 -top-8 bottom-8 rounded-[40px] bg-gradient-to-b from-sky-500/25 via-blue-600/15 to-purple-600/15 blur-3xl"
          />

          {/* 3D Tilted Container (transform-origin: 50% 0%) */}
          <div
            style={{
              transformOrigin: "50% 0%",
              transform: `perspective(2200px) scale(${heroScale}) rotateX(${heroRotateXTotal}deg) rotateY(${heroRotateY}deg)`,
              transition: "transform 110ms cubic-bezier(0.22, 1, 0.36, 1)",
              willChange: "transform",
            }}
            className="relative"
          >
            {/* -------------------------------------------------------------
                FLOATING 3D OVERLAY CARD #1 (LEFT): Chỉ số chính Trực tuyến
                ------------------------------------------------------------- */}
            <div
              style={{
                transform: `translate3d(${(-mouseOffset.nx * 14).toFixed(1)}px, ${(-mouseOffset.ny * 11).toFixed(1)}px, 45px)`,
                transition: "transform 160ms ease-out",
              }}
              className="pointer-events-auto absolute -left-3 top-[22%] z-30 hidden w-[252px] lg:block xl:-left-8"
            >
              <div className="fireant-bob-slow rounded-[18px] border border-slate-200/90 bg-white/90 p-3.5 shadow-[0_30px_80px_-30px_rgba(14,22,35,0.55)] backdrop-blur-xl dark:border-white/[0.14] dark:bg-[#141A26]/90 dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.88)]">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        heroIdxPct >= 0 ? "bg-emerald-400" : "bg-rose-400"
                      }`}
                    />
                    {heroIdxTitle}
                  </span>
                  <span className="font-mono text-[10px] text-emerald-400">
                    LIVE
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                    {heroIdxPrice}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                      heroIdxPct >= 0
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-rose-500/15 text-rose-400"
                    }`}
                  >
                    {heroIdxPct >= 0 ? "+" : ""}
                    {heroIdxPct.toFixed(2)}%
                  </span>
                </div>
                <svg
                  viewBox="0 0 88 30"
                  className="mt-2 h-11 w-full overflow-visible"
                >
                  <path
                    d={buildMiniSparkPath(heroIdxSpark)}
                    fill="none"
                    stroke={heroIdxPct >= 0 ? "#10B981" : "#EF4444"}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    className="spark-draw"
                  />
                </svg>
              </div>
            </div>

            {/* -------------------------------------------------------------
                FLOATING 3D OVERLAY CARD #2 (TOP-RIGHT): FinQuant Copilot
                ------------------------------------------------------------- */}
            <div
              style={{
                transform: `translate3d(${(mouseOffset.nx * 16).toFixed(1)}px, ${(mouseOffset.ny * 12).toFixed(1)}px, 55px)`,
                transition: "transform 160ms ease-out",
              }}
              className="pointer-events-auto absolute -right-3 top-[7%] z-30 hidden w-[308px] lg:block xl:-right-8"
            >
              <div
                onClick={() =>
                  onAskCopilot(
                    "Điều gì đang dẫn dắt thị trường hôm nay và mã nào thanh khoản cao nhất?"
                  )
                }
                className="fireant-bob-delayed cursor-pointer rounded-[18px] border border-slate-200/90 bg-white/90 p-3.5 shadow-[0_30px_80px_-30px_rgba(14,22,35,0.55)] backdrop-blur-xl transition hover:border-sky-400/60 dark:border-white/[0.14] dark:bg-[#141A26]/90 dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.88)]"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-950 shadow-md">
                    <Sparkles className="h-4 w-4 text-sky-500" />
                  </span>
                  <div className="text-xs leading-relaxed">
                    <div className="font-bold text-slate-900 dark:text-white">
                      FinQuant Copilot · Hỏi bằng tiếng Việt
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      Điều gì đang dẫn dắt thị trường, mã nào thanh khoản đột
                      biến, kết quả kiểm định AI ra sao…
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* -------------------------------------------------------------
                FLOATING 3D OVERLAY CARD #3 (BOTTOM-RIGHT): Tâm điểm Thanh khoản Live
                ------------------------------------------------------------- */}
            <div
              style={{
                transform: `translate3d(${(mouseOffset.nx * 10).toFixed(1)}px, ${(-mouseOffset.ny * 9).toFixed(1)}px, 50px)`,
                transition: "transform 160ms ease-out",
              }}
              className="pointer-events-auto absolute bottom-[14%] right-[3%] z-30 hidden w-[268px] lg:block xl:-right-5"
            >
              <div
                onClick={() => onSelectStock(topTradedStock)}
                className="fireant-bob-fast cursor-pointer rounded-[18px] border border-emerald-500/40 bg-white/90 p-3.5 shadow-[0_30px_80px_-30px_rgba(14,22,35,0.55)] backdrop-blur-xl transition hover:border-emerald-400 dark:bg-[#141A26]/92 dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.88)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                      <Bell className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Tâm điểm thanh khoản · {topTradedStock.code}
                      </div>
                      <div className="flex items-center gap-2 font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                        <span>{fmtPrice(topTradedStock.price, false)}</span>
                        <span
                          className={`text-xs ${
                            topTradedStock.change_pct >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {topTradedStock.change_pct >= 0 ? "+" : ""}
                          {topTradedStock.change_pct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-sky-500/15 px-2 py-1 font-mono text-[10px] font-bold text-sky-400">
                    {topTradedStock.value_bn.toFixed(0)} tỷ
                  </span>
                </div>
              </div>
            </div>

            {/* -------------------------------------------------------------
                MAIN 3D TERMINAL BROWSER SHELL WITH BEAM GLOW & SPECULAR SHEEN
                ------------------------------------------------------------- */}
            <div className="fireant-hero-beam">
              <div className="relative overflow-hidden rounded-[17px] border border-slate-200/80 bg-white/95 pb-14 dark:border-white/10 dark:bg-[#0B0F15]">
                {/* Specular Radial Cursor Sheen */}
                <div aria-hidden="true" className="fireant-hero-sheen z-20" />

                {/* macOS Browser Top Chrome Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-100/85 px-4 py-2.5 dark:border-white/[0.06] dark:bg-[#10151C]">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
                    <div className="ml-2 flex items-center gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-1 font-mono text-[11px] text-slate-500 dark:border-white/[0.08] dark:bg-[#161D28] dark:text-white/60">
                      <Globe className="h-3 w-3 text-sky-400" />
                      <span>finquant.vn/dashboard</span>
                    </div>
                  </div>

                  {/* Quick Sub-Toolbar Inside Mockup */}
                  <div className="hidden items-center gap-1.5 md:flex">
                    {[
                      {
                        label: "Thị trường",
                        tab: "market" as NavTab,
                        active: true,
                      },
                      {
                        label: "Biểu đồ PTKT",
                        tab: "technical" as NavTab,
                        active: false,
                      },
                      {
                        label: "Cộng đồng",
                        tab: "community" as NavTab,
                        active: false,
                      },
                      {
                        label: "Tin tức",
                        tab: "news" as NavTab,
                        active: false,
                      },
                      {
                        label: "Dự báo Live AI",
                        tab: "live" as NavTab,
                        active: false,
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => onNavigateTab(item.tab)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          item.active
                            ? "bg-sky-500/15 text-sky-500 dark:text-sky-400"
                            : "text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-500">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      3D TERMINAL LIVE
                    </span>
                  </div>
                </div>

                {/* Browser Dashboard Content Grid */}
                <div className="grid gap-4 p-4 lg:grid-cols-12 sm:p-5">
                  {/* LEFT 8 COLS: Mini Index Strip + Interactive Chart + HSX Treemap Heatmap */}
                  <div className="space-y-4 lg:col-span-8">
                    {/* Mini Index Strip (Live synced from /api/market-overview) */}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {(effectiveMkt?.vn_indices && Object.keys(effectiveMkt.vn_indices).length >= 2
                        ? (["VNINDEX", "VN30", "HNX", "UPCOM"] as const)
                            .map((k) => effectiveMkt.vn_indices?.[k])
                            .filter((x): x is NonNullable<typeof x> => Boolean(x))
                            .map((x) => ({
                              code: x.code === "VNINDEX" ? "VN-INDEX" : x.code === "HNX" ? "HNX-INDEX" : x.code,
                              val: fmtPrice(x.price, false),
                              chg: `${x.change >= 0 ? "+" : ""}${x.change.toFixed(2)} (${x.change_pct >= 0 ? "+" : ""}${x.change_pct.toFixed(2)}%)`,
                              vol: `${x.val_bn.toLocaleString("en-US")} tỷ`,
                              up: x.change_pct >= 0,
                            }))
                        : effectiveMkt?.index_cards && effectiveMkt.index_cards.length > 0
                          ? effectiveMkt.index_cards.slice(0, 4).map((c) => ({
                              code: c.title,
                              val: fmtPrice(c.price, c.is_small),
                              chg: `${c.change_pct >= 0 ? "+" : ""}${c.change_pct.toFixed(2)}%`,
                              vol: c.subtitle.split("•").pop()?.trim() || "",
                              up: c.change_pct >= 0,
                            }))
                          : heatmapStocks.slice(0, 4).map((s) => ({
                              code: s.code,
                              val: fmtPrice(s.price, false),
                              chg: `${s.change_pct >= 0 ? "+" : ""}${s.change_pct.toFixed(2)}%`,
                              vol: `${s.value_bn.toFixed(1)} tỷ`,
                              up: s.change_pct >= 0,
                            }))
                      ).map((idx) => (
                        <div
                          key={idx.code}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-white/[0.06] dark:bg-[#121722]"
                        >
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            <span className="truncate">{idx.code}</span>
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                idx.up ? "bg-emerald-400" : "bg-red-400"
                              }`}
                            />
                          </div>
                          <div
                            className={`mt-1 font-mono text-sm font-extrabold ${
                              idx.up ? "text-emerald-500" : "text-red-500"
                            }`}
                          >
                            {idx.val}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            <span
                              className={
                                idx.up ? "text-emerald-500" : "text-red-500"
                              }
                            >
                              {idx.chg}
                            </span>
                            <span className="truncate">{idx.vol}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Split Row: Left Mini Trajectory Preview + Right Interactive Heatmap Treemap */}
                    <div className="grid gap-3.5 md:grid-cols-12">
                      {/* Active Stock AI Signal Card (5 cols) */}
                      <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-[#121722] md:col-span-5">
                        <div>
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                                  {activeTerminalStock.code}
                                </span>
                                <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                                  {activeTerminalStock.sector}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {activeTerminalStock.name}
                              </p>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                                {fmtPrice(activeTerminalStock.price, false)}
                              </div>
                              <div
                                className={`font-mono text-[11px] font-bold ${
                                  activeTerminalStock.change_pct >= 0
                                    ? "text-emerald-500"
                                    : "text-red-500"
                                }`}
                              >
                                {activeTerminalStock.change_pct >= 0 ? "+" : ""}
                                {activeTerminalStock.change_pct.toFixed(2)}%
                              </div>
                            </div>
                          </div>

                          {/* Mini SVG Trajectory */}
                          <div className="my-3 rounded-lg border border-slate-200/60 bg-white/80 p-2.5 dark:border-white/[0.05] dark:bg-[#0B0E16]">
                            <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                              <span>Quỹ đạo giá &amp; Tín hiệu AI</span>
                              <span className="font-mono text-sky-400">
                                RSI {activeRsi.toFixed(1)}
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 180 48"
                              className="h-12 w-full overflow-visible"
                            >
                              <path
                                d={
                                  activeSpark.length > 1
                                    ? activeSpark
                                        .map((v, i, arr) => {
                                          const min = Math.min(...arr);
                                          const max = Math.max(...arr);
                                          const rng = max - min || 1;
                                          const x =
                                            (i / (arr.length - 1)) * 176 + 2;
                                          const y =
                                            42 - ((v - min) / rng) * 34;
                                          return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
                                        })
                                        .join(" ")
                                    : "M2,35 L40,28 L80,30 L120,18 L178,10"
                                }
                                fill="none"
                                stroke={
                                  activeTerminalStock.change_pct >= 0
                                    ? "#10B981"
                                    : "#EF4444"
                                }
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                className="spark-draw"
                              />
                            </svg>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
                            <div className="rounded-lg bg-white/80 py-1 dark:bg-white/[0.03]">
                              <div className="text-slate-400">GTGD</div>
                              <div className="font-bold text-slate-800 dark:text-slate-200">
                                {activeTerminalStock.value_bn.toFixed(0)} tỷ
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/80 py-1 dark:bg-white/[0.03]">
                              <div className="text-slate-400">Khối ngoại</div>
                              <div
                                className={`font-bold ${
                                  activeTerminalStock.foreign_net_bn >= 0
                                    ? "text-emerald-500"
                                    : "text-rose-500"
                                }`}
                              >
                                {activeTerminalStock.foreign_net_bn >= 0
                                  ? "+"
                                  : ""}
                                {activeTerminalStock.foreign_net_bn.toFixed(1)} tỷ
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/80 py-1 dark:bg-white/[0.03]">
                              <div className="text-slate-400">Tín hiệu</div>
                              <div className="font-bold text-sky-400">
                                {activeSignal}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectStock(activeTerminalStock)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500/15 py-1.5 text-xs font-bold text-sky-500 transition hover:bg-sky-500/25 dark:text-sky-400"
                          >
                            <span>
                              Phân tích sâu {activeTerminalStock.code}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Interactive HSX Heatmap Treemap (7 cols) */}
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-[#121722] md:col-span-7">
                        <div className="mb-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                            <span>Bản đồ nhiệt HSX · VN30</span>
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                              Click chọn mã
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigateTab("market")}
                            className="text-[11px] font-semibold text-sky-500 hover:underline dark:text-sky-400"
                          >
                            Mở toàn màn hình →
                          </button>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          {heatmapStocks.slice(0, 12).map((st) => {
                            const isUp = st.change_pct > 0.05;
                            const isDown = st.change_pct < -0.05;
                            const isSelected =
                              st.code === activeTerminalStock.code;
                            const tileBg = isUp
                              ? "bg-emerald-600/85 hover:bg-emerald-500 text-white"
                              : isDown
                                ? "bg-rose-600/85 hover:bg-rose-500 text-white"
                                : "bg-amber-500/85 hover:bg-amber-500 text-slate-950";

                            return (
                              <button
                                key={st.code}
                                type="button"
                                onClick={() => setTerminalActiveCode(st.code)}
                                onDoubleClick={() => onSelectStock(st)}
                                className={`flex flex-col items-center justify-center rounded-lg px-2 py-2.5 font-mono transition ${tileBg} ${
                                  isSelected
                                    ? "ring-2 ring-white ring-offset-1 ring-offset-[#121722]"
                                    : ""
                                }`}
                              >
                                <span className="text-xs font-extrabold leading-none">
                                  {st.code}
                                </span>
                                <span className="mt-1 text-[10px] font-bold leading-none opacity-95">
                                  {st.change_pct >= 0 ? "+" : ""}
                                  {st.change_pct.toFixed(2)}%
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT 4 COLS: Thống kê phiên thật + Bản tin AI + Tâm điểm thanh khoản */}
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-[#121722] lg:col-span-4">
                    {(() => {
                      const advFallback = allLiveStocks.filter((s) => s.change_pct > 0.05).length;
                      const decFallback = allLiveStocks.filter((s) => s.change_pct < -0.05).length;
                      const unchFallback = Math.max(0, allLiveStocks.length - advFallback - decFallback);
                      const advCount = vnIdxOfficial?.adv ?? effectiveMkt?.breadth.adv ?? advFallback;
                      const unchCount = vnIdxOfficial?.unch ?? effectiveMkt?.breadth.unch ?? unchFallback;
                      const decCount = vnIdxOfficial?.dec ?? effectiveMkt?.breadth.dec ?? decFallback;
                      const totCount = Math.max(1, advCount + unchCount + decCount);
                      const valFallback = allLiveStocks.reduce((acc, s) => acc + (s.value_bn || 0), 0);
                      const valTotalBn = vnIdxOfficial?.val_bn ?? effectiveMkt?.breadth.total_val_bn ?? valFallback;
                      return (
                        <div>
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                            <span>
                              {vnIdxOfficial
                                ? "Thống kê phiên · HOSE"
                                : `Độ rộng Rổ ${allLiveStocks.length} mã`}
                            </span>
                            <span
                              className={`font-mono text-[11px] ${
                                advCount >= decCount ? "text-emerald-500" : "text-rose-500"
                              }`}
                            >
                              {advCount >= decCount ? "Nghiêng mua" : "Nghiêng bán"}
                            </span>
                          </div>

                          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="bg-emerald-500 transition-all duration-700"
                              style={{ width: `${(advCount / totCount) * 100}%` }}
                            />
                            <div
                              className="bg-amber-400 transition-all duration-700"
                              style={{ width: `${(unchCount / totCount) * 100}%` }}
                            />
                            <div
                              className="bg-rose-500 transition-all duration-700"
                              style={{ width: `${(decCount / totCount) * 100}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px]">
                            <span className="font-bold text-emerald-500">
                              ▲ {advCount} Tăng
                            </span>
                            <span className="font-bold text-amber-400">
                              ■ {unchCount} Đứng giá
                            </span>
                            <span className="font-bold text-rose-500">
                              ▼ {decCount} Giảm
                            </span>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px]">
                            <div className="rounded-lg border border-slate-200/60 bg-white/80 p-2 dark:border-white/[0.05] dark:bg-[#0D111A]">
                              <div className="text-[10px] text-slate-400">
                                {effectiveMkt?.foreign_real ? "Khối ngoại ròng" : "GT trung bình 20P"}
                              </div>
                              <div
                                className={`mt-0.5 font-bold ${
                                  effectiveMkt?.foreign_real
                                    ? (effectiveMkt.breadth.foreign_net_bn ?? 0) >= 0
                                      ? "text-emerald-500"
                                      : "text-rose-500"
                                    : "text-slate-200"
                                }`}
                              >
                                {effectiveMkt?.foreign_real
                                  ? `${effectiveMkt.breadth.foreign_net_bn >= 0 ? "+" : ""}${effectiveMkt.breadth.foreign_net_bn.toFixed(1)} tỷ`
                                  : `${(effectiveMkt?.breadth.avg20_val_bn ?? 0).toLocaleString("en-US")} tỷ`}
                              </div>
                            </div>
                            <div className="rounded-lg border border-slate-200/60 bg-white/80 p-2 dark:border-white/[0.05] dark:bg-[#0D111A]">
                              <div className="text-[10px] text-slate-400">
                                Thanh khoản ghi nhận
                              </div>
                              <div className="mt-0.5 font-bold text-sky-400">
                                {Math.round(valTotalBn).toLocaleString("en-US")} tỷ
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Nhịp thị trường Live */}
                    {(() => {
                      const topSec = effectiveMkt?.sectors?.[0];
                      const goldMc = effectiveMkt?.macro_cross?.find((m) => m.ticker === "GC=F");
                      const btcMc = effectiveMkt?.macro_cross?.find((m) => m.ticker === "BTC-USD");
                      const updatedClock = effectiveMkt?.updated_at?.split("•")[0]?.trim();
                      return (
                        <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.07] p-3">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-400">
                              <Sparkles className="h-3.5 w-3.5" />
                              Nhịp thị trường · Trực tuyến
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {updatedClock ? `Cập nhật ${updatedClock}` : "Dữ liệu Live"}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                            {topSec ? (
                              <>
                                Nhóm <strong>{topSec.name}</strong> dẫn nhịp{" "}
                                <span
                                  className={`font-mono font-bold ${
                                    topSec.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                                  }`}
                                >
                                  {topSec.change_pct >= 0 ? "+" : ""}
                                  {topSec.change_pct.toFixed(2)}%
                                </span>
                                {goldMc ? (
                                  <>
                                    {" · "}Vàng <strong>{fmtPrice(goldMc.price, false)}</strong> (
                                    <span
                                      className={`font-mono font-bold ${
                                        goldMc.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                                      }`}
                                    >
                                      {goldMc.change_pct >= 0 ? "+" : ""}
                                      {goldMc.change_pct.toFixed(2)}%
                                    </span>
                                    )
                                  </>
                                ) : null}
                                {btcMc ? (
                                  <>
                                    {" · "}BTC <strong>{fmtPrice(btcMc.price, false)}</strong>
                                  </>
                                ) : null}
                              </>
                            ) : liveNews[0] ? (
                              liveNews[0].title
                            ) : (
                              <>
                                Thanh khoản{" "}
                                <strong>{topTradedStock.code}</strong> dẫn đầu{" "}
                                <span className="font-mono font-bold text-emerald-400">
                                  {topTradedStock.value_bn.toFixed(1)} tỷ
                                </span>{" "}
                                ({topTradedStock.change_pct >= 0 ? "+" : ""}
                                {topTradedStock.change_pct.toFixed(2)}%).
                              </>
                            )}
                          </p>
                        </div>
                      );
                    })()}

                    {/* Đang chọn trên bản đồ nhiệt */}
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                          <Bell className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            Mã đang chọn · {activeTerminalStock.code}
                          </div>
                          <div className="font-mono text-[11px] text-emerald-500 dark:text-emerald-400">
                            {fmtPrice(activeTerminalStock.price, false)} (
                            {activeTerminalStock.change_pct >= 0 ? "+" : ""}
                            {activeTerminalStock.change_pct.toFixed(2)}%) · GT{" "}
                            {activeTerminalStock.value_bn.toFixed(1)} tỷ
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectStock(activeTerminalStock)}
                        className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-emerald-400"
                      >
                        Xem
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* OVERLAPPING 5-COLUMN GLASS TICKER STRIP (Signature FireAnt Bottom Overlap) */}
          <div className="relative z-30 mx-auto -mt-8 max-w-5xl px-3 sm:-mt-12">
            <div className="grid grid-cols-2 gap-2.5 rounded-[18px] border border-slate-200/90 bg-white/90 p-3 shadow-[0_30px_80px_-30px_rgba(14,22,35,0.45)] backdrop-blur-xl dark:border-white/[0.14] dark:bg-[#111623]/90 dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] sm:grid-cols-3 lg:grid-cols-5">
              {fiveStripItems.map((tk) => (
                <button
                  key={tk.name}
                  type="button"
                  onClick={() => {
                    if (tk.stock) {
                      onSelectStock(tk.stock);
                    } else {
                      onNavigateTab("market");
                    }
                  }}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-sky-400/60 dark:border-white/[0.06] dark:bg-[#161C2C]/85"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-extrabold text-slate-900 group-hover:text-sky-400 dark:text-white">
                        {tk.name}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">{tk.sub}</div>
                    </div>
                    <svg
                      viewBox="0 0 88 30"
                      className="h-7 w-16 shrink-0 overflow-visible"
                    >
                      <path
                        d={buildMiniSparkPath(tk.spark)}
                        fill="none"
                        stroke={tk.up ? "#10B981" : "#EF4444"}
                        strokeWidth="2"
                        strokeLinecap="round"
                        className="spark-draw"
                      />
                    </svg>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-1.5">
                    <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                      {tk.price}
                    </span>
                    <span
                      className={`truncate font-mono text-[10px] font-bold ${
                        tk.up ? "text-emerald-500" : "text-rose-500"
                      }`}
                    >
                      {tk.changeText}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: CỘNG ĐỒNG FIREANT ("Nhà đầu tư đang bàn gì.")
          ===================================================================== */}
      <section className="fade-up mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-500">
              <span className="live-pulse-dot" />
              <span>Cộng đồng FinQuant · trực tuyến</span>
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Nhà đầu tư đang bàn gì.
            </h2>
          </div>

          {/* 3-Column Counter Pill Box on Top-Right */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-2xl border border-slate-200/90 bg-white/90 px-4 py-2.5 shadow-sm backdrop-blur dark:divide-white/[0.08] dark:border-white/[0.09] dark:bg-[#111622]/90">
            <div className="px-3 text-center">
              <div className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                {allLiveStocks.length} mã
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                HOSE · HNX · UPCoM
              </div>
            </div>
            <div className="px-3 text-center">
              <div className="font-mono text-base font-extrabold text-sky-400">
                11 bảng
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Azure SQL Cloud
              </div>
            </div>
            <div className="px-3 text-center">
              <div className="font-mono text-base font-extrabold text-emerald-400">
                Realtime
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Thảo luận &amp; Chia sẻ
              </div>
            </div>
          </div>
        </div>

        {/* 3-Column Community Bento Card (100% Real Market, Azure SQL Posts & Live RSS News) */}
        <div className="grid gap-4 rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-xl backdrop-blur dark:border-white/[0.09] dark:bg-[#0F1420]/95 lg:grid-cols-12">
          {/* COL 1 (4 cols): Top 5 Cổ phiếu dẫn đầu Thanh khoản thực tế */}
          <div className="flex flex-col justify-between border-b border-slate-200/80 pb-4 dark:border-white/[0.07] lg:col-span-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Top Thanh khoản &amp; Tâm điểm phiên
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab("market")}
                  className="text-xs font-semibold text-sky-400 hover:underline"
                >
                  Bảng giá →
                </button>
              </div>

              <div className="mt-4 space-y-3.5">
                {(() => {
                  const top5 = [...allLiveStocks]
                    .sort((a, b) => b.value_bn - a.value_bn)
                    .slice(0, 5);
                  const maxVal = Math.max(1, top5[0]?.value_bn || 1);
                  const barColors = [
                    "from-amber-500 to-orange-500",
                    "from-amber-500 to-orange-400",
                    "from-sky-500 to-blue-500",
                    "from-sky-500 to-indigo-500",
                    "from-blue-500 to-indigo-500",
                  ];
                  return top5.map((st, idx) => {
                    const postMentions = livePosts.filter((p) =>
                      (p.tickers || []).some(
                        (tk) => tk.toUpperCase() === st.code || tk.toUpperCase() === st.ticker
                      )
                    ).length;
                    const pct = Math.max(18, Math.round((st.value_bn / maxVal) * 100));
                    return (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => onSelectStock(st)}
                        className="group block w-full text-left"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-md font-mono text-[11px] font-extrabold ${
                                idx < 2
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-slate-200 text-slate-600 dark:bg-white/[0.06] dark:text-slate-400"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="font-mono font-extrabold text-slate-900 group-hover:text-sky-400 dark:text-white">
                              {st.code}
                            </span>
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                st.change_pct >= 0 ? "text-emerald-500" : "text-rose-500"
                              }`}
                            >
                              {st.change_pct >= 0 ? "+" : ""}
                              {st.change_pct.toFixed(2)}%
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400">
                            GT {st.value_bn.toFixed(1)} tỷ
                            {postMentions > 0 ? ` · ${postMentions} bài` : ""}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                          <div
                            className={`prog-grow h-full rounded-full bg-gradient-to-r ${barColors[idx]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab("community")}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:underline"
            >
              <span>Vào Cộng đồng thảo luận</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* COL 2 (4 cols): ● Bài viết thực tế từ Azure SQL */}
          <div className="flex flex-col justify-between border-b border-slate-200/80 pb-4 dark:border-white/[0.07] lg:col-span-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Thảo luận mới nhất · Azure SQL
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab("community")}
                  className="text-xs font-semibold text-sky-400 hover:underline"
                >
                  Vào luồng →
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {livePosts.length > 0 ? (
                  livePosts.slice(0, 3).map((post) => {
                    const firstTk = (post.tickers || [])[0] || "";
                    const cleanCode = firstTk.replace(".VN", "");
                    const matchedSt = allLiveStocks.find((s) => s.code === cleanCode);
                    const badgeTxt = matchedSt
                      ? `${matchedSt.code} ${matchedSt.change_pct >= 0 ? "+" : ""}${matchedSt.change_pct.toFixed(2)}%`
                      : cleanCode || "Thảo luận";
                    return (
                      <div
                        key={post.id}
                        onClick={() => onNavigateTab("community")}
                        className="cursor-pointer rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 transition hover:border-sky-400/50 dark:border-white/[0.06] dark:bg-[#141A29]/80"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${post.avatarBg || "from-sky-500 to-blue-600"} text-[10px] font-bold text-white`}
                            >
                              {post.initials || post.author?.[0] || "U"}
                            </span>
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                {post.author}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {post.time}
                              </div>
                            </div>
                          </div>
                          <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                            {badgeTxt}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {post.title ? `${post.title} — ` : ""}
                          {post.content}
                        </p>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-white/[0.08]">
                    Đang tải luồng bài viết thực tế từ cơ sở dữ liệu Azure SQL...
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* COL 3 (4 cols): Tin nóng Báo chí Trực tuyến */}
          <div className="flex flex-col justify-between lg:col-span-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Bản tin Báo chí Trực tuyến
                </span>
                <span className="font-mono text-[11px] text-emerald-400">
                  {livePosts.length > 0 ? `${livePosts.length} bài cộng đồng` : "RSS Live"}
                </span>
              </div>

              {/* Row of Real Community Author Initials */}
              <div className="mt-3 flex items-center justify-between">
                <div className="flex -space-x-2">
                  {(livePosts.length > 0
                    ? livePosts.slice(0, 6).map((p) => ({
                        bg: p.avatarBg || "from-sky-500 to-blue-600",
                        ch: p.initials || p.author?.[0] || "U",
                      }))
                    : [
                        { bg: "from-sky-500 to-blue-600", ch: "FQ" },
                        { bg: "from-emerald-500 to-teal-600", ch: "AI" },
                      ]
                  ).map((av, i) => (
                    <span
                      key={i}
                      className={`flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br ${av.bg} text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#0F1420]`}
                    >
                      {av.ch}
                    </span>
                  ))}
                </div>
              </div>

              {/* Real Featured Press Article from /api/news */}
              <div
                onClick={() => onNavigateTab("news")}
                className="group mt-4 cursor-pointer overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/80 transition hover:border-sky-400/50 dark:border-white/[0.07] dark:bg-[#141A29]"
              >
                <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-sky-900 via-slate-900 to-indigo-950 p-4">
                  {liveNews[0]?.imageUrl && (
                    <img
                      src={liveNews[0].imageUrl}
                      alt={liveNews[0].title}
                      className="absolute inset-0 h-full w-full object-cover opacity-35 transition duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="rounded-full bg-sky-500/25 px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-200 backdrop-blur-sm">
                      {liveNews[0] ? `${liveNews[0].source} · ${liveNews[0].time}` : "TIN TỨC TRỰC TUYẾN"}
                    </span>
                    <Newspaper className="h-4 w-4 text-sky-300" />
                  </div>
                  <h4 className="relative z-10 mt-3 line-clamp-2 text-sm font-extrabold leading-snug text-white group-hover:text-sky-300">
                    {liveNews[0]?.title ||
                      "Tổng hợp tin tức chứng khoán & kinh tế vĩ mô thời gian thực"}
                  </h4>
                </div>
                <div className="p-3">
                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {liveNews[0]?.summary ||
                      "Quét trực tiếp từ CafeF, VnEconomy, VnExpress, Tuổi Trẻ kèm phân tích mã cổ phiếu liên quan."}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold text-sky-400">
                    <span>Đọc bản tin thị trường live</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: FINQUANT TERMINAL ("Trạm phân tích chuyên nghiệp, ngay trên trình duyệt.")
          with Interactive 3D Hover Tilt
          ===================================================================== */}
      <section className="fade-up mx-auto max-w-6xl space-y-6">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          {/* Left Column (5 cols): Description, Checkmarks & Most-Discussed Ticker Pills */}
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1 text-xs font-bold text-sky-400">
              <Monitor className="h-3.5 w-3.5" />
              <span>FinQuant Terminal</span>
            </div>

            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Trạm phân tích chuyên nghiệp, ngay trên trình duyệt.
            </h2>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Bảng giá, biểu đồ kỹ thuật đa tầng, dữ liệu kiểm định 4 thị trường
              chuẩn (Cổ phiếu ổn định, Cổ phiếu tăng trưởng, Vàng quốc tế, Ngoại
              hối FX) và cảnh báo tín hiệu AI trên một màn hình duy nhất.
            </p>

            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {[
                "Kiểm định thực nghiệm 4 tài sản chuẩn: VCB.VN, FPT.VN, GC=F, EURUSD=X",
                "So sánh trực quan 5 mô hình: Thực tế, Naive, Prophet, LSTM và Hybrid AI",
                "Dải tin cậy bất định Monte Carlo Dropout 95% & xuất báo cáo PDF/Excel",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onNavigateTab("market")}
                className="inline-flex items-center gap-2 text-sm font-bold text-sky-400 hover:underline"
              >
                <span>Mở FinQuant Terminal toàn cảnh</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Thanh khoản dẫn đầu phiên · mở ngay trên Terminal */}
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 dark:border-white/[0.08] dark:bg-[#111622]/90">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>Tâm điểm thanh khoản phiên · mở ngay trên Terminal</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {[...allLiveStocks]
                  .sort((a, b) => b.value_bn - a.value_bn)
                  .slice(0, 3)
                  .map((st) => (
                    <button
                      key={st.code}
                      type="button"
                      onClick={() => onSelectStock(st)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs transition hover:border-sky-400 dark:border-white/[0.09] dark:bg-[#171E2E]"
                    >
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {st.code}
                      </span>
                      <span
                        className={`font-bold ${
                          st.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {st.change_pct >= 0 ? "+" : ""}
                        {st.change_pct.toFixed(2)}%
                      </span>
                      <span className="text-[10px] text-slate-400">
                        GT {st.value_bn.toFixed(1)} tỷ
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {/* Right Column (7 cols): Interactive 4-Benchmark Asset Selector + 3D Tilted Browser Card */}
          <div className="space-y-4 lg:col-span-7">
            <AssetStrip
              items={benchmarks}
              selected={selectedFolder}
              onSelect={(f) => onSelectFolder(f)}
            />

            <div
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const nx = (e.clientX - r.left) / r.width - 0.5;
                const ny = (e.clientY - r.top) / r.height - 0.5;
                setTermTilt({
                  rx: Number((-ny * 6).toFixed(2)),
                  ry: Number((nx * 6).toFixed(2)),
                });
              }}
              onMouseLeave={() => setTermTilt({ rx: 0, ry: 0 })}
              style={{
                transform: `perspective(1600px) rotateX(${termTilt.rx}deg) rotateY(${termTilt.ry}deg)`,
                transition: "transform 160ms ease-out",
              }}
              className="overflow-hidden rounded-[18px] border border-slate-200/90 bg-white/95 shadow-[0_30px_80px_-30px_rgba(14,22,35,0.5)] backdrop-blur dark:border-white/10 dark:bg-[#0B0F15]"
            >
              {/* macOS Chrome Titlebar */}
              <div className="flex h-8 items-center justify-between border-b border-slate-200/80 bg-slate-100/90 px-3.5 dark:border-white/[0.06] dark:bg-[#10151C]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-white/55">
                  Quỹ đạo Kiểm định AI — {summary.ticker} (MAPE{" "}
                  {mHyb?.MAPE.toFixed(2)}%)
                </span>
                <span className="font-mono text-[10px] font-bold text-emerald-400">
                  ● LIVE
                </span>
              </div>

              <div className="p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Bật/tắt chuỗi mô hình đối chứng &amp; dải tin cậy CI 95%
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {MODEL_SERIES.map((m) => {
                      const on = visibleModels.includes(m.key);
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => onToggleModel(m.key)}
                          style={
                            on
                              ? {
                                  borderColor: m.color,
                                  backgroundColor: `${m.color}1F`,
                                  color: m.color,
                                }
                              : undefined
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                            on
                              ? ""
                              : "border-slate-200 bg-slate-100 text-slate-500 dark:border-white/[0.08] dark:bg-obsidian-850 dark:text-slate-400"
                          }`}
                        >
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor: m.color,
                              opacity: on ? 1 : 0.45,
                            }}
                          />
                          {m.short}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={onToggleCi}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                        showCi
                          ? "border-sky-500 bg-sky-500 text-white"
                          : "border-slate-200 bg-slate-100 text-slate-500 dark:border-white/[0.08] dark:bg-obsidian-850 dark:text-slate-400"
                      }`}
                    >
                      CI 95%
                    </button>
                  </div>
                </div>

                <ForecastChart
                  data={bmDetail.predictions}
                  isFx={isFx}
                  isDark={isDark}
                  visibleModels={visibleModels}
                  showCi={showCi}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: FINQUANT COPILOT ("Hỏi thị trường như hỏi một chuyên gia.")
          with Interactive 3D Hover Tilt
          ===================================================================== */}
      <section className="fade-up mx-auto max-w-6xl">
        <div className="grid items-center gap-8 rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-2xl backdrop-blur dark:border-white/[0.09] dark:bg-[#0D121D]/95 lg:grid-cols-12 sm:p-8">
          {/* Left Column (6 cols): Authentic FireAnt Copilot Dark Chat Card with 3D Hover Tilt */}
          <div className="lg:col-span-6">
            <div
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const nx = (e.clientX - r.left) / r.width - 0.5;
                const ny = (e.clientY - r.top) / r.height - 0.5;
                setCopilotTilt({
                  rx: Number((-ny * 7).toFixed(2)),
                  ry: Number((nx * 7).toFixed(2)),
                });
              }}
              onMouseLeave={() => setCopilotTilt({ rx: 0, ry: 0 })}
              style={{
                transform: `perspective(1500px) rotateX(${copilotTilt.rx}deg) rotateY(${copilotTilt.ry}deg)`,
                transition: "transform 160ms ease-out",
              }}
              className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/90 shadow-[0_30px_80px_-30px_rgba(14,22,35,0.5)] dark:border-white/[0.1] dark:bg-[#121826]"
            >
              {/* Chat Header */}
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-white/[0.07]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    FinQuant Copilot
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Dữ liệu FinQuant
                </span>
              </div>

              {/* Chat Body */}
              <div className="space-y-3.5 p-4">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-4 py-2.5 text-xs leading-relaxed text-slate-700 shadow-sm dark:border-white/[0.07] dark:bg-[#192132] dark:text-slate-200">
                  Xin chào! Tôi có thể giúp gì cho bạn hôm nay về{" "}
                  <strong>{summary.ticker}</strong> hoặc bất kỳ cổ phiếu VN30 nào?
                </div>

                {/* Right-Aligned Blue Prompt Bubbles (Clickable -> Opens CopilotDrawer) */}
                <div className="flex flex-col items-end space-y-2">
                  {[
                    "Vì sao khối ngoại mua ròng mạnh FPT?",
                    "VN-Index tăng hôm nay vì đâu?",
                    `Giải thích kết quả kiểm định Hybrid Prophet-LSTM trên ${summary.ticker}?`,
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onAskCopilot(q)}
                      className="rounded-2xl rounded-br-sm bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-right text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:brightness-110"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {/* Live AI Response Preview Bubble */}
                <div className="rounded-2xl rounded-tl-sm border border-sky-500/25 bg-sky-500/[0.08] p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <div className="mb-1 flex items-center gap-1.5 font-bold text-sky-400">
                    <Bot className="h-3.5 w-3.5" />
                    <span>Phân tích định lượng {summary.ticker}:</span>
                  </div>
                  Mô hình <strong>Hybrid Prophet–LSTM</strong> đạt sai số MAPE{" "}
                  <span className="font-mono font-bold text-emerald-400">
                    {mHyb?.MAPE.toFixed(2)}%
                  </span>{" "}
                  và lợi nhuận chiến lược{" "}
                  <span className="font-mono font-bold text-emerald-400">
                    {btHyb
                      ? `${btHyb["Total_Return_%"] >= 0 ? "+" : ""}${btHyb["Total_Return_%"].toFixed(2)}%`
                      : "+36.59%"}
                  </span>{" "}
                  ({retDiff >= 0 ? "+" : ""}
                  {retDiff.toFixed(2)}% so với Buy &amp; Hold).
                </div>
              </div>

              {/* Chat Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q =
                    copilotInput.trim() ||
                    `Phân tích xu hướng và rủi ro của ${summary.ticker}`;
                  onAskCopilot(q);
                  setCopilotInput("");
                }}
                className="flex items-center gap-2 border-t border-slate-200/80 bg-white/90 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-[#0E131F]"
              >
                <input
                  type="text"
                  value={copilotInput}
                  onChange={(e) => setCopilotInput(e.target.value)}
                  placeholder="Hỏi về cổ phiếu, BCTC, thị trường…"
                  className="w-full bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none dark:text-slate-200"
                />
                <button
                  type="submit"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-white transition hover:bg-sky-400"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>

          {/* Right Column (6 cols): FireAnt Copilot Pitch + Platform Pills */}
          <div className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1 text-xs font-bold text-sky-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>FinQuant Copilot</span>
            </div>

            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Hỏi thị trường như hỏi một chuyên gia.
            </h2>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Trợ lý AI bám sát dữ liệu kiểm định thực nghiệm, báo cáo tài
              chính, chỉ báo kỹ thuật và diễn biến thị trường — trả lời tức thì
              bằng tiếng Việt tự nhiên.
            </p>

            {/* Platform availability pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Có mặt trên:</span>
              {["Terminal", "Dự báo Live AI", "Website", "Azure SQL Cloud"].map(
                (p) => (
                  <span
                    key={p}
                    className="rounded-lg border border-slate-200/80 bg-slate-100/80 px-2.5 py-1 font-semibold text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300"
                  >
                    {p}
                  </span>
                )
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() =>
                  onAskCopilot(
                    `So sánh hiệu năng mô hình Hybrid Prophet-LSTM trên 4 thị trường VCB.VN, FPT.VN, GC=F và EURUSD=X`
                  )
                }
                className="inline-flex items-center gap-2 text-sm font-bold text-sky-400 hover:underline"
              >
                <span>Mở FinQuant Copilot</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Bottom Quick Prompt Chips */}
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                "Vì sao khối ngoại mua ròng mạnh FPT?",
                "VN-Index tăng hôm nay vì đâu?",
                "Cổ phiếu ngân hàng nào có ROE cao nhất?",
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onAskCopilot(chip)}
                  className="rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 transition hover:border-sky-400 hover:text-sky-400 dark:border-white/[0.08] dark:bg-[#141A29] dark:text-slate-300"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: ỨNG DỤNG ĐA NỀN TẢNG ("Cả thị trường trong lòng bàn tay.")
          Dual Overlapping 3D Tilted iPhone Mockups + Floating iOS Push Toast
          ===================================================================== */}
      <section className="fade-up mx-auto max-w-6xl">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Column (6 cols): Pitch & Checkmarks */}
          <div className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3.5 py-1 text-xs font-bold text-sky-400">
              <Smartphone className="h-3.5 w-3.5" />
              <span>FinQuant Mobile &amp; Cloud Sync</span>
            </div>

            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Cả thị trường trong lòng bàn tay.
            </h2>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Đồng bộ hóa danh mục theo dõi (Watchlist), nhật ký dự báo AI, cảnh
              báo biến động giá và luồng thảo luận cộng đồng xuyên suốt giữa
              máy tính và thiết bị di động qua Microsoft Azure SQL.
            </p>

            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              {[
                "Nhận cảnh báo tức thì khi cổ phiếu vượt ngưỡng kháng cự hoặc tín hiệu AI đảo chiều",
                "Tra cứu nhanh FinQuant Copilot và biểu đồ nến PTKT mọi lúc mọi nơi",
                "Đồng bộ tức thời với tài khoản đám mây FinQuant PRO",
              ].map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateTab("portfolio")}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 shadow-sm transition hover:border-sky-400 dark:border-white/[0.12] dark:bg-[#141A29] dark:text-white"
              >
                <Briefcase className="h-4 w-4 text-sky-400" />
                <span>Mở công cụ Phân bổ vốn</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("community")}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 shadow-sm transition hover:border-sky-400 dark:border-white/[0.12] dark:bg-[#141A29] dark:text-white"
              >
                <Flame className="h-4 w-4 text-amber-400" />
                <span>Luồng thảo luận trực tuyến</span>
              </button>
            </div>
          </div>

          {/* Right Column (6 cols): Dual Overlapping iPhone 3D Mockups + Floating iOS Push Toast */}
          <div className="relative flex h-[470px] items-center justify-center lg:col-span-6">
            {/* Radial accent glow behind phones */}
            <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-sky-500/25 blur-3xl" />

            {/* Floating iOS Push Notification Toast (Live Top-Liquidity Stock) */}
            <div className="fireant-bob-fast absolute left-0 top-[68%] z-30 flex items-center gap-2.5 rounded-[18px] border border-white/[0.12] bg-[#1C212A]/95 px-3.5 py-2.5 text-white shadow-[0_22px_50px_-16px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:left-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                <Flame className="h-4 w-4" />
              </span>
              <div className="text-xs">
                <div className="font-bold">
                  {topTradedStock.code} dẫn đầu thanh khoản · trực tuyến
                </div>
                <div
                  className={`font-mono text-[10px] ${
                    topTradedStock.change_pct >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {fmtPrice(topTradedStock.price, false)} (
                  {topTradedStock.change_pct >= 0 ? "+" : ""}
                  {topTradedStock.change_pct.toFixed(2)}%) · GT{" "}
                  {topTradedStock.value_bn.toFixed(1)} tỷ
                </div>
              </div>
            </div>

            {/* BACK PHONE (-rotate-[7deg]) — Real Azure SQL Community & Benchmarks */}
            <div className="relative -ml-16 -rotate-[7deg] transform rounded-[40px] bg-gradient-to-b from-[#3A414C] via-[#141920] to-[#0B0E13] p-[8px] opacity-95 shadow-[0_40px_90px_-34px_rgba(14,22,35,0.8)] transition duration-500 hover:rotate-0">
              <div className="h-[390px] w-[215px] overflow-hidden rounded-[33px] bg-[#0B0F15] p-3 text-white">
                {/* Dynamic Island */}
                <div className="mx-auto mb-3 h-3.5 w-20 rounded-full bg-black" />
                <div className="text-[11px] font-bold text-slate-300">
                  Cộng đồng &amp; Kiểm định
                </div>
                <div className="mt-2.5 space-y-2.5">
                  {(livePosts.length >= 3
                    ? livePosts.slice(0, 3).map((p) => ({
                        u: p.author,
                        c: (p.tickers || [])[0] || "LIVE",
                        t: p.title || p.content,
                      }))
                    : [
                        { u: "VCB.VN", c: "+36.59%", t: "MAPE kiểm định 1.05%" },
                        { u: "GC=F", c: "+38.73%", t: "MAPE kiểm định 1.17%" },
                        { u: "EURUSD=X", c: "+8.40%", t: "MAPE kiểm định 0.32%" },
                      ]
                  ).map((p, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-white/[0.07] bg-[#131924] p-2.5 text-[10px]"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="truncate">{p.u}</span>
                        <span className="text-emerald-400">{p.c}</span>
                      </div>
                      <div className="mt-1 line-clamp-1 text-slate-400">{p.t}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* FRONT PHONE (translate-x-12, elevated z-20) — Live AI & Watchlist */}
            <div className="relative z-20 -ml-10 mt-6 rotate-[3deg] transform rounded-[42px] bg-gradient-to-b from-[#4B5563] via-[#1E2631] to-[#0B0E13] p-[9px] shadow-[0_45px_100px_-30px_rgba(0,0,0,0.85)] transition duration-500 hover:rotate-0">
              <div className="h-[405px] w-[225px] overflow-hidden rounded-[34px] bg-[#0B0F15] p-3.5 text-white">
                {/* Dynamic Island */}
                <div className="mx-auto mb-3 h-3.5 w-20 rounded-full bg-black" />
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-mono text-xs font-extrabold">
                    {vnIdxOfficial ? "VN-INDEX" : "RỔ VN30"}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      heroIdxPct >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {heroIdxPrice} ({heroIdxPct >= 0 ? "+" : ""}
                    {heroIdxPct.toFixed(2)}%)
                  </span>
                </div>
                <div className="my-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 p-2.5">
                  <div className="text-[10px] font-bold text-sky-400">
                    HYBRID PROPHET–LSTM
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-extrabold">
                    {summary.ticker} · MAPE {mHyb?.MAPE.toFixed(2)}%
                  </div>
                  <svg viewBox="0 0 88 30" className="mt-1.5 h-8 w-full overflow-visible">
                    <path
                      d={buildMiniSparkPath(heroIdxSpark)}
                      fill="none"
                      stroke={heroIdxPct >= 0 ? "#10B981" : "#EF4444"}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div className="space-y-1.5 font-mono text-[11px]">
                  {heatmapStocks.slice(0, 4).map((s) => (
                    <div
                      key={s.code}
                      className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5"
                    >
                      <span className="font-bold">{s.code}</span>
                      <span>{fmtPrice(s.price, false)}</span>
                      <span
                        className={
                          s.change_pct >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {s.change_pct >= 0 ? "+" : ""}
                        {s.change_pct.toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: BIỂU ĐỒ THẾ HỆ MỚI ("Biểu đồ thế hệ mới. Phân tích, kiểm thử và cảnh báo trên một màn hình.")
          Full Dark Aurora Showcase Container (#070A0F) + Beam Glow Frame
          ===================================================================== */}
      <section className="fade-up relative isolate mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-white/[0.1] bg-[#070A0F] px-5 pb-8 pt-12 text-white shadow-[0_50px_120px_-50px_rgba(7,10,15,0.95)] sm:px-10 sm:pb-10 sm:pt-14">
        {/* Animated Aurora Background Blobs */}
        <div
          aria-hidden="true"
          className="fireant-aurora-blob pointer-events-none absolute -left-24 -top-24 -z-10 h-96 w-96 rounded-full bg-sky-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="fireant-aurora-blob pointer-events-none absolute -bottom-24 -right-24 -z-10 h-96 w-96 rounded-full bg-purple-500/20 blur-3xl"
        />

        {/* Centered Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-4 py-1 text-xs font-bold text-sky-400">
            <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
              Mới · v2.0
            </span>
            <span>FinQuant Chart &amp; Quant AI trên FinQuant Terminal</span>
          </div>

          <h2 className="mx-auto mt-4 max-w-4xl text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            <span className="hero-gradient-text">Biểu đồ thế hệ mới.</span> Phân
            tích, kiểm thử và cảnh báo{" "}
            <span className="hero-gradient-text">trên một màn hình.</span>
          </h2>

          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-300 sm:text-base">
            Tích hợp nến OHLCV, chỉ báo kỹ thuật dừng, kiểm thử chiến lược
            Backtest, đối chứng Ablation Study và trợ lý AI giải thích trực
            tiếp.
          </p>
        </div>

        {/* 4-Column Stats Box (FireAnt 130+ / 90+ / 20+ / 16 style) */}
        <div className="mx-auto mt-7 grid max-w-4xl grid-cols-2 divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#101521]/90 shadow-lg backdrop-blur sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            { num: "7 biến", label: "chỉ báo kỹ thuật & vĩ mô dừng" },
            { num: "50 kịch bản", label: "Monte Carlo Dropout 95%" },
            { num: "5 mô hình", label: "đối chứng thực nghiệm AI" },
            { num: "11 bảng", label: "dữ liệu đám mây Azure SQL" },
          ].map((st) => (
            <div key={st.label} className="p-4 text-center">
              <div className="font-mono text-2xl font-extrabold text-white">
                {st.num}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">{st.label}</div>
            </div>
          ))}
        </div>

        {/* 5 Interactive Feature Tabs Pill Bar */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          {[
            {
              id: "chart" as ChartFeatureTab,
              label: "Biểu đồ mạnh mẽ",
              icon: <CandlestickChart className="h-4 w-4" />,
            },
            {
              id: "backtest" as ChartFeatureTab,
              label: "Kiểm thử chiến lược",
              icon: <BarChart3 className="h-4 w-4" />,
            },
            {
              id: "forecast" as ChartFeatureTab,
              label: "Dự báo Prophet–LSTM",
              icon: <Cpu className="h-4 w-4" />,
            },
            {
              id: "alert" as ChartFeatureTab,
              label: "Đối chứng & Cảnh báo",
              icon: <Layers className="h-4 w-4" />,
            },
            {
              id: "copilot" as ChartFeatureTab,
              label: "Copilot giải thích",
              icon: <Sparkles className="h-4 w-4" />,
            },
          ].map((t) => {
            const active = featureTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFeatureTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition ${
                  active
                    ? "border-sky-400 bg-white text-slate-950 shadow-lg shadow-sky-500/25"
                    : "border-white/[0.1] bg-white/[0.05] text-slate-300 hover:border-sky-400/50 hover:text-white"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* 2-Column Split Panel below the 5 Tabs */}
        <div className="mt-7 grid items-center gap-6 rounded-2xl border border-white/[0.09] bg-[#0D121C]/90 p-5 sm:p-7 lg:grid-cols-12">
          {/* Left Column (5 cols): Dynamic Description + 4 Checkmark Bullets */}
          <div className="space-y-4 lg:col-span-5">
            {featureTab === "chart" && (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400">
                  <CandlestickChart className="h-4 w-4" />
                  Biểu đồ mạnh mẽ
                </span>
                <h3 className="text-2xl font-extrabold text-white">
                  Phân tích đa khung, đa tài sản với chỉ báo kỹ thuật chuyên sâu.
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  Đồng bộ con trỏ thời gian trên cả 4 tầng phân tích: Nến OHLC,
                  Dải Bollinger, Khối lượng, RSI (14) và MACD Histogram.
                </p>
                <ul className="space-y-2.5 text-xs text-slate-200 sm:text-sm">
                  {[
                    "Bật/tắt trực tiếp SMA 20, EMA 50 và Bollinger Bands ngay trên biểu đồ",
                    "Đồng bộ hóa trục thời gian giữa đồ thị giá, RSI (14) và xung lượng MACD",
                    "Hỗ trợ đầy đủ cổ phiếu VN30, Vàng quốc tế (GC=F) và Ngoại hối (EUR/USD)",
                    "Tự động chuẩn hóa dừng (Stationary) đầu vào cho mạng LSTM đa biến",
                  ].map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-2">
                  {["SMA_20", "EMA_50", "Bollinger Bands"].map((ind) => {
                    const on = techIndicators.includes(ind);
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => onToggleIndicator(ind)}
                        className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                          on
                            ? "border-sky-500 bg-sky-500/20 text-sky-300"
                            : "border-white/[0.12] text-slate-400"
                        }`}
                      >
                        {ind.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {featureTab === "backtest" && (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  <BarChart3 className="h-4 w-4" />
                  Kiểm thử chiến lược (Backtesting)
                </span>
                <h3 className="text-2xl font-extrabold text-white">
                  Đo lường hiệu quả thực tế so với Mua và Nắm giữ (Buy &amp; Hold).
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  Mô phỏng đường cong vốn (Equity Curve), tỷ số Sharpe và mức sụt
                  giảm tối đa (Max Drawdown) có tính phí giao dịch thực tế.
                </p>
                <ul className="space-y-2.5 text-xs text-slate-200 sm:text-sm">
                  {[
                    `Lợi nhuận Hybrid AI trên ${summary.ticker}: ${btHyb ? `${btHyb["Total_Return_%"] >= 0 ? "+" : ""}${btHyb["Total_Return_%"].toFixed(2)}%` : "+36.59%"}`,
                    `Vượt trội ${retDiff >= 0 ? "+" : ""}${retDiff.toFixed(2)}% so với chiến lược Buy & Hold truyền thống`,
                    `Sharpe Ratio đạt ${btHyb?.Sharpe_Ratio.toFixed(2) || "1.05"} với Max Drawdown kiểm soát ở ${btHyb?.["Max_Drawdown_%"].toFixed(2) || "-16.08"}%`,
                    "Hỗ trợ tùy chỉnh vốn khởi điểm, phí giao dịch và ngưỡng kích hoạt lệnh",
                  ].map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onNavigateTab("portfolio")}
                  className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-sky-400 hover:underline"
                >
                  <span>Mở Phân bổ vốn &amp; Quản trị Rủi ro Markowitz</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}

            {featureTab === "forecast" && (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400">
                  <Cpu className="h-4 w-4" />
                  Kiến trúc Stationary Hybrid Prophet–LSTM
                </span>
                <h3 className="text-2xl font-extrabold text-white">
                  Kết hợp phân rã xu hướng vĩ mô và học sâu phần dư phi tuyến.
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  Loại bỏ hoàn toàn hiện tượng rò rỉ dữ liệu tương lai (Zero Data
                  Leakage) bằng cơ chế Rolling Log-Prophet kết hợp mạng LSTM đa
                  biến.
                </p>
                <ul className="space-y-2.5 text-xs text-slate-200 sm:text-sm">
                  {[
                    `Sai số MAPE trên ${summary.ticker} chỉ ${mHyb?.MAPE.toFixed(2)}% (RMSE: ${fmtPrice(mHyb?.RMSE, isFx)})`,
                    `Giảm mạnh sai số ${fmtPrice(rmseDiff, isFx)} so với mô hình Prophet độc lập`,
                    "Mô phỏng 50 kịch bản Monte Carlo Dropout để lượng hóa rủi ro CI 95%",
                    "Huấn luyện trực tuyến theo thời gian thực cho bất kỳ mã cổ phiếu nào",
                  ].map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onNavigateTab("live")}
                  className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-sky-400 hover:underline"
                >
                  <span>Chạy Dự báo Live AI cho mã bất kỳ</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}

            {featureTab === "alert" && (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
                  <Layers className="h-4 w-4" />
                  Nghiên cứu Đối chứng &amp; Kiểm định Walk-Forward
                </span>
                <h3 className="text-2xl font-extrabold text-white">
                  Minh bạch hóa đóng góp của từng thành phần mô hình AI.
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  Đánh giá độc lập 5 cấu hình: Naive Baseline, Prophet chuẩn,
                  Prophet + Vĩ mô, LSTM độc lập và Hybrid (Prophet + LSTM).
                </p>
                <ul className="space-y-2.5 text-xs text-slate-200 sm:text-sm">
                  {[
                    "Kiểm định cuốn chiếu Walk-Forward 3 chu kỳ độc lập (Expanding Window)",
                    "Bảng xếp hạng RMSE, MAE, MAPE và Độ chính xác chiều (DA%) đầy đủ",
                    "Tự động phát hiện vùng quá mua/quá bán RSI và giao cắt MACD",
                    "Xuất báo cáo đối chứng chuẩn học thuật định dạng PDF, CSV và Excel",
                  ].map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onNavigateTab("live")}
                  className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-sky-400 hover:underline"
                >
                  <span>Chạy Dự báo &amp; Kiểm tra Tín hiệu Live AI</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}

            {featureTab === "copilot" && (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-400">
                  <Sparkles className="h-4 w-4" />
                  Copilot giải thích trên biểu đồ
                </span>
                <h3 className="text-2xl font-extrabold text-white">
                  Hiểu ngay nguyên nhân đằng sau mỗi nhịp biến động giá.
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  Không chỉ đưa ra con số dự báo — FinQuant Copilot tổng hợp chỉ
                  báo kỹ thuật, biến vĩ mô và tin tức để giải thích rõ ràng lý do.
                </p>
                <ul className="space-y-2.5 text-xs text-slate-200 sm:text-sm">
                  {[
                    "Phân tích tự động tương quan giữa xu hướng Prophet và xung lượng LSTM",
                    "Cảnh báo độ rộng dải bất định CI 95% khi thị trường biến động mạnh",
                    "Tích hợp trực tiếp ở góc phải màn hình trên mọi tab phân tích",
                    "Lưu trữ nhật ký hội thoại và lịch sử dự báo trên Microsoft Azure SQL",
                  ].map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() =>
                    onAskCopilot(
                      `Giải thích chi tiết biểu đồ kỹ thuật và tín hiệu Hybrid AI của ${summary.ticker}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-sky-400 hover:underline"
                >
                  <span>Hỏi Copilot ngay về {summary.ticker}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          {/* Right Column (7 cols): Beam-framed Interactive Chart */}
          <div className="fireant-hero-beam lg:col-span-7">
            <div className="rounded-[17px] bg-[#0B0F15] p-4">
              {featureTab === "chart" && (
                <CandlestickTechChart
                  data={bmDetail.ohlcv}
                  isFx={isFx}
                  isDark={true}
                  indicators={techIndicators}
                />
              )}

              {featureTab === "backtest" && (
                <EquityCurveChart data={bmDetail.predictions} isDark={true} />
              )}

              {(featureTab === "forecast" ||
                featureTab === "alert" ||
                featureTab === "copilot") && (
                <ForecastChart
                  data={bmDetail.predictions}
                  isFx={isFx}
                  isDark={true}
                  visibleModels={visibleModels}
                  showCi={showCi}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 7: CHO NGƯỜI LÀM NGHỀ ("Công cụ chuyên nghiệp. Học tập. Giao dịch.")
          6-Column FireAnt Bento Grid
          ===================================================================== */}
      <section className="fade-up mx-auto max-w-6xl space-y-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
            Hệ sinh thái Định lượng
          </span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Công cụ chuyên nghiệp. Nghiên cứu. Kiểm định.
          </h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-6">
          {/* Card 1 (4 cols): Quant AI Engine */}
          <div className="flex flex-col justify-between rounded-[24px] border border-slate-200/90 bg-white/95 p-6 shadow-xl transition hover:border-sky-400/50 dark:border-white/[0.09] dark:bg-[#0F1420]/95 lg:col-span-4">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-sky-500/15 px-3 py-1 text-xs font-bold text-sky-400">
                <Cpu className="h-3.5 w-3.5" />
                <span>Quant AI · Stationary Hybrid Prophet–LSTM</span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
                Huấn luyện cuốn chiếu Zero Data Leakage &amp; Tối ưu Optuna Bayesian
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
                Tự động phân rã xu hướng vĩ mô bằng Rolling Log-Prophet, học sâu
                phần dư dừng với 7 chỉ báo kỹ thuật và mô phỏng 50 kịch bản
                Monte Carlo Dropout 95%.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 dark:border-white/[0.07]">
              <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                {benchmarks.slice(0, 3).map((b) => {
                  const hasPosRet = b.return_pct != null && b.return_pct >= 0;
                  return (
                    <span
                      key={b.folder}
                      className={`rounded-lg px-2.5 py-1 font-bold ${
                        hasPosRet
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-sky-500/15 text-sky-400"
                      }`}
                    >
                      {b.ticker}:{" "}
                      {hasPosRet && b.return_pct != null
                        ? `+${b.return_pct.toFixed(2)}%`
                        : b.mape != null
                          ? `MAPE ${b.mape.toFixed(2)}%`
                          : b.return_pct != null
                            ? `${b.return_pct.toFixed(2)}%`
                            : "—"}
                    </span>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("live")}
                className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:underline"
              >
                <span>Khởi chạy Quant AI</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Card 2 (2 cols): Cloud Data & API */}
          <div className="flex flex-col justify-between rounded-[24px] border border-slate-200/90 bg-white/95 p-6 shadow-xl transition hover:border-sky-400/50 dark:border-white/[0.09] dark:bg-[#0F1420]/95 lg:col-span-2">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-400">
                <Database className="h-3.5 w-3.5" />
                <span>Azure SQL &amp; Cloudinary</span>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Hạ tầng Đám mây 11 Bảng Chuẩn hóa
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Lưu trữ toàn bộ tài khoản, bài viết cộng đồng, phân bổ vốn, nhật
                ký kiểm định và xác thực OTP Gmail SMTP.
              </p>
            </div>
            <div className="mt-4 border-t border-slate-200/80 pt-3 font-mono text-[11px] text-emerald-400 dark:border-white/[0.07]">
              ● Đồng bộ thời gian thực 24/7
            </div>
          </div>

          {/* Card 3 (3 cols): FinQuant Academy / Học thuật */}
          <div className="flex flex-col justify-between rounded-[24px] border border-slate-200/90 bg-white/95 p-6 shadow-xl transition hover:border-sky-400/50 dark:border-white/[0.09] dark:bg-[#0F1420]/95 lg:col-span-3">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-purple-500/15 px-3 py-1 text-xs font-bold text-purple-400">
                <GraduationCap className="h-3.5 w-3.5" />
                <span>Nghiên cứu Học thuật · Ablation Study</span>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Kiểm định Walk-Forward 3 Chu kỳ &amp; Xuất Báo cáo PDF
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Đối chứng minh bạch giữa 5 mô hình với đầy đủ các thước đo
                RMSE, MAE, MAPE, DA% và Sharpe Ratio phục vụ báo cáo đồ án.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {["RMSE & MAPE", "Walk-Forward", "Optuna Tuning", "Báo cáo A4"].map(
                (t) => (
                  <span
                    key={t}
                    className="rounded-full border border-slate-200/80 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300"
                  >
                    {t}
                  </span>
                )
              )}
            </div>
          </div>

          {/* Card 4 (3 cols): Tổng quan Thực nghiệm & Tải Dữ liệu */}
          <div className=" lg:col-span-3">
            <FireAntBentoSummary
              items={benchmarks}
              selectedTicker={summary.ticker}
              predCount={bmDetail.predictions.length}
              csvUrl={bmDetail.csv_url}
              summaryXlsx={summaryXlsx}
              onSelect={(f) => onSelectFolder(f)}
            />
          </div>
        </div>

        {/* Khối Kiểm định Thống kê Diebold–Mariano & Hiệu chuẩn PICP 95% */}
        {summary.statistical_tests && (
          <div className="mt-5">
            <StatisticalValidationCard
              ticker={summary.ticker}
              isFx={isFx}
              report={summary.statistical_tests}
            />
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 8: FINAL FIREANT CTA ("Bắt đầu miễn phí. Nâng cấp khi bạn sẵn sàng.")
          ===================================================================== */}
      <section className="fade-up relative mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 px-6 py-12 text-center shadow-2xl backdrop-blur dark:border-white/[0.1] dark:bg-[#0D121D]/95 sm:px-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-64 w-[520px] -translate-x-1/2 rounded-full bg-gradient-to-r from-sky-500/20 via-cyan-400/20 to-purple-500/20 blur-3xl"
        />

        <h2 className="mx-auto max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-5xl">
          <span className="block">Bắt đầu khám phá ngay.</span>
          <span className="hero-gradient-text mt-1 block">
            Định lượng minh bạch trên một nền tảng.
          </span>
        </h2>

        <p className="mx-auto mt-4 max-w-xl text-sm text-slate-600 dark:text-slate-400 sm:text-base">
          Trải nghiệm toàn bộ sức mạnh của FinQuant Terminal, mô hình Hybrid
          Prophet–LSTM và trợ lý AI FinQuant Copilot hoàn toàn miễn phí.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab("market")}
            className="cta-white-pill fireant-cta-shine inline-flex h-12 items-center gap-2.5 rounded-full bg-slate-900 px-8 text-sm font-bold text-white shadow-xl dark:bg-white dark:text-[#090C12]"
          >
            <Monitor className="h-4 w-4" />
            Mở FinQuant Terminal
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("live")}
            className="inline-flex h-12 items-center gap-2.5 rounded-full border border-slate-300 bg-white/75 px-8 text-sm font-semibold text-slate-800 backdrop-blur transition hover:-translate-y-0.5 hover:border-sky-400 hover:bg-sky-500/10 dark:border-white/[0.15] dark:bg-[#131926]/85 dark:text-white"
          >
            <Zap className="h-4 w-4 text-sky-400" />
            Dự báo Live AI
          </button>
        </div>
      </section>
    </div>
  );
}
