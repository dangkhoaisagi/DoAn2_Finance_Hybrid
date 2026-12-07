"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Cloud,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { AuthUser } from "@/types/finance";

const AVATAR_SWATCHES = [
  "from-[#05e6fd] to-[#157cff]",
  "from-emerald-600 to-teal-500",
  "from-purple-600 to-indigo-500",
  "from-amber-500 to-orange-600",
  "from-blue-600 to-cyan-500",
];

export default function ProfileModal({
  open,
  onClose,
  authUser,
  authToken,
  onUpdatedUser,
}: {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authToken: string | null;
  onUpdatedUser: (u: AuthUser) => void;
}) {
  const [tab, setTab] = useState<"profile" | "security">("profile");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [bio, setBio] = useState("");
  const [avatarBg, setAvatarBg] = useState(AVATAR_SWATCHES[0]);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [customUrlMode, setCustomUrlMode] = useState(false);

  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!authUser || !open) return;
    setDisplayName(authUser.display_name || "");
    setEmail(authUser.email || "");
    setPhone(authUser.phone || "");
    setRoleTitle(authUser.role_title || "Nhà đầu tư Cá nhân");
    setBio(authUser.bio || "");
    setAvatarBg(authUser.avatar_bg || AVATAR_SWATCHES[0]);
    setAvatarUrl(authUser.avatar_url || "");
    setMsg(null);
  }, [authUser, open]);

  if (!open || !authUser) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authToken) return;
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ ok: false, text: "Dung lượng ảnh tối đa là 5MB." });
      return;
    }
    setUploading(true);
    setMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": file.type || "application/octet-stream",
        },
        body: buf,
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Tải ảnh thất bại.");
      setAvatarUrl(d.avatar_url || "");
      if (d.user) onUpdatedUser(d.user);
      setMsg({
        ok: true,
        text: `Đã tải ảnh lên ${d.provider} và lưu đường dẫn URL vào Azure SQL.`,
      });
    } catch (err: unknown) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi kết nối khi tải ảnh.",
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          display_name: displayName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          role_title: roleTitle.trim(),
          bio: bio.trim(),
          avatar_bg: avatarBg,
          avatar_url: avatarUrl.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Không lưu được thông tin cá nhân.");
      if (d.user) onUpdatedUser(d.user);
      setMsg({ ok: true, text: "Đã cập nhật hồ sơ cá nhân lên Azure SQL thành công." });
    } catch (err: unknown) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi kết nối máy chủ.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    if (newPw.length < 6) {
      setMsg({ ok: false, text: "Mật khẩu mới cần tối thiểu 6 ký tự." });
      return;
    }
    if (newPw !== confirmPw) {
      setMsg({ ok: false, text: "Xác nhận mật khẩu mới chưa khớp." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/profile/password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          current_password: curPw,
          new_password: newPw,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Đổi mật khẩu thất bại.");
      setCurPw("");
      setNewPw("");
      setConfirmPw("");
      setMsg({ ok: true, text: d.message || "Đã đổi mật khẩu thành công." });
    } catch (err: unknown) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Lỗi kết nối máy chủ.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fade-up relative my-6 w-full max-w-[540px] overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#0D121D] p-6 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-7"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#2898f1] to-transparent opacity-90" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-white">Quản lý Tài khoản Cá nhân</h2>
              {authUser.is_admin ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                  <ShieldCheck className="h-3 w-3" /> VAI TRÒ: ADMIN
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-300">
                  <User className="h-3 w-3" /> VAI TRÒ: USER
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Định danh: <b className="font-mono text-slate-200">@{authUser.username}</b> • Ảnh lưu
              trên Cloud, dữ liệu định danh lưu trên Azure SQL
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Chuyển Tab Hồ sơ / Bảo mật */}
        <div className="mt-4 grid grid-cols-2 rounded-xl border border-white/[0.06] bg-[#070A11] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setTab("profile");
              setMsg(null);
            }}
            className={`rounded-lg py-2 transition ${
              tab === "profile"
                ? "bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Thông tin &amp; Ảnh đại diện
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("security");
              setMsg(null);
            }}
            className={`rounded-lg py-2 transition ${
              tab === "security"
                ? "bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Đổi Mật khẩu Bảo mật
          </button>
        </div>

        {msg && (
          <div
            className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              msg.ok
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/35 bg-rose-500/10 text-rose-300"
            }`}
          >
            {msg.text}
          </div>
        )}

        {tab === "profile" ? (
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4 text-xs">
            {/* Khung tải ảnh Avatar lên Cloud */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#070A11] p-4">
              <div className="relative h-16 w-16 shrink-0">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="h-16 w-16 rounded-2xl border border-white/15 object-cover shadow-lg"
                  />
                ) : (
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${avatarBg} font-mono text-lg font-extrabold text-white shadow-lg`}
                  >
                    {authUser.initials}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  title="Tải ảnh mới"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#157cff] text-white shadow-md hover:bg-[#2898f1]"
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-400">
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Cloudflare / Cloud Object Storage</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Hỗ trợ PNG, JPG, WEBP tối đa 5MB. CSDL SQL chỉ lưu chuỗi URL định danh.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/15"
                  >
                    Chọn ảnh từ máy
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomUrlMode((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                  >
                    <Link2 className="h-3 w-3" /> Dán URL CDN
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl("")}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3 w-3" /> Gỡ ảnh
                    </button>
                  )}
                </div>
              </div>
            </div>

            {customUrlMode && (
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Đường dẫn URL ảnh trên Cloudflare / CDN
                </label>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://pub-xxx.r2.dev/avatars/your-photo.jpg"
                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070A11] px-3 font-mono text-xs text-sky-300 focus:border-[#157cff] focus:outline-none"
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Họ và tên hiển thị *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070A11] px-3 text-white focus:border-[#157cff] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Chức danh / Phong cách
                </label>
                <input
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="Nhà đầu tư Cá nhân"
                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070A11] px-3 text-white focus:border-[#157cff] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Địa chỉ Gmail khôi phục
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070A11] pl-9 pr-3 text-white focus:border-[#157cff] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">Số điện thoại</label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                    className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#070A11] pl-9 pr-3 text-white focus:border-[#157cff] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Giới thiệu cá nhân / Ghi chú đầu tư
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Chia sẻ ngắn về trường phái giao dịch hoặc mục tiêu danh mục của bạn..."
                className="w-full rounded-xl border border-white/[0.1] bg-[#070A11] p-3 text-white focus:border-[#157cff] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400">
                Màu nền mặc định (khi không dùng ảnh):
              </span>
              <div className="flex items-center gap-2">
                {AVATAR_SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => setAvatarBg(sw)}
                    className={`h-6 w-6 rounded-full bg-gradient-to-br ${sw} transition ${
                      avatarBg === sw ? "ring-2 ring-white ring-offset-2 ring-offset-[#0D121D]" : ""
                    }`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-[13px] font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-55"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>Lưu thay đổi Hồ sơ</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="mt-4 space-y-3.5 text-xs">
            <div>
              <label className="mb-1.5 block font-semibold text-slate-300">
                Mật khẩu hiện tại *
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder="Nhập mật khẩu đang sử dụng"
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#070A11] pl-10 pr-3 text-white focus:border-[#157cff] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-semibold text-slate-300">
                Mật khẩu mới (tối thiểu 6 ký tự) *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="Nhập mật khẩu mới"
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#070A11] pl-10 pr-3 text-white focus:border-[#157cff] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-semibold text-slate-300">
                Xác nhận mật khẩu mới *
              </label>
              <div className="relative">
                <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#070A11] pl-10 pr-3 text-white focus:border-[#157cff] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-[13px] font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-105 disabled:opacity-55"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>Cập nhật Mật khẩu Mới</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
