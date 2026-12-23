"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { AuthUser, DbStatus } from "@/types/finance";

type AuthView = "login" | "register" | "forgot" | "reset";

function calcPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: "", color: "bg-slate-700" };
  let s = 0;
  if (pw.length >= 6) s += 1;
  if (pw.length >= 9) s += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw)) s += 1;
  if (s <= 1) return { score: 1, label: "Yếu", color: "bg-rose-500" };
  if (s === 2) return { score: 2, label: "Trung bình", color: "bg-amber-400" };
  if (s === 3) return { score: 3, label: "Mạnh", color: "bg-sky-400" };
  return { score: 4, label: "Rất mạnh", color: "bg-emerald-500" };
}

export default function AuthModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: AuthUser, remember?: boolean) => void;
  dbStatus?: DbStatus | null;
}) {
  const [view, setView] = useState<AuthView>("login");

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [roleTitle, setRoleTitle] = useState("Nhà đầu tư Cá nhân");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPw, setShowPw] = useState(false);

  // Forgot & Reset OTP
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPw, setConfirmNewPw] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const pwStrength = useMemo(
    () => calcPasswordStrength(view === "reset" ? newPassword : password),
    [view, password, newPassword]
  );

  if (!open) return null;

  const parseSafeJson = async (res: Response) => {
    const raw = await res.text();
    try {
      return JSON.parse(raw);
    } catch {
      return { error: raw || `Lỗi kết nối máy chủ (HTTP ${res.status})` };
    }
  };

  const switchView = (next: AuthView) => {
    setView(next);
    setError(null);
    setInfoBanner(null);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoBanner(null);

    if (view === "register") {
      if (!email.trim() || !email.includes("@")) {
        setError("Vui lòng nhập địa chỉ Gmail hợp lệ.");
        return;
      }
      if (password.length < 6) {
        setError("Mật khẩu cần tối thiểu 6 ký tự.");
        return;
      }
      if (password !== confirmPw) {
        setError("Mật khẩu xác nhận chưa trùng khớp.");
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = view === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        view === "login"
          ? { username: username.trim(), password }
          : {
              username: username.trim(),
              display_name: displayName.trim(),
              email: email.trim(),
              role_title: roleTitle,
              password,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await parseSafeJson(res);
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Thông tin xác thực chưa chính xác.");
      }
      onSuccess(data.token, data.user, view === "login" ? rememberMe : true);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Không thể kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!resetIdentifier.trim()) {
      setError("Vui lòng nhập địa chỉ Gmail hoặc Tên tài khoản.");
      return;
    }
    setError(null);
    setInfoBanner(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: resetIdentifier.trim() }),
      });
      const data = await parseSafeJson(res);
      if (!res.ok) throw new Error(data.error || "Không gửi được mã xác thực.");
      setMaskedEmail(data.masked_email || resetIdentifier);
      setInfoBanner(data.message || "Đã gửi mã xác thực 6 chữ số qua Gmail.");
      setOtpDigits(["", "", "", "", "", ""]);
      setCooldown(60);
      setView("reset");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      // Hỗ trợ dán nguyên chuỗi 6 số
      const chars = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, chars.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = otpDigits.join("");
    if (code.length !== 6) {
      setError("Vui lòng nhập đầy đủ 6 chữ số xác thực.");
      return;
    }
    if (newPassword.length < 6) {
      setError("Mật khẩu mới cần tối thiểu 6 ký tự.");
      return;
    }
    if (newPassword !== confirmNewPw) {
      setError("Xác nhận mật khẩu mới chưa khớp.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: resetIdentifier.trim(),
          otp_code: code,
          new_password: newPassword,
        }),
      });
      const data = await parseSafeJson(res);
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Không đặt lại được mật khẩu.");
      }
      onSuccess(data.token, data.user, view === "login" ? rememberMe : true);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fade-up relative my-6 w-full max-w-[440px] overflow-hidden rounded-[24px] border border-white/[0.1] bg-[#0D121D] p-7 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-8"
      >
        {/* Viền sáng mỏng tinh tế đỉnh thẻ */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#2898f1] to-transparent opacity-90" />
        <div className="pointer-events-none absolute -top-24 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-[#157cff]/20 blur-3xl" />

        {/* Nút Đóng góc phải thoáng đãng */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ"
          className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Cụm Thương hiệu Căn giữa */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div
            style={{
              background: "radial-gradient(circle at 25% 20%, #05e6fd 0%, #157cff 85%)",
            }}
            className="flex h-11 w-11 items-center justify-center rounded-2xl font-mono text-sm font-extrabold text-white shadow-lg shadow-blue-600/35"
          >
            FQ
          </div>
          <div className="mt-3 text-xl font-extrabold tracking-tight text-white">
            FinQuant<span className="text-[#2898f1]">PRO</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {view === "login"
              ? "Đăng nhập vào nền tảng phân tích & dự báo tài chính"
              : view === "register"
                ? "Tạo tài khoản cá nhân để đồng bộ danh mục & cảnh báo"
                : "Khôi phục mật khẩu bảo mật qua hộp thư Gmail"}
          </p>
        </div>

        {/* ================= ĐĂNG NHẬP & ĐĂNG KÝ ================= */}
        {(view === "login" || view === "register") && (
          <div className="relative z-10 mt-6">
            {/* Thanh chuyển Tab mượt */}
            <div className="grid grid-cols-2 rounded-xl border border-white/[0.06] bg-[#070A11] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => switchView("login")}
                className={`rounded-lg py-2.5 transition ${
                  view === "login"
                    ? "bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-white shadow-md shadow-blue-600/25"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => switchView("register")}
                className={`rounded-lg py-2.5 transition ${
                  view === "register"
                    ? "bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-white shadow-md shadow-blue-600/25"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Tạo tài khoản
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3.5 text-xs">
              {view === "login" ? (
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-300">
                    Tài khoản hoặc Email
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Nhập tên tài khoản hoặc địa chỉ Gmail"
                      className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-3.5 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block font-semibold text-slate-300">
                        Tên tài khoản
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          required
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Tên đăng nhập"
                          className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-9 pr-3 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block font-semibold text-slate-300">
                        Họ và tên hiển thị
                      </label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Họ tên của bạn"
                        className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] px-3.5 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block font-semibold text-slate-300">
                      Địa chỉ Gmail
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="example@gmail.com"
                        className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-3.5 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block font-semibold text-slate-300">
                      Phong cách đầu tư
                    </label>
                    <select
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] px-3.5 text-[13px] text-white transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none"
                    >
                      <option value="Nhà đầu tư Cá nhân">Nhà đầu tư Cá nhân</option>
                      <option value="Nhà đầu tư Định lượng">Nhà đầu tư Định lượng</option>
                      <option value="Chuyên gia Phân tích Kỹ thuật">Phân tích Kỹ thuật</option>
                      <option value="Nhà đầu tư Giá trị Dài hạn">Đầu tư Giá trị Dài hạn</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1.5 block font-semibold text-slate-300">Mật khẩu</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    autoComplete={view === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={view === "login" ? "Nhập mật khẩu của bạn" : "Tối thiểu 6 ký tự"}
                    className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-10 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-white"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {view === "register" && password.length > 0 && (
                  <div className="mt-2">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4].map((lv) => (
                        <div
                          key={lv}
                          className={`h-1 flex-1 rounded-full transition-all ${
                            pwStrength.score >= lv ? pwStrength.color : "bg-white/[0.08]"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                      <span>Bảo mật mật khẩu</span>
                      <span className="font-semibold text-slate-200">{pwStrength.label}</span>
                    </div>
                  </div>
                )}
              </div>

              {view === "login" ? (
                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-slate-400 hover:text-slate-200">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#157cff]"
                    />
                    <span>Duy trì đăng nhập</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetIdentifier(username.includes("@") ? username : "");
                      switchView("forgot");
                    }}
                    className="font-semibold text-[#2898f1] transition hover:text-sky-300"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-300">
                    Xác nhận mật khẩu
                  </label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type={showPw ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-3.5 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-[13px] font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-55"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>{view === "login" ? "Đăng nhập" : "Tạo tài khoản"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 border-t border-white/[0.07] pt-4 text-center text-xs text-slate-400">
              {view === "login" ? (
                <>
                  Chưa có tài khoản FinQuant PRO?{" "}
                  <button
                    type="button"
                    onClick={() => switchView("register")}
                    className="font-bold text-[#2898f1] hover:underline"
                  >
                    Đăng ký ngay
                  </button>
                </>
              ) : (
                <>
                  Đã có tài khoản thành viên?{" "}
                  <button
                    type="button"
                    onClick={() => switchView("login")}
                    className="font-bold text-[#2898f1] hover:underline"
                  >
                    Đăng nhập
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* ================= BƯỚC 1: YÊU CẦU MÃ KHÔI PHỤC QUA GMAIL ================= */}
        {view === "forgot" && (
          <div className="relative z-10 mt-6">
            <form onSubmit={handleRequestOtp} className="space-y-4 text-xs">
              <div>
                <label className="mb-1.5 block font-semibold text-slate-300">
                  Email khôi phục hoặc Tên tài khoản
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="Nhập địa chỉ Gmail đã đăng ký"
                    className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-3.5 text-[13px] text-white placeholder:text-slate-500 transition hover:border-white/[0.18] focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/20"
                  />
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
                  Mã xác thực gồm 6 chữ số có hiệu lực trong vòng 10 phút sẽ được gửi trực tiếp tới
                  hộp thư Gmail của bạn.
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#157cff] to-[#0ea5e9] text-[13px] font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:opacity-55"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Gửi mã xác thực</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 border-t border-white/[0.07] pt-4 text-center">
              <button
                type="button"
                onClick={() => switchView("login")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Quay lại màn hình Đăng nhập
              </button>
            </div>
          </div>
        )}

        {/* ================= BƯỚC 2: NHẬP 6 Ô OTP & ĐẶT LẠI MẬT KHẨU ================= */}
        {view === "reset" && (
          <div className="relative z-10 mt-6">
            {infoBanner && (
              <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                {infoBanner}
              </div>
            )}

            <form onSubmit={handleConfirmReset} className="space-y-4 text-xs">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="font-semibold text-slate-300">
                    Mã xác thực 6 số ({maskedEmail})
                  </label>
                  <button
                    type="button"
                    disabled={loading || cooldown > 0}
                    onClick={() => handleRequestOtp()}
                    className="text-[11px] font-semibold text-[#2898f1] hover:underline disabled:text-slate-500 disabled:no-underline"
                  >
                    {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã"}
                  </button>
                </div>

                {/* 6 Ô Nhập OTP Chuẩn Fintech */}
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="h-12 w-full rounded-xl border border-white/[0.12] bg-[#070A11] text-center font-mono text-lg font-extrabold text-sky-400 focus:border-[#157cff] focus:outline-none focus:ring-2 focus:ring-[#157cff]/25"
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-300">Mật khẩu mới</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-10 text-[13px] text-white placeholder:text-slate-500 focus:border-[#157cff] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-300">
                  Xác nhận mật khẩu mới
                </label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    value={confirmNewPw}
                    onChange={(e) => setConfirmNewPw(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#070A11] pl-10 pr-3.5 text-[13px] text-white placeholder:text-slate-500 focus:border-[#157cff] focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-[13px] font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-105 disabled:opacity-55"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Hoàn tất đổi mật khẩu</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 border-t border-white/[0.07] pt-4 text-center">
              <button
                type="button"
                onClick={() => switchView("login")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Hủy &amp; quay lại Đăng nhập
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
