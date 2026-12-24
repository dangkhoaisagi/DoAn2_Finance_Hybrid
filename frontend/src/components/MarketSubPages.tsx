"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Calculator,
  Star,
} from "lucide-react";
import {
  CommodityMarketItem,
  CryptoAssetItem,
  DerivativesOverview,
  MarketEventItem,
  MarketOverviewResponse,
  MarketStockItem,
} from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

function fmtPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function pctColor(v: number): string {
  if (v >= 6.5) return "text-purple-400";
  if (v > 0.03) return "text-emerald-400";
  if (v < -6.5) return "text-cyan-400";
  if (v < -0.03) return "text-red-400";
  return "text-amber-400";
}

function SmallSpark({ values, up }: { values: number[]; up: boolean }) {
  if (!values || values.length < 2) return <span className="text-[10px] text-slate-500">—</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 78;
  const h = 24;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" L ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-6 w-20 shrink-0 overflow-visible">
      <path
        d={`M ${pts}`}
        fill="none"
        stroke={up ? "#10B981" : "#EF4444"}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ============================================================================
   1. CHUYÊN TRANG PHÁI SINH (/thi-truong/phai-sinh)
   ============================================================================ */
export function DerivativesSubPage({
  derivatives,
  stocks,
  onForecastTicker,
  onSelectStock,
}: {
  derivatives?: DerivativesOverview;
  stocks: MarketStockItem[];
  onForecastTicker: (ticker: string, benchmarkFolder?: string | null) => void;
  onSelectStock: (stock: MarketStockItem) => void;
}) {
  const [deriMode, setDeriMode] = useState<"futures" | "calc">("futures");
  const [simPos, setSimPos] = useState<"LONG" | "SHORT">("LONG");
  const [simEntry, setSimEntry] = useState<string>("");
  const [simTarget, setSimTarget] = useState<string>("");
  const [simQty, setSimQty] = useState<number>(1);

  const contracts = derivatives?.contracts ?? [];
  const f1m = contracts[0];
  const vn30Spot = derivatives?.vn30_spot ?? 1250;
  const vn30Pct = derivatives?.vn30_change_pct ?? 0;

  const entryVal = Number(simEntry) || (f1m?.price ?? vn30Spot);
  const targetVal = Number(simTarget) || Number((entryVal + (simPos === "LONG" ? 12 : -12)).toFixed(1));
  const diffPts = simPos === "LONG" ? targetVal - entryVal : entryVal - targetVal;
  // Hệ số nhân HĐTL chỉ số VN30 trên HNX: 1 điểm = 100.000 VNĐ / 1 HĐ
  const pnlVnd = diffPts * 100_000 * Math.max(1, simQty);

  const vn30TopWeights = useMemo(
    () =>
      [...stocks]
        .filter((s) => s.is_vn30)
        .sort((a, b) => (b.market_cap_bn ?? b.weight) - (a.market_cap_bn ?? a.weight))
        .slice(0, 8),
    [stocks]
  );

  // Biểu đồ so sánh VN30F1M vs VN30 cơ sở
  const vn30Hist = derivatives?.vn30_history ?? [];
  const f1mHist = derivatives?.f1m_history ?? [];

  return (
    <div className="space-y-5">
      {/* Thanh chuyển tab con Phái sinh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold dark:border-white/[0.08] dark:bg-obsidian-950">
          <button
            type="button"
            onClick={() => setDeriMode("futures")}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              deriMode === "futures"
                ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            Hợp đồng tương lai
          </button>
          <button
            type="button"
            onClick={() => setDeriMode("calc")}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              deriMode === "calc"
                ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            Máy tính Lãi/Lỗ &amp; Ký quỹ HĐTL
          </button>
        </div>

        <span className="text-xs text-slate-400">
          Quy chuẩn HNX: 1 điểm chỉ số = <b className="font-mono text-slate-200">100,000 đ</b> / HĐ • Đáo hạn Thứ Năm tuần thứ 3
        </span>
      </div>

      {/* 5 Thẻ KPI Phái sinh chuẩn FireAnt */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {/* Card 1: VN30F1M */}
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              VN30F1M · {f1m?.code || "Kỳ hạn gần"}
            </div>
            {f1m?.price != null ? (
              <>
                <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                  {fmtPrice(f1m.price)}
                </div>
                <div className={`mt-1 font-mono text-xs font-bold ${pctColor(f1m.change_pct ?? 0)}`}>
                  {(f1m.change ?? 0) >= 0 ? "+" : ""}
                  {(f1m.change ?? 0).toFixed(1)} ({fmtPct(f1m.change_pct ?? 0)})
                </div>
              </>
            ) : (
              <>
                <div className="mt-1.5 font-mono text-base font-bold text-slate-400">
                  Chờ cổng HNX
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Không tự tạo giá giả lập</div>
              </>
            )}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
            <span>
              GT {(f1m?.value_bn ?? 0).toLocaleString("en-US", { maximumFractionDigits: 1 })} tỷ · KL{" "}
              {(f1m?.volume ?? 0).toLocaleString("en-US")} HĐ
            </span>
            <button
              type="button"
              onClick={() => onForecastTicker("VN30F1M", null)}
              className="shrink-0 font-sans font-bold text-sky-400 hover:underline"
            >
              Dự đoán AI VN30F1M →
            </button>
          </div>
        </div>

        {/* Card 2: Basis (F1M - VN30) */}
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Basis (F1M − VN30)
            </div>
            {f1m?.basis != null ? (
              <>
                <div
                  className={`mt-1.5 font-mono text-xl font-extrabold ${
                    f1m.basis >= 0 ? "text-emerald-400" : "text-amber-400"
                  }`}
                >
                  {f1m.basis >= 0 ? "+" : ""}
                  {f1m.basis.toFixed(2)} điểm
                </div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">
                  {f1m.basis >= 0 ? "HĐ cao hơn VN30 (Premium)" : "HĐ thấp hơn VN30 (Discount)"}
                </div>
              </>
            ) : (
              <div className="mt-2 text-xs text-slate-400">Đang chờ khớp lệnh F1M</div>
            )}
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
            VN30 cơ sở: <b className="text-slate-800 dark:text-white">{fmtPrice(vn30Spot)}</b> (
            <span className={pctColor(vn30Pct)}>{fmtPct(vn30Pct)}</span>)
          </div>
        </div>

        {/* Card 3: KL khớp VN30F1M */}
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              KL khớp (VN30F1M)
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
              {(f1m?.volume ?? 0).toLocaleString("en-US")}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">HĐ</span>
            </div>
            <div className="mt-1 font-mono text-[11px] font-bold text-sky-400">
              {f1m?.vol_ratio_pct ? `${f1m.vol_ratio_pct.toFixed(0)}% so với TB20` : "Theo phiên HNX"}
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
            TB20: {(f1m?.vol_avg20 ?? 0).toLocaleString("en-US")} HĐ
          </div>
        </div>

        {/* Card 4: Khối ngoại ròng */}
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Khối ngoại ròng (F1M)
            </div>
            <div
              className={`mt-1.5 font-mono text-xl font-extrabold ${
                (f1m?.foreign_net_bn ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {(f1m?.foreign_net_bn ?? 0) >= 0 ? "+" : ""}
              {(f1m?.foreign_net_bn ?? 0).toFixed(2)}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">tỷ</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {(f1m?.foreign_net_bn ?? 0) >= 0 ? "Nghiêng Long ròng" : "Nghiêng Short ròng"}
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Sàn Phái sinh HNX
          </div>
        </div>

        {/* Card 5: Đáo hạn */}
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Đáo hạn ({f1m?.code || "F1M"})
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
              {f1m?.expiry_date || "—"}
            </div>
            <div className="mt-1 inline-flex rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-400">
              Còn {f1m?.sessions_left ?? 0} phiên giao dịch
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Thứ Năm tuần thứ 3 trong tháng
          </div>
        </div>
      </section>

      {deriMode === "calc" ? (
        /* Máy tính Lãi/Lỗ & Ký quỹ HĐTL */
        <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div className="mb-4 flex items-center gap-2">
            <Calculator className="h-4 w-4 text-sky-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Máy tính Lãi/Lỗ &amp; Ký quỹ Hợp đồng tương lai VN30
            </h3>
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <label className="text-xs font-semibold text-slate-400">Vị thế</label>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSimPos("LONG")}
                  className={`rounded-xl py-2 text-xs font-bold ${
                    simPos === "LONG"
                      ? "bg-emerald-500 text-white"
                      : "border border-white/10 text-slate-400"
                  }`}
                >
                  MUA (LONG)
                </button>
                <button
                  type="button"
                  onClick={() => setSimPos("SHORT")}
                  className={`rounded-xl py-2 text-xs font-bold ${
                    simPos === "SHORT"
                      ? "bg-rose-500 text-white"
                      : "border border-white/10 text-slate-400"
                  }`}
                >
                  BÁN (SHORT)
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">Giá mở vị thế (điểm)</label>
              <input
                type="number"
                step="0.1"
                value={simEntry}
                onChange={(e) => setSimEntry(e.target.value)}
                placeholder={String(f1m?.price ?? vn30Spot)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-white/10 dark:bg-obsidian-950 dark:text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">Giá mục tiêu / đáo hạn</label>
              <input
                type="number"
                step="0.1"
                value={simTarget}
                onChange={(e) => setSimTarget(e.target.value)}
                placeholder={String(targetVal)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-white/10 dark:bg-obsidian-950 dark:text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">Số hợp đồng (HĐ)</label>
              <input
                type="number"
                min={1}
                max={500}
                value={simQty}
                onChange={(e) => setSimQty(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-white/10 dark:bg-obsidian-950 dark:text-white"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-950/70">
              <div className="text-[11px] text-slate-400">Chênh lệch điểm</div>
              <div className={`mt-1 font-mono text-lg font-extrabold ${diffPts >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {diffPts >= 0 ? "+" : ""}
                {diffPts.toFixed(2)} điểm
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-950/70">
              <div className="text-[11px] text-slate-400">Lãi / Lỗ dự kiến (VNĐ)</div>
              <div className={`mt-1 font-mono text-lg font-extrabold ${pnlVnd >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {pnlVnd >= 0 ? "+" : ""}
                {Math.round(pnlVnd).toLocaleString("en-US")} đ
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.07] dark:bg-obsidian-950/70">
              <div className="text-[11px] text-slate-400">Ký quỹ ban đầu ước tính (~17% VSD)</div>
              <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                {Math.round(entryVal * 100_000 * 0.17 * Math.max(1, simQty)).toLocaleString("en-US")} đ
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Lịch đáo hạn 4 kỳ hạn + Rổ cơ sở VN30 dẫn dắt */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
                Lịch đáo hạn 4 kỳ hạn VN30F
              </h3>
              <span className="ml-2 text-xs text-slate-400">
                Thứ Năm tuần thứ 3 của tháng đáo hạn
              </span>
            </div>
            {vn30Hist.length > 3 && (
              <span className="font-mono text-xs text-sky-400">
                VN30 Spot: {fmtPrice(vn30Spot)}
              </span>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-4">
            {contracts
              .filter((c) => c.underlying === "VN30")
              .slice(0, 4)
              .map((c) => (
                <div
                  key={c.code}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/70"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                      {c.alias}
                    </span>
                    <span className="font-mono text-[10.5px] text-amber-400">
                      Còn {c.sessions_left} phiên
                    </span>
                  </div>
                  <div className="mt-1.5 font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                    {c.code}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-slate-400">{c.expiry_date}</div>
                  {c.price != null && (
                    <div className="mt-1.5 border-t border-white/[0.06] pt-1.5 font-mono text-xs">
                      <span className="font-bold text-white">{fmtPrice(c.price)}</span>{" "}
                      {c.basis != null && (
                        <span className={c.basis >= 0 ? "text-emerald-400" : "text-amber-400"}>
                          ({c.basis >= 0 ? "+" : ""}
                          {c.basis.toFixed(1)})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
          </div>

          {f1mHist.length >= 5 && (
            <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/60 px-4 py-2.5 text-xs dark:border-white/[0.06] dark:bg-obsidian-950/60">
              <span className="text-slate-400">
                Xu hướng {f1m?.code} ({f1mHist.length} phiên gần nhất):
              </span>
              <SmallSpark
                values={f1mHist.map((x) => x.close)}
                up={(f1m?.change_pct ?? 0) >= 0}
              />
            </div>
          )}
        </div>

        {/* Rổ cổ phiếu trụ VN30 tác động trực tiếp lên Basis */}
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Cổ phiếu trụ điều tiết VN30 cơ sở
            </h3>
            <span className="text-xs text-slate-400">Bấm để Dự đoán AI</span>
          </div>
          <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
            {vn30TopWeights.map((st) => (
              <div key={st.ticker} className="flex items-center justify-between py-2">
                <button
                  type="button"
                  onClick={() => onSelectStock(st)}
                  className="font-mono font-bold text-slate-900 hover:text-sky-400 dark:text-white"
                >
                  {st.code}{" "}
                  <span className="font-sans text-[11px] font-normal text-slate-400">
                    ({(st.market_cap_bn ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })} tỷ)
                  </span>
                </button>
                <div className="flex items-center gap-3">
                  <span className={`font-mono font-bold ${pctColor(st.change_pct)}`}>
                    {fmtPct(st.change_pct)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onForecastTicker(st.ticker, st.benchmark_folder)}
                    className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-400 hover:bg-sky-500/20"
                  >
                    Dự đoán
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bảng Hợp đồng tương lai 10 cột chuẩn FireAnt */}
      <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
              Bảng Hợp đồng tương lai
            </h3>
            <span className="ml-2 text-xs text-slate-400">
              Nhóm theo chỉ số cơ sở, xếp theo ngày đáo hạn
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-400 dark:border-white/[0.08]">
              <tr>
                <th className="py-2.5">Hợp đồng</th>
                <th className="py-2.5">Cơ sở</th>
                <th className="py-2.5">Đáo hạn</th>
                <th className="py-2.5 text-right">Còn</th>
                <th className="py-2.5 text-right">Giá</th>
                <th className="py-2.5 text-right">+/-</th>
                <th className="py-2.5 text-right">%</th>
                <th className="py-2.5 text-right">Basis</th>
                <th className="py-2.5 text-right">KL (HĐ)</th>
                <th className="py-2.5 text-right">GT (tỷ)</th>
                <th className="py-2.5 text-right">NN ròng (tỷ)</th>
                <th className="py-2.5 text-right">Dự đoán AI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {contracts.map((c) => (
                <tr key={c.code} className="transition hover:bg-sky-500/[0.05]">
                  <td className="py-2.5 font-mono font-extrabold text-slate-900 dark:text-white">
                    {c.code}{" "}
                    <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-sky-400">
                      {c.alias}
                    </span>
                  </td>
                  <td className="py-2.5 font-mono text-slate-400">{c.underlying}</td>
                  <td className="py-2.5 font-mono text-slate-700 dark:text-slate-300">
                    {c.expiry_date}
                  </td>
                  <td className="py-2.5 text-right font-mono text-amber-400">
                    {c.sessions_left} phiên
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono font-bold ${
                      c.price != null ? pctColor(c.change_pct ?? 0) : "text-slate-500"
                    }`}
                  >
                    {c.price != null ? fmtPrice(c.price) : "Chờ phiên"}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono ${
                      c.change != null ? pctColor(c.change_pct ?? 0) : "text-slate-500"
                    }`}
                  >
                    {c.change != null ? `${c.change >= 0 ? "+" : ""}${c.change.toFixed(1)}` : "—"}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono font-bold ${
                      c.change_pct != null ? pctColor(c.change_pct) : "text-slate-500"
                    }`}
                  >
                    {c.change_pct != null ? fmtPct(c.change_pct) : "—"}
                  </td>
                  <td className="py-2.5 text-right font-mono">
                    {c.basis != null ? (
                      <span className={c.basis >= 0 ? "text-emerald-400" : "text-amber-400"}>
                        {c.basis >= 0 ? "+" : ""}
                        {c.basis.toFixed(2)}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right font-mono">
                    {c.volume > 0 ? c.volume.toLocaleString("en-US") : "—"}
                  </td>
                  <td className="py-2.5 text-right font-mono">
                    {c.value_bn > 0 ? c.value_bn.toFixed(1) : "—"}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono ${
                      c.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {c.price != null
                      ? `${c.foreign_net_bn >= 0 ? "+" : ""}${c.foreign_net_bn.toFixed(2)}`
                      : "—"}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onForecastTicker(c.underlying === "VN30" ? `VN30${c.alias}` : c.code, null)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-bold text-sky-400 transition hover:bg-sky-500/20"
                    >
                      <span>Dự đoán</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   2. CHUYÊN TRANG HÀNG HÓA (/thi-truong/hang-hoa)
   ============================================================================ */
export function CommoditiesSubPage({
  commodities,
  stocks,
  onForecastTicker,
  onSelectStock,
}: {
  commodities?: CommodityMarketItem[];
  stocks: MarketStockItem[];
  onForecastTicker: (ticker: string, benchmarkFolder?: string | null) => void;
  onSelectStock: (stock: MarketStockItem) => void;
}) {
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"vol" | "up" | "down" | "name">("vol");

  const list = commodities ?? [];
  const adv = list.filter((c) => c.change_pct > 0.03).length;
  const dec = list.filter((c) => c.change_pct < -0.03).length;
  const unch = list.length - adv - dec;

  const strongest = useMemo(
    () => (list.length ? [...list].sort((a, b) => b.change_pct - a.change_pct)[0] : null),
    [list]
  );
  const weakest = useMemo(
    () => (list.length ? [...list].sort((a, b) => a.change_pct - b.change_pct)[0] : null),
    [list]
  );
  const goldItem = list.find((x) => x.ticker === "GC=F") || list[0];
  const oilItem = list.find((x) => x.ticker === "CL=F") || list[1];

  const categories = ["Năng lượng", "Kim loại", "Nông sản", "Nguyên liệu công nghiệp"];

  const filtered = useMemo(() => {
    let rows = catFilter === "ALL" ? [...list] : list.filter((x) => x.category === catFilter);
    if (sortBy === "vol") rows.sort((a, b) => b.volume - a.volume);
    else if (sortBy === "up") rows.sort((a, b) => b.change_pct - a.change_pct);
    else if (sortBy === "down") rows.sort((a, b) => a.change_pct - b.change_pct);
    else rows.sort((a, b) => a.name.localeCompare(b.name, "vi"));
    return rows;
  }, [list, catFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* 5 Thẻ KPI Hàng hóa chuẩn FireAnt */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Độ rộng ({list.length} hàng hóa)
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold">
              <span className="text-emerald-400">{adv}</span> ·{" "}
              <span className="text-red-400">{dec}</span>{" "}
              <span className="font-sans text-xs font-normal text-slate-400">tăng · giảm</span>
            </div>
            <div className="mt-1 inline-flex rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-400">
              {unch} đứng giá
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Theo hợp đồng kỳ hạn quốc tế
          </div>
        </div>

        {strongest && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Mạnh nhất phiên
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
                {strongest.name}
              </div>
              <div className="mt-1 font-mono text-xs font-bold text-emerald-400">
                {fmtPct(strongest.change_pct)}
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
              {strongest.price} {strongest.unit}
            </div>
          </div>
        )}

        {weakest && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Yếu nhất phiên
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
                {weakest.name}
              </div>
              <div className="mt-1 font-mono text-xs font-bold text-red-400">
                {fmtPct(weakest.change_pct)}
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
              {weakest.price} {weakest.unit}
            </div>
          </div>
        )}

        {goldItem && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Vàng COMEX (GC=F)
              </div>
              <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {fmtPrice(goldItem.price)}
              </div>
              <div className={`mt-1 font-mono text-xs font-bold ${pctColor(goldItem.change_pct)}`}>
                {fmtPct(goldItem.change_pct)}
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
              Chuẩn AI đã kiểm định Walk-Forward
            </div>
          </div>
        )}

        {oilItem && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Dầu thô WTI (CL=F)
              </div>
              <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {fmtPrice(oilItem.price)}
              </div>
              <div className={`mt-1 font-mono text-xs font-bold ${pctColor(oilItem.change_pct)}`}>
                {fmtPct(oilItem.change_pct)}
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
              Liên thông nhóm Dầu khí VN (GAS, BSR, PVS)
            </div>
          </div>
        )}
      </section>

      {/* Bản đồ Hàng hóa 4 nhóm MXV + Cổ phiếu Việt Nam liên quan */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-8">
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
                Bản đồ hàng hóa 4 nhóm MXV
              </h3>
              <span className="ml-2 text-xs text-slate-400">
                Màu theo % thay đổi • Bấm ô bất kỳ để chạy Dự đoán AI
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {categories.map((cat) => {
              const items = list.filter((x) => x.category === cat);
              return (
                <div
                  key={cat}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.07] dark:bg-obsidian-950/70"
                >
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-300">
                    <span className="text-slate-800 dark:text-slate-200">{cat}</span>
                    <span className="font-mono text-[10.5px] text-slate-400">{items.length} mã</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((it) => {
                      const bg =
                        it.change_pct >= 1.5
                          ? "bg-emerald-600/85 hover:bg-emerald-500"
                          : it.change_pct > 0.03
                            ? "bg-emerald-800/80 hover:bg-emerald-700"
                            : it.change_pct <= -1.5
                              ? "bg-rose-600/85 hover:bg-rose-500"
                              : it.change_pct < -0.03
                                ? "bg-rose-900/80 hover:bg-rose-800"
                                : "bg-zinc-700 hover:bg-zinc-600";
                      return (
                        <button
                          key={it.ticker}
                          type="button"
                          onClick={() => onForecastTicker(it.ticker, it.benchmark_folder)}
                          className={`rounded-lg p-2.5 text-left text-white transition ${bg}`}
                        >
                          <div className="truncate text-xs font-bold">{it.name}</div>
                          <div className="mt-0.5 flex items-baseline justify-between font-mono text-[11px]">
                            <span>{it.price}</span>
                            <span className="font-bold">{fmtPct(it.change_pct)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Liên kết Hàng hóa -> Cổ phiếu Việt Nam */}
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Cổ phiếu Việt Nam liên quan
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Chuỗi giá trị hàng hóa thế giới tác động trực tiếp đến biên lợi nhuận doanh nghiệp niêm yết
          </p>

          <div className="mt-3.5 space-y-3 text-xs">
            {[
              { comm: "Dầu WTI & Brent", codes: ["GAS", "BSR", "PVS", "PVD", "PLX", "OIL"] },
              { comm: "Vàng & Bạc quốc tế", codes: ["PNJ"] },
              { comm: "Quặng, Thép & Kim loại", codes: ["HPG", "HSG", "NKG", "VGS"] },
              { comm: "Đường thô #11", codes: ["SBT", "QNS"] },
              { comm: "Ngô & Khô đậu tương (Thức ăn CN)", codes: ["DBC", "VHC", "ANV", "PAN"] },
              { comm: "Bông sợi & Dệt may", codes: ["TNG"] },
            ].map((row) => (
              <div
                key={row.comm}
                className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-2.5 dark:border-white/[0.06] dark:bg-obsidian-950/65"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-200">{row.comm}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {row.codes.map((code) => {
                    const st = stocks.find((s) => s.code === code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() =>
                          st ? onSelectStock(st) : onForecastTicker(`${code}.VN`, null)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold hover:border-sky-400 dark:border-white/10 dark:bg-obsidian-900"
                      >
                        <span className="text-slate-900 dark:text-white">{code}</span>
                        {st && (
                          <span className={pctColor(st.change_pct)}>
                            {fmtPct(st.change_pct)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bảng Hàng hóa chi tiết */}
      <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { id: "ALL", label: `Tất cả (${list.length})` },
              ...categories.map((c) => ({
                id: c,
                label: `${c} (${list.filter((x) => x.category === c).length})`,
              })),
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCatFilter(p.id)}
                className={`rounded-full border px-3 py-1 font-bold transition ${
                  catFilter === p.id
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                    : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold dark:border-white/[0.08] dark:bg-obsidian-950">
            {(
              [
                { id: "vol", label: "KL" },
                { id: "up", label: "Tăng" },
                { id: "down", label: "Giảm" },
                { id: "name", label: "Tên" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSortBy(st.id)}
                className={`rounded-lg px-2.5 py-1 ${
                  sortBy === st.id
                    ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white"
                    : "text-slate-400"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-400 dark:border-white/[0.08]">
              <tr>
                <th className="py-2.5">Hàng hóa</th>
                <th className="py-2.5">Nhóm</th>
                <th className="py-2.5">Kỳ hạn</th>
                <th className="py-2.5 text-right">Giá</th>
                <th className="py-2.5 text-right">+/-</th>
                <th className="py-2.5 text-right">%</th>
                <th className="py-2.5 text-right">1 tháng</th>
                <th className="py-2.5 text-center">Xu hướng</th>
                <th className="py-2.5 text-right">Đơn vị</th>
                <th className="py-2.5 text-right">Dự đoán</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {filtered.map((c) => (
                <tr key={c.ticker} className="transition hover:bg-sky-500/[0.05]">
                  <td className="py-2.5">
                    <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                    <div className="font-mono text-[10.5px] text-slate-400">{c.ticker}</div>
                  </td>
                  <td className="py-2.5 text-slate-500 dark:text-slate-400">{c.category}</td>
                  <td className="py-2.5 text-slate-500 dark:text-slate-400">{c.contract}</td>
                  <td className={`py-2.5 text-right font-mono font-bold ${pctColor(c.change_pct)}`}>
                    {c.price}
                  </td>
                  <td className={`py-2.5 text-right font-mono ${pctColor(c.change_pct)}`}>
                    {c.change >= 0 ? "+" : ""}
                    {c.change}
                  </td>
                  <td className={`py-2.5 text-right font-mono font-bold ${pctColor(c.change_pct)}`}>
                    {fmtPct(c.change_pct)}
                  </td>
                  <td className={`py-2.5 text-right font-mono ${pctColor(c.ret_1m)}`}>
                    {fmtPct(c.ret_1m)}
                  </td>
                  <td className="py-2.5">
                    <div className="flex justify-center">
                      <SmallSpark values={c.spark} up={c.change_pct >= 0} />
                    </div>
                  </td>
                  <td className="py-2.5 text-right text-slate-400">{c.unit}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onForecastTicker(c.ticker, c.benchmark_folder)}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-bold text-sky-400 transition hover:bg-sky-500/20"
                    >
                      <span>Dự đoán</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   3. CHUYÊN TRANG TÀI SẢN SỐ (/thi-truong/tai-san-so)
   ============================================================================ */
export function CryptoSubPage({
  cryptoAssets,
  watchlist,
  onToggleWatch,
  onForecastTicker,
}: {
  cryptoAssets?: CryptoAssetItem[];
  watchlist: string[];
  onToggleWatch: (ticker: string, e?: React.MouseEvent) => void;
  onForecastTicker: (ticker: string, benchmarkFolder?: string | null) => void;
}) {
  const [filterMode, setFilterMode] = useState<"non_stable" | "all" | "stable">("non_stable");

  const all = cryptoAssets ?? [];
  const nonStable = all.filter((c) => !c.is_stable);
  const stableOnly = all.filter((c) => c.is_stable);

  const totalMcap = all.reduce((s, x) => s + x.market_cap_bn_usd, 0);
  const btc = all.find((x) => x.symbol === "BTC") || all[0];
  const eth = all.find((x) => x.symbol === "ETH") || all[1];
  const stableShare =
    totalMcap > 0
      ? (stableOnly.reduce((s, x) => s + x.market_cap_bn_usd, 0) / totalMcap) * 100
      : 0;
  const btcShare = btc?.dominance_pct ?? 55;
  const ethShare = eth?.dominance_pct ?? 12;
  const restShare = Math.max(0, 100 - btcShare - ethShare - stableShare);

  const adv = nonStable.filter((c) => c.change_24h_pct > 0.03).length;
  const dec = nonStable.filter((c) => c.change_24h_pct < -0.03).length;
  const unch = nonStable.length - adv - dec;

  const displayed =
    filterMode === "non_stable" ? nonStable : filterMode === "stable" ? stableOnly : all;

  return (
    <div className="space-y-5">
      {/* 5 Thẻ KPI Tài sản số chuẩn FireAnt */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Vốn hóa ({all.length} mã dẫn đầu)
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
              {totalMcap.toLocaleString("en-US", { maximumFractionDigits: 0 })}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">tỷ USD</span>
            </div>
            <div className="mt-1 text-[11px] text-emerald-400">Giao dịch liên tục 24/7</div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Giá × lượng cung lưu hành thực tế
          </div>
        </div>

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Tỷ trọng Bitcoin
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-amber-400">
              {btcShare.toFixed(1)}%
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-400">
              Cùng Ethereum: {(btcShare + ethShare).toFixed(1)}%
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
            BTC: {(btc?.market_cap_bn_usd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })} tỷ USD
          </div>
        </div>

        {btc && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Bitcoin (USD)
              </div>
              <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                ${fmtPrice(btc.price)}
              </div>
              <div className={`mt-1 font-mono text-xs font-bold ${pctColor(btc.change_24h_pct)}`}>
                {fmtPct(btc.change_24h_pct)} (24h)
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
              Cao ${fmtPrice(btc.high_24h)} · Thấp ${fmtPrice(btc.low_24h)}
            </div>
          </div>
        )}

        {eth && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Ethereum (USD)
              </div>
              <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                ${fmtPrice(eth.price)}
              </div>
              <div className={`mt-1 font-mono text-xs font-bold ${pctColor(eth.change_24h_pct)}`}>
                {fmtPct(eth.change_24h_pct)} (24h)
              </div>
            </div>
            <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
              Cao ${fmtPrice(eth.high_24h)} · Thấp ${fmtPrice(eth.low_24h)}
            </div>
          </div>
        )}

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Độ rộng ({nonStable.length} mã)
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold">
              <span className="text-emerald-400">{adv}</span> ·{" "}
              <span className="text-red-400">{dec}</span>{" "}
              <span className="font-sans text-xs font-normal text-slate-400">tăng · giảm</span>
            </div>
            <div className="mt-1 inline-flex rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-400">
              {unch} đi ngang
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Không tính stablecoin neo giá USD
          </div>
        </div>
      </section>

      {/* Thanh Tỷ trọng vốn hóa + Bản đồ nhiệt Tài sản số */}
      <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Cấu trúc tỷ trọng vốn hóa thị trường Tài sản số
          </h3>
          <div className="flex flex-wrap gap-3 text-xs font-mono">
            <span className="text-amber-400">● Bitcoin {btcShare.toFixed(1)}%</span>
            <span className="text-indigo-400">● Ethereum {ethShare.toFixed(1)}%</span>
            <span className="text-emerald-400">● Stablecoin {stableShare.toFixed(1)}%</span>
            <span className="text-sky-400">● Altcoins {restShare.toFixed(1)}%</span>
          </div>
        </div>
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-white/10">
          <div style={{ width: `${btcShare}%` }} className="bg-amber-400" />
          <div style={{ width: `${ethShare}%` }} className="bg-indigo-500" />
          <div style={{ width: `${stableShare}%` }} className="bg-emerald-500" />
          <div style={{ width: `${restShare}%` }} className="bg-sky-500" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {nonStable.slice(0, 12).map((c) => {
            const bg =
              c.change_24h_pct >= 3
                ? "bg-emerald-600/85 hover:bg-emerald-500"
                : c.change_24h_pct > 0.05
                  ? "bg-emerald-800/80 hover:bg-emerald-700"
                  : c.change_24h_pct <= -3
                    ? "bg-rose-600/85 hover:bg-rose-500"
                    : c.change_24h_pct < -0.05
                      ? "bg-rose-900/80 hover:bg-rose-800"
                      : "bg-zinc-700 hover:bg-zinc-600";
            return (
              <button
                key={c.symbol}
                type="button"
                onClick={() => onForecastTicker(c.forecast_ticker, null)}
                className={`rounded-xl p-3 text-left text-white transition ${bg}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-extrabold">{c.symbol}</span>
                  <span className="font-mono text-[10.5px] opacity-80">#{c.rank}</span>
                </div>
                <div className="mt-1 font-mono text-xs">${fmtPrice(c.price, c.price < 10)}</div>
                <div className="mt-0.5 font-mono text-[11px] font-bold">
                  {fmtPct(c.change_24h_pct)}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bảng Tài sản số chuẩn FireAnt */}
      <section className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
              Bảng Tài sản số
            </h3>
            <span className="ml-2 text-xs text-slate-400">
              {displayed.length} mã · xếp theo vốn hóa thị trường
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { id: "non_stable", label: `Bỏ stablecoin (${nonStable.length})` },
              { id: "all", label: `Tất cả (${all.length})` },
              { id: "stable", label: `Chỉ stablecoin (${stableOnly.length})` },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setFilterMode(p.id as typeof filterMode)}
                className={`rounded-full border px-3 py-1 font-bold transition ${
                  filterMode === p.id
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                    : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-400 dark:border-white/[0.08]">
              <tr>
                <th className="w-10 py-2.5">#</th>
                <th className="py-2.5">Tên</th>
                <th className="py-2.5 text-right">Giá (USD)</th>
                <th className="py-2.5 text-right">% 24 giờ</th>
                <th className="py-2.5 text-right">% 7 ngày</th>
                <th className="py-2.5 text-right">Vốn hóa (tỷ $)</th>
                <th className="py-2.5 text-right">Tỷ trọng</th>
                <th className="py-2.5 text-right">KL 24 giờ (tỷ $)</th>
                <th className="py-2.5 text-center">7 ngày</th>
                <th className="py-2.5 text-right">Dự đoán</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {displayed.map((c) => {
                const starred = watchlist.includes(c.forecast_ticker);
                return (
                  <tr key={c.symbol} className="transition hover:bg-sky-500/[0.05]">
                    <td className="py-2.5 font-mono text-slate-400">{c.rank}</td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => onToggleWatch(c.forecast_ticker, e)}
                          className="text-slate-400 hover:text-amber-400"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              starred ? "fill-amber-400 text-amber-400" : ""
                            }`}
                          />
                        </button>
                        <div>
                          <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                            {c.symbol}
                          </span>
                          {c.is_stable && (
                            <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.2 text-[9.5px] font-bold text-emerald-400">
                              STABLE
                            </span>
                          )}
                          <div className="text-[10.5px] text-slate-400">{c.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      ${fmtPrice(c.price, c.price < 10)}
                    </td>
                    <td className={`py-2.5 text-right font-mono font-bold ${pctColor(c.change_24h_pct)}`}>
                      {fmtPct(c.change_24h_pct)}
                    </td>
                    <td className={`py-2.5 text-right font-mono ${pctColor(c.change_7d_pct)}`}>
                      {fmtPct(c.change_7d_pct)}
                    </td>
                    <td className="py-2.5 text-right font-mono">
                      {c.market_cap_bn_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-400">
                      {c.dominance_pct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 text-right font-mono">
                      {c.volume_24h_bn_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5">
                      <div className="flex justify-center">
                        <SmallSpark values={c.spark} up={c.change_7d_pct >= 0} />
                      </div>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onForecastTicker(c.forecast_ticker, null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-bold text-sky-400 transition hover:bg-sky-500/20"
                      >
                        <span>Dự đoán</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   4. CHUYÊN TRANG SỰ KIỆN & CỔ TỨC (/thi-truong/su-kien — Khớp ảnh chụp màn hình!)
   ============================================================================ */
export function EventsSubPage({
  eventsFeed,
  stocks,
  watchlist,
  onForecastTicker,
  onSelectStock,
}: {
  eventsFeed?: MarketEventItem[];
  stocks: MarketStockItem[];
  watchlist: string[];
  onForecastTicker: (ticker: string, benchmarkFolder?: string | null) => void;
  onSelectStock: (stock: MarketStockItem) => void;
}) {
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [sortMode, setSortMode] = useState<"date" | "yield">("date");
  const [onlyLiquid1Bn, setOnlyLiquid1Bn] = useState<boolean>(false);
  const [onlyWatchlist, setOnlyWatchlist] = useState<boolean>(false);

  const list = eventsFeed ?? [];
  const cashEvents = list.filter((e) => e.category === "cash_dividend");
  const stockDivEvents = list.filter((e) => e.category === "stock_dividend");
  const rightsEvents = list.filter((e) => e.category === "rights_issue");
  const marketEvents = list.filter((e) => e.category === "market");

  const topYieldCash = useMemo(() => {
    const withYield = cashEvents.filter((e) => (e.yield_pct ?? 0) > 0);
    return [...withYield].sort((a, b) => (b.yield_pct ?? 0) - (a.yield_pct ?? 0));
  }, [cashEvents]);

  // Tính khoảng ngày tuần này (Thứ 2 - Thứ 6) giống hệt ảnh chụp màn hình của người dùng ("Tuần này 30/11 – 04/12")
  const weekInfo = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const mon = new Date(now);
    mon.setDate(now.getDate() + diffToMon);
    const fri = new Date(mon);
    fri.setDate(mon.getDate() + 4);
    const fmtDM = (d: Date) =>
      `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    const monIso = mon.toISOString().slice(0, 10);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const sunIso = sun.toISOString().slice(0, 10);
    const countThisWeek = list.filter((e) => e.ex_date >= monIso && e.ex_date <= sunIso).length;
    return { rangeLabel: `${fmtDM(mon)} – ${fmtDM(fri)}`, countThisWeek };
  }, [list]);

  const filtered = useMemo(() => {
    let rows =
      catFilter === "ALL" ? [...list] : list.filter((e) => e.category === catFilter);
    if (onlyLiquid1Bn) {
      rows = rows.filter((e) => e.category === "market" || (e.value_bn ?? 0) >= 1);
    }
    if (onlyWatchlist) {
      rows = rows.filter(
        (e) =>
          watchlist.includes(e.ticker || "") ||
          watchlist.includes(`${e.code}.VN`) ||
          watchlist.includes(e.code)
      );
    }
    if (sortMode === "yield") {
      rows.sort((a, b) => (b.yield_pct ?? -1) - (a.yield_pct ?? -1));
    } else {
      rows.sort((a, b) => a.ex_date.localeCompare(b.ex_date));
    }
    return rows;
  }, [list, catFilter, onlyLiquid1Bn, onlyWatchlist, sortMode, watchlist]);

  return (
    <div className="space-y-5">
      {/* 5 Thẻ KPI Sự kiện chuẩn FireAnt (Khớp ảnh chụp màn hình: Tuần này | Cổ tức tiền mặt | Cổ tức cổ phiếu | Phát hành thêm | Lịch thị trường) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-900 dark:text-white">
              Tuần này{" "}
              <span className="font-normal text-slate-400">{weekInfo.rangeLabel}</span>
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
              {weekInfo.countThisWeek}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">sự kiện</span>
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Cả đợt theo dõi: <b className="font-mono text-slate-200">{list.length}</b> sự kiện
          </div>
        </div>

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-900 dark:text-white">
              Cổ tức tiền mặt <span className="font-normal text-slate-400">30 ngày tới</span>
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-emerald-400">
              {cashEvents.length}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">mã</span>
            </div>
            {topYieldCash[0] && (
              <div className="mt-1 font-mono text-[11px] text-emerald-400">
                {topYieldCash[0].code} {topYieldCash[0].yield_pct?.toFixed(2)}% cao nhất
              </div>
            )}
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Lợi suất = cổ tức ÷ giá hiện tại
          </div>
        </div>

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-900 dark:text-white">
              Cổ tức cổ phiếu <span className="font-normal text-slate-400">30 ngày tới</span>
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-sky-400">
              {stockDivEvents.length}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">mã</span>
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Giá tham chiếu điều chỉnh ngày GDKHQ
          </div>
        </div>

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-900 dark:text-white">
              Phát hành thêm <span className="font-normal text-slate-400">quyền mua</span>
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold text-purple-400">
              {rightsEvents.length}{" "}
              <span className="font-sans text-xs font-normal text-slate-400">mã</span>
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Cho cổ đông hiện hữu
          </div>
        </div>

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-900 dark:text-white">
              Lịch thị trường <span className="font-normal text-slate-400">sắp tới</span>
            </div>
            <div className="mt-1.5 font-mono text-base font-extrabold text-amber-400">
              {marketEvents[0]?.ex_date || "Thứ 5 tuần 3"}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-300">
              {marketEvents[0]?.code || "Đáo hạn HĐTL VN30"}
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Đáo hạn phái sinh, BCTC, sự kiện DN
          </div>
        </div>
      </section>

      {/* Bố cục 2 cột: Bảng Lịch sự kiện (8 cols) + Cột phải Lợi suất cao & Giải thích GDKHQ (4 cols) */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5 dark:border-white/[0.08]">
            <div>
              <h3 className="inline text-base font-bold text-slate-900 dark:text-white">
                Lịch sự kiện &amp; Quyền cổ đông
              </h3>
              <span className="ml-2 font-mono text-xs text-slate-400">({filtered.length} mục)</span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setOnlyLiquid1Bn((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  onlyLiquid1Bn
                    ? "border-sky-500 bg-sky-500/15 text-sky-400"
                    : "border-slate-200 text-slate-400 dark:border-white/10"
                }`}
              >
                Thanh khoản ≥ 1 tỷ
              </button>
              <button
                type="button"
                onClick={() => setOnlyWatchlist((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  onlyWatchlist
                    ? "border-amber-500 bg-amber-500/15 text-amber-400"
                    : "border-slate-200 text-slate-400 dark:border-white/10"
                }`}
              >
                Chỉ Watchlist
              </button>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 font-bold dark:border-white/[0.08] dark:bg-obsidian-950">
                <button
                  type="button"
                  onClick={() => setSortMode("date")}
                  className={`rounded-md px-2 py-0.5 ${
                    sortMode === "date" ? "bg-sky-500 text-white" : "text-slate-400"
                  }`}
                >
                  Theo ngày
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode("yield")}
                  className={`rounded-md px-2 py-0.5 ${
                    sortMode === "yield" ? "bg-sky-500 text-white" : "text-slate-400"
                  }`}
                >
                  Lợi suất cao
                </button>
              </div>
            </div>
          </div>

          {/* Filter pills */}
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            {[
              { id: "ALL", label: `Tất cả (${list.length})` },
              { id: "cash_dividend", label: `Cổ tức tiền (${cashEvents.length})` },
              { id: "stock_dividend", label: `Cổ tức cổ phiếu (${stockDivEvents.length})` },
              { id: "rights_issue", label: `Phát hành thêm (${rightsEvents.length})` },
              { id: "market", label: `Lịch thị trường & DN (${marketEvents.length})` },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCatFilter(p.id)}
                className={`rounded-full border px-3 py-1 font-bold transition ${
                  catFilter === p.id
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                    : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-400 dark:border-white/[0.08]">
                <tr>
                  <th className="py-2.5">Mã</th>
                  <th className="py-2.5">Sự kiện</th>
                  <th className="py-2.5 text-right">Lợi suất</th>
                  <th className="py-2.5 text-right">Giá hiện tại</th>
                  <th className="py-2.5 text-right">Ngày GDKHQ / TT</th>
                  <th className="py-2.5 text-right">Dự đoán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Không có sự kiện nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filtered.slice(0, 35).map((ev) => {
                    const st = stocks.find((s) => s.code === ev.code);
                    return (
                      <tr key={ev.id} className="transition hover:bg-sky-500/[0.05]">
                        <td className="py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (st) onSelectStock(st);
                              else if (ev.ticker) onForecastTicker(ev.ticker, null);
                            }}
                            className="font-mono font-extrabold text-slate-900 hover:text-sky-400 dark:text-white"
                          >
                            {ev.code}
                          </button>
                          <div className="text-[10px] text-slate-400">{ev.exchange}</div>
                        </td>
                        <td className="max-w-[300px] py-2.5">
                          <span className="mr-1.5 inline-block rounded bg-sky-500/15 px-1.5 py-0.2 text-[10px] font-bold text-sky-400">
                            {ev.category_label}
                          </span>
                          <span className="text-slate-700 dark:text-slate-200">{ev.title}</span>
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold text-emerald-400">
                          {ev.yield_pct ? `${ev.yield_pct.toFixed(2)}%` : ev.ratio_text || "—"}
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                          {ev.stock_price ? fmtPrice(ev.stock_price) : "—"}
                        </td>
                        <td className="py-2.5 text-right font-mono text-[11px]">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {ev.ex_date}
                          </div>
                          {ev.pay_date && ev.pay_date !== ev.ex_date && (
                            <div className="text-[10px] text-slate-400">TT: {ev.pay_date}</div>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          {ev.ticker ? (
                            <button
                              type="button"
                              onClick={() =>
                                onForecastTicker(ev.ticker!, st?.benchmark_folder ?? null)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-bold text-sky-400 hover:bg-sky-500/20"
                            >
                              <span>Dự đoán</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cột phải: Top Cổ tức tiền lợi suất cao + Hướng dẫn GDKHQ */}
        <div className="space-y-4 lg:col-span-4">
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Cổ tức tiền mặt lợi suất cao nhất
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Xếp hạng theo tỷ suất cổ tức tiền ÷ thị giá hiện tại
            </p>
            <div className="mt-3 divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              {topYieldCash.length === 0 ? (
                <div className="py-4 text-slate-400">
                  Đang cập nhật lịch chia cổ tức tiền mặt từ cổng sàn...
                </div>
              ) : (
                topYieldCash.slice(0, 6).map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        {item.code}{" "}
                        <span className="font-sans text-[10.5px] font-normal text-slate-400">
                          • GDKHQ {item.ex_date}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {item.cash_vnd
                          ? `${Math.round(item.cash_vnd).toLocaleString("en-US")} đ/CP`
                          : item.title}
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-500/15 px-2 py-1 font-mono font-bold text-emerald-400">
                      {item.yield_pct?.toFixed(2)}%
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hiểu nhanh: Mua ngày nào để nhận cổ tức?
            </h3>
            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-2.5">
                <b className="text-emerald-400">1. Mua trước ngày GDKHQ:</b> Bạn cần mua khớp lệnh
                chậm nhất vào phiên liền trước <b>Ngày giao dịch không hưởng quyền (GDKHQ)</b> để
                được hưởng quyền.
              </div>
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-2.5">
                <b className="text-amber-400">2. Ngày GDKHQ:</b> Giá tham chiếu cổ phiếu tự động
                điều chỉnh giảm tương ứng với giá trị cổ tức. Mua vào ngày này sẽ không nhận đợt cổ
                tức đó.
              </div>
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.07] p-2.5">
                <b className="text-sky-400">3. Ngày ĐKCC &amp; Thanh toán:</b> Trung tâm lưu ký chốt
                danh sách cổ đông (ĐKCC) và chuyển tiền cổ tức về tài khoản chứng khoán vào ngày
                Thanh toán (TT).
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
   5. CHUYÊN TRANG WATCHLIST (/thi-truong/watchlist)
   ============================================================================ */
export function WatchlistSubPage({
  data,
  watchlist,
  onToggleWatch,
  onForecastTicker,
  onSelectStock,
}: {
  data: MarketOverviewResponse;
  watchlist: string[];
  onToggleWatch: (ticker: string, e?: React.MouseEvent) => void;
  onForecastTicker: (ticker: string, benchmarkFolder?: string | null) => void;
  onSelectStock: (stock: MarketStockItem) => void;
}) {
  const [preset, setPreset] = useState<"custom" | "vn30" | "banks" | "active">("custom");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  const activeStocks = useMemo(() => {
    if (preset === "vn30") return data.stocks.filter((s) => s.is_vn30);
    if (preset === "banks") return data.stocks.filter((s) => s.sector === "Ngân hàng");
    if (preset === "active")
      return [...data.stocks].sort((a, b) => b.value_bn - a.value_bn).slice(0, 12);
    const matched = data.stocks.filter(
      (s) => watchlist.includes(s.ticker) || watchlist.includes(s.code)
    );
    return matched.length > 0 ? matched : data.stocks.filter((s) => s.is_vn30).slice(0, 10);
  }, [data.stocks, preset, watchlist]);

  const adv = activeStocks.filter((s) => s.change_pct > 0.03).length;
  const dec = activeStocks.filter((s) => s.change_pct < -0.03).length;
  const unch = activeStocks.length - adv - dec;
  const avgToday =
    activeStocks.length > 0
      ? activeStocks.reduce((s, x) => s + x.change_pct, 0) / activeStocks.length
      : 0;
  const avg1M =
    activeStocks.length > 0
      ? activeStocks.reduce((s, x) => s + (x.ret_1m ?? 0), 0) / activeStocks.length
      : 0;
  const best = activeStocks.length
    ? [...activeStocks].sort((a, b) => b.change_pct - a.change_pct)[0]
    : null;
  const worst = activeStocks.length
    ? [...activeStocks].sort((a, b) => a.change_pct - b.change_pct)[0]
    : null;
  const fgnSum = activeStocks.reduce((s, x) => s + x.foreign_net_bn, 0);

  const upcomingForList = useMemo(() => {
    const codes = new Set(activeStocks.map((s) => s.code));
    return (data.events_feed ?? []).filter((e) => codes.has(e.code)).slice(0, 6);
  }, [activeStocks, data.events_feed]);

  return (
    <div className="space-y-5">
      {/* 5 Thẻ KPI Watchlist chuẩn FireAnt */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Tăng / Giảm
            </div>
            <div className="mt-1.5 font-mono text-xl font-extrabold">
              <span className="text-emerald-400">{adv}</span> ·{" "}
              <span className="text-red-400">{dec}</span>{" "}
              <span className="font-sans text-xs font-normal text-slate-400">mã</span>
            </div>
            <div className="mt-1 inline-flex rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-400">
              {unch} đứng giá
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Danh sách {activeStocks.length} mã đang xem
          </div>
        </div>

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Bình quân hôm nay (chia đều)
            </div>
            <div className={`mt-1.5 font-mono text-xl font-extrabold ${pctColor(avgToday)}`}>
              {fmtPct(avgToday)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">So với tham chiếu</div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 font-mono text-[11px] text-slate-400 dark:border-white/[0.06]">
            1 tháng bình quân: <span className={pctColor(avg1M)}>{fmtPct(avg1M)}</span>
          </div>
        </div>

        {best && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Tốt nhất danh sách
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                  {best.code}
                </span>
                <span className="font-mono text-xs font-bold text-emerald-400">
                  {fmtPct(best.change_pct)}
                </span>
              </div>
            </div>
            <div className="mt-2.5 truncate border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
              {(best.price / 1000).toFixed(2)} · {best.name}
            </div>
          </div>
        )}

        {worst && (
          <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Kém nhất danh sách
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                  {worst.code}
                </span>
                <span className="font-mono text-xs font-bold text-red-400">
                  {fmtPct(worst.change_pct)}
                </span>
              </div>
            </div>
            <div className="mt-2.5 truncate border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
              {(worst.price / 1000).toFixed(2)} · {worst.name}
            </div>
          </div>
        )}

        <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/90 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/90">
          <div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Khối ngoại ròng (cả danh sách)
            </div>
            <div
              className={`mt-1.5 font-mono text-xl font-extrabold ${
                fgnSum >= 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {data.foreign_real
                ? `${fgnSum >= 0 ? "+" : ""}${fgnSum.toFixed(1)} tỷ`
                : "Chờ cổng sàn"}
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-400 dark:border-white/[0.06]">
            Phiên khớp lệnh gần nhất
          </div>
        </div>
      </section>

      {/* Bố cục 2 cột Watchlist */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: "custom", label: `Danh sách của bạn (${watchlist.length})` },
                { id: "vn30", label: "VN30 mẫu (30)" },
                { id: "banks", label: "Ngân hàng mẫu" },
                { id: "active", label: "Sôi động nhất (12)" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id as typeof preset)}
                  className={`rounded-full border px-3 py-1 font-bold transition ${
                    preset === p.id
                      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                      : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold dark:border-white/[0.08] dark:bg-obsidian-950">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded-lg px-3 py-1 ${
                  viewMode === "table"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white"
                    : "text-slate-400"
                }`}
              >
                Bảng
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`rounded-lg px-3 py-1 ${
                  viewMode === "cards"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white"
                    : "text-slate-400"
                }`}
              >
                Thẻ
              </button>
            </div>
          </div>

          {viewMode === "cards" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeStocks.map((s) => (
                <div
                  key={s.ticker}
                  onClick={() => onSelectStock(s)}
                  className="cursor-pointer rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-sky-400 dark:border-white/[0.08] dark:bg-obsidian-950/70"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                      {s.code}
                    </span>
                    <span className={`font-mono text-xs font-bold ${pctColor(s.change_pct)}`}>
                      {fmtPct(s.change_pct)}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-800 dark:text-slate-200">
                    {(s.price / 1000).toFixed(2)}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">GT {s.value_bn.toFixed(1)} tỷ</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onForecastTicker(s.ticker, s.benchmark_folder);
                      }}
                      className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-400 hover:bg-sky-500/20"
                    >
                      Dự đoán
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-400 dark:border-white/[0.08]">
                  <tr>
                    <th className="py-2.5">Mã</th>
                    <th className="py-2.5 text-right">Giá</th>
                    <th className="py-2.5 text-right">%</th>
                    <th className="py-2.5 text-right">GT (tỷ)</th>
                    <th className="py-2.5 text-right">NN ròng (tỷ)</th>
                    <th className="py-2.5 text-right">1 tháng</th>
                    <th className="py-2.5 text-center">Trong phiên</th>
                    <th className="py-2.5 text-right">Dự đoán</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {activeStocks.map((s) => {
                    const starred = watchlist.includes(s.ticker);
                    return (
                      <tr
                        key={s.ticker}
                        onClick={() => onSelectStock(s)}
                        className="cursor-pointer transition hover:bg-sky-500/[0.05]"
                      >
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => onToggleWatch(s.ticker, e)}
                              className="text-slate-400 hover:text-amber-400"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  starred ? "fill-amber-400 text-amber-400" : ""
                                }`}
                              />
                            </button>
                            <div>
                              <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                                {s.code}
                              </span>
                              <div className="max-w-[180px] truncate text-[10.5px] text-slate-400">
                                {s.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={`py-2.5 text-right font-mono font-bold ${pctColor(s.change_pct)}`}>
                          {(s.price / 1000).toFixed(2)}
                        </td>
                        <td className={`py-2.5 text-right font-mono font-bold ${pctColor(s.change_pct)}`}>
                          {fmtPct(s.change_pct)}
                        </td>
                        <td className="py-2.5 text-right font-mono">{s.value_bn.toFixed(1)}</td>
                        <td
                          className={`py-2.5 text-right font-mono ${
                            s.foreign_net_bn >= 0 ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {data.foreign_real
                            ? `${s.foreign_net_bn >= 0 ? "+" : ""}${s.foreign_net_bn.toFixed(1)}`
                            : "—"}
                        </td>
                        <td className={`py-2.5 text-right font-mono ${pctColor(s.ret_1m ?? 0)}`}>
                          {fmtPct(s.ret_1m ?? 0)}
                        </td>
                        <td className="py-2.5">
                          <div className="flex justify-center">
                            <SmallSpark values={s.spark ?? []} up={s.change_pct >= 0} />
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onForecastTicker(s.ticker, s.benchmark_folder);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-bold text-sky-400 hover:bg-sky-500/20"
                          >
                            <span>Dự đoán</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Cột phải: Đáng chú ý & Sự kiện của danh sách này */}
        <div className="space-y-4 lg:col-span-4">
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Đáng chú ý trong danh sách
            </h3>
            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {best && (
                <p>
                  • <b className="font-mono text-white">{best.code}</b> dẫn đầu đà tăng (
                  <span className="font-mono text-emerald-400">{fmtPct(best.change_pct)}</span>) với
                  giá trị khớp <b className="font-mono">{best.value_bn.toFixed(1)} tỷ</b>.
                </p>
              )}
              {worst && (
                <p>
                  • <b className="font-mono text-white">{worst.code}</b> chịu áp lực điều chỉnh (
                  <span className="font-mono text-red-400">{fmtPct(worst.change_pct)}</span>).
                </p>
              )}
              <p>
                • Bấm nút <b>Dự đoán</b> ở cuối bất kỳ dòng cổ phiếu nào để kích hoạt mô hình{" "}
                <b>Stationary Hybrid Prophet-LSTM</b> và dải hội tụ Monte Carlo 95%.
              </p>
            </div>
          </div>

          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/90">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Sự kiện sắp tới của danh sách này
            </h3>
            <div className="mt-3 divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              {upcomingForList.length === 0 ? (
                <div className="py-4 text-slate-400">
                  Chưa ghi nhận lịch chốt quyền cổ tức mới trong 30 ngày tới cho các mã trong danh sách này.
                </div>
              ) : (
                upcomingForList.map((ev) => (
                  <div key={ev.id} className="py-2.5">
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold text-slate-900 dark:text-white">{ev.code}</span>
                      <span className="text-sky-400">{ev.ex_date}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{ev.title}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
