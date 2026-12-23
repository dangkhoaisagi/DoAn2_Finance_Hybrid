"use client";

import React from "react";
import { FileText, Printer, X } from "lucide-react";
import { BenchmarkDetailResponse, LiveForecastResponse } from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

export default function QuantReportModal({
  open,
  onClose,
  bmDetail,
  liveResult,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  bmDetail: BenchmarkDetailResponse | null;
  liveResult: LiveForecastResponse | null;
  mode: "benchmark" | "live";
}) {
  if (!open) return null;

  const isLive = mode === "live" && liveResult != null;
  const ticker = isLive ? liveResult!.ticker : bmDetail?.summary.ticker || "VCB.VN";
  const isSmall = isLive
    ? liveResult!.last_close < 10
    : ticker === "EURUSD=X";

  const hybMetrics = !isLive
    ? bmDetail?.summary.final_test_metrics["Hybrid + Vĩ mô (Full)"]
    : null;
  const btHyb = !isLive ? bmDetail?.summary.backtest.hybrid : null;
  const btBh = !isLive ? bmDetail?.summary.backtest.buy_and_hold : null;

  const chartValues = isLive
    ? [liveResult!.last_close, ...liveResult!.forecast.map((f) => f.mean)]
    : (bmDetail?.predictions.slice(-45).map((p) => p.hybrid_macro ?? p.actual ?? 0) ?? []);
  const actualValues = !isLive
    ? (bmDetail?.predictions.slice(-45).map((p) => p.actual ?? 0) ?? [])
    : [];

  const allV = [...chartValues, ...actualValues].filter((v) => v > 0);
  const mn = allV.length ? Math.min(...allV) : 0;
  const mx = allV.length ? Math.max(...allV) : 100;
  const sp = mx - mn || 1;
  const W = 680;
  const H = 180;
  const toPath = (arr: number[]) =>
    arr
      .map(
        (v, i) =>
          `${i === 0 ? "M" : "L"} ${((i / Math.max(1, arr.length - 1)) * W).toFixed(1)} ${(
            H -
            12 -
            ((v - mn) / sp) * (H - 24)
          ).toFixed(1)}`
      )
      .join(" ");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-white/[0.14] bg-[#111622] p-6 text-slate-100 shadow-2xl">
        {/* Thanh công cụ không in ra giấy */}
        <div className="no-print mb-4 flex items-center justify-between border-b border-white/[0.1] pb-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <FileText className="h-4 w-4 text-sky-400" />
            Xem trước Báo cáo Định lượng AI (Chuẩn A4 / PDF)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#157cff] px-4 py-1.5 text-xs font-bold text-white shadow-lg hover:bg-[#2898f1]"
            >
              <Printer className="h-3.5 w-3.5" /> In / Xuất file PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Nội dung trang in A4 */}
        <div
          id="finquant-print-sheet"
          className="space-y-5 rounded-xl bg-white p-6 text-slate-900 shadow-inner"
        >
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-widest text-blue-600">
                FINQUANT PRO • STATIONARY HYBRID PROPHET–LSTM
              </div>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
                Báo cáo Phân tích &amp; Dự báo Định lượng — {ticker}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                Ngày trích xuất: {new Date().toLocaleDateString("vi-VN")} • Chế độ:{" "}
                {isLive
                  ? `Dự báo Trực tuyến T+${liveResult!.horizon} phiên`
                  : "Kiểm định Thực nghiệm & Backtest"}
              </p>
            </div>
            <div className="rounded-lg border border-slate-300 px-3 py-1.5 text-right font-mono text-xs">
              <div className="text-[10px] uppercase text-slate-500">Độ tin cậy bất định</div>
              <div className="font-bold text-slate-900">MC Dropout 95%</div>
            </div>
          </div>

          {/* 4 ô KPI chính */}
          <div className="grid grid-cols-4 gap-3">
            {isLive ? (
              <>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">Giá đóng cửa gốc</div>
                  <div className="mt-1 font-mono text-lg font-extrabold">
                    {fmtPrice(liveResult!.last_close, isSmall)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">
                    Dự báo T+{liveResult!.horizon}
                  </div>
                  <div className="mt-1 font-mono text-lg font-extrabold text-blue-600">
                    {fmtPrice(
                      liveResult!.forecast[liveResult!.forecast.length - 1]?.mean,
                      isSmall
                    )}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">Sai số MAPE</div>
                  <div className="mt-1 font-mono text-lg font-extrabold">
                    {liveResult!.metrics.MAPE.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">Đúng chiều (DA)</div>
                  <div className="mt-1 font-mono text-lg font-extrabold">
                    {liveResult!.metrics.DA.toFixed(2)}%
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">RMSE (Hybrid)</div>
                  <div className="mt-1 font-mono text-lg font-extrabold">
                    {fmtPrice(hybMetrics?.RMSE, isSmall)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">MAPE (Hybrid)</div>
                  <div className="mt-1 font-mono text-lg font-extrabold">
                    {hybMetrics?.MAPE.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">Lợi nhuận Backtest</div>
                  <div className="mt-1 font-mono text-lg font-extrabold text-emerald-600">
                    {btHyb ? `${btHyb["Total_Return_%"] >= 0 ? "+" : ""}${btHyb["Total_Return_%"].toFixed(2)}%` : "—"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[10.5px] font-semibold text-slate-500">Sharpe / Max DD</div>
                  <div className="mt-1 font-mono text-sm font-extrabold">
                    {btHyb?.Sharpe_Ratio.toFixed(2)} / {btHyb?.["Max_Drawdown_%"].toFixed(2)}%
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Biểu đồ SVG sắc nét cho trang in */}
          <div className="rounded-lg border border-slate-200 p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>
                {isLive
                  ? `Quỹ đạo Kỳ vọng ${liveResult!.horizon} Phiên Tới`
                  : "Đối chiếu Quỹ đạo Dự báo Hybrid AI (Xanh) vs Thực tế (Đậm) — 45 Phiên Cuối"}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Vùng giá: {fmtPrice(mn, isSmall)} – {fmtPrice(mx, isSmall)}
              </span>
            </div>
            {chartValues.length >= 2 && (
              <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full rounded bg-slate-50 p-2">
                {actualValues.length >= 2 && (
                  <path
                    d={toPath(actualValues)}
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth={2}
                  />
                )}
                <path
                  d={toPath(chartValues)}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth={2.4}
                />
              </svg>
            )}
          </div>

          {/* Bảng đối chứng hoặc chi tiết T+N */}
          {!isLive && bmDetail ? (
            <div>
              <h3 className="mb-2 text-xs font-extrabold uppercase text-slate-700">
                Bảng Đối chứng Mô hình (Ablation Study — Tập Test 20% Cuối)
              </h3>
              <table className="w-full border-collapse border border-slate-200 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-200 px-3 py-1.5 text-left">Mô hình</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">RMSE</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">MAE</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">MAPE (%)</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">DA (%)</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {Object.entries(bmDetail.summary.final_test_metrics).map(([name, m]) => (
                    <tr key={name}>
                      <td className="border border-slate-200 px-3 py-1.5 font-sans font-semibold">
                        {name}
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right">
                        {fmtPrice(m.RMSE, isSmall)}
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right">
                        {fmtPrice(m.MAE, isSmall)}
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right">
                        {m.MAPE.toFixed(2)}%
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right">
                        {m.DA != null ? `${m.DA.toFixed(2)}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {btHyb && btBh && (
                <p className="mt-3 text-xs leading-relaxed text-slate-700">
                  <b>Nhận định Hiệu quả Chiến lược:</b> Mô hình Hybrid đạt tỷ suất sinh lời{" "}
                  <b>{btHyb["Total_Return_%"].toFixed(2)}%</b> so với Buy &amp; Hold (
                  <b>{btBh["Total_Return_%"].toFixed(2)}%</b>), kiểm soát mức sụt giảm tối đa Max
                  Drawdown ở mức <b>{btHyb["Max_Drawdown_%"].toFixed(2)}%</b> (biến ngoại sinh:{" "}
                  {bmDetail.summary.macro_features.join(", ")}).
                </p>
              )}
              {bmDetail.summary.statistical_tests && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <div className="font-extrabold uppercase text-slate-800">
                    Kiểm định Thống kê Diebold–Mariano (HLN) &amp; Hiệu chuẩn Split Conformal CI 95%
                  </div>
                  <div className="mt-1">
                    • <b>PICP 95%:</b>{" "}
                    {bmDetail.summary.statistical_tests.uncertainty_calibration?.picp_pct.toFixed(2)}% (
                    {bmDetail.summary.statistical_tests.uncertainty_calibration?.covered_sessions}/
                    {bmDetail.summary.statistical_tests.uncertainty_calibration?.total_sessions} phiên) •{" "}
                    <b>PINAW:</b>{" "}
                    {bmDetail.summary.statistical_tests.uncertainty_calibration?.pinaw_pct.toFixed(2)}%
                    {bmDetail.summary.statistical_tests.uncertainty_calibration?.conformal_q95 != null && (
                      <>
                        {" "}• <b>Conformal q95:</b>{" "}
                        {bmDetail.summary.statistical_tests.uncertainty_calibration.conformal_q95.toFixed(2)}
                      </>
                    )}{" "}
                    — <i>{bmDetail.summary.statistical_tests.uncertainty_calibration?.calibration_grade}</i>
                  </div>
                  {bmDetail.summary.statistical_tests.dm_comparisons?.slice(0, 2).map((dm) => (
                    <div key={dm.baseline_col} className="mt-0.5 font-mono text-[11px]">
                      • vs {dm.baseline_model}: DM = {dm.dm_stat.toFixed(3)}, p ={" "}
                      {dm.p_value <= 0.0001 ? "<0.0001" : dm.p_value.toFixed(4)} ({dm.significance_code})
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : isLive ? (
            <div>
              <h3 className="mb-2 text-xs font-extrabold uppercase text-slate-700">
                Trích xuất Các Mốc Dự báo Chính ({liveResult!.ticker})
              </h3>
              <table className="w-full border-collapse border border-slate-200 font-mono text-xs">
                <thead className="bg-slate-100 font-sans">
                  <tr>
                    <th className="border border-slate-200 px-3 py-1.5 text-left">Phiên</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-left">Ngày</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">Dự báo</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">CI 95% Dưới</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">CI 95% Trên</th>
                  </tr>
                </thead>
                <tbody>
                  {liveResult!.forecast.slice(0, 8).map((f, idx) => (
                    <tr key={f.date}>
                      <td className="border border-slate-200 px-3 py-1">T+{idx + 1}</td>
                      <td className="border border-slate-200 px-3 py-1">{f.display_date}</td>
                      <td className="border border-slate-200 px-3 py-1 text-right font-bold">
                        {fmtPrice(f.mean, isSmall)}
                      </td>
                      <td className="border border-slate-200 px-3 py-1 text-right">
                        {fmtPrice(f.ci_lower, isSmall)}
                      </td>
                      <td className="border border-slate-200 px-3 py-1 text-right">
                        {fmtPrice(f.ci_upper, isSmall)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="border-t border-slate-200 pt-3 text-[10.5px] text-slate-500">
            Miễn trừ trách nhiệm: Báo cáo được tổng hợp tự động phục vụ nghiên cứu học thuật Đồ án
            Chuyên ngành — Không phải khuyến nghị mua bán chứng khoán. Lưu trữ đám mây: Azure SQL
            (`Finance_Hybrid_DB`).
          </div>
        </div>
      </div>
    </div>
  );
}
