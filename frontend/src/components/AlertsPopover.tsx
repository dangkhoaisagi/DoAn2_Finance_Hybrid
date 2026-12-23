"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, Loader2, Plus, Trash2, X } from "lucide-react";
import { MarketStockItem, PriceAlertItem } from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

const CONDITION_LABELS: Record<PriceAlertItem["condition_type"], string> = {
  price_above: "Giá vượt lên ≥",
  price_below: "Giá lùi xuống ≤",
  rsi_below: "RSI(14) quá bán ≤",
  rsi_above: "RSI(14) quá mua ≥",
  change_pct_above: "Tăng trong phiên (%) ≥",
};

export default function AlertsPopover({
  authToken,
  marketStocks,
  onSelectTicker,
}: {
  authToken: string | null;
  marketStocks: MarketStockItem[];
  onSelectTicker: (ticker: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<PriceAlertItem[]>([]);
  const [triggeredCount, setTriggeredCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [smtpReady, setSmtpReady] = useState<boolean>(false);

  const [ticker, setTicker] = useState("FPT.VN");
  const [condType, setCondType] = useState<PriceAlertItem["condition_type"]>("price_above");
  const [threshold, setThreshold] = useState("140000");
  const [note, setNote] = useState("");

  const fetchAlerts = useCallback(async () => {
    try {
      const headers: Record<string, string> = authToken
        ? { Authorization: `Bearer ${authToken}` }
        : {};
      const res = await fetch("/api/alerts", { headers });
      if (res.ok) {
        const d = await res.json();
        setAlerts(d.alerts || []);
        setTriggeredCount(d.triggered_count || 0);
        setSmtpReady(Boolean(d.smtp_configured));
      }
    } catch {}
  }, [authToken]);

  useEffect(() => {
    fetchAlerts();
    const id = setInterval(fetchAlerts, 30000);
    return () => clearInterval(id);
  }, [fetchAlerts]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(threshold);
    if (Number.isNaN(num)) return;
    setCreating(true);
    setActionError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ticker,
          condition_type: condType,
          threshold: num,
          note: note.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setAlerts(d.alerts || []);
        setTriggeredCount(d.triggered_count || 0);
        setNote("");
      } else {
        setActionError(d.error || "Không thể tạo cảnh báo.");
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    setLoading(true);
    setActionError(null);
    try {
      const headers: Record<string, string> = authToken
        ? { Authorization: `Bearer ${authToken}` }
        : {};
      const res = await fetch(`/api/alerts/${id}`, { method: "DELETE", headers });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setAlerts(d.alerts || []);
        setTriggeredCount(d.triggered_count || 0);
      } else {
        setActionError(d.error || "Không thể xóa cảnh báo này.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTickerChange = (tk: string) => {
    setTicker(tk);
    const found = marketStocks.find((s) => s.ticker === tk);
    if (found && condType.startsWith("price")) {
      setThreshold(String(Math.round(found.price * 1.02)));
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) fetchAlerts();
        }}
        title="Cảnh báo Giá & Tín hiệu AI (Azure SQL)"
        aria-label="Cảnh báo Giá & Tín hiệu AI"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition hover:border-sky-400 dark:border-white/[0.12] dark:bg-[#151C2C] dark:text-slate-200"
      >
        <Bell className="h-4 w-4" />
        {triggeredCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-extrabold text-white shadow">
            {triggeredCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed right-3 top-16 z-50 w-[360px] max-w-[94vw] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-white/[0.12] dark:bg-[#111622] sm:absolute sm:right-0 sm:top-11">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-white/[0.08]">
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                🔔 Cảnh báo Giá &amp; Tín hiệu AI
              </div>
              <div className="text-[10.5px] text-slate-400">
                Đồng bộ đám mây • Khớp {triggeredCount}/{alerts.length} điều kiện
                {smtpReady ? " • Gmail Auto-Notify bật" : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Form thêm cảnh báo mới */}
          <form onSubmit={handleAdd} className="mt-3 space-y-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-[#090C12]">
            <div className="grid grid-cols-12 gap-1.5">
              <select
                value={ticker}
                onChange={(e) => handleSelectTickerChange(e.target.value)}
                className="col-span-5 h-8 rounded-lg border border-slate-200 bg-white px-2 font-mono text-[11px] font-bold text-slate-900 dark:border-white/[0.1] dark:bg-[#131823] dark:text-white"
              >
                {(marketStocks.length > 0
                  ? marketStocks.map((s) => ({ tk: s.ticker, lb: s.code }))
                  : [
                      { tk: "FPT.VN", lb: "FPT" },
                      { tk: "VCB.VN", lb: "VCB" },
                      { tk: "HPG.VN", lb: "HPG" },
                    ]
                ).map((x) => (
                  <option key={x.tk} value={x.tk}>
                    {x.lb}
                  </option>
                ))}
                <option value="GC=F">GC=F (Vàng)</option>
                <option value="BTC-USD">BTC-USD</option>
              </select>

              <select
                value={condType}
                onChange={(e) => {
                  const next = e.target.value as PriceAlertItem["condition_type"];
                  setCondType(next);
                  if (next === "rsi_below") setThreshold("35");
                  else if (next === "rsi_above") setThreshold("70");
                  else if (next === "change_pct_above") setThreshold("2.0");
                }}
                className="col-span-7 h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-900 dark:border-white/[0.1] dark:bg-[#131823] dark:text-white"
              >
                {Object.entries(CONDITION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 gap-1.5">
              <input
                type="number"
                step="any"
                required
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                placeholder="Ngưỡng..."
                className="col-span-4 h-8 rounded-lg border border-slate-200 bg-white px-2 font-mono text-[11px] font-bold text-slate-900 dark:border-white/[0.1] dark:bg-[#131823] dark:text-white"
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú (tùy chọn)..."
                className="col-span-6 h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-900 dark:border-white/[0.1] dark:bg-[#131823] dark:text-white"
              />
              <button
                type="submit"
                disabled={creating}
                className="col-span-2 flex h-8 items-center justify-center rounded-lg bg-[#157cff] text-white hover:bg-[#2898f1] disabled:opacity-50"
                title="Tạo cảnh báo"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-4 w-4" />}
              </button>
            </div>
          </form>

          {actionError && (
            <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-400">
              {actionError}
            </div>
          )}

          {/* Danh sách cảnh báo */}
          <div className="mt-3 max-h-[270px] space-y-2 overflow-y-auto pr-0.5">
            {alerts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Chưa có cảnh báo nào. Tạo điều kiện phía trên để hệ thống canh tự động.
              </div>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-xl border p-2.5 text-xs transition ${
                    a.triggered
                      ? "border-emerald-500/40 bg-emerald-500/[0.09]"
                      : "border-slate-200 bg-slate-50/70 dark:border-white/[0.08] dark:bg-white/[0.02]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTicker(a.ticker);
                        setOpen(false);
                      }}
                      className="text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                          {a.ticker.replace(".VN", "")}
                        </span>
                        {a.triggered ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                            <CheckCircle2 className="h-2.5 w-2.5" /> ĐÃ KHỚP
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] text-slate-400">
                            Đang canh
                          </span>
                        )}
                        {a.email_notified && (
                          <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[9.5px] font-semibold text-sky-400">
                            Đã báo Gmail
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {CONDITION_LABELS[a.condition_type]}{" "}
                        <b className="font-mono text-sky-400">
                          {a.condition_type.includes("pct")
                            ? `${a.threshold}%`
                            : a.condition_type.includes("rsi")
                              ? a.threshold.toFixed(1)
                              : fmtPrice(a.threshold, a.threshold < 10)}
                        </b>{" "}
                        <span className="text-slate-400">
                          (Hiện tại:{" "}
                          <b className="font-mono text-slate-900 dark:text-white">
                            {a.condition_type.includes("pct")
                              ? `${a.current_value}%`
                              : a.condition_type.includes("rsi")
                                ? a.current_value.toFixed(1)
                                : fmtPrice(a.current_value, a.current_value < 10)}
                          </b>
                          )
                        </span>
                      </div>
                      {a.note && (
                        <div className="mt-0.5 text-[10.5px] text-slate-400">{a.note}</div>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleDelete(a.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-500/15 hover:text-red-400"
                      title="Xóa cảnh báo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
