"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Ban,
  BarChart3,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  Gauge,
  History,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  User,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import {
  AdminOverviewResponse,
  AdminUserRow,
  AuditLogItem,
  AuthUser,
  ForecastHistoryItem,
  PriceAlertItem,
} from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";

type AdminSection = "overview" | "users" | "moderation" | "logs" | "settings";

interface ModPostItem {
  id: string;
  author: string;
  role: string;
  time: string;
  title: string;
  content: string;
  tickers: string[];
  likes: number;
  comments: { id: string; author: string; text: string; time: string }[];
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

/** Mini Sparkline cho 6 thẻ KPI trên đầu Dashboard Admin */
function KpiMiniSpark({ values, color }: { values: number[]; color: string }) {
  if (!values || values.length < 2) return null;
  const mn = Math.min(...values);
  const mx = Math.max(...values);
  const sp = mx - mn || 1;
  const w = 78;
  const h = 28;
  const pts = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * w).toFixed(1)},${(
          h -
          3 -
          ((v - mn) / sp) * (h - 6)
        ).toFixed(1)}`
    )
    .join(" L ");
  const area = `M ${pts} L ${w},${h} L 0,${h} Z`;
  const gid = `kpiSpk-${color.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-20 shrink-0 overflow-visible">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0.0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path
        d={`M ${pts}`}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Đồ thị Đa tuyến Miền sáng 14 Ngày kiểu Vercel / Datadog Observability */
function SystemTrafficAreaChart({
  series,
}: {
  series: { date: string; api_requests: number; sql_queries: number; ai_jobs: number }[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showApi, setShowApi] = useState(true);
  const [showSql, setShowSql] = useState(true);
  const [showAi, setShowAi] = useState(true);

  if (!series || series.length < 2) return null;

  const W = 680;
  const H = 255;
  const padL = 40;
  const padR = 18;
  const padT = 16;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals: number[] = [10];
  series.forEach((s) => {
    if (showApi) allVals.push(s.api_requests);
    if (showSql) allVals.push(s.sql_queries);
    if (showAi) allVals.push(s.ai_jobs * 12);
  });
  const yMax = Math.max(...allVals) * 1.12;
  const xOf = (i: number) => padL + (i / (series.length - 1)) * plotW;
  const yOf = (v: number) => padT + (1 - v / (yMax || 1)) * plotH;

  const buildSmoothPath = (vals: number[]) => {
    if (vals.length === 0) return "";
    let d = `M ${xOf(0).toFixed(1)} ${yOf(vals[0]).toFixed(1)}`;
    for (let i = 0; i < vals.length - 1; i++) {
      const x0 = xOf(i);
      const y0 = yOf(vals[i]);
      const x1 = xOf(i + 1);
      const y1 = yOf(vals[i + 1]);
      const cx = (x0 + x1) / 2;
      d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const apiLine = buildSmoothPath(series.map((s) => s.api_requests));
  const apiArea = `${apiLine} L ${xOf(series.length - 1).toFixed(1)} ${padT + plotH} L ${padL} ${padT + plotH} Z`;

  const sqlLine = buildSmoothPath(series.map((s) => s.sql_queries));
  const sqlArea = `${sqlLine} L ${xOf(series.length - 1).toFixed(1)} ${padT + plotH} L ${padL} ${padT + plotH} Z`;

  const aiLine = buildSmoothPath(series.map((s) => s.ai_jobs * 12));

  const cur = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Lưu lượng API, Truy vấn Đám mây Azure SQL &amp; Tải Huấn luyện AI (14 Ngày)
          </h3>
          <p className="text-[11px] text-slate-400">
            Rê chuột trên đồ thị để soi chi tiết từng ngày • Đường cong nội suy mượt thời gian thực
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setShowApi((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${
              showApi
                ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                : "border-white/10 text-slate-500"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#05e6fd]" /> Lưu lượng API
          </button>
          <button
            type="button"
            onClick={() => setShowSql((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${
              showSql
                ? "border-purple-400/50 bg-purple-500/15 text-purple-300"
                : "border-white/10 text-slate-500"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#A855F7]" /> Azure SQL
          </button>
          <button
            type="button"
            onClick={() => setShowAi((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition ${
              showAi
                ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                : "border-white/10 text-slate-500"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Tác vụ AI (x12)
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-[#070B14] p-2.5">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rx = ((e.clientX - rect.left) / rect.width) * W;
            const ratio = Math.max(0, Math.min(1, (rx - padL) / plotW));
            setHoverIdx(Math.round(ratio * (series.length - 1)));
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="admApiGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#05e6fd" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#157cff" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="admSqlGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A855F7" stopOpacity={0.26} />
              <stop offset="100%" stopColor="#6366F1" stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((r, idx) => {
            const val = Math.round(yMax * r);
            const y = yOf(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke="rgba(148,163,184,0.09)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {series.map((s, idx) =>
            idx % 2 === 0 || idx === series.length - 1 ? (
              <text
                key={s.date}
                x={xOf(idx)}
                y={H - 8}
                textAnchor="middle"
                fill="#64748B"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                {s.date}
              </text>
            ) : null
          )}

          {showSql && (
            <>
              <path d={sqlArea} fill="url(#admSqlGrad)" />
              <path d={sqlLine} fill="none" stroke="#A855F7" strokeWidth={2.2} />
            </>
          )}

          {showApi && (
            <>
              <path d={apiArea} fill="url(#admApiGrad)" />
              <path d={apiLine} fill="none" stroke="#05e6fd" strokeWidth={2.5} />
            </>
          )}

          {showAi && (
            <path
              d={aiLine}
              fill="none"
              stroke="#10B981"
              strokeWidth={2}
              strokeDasharray="5 3"
            />
          )}

          {hoverIdx !== null && cur && (
            <g>
              <line
                x1={xOf(hoverIdx)}
                x2={xOf(hoverIdx)}
                y1={padT}
                y2={padT + plotH}
                stroke="#38BDF8"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {showApi && (
                <circle
                  cx={xOf(hoverIdx)}
                  cy={yOf(cur.api_requests)}
                  r={4.5}
                  fill="#05e6fd"
                  stroke="#070B14"
                  strokeWidth={2}
                />
              )}
              {showSql && (
                <circle
                  cx={xOf(hoverIdx)}
                  cy={yOf(cur.sql_queries)}
                  r={4.5}
                  fill="#A855F7"
                  stroke="#070B14"
                  strokeWidth={2}
                />
              )}
              {showAi && (
                <circle
                  cx={xOf(hoverIdx)}
                  cy={yOf(cur.ai_jobs * 12)}
                  r={4}
                  fill="#10B981"
                  stroke="#070B14"
                  strokeWidth={2}
                />
              )}
            </g>
          )}
        </svg>

        {cur && (
          <div className="pointer-events-none absolute left-14 top-3 rounded-xl border border-white/15 bg-[#0D1322]/95 px-3.5 py-2 font-mono text-[11px] text-white shadow-2xl backdrop-blur">
            <div className="mb-1 font-sans text-xs font-extrabold text-sky-400">
              Ngày {cur.date}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[#05e6fd]">API: {cur.api_requests} req</span>
              <span className="text-purple-400">SQL: {cur.sql_queries} truy vấn</span>
              <span className="text-emerald-400">AI: {cur.ai_jobs} phiên</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Đồ thị Vành khuyên Donut phân bổ 11 bảng trên Azure SQL */
function SqlStorageDonutChart({
  items,
}: {
  items: { group: string; count: number; color: string }[];
}) {
  const total = Math.max(
    1,
    items.reduce((acc, x) => acc + x.count, 0)
  );
  const R = 56;
  const C = 2 * Math.PI * R;
  let offsetAcc = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={R}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="16"
          />
          {items.map((it) => {
            const frac = it.count / total;
            const seg = Math.max(2, frac * C);
            const dashOffset = -offsetAcc;
            offsetAcc += frac * C;
            return (
              <circle
                key={it.group}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={it.color}
                strokeWidth="16"
                strokeDasharray={`${seg} ${C}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {total}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Bản ghi Cloud
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5 text-xs">
        {items.map((it) => {
          const pct = ((it.count / total) * 100).toFixed(1);
          return (
            <div key={it.group} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 truncate text-slate-700 dark:text-slate-200">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: it.color }}
                  />
                  <span className="truncate">{it.group}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                  {it.count} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                <div
                  className="prog-grow h-full rounded-full"
                  style={{ width: `${Math.max(4, Number(pct))}%`, backgroundColor: it.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminTab({
  authUser,
  authToken,
}: {
  authUser: AuthUser | null;
  authToken: string | null;
}) {
  const [section, setSection] = useState<AdminSection>("overview");
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [posts, setPosts] = useState<ModPostItem[]>([]);
  const [forecasts, setForecasts] = useState<ForecastHistoryItem[]>([]);
  const [alerts, setAlerts] = useState<PriceAlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [autoSync, setAutoSync] = useState<boolean>(true);
  const [hoverBarIdx, setHoverBarIdx] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "user" | "locked">("all");

  const [newUsername, setNewUsername] = useState("");
  const [newDisplay, setNewDisplay] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"user" | "admin">("user");

  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");

  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");

  const headers = useMemo(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) h["Authorization"] = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const notify = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchAllAdminData = useCallback(
    async (silent = false) => {
      if (!authToken) return;
      if (!silent) setLoading(true);
      try {
        const [ovRes, usRes, poRes, fcRes, alRes, lgRes] = await Promise.all([
          fetch("/api/admin/overview", { headers }),
          fetch("/api/admin/users", { headers }),
          fetch("/api/community/posts", { headers }),
          fetch("/api/forecast-history", { headers }),
          fetch("/api/alerts", { headers }),
          fetch("/api/admin/audit-logs", { headers }),
        ]);
        if (ovRes.ok) setOverview(await ovRes.json());
        if (usRes.ok) {
          const d = await usRes.json();
          setUsers(d.users || []);
        }
        if (poRes.ok) {
          const d = await poRes.json();
          setPosts(d.posts || []);
        }
        if (fcRes.ok) {
          const d = await fcRes.json();
          setForecasts(d.items || []);
        }
        if (alRes.ok) {
          const d = await alRes.json();
          setAlerts(d.alerts || []);
        }
        if (lgRes.ok) {
          const d = await lgRes.json();
          setAuditLogs(d.logs || []);
        }
      } catch {
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [authToken, headers]
  );

  useEffect(() => {
    fetchAllAdminData(false);
  }, [fetchAllAdminData]);

  useEffect(() => {
    if (!autoSync || section !== "overview") return;
    const id = setInterval(() => fetchAllAdminData(true), 12000);
    return () => clearInterval(id);
  }, [autoSync, section, fetchAllAdminData]);

  if (!authUser || !authUser.is_admin) {
    return (
      <div className="rounded-3xl border border-amber-500/35 bg-amber-500/10 p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
        <h2 className="mt-3 text-lg font-extrabold text-white">
          Khu vực dành riêng cho Quản trị viên Hệ thống
        </h2>
        <p className="mt-1 text-xs text-slate-300">
          Vui lòng đăng nhập bằng tài khoản Quản trị viên (Admin) để truy cập Trung tâm Điều hành.
        </p>
      </div>
    );
  }

  const runMaintenance = async (action: string) => {
    setBusyAction(action);
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "POST",
        headers,
        body: JSON.stringify({ action }),
      });
      const d = await res.json();
      notify(Boolean(res.ok && d.ok !== false), d.message || d.error || "Đã thực thi.");
      fetchAllAdminData(true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim()) return;
    setBusyAction("create_user");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers,
        body: JSON.stringify({
          username: newUsername.trim(),
          display_name: newDisplay.trim() || newUsername.trim(),
          email: newEmail.trim(),
          password: newPassword,
          user_role: newRole,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(false, d.error || "Không tạo được tài khoản.");
        return;
      }
      setUsers(d.users || []);
      setNewUsername("");
      setNewDisplay("");
      setNewEmail("");
      setNewPassword("");
      notify(true, `Đã tạo tài khoản @${d.created?.username} thành công.`);
      fetchAllAdminData(true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleUserAction = async (userId: number, action: string, value = "") => {
    setBusyAction(`${action}_${userId}`);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ action, value }),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(false, d.error || "Thao tác thất bại.");
        return;
      }
      setUsers(d.users || []);
      notify(true, d.message || "Đã cập nhật thành viên.");
      setResetTargetId(null);
      setResetPasswordVal("");
      fetchAllAdminData(true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteUser = async (userId: number, uname: string) => {
    setBusyAction(`del_${userId}`);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "DELETE",
        headers,
      });
      const d = await res.json();
      if (!res.ok) {
        notify(false, d.error || "Không xóa được tài khoản.");
        return;
      }
      setUsers(d.users || []);
      notify(true, `Đã xóa tài khoản @${uname}.`);
      fetchAllAdminData(true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    const res = await fetch(`/api/community/posts/${postId}`, {
      method: "DELETE",
      headers,
    });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      notify(true, `Đã xóa bài viết #${postId}.`);
      fetchAllAdminData(true);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    const res = await fetch(`/api/admin/comments/${commentId}`, {
      method: "DELETE",
      headers,
    });
    if (res.ok) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
            : p
        )
      );
      notify(true, `Đã xóa bình luận #${commentId}.`);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annBody.trim()) return;
    setBusyAction("announce");
    try {
      const res = await fetch("/api/community/posts", {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: `📢 [THÔNG BÁO HỆ THỐNG] ${annTitle.trim() || "Cập nhật từ Quản trị viên"}`,
          content: annBody.trim(),
          tickers: ["VN30"],
          sentiment: "bullish",
          ai_note: "Thông báo chính thức từ Ban Quản trị Hệ thống FinQuant PRO.",
        }),
      });
      if (res.ok) {
        setAnnTitle("");
        setAnnBody("");
        notify(true, "Đã phát thông báo hệ thống lên Cộng đồng.");
        fetchAllAdminData(true);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteForecast = async (fid: number) => {
    const res = await fetch(`/api/admin/forecasts/${fid}`, {
      method: "DELETE",
      headers,
    });
    if (res.ok) {
      setForecasts((prev) => prev.filter((f) => f.id !== fid));
      notify(true, `Đã xóa bản ghi dự báo #${fid}.`);
    }
  };

  const handleDeleteAlert = async (aid: number) => {
    const res = await fetch(`/api/alerts/${aid}`, {
      method: "DELETE",
      headers,
    });
    if (res.ok) {
      setAlerts((prev) => prev.filter((a) => a.id !== aid));
      notify(true, `Đã xóa cảnh báo #${aid}.`);
    }
  };

  const filteredUsers = users.filter((u) => {
    if (roleFilter === "admin" && !u.is_admin) return false;
    if (roleFilter === "user" && u.is_admin) return false;
    if (roleFilter === "locked" && !u.is_locked) return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.display_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const tel = overview?.telemetry;
  const latBars = tel?.latency_bars || [];
  const maxBarMs = Math.max(...latBars.map((b) => b.ms), 100);
  const healthPct = tel?.health_score ?? 99.6;

  const sectionMeta: Record<AdminSection, { title: string; subtitle: string }> = {
    overview: {
      title: "Đồ thị Giám sát & Sức khỏe Hệ thống",
      subtitle: "Phân tích lưu lượng thời gian thực, phổ độ trễ API và tỷ trọng lưu trữ đám mây Azure SQL",
    },
    users: {
      title: "Quản lý Thành viên & Phân quyền (User / Admin)",
      subtitle: "Tạo tài khoản, phân tách rõ vai trò User và Admin, khóa bảo mật và đặt lại mật khẩu trực tiếp",
    },
    moderation: {
      title: "Kiểm duyệt Nội dung Cộng đồng",
      subtitle: "Phát thông báo chính thức và quản lý bài thảo luận, bình luận trên toàn hệ thống",
    },
    logs: {
      title: "Nhật ký Bảo mật Audit & Dữ liệu AI",
      subtitle: "Theo dõi vết thao tác quản trị, lịch sử dự báo Live AI và danh sách cảnh báo giá",
    },
    settings: {
      title: "Hạ tầng Đám mây, SMTP & Bảo trì",
      subtitle: "Giám sát kết nối Azure SQL, Gmail SMTP, lưu trữ CloudFile và giải phóng bộ nhớ đệm RAM",
    },
  };

  const navItems: {
    id: AdminSection;
    label: string;
    sub: string;
    badge: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "overview",
      label: "Đồ thị & Sức khỏe",
      sub: "Observability & SLA",
      badge: "LIVE",
      icon: <BarChart3 className="h-4 w-4 shrink-0" />,
    },
    {
      id: "users",
      label: "Quản lý Thành viên",
      sub: "Phân quyền & Bảo mật",
      badge: String(users.length),
      icon: <Users className="h-4 w-4 shrink-0" />,
    },
    {
      id: "moderation",
      label: "Kiểm duyệt Cộng đồng",
      sub: "Bài viết & Thông báo",
      badge: String(posts.length),
      icon: <ShieldCheck className="h-4 w-4 shrink-0" />,
    },
    {
      id: "logs",
      label: "Nhật ký Audit & AI",
      sub: "Truy vết & Bản ghi",
      badge: String(auditLogs.length),
      icon: <History className="h-4 w-4 shrink-0" />,
    },
    {
      id: "settings",
      label: "Hạ tầng & Bảo trì",
      sub: "Azure SQL, CloudFile & SMTP",
      badge: overview?.smtp.configured ? "OK" : "CFG",
      icon: <Wrench className="h-4 w-4 shrink-0" />,
    },
  ];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      {/* ================= CỘT TRÁI (3 COLS): SIDEBAR DỌC TỪ TRÊN XUỐNG ================= */}
      <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-3">
        {/* Thẻ Định danh Admin + Menu Dọc */}
        <div className="bento-card overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-xl dark:border-white/[0.08] dark:bg-[#0D121E]">
          {/* Thông tin Quản trị viên */}
          <div className="flex items-center gap-3 border-b border-slate-200/80 pb-3.5 dark:border-white/[0.08]">
            {authUser.avatar_url ? (
              <img
                src={authUser.avatar_url}
                alt={authUser.display_name}
                className="h-10 w-10 shrink-0 rounded-xl border border-amber-400/40 object-cover shadow-md"
              />
            ) : (
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${authUser.avatar_bg} font-mono text-xs font-extrabold text-white shadow-md`}
              >
                {authUser.initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                {authUser.display_name}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-amber-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>@{authUser.username} • ADMIN</span>
              </div>
            </div>
          </div>

          {/* DANH MỤC ĐIỀU HƯỚNG XẾP DỌC TỪ TRÊN XUỐNG */}
          <div className="mt-3">
            <div className="mb-2 px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Phân hệ Quản trị
            </div>
            <nav className="flex flex-col space-y-1.5">
              {navItems.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`group relative flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                      active
                        ? "bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-white shadow-lg shadow-blue-600/25"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-500 group-hover:text-sky-400 dark:bg-white/[0.05] dark:text-slate-400"
                        }`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold leading-tight">
                          {item.label}
                        </div>
                        <div
                          className={`truncate text-[10px] ${
                            active ? "text-sky-100/85" : "text-slate-400"
                          }`}
                        >
                          {item.sub}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                        active
                          ? "bg-white/25 text-white"
                          : item.badge === "LIVE"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-slate-200/80 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Điều khiển Đồng bộ Realtime nằm gọn cuối Sidebar dọc */}
          <div className="mt-4 space-y-2 border-t border-slate-200/80 pt-3.5 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setAutoSync((v) => !v)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition ${
                autoSync
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
                  : "border-slate-200 text-slate-400 dark:border-white/10"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5" /> Live Telemetry
              </span>
              <span className="font-mono text-[10.5px]">{autoSync ? "BẬT 12s" : "TẮT"}</span>
            </button>

            <button
              type="button"
              onClick={() => fetchAllAdminData(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 transition hover:border-sky-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-sky-400" : ""}`} />
              <span>Làm mới Dữ liệu</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ================= CỘT PHẢI (9 COLS): KHÔNG GIAN QUẢN TRỊ CHÍNH ================= */}
      <div className="min-w-0 space-y-5 lg:col-span-9">
        {/* Thanh Tiêu đề Phân hệ hiện tại */}
        <section className="bento-card relative overflow-hidden rounded-2xl border border-sky-500/25 bg-gradient-to-r from-[#0B1222] via-[#0F172A] to-[#131126] px-6 py-4 text-white shadow-xl">
          <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-sky-400">
                <span className="live-pulse-dot" />
                <span>ADMIN COMMAND CENTER</span>
              </div>
              <h1 className="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">
                {sectionMeta[section].title}
              </h1>
              <p className="mt-0.5 text-xs text-slate-300">{sectionMeta[section].subtitle}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 text-right font-mono text-[11px]">
              <div className="text-[10px] text-slate-400">CSDL Đám mây</div>
              <div className="font-bold text-emerald-400">
                {overview?.db.database || "Finance_Hybrid_DB"}
              </div>
            </div>
          </div>
        </section>

        {toast && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
              toast.ok
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-rose-500/40 bg-rose-500/15 text-rose-300"
            }`}
          >
            {toast.text}
          </div>
        )}

      {/* ================= PHÂN HỆ 1: EXECUTIVE OBSERVABILITY DASHBOARD ================= */}
      {section === "overview" && overview && (
        <div className="space-y-5">
          {/* 6 Thẻ KPI Hiện đại kèm Sparkline Động (3 cột x 2 hàng cân đối trong khung 9 cols) */}
          <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-3">
            {[
              {
                label: "Tổng Requests API",
                val: (tel?.total_requests ?? 128).toLocaleString("en-US"),
                sub: `Tỷ lệ lỗi: ${tel?.error_rate_pct ?? 0}%`,
                color: "#05e6fd",
                spark: tel?.traffic_14d.map((d) => d.api_requests) || [120, 145, 160, 190, 215],
              },
              {
                label: "Độ trễ Phản hồi TB",
                val: `${tel?.avg_latency_ms ?? 42} ms`,
                sub: `P95: ${tel?.p95_latency_ms ?? 96} ms`,
                color: "#10B981",
                spark: latBars.slice(-10).map((b) => b.ms),
              },
              {
                label: "Thành viên Cloud",
                val: String(overview.stats.total_users),
                sub: `${overview.stats.active_sessions} phiên đang mở`,
                color: "#38BDF8",
                spark: [2, 3, 3, 4, 5, Math.max(5, overview.stats.total_users * 2)],
              },
              {
                label: "Thảo luận Cộng đồng",
                val: String(overview.stats.total_posts),
                sub: `${overview.stats.total_comments} bình luận`,
                color: "#A855F7",
                spark: tel?.traffic_14d.map((d) => d.sql_queries) || [80, 95, 110, 130],
              },
              {
                label: "Dự báo & Cảnh báo AI",
                val: String(overview.stats.total_forecasts + overview.stats.total_alerts),
                sub: `${overview.stats.total_forecasts} dự báo • ${overview.stats.total_alerts} cảnh báo`,
                color: "#F43F5E",
                spark: tel?.traffic_14d.map((d) => d.ai_jobs) || [5, 7, 6, 9, 12],
              },
              {
                label: "RAM & Uptime Server",
                val: `${tel?.memory_mb ?? 152} MB`,
                sub: `Uptime: ${formatUptime(tel?.uptime_sec ?? 120)}`,
                color: "#F59E0B",
                spark: [142, 146, 149, 151, 150, tel?.memory_mb ?? 152],
              },
            ].map((k) => (
              <div
                key={k.label}
                className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95"
              >
                <div className="text-[11px] font-semibold text-slate-400">{k.label}</div>
                <div className="mt-1.5 flex items-end justify-between gap-2">
                  <div className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                    {k.val}
                  </div>
                  <KpiMiniSpark values={k.spark} color={k.color} />
                </div>
                <div className="mt-1.5 font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                  {k.sub}
                </div>
              </div>
            ))}
          </div>

          {/* HÀNG ĐỒ THỊ 1: AREA CHART 14 NGÀY (8 COLS) + VÒNG SỨC KHỎE & HISTOGRAM ĐỘ TRỄ (4 COLS) */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-8">
              <SystemTrafficAreaChart series={tel?.traffic_14d || []} />
            </div>

            {/* Vòng Sức khỏe SLA + 24 Cột Độ trễ API Realtime */}
            <div className="bento-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Gauge className="h-4 w-4 text-emerald-400" />
                    Chỉ số Sức khỏe &amp; Độ trễ API
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-emerald-400">
                    SLA OPTIMAL
                  </span>
                </div>

                {/* Vòng tròn Gauge Điểm Sức khỏe */}
                <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#070B14] p-3.5">
                  <div className="relative h-20 w-20 shrink-0">
                    {(() => {
                      const r = 32;
                      const c = 2 * Math.PI * r;
                      const dash = (healthPct / 100) * c;
                      return (
                        <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
                          <circle
                            cx="40"
                            cy="40"
                            r={r}
                            fill="none"
                            stroke="rgba(255,255,255,0.08)"
                            strokeWidth="8"
                          />
                          <circle
                            cx="40"
                            cy="40"
                            r={r}
                            fill="none"
                            stroke="#10B981"
                            strokeWidth="8"
                            strokeDasharray={`${dash} ${c}`}
                            strokeLinecap="round"
                          />
                        </svg>
                      );
                    })()}
                    <div className="absolute inset-0 flex items-center justify-center font-mono text-xs font-extrabold text-emerald-400">
                      {healthPct}%
                    </div>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-white">Hệ thống Vận hành Ổn định</div>
                    <div className="font-mono text-[11px] text-slate-400">
                      TB: <b className="text-emerald-400">{tel?.avg_latency_ms ?? 38}ms</b> • P95:{" "}
                      <b className="text-sky-400">{tel?.p95_latency_ms ?? 92}ms</b>
                    </div>
                    <div className="font-mono text-[10.5px] text-slate-500">
                      Cache: {overview.cache_info?.live_cache_items ?? 0} Live AI •{" "}
                      {overview.cache_info?.bench_cache_items ?? 0} Benchmark
                    </div>
                  </div>
                </div>
              </div>

              {/* Histogram 24 Nhịp Phản hồi Gần nhất */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-400">
                    Phổ độ trễ 24 truy vấn gần nhất
                  </span>
                  <span className="font-mono text-sky-400">
                    {hoverBarIdx !== null && latBars[hoverBarIdx]
                      ? `${latBars[hoverBarIdx].path}: ${latBars[hoverBarIdx].ms}ms`
                      : "Rê chuột xem ms"}
                  </span>
                </div>
                <div className="flex h-24 items-end gap-1 rounded-xl border border-white/[0.06] bg-[#070B14] p-2.5">
                  {latBars.map((b, idx) => {
                    const hPct = Math.max(12, Math.min(100, (b.ms / maxBarMs) * 100));
                    const barCol =
                      b.status >= 400
                        ? "bg-rose-500"
                        : b.ms > 220
                          ? "bg-amber-400"
                          : b.ms > 95
                            ? "bg-sky-400"
                            : "bg-emerald-400";
                    return (
                      <div
                        key={idx}
                        onMouseEnter={() => setHoverBarIdx(idx)}
                        onMouseLeave={() => setHoverBarIdx(null)}
                        style={{ height: `${hPct}%` }}
                        className={`flex-1 rounded-t transition-all hover:opacity-100 ${barCol} ${
                          hoverBarIdx === idx ? "opacity-100 ring-1 ring-white" : "opacity-80"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* HÀNG ĐỒ THỊ 2: DONUT 11 BẢNG AZURE SQL (5 COLS) + THANH HIỆU NĂNG ENDPOINT & TÂM LÝ (7 COLS) */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Tỷ trọng Lưu trữ 11 Bảng Azure SQL
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Phân bổ bản ghi thực tế trên CSDL đám mây Finance_Hybrid_DB
                  </p>
                </div>
                <Layers className="h-4 w-4 text-sky-400" />
              </div>

              <SqlStorageDonutChart items={overview.table_distribution || []} />
            </div>

            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Phân tích Tải &amp; Thời gian Phản hồi theo Cụm API
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Đo lường tự động qua Middleware Telemetry trên từng nhóm dịch vụ
                  </p>
                </div>
                <BarChart3 className="h-4 w-4 text-purple-400" />
              </div>

              <div className="space-y-2.5 text-xs">
                {(() => {
                  const eps = tel?.endpoints || [];
                  const maxHits = Math.max(...eps.map((e) => e.hits), 1);
                  return eps.map((ep) => (
                    <div key={ep.route} className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11.5px]">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {ep.route}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-400">{ep.hits} lượt gọi</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                              ep.avg_ms > 200
                                ? "bg-amber-500/15 text-amber-400"
                                : "bg-emerald-500/15 text-emerald-400"
                            }`}
                          >
                            {ep.avg_ms} ms
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
                        <div
                          className="prog-grow h-full rounded-full bg-gradient-to-r from-[#157cff] via-[#05e6fd] to-emerald-400"
                          style={{ width: `${Math.max(6, (ep.hits / maxHits) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ));
                })()}
              </div>

              {/* Thanh phân bố sắc thái bài viết Cộng đồng */}
              {overview.sentiment_breakdown && (
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-white/[0.07]">
                  {(() => {
                    const sb = overview.sentiment_breakdown!;
                    const tot = Math.max(1, sb.bullish + sb.neutral + sb.bearish);
                    const pBull = Math.round((sb.bullish / tot) * 100);
                    const pNeut = Math.round((sb.neutral / tot) * 100);
                    const pBear = Math.max(0, 100 - pBull - pNeut);
                    return (
                      <>
                        <div className="mb-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-500 dark:text-slate-300">
                            Phân bố Tâm lý Thảo luận Cộng đồng
                          </span>
                          <span className="font-mono text-slate-400">
                            Tích cực {pBull}% • Trung tính {pNeut}% • Thận trọng {pBear}%
                          </span>
                        </div>
                        <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
                          <div style={{ width: `${pBull}%` }} className="bg-emerald-500" />
                          <div style={{ width: `${pNeut}%` }} className="bg-amber-400" />
                          <div style={{ width: `${pBear}%` }} className="bg-rose-500" />
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= PHÂN HỆ 5: HẠ TẦNG ĐÁM MÂY, SMTP & BẢO TRÌ ================= */}
      {section === "settings" && overview && (
        <div className="grid gap-5 lg:grid-cols-12">
            <div className="bento-card space-y-3 rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-7">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <Server className="h-4 w-4 text-sky-400" />
                Kết nối Dịch vụ Đám mây &amp; Hạ tầng Hệ thống
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-white/[0.07] bg-slate-50 p-3 dark:bg-[#090C12]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">Azure SQL Cloud</span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                      CONNECTED
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
                    {overview.db.server} • {overview.db.database}
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-slate-50 p-3 dark:bg-[#090C12]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">Gmail SMTP OTP</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        overview.smtp.configured
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {overview.smtp.configured ? "ACTIVE" : "CHỜ APP PASSWORD"}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
                    {overview.smtp.smtp_email || "Chưa cấu hình"} ({overview.smtp.host})
                  </div>
                </div>

                <div className="rounded-xl border border-sky-500/20 bg-slate-50 p-3 dark:bg-[#090C12] sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                      <Cloud className="h-3.5 w-3.5 text-sky-400" />
                      Lưu trữ Ảnh Đại diện (CloudFile / Cloudflare)
                    </span>
                    <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                      {overview.cloud_storage?.cloud_ready ? "CLOUD CDN READY" : "OBJECT GATEWAY ACTIVE"}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    {overview.cloud_storage?.label || "Cloud Object Bucket (/uploads/avatars)"} •{" "}
                    <span className="text-emerald-400">
                      Tách biệt hoàn toàn: File ảnh trên Cloud, Azure SQL chỉ lưu chuỗi URL
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bento-card space-y-3 rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <Wrench className="h-4 w-4 text-amber-400" />
                Điều hành &amp; Tối ưu hóa Máy chủ
              </div>

              <button
                type="button"
                disabled={busyAction === "clear_cache"}
                onClick={() => runMaintenance("clear_cache")}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-slate-50 p-3.5 text-left text-xs transition hover:border-sky-400 dark:bg-[#090C12]"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Giải phóng Bộ nhớ đệm RAM (Market &amp; AI)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Làm mới tức thì bảng giá và cache dự báo trực tuyến
                  </div>
                </div>
                <Cpu className="h-4 w-4 text-sky-400" />
              </button>

              <button
                type="button"
                disabled={busyAction === "cleanup_sessions"}
                onClick={() => runMaintenance("cleanup_sessions")}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-slate-50 p-3.5 text-left text-xs transition hover:border-emerald-400 dark:bg-[#090C12]"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Dọn dẹp Phiên Đăng nhập hết hạn
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Tối ưu bảng phiên bảo mật AuthSessions trên Azure SQL
                  </div>
                </div>
                <Database className="h-4 w-4 text-emerald-400" />
              </button>
            </div>
        </div>
      )}

      {/* ================= PHÂN HỆ 2: QUẢN LÝ THÀNH VIÊN & PHÂN QUYỀN ================= */}
      {section === "users" && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateUser}
            className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95"
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <UserPlus className="h-4 w-4 text-sky-400" />
              Tạo mới Tài khoản Thành viên / Quản trị viên
            </div>
            <div className="grid gap-2.5 sm:grid-cols-6">
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Tên đăng nhập *"
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              />
              <input
                type="text"
                value={newDisplay}
                onChange={(e) => setNewDisplay(e.target.value)}
                placeholder="Họ và tên hiển thị"
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Địa chỉ Gmail"
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              />
              <input
                type="text"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu (>= 6 ký tự) *"
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "user" | "admin")}
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              >
                <option value="user">Vai trò: User</option>
                <option value="admin">Vai trò: Admin</option>
              </select>
              <button
                type="submit"
                disabled={busyAction === "create_user"}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#157cff] px-4 text-xs font-bold text-white hover:bg-[#2898f1]"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm tài khoản
              </button>
            </div>
          </form>

          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-400" />
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Danh sách Thành viên ({filteredUsers.length})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Tìm tên, tài khoản, gmail..."
                    className="h-8 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
                  />
                </div>
                {(["all", "admin", "user", "locked"] as const).map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => setRoleFilter(rf)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      roleFilter === rf
                        ? "bg-[#157cff] text-white"
                        : "bg-white/5 text-slate-400 hover:text-white"
                    }`}
                  >
                    {rf === "all"
                      ? "Tất cả"
                      : rf === "admin"
                        ? "Admin"
                        : rf === "user"
                          ? "User"
                          : "Đang khóa"}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-400 dark:border-white/[0.08]">
                  <tr>
                    <th className="pb-2.5">Thành viên</th>
                    <th className="pb-2.5">Gmail khôi phục</th>
                    <th className="pb-2.5">Vai trò</th>
                    <th className="pb-2.5">Trạng thái</th>
                    <th className="pb-2.5 text-center">Bài / Phiên</th>
                    <th className="pb-2.5 text-right">Thao tác Quản trị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === authUser.id;
                    return (
                      <React.Fragment key={u.id}>
                        <tr className="hover:bg-white/[0.02]">
                          <td className="py-3">
                            <div className="flex items-center gap-2.5">
                              {u.avatar_url ? (
                                <img
                                  src={u.avatar_url}
                                  alt={u.display_name}
                                  className="h-8 w-8 shrink-0 rounded-full border border-white/15 object-cover"
                                />
                              ) : (
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${u.avatar_bg} font-mono text-[11px] font-extrabold text-white`}
                                >
                                  {u.initials}
                                </span>
                              )}
                              <div>
                                <div className="flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                                  <span>{u.display_name}</span>
                                  {u.verified && (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2898f1]" />
                                  )}
                                </div>
                                <div className="font-mono text-[10.5px] text-slate-400">
                                  @{u.username} • {u.created_at}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 font-mono text-[11px] text-slate-500 dark:text-slate-300">
                            {u.email || <span className="italic text-slate-500">Chưa gắn Gmail</span>}
                          </td>
                          <td className="py-3">
                            {u.is_admin ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-300">
                                <ShieldCheck className="h-3 w-3" /> ADMIN
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-sky-300">
                                <User className="h-3 w-3" /> USER
                              </span>
                            )}
                          </td>
                          <td className="py-3">
                            {u.is_locked ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-400">
                                <Ban className="h-3 w-3" /> Đã khóa
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-400">
                                Hoạt động
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-center font-mono text-[11px] text-slate-400">
                            {u.post_count} / {u.session_count}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1">
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUserAction(
                                      u.id,
                                      "set_role",
                                      u.is_admin ? "user" : "admin"
                                    )
                                  }
                                  className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[10.5px] font-bold text-amber-300 hover:bg-amber-500/25"
                                >
                                  {u.is_admin ? "Hạ xuống User" : "Phong Admin"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUserAction(u.id, "toggle_verified")}
                                title="Bật / Tắt tích xanh xác thực"
                                className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-1.5 text-sky-400 hover:bg-sky-500/25"
                              >
                                <BadgeCheck className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setResetTargetId(resetTargetId === u.id ? null : u.id)
                                }
                                title="Cấp lại mật khẩu mới"
                                className="rounded-lg border border-indigo-400/30 bg-indigo-500/10 p-1.5 text-indigo-300 hover:bg-indigo-500/25"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleUserAction(u.id, "toggle_lock")}
                                    title={u.is_locked ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                                    className="rounded-lg border border-orange-400/30 bg-orange-500/10 p-1.5 text-orange-300 hover:bg-orange-500/25"
                                  >
                                    {u.is_locked ? (
                                      <Unlock className="h-3.5 w-3.5" />
                                    ) : (
                                      <Lock className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u.id, u.username)}
                                    title="Xóa tài khoản"
                                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/25"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        {resetTargetId === u.id && (
                          <tr>
                            <td colSpan={6} className="bg-indigo-500/[0.06] px-4 py-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-indigo-300">
                                  Đặt mật khẩu mới trực tiếp cho <b>@{u.username}</b>:
                                </span>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={resetPasswordVal}
                                    onChange={(e) => setResetPasswordVal(e.target.value)}
                                    placeholder="Nhập mật khẩu mới (>= 6 ký tự)..."
                                    className="h-8 w-56 rounded-lg border border-white/15 bg-[#080B12] px-2.5 text-xs text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUserAction(u.id, "reset_password", resetPasswordVal)
                                    }
                                    className="rounded-lg bg-indigo-500 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-400"
                                  >
                                    Lưu mật khẩu
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= PHÂN HỆ 3: KIỂM DUYỆT NỘI DUNG CỘNG ĐỒNG ================= */}
      {section === "moderation" && (
        <div className="space-y-5">
          <form
            onSubmit={handlePostAnnouncement}
            className="bento-card rounded-2xl border border-amber-400/30 bg-white/95 p-5 dark:bg-obsidian-900/95"
          >
            <div className="mb-2.5 text-sm font-extrabold text-amber-400">
              📢 Phát Thông báo Hệ thống lên Cộng đồng Nhà đầu tư
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Tiêu đề thông báo..."
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white"
              />
              <input
                type="text"
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Nội dung thông báo hệ thống..."
                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/[0.1] dark:bg-obsidian-950 dark:text-white sm:col-span-2"
              />
            </div>
            <div className="mt-2.5 flex justify-end">
              <button
                type="submit"
                disabled={busyAction === "announce"}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-amber-400 px-4 text-xs font-extrabold text-slate-950 hover:brightness-105"
              >
                <Send className="h-3.5 w-3.5" /> Đăng Thông báo Admin
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {posts.map((p) => (
              <div
                key={p.id}
                className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-4 dark:border-white/[0.08] dark:bg-obsidian-900/95"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      #{p.id} • {p.title}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Tác giả: <b>{p.author}</b> ({p.role}) • {p.time} • {p.likes} lượt thích
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{p.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePost(p.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa bài
                  </button>
                </div>

                {p.comments.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5">
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                      <MessageSquare className="h-3 w-3" /> Bình luận ({p.comments.length}):
                    </div>
                    {p.comments.map((cm) => (
                      <div
                        key={cm.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs dark:bg-[#090C12]"
                      >
                        <div>
                          <b>{cm.author}</b>: <span className="text-slate-300">{cm.text}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(p.id, cm.id)}
                          className="text-rose-400 hover:underline"
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= PHÂN HỆ 4: NHẬT KÝ AUDIT LOGS & BẢN GHI AI ================= */}
      {section === "logs" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95 lg:col-span-7">
            <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Activity className="h-4 w-4 text-emerald-400" />
              Nhật ký Bảo mật &amp; Quản trị Hệ thống (Audit Logs)
            </div>
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {auditLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Chưa có bản ghi nhật ký nào.
                </div>
              ) : (
                auditLogs.map((lg) => (
                  <div
                    key={lg.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.06] bg-slate-50 p-2.5 text-xs dark:bg-[#090C12]"
                  >
                    <div>
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                        {lg.action}
                      </span>{" "}
                      <b className="text-white">@{lg.actor}</b>
                      <div className="mt-1 text-[11px] text-slate-300">{lg.target}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono" title={lg.exact_time || lg.time}>
                      <div className="text-[10.5px] font-semibold text-slate-300">{lg.time}</div>
                      {lg.exact_time && (
                        <div className="mt-0.5 text-[9.5px] text-slate-500">{lg.exact_time}</div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95">
              <div className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-rose-400" />
                Lịch sử Dự báo Live AI ({forecasts.length})
              </div>
              <div className="max-h-[180px] space-y-2 overflow-y-auto">
                {forecasts.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-[#090C12]"
                  >
                    <div>
                      <span className="font-mono font-bold text-white">
                        #{f.id} {f.ticker} (T+{f.horizon})
                      </span>
                      <div className="text-[10.5px] text-slate-400">
                        Mốc {f.base_date} • Dự báo: {fmtPrice(f.pred_final, f.pred_final < 10)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteForecast(f.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bento-card rounded-2xl border border-slate-200/90 bg-white/95 p-5 dark:border-white/[0.08] dark:bg-obsidian-900/95">
              <div className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <Mail className="h-4 w-4 text-amber-400" />
                Cảnh báo Toàn hệ thống ({alerts.length})
              </div>
              <div className="max-h-[180px] space-y-2 overflow-y-auto">
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-[#090C12]"
                  >
                    <div>
                      <span className="font-mono font-bold text-white">{a.ticker}</span>{" "}
                      <span className="text-slate-400">
                        ({a.condition_type}: {a.threshold})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAlert(a.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
