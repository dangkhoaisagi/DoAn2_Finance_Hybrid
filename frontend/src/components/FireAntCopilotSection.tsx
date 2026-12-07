"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { BenchmarkDetailResponse } from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

const COPILOT_QUESTIONS = [
  "Tóm tắt hiệu năng & tín hiệu hiện tại của mã này?",
  "So sánh Hybrid với Prophet và LSTM đơn lẻ?",
  "Đánh giá rủi ro Backtest (Sharpe & Max Drawdown)?",
  "Biến vĩ mô có cải thiện độ chính xác không?",
];

function computeAnswer(q: string, bmDetail: BenchmarkDetailResponse, isFx: boolean): string {
  const { summary, predictions, ohlcv } = bmDetail;
  const fm = summary.final_test_metrics;
  const mHyb = fm["Hybrid + Vĩ mô (Full)"];
  const mPro = fm["Prophet (Đơn lẻ)"];
  const mLstm = fm["LSTM (Đơn lẻ)"];
  const mTech = fm["Hybrid (Thuần kỹ thuật)"];
  const mNaive = fm["Naive Baseline"];
  const btHyb = summary.backtest.hybrid;
  const btBh = summary.backtest.buy_and_hold;
  const lastCandle = ohlcv[ohlcv.length - 1];
  const lastPred = predictions[predictions.length - 1];
  const macro = summary.macro_features.join(", ");

  const ql = q.toLowerCase();
  if (ql.includes("so sánh") || ql.includes("prophet") || ql.includes("lstm")) {
    const impPro = ((mPro.RMSE - mHyb.RMSE) / (mPro.RMSE + 1e-9)) * 100;
    const impLstm = ((mLstm.RMSE - mHyb.RMSE) / (mLstm.RMSE + 1e-9)) * 100;
    return `Đối chiếu trên ${predictions.length} phiên tập Test (${summary.ticker}): Stationary Hybrid + Vĩ mô đạt RMSE ${fmtPrice(mHyb.RMSE, isFx)} (MAPE ${mHyb.MAPE.toFixed(2)}%, DA ${(mHyb.DA ?? 0).toFixed(2)}%), giảm ${impPro.toFixed(1)}% sai số so với Prophet (${fmtPrice(mPro.RMSE, isFx)}) và giảm ${impLstm.toFixed(1)}% so với LSTM đơn lẻ (${fmtPrice(mLstm.RMSE, isFx)}; Naive RMSE: ${fmtPrice(mNaive.RMSE, isFx)}).`;
  }
  if (ql.includes("backtest") || ql.includes("sharpe") || ql.includes("rủi ro")) {
    const retDiff = btHyb["Total_Return_%"] - btBh["Total_Return_%"];
    const ddDiff = btHyb["Max_Drawdown_%"] - btBh["Max_Drawdown_%"];
    return `Backtest thực chiến ${summary.ticker}: Chiến lược Hybrid đạt tổng lợi nhuận ${btHyb["Total_Return_%"] >= 0 ? "+" : ""}${btHyb["Total_Return_%"].toFixed(2)}% (vượt Buy & Hold ${retDiff >= 0 ? "+" : ""}${retDiff.toFixed(2)}%), Sharpe Ratio đạt ${btHyb.Sharpe_Ratio.toFixed(2)} (so với ${btBh.Sharpe_Ratio.toFixed(2)}), Max Drawdown kiểm soát ở ${btHyb["Max_Drawdown_%"].toFixed(2)}% (cải thiện ${ddDiff >= 0 ? "+" : ""}${ddDiff.toFixed(2)}% biên an toàn vốn).`;
  }
  if (ql.includes("vĩ mô") || ql.includes("cải thiện")) {
    const diffRmse = mTech.RMSE - mHyb.RMSE;
    const pct = (diffRmse / (mTech.RMSE + 1e-9)) * 100;
    return `Tác động biến vĩ mô (${macro}) trên ${summary.ticker}: Hybrid Thuần kỹ thuật có RMSE ${fmtPrice(mTech.RMSE, isFx)} (MAPE ${mTech.MAPE.toFixed(2)}%), còn bản Hybrid + Vĩ mô đạt RMSE ${fmtPrice(mHyb.RMSE, isFx)} (MAPE ${mHyb.MAPE.toFixed(2)}%) — ${diffRmse >= 0 ? "cải thiện" : "biến động nhẹ"} ${Math.abs(pct).toFixed(2)}% RMSE nhờ bối cảnh dòng tiền liên thị trường.`;
  }
  const c = lastCandle?.close ?? 0;
  const rsi = lastCandle?.rsi14 ?? 50;
  const zone = rsi > 70 ? "Quá mua (>70)" : rsi < 30 ? "Quá bán (<30)" : "Trung tính (30–70)";
  return `Tóm tắt ${summary.ticker} (${lastCandle?.date}): Giá đóng cửa ${fmtPrice(c, isFx)}, RSI(14) = ${rsi.toFixed(1)} (${zone}), MACD = ${fmtPrice(lastCandle?.macd, isFx)}. Mô hình Hybrid + Vĩ mô đạt MAPE ${mHyb.MAPE.toFixed(2)}%, dải tin cậy CI 95% phiên cuối ${fmtPrice(lastPred?.ci_lower, isFx)} – ${fmtPrice(lastPred?.ci_upper, isFx)}, lợi nhuận Backtest ${btHyb["Total_Return_%"] >= 0 ? "+" : ""}${btHyb["Total_Return_%"].toFixed(2)}%.`;
}

/** Khối FinQuant Copilot 2 cột lấy cảm hứng từ FireAnt Copilot với hiệu ứng gõ chữ mượt */
export default function FireAntCopilotSection({
  bmDetail,
  isFx,
  onOpenFullCopilot,
}: {
  bmDetail: BenchmarkDetailResponse;
  isFx: boolean;
  onOpenFullCopilot: () => void;
}) {
  const [selectedQ, setSelectedQ] = useState<string>(COPILOT_QUESTIONS[0]);
  const fullAnswer = useMemo(
    () => computeAnswer(selectedQ, bmDetail, isFx),
    [selectedQ, bmDetail, isFx]
  );

  const [displayed, setDisplayed] = useState<string>(fullAnswer);
  const streamedKeyRef = useRef<string>(`${bmDetail.summary.ticker}::${COPILOT_QUESTIONS[0]}`);

  useEffect(() => {
    const key = `${bmDetail.summary.ticker}::${selectedQ}`;
    if (streamedKeyRef.current === key) {
      setDisplayed(fullAnswer);
      return;
    }
    streamedKeyRef.current = key;
    const words = fullAnswer.split(" ");
    let idx = 0;
    setDisplayed("");
    const timer = setInterval(() => {
      idx += 1;
      setDisplayed(words.slice(0, idx).join(" "));
      if (idx >= words.length) clearInterval(timer);
    }, 14);
    return () => clearInterval(timer);
  }, [fullAnswer, bmDetail.summary.ticker, selectedQ]);

  return (
    <section className="grid items-center gap-8 pt-4 lg:grid-cols-12">
      {/* Cột trái: Khung chat tối bo góc kiểu FireAnt Copilot */}
      <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-xl dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-6">
        <div className="mb-3 flex items-center justify-between border-b border-slate-200/70 pb-3 dark:border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 font-mono text-xs font-extrabold text-white">
              AI
            </div>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              FinQuant Copilot
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Dữ liệu thực • {bmDetail.summary.ticker}
          </span>
        </div>

        <div className="mb-3.5 rounded-2xl rounded-bl-sm border border-slate-200/80 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
          Xin chào! Chọn câu hỏi bên dưới để tôi phân tích trực tiếp từ{" "}
          <code className="font-mono text-sky-600 dark:text-sky-400">benchmark_summary.json</code>{" "}
          của mã <b>{bmDetail.summary.ticker}</b>.
        </div>

        {/* 4 nút bong bóng câu hỏi màu xanh #2563EB trượt hover mượt */}
        <div className="space-y-2">
          {COPILOT_QUESTIONS.map((q) => {
            const active = selectedQ === q;
            return (
              <div key={q} className="flex justify-end">
                <button
                  onClick={() => setSelectedQ(q)}
                  className={`max-w-[92%] rounded-2xl rounded-br-sm px-4 py-2 text-left text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:translate-x-1 hover:brightness-110 ${
                    active
                      ? "bg-gradient-to-r from-blue-600 to-sky-500 shadow-lg shadow-blue-600/35 ring-1 ring-sky-300/40"
                      : "bg-[#2563EB] shadow-md shadow-blue-600/25"
                  }`}
                >
                  {q}
                </button>
              </div>
            );
          })}
        </div>

        {/* Khung câu trả lời streaming */}
        <div className="mt-4 rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-3.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
          <div className="mb-1 font-mono text-[10.5px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            Phân tích định lượng — {bmDetail.summary.ticker}
          </div>
          <p>{displayed}</p>
        </div>
      </div>

      {/* Cột phải: Tiêu đề & Explainable AI Tags */}
      <div className="space-y-4 lg:col-span-6 lg:pl-4">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400">
          <Sparkles className="h-3.5 w-3.5" /> FinQuant Copilot • Explainable AI
        </div>
        <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          Hỏi mô hình như hỏi một chuyên gia định lượng.
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Trợ lý AI giải thích minh bạch từng chỉ số RMSE, MAPE, độ chính xác chiều DA, đóng góp của
          biến vĩ mô và hiệu quả Backtest từ dữ liệu kiểm định thực — không suy đoán cảm tính.
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          {["Walk-Forward 3 chu kỳ", "Ablation Study", "MC Dropout 95%", "Zero Leakage"].map(
            (tag) => (
              <span
                key={tag}
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:border-sky-400/60 dark:border-white/[0.12] dark:bg-obsidian-900 dark:text-slate-200"
              >
                {tag}
              </span>
            )
          )}
        </div>

        <div className="pt-2">
          <button
            onClick={onOpenFullCopilot}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 transition hover:text-sky-400 dark:text-sky-400"
          >
            Mở không gian Hội thoại AI Copilot đầy đủ →
          </button>
        </div>
      </div>
    </section>
  );
}
