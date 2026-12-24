"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart2,
  Bookmark,
  CheckCircle2,
  Database,
  Edit3,
  Flame,
  Heart,
  Loader2,
  LogIn,
  MessageSquare,
  PenSquare,
  RefreshCw,
  Reply,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  AuthUser,
  CommunityChartSnapshot,
  DbStatus,
  LiveForecastResponse,
  MarketStockItem,
} from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

type Sentiment = "bullish" | "bearish" | "neutral";

interface CommentItem {
  id: string;
  author: string;
  time: string;
  text: string;
}

interface CommunityPost {
  id: string;
  user_id?: number | null;
  author: string;
  role: string;
  verified: boolean;
  avatarBg: string;
  initials: string;
  avatarUrl?: string;
  authorRole?: string;
  time: string;
  sentiment: Sentiment;
  tickers: string[];
  title: string;
  content: string;
  aiNote?: string | null;
  chartSnapshot?: CommunityChartSnapshot | null;
  likes: number;
  liked?: boolean;
  saved?: boolean;
  comments: CommentItem[];
}

function sentimentBadge(s: Sentiment) {
  if (s === "bullish")
    return {
      label: "Tích cực",
      cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-400",
    };
  if (s === "bearish")
    return {
      label: "Thận trọng",
      cls: "border-red-500/35 bg-red-500/15 text-red-400",
    };
  return {
    label: "Trung tính",
    cls: "border-amber-500/35 bg-amber-500/15 text-amber-400",
  };
}

export default function CommunityTab({
  marketStocks,
  authUser,
  authToken,
  dbStatus,
  onDbStatusChange,
  liveResult,
  onOpenAuth,
  onSelectStock,
  onForecastTicker,
}: {
  marketStocks: MarketStockItem[];
  authUser: AuthUser | null;
  authToken: string | null;
  dbStatus: DbStatus | null;
  onDbStatusChange?: (status: DbStatus) => void;
  liveResult?: LiveForecastResponse | null;
  onOpenAuth: () => void;
  onSelectStock: (stock: MarketStockItem) => void;
  onForecastTicker: (ticker: string, bmFolder?: string | null) => void;
}) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const [localDbInfo, setLocalDbInfo] = useState<DbStatus | null>(dbStatus);

  const [feedFilter, setFeedFilter] = useState<"hot" | "latest" | "bullish" | "saved">("latest");
  const [tickerFilter, setTickerFilter] = useState<string | null>(null);

  const [composerTitle, setComposerTitle] = useState("");
  const [composerBody, setComposerBody] = useState("");
  const [composerTicker, setComposerTicker] = useState("FPT");
  const [composerSentiment, setComposerSentiment] = useState<Sentiment>("bullish");
  const [attachAiSignal, setAttachAiSignal] = useState(true);
  const [attachChart, setAttachChart] = useState(true);
  const [posting, setPosting] = useState(false);

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editSentiment, setEditSentiment] = useState<Sentiment>("bullish");

  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const authHeaders = useMemo(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) h["Authorization"] = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = authToken
        ? { Authorization: `Bearer ${authToken}` }
        : {};
      let res = await fetch("/api/community/posts", { headers });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await fetch("/api/community/posts", { headers });
      }
      if (res.ok) {
        const d = await res.json();
        setPosts(d.posts || []);
        if (d.db) setLocalDbInfo(d.db);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleDbReconnect = useCallback(async () => {
    setReconnecting(true);
    try {
      const res = await fetch("/api/db/reconnect", { method: "POST" });
      if (res.ok) {
        const st: DbStatus = await res.json();
        setLocalDbInfo(st);
        onDbStatusChange?.(st);
      }
      await loadPosts();
    } catch {
    } finally {
      setReconnecting(false);
    }
  }, [loadPosts, onDbStatusChange]);

  const stockByCode = useMemo(() => {
    const m = new Map<string, MarketStockItem>();
    marketStocks.forEach((s) => m.set(s.code.toUpperCase(), s));
    return m;
  }, [marketStocks]);

  const hotStocks = useMemo(
    () => [...marketStocks].sort((a, b) => b.value_bn - a.value_bn).slice(0, 7),
    [marketStocks]
  );

  const filteredPosts = useMemo(() => {
    let arr = [...posts];
    if (tickerFilter) arr = arr.filter((p) => p.tickers.includes(tickerFilter));
    if (feedFilter === "bullish") arr = arr.filter((p) => p.sentiment === "bullish");
    else if (feedFilter === "saved") arr = arr.filter((p) => p.saved);
    else if (feedFilter === "hot") arr.sort((a, b) => b.likes - a.likes);
    return arr;
  }, [posts, feedFilter, tickerFilter]);

  const bullishRatio = useMemo(() => {
    if (posts.length === 0) return 65;
    const bull = posts.filter((p) => p.sentiment === "bullish").length;
    return Math.round((bull / posts.length) * 100);
  }, [posts]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerBody.trim() || posting) return;
    if (!authUser) {
      onOpenAuth();
      return;
    }
    const code = composerTicker.trim().toUpperCase() || "VN30";
    const st = stockByCode.get(code);
    const autoAi =
      attachAiSignal && st
        ? `Tín hiệu nhanh ${st.code}: Giá ${fmtPrice(st.price)} (${st.change_pct >= 0 ? "+" : ""}${st.change_pct.toFixed(2)}%), RSI(14) = ${(st.rsi14 ?? 52).toFixed(1)}, KL = ${(st.vol_ratio ?? 1).toFixed(2)}x TB20.`
        : null;

    let chartSnapshot: CommunityChartSnapshot | null = null;
    if (attachChart) {
      if (liveResult && (liveResult.ticker === code || liveResult.ticker === `${code}.VN`)) {
        const pts = [liveResult.last_close, ...liveResult.forecast.map((f) => f.mean)];
        const target = pts[pts.length - 1] ?? liveResult.last_close;
        const expPct =
          ((target - liveResult.last_close) / Math.max(1e-9, liveResult.last_close)) * 100;
        chartSnapshot = {
          ticker: liveResult.ticker,
          subtitle: `Dự báo Live Prophet–LSTM T+${liveResult.horizon} phiên`,
          last_price: liveResult.last_close,
          target_price: target,
          expected_pct: Number(expPct.toFixed(2)),
          points: pts.slice(-24),
          is_forecast: true,
        };
      } else if (st && st.spark && st.spark.length >= 4) {
        chartSnapshot = {
          ticker: st.ticker,
          subtitle: `Xu hướng giá ${st.spark.length} phiên gần nhất • ${st.sector}`,
          last_price: st.spark[0],
          target_price: st.price,
          expected_pct: st.change_pct,
          points: st.spark,
          is_forecast: false,
        };
      }
    }

    setPosting(true);
    try {
      const res = await fetch("/api/community/posts", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          title: composerTitle.trim(),
          content: composerBody.trim(),
          tickers: [code],
          sentiment: composerSentiment,
          ai_note: autoAi,
          chart_snapshot: chartSnapshot,
        }),
      });
      const data = await res.json();
      if (res.ok && data.post) {
        setPosts((prev) => [data.post, ...prev]);
        setComposerTitle("");
        setComposerBody("");
      }
    } finally {
      setPosting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (!authUser) {
      onOpenAuth();
      return;
    }
    try {
      const res = await fetch(`/api/community/posts/${postId}/like`, {
        method: "POST",
        headers: authHeaders,
      });
      if (res.ok) {
        const d = await res.json();
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, likes: d.likes, liked: d.liked } : p))
        );
      }
    } catch {}
  };

  const handleToggleSave = async (postId: string) => {
    if (!authUser) {
      onOpenAuth();
      return;
    }
    const res = await fetch(`/api/community/posts/${postId}/bookmark`, {
      method: "POST",
      headers: authHeaders,
    });
    if (res.ok) {
      const d = await res.json();
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, saved: d.saved } : p)));
    }
  };

  const handleSaveEdit = async (postId: string) => {
    if (!editBody.trim()) return;
    const res = await fetch(`/api/community/posts/${postId}`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        title: editTitle.trim(),
        content: editBody.trim(),
        sentiment: editSentiment,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                title: d.post.title,
                content: d.post.content,
                sentiment: d.post.sentiment,
              }
            : p
        )
      );
      setEditingPostId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    const res = await fetch(`/api/community/posts/${postId}`, {
      method: "DELETE",
      headers: authHeaders,
    });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  };

  const submitComment = async (postId: string) => {
    const txt = (commentDrafts[postId] || "").trim();
    if (!txt) return;
    if (!authUser) {
      onOpenAuth();
      return;
    }
    const res = await fetch(`/api/community/posts/${postId}/comments`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ content: txt }),
    });
    if (res.ok) {
      const d = await res.json();
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: [...p.comments, d.comment] } : p
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
    }
  };

  const activeDb = localDbInfo || dbStatus;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      {/* ================= CỘT TRÁI (3 COLS) ================= */}
      <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-3">
        {/* Thẻ Trạng thái Kết nối SQL Server */}
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
          <div className="flex items-center justify-between">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                activeDb?.is_sqlserver ? "text-emerald-500" : "text-amber-500"
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {activeDb?.is_sqlserver ? "SQL Server Live" : "CSDL Nội bộ (Dự phòng)"}
            </span>
            <button
              onClick={activeDb?.is_sqlserver ? loadPosts : handleDbReconnect}
              disabled={reconnecting}
              title={activeDb?.is_sqlserver ? "Tải lại từ Database" : "Thử đánh thức & kết nối lại Azure SQL"}
              className="text-slate-400 hover:text-sky-400 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading || reconnecting ? "animate-spin" : ""}`} />
            </button>
          </div>
          <div className="mt-1 font-mono text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {reconnecting
              ? "Đang đánh thức & kết nối lại Azure SQL (tối đa ~60 giây)..."
              : activeDb?.label || "Azure SQL • Finance_Hybrid_DB"}
          </div>
          {!activeDb?.is_sqlserver && (
            <button
              type="button"
              onClick={handleDbReconnect}
              disabled={reconnecting}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold text-amber-600 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-amber-400"
            >
              <RefreshCw className={`h-3 w-3 ${reconnecting ? "animate-spin" : ""}`} />
              <span>{reconnecting ? "Đang kết nối lại..." : "Kết nối lại SQL Server"}</span>
            </button>
          )}
        </div>

        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Khám phá Luồng
            </span>
            {tickerFilter && (
              <button
                onClick={() => setTickerFilter(null)}
                className="text-[11px] font-semibold text-sky-400 hover:underline"
              >
                Bỏ lọc #{tickerFilter}
              </button>
            )}
          </div>

          <div className="space-y-1 text-xs font-semibold">
            {(
              [
                { id: "latest", label: "⚡ Mới đăng gần đây" },
                { id: "hot", label: "🔥 Thảo luận sôi nổi nhất" },
                { id: "bullish", label: "🟢 Góc nhìn Tích cực" },
                { id: "saved", label: "🔖 Bài viết đã lưu" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setFeedFilter(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                  feedFilter === item.id
                    ? "bg-[#157cff]/15 font-bold text-[#2898f1]"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.04]"
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              Mã được bàn nhiều
            </span>
            <span className="text-[10.5px] text-slate-400">Hôm nay</span>
          </div>

          <div className="space-y-2.5">
            {hotStocks.map((s, idx) => {
              const maxV = hotStocks[0]?.value_bn || 1;
              const active = tickerFilter === s.code;
              return (
                <div key={s.code} className="flex items-center gap-2 text-xs">
                  <span className="w-4 font-mono text-[11px] text-slate-400">{idx + 1}</span>
                  <button
                    onClick={() => setTickerFilter(active ? null : s.code)}
                    className={`w-11 text-left font-mono font-bold hover:text-sky-400 ${
                      active ? "text-sky-400 underline" : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {s.code}
                  </button>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.07]">
                    <div
                      className={`prog-grow h-full rounded-full ${
                        idx === 0
                          ? "bg-gradient-to-r from-orange-500 to-amber-400"
                          : "bg-gradient-to-r from-[#157cff] to-sky-400"
                      }`}
                      style={{ width: `${Math.max(20, (s.value_bn / maxV) * 100)}%` }}
                    />
                  </div>
                  <button
                    onClick={() => onSelectStock(s)}
                    className={`w-14 text-right font-mono text-[11px] font-bold ${
                      s.change_pct > 0.03
                        ? "text-[#0B9E5E] dark:text-[#10B981]"
                        : s.change_pct < -0.03
                          ? "text-red-400"
                          : "text-amber-400"
                    }`}
                  >
                    {s.change_pct >= 0 ? "+" : ""}
                    {s.change_pct.toFixed(2)}%
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* ================= CỘT GIỮA (6 COLS): ĐĂNG BÀI & LUỒNG BÀI VIẾT TỪ SQL SERVER ================= */}
      <div className="space-y-4 lg:col-span-6">
        <form
          onSubmit={handlePublish}
          className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <PenSquare className="h-4 w-4 text-[#2898f1]" />
              {authUser
                ? `Đăng bài với tên: ${authUser.display_name}`
                : "Chia sẻ góc nhìn & ý tưởng định lượng"}
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              {(
                [
                  { id: "bullish", l: "Tích cực" },
                  { id: "neutral", l: "Trung tính" },
                  { id: "bearish", l: "Thận trọng" },
                ] as { id: Sentiment; l: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setComposerSentiment(s.id)}
                  className={`rounded-full border px-2.5 py-0.5 font-bold transition ${
                    composerSentiment === s.id
                      ? sentimentBadge(s.id).cls
                      : "border-slate-200 text-slate-400 dark:border-white/[0.1]"
                  }`}
                >
                  {s.l}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={composerTitle}
              onChange={(e) => setComposerTitle(e.target.value)}
              placeholder="Tiêu đề nhận định (tùy chọn)..."
              className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white sm:col-span-3"
            />
            <select
              value={composerTicker}
              onChange={(e) => setComposerTicker(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-bold text-slate-900 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
            >
              {(marketStocks.length > 0
                ? marketStocks.map((s) => s.code)
                : ["FPT", "VCB", "HPG", "VNM"]
              ).map((c) => (
                <option key={c} value={c}>
                  #{c}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={3}
            value={composerBody}
            onChange={(e) => setComposerBody(e.target.value)}
            placeholder={
              authUser
                ? "Nhập phân tích của bạn (sẽ lưu trực tiếp vào bảng dbo.CommunityPosts trong SQL Server)..."
                : "Đăng nhập thành viên để lưu bài thảo luận & bình luận vào SQL Server..."
            }
            className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
          />

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={attachAiSignal}
                  onChange={(e) => setAttachAiSignal(e.target.checked)}
                  className="accent-[#157cff]"
                />
                <span>Đính kèm chỉ số kỹ thuật #{composerTicker}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-sky-500 dark:text-sky-400">
                <input
                  type="checkbox"
                  checked={attachChart}
                  onChange={(e) => setAttachChart(e.target.checked)}
                  className="accent-[#157cff]"
                />
                <BarChart2 className="h-3.5 w-3.5" />
                <span>Đính kèm Snapshot Biểu đồ AI</span>
              </label>
            </div>

            {authUser ? (
              <button
                type="submit"
                disabled={!composerBody.trim() || posting}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#157cff] px-4 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:bg-[#2898f1] disabled:opacity-50"
              >
                {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>Đăng lên SQL Server</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#157cff] px-4 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:bg-[#2898f1]"
              >
                <LogIn className="h-3.5 w-3.5" /> Đăng nhập để Đăng bài
              </button>
            )}
          </div>
        </form>

        {loading ? (
          <div className="flex h-48 items-center justify-center rounded-2xl border border-white/[0.08] bg-obsidian-900/80 text-xs text-slate-400">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
            Đang tải bài viết từ SQL Server...
          </div>
        ) : (
          filteredPosts.map((post) => {
            const badge = sentimentBadge(post.sentiment);
            const showCm = openComments[post.id] ?? post.comments.length > 0;
            return (
              <article
                key={post.id}
                className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {post.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.avatarUrl}
                        alt={post.author}
                        className="h-10 w-10 shrink-0 rounded-full border border-white/15 object-cover"
                      />
                    ) : (
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${post.avatarBg} font-mono text-xs font-extrabold text-white`}
                      >
                        {post.initials}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                        <span>{post.author}</span>
                        {post.verified && <CheckCircle2 className="h-3.5 w-3.5 text-[#2898f1]" />}
                        {post.authorRole === "admin" && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold text-amber-300">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {post.role} • {post.time}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {authUser && (post.user_id === authUser.id || authUser.is_admin) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPostId(post.id);
                            setEditTitle(post.title);
                            setEditBody(post.content);
                            setEditSentiment(post.sentiment);
                          }}
                          title="Chỉnh sửa bài viết"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-500/15 hover:text-sky-400"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          title="Xóa bài viết khỏi Azure SQL"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                </div>

                {editingPostId === post.id ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-sky-500/35 bg-slate-50 p-3 dark:bg-obsidian-950">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-sky-400">
                        Chỉnh sửa bài viết trên Azure SQL
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingPostId(null)}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-white"
                    />
                    <textarea
                      rows={3}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-white"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex gap-1.5 text-[11px]">
                        {(["bullish", "neutral", "bearish"] as Sentiment[]).map((stKey) => (
                          <button
                            key={stKey}
                            type="button"
                            onClick={() => setEditSentiment(stKey)}
                            className={`rounded-full border px-2 py-0.5 font-bold ${
                              editSentiment === stKey
                                ? sentimentBadge(stKey).cls
                                : "border-white/10 text-slate-400"
                            }`}
                          >
                            {sentimentBadge(stKey).label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(post.id)}
                        className="rounded-lg bg-[#157cff] px-3 py-1 text-xs font-bold text-white hover:bg-[#2898f1]"
                      >
                        Lưu thay đổi
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                      {post.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {post.content}
                    </p>
                  </>
                )}

                {post.chartSnapshot && post.chartSnapshot.points?.length >= 2 && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/90 p-3 dark:border-white/[0.08] dark:bg-[#0B0F18]">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <div>
                        <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                          📊 {post.chartSnapshot.ticker}
                        </span>{" "}
                        <span className="text-slate-400">• {post.chartSnapshot.subtitle}</span>
                      </div>
                      <span
                        className={`font-mono font-bold ${
                          post.chartSnapshot.expected_pct >= 0
                            ? "text-emerald-400"
                            : "text-red-400"
                        }`}
                      >
                        {fmtPrice(
                          post.chartSnapshot.target_price,
                          post.chartSnapshot.target_price < 10
                        )}{" "}
                        ({post.chartSnapshot.expected_pct >= 0 ? "+" : ""}
                        {post.chartSnapshot.expected_pct.toFixed(2)}%)
                      </span>
                    </div>
                    {(() => {
                      const vals = post.chartSnapshot!.points;
                      const mn = Math.min(...vals);
                      const mx = Math.max(...vals);
                      const sp = mx - mn || 1;
                      const w = 440;
                      const h = 68;
                      const dPath = vals
                        .map(
                          (v, i) =>
                            `${i === 0 ? "M" : "L"} ${((i / (vals.length - 1)) * w).toFixed(1)} ${(
                              h -
                              6 -
                              ((v - mn) / sp) * (h - 12)
                            ).toFixed(1)}`
                        )
                        .join(" ");
                      const up = post.chartSnapshot!.expected_pct >= 0;
                      const col = post.chartSnapshot!.is_forecast
                        ? "#F43F5E"
                        : up
                          ? "#10B981"
                          : "#EF4444";
                      return (
                        <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-full overflow-visible">
                          <path
                            d={dPath}
                            fill="none"
                            stroke={col}
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      );
                    })()}
                  </div>
                )}

                {post.aiNote && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.06] px-3 py-2 text-[11.5px] text-sky-600 dark:text-sky-300">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{post.aiNote}</span>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {post.tickers.map((code) => {
                    const st = stockByCode.get(code);
                    return (
                      <div
                        key={code}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-white/[0.08] dark:bg-obsidian-950"
                      >
                        <button
                          onClick={() => (st ? onSelectStock(st) : onForecastTicker(`${code}.VN`, null))}
                          className="font-mono font-bold text-slate-900 hover:text-sky-400 dark:text-white"
                        >
                          #{code}
                        </button>
                        {st && (
                          <>
                            <span className="font-mono text-[11px] text-slate-400">
                              {fmtPrice(st.price)}
                            </span>
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                st.change_pct >= 0 ? "text-emerald-400" : "text-red-400"
                              }`}
                            >
                              {st.change_pct >= 0 ? "+" : ""}
                              {st.change_pct.toFixed(2)}%
                            </span>
                            <button
                              onClick={() => onForecastTicker(st.ticker, st.benchmark_folder)}
                              title="Chạy Dự báo AI"
                              className="text-sky-400 hover:text-sky-300"
                            >
                              <Zap className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                  <div className="flex items-center gap-5">
                    <button
                      onClick={() => handleToggleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 font-semibold transition hover:text-rose-400 ${
                        post.liked ? "text-rose-500" : ""
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${post.liked ? "fill-rose-500" : ""}`} />
                      <span>{post.likes} Thích</span>
                    </button>
                    <button
                      onClick={() =>
                        setOpenComments((prev) => ({ ...prev, [post.id]: !showCm }))
                      }
                      className="inline-flex items-center gap-1.5 font-semibold transition hover:text-sky-400"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>{post.comments.length} Bình luận</span>
                    </button>
                  </div>

                  <button
                    onClick={() => handleToggleSave(post.id)}
                    className={`inline-flex items-center gap-1 font-semibold transition hover:text-amber-400 ${
                      post.saved ? "text-amber-400" : ""
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${post.saved ? "fill-amber-400" : ""}`} />
                    <span>{post.saved ? "Đã lưu" : "Lưu"}</span>
                  </button>
                </div>

                {showCm && (
                  <div className="mt-3 space-y-2 rounded-xl bg-slate-50/80 p-3 dark:bg-obsidian-950/70">
                    {post.comments.map((cm) => (
                      <div key={cm.id} className="group flex items-start justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">{cm.author}</span>{" "}
                          <span className="text-[10.5px] text-slate-400">• {cm.time}</span>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">{cm.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: `@${cm.author} `,
                            }))
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-slate-400 hover:bg-white/10 hover:text-sky-400"
                          title="Trả lời thành viên này"
                        >
                          <Reply className="h-3 w-3" /> Trả lời
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={commentDrafts[post.id] || ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            submitComment(post.id);
                          }
                        }}
                        placeholder={
                          authUser
                            ? "Viết bình luận phản hồi (lưu vào SQL Server)..."
                            : "Đăng nhập để gửi bình luận..."
                        }
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => submitComment(post.id)}
                        className="rounded-lg bg-[#157cff] px-3 text-xs font-bold text-white hover:bg-[#2898f1]"
                      >
                        Gửi
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* ================= CỘT PHẢI (3 COLS) ================= */}
      <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-3">
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Tâm lý Cộng đồng hôm nay
            </span>
            <span className="font-mono text-xs font-bold text-emerald-400">
              {bullishRatio}% Tích cực
            </span>
          </div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
            <div style={{ width: `${bullishRatio}%` }} className="bg-emerald-500 transition-all" />
            <div className="flex-1 bg-red-500" />
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] text-slate-400">
            <span>Lạc quan ({bullishRatio}%)</span>
            <span>Thận trọng ({100 - bullishRatio}%)</span>
          </div>
        </div>

        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
            <TrendingUp className="h-3.5 w-3.5 text-[#2898f1]" />
            Kiểm chứng Ý tưởng bằng AI
          </div>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Đối chiếu nhận định cộng đồng với quỹ đạo dự báo <b>Stationary Hybrid Prophet–LSTM</b>{" "}
            và dải rủi ro <b>Monte Carlo 95%</b>.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              { lbl: "VCB.VN", bm: "VCB_VN" },
              { lbl: "FPT.VN", bm: "FPT_VN" },
              { lbl: "GC=F (Vàng)", bm: "GC_F" },
              { lbl: "EURUSD=X", bm: "EURUSD_X" },
              { lbl: "HPG.VN", bm: null },
              { lbl: "BTC-USD", bm: null },
            ].map((it) => (
              <button
                key={it.lbl}
                onClick={() => onForecastTicker(it.lbl.split(" ")[0], it.bm)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700 transition hover:border-[#157cff] hover:text-[#2898f1] dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-slate-200"
              >
                {it.lbl}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
