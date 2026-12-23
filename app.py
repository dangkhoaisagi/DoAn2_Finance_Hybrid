import os
import time
import html
import json
import numpy as np
import pandas as pd
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import streamlit as st
import yfinance as yf

# ==========================================================
# 1. CẤU HÌNH TRANG & KHỞI TẠO STATE
# ==========================================================
st.set_page_config(
    page_title="FinQuant PRO — Stationary Hybrid Prophet–LSTM",
    page_icon="📈",
    layout="wide",
    initial_sidebar_state="collapsed",
)

if "app_mode" not in st.session_state:
    st.session_state["app_mode"] = "benchmark"
if "selected_asset_key" not in st.session_state:
    st.session_state["selected_asset_key"] = "VCB.VN — Cổ phiếu chu kỳ ổn định"
if "copilot_q" not in st.session_state:
    st.session_state["copilot_q"] = "Tóm tắt hiệu năng & tín hiệu hiện tại của mã này?"
if "copilot_streamed_id" not in st.session_state:
    st.session_state["copilot_streamed_id"] = ""
if "copilot_trigger_stream" not in st.session_state:
    st.session_state["copilot_trigger_stream"] = False
if "live_ticker_input" not in st.session_state:
    st.session_state["live_ticker_input"] = "VNM.VN"
if "live_years_input" not in st.session_state:
    st.session_state["live_years_input"] = 5
if "live_horizon_input" not in st.session_state:
    st.session_state["live_horizon_input"] = 14


def render_html(raw_html: str):
    cleaned = "\n".join(line.lstrip() for line in raw_html.strip().splitlines())
    st.markdown(cleaned, unsafe_allow_html=True)


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ARTIFACTS_DIR = os.path.join(BASE_DIR, "artifacts")

BENCHMARK_MAP = {
    "VCB.VN — Cổ phiếu chu kỳ ổn định": "VCB_VN",
    "FPT.VN — Cổ phiếu tăng trưởng": "FPT_VN",
    "GC=F — Giá Vàng thế giới (Gold)": "GC_F",
    "EURUSD=X — Ngoại hối (Forex)": "EURUSD_X",
}

ASSET_SHORT_META = {
    "VCB_VN": ("VCB.VN", "Cổ phiếu ổn định"),
    "FPT_VN": ("FPT.VN", "Cổ phiếu tăng trưởng"),
    "GC_F": ("GC=F", "Vàng quốc tế"),
    "EURUSD_X": ("EURUSD=X", "Ngoại hối FX"),
}

LIVE_FEATURE_COLS = [
    "Res_Ret",
    "Log_Ret",
    "SMA_Dist",
    "EMA_Dist",
    "MACD_Pct",
    "BB_Pos",
    "RSI_Norm",
]


def fmt_num(val, is_fx=False):
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return "—"
    return f"{val:,.4f}" if is_fx else f"{val:,.2f}"


def is_crypto_ticker(symbol: str) -> bool:
    return symbol.strip().upper().endswith("-USD")


# ==========================================================
# 2. DESIGN SYSTEM & HỆ THỐNG HIỆU ỨNG ĐỘNG FIREANT DARK FINTECH
# ==========================================================
render_html("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700&display=swap');

:root {
    --bg-deep: #090C12;
    --bg-card: #111622;
    --bg-card-elev: #151C2C;
    --border-subtle: rgba(255, 255, 255, 0.08);
    --border-hover: rgba(56, 189, 248, 0.45);
    --text-main: #F8FAFC;
    --text-muted: #94A3B8;
    --accent-blue: #2563EB;
    --accent-sky: #38BDF8;
    --accent-cyan: #22D3EE;
    --pos: #10B981;
    --neg: #EF4444;
    --ease-fintech: cubic-bezier(0.22, 1, 0.36, 1);
}

/* ====== KEYFRAMES (GPU-ACCELERATED) ====== */
@keyframes ambientFloat {
    0%   { transform: translate3d(0px, 0px, 0) scale(1); opacity: 0.72; }
    50%  { transform: translate3d(24px, -16px, 0) scale(1.06); opacity: 0.92; }
    100% { transform: translate3d(-18px, 14px, 0) scale(0.97); opacity: 0.78; }
}

@keyframes ambientFloatRev {
    0%   { transform: translate3d(0px, 0px, 0) scale(1); opacity: 0.65; }
    50%  { transform: translate3d(-22px, 18px, 0) scale(1.08); opacity: 0.88; }
    100% { transform: translate3d(20px, -12px, 0) scale(0.96); opacity: 0.72; }
}

@keyframes livePing {
    0%   { transform: scale(1); opacity: 0.85; }
    75%, 100% { transform: scale(2.4); opacity: 0; }
}

@keyframes livePulse {
    0%, 100% { opacity: 1; }
    50%      { opacity: 0.55; }
}

@keyframes gradientShift {
    0%   { background-position: 0% 50%; }
    50%  { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
}

@keyframes fadeSlideUp {
    0%   { opacity: 0; transform: translate3d(0, 14px, 0); }
    100% { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes drawSpark {
    0%   { stroke-dashoffset: 320; opacity: 0.3; }
    100% { stroke-dashoffset: 0; opacity: 1; }
}

@keyframes growWidth {
    0%   { transform: scaleX(0); opacity: 0.4; }
    100% { transform: scaleX(1); opacity: 1; }
}

@keyframes sheenSweep {
    0%   { transform: translateX(-140%) skewX(-24deg); }
    100% { transform: translateX(240%) skewX(-24deg); }
}

/* ====== NỀN TỐI SÂU + LƯỚI 40x40 + 2 VẦNG SÁNG THỞ ====== */
.stApp {
    background-color: var(--bg-deep) !important;
    background-image:
        linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px) !important;
    background-size: 40px 40px !important;
    background-position: top center !important;
    color: var(--text-main) !important;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif !important;
    overflow-x: hidden;
}

.fq-ambient-layer {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
    overflow: hidden;
}
.fq-orb-blue {
    position: absolute;
    top: -120px;
    left: 12%;
    width: 560px;
    height: 420px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(37, 99, 235, 0.24) 0%, rgba(37, 99, 235, 0.06) 45%, transparent 72%);
    filter: blur(24px);
    animation: ambientFloat 12s ease-in-out infinite alternate;
    will-change: transform, opacity;
}
.fq-orb-cyan {
    position: absolute;
    top: -80px;
    right: 10%;
    width: 500px;
    height: 380px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(6, 182, 212, 0.20) 0%, rgba(56, 189, 248, 0.05) 45%, transparent 72%);
    filter: blur(26px);
    animation: ambientFloatRev 12s ease-in-out infinite alternate;
    will-change: transform, opacity;
}

/* Chỉ ẩn #MainMenu và footer, tuyệt đối giữ nút mở lại Sidebar */
#MainMenu, footer {
    visibility: hidden !important;
    display: none !important;
}
header[data-testid="stHeader"] {
    background: rgba(9, 12, 18, 0.55) !important;
    backdrop-filter: blur(10px) !important;
}
header[data-testid="stHeader"] button,
button[data-testid="stExpandSidebarButton"],
button[data-testid="baseButton-headerNoPadding"] {
    color: #CBD5E1 !important;
}

.block-container {
    position: relative;
    z-index: 1;
    padding-top: 1.2rem !important;
    padding-bottom: 3rem !important;
    max-width: 1380px !important;
}

/* Sidebar Dark Fintech */
section[data-testid="stSidebar"] {
    background-color: #0C101A !important;
    border-right: 1px solid var(--border-subtle) !important;
}
section[data-testid="stSidebar"] h1,
section[data-testid="stSidebar"] h2,
section[data-testid="stSidebar"] h3,
section[data-testid="stSidebar"] p,
section[data-testid="stSidebar"] label {
    color: var(--text-main) !important;
}

.tabular {
    font-family: 'JetBrains Mono', monospace !important;
    font-variant-numeric: tabular-nums !important;
}

/* ====== A. TOP HEADER ====== */
.fq-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 12px 20px;
    margin-bottom: 14px;
    background: rgba(17, 22, 34, 0.78);
    border: 1px solid var(--border-subtle);
    border-radius: 16px;
    backdrop-filter: blur(10px);
    animation: fadeSlideUp 0.45s var(--ease-fintech) both;
}
.fq-brand {
    display: flex;
    align-items: center;
    gap: 11px;
}
.fq-logo {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: linear-gradient(135deg, #2563EB 0%, #06B6D4 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    color: #FFFFFF;
    font-weight: 800;
    font-size: 1rem;
    box-shadow: 0 0 18px rgba(37, 99, 235, 0.45);
}
.fq-brand-name {
    font-size: 1.05rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #F8FAFC;
    line-height: 1.15;
}
.fq-brand-name span {
    background: linear-gradient(90deg, #38BDF8, #22D3EE);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
}
.fq-brand-sub {
    font-size: 0.68rem;
    color: #94A3B8;
    font-weight: 500;
    letter-spacing: 0.04em;
}
.fq-pills {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}
.fq-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 0.73rem;
    font-weight: 600;
    color: #CBD5E1;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.09);
}
.fq-status-pill.accent {
    color: #38BDF8;
    background: rgba(56, 189, 248, 0.10);
    border-color: rgba(56, 189, 248, 0.28);
}

/* Live Pulse Dot */
.fq-live-dot {
    position: relative;
    display: inline-flex;
    width: 8px;
    height: 8px;
    flex-shrink: 0;
}
.fq-live-dot::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: #22D3EE;
    animation: livePing 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
}
.fq-live-dot::after {
    content: "";
    position: relative;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #10B981;
    animation: livePulse 1.8s ease-in-out infinite;
}

/* ====== A2. DẢI 4 THẺ TICKER TÀI SẢN ====== */
.fq-ticker-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 24px;
}
@media (max-width: 980px) {
    .fq-ticker-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.fq-ticker-card {
    background: rgba(17, 22, 34, 0.86);
    border: 1px solid var(--border-subtle);
    border-radius: 16px;
    padding: 14px 16px;
    backdrop-filter: blur(8px);
    transition: transform 0.25s var(--ease-fintech), border-color 0.25s var(--ease-fintech), box-shadow 0.25s var(--ease-fintech);
    animation: fadeSlideUp 0.55s var(--ease-fintech) both;
}
.fq-ticker-card:nth-child(1) { animation-delay: 0.04s; }
.fq-ticker-card:nth-child(2) { animation-delay: 0.10s; }
.fq-ticker-card:nth-child(3) { animation-delay: 0.16s; }
.fq-ticker-card:nth-child(4) { animation-delay: 0.22s; }
.fq-ticker-card.active {
    border-color: rgba(56, 189, 248, 0.52);
    box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.18), 0 10px 28px rgba(37, 99, 235, 0.16);
}
.fq-ticker-card:hover {
    transform: translateY(-3px);
    border-color: var(--border-hover);
    box-shadow: 0 12px 28px rgba(37, 99, 235, 0.18);
}
.fq-tk-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.fq-tk-sym {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.88rem;
    font-weight: 700;
    color: #F8FAFC;
}
.fq-tk-cat {
    font-size: 0.7rem;
    color: #94A3B8;
}
.fq-tk-badge {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.72rem;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
}
.fq-tk-badge.pos {
    color: #10B981;
    background: rgba(16, 185, 129, 0.12);
    border: 1px solid rgba(16, 185, 129, 0.28);
}
.fq-tk-badge.neg {
    color: #EF4444;
    background: rgba(239, 68, 68, 0.12);
    border: 1px solid rgba(239, 68, 68, 0.28);
}
.fq-tk-mid {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-top: 10px;
    gap: 8px;
}
.fq-tk-price {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 1.24rem;
    font-weight: 700;
    color: #F8FAFC;
    line-height: 1.15;
}
.fq-tk-mape {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.71rem;
    color: #94A3B8;
    margin-top: 3px;
}
.fq-tk-mape b { color: #38BDF8; }
.fq-spark-svg {
    width: 96px;
    height: 34px;
    overflow: visible;
    flex-shrink: 0;
}
.fq-spark-path {
    fill: none;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 320;
    stroke-dashoffset: 320;
    animation: drawSpark 1.25s var(--ease-fintech) 0.18s forwards;
}

/* ====== B. HERO BANNER (FIREANT STYLE) ====== */
.fq-hero {
    text-align: center;
    padding: 28px 18px 22px 18px;
    margin-bottom: 14px;
    animation: fadeSlideUp 0.55s var(--ease-fintech) 0.08s both;
}
.fq-hero-badge {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 6px 16px;
    border-radius: 999px;
    background: rgba(17, 22, 34, 0.85);
    border: 1px solid rgba(56, 189, 248, 0.28);
    color: #E2E8F0;
    font-size: 0.78rem;
    font-weight: 600;
    margin-bottom: 18px;
    box-shadow: 0 4px 20px rgba(37, 99, 235, 0.15);
}
.fq-hero-h1 {
    font-size: clamp(2.05rem, 4vw, 3.35rem);
    font-weight: 800;
    letter-spacing: -0.035em;
    line-height: 1.12;
    margin: 0 auto 14px auto;
    max-width: 920px;
}
.fq-hero-line1 {
    display: block;
    color: #F8FAFC;
}
.fq-hero-line2 {
    display: block;
    background: linear-gradient(90deg, #38BDF8 0%, #22D3EE 50%, #3B82F6 100%);
    background-size: 200% auto;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: gradientShift 6s linear infinite;
}
.fq-hero-sub {
    max-width: 680px;
    margin: 0 auto;
    font-size: 0.96rem;
    line-height: 1.6;
    color: #94A3B8;
}

/* Nút CTA Pill Trắng (có Sheen) & Pill Viền Tối */
.st-key-hero_cta_primary button,
.st-key-bento_csv_cta button,
.st-key-live_run_cta button {
    position: relative !important;
    overflow: hidden !important;
    background: #FFFFFF !important;
    color: #090C12 !important;
    border: none !important;
    border-radius: 999px !important;
    height: 44px !important;
    padding: 0 24px !important;
    font-weight: 700 !important;
    box-shadow: 0 8px 24px rgba(255, 255, 255, 0.14) !important;
    transition: transform 0.2s var(--ease-fintech), box-shadow 0.25s var(--ease-fintech) !important;
}
.st-key-hero_cta_primary button p,
.st-key-bento_csv_cta button p,
.st-key-live_run_cta button p {
    color: #090C12 !important;
    font-weight: 700 !important;
    font-size: 0.88rem !important;
}
.st-key-hero_cta_primary button::after,
.st-key-bento_csv_cta button::after,
.st-key-live_run_cta button::after {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    width: 45%;
    height: 100%;
    background: linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.35), transparent);
    transform: translateX(-140%) skewX(-24deg);
    pointer-events: none;
}
.st-key-hero_cta_primary button:hover::after,
.st-key-bento_csv_cta button:hover::after,
.st-key-live_run_cta button:hover::after {
    animation: sheenSweep 0.75s ease forwards;
}
.st-key-hero_cta_primary button:hover,
.st-key-bento_csv_cta button:hover,
.st-key-live_run_cta button:hover {
    transform: translateY(-2px) !important;
    box-shadow: 0 12px 28px rgba(56, 189, 248, 0.25) !important;
}
.st-key-hero_cta_primary button:active,
.st-key-bento_csv_cta button:active,
.st-key-live_run_cta button:active {
    transform: scale(0.98) !important;
}

.st-key-hero_cta_secondary button {
    background: rgba(17, 22, 34, 0.65) !important;
    color: #F8FAFC !important;
    border: 1px solid rgba(255, 255, 255, 0.16) !important;
    border-radius: 999px !important;
    height: 44px !important;
    padding: 0 24px !important;
    backdrop-filter: blur(8px) !important;
    transition: transform 0.2s var(--ease-fintech), border-color 0.2s ease, background 0.2s ease !important;
}
.st-key-hero_cta_secondary button p {
    color: #F8FAFC !important;
    font-weight: 600 !important;
    font-size: 0.88rem !important;
}
.st-key-hero_cta_secondary button:hover {
    transform: translateY(-2px) !important;
    border-color: rgba(56, 189, 248, 0.55) !important;
    background: rgba(37, 99, 235, 0.16) !important;
}
.st-key-hero_cta_secondary button:active {
    transform: scale(0.98) !important;
}

/* Nút bong bóng câu hỏi Copilot (#2563EB trượt hover mượt) */
[class*="st-key-cp_btn_"] button {
    background: linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%) !important;
    color: #FFFFFF !important;
    border: 1px solid rgba(96, 165, 250, 0.35) !important;
    border-radius: 18px 18px 4px 18px !important;
    padding: 8px 16px !important;
    min-height: 38px !important;
    text-align: left !important;
    justify-content: flex-start !important;
    box-shadow: 0 4px 14px rgba(37, 99, 235, 0.28) !important;
    transition: transform 0.22s var(--ease-fintech), box-shadow 0.22s ease, filter 0.22s ease !important;
}
[class*="st-key-cp_btn_"] button p {
    color: #FFFFFF !important;
    font-size: 0.83rem !important;
    font-weight: 600 !important;
}
[class*="st-key-cp_btn_"] button:hover {
    transform: translateX(4px) translateY(-1px) !important;
    filter: brightness(1.12) !important;
    box-shadow: 0 8px 20px rgba(37, 99, 235, 0.42) !important;
}

/* ====== C. KPI STRIP & TERMINAL FRAME ====== */
.fq-kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin: 18px 0 18px 0;
}
.fq-kpi-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin: 6px 0 18px 0;
}
@media (max-width: 960px) {
    .fq-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .fq-kpi-grid-3 { grid-template-columns: repeat(1, minmax(0, 1fr)); }
}
.fq-kpi-card {
    background: rgba(17, 22, 34, 0.86);
    border: 1px solid var(--border-subtle);
    border-radius: 16px;
    padding: 16px 18px;
    backdrop-filter: blur(8px);
    transition: transform 0.25s var(--ease-fintech), border-color 0.25s var(--ease-fintech), box-shadow 0.25s var(--ease-fintech);
    animation: fadeSlideUp 0.55s var(--ease-fintech) both;
}
.fq-kpi-card:nth-child(1) { animation-delay: 0.06s; }
.fq-kpi-card:nth-child(2) { animation-delay: 0.12s; }
.fq-kpi-card:nth-child(3) { animation-delay: 0.18s; }
.fq-kpi-card:nth-child(4) { animation-delay: 0.24s; }
.fq-kpi-card:hover {
    transform: translateY(-3px);
    border-color: var(--border-hover);
    box-shadow: 0 12px 26px rgba(37, 99, 235, 0.16);
}
.fq-kpi-label {
    font-size: 0.74rem;
    font-weight: 600;
    color: #94A3B8;
    letter-spacing: 0.02em;
    margin-bottom: 6px;
}
.fq-kpi-val {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 1.52rem;
    font-weight: 700;
    color: #F8FAFC;
    line-height: 1.2;
}
.fq-kpi-delta {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.75rem;
    font-weight: 600;
    margin-top: 5px;
}
.fq-kpi-delta.good { color: #10B981; }
.fq-kpi-delta.bad { color: #EF4444; }
.fq-kpi-delta.neutral { color: #94A3B8; }

/* Khung Terminal Bento Frame */
.st-key-terminal_frame,
.st-key-copilot_left_box,
.st-key-bento_3col_frame,
.st-key-live_control_box {
    background: rgba(17, 22, 34, 0.88) !important;
    border: 1px solid var(--border-subtle) !important;
    border-radius: 16px !important;
    padding: 18px 22px !important;
    backdrop-filter: blur(8px) !important;
    box-shadow: 0 18px 46px rgba(0, 0, 0, 0.42) !important;
    animation: fadeSlideUp 0.6s var(--ease-fintech) 0.16s both;
}
.fq-term-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding-bottom: 12px;
    margin-bottom: 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}
.fq-term-dots {
    display: flex;
    align-items: center;
    gap: 7px;
}
.fq-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    display: inline-block;
}
.fq-dot.r { background: #EF4444; }
.fq-dot.y { background: #F59E0B; }
.fq-dot.g { background: #10B981; }
.fq-term-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.82rem;
    font-weight: 700;
    color: #E2E8F0;
}
.fq-term-meta {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.74rem;
    color: #94A3B8;
}

/* Tabs trong Terminal */
div[data-testid="stTabs"] [data-baseweb="tab-list"] {
    gap: 6px !important;
    background: rgba(9, 12, 18, 0.7) !important;
    padding: 4px !important;
    border-radius: 12px !important;
    border: 1px solid rgba(255, 255, 255, 0.07) !important;
}
div[data-testid="stTabs"] button[data-baseweb="tab"] {
    border-radius: 9px !important;
    padding: 7px 14px !important;
    color: #94A3B8 !important;
    font-weight: 600 !important;
    font-size: 0.83rem !important;
    background: transparent !important;
    border: none !important;
}
div[data-testid="stTabs"] button[aria-selected="true"] {
    background: linear-gradient(135deg, #2563EB 0%, #0EA5E9 100%) !important;
    color: #FFFFFF !important;
    box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35) !important;
}
div[data-testid="stTabs"] [data-baseweb="tab-highlight"] {
    display: none !important;
}

/* Bảng dữ liệu Dark Fintech */
.fq-table-wrap {
    overflow-x: auto;
    max-height: 410px;
    overflow-y: auto;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 12px;
    background: rgba(9, 12, 18, 0.55);
}
table.fq-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.82rem;
}
table.fq-table thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: #141B2B;
    color: #CBD5E1;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 11px 13px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    text-align: right;
    white-space: nowrap;
}
table.fq-table thead th:first-child { text-align: left; }
table.fq-table tbody td {
    padding: 10px 13px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    color: #CBD5E1;
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.79rem;
    text-align: right;
    white-space: nowrap;
}
table.fq-table tbody td:first-child {
    font-family: 'Inter', sans-serif;
    font-weight: 600;
    color: #F8FAFC;
    text-align: left;
}
table.fq-table tbody tr:hover td { background: rgba(56, 189, 248, 0.06); }
table.fq-table tbody tr.hl-row td {
    background: rgba(37, 99, 235, 0.16);
    color: #38BDF8;
    font-weight: 700;
}
table.fq-table tbody tr.hl-row td:first-child { color: #FFFFFF; }

/* Param Grid */
.fq-param-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 12px;
}
.fq-param-cell {
    background: rgba(9, 12, 18, 0.65);
    border: 1px solid rgba(255, 255, 255, 0.07);
    border-radius: 12px;
    padding: 10px 12px;
}
.fq-param-k {
    font-size: 0.69rem;
    color: #94A3B8;
    text-transform: uppercase;
    letter-spacing: 0.04em;
}
.fq-param-v {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
    font-weight: 700;
    color: #F8FAFC;
    margin-top: 3px;
}

/* ====== D. FINQUANT COPILOT ====== */
.fq-section-spacer { height: 26px; }
.fq-cp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 12px;
    margin-bottom: 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}
.fq-cp-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 0.92rem;
    color: #F8FAFC;
}
.fq-cp-avatar {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    background: linear-gradient(135deg, #2563EB, #06B6D4);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    color: #FFFFFF;
    font-size: 0.85rem;
}
.fq-cp-bubble-bot {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 14px 14px 14px 4px;
    padding: 13px 15px;
    font-size: 0.85rem;
    color: #CBD5E1;
    line-height: 1.55;
    margin-bottom: 12px;
}
.fq-cp-right {
    padding: 18px 8px 8px 12px;
}
.fq-cp-eyebrow {
    font-size: 0.8rem;
    font-weight: 700;
    color: #38BDF8;
    margin-bottom: 10px;
}
.fq-cp-title {
    font-size: clamp(1.65rem, 2.8vw, 2.35rem);
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.15;
    color: #F8FAFC;
    margin-bottom: 12px;
}
.fq-cp-desc {
    font-size: 0.92rem;
    color: #94A3B8;
    line-height: 1.65;
    margin-bottom: 18px;
}
.fq-tag-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
.fq-tag-pill {
    padding: 6px 13px;
    border-radius: 999px;
    font-size: 0.76rem;
    font-weight: 600;
    color: #E2E8F0;
    background: rgba(17, 22, 34, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.12);
    transition: border-color 0.2s ease, transform 0.2s ease;
}
.fq-tag-pill:hover {
    border-color: rgba(56, 189, 248, 0.5);
    transform: translateY(-2px);
}

/* ====== E. BENTO 3 CỘT TỔNG QUAN 4 THỊ TRƯỜNG ====== */
.fq-bento-top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    margin-bottom: 16px;
}
.fq-bento-h2 {
    font-size: clamp(1.5rem, 2.5vw, 2.1rem);
    font-weight: 800;
    letter-spacing: -0.03em;
    color: #F8FAFC;
    margin: 4px 0 0 0;
}
.fq-bento-stats {
    display: flex;
    gap: 24px;
    flex-wrap: wrap;
}
.fq-stat-num {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 1.45rem;
    font-weight: 800;
    color: #F8FAFC;
    line-height: 1.1;
}
.fq-stat-lbl {
    font-size: 0.72rem;
    color: #94A3B8;
    margin-top: 2px;
}

.fq-bento-col-title {
    font-size: 0.78rem;
    font-weight: 700;
    color: #94A3B8;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 14px;
}
.fq-prog-row {
    margin-bottom: 13px;
}
.fq-prog-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.8rem;
    margin-bottom: 5px;
}
.fq-prog-sym {
    font-family: 'JetBrains Mono', monospace;
    font-weight: 700;
    color: #F8FAFC;
}
.fq-prog-val {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-size: 0.75rem;
    color: #CBD5E1;
}
.fq-prog-track {
    width: 100%;
    height: 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    overflow: hidden;
}
.fq-prog-fill {
    height: 100%;
    border-radius: 999px;
    transform-origin: left center;
    animation: growWidth 0.9s var(--ease-fintech) both;
}

.fq-highlight-item {
    padding: 10px 12px;
    border-radius: 12px;
    background: rgba(9, 12, 18, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.06);
    margin-bottom: 10px;
    transition: border-color 0.22s ease, transform 0.22s ease;
}
.fq-highlight-item:hover {
    border-color: rgba(56, 189, 248, 0.4);
    transform: translateY(-2px);
}
.fq-hl-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.78rem;
    font-weight: 700;
    color: #F8FAFC;
    margin-bottom: 4px;
}
.fq-hl-text {
    font-size: 0.78rem;
    color: #94A3B8;
    line-height: 1.5;
}

/* ====== F. FOOTER ====== */
.fq-footer {
    margin-top: 28px;
    padding: 16px 20px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 0.76rem;
    color: #94A3B8;
}
.fq-footer-stack {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.73rem;
    color: #CBD5E1;
}

/* Input & Widget Dark Sync */
[data-testid="stTextInputRootElement"],
[data-testid="stSelectbox"] .react-aria-Group,
[data-testid="stMultiSelect"] .react-aria-Group {
    background-color: #0D121D !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    border-radius: 10px !important;
    color: #F8FAFC !important;
}
[data-testid="stTextInputField"],
[data-testid="stSelectbox"] input,
[data-testid="stMultiSelect"] input {
    color: #F8FAFC !important;
    -webkit-text-fill-color: #F8FAFC !important;
}

/* Giảm chuyển động cho người dùng bật prefers-reduced-motion */
@media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
    }
}
</style>

<div class="fq-ambient-layer">
    <div class="fq-orb-blue"></div>
    <div class="fq-orb-cyan"></div>
</div>
""")


# ==========================================================
# 3. NẠP DỮ LIỆU CHỈ ĐỌC TỪ ARTIFACTS & CÁC HÀM TIỆN ÍCH
# ==========================================================
@st.cache_data(show_spinner=False)
def load_asset_bundle(folder_name: str):
    asset_dir = os.path.join(ARTIFACTS_DIR, folder_name)
    summary_path = os.path.join(asset_dir, "benchmark_summary.json")
    pred_path = os.path.join(asset_dir, "test_predictions.csv")
    ohlcv_path = os.path.join(asset_dir, "full_ohlcv_features.csv")
    if not os.path.exists(summary_path):
        return None
    with open(summary_path, "r", encoding="utf-8") as f:
        summary = json.load(f)
    pred_df = pd.read_csv(pred_path, parse_dates=["Date"])
    ohlcv_df = pd.read_csv(ohlcv_path, parse_dates=["Date"])
    return summary, pred_df, ohlcv_df, asset_dir


@st.cache_data(show_spinner=False)
def load_all_ticker_snapshots():
    snapshots = []
    for label, folder in BENCHMARK_MAP.items():
        bundle = load_asset_bundle(folder)
        if not bundle:
            continue
        summary, pred_df, ohlcv_df, _ = bundle
        ticker = summary["ticker"]
        is_fx = ticker == "EURUSD=X"
        m_hyb = summary["final_test_metrics"]["Hybrid + Vĩ mô (Full)"]
        m_pro = summary["final_test_metrics"]["Prophet (Đơn lẻ)"]
        bt_hyb = summary["backtest"]["hybrid"]
        bt_bh = summary["backtest"]["buy_and_hold"]
        closes = ohlcv_df["Close"].tail(32).astype(float).tolist()
        snapshots.append({
            "label": label,
            "folder": folder,
            "ticker": ticker,
            "category": ASSET_SHORT_META.get(folder, (ticker, ""))[1],
            "is_fx": is_fx,
            "last_close": float(ohlcv_df["Close"].iloc[-1]),
            "last_date": ohlcv_df["Date"].iloc[-1].strftime("%d/%m/%Y"),
            "return_pct": float(bt_hyb["Total_Return_%"]),
            "bh_return_pct": float(bt_bh["Total_Return_%"]),
            "sharpe": float(bt_hyb["Sharpe_Ratio"]),
            "max_dd": float(bt_hyb["Max_Drawdown_%"]),
            "mape": float(m_hyb["MAPE"]),
            "rmse": float(m_hyb["RMSE"]),
            "prophet_rmse": float(m_pro["RMSE"]),
            "da": float(m_hyb["DA"]) if m_hyb.get("DA") is not None else 0.0,
            "macro": summary.get("macro_features", []),
            "spark": closes,
        })
    return snapshots


def build_sparkline_svg(values: list, positive: bool) -> str:
    if not values or len(values) < 2:
        return ""
    vmin, vmax = min(values), max(values)
    span = (vmax - vmin) or 1.0
    w, h = 96.0, 34.0
    pts = []
    n = len(values)
    for i, v in enumerate(values):
        x = (i / (n - 1)) * w
        y = h - 3.0 - ((v - vmin) / span) * (h - 6.0)
        pts.append(f"{x:.1f},{y:.1f}")
    path_d = "M " + " L ".join(pts)
    stroke = "#10B981" if positive else "#EF4444"
    return (
        f'<svg class="fq-spark-svg" viewBox="0 0 96 34">'
        f'<path class="fq-spark-path" d="{path_d}" stroke="{stroke}" />'
        f"</svg>"
    )


def render_kpis(items: list, cols: int = 4):
    cls = "fq-kpi-grid" if cols == 4 else "fq-kpi-grid-3"
    tiles = []
    for it in items:
        tone = it.get("tone", "neutral")
        sub = html.escape(str(it.get("delta", "")))
        sub_html = f'<div class="fq-kpi-delta {tone}">{sub}</div>' if sub else ""
        tiles.append(f"""
        <div class="fq-kpi-card">
            <div class="fq-kpi-label">{html.escape(str(it["label"]))}</div>
            <div class="fq-kpi-val">{html.escape(str(it["value"]))}</div>
            {sub_html}
        </div>
        """)
    render_html(f'<div class="{cls}">{"".join(tiles)}</div>')


def render_fintech_table(headers: list, rows: list, highlight_idx: int = -1):
    th = "".join(f"<th>{html.escape(str(h))}</th>" for h in headers)
    trs = []
    for i, r in enumerate(rows):
        c = ' class="hl-row"' if i == highlight_idx else ""
        tds = "".join(f"<td>{html.escape(str(v))}</td>" for v in r)
        trs.append(f"<tr{c}>{tds}</tr>")
    render_html(f"""
    <div class="fq-table-wrap">
        <table class="fq-table">
            <thead><tr>{th}</tr></thead>
            <tbody>{"".join(trs)}</tbody>
        </table>
    </div>
    """)


def apply_terminal_chart_layout(fig, height=450, y_title="", show_range_buttons=False):
    xaxis_cfg = dict(
        gridcolor="rgba(255, 255, 255, 0.05)",
        linecolor="rgba(255, 255, 255, 0.12)",
        zerolinecolor="rgba(255, 255, 255, 0.12)",
        tickfont=dict(family="Inter, sans-serif", size=11, color="#94A3B8"),
        showspikes=True,
        spikemode="across",
        spikesnap="cursor",
        spikecolor="rgba(56, 189, 248, 0.55)",
        spikethickness=1,
        spikedash="dot",
    )
    if show_range_buttons:
        xaxis_cfg["rangeselector"] = dict(
            x=0,
            y=1.04,
            bgcolor="rgba(17, 22, 34, 0.9)",
            activecolor="#2563EB",
            bordercolor="rgba(255, 255, 255, 0.12)",
            borderwidth=1,
            font=dict(family="Inter, sans-serif", size=11, color="#E2E8F0"),
            buttons=[
                dict(count=1, label="1M", step="month", stepmode="backward"),
                dict(count=3, label="3M", step="month", stepmode="backward"),
                dict(count=6, label="6M", step="month", stepmode="backward"),
                dict(step="all", label="Tất cả"),
            ],
        )

    fig.update_layout(
        template="plotly_dark",
        height=height,
        title=None,
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        font=dict(family="Inter, sans-serif", color="#E2E8F0"),
        legend=dict(
            orientation="h",
            yanchor="top",
            y=-0.12,
            xanchor="center",
            x=0.5,
            bgcolor="rgba(0,0,0,0)",
            font=dict(size=12, color="#CBD5E1"),
        ),
        hovermode="x unified",
        hoverlabel=dict(
            bgcolor="#0B0F1A",
            bordercolor="#38BDF8",
            font=dict(family="JetBrains Mono, monospace", size=12, color="#F8FAFC"),
        ),
        margin=dict(l=8, r=10, t=36 if show_range_buttons else 12, b=54),
        transition=dict(duration=320, easing="cubic-in-out"),
    )
    fig.update_xaxes(**xaxis_cfg)
    fig.update_yaxes(
        title_text=y_title if y_title else None,
        gridcolor="rgba(255, 255, 255, 0.05)",
        linecolor="rgba(255, 255, 255, 0.12)",
        zerolinecolor="rgba(255, 255, 255, 0.12)",
        tickfont=dict(family="JetBrains Mono, monospace", size=11, color="#94A3B8"),
        title_font=dict(family="Inter, sans-serif", size=12, color="#94A3B8"),
        showspikes=True,
        spikecolor="rgba(56, 189, 248, 0.35)",
        spikethickness=1,
    )
    return fig


def build_copilot_answer(question: str, summary: dict, pred_df: pd.DataFrame, ohlcv_df: pd.DataFrame, is_fx: bool) -> str:
    ticker = summary["ticker"]
    fm = summary["final_test_metrics"]
    m_naive = fm["Naive Baseline"]
    m_pro = fm["Prophet (Đơn lẻ)"]
    m_lstm = fm["LSTM (Đơn lẻ)"]
    m_tech = fm["Hybrid (Thuần kỹ thuật)"]
    m_hyb = fm["Hybrid + Vĩ mô (Full)"]
    bt_hyb = summary["backtest"]["hybrid"]
    bt_bh = summary["backtest"]["buy_and_hold"]
    last_row = ohlcv_df.iloc[-1]
    last_pred = pred_df.iloc[-1]
    macro_str = ", ".join(summary["macro_features"])

    q = question.lower()
    if "so sánh" in q or "prophet" in q or "lstm" in q:
        imp_pro = ((m_pro["RMSE"] - m_hyb["RMSE"]) / (m_pro["RMSE"] + 1e-9)) * 100.0
        imp_lstm = ((m_lstm["RMSE"] - m_hyb["RMSE"]) / (m_lstm["RMSE"] + 1e-9)) * 100.0
        return (
            f"**Đối chiếu kiến trúc mô hình trên tập Test 20% ({len(pred_df)} phiên) — `{ticker}`:**\n\n"
            f"- **Stationary Hybrid + Vĩ mô (Full):** RMSE `{fmt_num(m_hyb['RMSE'], is_fx)}` | MAE `{fmt_num(m_hyb['MAE'], is_fx)}` | MAPE **`{m_hyb['MAPE']:.2f}%`** | DA **`{m_hyb['DA']:.2f}%`**.\n"
            f"- **Prophet đơn lẻ:** RMSE `{fmt_num(m_pro['RMSE'], is_fx)}` (MAPE `{m_pro['MAPE']:.2f}%`) — Hybrid giảm **`{imp_pro:.1f}%`** sai số RMSE.\n"
            f"- **LSTM đơn lẻ:** RMSE `{fmt_num(m_lstm['RMSE'], is_fx)}` (MAPE `{m_lstm['MAPE']:.2f}%`) — Hybrid giảm **`{imp_lstm:.1f}%`** sai số RMSE.\n"
            f"- **Naive Baseline:** RMSE `{fmt_num(m_naive['RMSE'], is_fx)}`.\n\n"
            f"*Kết luận:* Cơ chế tách xu hướng Log-Prophet kết hợp học phần dư lợi suất dừng giúp mạng LSTM ổn định vượt trội khi chuỗi giá dịch chuyển phân phối."
        )

    if "backtest" in q or "sharpe" in q or "drawdown" in q or "rủi ro" in q:
        ret_diff = bt_hyb["Total_Return_%"] - bt_bh["Total_Return_%"]
        sh_diff = bt_hyb["Sharpe_Ratio"] - bt_bh["Sharpe_Ratio"]
        dd_diff = bt_hyb["Max_Drawdown_%"] - bt_bh["Max_Drawdown_%"]
        return (
            f"**Đánh giá hiệu quả & rủi ro Backtest thực chiến — `{ticker}`:**\n\n"
            f"- **Tổng lợi nhuận:** Hybrid đạt **`{bt_hyb['Total_Return_%']:+.2f}%`** so với Buy & Hold `{bt_bh['Total_Return_%']:+.2f}%` (**Alpha `{ret_diff:+.2f}%`**).\n"
            f"- **Sharpe Ratio:** Hybrid đạt **`{bt_hyb['Sharpe_Ratio']:.2f}`** so với `{bt_bh['Sharpe_Ratio']:.2f}` của Buy & Hold (`{sh_diff:+.2f}`).\n"
            f"- **Max Drawdown:** Kiểm soát ở mức **`{bt_hyb['Max_Drawdown_%']:.2f}%`** (Buy & Hold: `{bt_bh['Max_Drawdown_%']:.2f}%`, cải thiện biên an toàn **`{dd_diff:+.2f}%`**).\n\n"
            f"*Nhận định:* Chiến lược lọc tín hiệu theo quỹ đạo dự báo Hybrid giúp giảm sụt giảm sâu trong các nhịp điều chỉnh mạnh."
        )

    if "vĩ mô" in q or "cải thiện" in q:
        diff_rmse = m_tech["RMSE"] - m_hyb["RMSE"]
        diff_mape = m_tech["MAPE"] - m_hyb["MAPE"]
        pct_rmse = (diff_rmse / (m_tech["RMSE"] + 1e-9)) * 100.0
        direction = "cải thiện" if diff_rmse >= 0 else "biến động nhẹ"
        return (
            f"**Tác động của biến ngoại sinh vĩ mô (`{macro_str}`) — `{ticker}`:**\n\n"
            f"- **Hybrid Thuần kỹ thuật:** RMSE `{fmt_num(m_tech['RMSE'], is_fx)}` | MAPE `{m_tech['MAPE']:.2f}%` | DA `{m_tech['DA']:.2f}%`.\n"
            f"- **Hybrid + Vĩ mô (Full):** RMSE **`{fmt_num(m_hyb['RMSE'], is_fx)}`** | MAPE **`{m_hyb['MAPE']:.2f}%`** | DA **`{m_hyb['DA']:.2f}%`**.\n"
            f"- **Mức đóng góp:** Bổ sung biến vĩ mô giúp {direction} **`{abs(pct_rmse):.2f}%`** RMSE (chênh lệch MAPE `{diff_mape:+.2f}%`).\n\n"
            f"*Giải thích định lượng:* Các biến vĩ mô (`{macro_str}`) cung cấp bối cảnh dòng tiền và khẩu vị rủi ro liên thị trường cho lớp LSTM."
        )

    close_px = float(last_row["Close"])
    sma20 = float(last_row["SMA_20"])
    ema50 = float(last_row["EMA_50"])
    rsi14 = float(last_row.get("RSI_14", 50.0))
    macd_v = float(last_row.get("MACD", 0.0))
    rsi_zone = "Quá mua (>70)" if rsi14 > 70 else ("Quá bán (<30)" if rsi14 < 30 else "Trung tính (30–70)")
    return (
        f"**Tóm tắt hiệu năng & tín hiệu phiên cuối ({last_row['Date'].strftime('%d/%m/%Y')}) — `{ticker}`:**\n\n"
        f"- **Giá đóng cửa:** `{fmt_num(close_px, is_fx)}` ({'trên' if close_px >= sma20 else 'dưới'} SMA20 `{fmt_num(sma20, is_fx)}` & {'trên' if close_px >= ema50 else 'dưới'} EMA50 `{fmt_num(ema50, is_fx)}`).\n"
        f"- **Động lượng kỹ thuật:** RSI(14) = **`{rsi14:.1f}`** (*{rsi_zone}*), MACD = `{fmt_num(macd_v, is_fx)}`.\n"
        f"- **Độ chính xác Hybrid + Vĩ mô:** MAPE **`{m_hyb['MAPE']:.2f}%`**, RMSE `{fmt_num(m_hyb['RMSE'], is_fx)}`, Dải tin cậy CI 95% phiên cuối: `{fmt_num(last_pred['CI_Lower_95'], is_fx)} – {fmt_num(last_pred['CI_Upper_95'], is_fx)}`.\n"
        f"- **Hiệu quả Backtest:** **`{bt_hyb['Total_Return_%']:+.2f}%`** (vượt Buy & Hold **`{bt_hyb['Total_Return_%'] - bt_bh['Total_Return_%']:+.2f}%`**)."
    )


def stream_text_words(text: str):
    for token in text.split(" "):
        yield token + " "
        time.sleep(0.01)


# ==========================================================
# 4. PIPELINE LIVE FORECAST (GIỮ NGUYÊN 100% LOGIC GỐC)
# ==========================================================
def _adjust_unadjusted_vn_splits(df: pd.DataFrame, symbol: str) -> pd.DataFrame:
    """Tự động phát hiện và hồi tố các đợt chia tách/cổ tức cổ phiếu bị Yahoo Finance bỏ sót trên mã .VN."""
    if not str(symbol).strip().upper().endswith(".VN") or len(df) < 5:
        return df
    out = df.copy().reset_index(drop=True)
    closes = out["Close"].astype(float).values
    opens = out["Open"].astype(float).values
    # Duyệt ngược từ cuối về đầu để tích lũy hệ số chia tách chuẩn xác
    for i in range(len(out) - 1, 0, -1):
        c_prev, c_cur, o_cur = closes[i - 1], closes[i], opens[i]
        if c_cur <= 0 or c_prev <= 0:
            continue
        drop_ratio = c_prev / c_cur
        intraday_move = abs(c_cur - o_cur) / max(1e-9, o_cur) if o_cur > 0 else 0.0
        # Sàn VN biên độ tối đa 15% (UPCoM); sụt qua đêm > 17% nhưng giao dịch trong phiên bình thường => chia tách chưa điều chỉnh
        if drop_ratio > 1.20 and intraday_move < 0.15:
            ref_post = o_cur if (o_cur > 0 and abs(c_prev / o_cur - drop_ratio) < 0.12) else c_cur
            factor = round(c_prev / ref_post, 4)
            if factor > 1.15:
                for col in ("Open", "High", "Low", "Close"):
                    out.loc[: i - 1, col] = out.loc[: i - 1, col] / factor
                if "Volume" in out.columns:
                    out.loc[: i - 1, "Volume"] = out.loc[: i - 1, "Volume"] * factor
                closes = out["Close"].astype(float).values
                opens = out["Open"].astype(float).values
    return out


def _calc_directional_accuracy(y_true, y_pred, y_prev) -> float:
    actual_diff = np.asarray(y_true, dtype=float) - np.asarray(y_prev, dtype=float)
    pred_diff = np.asarray(y_pred, dtype=float) - np.asarray(y_prev, dtype=float)
    non_flat = np.abs(actual_diff) > 1e-9
    if not np.any(non_flat):
        return 50.0
    return float(np.mean(np.sign(actual_diff[non_flat]) == np.sign(pred_diff[non_flat])) * 100.0)


def _fit_predict_prophet_map_fallback(ds_train, y_train, ds_pred, cps: float = 0.05):
    """Giải bài toán MAP của Stan Prophet bằng L-BFGS-B khi cmdstanpy gặp lỗi DLL trên Windows."""
    from scipy.optimize import minimize

    ds_tr = pd.to_datetime(pd.Series(ds_train)).reset_index(drop=True)
    ds_pr = pd.to_datetime(pd.Series(ds_pred)).reset_index(drop=True)
    y_arr = np.asarray(y_train, dtype=np.float64)
    y_scale = float(np.max(np.abs(y_arr))) or 1.0
    y_s = y_arr / y_scale

    t0 = ds_tr.iloc[0]
    t_span = float((ds_tr.iloc[-1] - t0).total_seconds()) or 86400.0
    t_tr = (ds_tr - t0).dt.total_seconds().values.astype(np.float64) / t_span
    t_pr = (ds_pr - t0).dt.total_seconds().values.astype(np.float64) / t_span

    n_tr = len(t_tr)
    n_cp = min(25, max(1, int(n_tr * 0.8) - 2))
    cp_idx = np.linspace(1, max(1, int(n_tr * 0.8) - 1), n_cp, dtype=int)
    s_cp = t_tr[cp_idx]
    A_tr = (t_tr[:, None] >= s_cp[None, :]).astype(np.float64) * (t_tr[:, None] - s_cp[None, :])
    A_pr = (t_pr[:, None] >= s_cp[None, :]).astype(np.float64) * (t_pr[:, None] - s_cp[None, :])

    def _fourier(ds_s):
        days = (ds_s - pd.Timestamp("1970-01-01")).dt.total_seconds().values / 86400.0
        cols = []
        for k_i in range(1, 11):
            ang = 2.0 * np.pi * k_i * days / 365.25
            cols.extend([np.sin(ang), np.cos(ang)])
        for k_i in range(1, 4):
            ang = 2.0 * np.pi * k_i * days / 7.0
            cols.extend([np.sin(ang), np.cos(ang)])
        return np.column_stack(cols)

    X_tr = _fourier(ds_tr)
    X_pr = _fourier(ds_pr)
    n_seas = X_tr.shape[1]

    k_init = float(y_s[-1] - y_s[0])
    m_init = float(y_s[0])
    p0 = np.zeros(2 + n_cp + n_seas, dtype=np.float64)
    p0[0], p0[1] = k_init, m_init
    sigma_obs = max(1e-3, float(np.std(np.diff(y_s))) if n_tr > 2 else 0.02)
    eps = 1e-7

    def _obj(params):
        k_v = params[0]
        m_v = params[1]
        delta = params[2 : 2 + n_cp]
        beta = params[2 + n_cp :]
        pred = (k_v * t_tr + m_v) + A_tr @ delta + X_tr @ beta
        err = pred - y_s
        inv_s2 = 1.0 / (sigma_obs * sigma_obs)
        abs_d = np.sqrt(delta * delta + eps * eps)
        loss = (
            0.5 * inv_s2 * float(np.dot(err, err))
            + (1.0 / cps) * float(np.sum(abs_d))
            + 0.005 * float(np.dot(beta, beta))
        )
        grad = np.empty_like(params)
        ce = inv_s2 * err
        grad[0] = float(np.dot(ce, t_tr))
        grad[1] = float(np.sum(ce))
        grad[2 : 2 + n_cp] = A_tr.T @ ce + (1.0 / cps) * (delta / abs_d)
        grad[2 + n_cp :] = X_tr.T @ ce + 0.01 * beta
        return loss, grad

    res = minimize(_obj, p0, method="L-BFGS-B", jac=True, options={"maxiter": 250})
    p_opt = res.x
    trend_pr = ((p_opt[0] * t_pr + p_opt[1]) + A_pr @ p_opt[2 : 2 + n_cp]) * y_scale
    yhat_pr = trend_pr + (X_pr @ p_opt[2 + n_cp :]) * y_scale
    return pd.DataFrame({"ds": ds_pr, "trend": trend_pr, "yhat": yhat_pr})


def _fit_predict_prophet_safe(ds_train, y_train, ds_pred, cps: float = 0.05):
    try:
        from prophet import Prophet

        m = Prophet(
            changepoint_prior_scale=cps,
            yearly_seasonality=True,
            weekly_seasonality=True,
            daily_seasonality=False,
        )
        m.fit(pd.DataFrame({"ds": ds_train, "y": y_train}))
        return m.predict(pd.DataFrame({"ds": ds_pred}))[["ds", "trend", "yhat"]]
    except Exception:
        return _fit_predict_prophet_map_fallback(ds_train, y_train, ds_pred, cps=cps)


@st.cache_data(ttl=1800, show_spinner=False)
def fetch_live(symbol, n_years):
    df = yf.download(symbol, period=f"{n_years}y", auto_adjust=True, progress=False)
    if df.empty:
        return None
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    df = df[["Open", "High", "Low", "Close", "Volume"]].copy().reset_index()
    df.rename(columns={df.columns[0]: "Date"}, inplace=True)
    df["Date"] = pd.to_datetime(df["Date"]).dt.tz_localize(None)
    df = _adjust_unadjusted_vn_splits(df, symbol)

    close = df["Close"]
    df["SMA_20"] = close.rolling(20).mean()
    df["EMA_50"] = close.ewm(span=50, adjust=False).mean()
    df["EMA_12"] = close.ewm(span=12, adjust=False).mean()
    df["EMA_26"] = close.ewm(span=26, adjust=False).mean()
    macd = df["EMA_12"] - df["EMA_26"]

    bb_std = close.rolling(20).std(ddof=1)
    bb_upper = df["SMA_20"] + 2.0 * bb_std
    bb_lower = df["SMA_20"] - 2.0 * bb_std

    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    df["AVG_GAIN"] = gain.ewm(alpha=1.0 / 14.0, min_periods=14, adjust=False).mean()
    df["AVG_LOSS"] = loss.ewm(alpha=1.0 / 14.0, min_periods=14, adjust=False).mean()
    rs = df["AVG_GAIN"] / (df["AVG_LOSS"] + 1e-9)
    rsi_14 = 100.0 - (100.0 / (1.0 + rs))

    df["Log_Ret"] = np.log(close / close.shift(1))
    df["SMA_Dist"] = (close - df["SMA_20"]) / (df["SMA_20"] + 1e-9)
    df["EMA_Dist"] = (close - df["EMA_50"]) / (df["EMA_50"] + 1e-9)
    df["MACD_Pct"] = macd / (close + 1e-9)
    df["BB_Pos"] = (close - bb_lower) / (bb_upper - bb_lower + 1e-9)
    df["RSI_Norm"] = (rsi_14 - 50.0) / 50.0
    return df.dropna().reset_index(drop=True)


@st.cache_data(ttl=1800, max_entries=5, show_spinner=False)
def train_live_stationary_hybrid(df, symbol, n_future, time_step=30):
    import tensorflow as tf
    from prophet import Prophet
    from sklearn.preprocessing import StandardScaler
    from sklearn.metrics import mean_squared_error, mean_absolute_error
    from tensorflow.keras.models import Sequential
    from tensorflow.keras.layers import Input, LSTM, Dense, Dropout
    from tensorflow.keras.callbacks import EarlyStopping

    tf.keras.backend.clear_session()
    tf.random.set_seed(42)
    np.random.seed(42)

    df = df.copy()
    n = len(df)
    train_size = int(n * 0.8)
    log_close = np.log(df["Close"].values)
    dates = df["Date"]

    p_step = np.zeros(n)
    fc_tr = _fit_predict_prophet_safe(dates.iloc[:train_size], log_close[:train_size], dates.iloc[:train_size])
    yhat_tr = fc_tr["yhat"].values
    p_step[:train_size] = np.diff(yhat_tr, prepend=yhat_tr[0])

    for b in range(train_size, n, 90):
        end_b = min(b + 90, n)
        fc_b = _fit_predict_prophet_safe(dates.iloc[:b], log_close[:b], dates.iloc[b - 1:end_b])
        yhat_b = fc_b["yhat"].values
        p_step[b:end_b] = np.diff(yhat_b)

    df["Res_Ret"] = df["Log_Ret"].values - p_step

    scaler = StandardScaler()
    scaler.fit(df[LIVE_FEATURE_COLS].iloc[:train_size])
    feat_sc = scaler.transform(df[LIVE_FEATURE_COLS])

    n_feats = len(LIVE_FEATURE_COLS)
    X_tr = np.array([feat_sc[i - time_step:i, :] for i in range(time_step, train_size)], dtype=np.float32)
    y_tr = feat_sc[time_step:train_size, 0].astype(np.float32)
    X_te = np.array([feat_sc[i - time_step:i, :] for i in range(train_size, n)], dtype=np.float32)

    val_frac = 0.15
    model = Sequential([
        Input(shape=(time_step, n_feats)),
        LSTM(48, return_sequences=True),
        Dropout(0.2),
        LSTM(24, return_sequences=False),
        Dropout(0.2),
        Dense(1),
    ])
    model.compile(optimizer="adam", loss=tf.keras.losses.Huber())
    es = EarlyStopping(monitor="val_loss", patience=3, restore_best_weights=True)
    model.fit(X_tr, y_tr, validation_split=val_frac, epochs=18, batch_size=32, callbacks=[es], verbose=0)

    res_mean = float(scaler.mean_[0])
    res_scale = float(scaler.scale_[0])

    res_te = model.predict(X_te, verbose=0).flatten() * res_scale + res_mean
    y_prev = df["Close"].iloc[train_size - 1:n - 1].values
    y_true = df["Close"].iloc[train_size:n].values
    hyb_te = y_prev * np.exp(p_step[train_size:n] + res_te)

    # Split Conformal Calibration trên phần đuôi Validation (15% cuối của X_tr, Zero Test Leakage)
    from backend.services.quant_stats import compute_causal_local_volatility, compute_split_conformal_q95

    tr_pred_res = model.predict(X_tr, verbose=0).flatten() * res_scale + res_mean
    tr_res_true = df["Res_Ret"].iloc[time_step:train_size].values
    n_tr_seq = len(X_tr)
    cal_len = max(10, min(n_tr_seq // 2, int(round(n_tr_seq * val_frac))))
    proper_tr_err = tr_res_true[:-cal_len] - tr_pred_res[:-cal_len] if n_tr_seq > cal_len + 10 else (tr_res_true - tr_pred_res)
    aleatoric_std = float(np.std(proper_tr_err))
    local_ale_all = compute_causal_local_volatility(
        df["Log_Ret"].values, train_end=train_size, base_aleatoric_std=aleatoric_std
    )
    cal_df_start = train_size - cal_len
    inp_cal_tf = tf.convert_to_tensor(X_tr[-cal_len:], dtype=tf.float32)
    mc_cal = np.stack([model(inp_cal_tf, training=True).numpy().flatten() * res_scale + res_mean for _ in range(20)], axis=0)
    total_cal_std = np.sqrt(np.std(mc_cal, axis=0) ** 2 + local_ale_all[cal_df_start:train_size] ** 2)
    conformal_q95 = compute_split_conformal_q95(np.abs(tr_res_true[-cal_len:] - tr_pred_res[-cal_len:]), total_cal_std, alpha=0.05)
    terminal_ale_std = float(local_ale_all[-1]) if len(local_ale_all) > 0 else aleatoric_std
    sim_noise_std = terminal_ale_std * float(np.clip(conformal_q95 / 1.96, 0.90, 1.85))

    start_next = dates.iloc[-1] + pd.Timedelta(days=1)
    if is_crypto_ticker(symbol):
        f_dates = pd.date_range(start=start_next, periods=n_future, freq="D")
    else:
        f_dates = pd.bdate_range(start=start_next, periods=n_future)

    fc_full = _fit_predict_prophet_safe(
        dates,
        log_close,
        pd.concat([dates, pd.Series(f_dates)], ignore_index=True),
    )
    p_step_future = np.diff(fc_full["yhat"].values[n - 1:])

    n_mc = 50
    win_batch = np.tile(feat_sc[-time_step:, :], (n_mc, 1, 1)).astype(np.float32)
    cur_close = np.full(n_mc, float(df["Close"].iloc[-1]), dtype=np.float64)
    close_hist = np.tile(df["Close"].iloc[-20:].values.astype(np.float64), (n_mc, 1))
    ema12 = np.full(n_mc, float(df["EMA_12"].iloc[-1]), dtype=np.float64)
    ema26 = np.full(n_mc, float(df["EMA_26"].iloc[-1]), dtype=np.float64)
    ema50 = np.full(n_mc, float(df["EMA_50"].iloc[-1]), dtype=np.float64)
    avg_gain = np.full(n_mc, float(df["AVG_GAIN"].iloc[-1]), dtype=np.float64)
    avg_loss = np.full(n_mc, float(df["AVG_LOSS"].iloc[-1]), dtype=np.float64)

    sc_means = scaler.mean_.astype(np.float64)
    sc_scales = scaler.scale_.astype(np.float64)
    mc_paths = np.zeros((n_mc, n_future), dtype=np.float64)
    rng = np.random.default_rng(42)

    for step_idx in range(n_future):
        inp = tf.convert_to_tensor(win_batch, dtype=tf.float32)
        nxt_res_sc = model(inp, training=True).numpy().flatten()
        nxt_res = nxt_res_sc * res_scale + res_mean
        noise = rng.normal(0.0, sim_noise_std, size=n_mc)

        nxt_res_sim = nxt_res + noise
        nxt_log_ret = float(p_step_future[step_idx]) + nxt_res_sim
        nxt_close = cur_close * np.exp(nxt_log_ret)
        mc_paths[:, step_idx] = nxt_close

        close_hist = np.concatenate([close_hist[:, 1:], nxt_close[:, None]], axis=1)
        sma20 = np.mean(close_hist, axis=1)
        bb_std = np.std(close_hist, axis=1, ddof=1)

        ema12 = (2.0 / 13.0) * nxt_close + (11.0 / 13.0) * ema12
        ema26 = (2.0 / 27.0) * nxt_close + (25.0 / 27.0) * ema26
        ema50 = (2.0 / 51.0) * nxt_close + (49.0 / 51.0) * ema50

        diff_c = nxt_close - cur_close
        g = np.maximum(diff_c, 0.0)
        l = np.maximum(-diff_c, 0.0)
        avg_gain = (1.0 / 14.0) * g + (13.0 / 14.0) * avg_gain
        avg_loss = (1.0 / 14.0) * l + (13.0 / 14.0) * avg_loss
        rsi14 = 100.0 - (100.0 / (1.0 + avg_gain / (avg_loss + 1e-9)))

        sma_dist = (nxt_close - sma20) / (sma20 + 1e-9)
        ema_dist = (nxt_close - ema50) / (ema50 + 1e-9)
        macd_pct = (ema12 - ema26) / (nxt_close + 1e-9)
        bb_pos = (nxt_close - (sma20 - 2.0 * bb_std)) / (4.0 * bb_std + 1e-9)
        rsi_norm = (rsi14 - 50.0) / 50.0

        nxt_raw = np.column_stack([
            nxt_res_sim,
            nxt_log_ret,
            sma_dist,
            ema_dist,
            macd_pct,
            bb_pos,
            rsi_norm,
        ])
        nxt_sc = ((nxt_raw - sc_means) / sc_scales).astype(np.float32)
        win_batch = np.concatenate([win_batch[:, 1:, :], nxt_sc[:, None, :]], axis=1)
        cur_close = nxt_close

    tf.keras.backend.clear_session()

    f_mean = np.mean(mc_paths, axis=0)
    f_low = np.percentile(mc_paths, 2.5, axis=0)
    f_high = np.percentile(mc_paths, 97.5, axis=0)

    metrics = {
        "RMSE": float(np.sqrt(mean_squared_error(y_true, hyb_te))),
        "MAE": float(mean_absolute_error(y_true, hyb_te)),
        "MAPE": float(np.mean(np.abs((y_true - hyb_te) / (np.abs(y_true) + 1e-9))) * 100),
        "DA": _calc_directional_accuracy(y_true, hyb_te, y_prev),
    }
    return fc_full[["ds", "trend"]], f_dates, f_mean, f_low, f_high, metrics


# ==========================================================
# 5. SIDEBAR ĐIỀU KHIỂN ĐỒNG BỘ VỚI HERO CTA
# ==========================================================
with st.sidebar:
    st.markdown("### ⚡ FinQuant PRO Control")
    mode_options = ["Benchmark & Backtest (4 mã)", "Live Forecast AI (Mã bất kỳ)"]
    cur_mode_idx = 0 if st.session_state["app_mode"] == "benchmark" else 1
    chosen_mode = st.radio("Chế độ vận hành", mode_options, index=cur_mode_idx)
    new_mode = "benchmark" if chosen_mode == mode_options[0] else "live"
    if new_mode != st.session_state["app_mode"]:
        st.session_state["app_mode"] = new_mode
        st.rerun()

    st.divider()
    asset_keys = list(BENCHMARK_MAP.keys())
    cur_asset_idx = asset_keys.index(st.session_state["selected_asset_key"]) if st.session_state["selected_asset_key"] in asset_keys else 0
    selected_label = st.selectbox("Tài sản chuẩn (Benchmark)", asset_keys, index=cur_asset_idx)
    if selected_label != st.session_state["selected_asset_key"]:
        st.session_state["selected_asset_key"] = selected_label
        st.rerun()

    st.markdown("**Lớp biểu đồ Benchmark**")
    show_models = st.multiselect(
        "Đường mô hình đối chiếu",
        ["Naive", "Prophet", "LSTM", "Hybrid_Tech", "Hybrid_Macro"],
        default=["Prophet", "LSTM", "Hybrid_Macro"],
    )
    show_ci = st.checkbox("Hiển thị dải tin cậy 95% (MC Dropout)", value=True)
    show_ind = st.multiselect(
        "Chỉ báo trên biểu đồ nến",
        ["SMA_20", "EMA_50", "Bollinger Bands"],
        default=["SMA_20", "EMA_50"],
    )

    st.divider()
    st.markdown("**Tham số Live Forecast**")
    sb_ticker = st.text_input("Mã Yahoo Finance", value=st.session_state["live_ticker_input"]).strip().upper()
    st.session_state["live_ticker_input"] = sb_ticker or "VNM.VN"
    st.session_state["live_years_input"] = st.selectbox(
        "Lịch sử huấn luyện",
        [2, 3, 5],
        index=[2, 3, 5].index(st.session_state["live_years_input"]),
        format_func=lambda x: f"{x} năm gần nhất",
    )
    st.session_state["live_horizon_input"] = st.slider(
        "Số phiên dự báo (T+N)", 7, 30, value=st.session_state["live_horizon_input"]
    )


# ==========================================================
# 6. A. TOP HEADER & DẢI 4 THẺ TICKER TÀI SẢN
# ==========================================================
snapshots = load_all_ticker_snapshots()
selected_folder = BENCHMARK_MAP[st.session_state["selected_asset_key"]]

render_html("""
<div class="fq-topbar">
    <div class="fq-brand">
        <div class="fq-logo">FQ</div>
        <div>
            <div class="fq-brand-name">FinQuant <span>PRO</span></div>
            <div class="fq-brand-sub">Stationary Hybrid Prophet–LSTM • Quantitative Terminal</div>
        </div>
    </div>
    <div class="fq-pills">
        <span class="fq-status-pill accent"><span class="fq-live-dot"></span> Stationary Hybrid</span>
        <span class="fq-status-pill">Zero Leakage</span>
        <span class="fq-status-pill">4 Thị trường</span>
    </div>
</div>
""")

ticker_cards_html = []
for snap in snapshots:
    is_act = "active" if snap["folder"] == selected_folder else ""
    pos = snap["return_pct"] >= 0
    b_cls = "pos" if pos else "neg"
    spark_svg = build_sparkline_svg(snap["spark"], pos)
    ticker_cards_html.append(f"""
    <div class="fq-ticker-card {is_act}">
        <div class="fq-tk-top">
            <div>
                <div class="fq-tk-sym">{html.escape(snap["ticker"])}</div>
                <div class="fq-tk-cat">{html.escape(snap["category"])}</div>
            </div>
            <span class="fq-tk-badge {b_cls}">{snap["return_pct"]:+.2f}%</span>
        </div>
        <div class="fq-tk-mid">
            <div>
                <div class="fq-tk-price">{fmt_num(snap["last_close"], snap["is_fx"])}</div>
                <div class="fq-tk-mape">MAPE <b>{snap["mape"]:.2f}%</b> • Sharpe <b>{snap["sharpe"]:.2f}</b></div>
            </div>
            {spark_svg}
        </div>
    </div>
    """)
render_html(f'<div class="fq-ticker-grid">{"".join(ticker_cards_html)}</div>')


# ==========================================================
# 7. B. HERO BANNER (KIỂU FIREANT)
# ==========================================================
render_html("""
<div class="fq-hero">
    <div class="fq-hero-badge">
        <span class="fq-live-dot"></span>
        <span>Stationary Hybrid Prophet–LSTM • Monte Carlo Dropout 95%</span>
    </div>
    <h1 class="fq-hero-h1">
        <span class="fq-hero-line1">Dự báo tài chính đa thị trường.</span>
        <span class="fq-hero-line2">Minh bạch trên một nền tảng.</span>
    </h1>
    <p class="fq-hero-sub">
        Kiểm định thực nghiệm trên 4 lớp tài sản chuẩn (VCB.VN, FPT.VN, GC=F, EURUSD=X) với 5 chỉ báo kỹ thuật dừng, biến ngoại sinh vĩ mô và kiểm định cuốn chiếu Walk-Forward 3 chu kỳ.
    </p>
</div>
""")

_, c_cta1, c_cta2, _ = st.columns([1.4, 1.35, 1.35, 1.4], gap="small")
with c_cta1:
    if st.button("🖥️ Mở Benchmark Terminal", key="hero_cta_primary", use_container_width=True):
        st.session_state["app_mode"] = "benchmark"
        st.rerun()
with c_cta2:
    if st.button("⚡ Chạy Live Forecast AI", key="hero_cta_secondary", use_container_width=True):
        st.session_state["app_mode"] = "live"
        st.rerun()


# ==========================================================
# 8. C. KHÔNG GIAN PHÂN TÍCH CHÍNH (BENTO TERMINAL FRAME)
# ==========================================================
bundle = load_asset_bundle(selected_folder)
if bundle is None:
    st.error(f"Không tìm thấy dữ liệu kiểm định tại `artifacts/{selected_folder}`.")
    st.stop()

summary, pred_df, ohlcv_df, asset_dir = bundle
ticker = summary["ticker"]
is_fx = ticker == "EURUSD=X"
macro_str = ", ".join(summary["macro_features"])

m_hyb = summary["final_test_metrics"]["Hybrid + Vĩ mô (Full)"]
m_pro = summary["final_test_metrics"]["Prophet (Đơn lẻ)"]
bt_hyb = summary["backtest"]["hybrid"]
bt_bh = summary["backtest"]["buy_and_hold"]
rmse_diff = m_hyb["RMSE"] - m_pro["RMSE"]
mape_diff = m_hyb["MAPE"] - m_pro["MAPE"]
ret_diff = bt_hyb["Total_Return_%"] - bt_bh["Total_Return_%"]

if st.session_state["app_mode"] == "benchmark":
    # Dải 4 thẻ KPI nổi bật
    render_kpis([
        {
            "label": f"RMSE • {ticker} (Hybrid + Vĩ mô)",
            "value": fmt_num(m_hyb["RMSE"], is_fx),
            "delta": f"{fmt_num(rmse_diff, is_fx)} vs Prophet",
            "tone": "good" if rmse_diff <= 0 else "bad",
        },
        {
            "label": "MAPE (Sai số phần trăm)",
            "value": f"{m_hyb['MAPE']:.2f}%",
            "delta": f"{mape_diff:+.2f}% vs Prophet",
            "tone": "good" if mape_diff <= 0 else "bad",
        },
        {
            "label": "Độ chính xác chiều (DA)",
            "value": f"{m_hyb['DA']:.2f}%" if m_hyb.get("DA") is not None else "N/A",
            "delta": f"Tập Test 20% ({len(pred_df)} phiên)",
            "tone": "neutral",
        },
        {
            "label": "Lợi nhuận Backtest",
            "value": f"{bt_hyb['Total_Return_%']:+.2f}%",
            "delta": f"{ret_diff:+.2f}% vs Buy & Hold",
            "tone": "good" if ret_diff >= 0 else "bad",
        },
    ], cols=4)

    # Khung Terminal Bento Frame
    with st.container(border=True, key="terminal_frame"):
        render_html(f"""
        <div class="fq-term-header">
            <div style="display:flex;align-items:center;gap:14px;">
                <div class="fq-term-dots">
                    <span class="fq-dot r"></span>
                    <span class="fq-dot y"></span>
                    <span class="fq-dot g"></span>
                </div>
                <span class="fq-term-title">
                    <span class="fq-live-dot"></span>
                    FINQUANT TERMINAL — {html.escape(ticker)}
                </span>
            </div>
            <span class="fq-term-meta">
                Vĩ mô: {html.escape(macro_str)} • {pred_df['Date'].iloc[0].strftime('%d/%m/%Y')} → {pred_df['Date'].iloc[-1].strftime('%d/%m/%Y')}
            </span>
        </div>
        """)

        # Thanh chọn nhanh mã ngay trong Terminal (đồng bộ Sidebar)
        q_cols = st.columns([2.2, 2.8, 1.5], vertical_alignment="center")
        with q_cols[0]:
            quick_asset = st.selectbox(
                "Chuyển nhanh tài sản chuẩn",
                list(BENCHMARK_MAP.keys()),
                index=list(BENCHMARK_MAP.keys()).index(st.session_state["selected_asset_key"]),
                key="term_asset_select",
                label_visibility="collapsed",
            )
            if quick_asset != st.session_state["selected_asset_key"]:
                st.session_state["selected_asset_key"] = quick_asset
                st.rerun()
        with q_cols[1]:
            show_models_local = st.multiselect(
                "Đường mô hình",
                ["Naive", "Prophet", "LSTM", "Hybrid_Tech", "Hybrid_Macro"],
                default=show_models,
                key="term_models_ms",
                label_visibility="collapsed",
            )
        with q_cols[2]:
            show_ci_local = st.checkbox("Dải CI 95%", value=show_ci, key="term_ci_chk")

        tab_fc, tab_ab, tab_bt, tab_csv = st.tabs([
            "📈 Dự báo & Nến Kỹ thuật",
            "🧪 Ablation & Walk-Forward",
            "💰 Backtesting Thực chiến",
            "📋 Dữ liệu & Xuất CSV",
        ])

        # --- TAB 1: Dự báo & CI 95% + Nến OHLCV & RSI/MACD ---
        with tab_fc:
            fig = go.Figure()
            if show_ci_local:
                fig.add_trace(go.Scatter(
                    x=pd.concat([pred_df["Date"], pred_df["Date"][::-1]]),
                    y=pd.concat([pred_df["CI_Upper_95"], pred_df["CI_Lower_95"][::-1]]),
                    fill="toself",
                    fillcolor="rgba(56, 189, 248, 0.14)",
                    line=dict(color="rgba(56, 189, 248, 0.30)", width=0.8),
                    hoverinfo="skip",
                    name="Vùng tin cậy 95%",
                ))

            fig.add_trace(go.Scatter(
                x=pred_df["Date"], y=pred_df["Actual"],
                name="Giá thực tế (Actual)",
                line=dict(color="#F8FAFC", width=2.2),
            ))

            styles = {
                "Naive": ("#94A3B8", "dot", "Naive Baseline"),
                "Prophet": ("#F59E0B", "dash", "Prophet (Đơn lẻ)"),
                "LSTM": ("#A855F7", "dot", "LSTM (Đơn lẻ)"),
                "Hybrid_Tech": ("#22D3EE", "dashdot", "Hybrid Thuần kỹ thuật"),
                "Hybrid_Macro": ("#38BDF8", "solid", "Hybrid + Vĩ mô (Full)"),
            }
            for col in show_models_local:
                if col in pred_df.columns:
                    color, dash, label = styles[col]
                    fig.add_trace(go.Scatter(
                        x=pred_df["Date"], y=pred_df[col], name=label,
                        line=dict(color=color, dash=dash, width=2.7 if col == "Hybrid_Macro" else 1.6),
                    ))

            apply_terminal_chart_layout(fig, height=450, y_title="Giá đóng cửa", show_range_buttons=True)
            st.plotly_chart(fig, use_container_width=True)

            st.markdown("##### Cấu trúc Nến OHLCV, SMA/EMA/Bollinger & Động lượng RSI(14) / MACD (200 phiên cuối)")
            recent = ohlcv_df.tail(200)
            has_rsi = "RSI_14" in recent.columns
            has_macd = "MACD" in recent.columns
            n_rows = 1 + int(has_rsi) + int(has_macd)
            row_heights = [0.54, 0.23, 0.23] if n_rows == 3 else ([0.68, 0.32] if n_rows == 2 else [1.0])

            fig_c = make_subplots(
                rows=n_rows, cols=1, shared_xaxes=True,
                vertical_spacing=0.06, row_heights=row_heights,
            )
            fig_c.add_trace(go.Candlestick(
                x=recent["Date"], open=recent["Open"], high=recent["High"],
                low=recent["Low"], close=recent["Close"], name="OHLC",
                increasing_line_color="#10B981", increasing_fillcolor="rgba(16, 185, 129, 0.85)",
                decreasing_line_color="#EF4444", decreasing_fillcolor="rgba(239, 68, 68, 0.85)",
            ), row=1, col=1)

            if "SMA_20" in show_ind and "SMA_20" in recent.columns:
                fig_c.add_trace(go.Scatter(
                    x=recent["Date"], y=recent["SMA_20"], name="SMA 20",
                    line=dict(color="#F59E0B", width=1.6),
                ), row=1, col=1)
            if "EMA_50" in show_ind and "EMA_50" in recent.columns:
                fig_c.add_trace(go.Scatter(
                    x=recent["Date"], y=recent["EMA_50"], name="EMA 50",
                    line=dict(color="#38BDF8", width=1.6),
                ), row=1, col=1)
            if "Bollinger Bands" in show_ind and "BB_Upper" in recent.columns:
                fig_c.add_trace(go.Scatter(
                    x=recent["Date"], y=recent["BB_Upper"], name="BB Upper",
                    line=dict(color="#94A3B8", dash="dot", width=1.1),
                ), row=1, col=1)
                fig_c.add_trace(go.Scatter(
                    x=recent["Date"], y=recent["BB_Lower"], name="BB Lower",
                    line=dict(color="#94A3B8", dash="dot", width=1.1),
                    fill="tonexty", fillcolor="rgba(148, 163, 184, 0.08)",
                ), row=1, col=1)

            fig_c.update_yaxes(title_text="Giá", row=1, col=1)
            cur_row = 2
            if has_rsi:
                fig_c.add_trace(go.Scatter(
                    x=recent["Date"], y=recent["RSI_14"], name="RSI (14)",
                    line=dict(color="#22D3EE", width=1.6),
                ), row=cur_row, col=1)
                fig_c.add_hline(y=70, line_dash="dot", line_color="#EF4444", opacity=0.65, row=cur_row, col=1)
                fig_c.add_hline(y=30, line_dash="dot", line_color="#10B981", opacity=0.65, row=cur_row, col=1)
                fig_c.update_yaxes(title_text="RSI (14)", range=[0, 100], row=cur_row, col=1)
                cur_row += 1

            if has_macd:
                macd_colors = np.where(recent["MACD"] >= 0, "#10B981", "#EF4444")
                fig_c.add_trace(go.Bar(
                    x=recent["Date"], y=recent["MACD"], name="MACD",
                    marker_color=macd_colors, opacity=0.85,
                ), row=cur_row, col=1)
                fig_c.add_hline(y=0, line_dash="dot", line_color="#94A3B8", opacity=0.55, row=cur_row, col=1)
                fig_c.update_yaxes(title_text="MACD", row=cur_row, col=1)

            apply_terminal_chart_layout(fig_c, height=540 if n_rows == 3 else 430)
            fig_c.update_layout(xaxis_rangeslider_visible=False)
            st.plotly_chart(fig_c, use_container_width=True)

        # --- TAB 2: Ablation & Walk-Forward + Optuna ---
        with tab_ab:
            col_a, col_b = st.columns([3, 2], gap="medium")
            with col_a:
                st.markdown("##### 1. Đối chứng Tập Test 20% Cuối (Ablation Study)")
                ab_rows = []
                for model_name, vals in summary["final_test_metrics"].items():
                    da_str = f"{vals['DA']:.2f}%" if vals.get("DA") is not None and not np.isnan(vals["DA"]) else "—"
                    ab_rows.append([
                        model_name,
                        fmt_num(vals["RMSE"], is_fx),
                        fmt_num(vals["MAE"], is_fx),
                        f"{vals['MAPE']:.2f}%",
                        da_str,
                    ])
                render_fintech_table(["Mô hình", "RMSE", "MAE", "MAPE", "DA (%)"], ab_rows, highlight_idx=len(ab_rows) - 1)

                st.write("")
                st.markdown("##### 2. Kiểm định Cuốn chiếu Walk-Forward (3 Chu kỳ Thị trường)")
                wf_rows = []
                for row in summary["walk_forward"]:
                    da_v = row.get("DA_Mean")
                    da_s = f"{da_v:.2f}%" if da_v is not None and not (isinstance(da_v, float) and np.isnan(da_v)) else "—"
                    wf_rows.append([
                        row["Mô hình"],
                        fmt_num(row["RMSE_Mean"], is_fx),
                        fmt_num(row["RMSE_Std"], is_fx),
                        fmt_num(row["MAE_Mean"], is_fx),
                        f"{row['MAPE_Mean']:.2f}%",
                        da_s,
                    ])
                render_fintech_table(["Mô hình", "RMSE Mean", "RMSE Std", "MAE Mean", "MAPE Mean", "DA Mean (%)"], wf_rows, highlight_idx=len(wf_rows) - 1)

            with col_b:
                st.markdown("##### 3. Siêu tham số Tối ưu (Bayesian Optuna)")
                bp = summary["best_params"]
                render_html(f"""
                <div class="fq-param-grid">
                    <div class="fq-param-cell"><div class="fq-param-k">Changepoint Scale</div><div class="fq-param-v">{bp["changepoint_prior_scale"]:.5f}</div></div>
                    <div class="fq-param-cell"><div class="fq-param-k">LSTM Units</div><div class="fq-param-v">{bp["units"]}</div></div>
                    <div class="fq-param-cell"><div class="fq-param-k">Dropout Rate</div><div class="fq-param-v">{bp["dropout"]:.3f}</div></div>
                    <div class="fq-param-cell"><div class="fq-param-k">Learning Rate</div><div class="fq-param-v">{bp["lr"]:.5f}</div></div>
                    <div class="fq-param-cell"><div class="fq-param-k">Batch Size</div><div class="fq-param-v">{bp["batch_size"]}</div></div>
                    <div class="fq-param-cell"><div class="fq-param-k">Biến Vĩ mô</div><div class="fq-param-v">{html.escape(macro_str)}</div></div>
                </div>
                """)
                optuna_img = os.path.join(asset_dir, f"chart_optuna_{selected_folder}.png")
                if os.path.exists(optuna_img):
                    st.image(optuna_img, caption=f"Lịch sử hội tụ Bayesian Optuna — {ticker}", use_container_width=True)

        # --- TAB 3: Backtesting Thực chiến ---
        with tab_bt:
            sh_diff = bt_hyb["Sharpe_Ratio"] - bt_bh["Sharpe_Ratio"]
            render_kpis([
                {
                    "label": "Hybrid AI — Tổng lợi nhuận",
                    "value": f"{bt_hyb['Total_Return_%']:+.2f}%",
                    "delta": f"{ret_diff:+.2f}% vs Buy & Hold ({bt_bh['Total_Return_%']:+.2f}%)",
                    "tone": "good" if ret_diff >= 0 else "bad",
                },
                {
                    "label": "Hybrid AI — Sharpe Ratio",
                    "value": f"{bt_hyb['Sharpe_Ratio']:.2f}",
                    "delta": f"{sh_diff:+.2f} vs Buy & Hold ({bt_bh['Sharpe_Ratio']:.2f})",
                    "tone": "good" if sh_diff >= 0 else "bad",
                },
                {
                    "label": "Hybrid AI — Max Drawdown",
                    "value": f"{bt_hyb['Max_Drawdown_%']:.2f}%",
                    "delta": f"Buy & Hold: {bt_bh['Max_Drawdown_%']:.2f}%",
                    "tone": "good" if bt_hyb["Max_Drawdown_%"] >= bt_bh["Max_Drawdown_%"] else "bad",
                },
            ], cols=3)

            fig_bt = go.Figure()
            fig_bt.add_trace(go.Scatter(
                x=pred_df["Date"], y=pred_df["Cum_Strat_Pct"],
                name="Stationary Hybrid + Vĩ mô",
                line=dict(color="#38BDF8", width=2.8),
                fill="tozeroy",
                fillcolor="rgba(56, 189, 248, 0.14)",
            ))
            fig_bt.add_trace(go.Scatter(
                x=pred_df["Date"], y=pred_df["Cum_BH_Pct"],
                name="Buy & Hold",
                line=dict(color="#94A3B8", dash="dash", width=1.8),
            ))
            fig_bt.add_hline(y=0, line_dash="dot", line_color="#EF4444", opacity=0.65)
            apply_terminal_chart_layout(fig_bt, height=430, y_title="Lợi nhuận tích lũy (%)", show_range_buttons=True)
            st.plotly_chart(fig_bt, use_container_width=True)

        # --- TAB 4: Bảng dữ liệu & Xuất CSV ---
        with tab_csv:
            tail_df = pred_df.tail(50)
            t_headers = ["Ngày", "Thực tế", "Naive", "Prophet", "LSTM", "Hybrid Tech", "Hybrid Vĩ mô", "CI 95% Dưới", "CI 95% Trên"]
            t_rows = [
                [
                    r["Date"].strftime("%d/%m/%Y"),
                    fmt_num(r["Actual"], is_fx),
                    fmt_num(r["Naive"], is_fx),
                    fmt_num(r["Prophet"], is_fx),
                    fmt_num(r["LSTM"], is_fx),
                    fmt_num(r["Hybrid_Tech"], is_fx),
                    fmt_num(r["Hybrid_Macro"], is_fx),
                    fmt_num(r["CI_Lower_95"], is_fx),
                    fmt_num(r["CI_Upper_95"], is_fx),
                ]
                for _, r in tail_df.iterrows()
            ]
            render_fintech_table(t_headers, t_rows)
            st.write("")
            st.download_button(
                label=f"⬇️ Tải toàn bộ dữ liệu dự báo & Backtest ({ticker}.csv)",
                data=pred_df.to_csv(index=False).encode("utf-8-sig"),
                file_name=f"hybrid_benchmark_{selected_folder}.csv",
                mime="text/csv",
            )

else:
    # ==========================================================
    # CHẾ ĐỘ LIVE FORECAST AI (GIỮ NGUYÊN CACHE, SESSION_STATE & CSV)
    # ==========================================================
    with st.container(border=True, key="live_control_box"):
        lc1, lc2, lc3, lc4 = st.columns([1.4, 1.2, 1.4, 1.3], vertical_alignment="bottom")
        with lc1:
            ticker_live = st.text_input(
                "Mã Yahoo Finance (VD: VNM.VN, AAPL, BTC-USD)",
                value=st.session_state["live_ticker_input"],
                key="live_main_ticker",
            ).strip().upper()
            st.session_state["live_ticker_input"] = ticker_live or "VNM.VN"
        with lc2:
            years_live = st.selectbox(
                "Lịch sử huấn luyện",
                [2, 3, 5],
                index=[2, 3, 5].index(st.session_state["live_years_input"]),
                format_func=lambda x: f"{x} năm gần nhất",
                key="live_main_years",
            )
            st.session_state["live_years_input"] = years_live
        with lc3:
            horizon = st.slider(
                "Chu kỳ dự báo (phiên)",
                7, 30,
                value=st.session_state["live_horizon_input"],
                key="live_main_horizon",
            )
            st.session_state["live_horizon_input"] = horizon
        with lc4:
            run_live = st.button("🚀 Chạy Live Forecast AI", key="live_run_cta", use_container_width=True)

    if run_live:
        with st.spinner(f"Đang tải Yahoo Finance & huấn luyện Rolling Log-Prophet + LSTM đa biến cho {ticker_live}..."):
            df_live = fetch_live(ticker_live, years_live)
            if df_live is None or len(df_live) < 120:
                st.error("Không tìm thấy mã tài sản hoặc dữ liệu lịch sử quá ngắn (< 120 phiên).")
                st.stop()
            fc_trend, f_dates, f_mean, f_low, f_high, met = train_live_stationary_hybrid(
                df_live, ticker_live, horizon
            )
            st.session_state["live_result"] = {
                "ticker": ticker_live,
                "years": years_live,
                "horizon": horizon,
                "df_live": df_live,
                "fc_trend": fc_trend,
                "f_dates": f_dates,
                "f_mean": f_mean,
                "f_low": f_low,
                "f_high": f_high,
                "met": met,
            }

    if "live_result" in st.session_state:
        res = st.session_state["live_result"]
        res_ticker = res["ticker"]
        res_horizon = res["horizon"]
        df_live = res["df_live"]
        fc_trend = res["fc_trend"]
        f_dates = res["f_dates"]
        f_mean = res["f_mean"]
        f_low = res["f_low"]
        f_high = res["f_high"]
        met = res["met"]

        last_px = float(df_live["Close"].iloc[-1])
        is_small = last_px < 10
        end_px = float(f_mean[-1])
        exp_ret_pct = ((end_px - last_px) / (last_px + 1e-9)) * 100.0

        render_kpis([
            {"label": f"Giá kỳ vọng T+{res_horizon} ({res_ticker})", "value": fmt_num(end_px, is_small), "delta": f"{exp_ret_pct:+.2f}% vs Hiện tại ({fmt_num(last_px, is_small)})", "tone": "good" if exp_ret_pct >= 0 else "bad"},
            {"label": "RMSE (Tập Test 20%)", "value": fmt_num(met["RMSE"], is_small), "delta": f"MAE: {fmt_num(met['MAE'], is_small)}", "tone": "neutral"},
            {"label": "MAPE (Tập Test 20%)", "value": f"{met['MAPE']:.2f}%", "delta": "Sai số phần trăm", "tone": "good" if met["MAPE"] < 3.5 else "neutral"},
            {"label": "Độ chính xác chiều (DA)", "value": f"{met['DA']:.2f}%", "delta": "50 kịch bản Monte Carlo", "tone": "good" if met["DA"] >= 50 else "neutral"},
        ], cols=4)

        with st.container(border=True, key="terminal_frame"):
            cal_label = "Crypto 24/7" if is_crypto_ticker(res_ticker) else "Mon–Fri"
            render_html(f"""
            <div class="fq-term-header">
                <div style="display:flex;align-items:center;gap:14px;">
                    <div class="fq-term-dots"><span class="fq-dot r"></span><span class="fq-dot y"></span><span class="fq-dot g"></span></div>
                    <span class="fq-term-title"><span class="fq-live-dot"></span> LIVE AI TERMINAL — {html.escape(res_ticker)}</span>
                </div>
                <span class="fq-term-meta">{res['years']} năm • Dự báo {res_horizon} phiên ({cal_label})</span>
            </div>
            """)

            lt1, lt2, lt3 = st.tabs(["📈 Quỹ đạo Dự báo & CI 95%", "🌊 Xu hướng Prophet Dài hạn", "📋 Bảng Dự báo & Xuất CSV"])
            with lt1:
                fig_live = go.Figure()
                recent_live = df_live.tail(160)
                fig_live.add_trace(go.Candlestick(
                    x=recent_live["Date"], open=recent_live["Open"], high=recent_live["High"],
                    low=recent_live["Low"], close=recent_live["Close"], name="Lịch sử OHLC",
                    increasing_line_color="#10B981", increasing_fillcolor="rgba(16, 185, 129, 0.85)",
                    decreasing_line_color="#EF4444", decreasing_fillcolor="rgba(239, 68, 68, 0.85)",
                ))
                fig_live.add_trace(go.Scatter(
                    x=pd.concat([pd.Series(f_dates), pd.Series(f_dates[::-1])]),
                    y=np.concatenate([f_high, f_low[::-1]]),
                    fill="toself", fillcolor="rgba(56, 189, 248, 0.16)",
                    line=dict(color="rgba(56, 189, 248, 0.35)", width=0.8),
                    name="Vùng tin cậy 95%",
                ))
                fig_live.add_trace(go.Scatter(
                    x=f_dates, y=f_mean, name=f"Dự báo Hybrid ({res_horizon} phiên)",
                    mode="lines+markers",
                    marker=dict(size=5.5, color="#38BDF8"),
                    line=dict(color="#38BDF8", width=2.8),
                ))
                apply_terminal_chart_layout(fig_live, height=470, y_title="Giá tài sản")
                fig_live.update_layout(xaxis_rangeslider_visible=False)
                st.plotly_chart(fig_live, use_container_width=True)

            with lt2:
                fig_tr = go.Figure()
                fig_tr.add_trace(go.Scatter(
                    x=fc_trend["ds"], y=np.exp(fc_trend["trend"]),
                    name="Xu hướng dài hạn Log-Prophet",
                    line=dict(color="#22D3EE", width=2.5),
                    fill="tozeroy", fillcolor="rgba(34, 211, 238, 0.10)",
                ))
                apply_terminal_chart_layout(fig_tr, height=420, y_title="Mức xu hướng", show_range_buttons=True)
                st.plotly_chart(fig_tr, use_container_width=True)

            with lt3:
                decimals = 4 if is_small else 2
                out_df = pd.DataFrame({
                    "Ngày dự báo": f_dates.strftime("%d/%m/%Y"),
                    "Giá dự báo (Hybrid)": np.round(f_mean, decimals),
                    "Cận dưới 95%": np.round(f_low, decimals),
                    "Cận trên 95%": np.round(f_high, decimals),
                })
                live_rows = [
                    [d_str, fmt_num(m_v, is_small), fmt_num(l_v, is_small), fmt_num(h_v, is_small)]
                    for d_str, m_v, l_v, h_v in zip(f_dates.strftime("%d/%m/%Y"), f_mean, f_low, f_high)
                ]
                render_fintech_table(["Ngày dự báo", "Giá dự báo (Hybrid)", "Cận dưới 95%", "Cận trên 95%"], live_rows)
                st.write("")
                st.download_button(
                    "⬇️ Tải bảng dự báo tương lai (.csv)",
                    data=out_df.to_csv(index=False).encode("utf-8-sig"),
                    file_name=f"live_forecast_{res_ticker}.csv",
                    mime="text/csv",
                )
    else:
        st.info("Nhập mã tài sản phía trên (ví dụ `VNM.VN`, `HPG.VN`, `AAPL`, `GC=F`, `BTC-USD`) và bấm **🚀 Chạy Live Forecast AI** để khởi chạy mô hình trực tuyến.")


# ==========================================================
# 9. D. KHỐI "FINQUANT COPILOT — TRỢ LÝ GIẢI THÍCH MÔ HÌNH" (2 CỘT)
# ==========================================================
render_html('<div class="fq-section-spacer"></div>')
cp_left, cp_right = st.columns([1.15, 1.0], gap="large")

with cp_left:
    with st.container(border=True, key="copilot_left_box"):
        render_html(f"""
        <div class="fq-cp-header">
            <div class="fq-cp-brand">
                <div class="fq-cp-avatar">AI</div>
                <span>FinQuant Copilot</span>
            </div>
            <span class="fq-term-meta">Dữ liệu thực • {html.escape(ticker)}</span>
        </div>
        <div class="fq-cp-bubble-bot">
            Xin chào! Chọn một câu hỏi bên dưới để tôi giải thích số liệu thực từ <b>benchmark_summary.json</b> &amp; <b>test_predictions.csv</b> của mã <b>{html.escape(ticker)}</b>.
        </div>
        """)

        copilot_questions = [
            ("Tóm tắt hiệu năng & tín hiệu hiện tại của mã này?", "q1"),
            ("So sánh Hybrid với Prophet và LSTM đơn lẻ?", "q2"),
            ("Đánh giá rủi ro Backtest (Sharpe & Max Drawdown)?", "q3"),
            ("Biến vĩ mô có cải thiện độ chính xác không?", "q4"),
        ]
        for q_text, q_slug in copilot_questions:
            if st.button(q_text, key=f"cp_btn_{q_slug}", use_container_width=True):
                st.session_state["copilot_q"] = q_text
                st.session_state["copilot_trigger_stream"] = True

        st.markdown("---")
        active_q = st.session_state["copilot_q"]
        ans_text = build_copilot_answer(active_q, summary, pred_df, ohlcv_df, is_fx)
        stream_id = f"{selected_folder}::{active_q}"

        if st.session_state.get("copilot_trigger_stream") and st.session_state.get("copilot_streamed_id") != stream_id:
            st.session_state["copilot_streamed_id"] = stream_id
            st.session_state["copilot_trigger_stream"] = False
            st.write_stream(stream_text_words(ans_text))
        else:
            st.session_state["copilot_trigger_stream"] = False
            st.markdown(ans_text)

with cp_right:
    render_html("""
    <div class="fq-cp-right">
        <div class="fq-cp-eyebrow">✦ FinQuant Copilot • Explainable AI</div>
        <div class="fq-cp-title">Hỏi mô hình như hỏi một chuyên gia định lượng.</div>
        <p class="fq-cp-desc">
            Mọi nhận định đều được truy xuất trực tiếp từ tập kiểm định Out-of-Sample, kết quả tối ưu siêu tham số Bayesian Optuna và nhật ký Backtest thực chiến — minh bạch 100%, không suy đoán cảm tính.
        </p>
        <div class="fq-tag-row">
            <span class="fq-tag-pill">Walk-Forward 3 chu kỳ</span>
            <span class="fq-tag-pill">Ablation Study</span>
            <span class="fq-tag-pill">MC Dropout 95%</span>
            <span class="fq-tag-pill">Zero Leakage</span>
        </div>
    </div>
    """)


# ==========================================================
# 10. E. KHỐI BENTO 3 CỘT "TỔNG QUAN THỰC NGHIỆM 4 THỊ TRƯỜNG"
# ==========================================================
render_html('<div class="fq-section-spacer"></div>')
wins_bh = sum(1 for s in snapshots if s["return_pct"] > s["bh_return_pct"])
total_assets = len(snapshots)

render_html(f"""
<div class="fq-bento-top">
    <div>
        <div style="font-size:0.78rem;font-weight:700;color:#38BDF8;">● Tổng hợp Thực nghiệm Đa thị trường</div>
        <h2 class="fq-bento-h2">Tổng quan Thực nghiệm 4 Thị trường.</h2>
    </div>
    <div class="fq-bento-stats">
        <div>
            <div class="fq-stat-num">{total_assets}</div>
            <div class="fq-stat-lbl">Thị trường</div>
        </div>
        <div>
            <div class="fq-stat-num">5</div>
            <div class="fq-stat-lbl">Mô hình đối chứng</div>
        </div>
        <div>
            <div class="fq-stat-num">{wins_bh}/{total_assets}</div>
            <div class="fq-stat-lbl">Thắng Buy &amp; Hold</div>
        </div>
    </div>
</div>
""")

with st.container(border=True, key="bento_3col_frame"):
    b1, b2, b3 = st.columns([1.15, 1.35, 1.0], gap="large")

    with b1:
        ranked = sorted(snapshots, key=lambda x: x["sharpe"], reverse=True)
        max_sharpe = max((abs(x["sharpe"]) for x in ranked), default=1.0) or 1.0
        bar_colors = [
            "linear-gradient(90deg, #F97316, #FB923C)",
            "linear-gradient(90deg, #2563EB, #38BDF8)",
            "linear-gradient(90deg, #06B6D4, #22D3EE)",
            "linear-gradient(90deg, #3B82F6, #60A5FA)",
        ]
        bars_html = []
        for idx, s in enumerate(ranked):
            pct_w = max(14, min(100, int((max(0.0, s["sharpe"]) / max_sharpe) * 100)))
            col_grad = bar_colors[idx % len(bar_colors)]
            bars_html.append(f"""
            <div class="fq-prog-row">
                <div class="fq-prog-head">
                    <span class="fq-prog-sym">{idx + 1}. {html.escape(s["ticker"])}</span>
                    <span class="fq-prog-val">Sharpe {s["sharpe"]:.2f} • MAPE {s["mape"]:.2f}%</span>
                </div>
                <div class="fq-prog-track">
                    <div class="fq-prog-fill" style="width:{pct_w}%;background:{col_grad};animation-delay:{idx * 0.08:.2f}s;"></div>
                </div>
            </div>
            """)
        render_html(f'<div class="fq-bento-col-title">Xếp hạng Sharpe &amp; MAPE</div>{"".join(bars_html)}')

    with b2:
        by_folder = {s["folder"]: s for s in snapshots}
        hl_cards = []
        for fkey in ("VCB_VN", "GC_F", "EURUSD_X"):
            s = by_folder.get(fkey)
            if not s:
                continue
            imp = ((s["prophet_rmse"] - s["rmse"]) / (s["prophet_rmse"] + 1e-9)) * 100.0
            alpha = s["return_pct"] - s["bh_return_pct"]
            hl_cards.append(f"""
            <div class="fq-highlight-item">
                <div class="fq-hl-top">
                    <span>{html.escape(s["ticker"])} • {html.escape(s["category"])}</span>
                    <span style="color:#10B981;">{s["return_pct"]:+.2f}%</span>
                </div>
                <div class="fq-hl-text">
                    Giảm <b>{imp:.1f}%</b> RMSE so với Prophet (MAPE <b>{s["mape"]:.2f}%</b>), vượt Buy &amp; Hold <b>{alpha:+.2f}%</b> với Max DD {s["max_dd"]:.2f}%.
                </div>
            </div>
            """)
        render_html(f'<div class="fq-bento-col-title">Điểm nhấn Thực nghiệm Nổi bật</div>{"".join(hl_cards)}')

    with b3:
        render_html(f"""
        <div class="fq-bento-col-title">Xuất Báo cáo nhanh</div>
        <div class="fq-highlight-item" style="margin-bottom:14px;">
            <div class="fq-hl-top">
                <span>Mã đang chọn</span>
                <span style="color:#38BDF8;">{html.escape(ticker)}</span>
            </div>
            <div class="fq-hl-text">
                Đầy đủ <b>{len(pred_df)} phiên</b> tập Test gồm giá thực tế, 5 mô hình đối chứng, dải tin cậy CI 95% và đường cong lợi nhuận Backtest (UTF-8 chuẩn Excel).
            </div>
        </div>
        """)
        st.download_button(
            label=f"⬇️ Tải CSV kết quả {ticker}",
            data=pred_df.to_csv(index=False).encode("utf-8-sig"),
            file_name=f"hybrid_benchmark_{selected_folder}.csv",
            mime="text/csv",
            key="bento_csv_cta",
            use_container_width=True,
        )


# ==========================================================
# 11. F. CHÂN TRANG (FOOTER)
# ==========================================================
render_html("""
<div class="fq-footer">
    <div>
        ⚠️ <b>Miễn trừ trách nhiệm học thuật:</b> Hệ thống FinQuant PRO phục vụ nghiên cứu định lượng tài chính và đồ án chuyên ngành, không cấu thành khuyến nghị đầu tư.
    </div>
    <div class="fq-footer-stack">Prophet • LSTM • Optuna • Plotly • Streamlit</div>
</div>
""")
