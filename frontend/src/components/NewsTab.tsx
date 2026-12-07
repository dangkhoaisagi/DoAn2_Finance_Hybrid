"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Clock,
  ExternalLink,
  Globe,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { MarketStockItem } from "@/types/finance";

type NewsCat = "all" | "stocks" | "corp" | "macro" | "commodity" | "crypto";

interface NewsArticle {
  id: string;
  cat: NewsCat;
  catLabel: string;
  title: string;
  summary: string;
  time: string;
  source: string;
  url?: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  readMin: number;
  gradient: string;
  tickers: string[];
  aiBullets: string[];
  paragraphs: string[];
  isLive?: boolean;
}

const DEFAULT_FALLBACK_IMG =
  "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1000&q=80";

const INITIAL_ARTICLES: NewsArticle[] = [
  {
    id: "n1",
    cat: "stocks",
    catLabel: "Chứng khoán VN",
    title: "Dòng tiền nội và khối ngoại đồng thuận gom nhóm Ngân hàng & Công nghệ vốn hóa lớn",
    summary:
      "Thanh khoản rổ VN30 duy trì trên ngưỡng trung bình 20 phiên, dẫn dắt bởi nhóm cổ phiếu nền tảng cơ bản tốt và biên lợi nhuận ổn định.",
    time: "Vừa cập nhật",
    source: "CafeF Chứng khoán",
    url: "https://cafef.vn/thi-truong-chung-khoan.chn",
    imageUrl:
      "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1000&q=80",
    readMin: 3,
    gradient: "from-blue-600/40 via-sky-500/20 to-obsidian-950",
    tickers: ["FPT", "VCB", "TCB", "MBB"],
    aiBullets: [
      "Nhóm Ngân hàng và Công nghệ đóng góp tỷ trọng kéo tăng điểm lớn nhất lên chỉ số chung.",
      "Trên tập kiểm định định lượng, VCB.VN và FPT.VN đạt sai số MAPE thấp kèm hiệu suất Backtest vượt trội so với nắm giữ thụ động.",
      "Nhà đầu tư nên kết hợp theo dõi tỷ lệ KL/TB20 và vùng tin cậy CI 95% khi giá tiệm cận đỉnh cũ.",
    ],
    paragraphs: [
      "Phiên giao dịch ghi nhận sự lan tỏa tích cực ở nhóm cổ phiếu vốn hóa lớn, đặc biệt tại nhóm Ngân hàng thương mại đầu ngành và Công nghệ thông tin.",
      "Theo dữ liệu tổng hợp định lượng từ FinQuant PRO, các cổ phiếu có thanh khoản ổn định và cấu trúc xu hướng nằm trên đường trung bình động SMA20/EMA50 thường cho độ hội tụ cao hơn khi dự báo đa phiên bằng kiến trúc Stationary Hybrid Prophet–LSTM.",
    ],
  },
  {
    id: "n2",
    cat: "corp",
    catLabel: "Doanh nghiệp",
    title: "FPT đẩy mạnh mảng AI & Bán dẫn toàn cầu, doanh thu ký mới nước ngoài duy trì đà tăng trưởng hai chữ số",
    summary:
      "Các hợp đồng chuyển đổi số quy mô lớn tại Nhật Bản, Mỹ và châu Âu tiếp tục củng cố nền tảng tăng trưởng dài hạn cho cổ phiếu đầu ngành công nghệ.",
    time: "25 phút trước",
    source: "VnExpress Kinh doanh",
    url: "https://vnexpress.net/kinh-doanh",
    imageUrl:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=80",
    readMin: 4,
    gradient: "from-emerald-600/35 via-cyan-500/20 to-obsidian-950",
    tickers: ["FPT"],
    aiBullets: [
      "Xu hướng dài hạn bóc tách từ Log-Prophet của FPT.VN duy trì độ dốc tăng bền vững.",
      "Biến ngoại sinh NASDAQ/SP500 có tương quan hỗ trợ nhận diện sớm các nhịp điều chỉnh kỹ thuật của nhóm công nghệ.",
    ],
    paragraphs: [
      "Mảng dịch vụ công nghệ thông tin cho thị trường nước ngoài tiếp tục là động lực tăng trưởng chủ lực của CTCP FPT, với trọng tâm là các giải pháp trí tuệ nhân tạo, điện toán đám mây và phần mềm ô tô.",
    ],
  },
  {
    id: "n3",
    cat: "commodity",
    catLabel: "Hàng hóa & Vàng",
    title: "Giá Vàng thế giới (GC=F) neo cao trước biến động lợi suất trái phiếu Mỹ và nhu cầu trú ẩn",
    summary:
      "Dòng vốn phòng thủ duy trì vị thế trên thị trường kim loại quý khi giới đầu tư theo dõi sát dữ liệu lạm phát và lộ trình lãi suất của Fed.",
    time: "40 phút trước",
    source: "Thị trường Quốc tế",
    url: "https://cafef.vn/tai-chinh-quoc-te.chn",
    imageUrl:
      "https://images.unsplash.com/photo-1610375461246-83df859d849d?auto=format&fit=crop&w=1000&q=80",
    readMin: 3,
    gradient: "from-amber-500/35 via-orange-600/20 to-obsidian-950",
    tickers: ["PNJ"],
    aiBullets: [
      "Mô hình chuẩn GC=F kết hợp biến vĩ mô DXY và US10Y giúp cải thiện rõ rệt độ chính xác dự báo.",
      "Dải bất định Monte Carlo 95% mở rộng trong các ngày công bố CPI/FOMC, cảnh báo cần kiểm soát đòn bẩy.",
    ],
    paragraphs: [
      "Hợp đồng tương lai Vàng quốc tế (GC=F) tiếp tục thu hút lực cầu phòng vệ trước những biến số địa chính trị và kỳ vọng điều hành lãi suất của các ngân hàng trung ương lớn.",
    ],
  },
  {
    id: "n4",
    cat: "macro",
    catLabel: "Kinh tế Vĩ mô",
    title: "Tỷ giá EUR/USD và USD/VND ổn định, giảm áp lực chi phí tài chính cho nhóm doanh nghiệp sản xuất",
    summary:
      "Biến động ngoại hối hạ nhiệt tạo điều kiện thuận lợi cho dòng vốn đầu tư gián tiếp và hoạt động xuất nhập khẩu cuối năm.",
    time: "1 giờ trước",
    source: "Tuổi Trẻ Kinh doanh",
    url: "https://tuoitre.vn/kinh-doanh.htm",
    imageUrl:
      "https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=1000&q=80",
    readMin: 3,
    gradient: "from-indigo-600/35 via-blue-500/20 to-obsidian-950",
    tickers: ["HPG", "VNM", "GAS"],
    aiBullets: [
      "Tỷ giá ổn định hỗ trợ biên lợi nhuận gộp cho các doanh nghiệp nhập khẩu nguyên vật liệu.",
      "Cặp tỷ giá EURUSD=X trong bộ Benchmark thể hiện đặc tính hồi quy trung bình rõ nét trên khung ngày.",
    ],
    paragraphs: [
      "Thị trường ngoại hối ghi nhận biên độ dao động thu hẹp hơn so với quý trước nhờ cân đối cung cầu ngoại tệ tích cực từ thặng dư thương mại và giải ngân FDI.",
    ],
  },
  {
    id: "n5",
    cat: "crypto",
    catLabel: "Tài sản số 24/7",
    title: "Bitcoin & Ethereum giao dịch sôi động xuyên tuần: Ứng dụng lịch liên tục 24/7 trong dự báo AI",
    summary:
      "Khác với cổ phiếu nghỉ giao dịch cuối tuần, thị trường tài sản số đòi hỏi lịch dự báo liên tục (freq='D') và cập nhật động chỉ báo RSI/Bollinger.",
    time: "2 giờ trước",
    source: "Digital Assets Desk",
    url: "https://finance.yahoo.com/crypto/",
    imageUrl:
      "https://images.unsplash.com/photo-1621761191319-c6fb62004040?auto=format&fit=crop&w=1000&q=80",
    readMin: 3,
    gradient: "from-purple-600/35 via-sky-500/20 to-obsidian-950",
    tickers: ["SSI"],
    aiBullets: [
      "Động cơ Live AI tự động nhận diện hậu tố -USD (như BTC-USD, ETH-USD) để kích hoạt lịch 24/7.",
      "50 kịch bản Monte Carlo Dropout phản ánh biên độ biến động cao đặc trưng của Crypto.",
    ],
    paragraphs: [
      "Thị trường tài sản số hoạt động liên tục 365 ngày/năm không có ngày nghỉ cuối tuần, tạo ra cấu trúc mùa vụ tuần rất khác biệt so với thị trường chứng khoán truyền thống.",
    ],
  },
  {
    id: "n6",
    cat: "corp",
    catLabel: "Doanh nghiệp",
    title: "Nhóm Thép & Hạ tầng đón sóng giải ngân đầu tư công giai đoạn nước rút cuối năm",
    summary:
      "Sản lượng tiêu thụ thép xây dựng nội địa cải thiện tích cực cùng tiến độ thi công hàng loạt dự án giao thông trọng điểm.",
    time: "3 giờ trước",
    source: "CafeF Doanh nghiệp",
    url: "https://cafef.vn/doanh-nghiep.chn",
    imageUrl:
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1000&q=80",
    readMin: 3,
    gradient: "from-cyan-600/35 via-emerald-500/20 to-obsidian-950",
    tickers: ["HPG", "GAS", "PLX"],
    aiBullets: [
      "HPG dẫn đầu thanh khoản nhóm vật liệu cơ bản với hệ số khớp lệnh ổn định.",
      "Có thể kiểm tra trực tiếp quỹ đạo T+14 của HPG.VN ngay trong phân hệ Live Forecast AI.",
    ],
    paragraphs: [
      "Đẩy mạnh giải ngân vốn đầu tư công trong các tháng cuối năm đang tạo hiệu ứng lan tỏa trực tiếp tới nhu cầu tiêu thụ vật liệu xây dựng, thép, nhựa đường và năng lượng vận tải.",
    ],
  },
];

export default function NewsTab({
  marketStocks,
  onSelectStock,
  onForecastTicker,
}: {
  marketStocks: MarketStockItem[];
  onSelectStock: (stock: MarketStockItem) => void;
  onForecastTicker: (ticker: string, bmFolder?: string | null) => void;
}) {
  const [articles, setArticles] = useState<NewsArticle[]>(INITIAL_ARTICLES);
  const [updatedAt, setUpdatedAt] = useState<string>("Đang đồng bộ...");
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [cat, setCat] = useState<NewsCat>("all");
  const [search, setSearch] = useState("");
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);

  const loadLiveNews = useCallback(async (force = false) => {
    setRefreshing(true);
    try {
      const res = await fetch(force ? "/api/news?refresh=1" : "/api/news");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.articles) && data.articles.length > 0) {
          setArticles(data.articles);
          setUpdatedAt(data.updated_at || new Date().toLocaleTimeString("vi-VN"));
        }
      }
    } catch {
      // Giữ danh sách hiện có nếu mất mạng tạm thời
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLiveNews(false);
    const timer = setInterval(() => loadLiveNews(false), 60000);
    return () => clearInterval(timer);
  }, [loadLiveNews]);

  const stockByCode = useMemo(() => {
    const m = new Map<string, MarketStockItem>();
    marketStocks.forEach((s) => m.set(s.code.toUpperCase(), s));
    return m;
  }, [marketStocks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (cat !== "all" && a.cat !== cat) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q) ||
        a.tickers.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [articles, cat, search]);

  const hero = filtered[0] ?? articles[0] ?? INITIAL_ARTICLES[0];
  const rest = filtered.slice(1);

  const handleImgError = (e: React.SyntheticEvent<HTMLImageElement>, fallback?: string) => {
    const target = e.currentTarget;
    const nextSrc = fallback || DEFAULT_FALLBACK_IMG;
    if (target.src !== nextSrc) {
      target.src = nextSrc;
    }
  };

  return (
    <div className="space-y-6">
      {/* ================= THANH TRẠNG THÁI LIVE NEWS & BỘ LỌC CHUYÊN MỤC ================= */}
      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", l: "Tất cả" },
              { id: "stocks", l: "Chứng khoán VN" },
              { id: "corp", l: "Doanh nghiệp" },
              { id: "macro", l: "Kinh tế Vĩ mô" },
              { id: "commodity", l: "Hàng hóa & Vàng" },
              { id: "crypto", l: "Tài sản số" },
            ] as { id: NewsCat; l: string }[]
          ).map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                cat === c.id
                  ? "bg-[#157cff] text-white shadow-md shadow-blue-600/25"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
              }`}
            >
              {c.l}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Chỉ báo tự động cập nhật tin mới nhất */}
          <div className="hidden items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-emerald-400 sm:inline-flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span>LIVE • {updatedAt}</span>
          </div>

          <button
            type="button"
            onClick={() => loadLiveNews(true)}
            disabled={refreshing}
            title="Cập nhật tin tức thị trường mới nhất ngay lập tức"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-[#157cff] hover:text-[#2898f1] disabled:opacity-60 dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-sky-400" : ""}`} />
            <span>Làm mới</span>
          </button>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc tin theo từ khóa, mã CP..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-white"
            />
          </div>
        </div>
      </section>

      {/* ================= KHUNG ĐỌC BÀI CHI TIẾT + ẢNH BÌA + TÓM TẮT AI ================= */}
      {activeArticle && (
        <section className="bento-card fade-up overflow-hidden rounded-2xl border border-sky-400/35 bg-white shadow-2xl dark:bg-[#111622]">
          <div className="grid gap-0 lg:grid-cols-12">
            {/* Ảnh báo chí lớn bên trái */}
            <div className="relative min-h-[240px] bg-slate-900 lg:col-span-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeArticle.imageUrl || DEFAULT_FALLBACK_IMG}
                alt={activeArticle.title}
                onError={(e) => handleImgError(e, activeArticle.fallbackImageUrl)}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-white">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 font-semibold backdrop-blur">
                  <Globe className="h-3.5 w-3.5 text-sky-400" />
                  {activeArticle.source}
                </span>
                <span className="rounded-full bg-black/60 px-2.5 py-1 font-mono text-[11px] text-slate-200 backdrop-blur">
                  {activeArticle.time}
                </span>
              </div>
            </div>

            {/* Nội dung phân tích & Tóm tắt AI bên phải */}
            <div className="p-6 lg:col-span-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="rounded-full bg-[#157cff]/15 px-3 py-1 text-[11px] font-bold text-[#2898f1]">
                    {activeArticle.catLabel}
                  </span>
                  <h2 className="mt-2.5 text-lg font-extrabold leading-snug text-slate-900 dark:text-white sm:text-xl">
                    {activeArticle.title}
                  </h2>
                </div>
                <button
                  onClick={() => setActiveArticle(null)}
                  className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-400 hover:text-white dark:border-white/[0.1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Hộp Tóm tắt AI 3 ý chính */}
              <div className="mt-4 rounded-xl border border-sky-500/25 bg-sky-500/[0.07] p-4">
                <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-sky-400">
                  <Sparkles className="h-3.5 w-3.5" /> Tóm tắt nhanh bởi FinQuant AI
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeArticle.aiBullets.map((b, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 sm:text-sm">
                {activeArticle.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-white/[0.08]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400">Mã liên quan:</span>
                  {activeArticle.tickers.map((code) => {
                    const st = stockByCode.get(code);
                    return (
                      <button
                        key={code}
                        onClick={() =>
                          st ? onSelectStock(st) : onForecastTicker(`${code}.VN`, null)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold dark:border-white/[0.1] dark:bg-obsidian-950"
                      >
                        <span>{code}</span>
                        {st && (
                          <span
                            className={st.change_pct >= 0 ? "text-emerald-400" : "text-red-400"}
                          >
                            {st.change_pct >= 0 ? "+" : ""}
                            {st.change_pct.toFixed(2)}%
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeArticle.url && (
                    <a
                      href={activeArticle.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:border-sky-400 hover:text-sky-400 dark:border-white/15 dark:text-slate-200"
                    >
                      <span>Đọc bài báo gốc</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {activeArticle.tickers[0] && (
                    <button
                      onClick={() => {
                        const c0 = activeArticle.tickers[0];
                        const st = stockByCode.get(c0);
                        onForecastTicker(st ? st.ticker : `${c0}.VN`, st?.benchmark_folder);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#157cff] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#2898f1]"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Dự báo AI cho {activeArticle.tickers[0]}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================= BENTO TIÊU ĐIỂM (8 COLS BÀI CHÍNH CÓ ẢNH + 4 COLS ĐỌC NHIỀU KÈM THUMBNAIL) ================= */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div
          onClick={() => setActiveArticle(hero)}
          className="bento-card group cursor-pointer overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-8"
        >
          {/* Khung Ảnh Bìa Báo Chí Tiêu Điểm */}
          <div className="relative h-64 w-full overflow-hidden bg-slate-900 sm:h-72">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={hero.imageUrl || DEFAULT_FALLBACK_IMG}
              alt={hero.title}
              onError={(e) => handleImgError(e, hero.fallbackImageUrl)}
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <div className="
              absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/45 to-black/25
            " />

            <div className="absolute inset-0 flex flex-col justify-between p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#157cff] px-3 py-1 text-[11px] font-bold text-white shadow-lg">
                  Tiêu điểm • {hero.catLabel}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-sky-300 backdrop-blur-md">
                  <Sparkles className="h-3 w-3" /> Có Tóm tắt AI
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                <Globe className="h-3.5 w-3.5 text-sky-400" />
                <span>{hero.source}</span>
                <span>•</span>
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                <span>{hero.time}</span>
              </div>
            </div>
          </div>

          <div className="p-6">
            <h2 className="text-xl font-extrabold leading-snug text-slate-900 transition group-hover:text-[#2898f1] dark:text-white sm:text-2xl">
              {hero.title}
            </h2>
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              {hero.summary}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {hero.tickers.map((code) => {
                  const st = stockByCode.get(code);
                  return (
                    <span
                      key={code}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (st) onSelectStock(st);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold dark:border-white/[0.1] dark:bg-obsidian-950"
                    >
                      <span>{code}</span>
                      {st && (
                        <span className={st.change_pct >= 0 ? "text-emerald-400" : "text-red-400"}>
                          {st.change_pct >= 0 ? "+" : ""}
                          {st.change_pct.toFixed(2)}%
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>

              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2898f1]">
                Đọc phân tích &amp; Tóm tắt AI <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </div>

        {/* Cột Đọc nhiều nhất hôm nay (Kèm ảnh Thumbnail cho từng bài) */}
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <TrendingUp className="h-4 w-4 text-[#2898f1]" />
              Tin nóng mới cập nhật
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
              REALTIME
            </span>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {articles.slice(0, 5).map((a, idx) => (
              <button
                key={a.id}
                onClick={() => setActiveArticle(a)}
                className="group flex w-full items-start gap-3 py-3 text-left"
              >
                <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-slate-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={a.imageUrl || DEFAULT_FALLBACK_IMG}
                    alt={a.title}
                    onError={(e) => handleImgError(e, a.fallbackImageUrl)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                  <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.2 font-mono text-[9.5px] font-extrabold text-sky-400">
                    0{idx + 1}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[10.5px]">
                    <span className="truncate font-bold text-[#2898f1]">{a.catLabel}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{a.time}</span>
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-900 group-hover:text-[#2898f1] dark:text-slate-100">
                    {a.title}
                  </div>
                  <div className="mt-1 truncate text-[10px] text-slate-400">{a.source}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ================= DANH SÁCH TIN TỨC CHI TIẾT (MỖI THẺ ĐỀU CÓ ẢNH BÁO CHÍ) ================= */}
      <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {rest.map((art) => (
          <article
            key={art.id}
            onClick={() => setActiveArticle(art)}
            className="bento-card group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 dark:border-white/[0.08] dark:bg-obsidian-900/95"
          >
            <div>
              {/* Khung ảnh bìa cho từng thẻ tin tức */}
              <div className="relative h-44 w-full overflow-hidden bg-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={art.imageUrl || DEFAULT_FALLBACK_IMG}
                  alt={art.title}
                  onError={(e) => handleImgError(e, art.fallbackImageUrl)}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
                <div className="absolute left-3 right-3 top-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[10.5px] font-bold text-sky-300 backdrop-blur">
                    <Newspaper className="h-3 w-3" /> {art.catLabel}
                  </span>
                  <span className="rounded-full bg-black/65 px-2.5 py-0.5 font-mono text-[10px] text-slate-200 backdrop-blur">
                    {art.time}
                  </span>
                </div>
                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10.5px] text-slate-200">
                  <span className="truncate font-semibold">{art.source}</span>
                </div>
              </div>

              <div className="p-5 pb-3">
                <h3 className="line-clamp-2 text-sm font-extrabold leading-snug text-slate-900 transition group-hover:text-[#2898f1] dark:text-white">
                  {art.title}
                </h3>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {art.summary}
                </p>
              </div>
            </div>

            <div className="px-5 pb-4">
              <div className="flex items-center justify-between border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
                <div className="flex flex-wrap gap-1.5">
                  {art.tickers.map((code) => {
                    const st = stockByCode.get(code);
                    return (
                      <span
                        key={code}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (st) onSelectStock(st);
                        }}
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-bold text-slate-800 dark:bg-obsidian-950 dark:text-slate-200"
                      >
                        #{code}
                      </span>
                    );
                  })}
                </div>

                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400">
                  <Sparkles className="h-3 w-3" /> Tóm tắt AI
                </span>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
