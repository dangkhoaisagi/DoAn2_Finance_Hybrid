"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bot, Download, Loader2, RotateCcw, Send, Sparkles, User } from "lucide-react";
import {
  BenchmarkDetailResponse,
  BenchmarkItem,
  ChatMessage,
  LiveForecastResponse,
} from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";
import { FINANCE_ONLY_REFUSAL_TEXT, isFinanceTopicClient } from "@/lib/copilotScope";

const QUICK_PROMPTS = [
  "So sánh độ chính xác các mô hình",
  "Phân tích lợi nhuận và rủi ro Backtest",
  "Nhận xét xu hướng RSI và MACD",
  "So sánh chéo cả 4 tài sản chuẩn",
  "Giải thích dải tin cậy CI 95% & Monte Carlo",
  "Đánh giá kết quả Live Forecast hiện tại",
];

function buildLocalAnswer(
  question: string,
  bmDetail: BenchmarkDetailResponse,
  benchmarks: BenchmarkItem[],
  liveResult: LiveForecastResponse | null,
  isFx: boolean
): string {
  if (!isFinanceTopicClient(question)) {
    return FINANCE_ONLY_REFUSAL_TEXT;
  }
  const q = question.toLowerCase();
  const { summary } = bmDetail;
  const mHyb = summary.final_test_metrics["Hybrid + Vĩ mô (Full)"];
  const mPro = summary.final_test_metrics["Prophet (Đơn lẻ)"];
  const mLstm = summary.final_test_metrics["LSTM (Đơn lẻ)"];
  const mTech = summary.final_test_metrics["Hybrid (Thuần kỹ thuật)"];
  const mNaive = summary.final_test_metrics["Naive Baseline"];
  const btHyb = summary.backtest.hybrid;
  const btBh = summary.backtest.buy_and_hold;
  const lastCandle = bmDetail.ohlcv[bmDetail.ohlcv.length - 1];

  if (q.includes("live") || q.includes("trực tuyến")) {
    if (!liveResult) {
      return `Hiện chưa có phiên **Live Forecast** nào được chạy trong phiên làm việc này.\n\nBạn hãy chuyển sang tab **Live AI**, chọn mã (ví dụ \`VNM.VN\`, \`AAPL\`, \`BTC-USD\`) và bấm **Chạy Dự Báo Live AI**, sau đó quay lại đây để tôi phân tích quỹ đạo T+N và độ rộng dải rủi ro.`;
    }
    const sm = liveResult.last_close < 10;
    const end = liveResult.forecast[liveResult.forecast.length - 1];
    const pct = ((end.mean - liveResult.last_close) / (liveResult.last_close + 1e-9)) * 100;
    const spreadPct = ((end.ci_upper - end.ci_lower) / (end.mean + 1e-9)) * 100;
    return [
      `### Phân tích Live Forecast — ${liveResult.ticker} (${liveResult.horizon} phiên tới)`,
      `- **Giá hiện tại (${liveResult.last_date})**: \`${fmtPrice(liveResult.last_close, sm)}\` → **Kỳ vọng T+${liveResult.horizon} (${end.display_date})**: \`${fmtPrice(end.mean, sm)}\` (**${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%**).`,
      `- **Dải bất định CI 95% tại T+${liveResult.horizon}**: từ \`${fmtPrice(end.ci_lower, sm)}\` đến \`${fmtPrice(end.ci_upper, sm)}\` (độ rộng ~**${spreadPct.toFixed(1)}%** quanh giá kỳ vọng).`,
      `- **Độ tin cậy tập Test 20%**: RMSE = \`${fmtPrice(liveResult.metrics.RMSE, sm)}\`, MAPE = **${liveResult.metrics.MAPE.toFixed(2)}%**, DA = **${liveResult.metrics.DA.toFixed(2)}%**.`,
      `\n*Lưu ý: Đây là kết quả mô phỏng định lượng tham khảo, không phải khuyến nghị đầu tư.*`,
    ].join("\n");
  }

  if (q.includes("4 tài sản") || q.includes("4 mã") || q.includes("so sánh chéo")) {
    if (benchmarks.length === 0) return "Chưa nạp đủ danh sách 4 tài sản chuẩn.";
    const lines = benchmarks.map((b) => {
      const fx = b.folder === "EURUSD_X";
      const alpha =
        b.return_pct != null && b.bh_return_pct != null
          ? `${b.return_pct - b.bh_return_pct >= 0 ? "+" : ""}${(b.return_pct - b.bh_return_pct).toFixed(2)}%`
          : "—";
      return `- **${b.ticker}** (${b.category}): RMSE \`${fmtPrice(b.rmse, fx)}\` | MAPE **${b.mape?.toFixed(2)}%** | DA **${b.da?.toFixed(2)}%** | Lợi nhuận **${b.return_pct?.toFixed(2)}%** (Alpha vs B&H: **${alpha}**, Sharpe **${b.sharpe?.toFixed(2) ?? "—"}**)`;
    });
    const bestMape = [...benchmarks].sort((a, b) => (a.mape ?? 999) - (b.mape ?? 999))[0];
    const bestSh = [...benchmarks].sort((a, b) => (b.sharpe ?? -99) - (a.sharpe ?? -99))[0];
    return [
      `### So sánh chéo 4 Tài sản Chuẩn (Hybrid + Vĩ mô)`,
      ...lines,
      `\n**Nhận định nổi bật:** \`${bestMape?.ticker}\` có sai số phần trăm thấp nhất (**MAPE ${bestMape?.mape?.toFixed(2)}%**), trong khi \`${bestSh?.ticker}\` dẫn đầu hiệu quả rủi ro (**Sharpe ${bestSh?.sharpe?.toFixed(2)}**).`,
    ].join("\n");
  }

  if (q.includes("monte carlo") || q.includes("ci 95") || q.includes("bất định")) {
    const lastPred = bmDetail.predictions[bmDetail.predictions.length - 1];
    const width =
      lastPred?.ci_upper != null && lastPred?.ci_lower != null && lastPred?.actual
        ? (((lastPred.ci_upper - lastPred.ci_lower) / lastPred.actual) * 100).toFixed(2)
        : "—";
    return [
      `### Giải thích Dải Tin cậy 95% (MC Dropout) — ${summary.ticker}`,
      `- **Cách hoạt động**: Khi dự báo, lớp Dropout (tỷ lệ \`${summary.best_params.dropout.toFixed(3)}\` tối ưu bởi Optuna) vẫn được giữ bật qua **50 lần chạy ngẫu nhiên**, kết hợp nhiễu phần dư nội tại (aleatoric std).`,
      `- **Biên độ gần nhất (${lastPred?.date})**: \`${fmtPrice(lastPred?.ci_lower, isFx)}\` – \`${fmtPrice(lastPred?.ci_upper, isFx)}\` (độ rộng tương đối ~**${width}%**).`,
      `- **Ý nghĩa quản trị rủi ro**: Dải CI hẹp thể hiện mô hình đồng thuận cao; khi dải mở rộng sang các phiên xa hơn (T+14, T+30), độ bất định thị trường tăng lên và nhà đầu tư cần giảm quy mô vị thế tương ứng.`,
    ].join("\n");
  }

  if (q.includes("backtest") || q.includes("lợi nhuận") || q.includes("rủi ro") || q.includes("sharpe")) {
    const retDiff = btHyb["Total_Return_%"] - btBh["Total_Return_%"];
    const ddDiff = btHyb["Max_Drawdown_%"] - btBh["Max_Drawdown_%"];
    return [
      `### Đánh giá Backtest & Rủi ro — ${summary.ticker}`,
      `- **Hybrid + Vĩ mô**: Tổng lợi nhuận **${btHyb["Total_Return_%"].toFixed(2)}%** | Sharpe **${btHyb.Sharpe_Ratio.toFixed(2)}** | Max Drawdown **${btHyb["Max_Drawdown_%"].toFixed(2)}%**.`,
      `- **Buy & Hold**: Tổng lợi nhuận **${btBh["Total_Return_%"].toFixed(2)}%** | Sharpe **${btBh.Sharpe_Ratio.toFixed(2)}** | Max Drawdown **${btBh["Max_Drawdown_%"].toFixed(2)}%**.`,
      `- **Chênh lệch (Alpha)**: **${retDiff >= 0 ? "+" : ""}${retDiff.toFixed(2)}%** lợi nhuận và cải thiện **${ddDiff >= 0 ? "+" : ""}${ddDiff.toFixed(2)}%** mức sụt giảm tối đa.`,
      `\nBạn có thể dùng tab **Live AI** để huấn luyện trực tuyến hoặc sang **Phân bổ vốn** để tối ưu tỷ trọng danh mục.`,
    ].join("\n");
  }

  if (q.includes("kỹ thuật") || q.includes("rsi") || q.includes("macd") || q.includes("nến")) {
    const c = lastCandle?.close ?? 0;
    const s20 = lastCandle?.sma20 ?? 0;
    const e50 = lastCandle?.ema50 ?? 0;
    const rsi = lastCandle?.rsi14 ?? 50;
    const macd = lastCandle?.macd ?? 0;
    const zone = rsi > 70 ? "Quá mua (>70)" : rsi < 30 ? "Quá bán (<30)" : "Trung tính ổn định (30–70)";
    return [
      `### Phân tích Kỹ thuật phiên cuối (${lastCandle?.date}) — ${summary.ticker}`,
      `- **Giá đóng cửa**: \`${fmtPrice(c, isFx)}\` (${c >= s20 ? "trên" : "dưới"} SMA 20 \`${fmtPrice(s20, isFx)}\`, ${c >= e50 ? "trên" : "dưới"} EMA 50 \`${fmtPrice(e50, isFx)}\`).`,
      `- **RSI (14)**: **${rsi.toFixed(2)}** — trạng thái *${zone}*.`,
      `- **MACD**: \`${fmtPrice(macd, isFx)}\` (${macd >= 0 ? "động lượng dương" : "động lượng âm"}).`,
      `- **Biến vĩ mô kết hợp**: ${summary.macro_features.join(", ")}.`,
    ].join("\n");
  }

  const impPro = ((mPro.RMSE - mHyb.RMSE) / (mPro.RMSE + 1e-9)) * 100;
  const impLstm = ((mLstm.RMSE - mHyb.RMSE) / (mLstm.RMSE + 1e-9)) * 100;
  return [
    `### Đối chiếu Độ chính xác các Mô hình — ${summary.ticker}`,
    `- **Hybrid + Vĩ mô (Full)**: RMSE \`${fmtPrice(mHyb.RMSE, isFx)}\` | MAE \`${fmtPrice(mHyb.MAE, isFx)}\` | MAPE **${mHyb.MAPE.toFixed(2)}%** | DA **${(mHyb.DA ?? 0).toFixed(2)}%**.`,
    `- **Hybrid (Thuần kỹ thuật)**: RMSE \`${fmtPrice(mTech.RMSE, isFx)}\` | MAPE **${mTech.MAPE.toFixed(2)}%**.`,
    `- **Prophet (Đơn lẻ)**: RMSE \`${fmtPrice(mPro.RMSE, isFx)}\` | **LSTM (Đơn lẻ)**: RMSE \`${fmtPrice(mLstm.RMSE, isFx)}\` | **Naive**: RMSE \`${fmtPrice(mNaive.RMSE, isFx)}\`.`,
    `\n**Kết luận**: Kiến trúc Stationary Hybrid + Vĩ mô giảm **${impPro.toFixed(1)}%** sai số RMSE so với Prophet và **${impLstm.toFixed(1)}%** so với LSTM đơn lẻ.`,
  ].join("\n");
}

function buildContextString(
  bmDetail: BenchmarkDetailResponse,
  benchmarks: BenchmarkItem[],
  liveResult: LiveForecastResponse | null
) {
  const { summary } = bmDetail;
  const lastCandle = bmDetail.ohlcv[bmDetail.ohlcv.length - 1];
  return JSON.stringify(
    {
      active_asset: summary.ticker,
      category: bmDetail.meta.category,
      macro_features: summary.macro_features,
      metrics: summary.final_test_metrics,
      backtest: summary.backtest,
      best_params: summary.best_params,
      last_candle: lastCandle,
      all_4_benchmarks: benchmarks.map((b) => ({
        ticker: b.ticker,
        rmse: b.rmse,
        mape: b.mape,
        da: b.da,
        return_pct: b.return_pct,
        sharpe: b.sharpe,
        max_dd: b.max_dd,
        bh_return_pct: b.bh_return_pct,
      })),
      live_forecast: liveResult
        ? {
            ticker: liveResult.ticker,
            last_close: liveResult.last_close,
            horizon: liveResult.horizon,
            metrics: liveResult.metrics,
            end_forecast: liveResult.forecast[liveResult.forecast.length - 1],
          }
        : null,
    },
    null,
    2
  );
}

/** Hiển thị văn bản Markdown đơn giản (tiêu đề ###, in đậm **, code `) */
function SimpleMarkdown({ text }: { text: string }) {
  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((p, i) => {
      if (p.startsWith("**") && p.endsWith("**"))
        return <strong key={i} className="font-bold text-slate-900 dark:text-white">{p.slice(2, -2)}</strong>;
      if (p.startsWith("`") && p.endsWith("`"))
        return (
          <code key={i} className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11.5px] dark:bg-obsidian-800">
            {p.slice(1, -1)}
          </code>
        );
      return <React.Fragment key={i}>{p}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {text.split("\n").map((line, idx) => {
        const t = line.trim();
        if (!t) return <div key={idx} className="h-1" />;
        if (t.startsWith("### "))
          return (
            <div key={idx} className="font-bold text-rose-600 dark:text-rose-400">
              {t.slice(4)}
            </div>
          );
        if (t.startsWith("- "))
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
              <span>{renderInline(t.slice(2))}</span>
            </div>
          );
        return <p key={idx}>{renderInline(t)}</p>;
      })}
    </div>
  );
}

export default function CopilotTab({
  bmDetail,
  benchmarks,
  liveResult,
  isFx,
}: {
  bmDetail: BenchmarkDetailResponse;
  benchmarks: BenchmarkItem[];
  liveResult: LiveForecastResponse | null;
  isFx: boolean;
}) {
  const { summary } = bmDetail;
  const [geminiReady, setGeminiReady] = useState<boolean>(false);
  const [geminiModel, setGeminiModel] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      role: "assistant",
      source: "local",
      content: buildLocalAnswer("so sánh độ chính xác", bmDetail, benchmarks, liveResult, isFx),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/copilot/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setGeminiReady(Boolean(d.gemini));
          setGeminiModel(d.model ?? null);
        }
      })
      .catch(() => {});
  }, []);

  // Cập nhật lời chào khi đổi mã chuẩn
  const tickerRef = useRef(summary.ticker);
  useEffect(() => {
    if (tickerRef.current !== summary.ticker) {
      tickerRef.current = summary.ticker;
      setMessages([
        {
          role: "assistant",
          source: "local",
          content: buildLocalAnswer("so sánh độ chính xác", bmDetail, benchmarks, liveResult, isFx),
        },
      ]);
    }
  }, [summary.ticker, bmDetail, benchmarks, liveResult, isFx]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const sendQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || sending) return;
    const nextHist: ChatMessage[] = [...messages, { role: "user", content: q }];
    setMessages(nextHist);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          context: buildContextString(bmDetail, benchmarks, liveResult),
          history: nextHist.slice(-8),
        }),
      });
      const data = await res.json();
      if (res.ok && data?.answer) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.answer, source: data.mode === "gemini" ? "gemini" : "local" },
        ]);
        return;
      }
      const local = buildLocalAnswer(q, bmDetail, benchmarks, liveResult, isFx);
      setMessages((prev) => [...prev, { role: "assistant", content: local, source: "local" }]);
    } catch {
      const local = buildLocalAnswer(q, bmDetail, benchmarks, liveResult, isFx);
      setMessages((prev) => [...prev, { role: "assistant", content: local, source: "local" }]);
    } finally {
      setSending(false);
    }
  };

  const resetChat = () => {
    setMessages([
      {
        role: "assistant",
        source: "local",
        content: buildLocalAnswer("so sánh độ chính xác", bmDetail, benchmarks, liveResult, isFx),
      },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="luxury-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-md shadow-rose-600/25">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  FinQuant AI Copilot — {summary.ticker}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                    geminiReady
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  {geminiReady ? `Gemini (${geminiModel})` : "Động cơ Định lượng Nội bộ"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hội thoại nhiều lượt dựa trên số liệu thực của {summary.ticker}, 4 tài sản chuẩn
                {liveResult ? ` và Live AI (${liveResult.ticker})` : ""}
              </p>
            </div>
          </div>

          <button
            onClick={resetChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-rose-500 hover:text-rose-600 dark:border-white/[0.12] dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Làm mới hội thoại
          </button>
        </div>

        {/* Gợi ý nhanh */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => sendQuestion(p)}
              disabled={sending}
              className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-rose-500 hover:bg-rose-500/10 hover:text-rose-600 dark:border-white/[0.08] dark:bg-obsidian-800 dark:text-slate-300 dark:hover:text-rose-400"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Khung lịch sử hội thoại */}
        <div
          ref={scrollRef}
          className="max-h-[420px] space-y-3 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.06] dark:bg-obsidian-950/70"
        >
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {m.role === "assistant" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  m.role === "user"
                    ? "bg-gradient-to-r from-rose-600 to-red-600 text-sm font-medium text-white shadow-md shadow-rose-600/20"
                    : "border border-slate-200/90 bg-white text-slate-700 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900 dark:text-slate-200"
                }`}
              >
                {m.role === "user" ? m.content : <SimpleMarkdown text={m.content} />}
              </div>
              {m.role === "user" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tổng hợp phân tích...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Đặt câu hỏi về mô hình, Backtest, RSI/MACD, so sánh 4 tài sản, hoặc Live Forecast..."
            className="h-10 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-white/[0.1] dark:bg-obsidian-850 dark:text-white"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-4 text-xs font-bold text-white shadow-md shadow-rose-600/25 transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" /> Gửi
          </button>
        </form>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          {geminiReady
            ? `Đang kết nối Gemini AI (${geminiModel ?? "gemini-3.5-flash-lite"}) · Phạm vi giới hạn chỉ hỗ trợ lĩnh vực tài chính, chứng khoán & vĩ mô.`
            : "Đang dùng Động cơ Định lượng nội bộ · Phạm vi giới hạn chỉ hỗ trợ lĩnh vực tài chính, chứng khoán & vĩ mô."}
        </p>
      </div>

      {/* Nhật ký dự báo tập Test + Xuất CSV */}
      <div className="luxury-card rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-obsidian-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Nhật ký Dự báo Tập Test (50 phiên gần nhất — {summary.ticker})
            </h3>
            <p className="text-xs text-slate-500">
              Xuất đầy đủ {bmDetail.predictions.length} phiên chuẩn UTF-8 cho Excel
            </p>
          </div>
          <a
            href={bmDetail.csv_url}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-rose-600/25 transition hover:brightness-110"
          >
            <Download className="h-4 w-4" /> Xuất Báo Cáo CSV ({summary.ticker})
          </a>
        </div>

        <div className="max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-100 font-bold uppercase text-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2.5">Ngày</th>
                <th className="px-3 py-2.5 text-right">Thực tế</th>
                <th className="px-3 py-2.5 text-right">Naive</th>
                <th className="px-3 py-2.5 text-right">Prophet</th>
                <th className="px-3 py-2.5 text-right">LSTM</th>
                <th className="px-3 py-2.5 text-right">Hybrid Tech</th>
                <th className="px-3 py-2.5 text-right">Hybrid Vĩ mô</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 font-mono dark:divide-white/[0.06]">
              {bmDetail.predictions.slice(-50).map((r) => (
                <tr key={r.date} className="hover:bg-rose-50/40 dark:hover:bg-obsidian-850">
                  <td className="px-3 py-2 font-semibold">{r.date}</td>
                  <td className="px-3 py-2 text-right font-bold">{fmtPrice(r.actual, isFx)}</td>
                  <td className="px-3 py-2 text-right text-slate-500">{fmtPrice(r.naive, isFx)}</td>
                  <td className="px-3 py-2 text-right">{fmtPrice(r.prophet, isFx)}</td>
                  <td className="px-3 py-2 text-right">{fmtPrice(r.lstm, isFx)}</td>
                  <td className="px-3 py-2 text-right">{fmtPrice(r.hybrid_tech, isFx)}</td>
                  <td className="px-3 py-2 text-right font-bold text-rose-600 dark:text-rose-400">
                    {fmtPrice(r.hybrid_macro, isFx)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
