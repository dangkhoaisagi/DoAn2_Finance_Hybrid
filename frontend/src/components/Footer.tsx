"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200/80 bg-white/75 py-6 text-xs text-slate-500 backdrop-blur dark:border-white/[0.08] dark:bg-obsidian-950/75 dark:text-slate-400">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start gap-2 sm:items-center">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-sky-500 sm:mt-0" />
          <span>
            <b className="text-slate-800 dark:text-slate-200">Miễn trừ trách nhiệm học thuật:</b>{" "}
            Hệ thống FinQuant PRO phục vụ nghiên cứu định lượng tài chính, không cấu thành khuyến
            nghị đầu tư.
          </span>
        </div>

        <div className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          Prophet • LSTM • Optuna • Next.js • Python
        </div>
      </div>
    </footer>
  );
}
