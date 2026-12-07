import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinQuant PRO — Hệ thống Dự báo Định lượng Tài chính AI",
  description:
    "Kiến trúc lai Stationary Hybrid Prophet – LSTM | Cổ phiếu • Vàng • Ngoại hối • Crypto",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
