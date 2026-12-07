"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Loader2, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { BenchmarkDetailResponse, MarketOverviewResponse, MarketStockItem } from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";
import { FINANCE_ONLY_REFUSAL_TEXT, isFinanceTopicClient } from "@/lib/copilotScope";

function renderFormattedReply(text: string) {
  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((p, i) => {
      if (p.startsWith("**") && p.endsWith("**")) {
        return <strong key={i} className="font-bold text-white">{p.slice(2, -2)}</strong>;
      }
      if (p.startsWith("`") && p.endsWith("`")) {
        return (
          <code key={i} className="rounded bg-white/10 px-1 py-0.5 font-mono text-[11px] text-sky-300">
            {p.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={i}>{p}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {text.split("\n").map((line, idx) => {
        const t = line.trim();
        if (!t) return <div key={idx} className="h-0.5" />;
        if (t.startsWith("### ")) {
          return (
            <div key={idx} className="text-[12.5px] font-bold text-sky-400">
              {t.slice(4)}
            </div>
          );
        }
        if (t.startsWith("- ")) {
          return (
            <div key={idx} className="flex gap-1.5 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
              <span>{renderInline(t.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(t)}</p>;
      })}
    </div>
  );
}

export default function CopilotDrawer({
  open,
  onOpen,
  onClose,
  contextTicker,
  activeStock,
  bmDetail,
  marketOverview = null,
  externalPrompt,
  onClearExternalPrompt,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  contextTicker: string;
  activeStock: MarketStockItem | null;
  bmDetail: BenchmarkDetailResponse | null;
  marketOverview?: MarketOverviewResponse | null;
  externalPrompt: string | null;
  onClearExternalPrompt: () => void;
}) {
  const [showTop, setShowTop] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [geminiEnabled, setGeminiEnabled] = useState<boolean>(false);
  const [messages, setMessages] = useState<{ role: "user" | "bot"; text: string }[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/copilot/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setGeminiEnabled(Boolean(d.gemini));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 320);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading, open]);

  const buildQuickReply = (q: string): string => {
    const ql = q.toLowerCase();
    const stocks = marketOverview?.stocks || [];
    if (!isFinanceTopicClient(q, stocks.map((s) => s.code))) {
      return FINANCE_ONLY_REFUSAL_TEXT;
    }
    const tokens = q.toUpperCase().match(/\b[A-Z0-9]{2,5}\b/g) || [];
    const explicitlyMentioned = tokens
      .map((t) => stocks.find((s) => s.code === t))
      .find(Boolean);
    const isMarketOrBmQuery =
      ql.includes("thị trường") ||
      ql.includes("vn-index") ||
      ql.includes("vnindex") ||
      ql.includes("hôm nay") ||
      ql.includes("thanh khoản") ||
      ql.includes("mô hình") ||
      ql.includes("backtest") ||
      ql.includes("mape");
    const mentioned = explicitlyMentioned || (!isMarketOrBmQuery ? activeStock : null);

    if (mentioned) {
      const s = mentioned;
      return `### Tóm tắt ${s.code} (${s.exchange || "HOSE"})\n- **Giá hiện tại**: \`${fmtPrice(s.price, s.price < 10)}\` (**${s.change_pct >= 0 ? "+" : ""}${s.change_pct.toFixed(2)}%**) · GT \`${s.value_bn.toFixed(1)} tỷ\`.\n- **Khối ngoại**: ${s.foreign_net_bn >= 0 ? "mua ròng" : "bán ròng"} **${Math.abs(s.foreign_net_bn).toFixed(1)} tỷ** · RSI(14) = **${(s.rsi14 ?? 50).toFixed(1)}**.`;
    }
    const vni = marketOverview?.vn_indices?.VNINDEX;
    if (vni && (ql.includes("thị trường") || ql.includes("vn-index") || ql.includes("vnindex") || ql.includes("hôm nay") || ql.includes("thanh khoản"))) {
      const topLiq = [...stocks].sort((a, b) => b.value_bn - a.value_bn).slice(0, 3);
      return `### Thị trường trực tuyến\n- **VN-Index**: \`${vni.price.toFixed(2)}\` (**${vni.change_pct >= 0 ? "+" : ""}${vni.change_pct.toFixed(2)}%**) · GTGD \`${vni.val_bn.toLocaleString("en-US")} tỷ\`.\n- **Dẫn đầu thanh khoản**: ${topLiq.map((x) => `**${x.code}** (${x.change_pct >= 0 ? "+" : ""}${x.change_pct.toFixed(2)}%)`).join(", ")}.`;
    }
    if (bmDetail) {
      const m = bmDetail.summary.final_test_metrics["Hybrid + Vĩ mô (Full)"];
      const bt = bmDetail.summary.backtest.hybrid;
      return `Trên mã chuẩn **${bmDetail.summary.ticker}**: Mô hình Hybrid + Vĩ mô đạt MAPE **${m.MAPE.toFixed(2)}%**, DA **${(m.DA ?? 0).toFixed(2)}%**, lợi nhuận Backtest **${bt["Total_Return_%"] >= 0 ? "+" : ""}${bt["Total_Return_%"].toFixed(2)}%** (Sharpe ${bt.Sharpe_Ratio.toFixed(2)}).`;
    }
    return "Đặt câu hỏi về mã cổ phiếu bất kỳ (vd: FPT, VCB, HPG, SHS), VN-Index, Vàng hoặc Bitcoin.";
  };

  const ask = async (qText: string) => {
    const q = qText.trim();
    if (!q || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          context: JSON.stringify({
            contextTicker,
            activeStock,
            benchmark: bmDetail?.summary,
          }),
          history: messages.slice(-6).map((m) => ({
            role: m.role === "user" ? "user" : "assistant",
            content: m.text,
          })),
        }),
      });
      const d = await res.json();
      if (res.ok && d?.answer) {
        setMessages((prev) => [...prev, { role: "bot", text: d.answer }]);
      } else {
        setMessages((prev) => [...prev, { role: "bot", text: buildQuickReply(q) }]);
      }
    } catch {
      setMessages((prev) => [...prev, { role: "bot", text: buildQuickReply(q) }]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (externalPrompt) {
      ask(externalPrompt);
      onClearExternalPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPrompt]);

  const prompts = activeStock
    ? [
        `Vì sao ${activeStock.code} biến động phiên hôm nay?`,
        `Đánh giá kỹ thuật SMA20 & RSI của ${activeStock.code}?`,
        `Khối ngoại giao dịch thế nào tại ${activeStock.code}?`,
      ]
    : [
        `Tóm tắt độ chính xác mô hình của ${contextTicker}?`,
        `Đánh giá lợi nhuận & rủi ro Backtest ${contextTicker}?`,
      ];

  return (
    <>
      {/* Nút cuộn lên đầu trang vuông trắng kiểu FireAnt */}
      {showTop && !open && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Lên đầu trang"
          className="fixed bottom-20 right-5 z-40 flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-900 shadow-xl transition hover:-translate-y-0.5"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      {/* Nút nổi "Hỏi Copilot về <MÃ>" góc phải dưới kiểu FireAnt */}
      {!open && (
        <button
          onClick={onOpen}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-[#111827]/95 px-4 py-2.5 text-xs font-bold text-white shadow-2xl shadow-blue-600/30 backdrop-blur transition hover:-translate-y-0.5 hover:border-sky-400"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#05e6fd] to-[#157cff] font-mono text-[11px] font-extrabold text-white">
            C
          </span>
          <span>Hỏi Copilot {contextTicker ? `về ${contextTicker}` : ""}</span>
        </button>
      )}

      {/* Ngăn kéo Copilot bên phải cố định khi chuyển trang */}
      {open && (
        <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[390px] flex-col border-l border-white/[0.1] bg-[#0D121D]/98 text-slate-100 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#05e6fd] to-[#157cff] font-mono text-xs font-extrabold text-white">
                C
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-white">FinQuant Copilot</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                      geminiEnabled
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-sky-500/20 text-sky-300"
                    }`}
                  >
                    {geminiEnabled ? "GEMINI" : "QUANT LIVE"}
                  </span>
                </div>
                <div className="text-[10.5px] text-sky-400">
                  Ngữ cảnh: {contextTicker || "Đa thị trường"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  title="Xóa hội thoại"
                  onClick={() => setMessages([])}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            <div className="rounded-2xl rounded-bl-sm border border-white/[0.08] bg-white/[0.04] p-3.5 leading-relaxed text-slate-300">
              Xin chào! Tôi chỉ hỗ trợ các câu hỏi về <b>tài chính, chứng khoán, vĩ mô & định lượng</b>{" "}
              (hiện tại: <b>{contextTicker || "Toàn thị trường"}</b>).
            </div>

            <div className="space-y-1.5">
              <div className="text-[10.5px] font-semibold text-slate-400">Gợi ý nhanh</div>
              {prompts.map((p) => (
                <button
                  key={p}
                  onClick={() => ask(p)}
                  className="flex w-full items-center gap-1.5 rounded-xl border border-sky-500/30 bg-[#157cff]/15 px-3 py-2 text-left text-xs font-semibold text-sky-300 transition hover:bg-[#157cff] hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>{p}</span>
                </button>
              ))}
            </div>

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "bot" && (
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-500/20 text-sky-400">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#157cff] font-medium text-white"
                      : "border border-white/[0.08] bg-white/[0.05] text-slate-200"
                  }`}
                >
                  {m.role === "user" ? m.text : renderFormattedReply(m.text)}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sky-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang phân tích...
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex gap-2 border-t border-white/[0.08] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Hỏi về FPT, VCB, VN-Index, Vàng, BTC...`}
              className="h-9 flex-1 rounded-xl border border-white/[0.12] bg-[#090C12] px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#157cff] text-white hover:brightness-110 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
