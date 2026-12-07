"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  Crown,
  LogOut,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Zap,
} from "lucide-react";
import { AuthUser, BenchmarkItem, MarketStockItem } from "@/types/finance";
import { fmtPrice } from "@/components/FinancialCharts";
import AlertsPopover from "@/components/AlertsPopover";

export type NavTab =
  | "market"
  | "community"
  | "news"
  | "stock"
  | "forecast"
  | "technical"
  | "portfolio"
  | "live"
  | "copilot"
  | "admin";

export const NAV_ITEMS: { id: NavTab; label: string; dot?: boolean }[] = [
  { id: "forecast", label: "Trang chủ" },
  { id: "market", label: "Thị trường", dot: true },
  { id: "community", label: "Cộng đồng" },
  { id: "news", label: "Tin tức" },
  { id: "portfolio", label: "Phân bổ vốn" },
];

export default function Navbar({
  isDark,
  onToggleTheme,
  activeTab,
  onSelectTab,
  benchmarks,
  marketStocks,
  onSelectBenchmark,
  onSelectStock,
  onSearchLive,
  onOpenCopilotDrawer,
  authUser,
  authToken,
  onOpenAuth,
  onOpenProfile,
  onLogout,
}: {
  isDark: boolean;
  onToggleTheme: () => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  benchmarks: BenchmarkItem[];
  marketStocks: MarketStockItem[];
  onSelectBenchmark: (folder: string) => void;
  onSelectStock: (stock: MarketStockItem) => void;
  onSearchLive: (ticker: string) => void;
  onOpenCopilotDrawer: () => void;
  authUser: AuthUser | null;
  authToken?: string | null;
  onOpenAuth: () => void;
  onOpenProfile?: () => void;
  onLogout: () => void;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const searchResults = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (!q) return marketStocks.slice(0, 6);
    return marketStocks
      .filter(
        (s) =>
          s.code.toUpperCase().includes(q) ||
          s.ticker.toUpperCase().includes(q) ||
          s.name.toUpperCase().includes(q) ||
          s.sector.toUpperCase().includes(q)
      )
      .slice(0, 8);
  }, [query, marketStocks]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().toUpperCase();
    if (!q) return;
    const matchedStock = marketStocks.find(
      (s) => s.code.toUpperCase() === q || s.ticker.toUpperCase() === q
    );
    if (matchedStock) {
      onSelectStock(matchedStock);
    } else {
      const matchedBm = benchmarks.find(
        (b) => b.ticker.toUpperCase() === q || b.folder.toUpperCase() === q
      );
      if (matchedBm) {
        onSelectBenchmark(matchedBm.folder);
        onSelectTab("forecast");
      } else {
        onSearchLive(q);
      }
    }
    setQuery("");
    setFocused(false);
  };

  return (
    <header className="sticky top-0 z-50 h-16 border-b border-slate-200/70 bg-white/85 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#090C12]/85">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
        {/* Cụm Trái: Logo FireAnt-style + Mega-menu Sản phẩm + Menu Ngang đầy đủ không bị cắt */}
        <div className="flex min-w-0 flex-1 items-center gap-1 xl:gap-1.5">
          <button
            onClick={() => onSelectTab("forecast")}
            className="mr-1.5 flex shrink-0 items-center gap-2 text-left"
          >
            <div
              style={{
                background: "radial-gradient(circle at 25% 20%, #05e6fd 0%, #157cff 85%)",
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] font-mono text-xs font-extrabold text-white shadow-md shadow-blue-600/30"
            >
              FQ
            </div>
            <span className="hidden whitespace-nowrap text-base font-extrabold tracking-tight sm:inline">
              <span className="text-slate-900 dark:text-white">FinQuant</span>
              <span className="text-[#2898f1]">PRO</span>
            </span>
          </button>

          {/* Menu các mục chính — hiển thị trọn vẹn trên 1 hàng, không thanh cuộn ngang */}
          <nav className="flex items-center gap-0.5 xl:gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                activeTab === item.id || (item.id === "market" && activeTab === "stock");
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-[#157cff]/20 font-bold text-[#2898f1] ring-1 ring-[#157cff]/40"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.dot && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2898f1]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Cụm Phải: Ô tìm kiếm gọn + Thông báo + Sáng/Tối + Quản trị + Tài khoản + Dự báo Live */}
        <div className="flex shrink-0 items-center gap-1.5 xl:gap-2">
          <div className="relative hidden lg:block">
            <form onSubmit={handleSubmit}>
              <input
                type="text"
                value={query}
                onFocus={() => setFocused(true)}
                onBlur={() => setTimeout(() => setFocused(false), 180)}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mã CK..."
                className="h-9 w-36 rounded-xl border border-slate-200 bg-slate-100 pl-3 pr-7 text-xs text-slate-900 transition-all placeholder:text-slate-400 focus:w-48 focus:border-[#157cff] focus:outline-none dark:border-white/[0.1] dark:bg-[#131823] dark:text-white xl:w-44 xl:focus:w-52"
              />
              <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            </form>

            {focused && (
              <div className="absolute right-0 top-11 z-50 max-h-[320px] w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-[#272727] dark:bg-[#141821]">
                <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-400 dark:border-[#272727]">
                  {query.trim() ? "Kết quả tìm kiếm" : "Nhập từ khoá để tìm kiếm • Mã nổi bật"}
                </div>
                {searchResults.length === 0 ? (
                  <button
                    type="button"
                    onMouseDown={() => {
                      onSearchLive(query.trim().toUpperCase());
                      setQuery("");
                      setFocused(false);
                    }}
                    className="block w-full px-3 py-2.5 text-left text-xs text-sky-400 hover:bg-sky-700/30"
                  >
                    Dự báo Live AI cho mã &ldquo;{query.trim().toUpperCase()}&rdquo; →
                  </button>
                ) : (
                  searchResults.map((s) => (
                    <button
                      key={s.ticker}
                      type="button"
                      onMouseDown={() => {
                        onSelectStock(s);
                        setQuery("");
                        setFocused(false);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition even:bg-slate-50/60 hover:bg-sky-500/15 dark:even:bg-zinc-900/50 dark:hover:bg-sky-700/40"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {s.code}
                        </div>
                        <div className="truncate text-[10.5px] text-slate-400">{s.name}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {fmtPrice(s.price)}
                        </div>
                        <div
                          className={`text-[10.5px] font-semibold ${
                            s.change_pct > 0.03
                              ? "text-[#0B9E5E] dark:text-[#10B981]"
                              : s.change_pct < -0.03
                                ? "text-[#EF4444]"
                                : "text-amber-400"
                          }`}
                        >
                          {s.change >= 0 ? "+" : ""}
                          {fmtPrice(s.change)} / {s.change_pct >= 0 ? "+" : ""}
                          {s.change_pct.toFixed(2)}%
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <AlertsPopover
            authToken={authToken ?? null}
            marketStocks={marketStocks}
            onSelectTicker={(tk) => {
              const found = marketStocks.find((s) => s.ticker === tk || s.code === tk);
              if (found) onSelectStock(found);
              else onSearchLive(tk);
            }}
          />

          <button
            onClick={onToggleTheme}
            title={isDark ? "Chuyển sang Giao diện Sáng" : "Chuyển sang Giao diện Tối"}
            aria-label="Chuyển đổi giao diện sáng tối"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:border-sky-400 dark:border-white/[0.12] dark:bg-[#151C2C] dark:text-sky-400"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {authUser?.is_admin && (
            <button
              type="button"
              onClick={() => onSelectTab("admin")}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-extrabold transition ${
                activeTab === "admin"
                  ? "border-amber-400 bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/25"
                  : "border-amber-400/45 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25"
              }`}
              title="Trung tâm Quản trị Hệ thống (Admin)"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Quản trị</span>
            </button>
          )}

          {authUser ? (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-100 pl-1.5 pr-2 text-xs transition hover:border-sky-400 dark:border-white/[0.12] dark:bg-[#151C2C]"
              >
                {authUser.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={authUser.avatar_url}
                    alt={authUser.display_name}
                    className="h-6 w-6 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${authUser.avatar_bg} font-mono text-[10px] font-extrabold text-white`}
                  >
                    {authUser.initials}
                  </span>
                )}
                <span className="hidden max-w-[82px] truncate font-semibold text-slate-900 dark:text-white xl:inline">
                  {authUser.display_name}
                </span>
                <span
                  className={`hidden rounded px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold sm:inline ${
                    authUser.is_admin
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-sky-500/15 text-sky-300"
                  }`}
                >
                  {authUser.is_admin ? "ADMIN" : "USER"}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
              </button>

              {userMenuOpen && (
                <div
                  onMouseLeave={() => setUserMenuOpen(false)}
                  className="absolute right-0 top-11 z-50 w-60 rounded-2xl border border-slate-200 bg-white p-2 text-xs shadow-2xl dark:border-white/[0.12] dark:bg-[#111622]"
                >
                  <div className="border-b border-slate-100 px-3 py-2 dark:border-white/[0.07]">
                    <div className="truncate font-extrabold text-slate-900 dark:text-white">
                      {authUser.display_name}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between font-mono text-[10.5px] text-slate-400">
                      <span>@{authUser.username}</span>
                      <span
                        className={
                          authUser.is_admin ? "font-bold text-amber-400" : "font-bold text-sky-400"
                        }
                      >
                        {authUser.is_admin ? "QUẢN TRỊ VIÊN" : "NGƯỜI DÙNG"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onOpenProfile?.();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                    >
                      <Settings className="h-3.5 w-3.5 text-sky-400" />
                      <span>Quản lý Tài khoản &amp; Avatar</span>
                    </button>

                    {authUser.is_admin && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onSelectTab("admin");
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-semibold text-amber-500 hover:bg-amber-500/10 dark:text-amber-300"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Trung tâm Quản trị Admin</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-semibold text-rose-500 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="h-9 shrink-0 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-800 transition hover:border-[#157cff] dark:border-white/[0.12] dark:bg-[#151C2C] dark:text-white"
            >
              Đăng nhập
            </button>
          )}

          <button
            onClick={() => onSelectTab(activeTab === "live" ? "market" : "live")}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#157cff] px-3 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:bg-[#2898f1]"
          >
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {activeTab === "live" ? "Thị trường" : "Dự báo Live"}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
