"""
Động cơ Dự báo Trực tuyến (Live Stationary Hybrid Prophet–LSTM) Nâng cấp:
1. Tự động ghép biến ngoại sinh vĩ mô liên thị trường theo lớp tài sản (SP500_Ret, USDVND_Ret, DXY_Ret, US10Y_Ret)
   với cơ chế căn chỉnh nhân quả (causal ffill — Zero Data Leakage).
2. Mô phỏng đồng thời động lượng AR(1) của biến vĩ mô trong 50 kịch bản Monte Carlo Dropout.
3. Lưu & nạp nhanh trọng số mô hình đã huấn luyện trên đĩa (artifacts/live_models/) giúp suy luận < 1 giây.
4. Tính kiểm định Diebold–Mariano (DM Test) và hiệu chuẩn dải tin cậy PICP / MPIW trên tập Test 20%.
"""

from __future__ import annotations

import os
import re
import threading
import time
import joblib
import numpy as np
import pandas as pd

from backend.services.quant_stats import (
    CONFORMAL_METHOD_LABEL,
    build_conformal_intervals,
    compute_causal_local_volatility,
    compute_split_conformal_q95,
    diebold_mariano_test,
    evaluate_interval_calibration,
)

_MACRO_RAM_CACHE: dict[tuple[str, int], tuple[float, dict[str, pd.DataFrame]]] = {}
_MACRO_RAM_LOCK = threading.Lock()
_MACRO_RAM_TTL_SEC = 900.0
ALLOW_LIVE_MACRO_DOWNLOAD = True

# Bộ đệm RAM giữ tối đa 4 mô hình Keras đã biên dịch @tf.function giúp suy luận < 0.5 giây
_KERAS_MODEL_RAM: dict[str, tuple[float, object, object]] = {}
_KERAS_MODEL_LOCK = threading.Lock()

TECH_FEATURE_COLS = [
    "Res_Ret",
    "Log_Ret",
    "SMA_Dist",
    "EMA_Dist",
    "MACD_Pct",
    "BB_Pos",
    "RSI_Norm",
]


def is_vn_index_derivative(symbol: str) -> bool:
    """Nhận diện Hợp đồng tương lai chỉ số Việt Nam (VN30F1M/2M/1Q/2Q, VN100F..., hoặc mã kỳ hạn VN30F2701)."""
    sym = str(symbol or "").strip().upper()
    return bool(re.match(r"^(?:VN(?:30|100)F(?:1M|2M|1Q|2Q|\d{4})|F1M|F2M|F1Q|F2Q)$", sym))


def _third_thursday_date(year: int, month: int):
    import datetime as _dt

    d0 = _dt.date(year, month, 1)
    offset = (3 - d0.weekday()) % 7
    return d0 + _dt.timedelta(days=offset + 14)


def _compute_hnx_ttm_norm_array(dates_like) -> np.ndarray:
    """
    Tính số phiên giao dịch còn lại đến ngày đáo hạn HĐTL gần nhất (Thứ Năm lần thứ 3 hàng tháng trên HNX),
    chuẩn hóa về [0.0, 1.2] (chia 22 phiên/tháng). Hoàn toàn tất định theo lịch nên biết chính xác cho cả T+1..T+N.
    """
    dts = pd.to_datetime(pd.Series(dates_like)).dt.date.tolist()
    out = np.empty(len(dts), dtype=np.float64)
    for idx, d in enumerate(dts):
        exp = _third_thursday_date(d.year, d.month)
        if d > exp:
            ny = d.year + 1 if d.month == 12 else d.year
            nm = 1 if d.month == 12 else d.month + 1
            exp = _third_thursday_date(ny, nm)
        b_days = max(0, int(np.busday_count(d.isoformat(), exp.isoformat())))
        out[idx] = min(1.25, b_days / 22.0)
    return out


def select_macro_specs_for_symbol(symbol: str) -> list[tuple[str, str]]:
    """Chọn bộ biến ngoại sinh vĩ mô / dẫn dắt chuẩn xác theo từng lớp tài sản tài chính."""
    sym = str(symbol or "").strip().upper()
    if is_vn_index_derivative(sym) or sym in ("VNINDEX", "VN30") or sym.endswith(".VN") or (len(sym) == 3 and sym.isalnum()):
        return [("^GSPC", "SP500_Ret"), ("VND=X", "USDVND_Ret")]
    if sym.endswith("=X"):
        return [("^GSPC", "SP500_Ret"), ("^TNX", "US10Y_Ret")]
    if sym.endswith("-USD"):
        # Tài sản số (Crypto 24/7): ghép chỉ số công nghệ Nasdaq + DXY; với Altcoin ghép thêm nhân tố dẫn dắt Bitcoin (BTC_Lead_Ret)
        if sym == "BTC-USD":
            return [("^IXIC", "NASDAQ_Ret"), ("DX-Y.NYB", "DXY_Ret"), ("^VIX", "VIX_Ret")]
        return [("BTC-USD", "BTC_Lead_Ret"), ("^IXIC", "NASDAQ_Ret"), ("DX-Y.NYB", "DXY_Ret")]
    # Vàng/Hàng hóa (=F) và Cổ phiếu Quốc tế (AAPL, NVDA, MSFT...)
    return [("DX-Y.NYB", "DXY_Ret"), ("^TNX", "US10Y_Ret")]


def _to_ns_date(values) -> pd.Series:
    """Chuẩn hóa cột ngày về datetime64[ns] (tz-naive, 00:00:00) để tránh lỗi lệch resolution <M8[us] vs <M8[s] trên Pandas 3.x."""
    dt = pd.to_datetime(values)
    if not isinstance(dt, pd.Series):
        dt = pd.Series(dt)
    if getattr(dt.dt, "tz", None) is not None:
        dt = dt.dt.tz_localize(None)
    return dt.dt.normalize().astype("datetime64[ns]")


def _safe_cache_slug(symbol: str, n_years: int) -> str:
    clean = re.sub(r"[^A-Z0-9]+", "_", str(symbol or "").strip().upper()).strip("_")
    return f"{clean}_{int(n_years)}Y"


def _load_macro_log_returns(
    df_dates: pd.Series,
    symbol: str,
    n_years: int,
    artifacts_dir: str,
) -> tuple[pd.DataFrame, list[str]]:
    """
    Tải và căn chỉnh chuỗi lợi suất logarit của các biến vĩ mô lên trục ngày của tài sản đích.
    Chỉ dùng ffill (dữ liệu quá khứ đã đóng cửa) -> Tuyệt đối không rò rỉ tương lai (Zero Leakage).
    """
    specs = select_macro_specs_for_symbol(symbol)
    base = pd.DataFrame({"Date": _to_ns_date(df_dates).reset_index(drop=True)})
    active_cols: list[str] = []

    yf_syms = tuple(s[0] for s in specs)
    cache_key = ("|".join(yf_syms), int(n_years))
    now = time.time()
    cached_by_col: dict[str, pd.DataFrame] | None = None
    with _MACRO_RAM_LOCK:
        hit = _MACRO_RAM_CACHE.get(cache_key)
        if hit and (now - hit[0] < _MACRO_RAM_TTL_SEC):
            cached_by_col = hit[1]

    if cached_by_col is not None:
        for _yf_tk, col_name in specs:
            ser_ret = cached_by_col.get(col_name)
            if ser_ret is not None and not ser_ret.empty:
                ser_use = ser_ret.copy()
                ser_use["Date"] = _to_ns_date(ser_use["Date"])
                merged = pd.merge_asof(
                    base[["Date"]].sort_values("Date"),
                    ser_use.sort_values("Date"),
                    on="Date",
                    direction="backward",
                )
                base[col_name] = pd.to_numeric(merged[col_name], errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
                active_cols.append(col_name)
        return base, active_cols

    raw_macro = None
    if ALLOW_LIVE_MACRO_DOWNLOAD:
        try:
            import yfinance as yf

            raw_macro = yf.download(
                list(yf_syms),
                period=f"{max(2, int(n_years) + 1)}y",
                group_by="ticker",
                auto_adjust=True,
                threads=True,
                progress=False,
            )
        except Exception:
            raw_macro = None

    # Dự phòng ngoại tuyến từ các file CSV chuẩn trong artifacts nếu mất mạng
    offline_fallback_files = {
        "SP500_Ret": (os.path.join(artifacts_dir, "VCB_VN", "full_ohlcv_features.csv"), "SP500_Ret"),
        "NASDAQ_Ret": (os.path.join(artifacts_dir, "VCB_VN", "full_ohlcv_features.csv"), "SP500_Ret"),
        "USDVND_Ret": (os.path.join(artifacts_dir, "VCB_VN", "full_ohlcv_features.csv"), "USDVND_Ret"),
        "DXY_Ret": (os.path.join(artifacts_dir, "GC_F", "full_ohlcv_features.csv"), "DXY_Ret"),
        "US10Y_Ret": (os.path.join(artifacts_dir, "GC_F", "full_ohlcv_features.csv"), "US10Y_Ret"),
    }

    built_cache: dict[str, pd.DataFrame] = {}
    for yf_tk, col_name in specs:
        ser_ret = None
        clip_lim = 0.35 if col_name in ("BTC_Lead_Ret", "VIX_Ret") else 0.15
        if raw_macro is not None and not raw_macro.empty:
            try:
                if isinstance(raw_macro.columns, pd.MultiIndex):
                    lvl0 = set(raw_macro.columns.get_level_values(0))
                    lvl1 = set(raw_macro.columns.get_level_values(1))
                    if yf_tk in lvl0:
                        sub = raw_macro[yf_tk].copy()
                    elif yf_tk in lvl1:
                        sub = raw_macro.xs(yf_tk, axis=1, level=1).copy()
                    else:
                        sub = None
                elif len(yf_syms) == 1:
                    sub = raw_macro.copy()
                else:
                    sub = None

                if sub is not None and "Close" in sub.columns:
                    sub = sub.dropna(subset=["Close"]).reset_index()
                    sub = sub.rename(columns={sub.columns[0]: "Date"})
                    sub["Date"] = _to_ns_date(sub["Date"])
                    sub = sub.drop_duplicates(subset=["Date"]).sort_values("Date")
                    closes_m = pd.to_numeric(sub["Close"], errors="coerce").replace(0, np.nan).dropna()
                    if len(closes_m) >= 30:
                        sub = sub.loc[closes_m.index].copy()
                        sub[col_name] = np.log(
                            np.maximum(closes_m.values, 1e-6)
                            / np.maximum(closes_m.shift(1).bfill().values, 1e-6)
                        )
                        sub[col_name] = sub[col_name].clip(-clip_lim, clip_lim)
                        ser_ret = sub[["Date", col_name]]
            except Exception:
                ser_ret = None

        if ser_ret is None:
            fb_spec = offline_fallback_files.get(col_name)
            if fb_spec and os.path.exists(fb_spec[0]):
                try:
                    fb_path, src_col = fb_spec
                    fb_df = pd.read_csv(fb_path, usecols=["Date", src_col]).dropna()
                    if src_col != col_name:
                        fb_df = fb_df.rename(columns={src_col: col_name})
                    fb_df["Date"] = _to_ns_date(fb_df["Date"])
                    ser_ret = fb_df.drop_duplicates(subset=["Date"]).sort_values("Date")
                except Exception:
                    ser_ret = None

        if ser_ret is not None and not ser_ret.empty:
            ser_ret = ser_ret.copy()
            ser_ret["Date"] = _to_ns_date(ser_ret["Date"])
            built_cache[col_name] = ser_ret
            merged = pd.merge_asof(
                base[["Date"]].sort_values("Date"),
                ser_ret.sort_values("Date"),
                on="Date",
                direction="backward",
            )
            vals = pd.to_numeric(merged[col_name], errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
            base[col_name] = vals
            active_cols.append(col_name)

    if built_cache:
        with _MACRO_RAM_LOCK:
            _MACRO_RAM_CACHE[cache_key] = (now, built_cache)

    return base, active_cols


def _estimate_ar1_params(series_train: np.ndarray) -> tuple[float, float]:
    """Ước lượng hệ số tự hồi quy AR(1) dừng và độ lệch chuẩn nhiễu trên tập Train (Zero Leakage)."""
    arr = np.asarray(series_train, dtype=np.float64)
    arr = arr[np.isfinite(arr)]
    if len(arr) < 15:
        return 0.0, 0.005
    x_prev = arr[:-1]
    x_curr = arr[1:]
    denom = float(np.dot(x_prev, x_prev))
    phi = float(np.dot(x_prev, x_curr) / denom) if denom > 1e-12 else 0.0
    phi = float(np.clip(phi, -0.45, 0.45))
    resid = x_curr - phi * x_prev
    sigma = float(np.std(resid))
    sigma = float(np.clip(sigma, 1e-4, 0.04))
    return phi, sigma


def _build_derivatives_analytics(
    *,
    symbol: str,
    last_fut_close: float,
    last_spot_close: float | None,
    last_date_ts: pd.Timestamp,
    derivative_meta: dict | None,
    f_mean: np.ndarray,
    f_low: np.ndarray,
    f_high: np.ndarray,
    clean_float_fn,
) -> dict:
    """
    Tính toán bảng Chiến lược Phái sinh 2 chiều (LONG / SHORT) chuẩn HNX & VSD:
      - Định giá lý thuyết Cost-of-Carry Fair Value: F* = S_0 * exp((r_f - q) * (days_to_expiry / 365))
      - Phân tích độ lệch Basis (F_0 - S_0) và chênh lệch Mispricing (F_0 - F*)
      - Tín hiệu 2 chiều LONG / SHORT / QUAN SÁT kèm lãi/lỗ dự kiến trên 1 HĐ (100,000đ/điểm) & ROI trên ký quỹ 17%.
    """
    import math

    sym_u = str(symbol or "").strip().upper()
    d_cur = pd.to_datetime(last_date_ts).date()
    if derivative_meta and derivative_meta.get("expiry_iso"):
        exp_iso = str(derivative_meta["expiry_iso"])[:10]
        exp_date = pd.to_datetime(exp_iso).date()
        exp_disp = str(derivative_meta.get("expiry_display") or exp_date.strftime("%d/%m/%Y"))
        contract_code = str(derivative_meta.get("code") or sym_u)
        alias = str(derivative_meta.get("alias") or "F1M")
    else:
        exp_date = _third_thursday_date(d_cur.year, d_cur.month)
        if d_cur > exp_date:
            ny = d_cur.year + 1 if d_cur.month == 12 else d_cur.year
            nm = 1 if d_cur.month == 12 else d_cur.month + 1
            exp_date = _third_thursday_date(ny, nm)
        exp_disp = exp_date.strftime("%d/%m/%Y")
        contract_code = f"VN30F{str(exp_date.year)[-2:]}{exp_date.month:02d}"
        alias = "F1M"

    sessions_left = max(0, int(np.busday_count(d_cur.isoformat(), exp_date.isoformat())))
    cal_days_left = max(0, int((exp_date - d_cur).days))

    spot_px = float(last_spot_close) if (last_spot_close is not None and last_spot_close > 0) else float(last_fut_close)
    basis_pts = float(last_fut_close) - spot_px
    basis_pct = (basis_pts / max(spot_px, 1.0)) * 100.0

    # Lãi suất phi rủi ro liên ngân hàng VN (~4.5%/năm) trừ tỷ suất cổ tức rổ VN30 (~1.8%/năm) => net carry ~2.7%/năm
    net_carry_rate = 0.027
    fair_val = spot_px * math.exp(net_carry_rate * (cal_days_left / 365.0))
    mispricing_pts = float(last_fut_close) - fair_val
    if mispricing_pts > 3.0:
        valuation_status = "Premium (Cao hơn Fair Value)"
    elif mispricing_pts < -3.0:
        valuation_status = "Discount (Chiết khấu dưới Fair Value)"
    else:
        valuation_status = "Cân bằng quanh Fair Value"

    pred_t1 = float(f_mean[0]) if len(f_mean) > 0 else float(last_fut_close)
    pred_end = float(f_mean[-1]) if len(f_mean) > 0 else float(last_fut_close)
    delta_t1_pts = pred_t1 - float(last_fut_close)
    delta_end_pts = pred_end - float(last_fut_close)
    weighted_pts = 0.40 * delta_t1_pts + 0.60 * delta_end_pts

    # Ngưỡng vượt phí giao dịch + thuế + trượt giá 2 chiều trên HNX (~2.5 điểm)
    if weighted_pts >= 2.5:
        action = "LONG"
        action_label = "MỞ VỊ THẾ MUA (LONG)"
        exp_pnl_pts = max(delta_end_pts, delta_t1_pts)
        tp_pts = float(np.max(f_high[: min(5, len(f_high))])) if len(f_high) > 0 else pred_end + 10.0
        sl_pts = float(f_low[0]) if len(f_low) > 0 else float(last_fut_close) - 12.0
    elif weighted_pts <= -2.5:
        action = "SHORT"
        action_label = "MỞ VỊ THẾ BÁN (SHORT)"
        exp_pnl_pts = abs(min(delta_end_pts, delta_t1_pts))
        tp_pts = float(np.min(f_low[: min(5, len(f_low))])) if len(f_low) > 0 else pred_end - 10.0
        sl_pts = float(f_high[0]) if len(f_high) > 0 else float(last_fut_close) + 12.0
    else:
        action = "NEUTRAL"
        action_label = "ĐỨNG NGOÀI / QUAN SÁT"
        exp_pnl_pts = abs(delta_end_pts)
        tp_pts = float(f_high[0]) if len(f_high) > 0 else float(last_fut_close) + 8.0
        sl_pts = float(f_low[0]) if len(f_low) > 0 else float(last_fut_close) - 8.0

    mult_vnd = 100_000.0
    margin_ratio = 0.17
    est_margin_vnd = round(float(last_fut_close) * mult_vnd * margin_ratio)
    exp_pnl_vnd = round(exp_pnl_pts * mult_vnd)
    margin_roi_pct = (exp_pnl_vnd / max(1.0, float(est_margin_vnd))) * 100.0

    return {
        "contract_code": contract_code,
        "alias": alias,
        "underlying": "VN30",
        "futures_price": clean_float_fn(round(float(last_fut_close), 2)),
        "vn30_spot": clean_float_fn(round(spot_px, 2)),
        "basis_points": clean_float_fn(round(basis_pts, 2)),
        "basis_pct": clean_float_fn(round(basis_pct, 3)),
        "fair_value": clean_float_fn(round(fair_val, 2)),
        "mispricing_points": clean_float_fn(round(mispricing_pts, 2)),
        "valuation_status": valuation_status,
        "expiry_date": exp_disp,
        "sessions_to_expiry": sessions_left,
        "action": action,
        "action_label": action_label,
        "delta_t1_points": clean_float_fn(round(delta_t1_pts, 2)),
        "delta_horizon_points": clean_float_fn(round(delta_end_pts, 2)),
        "take_profit_price": clean_float_fn(round(tp_pts, 2)),
        "stop_loss_price": clean_float_fn(round(sl_pts, 2)),
        "multiplier_vnd": 100000,
        "margin_ratio_pct": 17.0,
        "est_margin_per_contract_vnd": int(est_margin_vnd),
        "expected_pnl_per_contract_vnd": int(exp_pnl_vnd),
        "expected_margin_roi_pct": clean_float_fn(round(margin_roi_pct, 2)),
    }


def run_upgraded_live_forecast_locked(
    *,
    symbol: str,
    n_years: int,
    n_future: int,
    df_raw: pd.DataFrame,
    artifacts_dir: str,
    is_crypto: bool,
    fit_predict_prophet_fn,
    calc_da_fn,
    clean_float_fn,
    report_fn,
    check_cancelled_fn=None,
    force_retrain: bool = False,
    use_macro: bool = True,
    underlying_spot_df: pd.DataFrame | None = None,
    derivative_meta: dict | None = None,
) -> dict:
    """
    Thực thi pipeline Stationary Hybrid Prophet–LSTM đa biến (7 Kỹ thuật + Vĩ mô liên thị trường)
    với cơ chế Fast Model Cache trên đĩa (< 1 giây nếu đã có trọng số hợp lệ trong ngày).
    """
    import tensorflow as tf
    from sklearn.metrics import mean_absolute_error, mean_squared_error
    from sklearn.preprocessing import StandardScaler
    from tensorflow.keras.callbacks import Callback, EarlyStopping
    from tensorflow.keras.layers import LSTM, Dense, Dropout, Input
    from tensorflow.keras.models import Sequential, load_model

    t_start = time.perf_counter()

    def _chk():
        if check_cancelled_fn is not None:
            check_cancelled_fn()

    df = df_raw.copy().reset_index(drop=True)
    df["Date"] = _to_ns_date(df["Date"])
    df = df.sort_values("Date").reset_index(drop=True)
    close = df["Close"]
    report_fn(14, "Đang tính 7 chỉ báo kỹ thuật dừng & ghép biến ngoại sinh vĩ mô...")

    df["SMA_20"] = close.rolling(20).mean()
    df["EMA_50"] = close.ewm(span=50, adjust=False).mean()
    df["EMA_12"] = close.ewm(span=12, adjust=False).mean()
    df["EMA_26"] = close.ewm(span=26, adjust=False).mean()
    df["MACD"] = df["EMA_12"] - df["EMA_26"]

    bb_std = close.rolling(20).std(ddof=1)
    df["BB_Upper"] = df["SMA_20"] + 2.0 * bb_std
    df["BB_Lower"] = df["SMA_20"] - 2.0 * bb_std

    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    df["AVG_GAIN"] = gain.ewm(alpha=1.0 / 14.0, min_periods=14, adjust=False).mean()
    df["AVG_LOSS"] = loss.ewm(alpha=1.0 / 14.0, min_periods=14, adjust=False).mean()
    rs = df["AVG_GAIN"] / (df["AVG_LOSS"] + 1e-9)
    df["RSI_14"] = 100.0 - (100.0 / (1.0 + rs))

    df["Log_Ret"] = np.log(close / close.shift(1))
    df["SMA_Dist"] = (close - df["SMA_20"]) / (df["SMA_20"] + 1e-9)
    df["EMA_Dist"] = (close - df["EMA_50"]) / (df["EMA_50"] + 1e-9)
    df["MACD_Pct"] = df["MACD"] / (close + 1e-9)
    df["BB_Pos"] = (close - df["BB_Lower"]) / (df["BB_Upper"] - df["BB_Lower"] + 1e-9)
    df["RSI_Norm"] = (df["RSI_14"] - 50.0) / 50.0

    is_derivative = is_vn_index_derivative(symbol)
    sym_upper = str(symbol or "").strip().upper()
    if is_derivative:
        asset_class = "derivatives"
    elif is_crypto:
        asset_class = "crypto"
    elif sym_upper.endswith("=X"):
        asset_class = "forex"
    elif sym_upper.endswith("=F"):
        asset_class = "commodity"
    else:
        asset_class = "equity"

    domain_cols: list[str] = []
    last_spot_close: float | None = None

    # Đặc trưng chuyên biệt 1: Hợp đồng tương lai chỉ số (VN30F1M/2M/1Q/2Q) — Chu kỳ Đáo hạn + VN30 cơ sở + Basis
    if is_derivative:
        df["TTM_Norm"] = _compute_hnx_ttm_norm_array(df["Date"])
        domain_cols.append("TTM_Norm")
        if underlying_spot_df is not None and not underlying_spot_df.empty and "Close" in underlying_spot_df.columns:
            sp = underlying_spot_df[["Date", "Close"]].dropna().copy()
            sp["Date"] = _to_ns_date(sp["Date"])
            sp = sp.drop_duplicates(subset=["Date"]).sort_values("Date")
            if len(sp) >= 30:
                last_spot_close = float(sp["Close"].iloc[-1])
                sp = sp.rename(columns={"Close": "Spot_Close"})
                sp["VN30_Spot_Ret"] = np.log(
                    np.maximum(sp["Spot_Close"].to_numpy(dtype=np.float64), 1e-6)
                    / np.maximum(sp["Spot_Close"].shift(1).bfill().to_numpy(dtype=np.float64), 1e-6)
                ).clip(-0.12, 0.12)
                base_d = pd.DataFrame({"Date": _to_ns_date(df["Date"]).reset_index(drop=True)})
                m_sp = pd.merge_asof(
                    base_d.sort_values("Date"),
                    sp[["Date", "Spot_Close", "VN30_Spot_Ret"]].sort_values("Date"),
                    on="Date",
                    direction="backward",
                )
                spot_aligned = pd.to_numeric(m_sp["Spot_Close"], errors="coerce").bfill().ffill().to_numpy(dtype=np.float64)
                df["VN30_Spot_Ret"] = pd.to_numeric(m_sp["VN30_Spot_Ret"], errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
                df["Basis_Pct"] = np.clip((df["Close"].to_numpy(dtype=np.float64) - spot_aligned) / np.maximum(spot_aligned, 1.0), -0.08, 0.08)
                domain_cols.extend(["VN30_Spot_Ret", "Basis_Pct"])

    # Đặc trưng chuyên biệt 2: Tài sản số (Crypto 24/7) — Độ biến động biên trong ngày Parkinson (1980) + Đột biến khối lượng Vol_ZScore
    elif is_crypto:
        hi_arr = pd.to_numeric(df["High"], errors="coerce").fillna(close).to_numpy(dtype=np.float64)
        lo_arr = pd.to_numeric(df["Low"], errors="coerce").fillna(close).to_numpy(dtype=np.float64)
        hi_safe = np.maximum(hi_arr, np.maximum(lo_arr, 1e-8))
        lo_safe = np.maximum(np.minimum(lo_arr, hi_safe), 1e-8)
        park_denom = float(np.sqrt(4.0 * np.log(2.0)))
        df["Parkinson_Vol"] = np.clip(np.log(hi_safe / lo_safe) / park_denom, 0.0, 0.35)

        vol_arr = np.maximum(pd.to_numeric(df["Volume"], errors="coerce").fillna(0.0).to_numpy(dtype=np.float64), 0.0)
        log_vol = np.log1p(vol_arr)
        vol_ma20 = pd.Series(log_vol).rolling(20, min_periods=5).mean().bfill().fillna(0.0).to_numpy(dtype=np.float64)
        vol_sd20 = pd.Series(log_vol).rolling(20, min_periods=5).std(ddof=1).bfill().fillna(1.0).to_numpy(dtype=np.float64)
        df["Vol_ZScore"] = np.clip((log_vol - vol_ma20) / (vol_sd20 + 1e-6), -3.5, 3.5)
        domain_cols.extend(["Parkinson_Vol", "Vol_ZScore"])

    macro_cols: list[str] = []
    if use_macro:
        macro_df, macro_cols = _load_macro_log_returns(df["Date"], symbol, n_years, artifacts_dir)
        for mc in macro_cols:
            df[mc] = macro_df[mc].values

    df = df.dropna().reset_index(drop=True)
    if len(df) < 120:
        raise ValueError(f"Dữ liệu lịch sử của '{symbol}' quá ngắn ({len(df)} phiên < 120 phiên).")

    feature_cols = TECH_FEATURE_COLS + domain_cols + macro_cols
    n_feats = len(feature_cols)
    time_step = 30
    n = len(df)
    train_size = int(n * 0.8)
    log_close = np.log(df["Close"].values)
    dates = df["Date"]
    last_bar_iso = dates.iloc[-1].strftime("%Y-%m-%d")
    today_iso = time.strftime("%Y-%m-%d")

    # Kiểm tra Disk Fast-Inference Model Cache (TTL trong ngày & khớp cấu trúc đặc trưng)
    cache_dir = os.path.join(artifacts_dir, "live_models", _safe_cache_slug(symbol, n_years))
    keras_path = os.path.join(cache_dir, "hybrid_lstm.keras")
    meta_path = os.path.join(cache_dir, "meta_scalers.pkl")

    tf.random.set_seed(42)
    np.random.seed(42)

    fast_cache_hit = False
    bundle = None
    model = None
    mc_infer_fn = None

    if (not force_retrain) and os.path.exists(keras_path) and os.path.exists(meta_path):
        try:
            cand_meta = joblib.load(meta_path)
            saved_ts = float(cand_meta.get("saved_ts", 0.0))
            age_sec = time.time() - saved_ts
            if (
                cand_meta.get("feature_cols") == feature_cols
                and cand_meta.get("time_step") == time_step
                and (cand_meta.get("trained_date_iso") == today_iso or age_sec < 86400.0)
                and cand_meta.get("last_bar_iso") == last_bar_iso
            ):
                report_fn(45, f"Nạp nhanh trọng số AI đã huấn luyện ({symbol}) từ bộ đệm...")
                with _KERAS_MODEL_LOCK:
                    ram_hit = _KERAS_MODEL_RAM.get(keras_path)
                if ram_hit and abs(ram_hit[0] - saved_ts) < 1e-3:
                    model, mc_infer_fn = ram_hit[1], ram_hit[2]
                else:
                    model = load_model(keras_path, compile=False)
                    mc_infer_fn = tf.function(
                        lambda x, _m=model: _m(x, training=True),
                        input_signature=[tf.TensorSpec(shape=[None, time_step, n_feats], dtype=tf.float32)],
                    )
                    with _KERAS_MODEL_LOCK:
                        if len(_KERAS_MODEL_RAM) >= 4:
                            _KERAS_MODEL_RAM.pop(next(iter(_KERAS_MODEL_RAM)))
                        _KERAS_MODEL_RAM[keras_path] = (saved_ts, model, mc_infer_fn)
                bundle = cand_meta
                fast_cache_hit = True
        except Exception:
            fast_cache_hit = False
            bundle = None
            model = None
            mc_infer_fn = None

    _chk()

    if fast_cache_hit and bundle is not None and model is not None:
        scaler = bundle["scaler"]
        res_mean = float(bundle["res_mean"])
        res_scale = float(bundle["res_scale"])
        aleatoric_std = float(bundle["aleatoric_std"])
        conformal_q95 = float(bundle.get("conformal_q95", 1.96))
        sim_noise_std = float(
            bundle.get("sim_noise_std", aleatoric_std * float(np.clip(conformal_q95 / 1.96, 0.90, 1.85)))
        )
        macro_ar_params = bundle.get("macro_ar_params", {})
        domain_ar_params = bundle.get("domain_ar_params", {})
        metrics = bundle["metrics"]
        stat_tests = bundle.get("statistical_tests", {})

        start_next = dates.iloc[-1] + pd.Timedelta(days=1)
        if is_crypto:
            f_dates = pd.date_range(start=start_next, periods=n_future, freq="D")
        else:
            f_dates = pd.bdate_range(start=start_next, periods=n_future)

        saved_fc_full = bundle.get("fc_full_30")
        if isinstance(saved_fc_full, pd.DataFrame) and len(saved_fc_full) >= n + n_future:
            fc_full = saved_fc_full.iloc[: n + n_future].copy()
        else:
            report_fn(70, "Đang dựng quỹ đạo xu hướng Prophet cho các phiên tương lai...")
            fc_full = fit_predict_prophet_fn(
                dates,
                log_close,
                pd.concat([dates, pd.Series(f_dates)], ignore_index=True),
            )
        yhat_hist = fc_full["yhat"].values[:n]
        p_step_hist = np.diff(yhat_hist, prepend=yhat_hist[0])
        df["Res_Ret"] = df["Log_Ret"].values - p_step_hist
        feat_sc = scaler.transform(df[feature_cols])
        p_step_future = np.diff(fc_full["yhat"].values[n - 1 : n + n_future])
    else:
        tf.keras.backend.clear_session()
        # 1. Huấn luyện đầy đủ Rolling Log-Prophet (Zero Leakage)
        report_fn(24, "Đang huấn luyện Rolling Log-Prophet (khử xu hướng, Zero Leakage)...")
        p_step = np.zeros(n)
        fc_tr = fit_predict_prophet_fn(dates.iloc[:train_size], log_close[:train_size], dates.iloc[:train_size])
        yhat_tr = fc_tr["yhat"].values
        p_step[:train_size] = np.diff(yhat_tr, prepend=yhat_tr[0])

        for b in range(train_size, n, 90):
            _chk()
            end_b = min(b + 90, n)
            fc_b = fit_predict_prophet_fn(dates.iloc[:b], log_close[:b], dates.iloc[b - 1 : end_b])
            yhat_b = fc_b["yhat"].values
            p_step[b:end_b] = np.diff(yhat_b)

        df["Res_Ret"] = df["Log_Ret"].values - p_step

        # 2. Huấn luyện mạng LSTM đa biến (7 chỉ báo kỹ thuật + biến vĩ mô ngoại sinh)
        report_fn(
            48,
            f"Đang huấn luyện mạng LSTM đa biến ({n_feats} đặc trưng: 7 kỹ thuật + {len(macro_cols)} vĩ mô)...",
        )
        scaler = StandardScaler()
        scaler.fit(df[feature_cols].iloc[:train_size])
        feat_sc = scaler.transform(df[feature_cols])

        X_tr = np.array([feat_sc[i - time_step : i, :] for i in range(time_step, train_size)], dtype=np.float32)
        y_tr = feat_sc[time_step:train_size, 0].astype(np.float32)
        X_te = np.array([feat_sc[i - time_step : i, :] for i in range(train_size, n)], dtype=np.float32)

        class _CancelCb(Callback):
            def on_epoch_end(self, _epoch, _logs=None):
                if check_cancelled_fn is not None:
                    try:
                        check_cancelled_fn()
                    except Exception:
                        self.model.stop_training = True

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
        model.fit(
            X_tr,
            y_tr,
            validation_split=val_frac,
            epochs=18,
            batch_size=32,
            callbacks=[es, _CancelCb()],
            verbose=0,
        )
        _chk()

        mc_infer_fn = tf.function(
            lambda x, _m=model: _m(x, training=True),
            input_signature=[tf.TensorSpec(shape=[None, time_step, n_feats], dtype=tf.float32)],
        )

        res_mean = float(scaler.mean_[0])
        res_scale = float(scaler.scale_[0])

        # Đánh giá điểm dự báo trên tập Test 20%
        res_te_det = model.predict(X_te, verbose=0).flatten() * res_scale + res_mean
        y_prev = df["Close"].iloc[train_size - 1 : n - 1].values
        y_true = df["Close"].iloc[train_size:n].values
        prophet_te = y_prev * np.exp(p_step[train_size:n])
        hyb_te = y_prev * np.exp(p_step[train_size:n] + res_te_det)

        # Split Conformal Prediction trên phần đuôi Validation (15% cuối của X_tr, không chạm vào tập Test)
        tr_pred_res = model.predict(X_tr, verbose=0).flatten() * res_scale + res_mean
        tr_res_true = df["Res_Ret"].iloc[time_step:train_size].values
        n_tr_seq = len(X_tr)
        cal_len = max(10, min(n_tr_seq // 2, int(round(n_tr_seq * val_frac))))
        proper_tr_err = tr_res_true[:-cal_len] - tr_pred_res[:-cal_len] if n_tr_seq > cal_len + 10 else (tr_res_true - tr_pred_res)
        aleatoric_std = float(np.std(proper_tr_err))

        local_ale_all = compute_causal_local_volatility(
            df["Log_Ret"].values,
            train_end=train_size,
            base_aleatoric_std=aleatoric_std,
        )

        cal_df_start = train_size - cal_len
        inp_cal_tf = tf.convert_to_tensor(X_tr[-cal_len:], dtype=tf.float32)
        mc_cal_samples = np.stack(
            [mc_infer_fn(inp_cal_tf).numpy().flatten() * res_scale + res_mean for _ in range(20)],
            axis=0,
        )
        epistemic_cal_std = np.std(mc_cal_samples, axis=0)
        total_cal_std = np.sqrt(epistemic_cal_std ** 2 + local_ale_all[cal_df_start:train_size] ** 2)
        cal_abs_err = np.abs(tr_res_true[-cal_len:] - tr_pred_res[-cal_len:])
        conformal_q95 = compute_split_conformal_q95(cal_abs_err, total_cal_std, alpha=0.05)

        # Dựng dải tin cậy 95% trên tập Test bằng Split Conformal + Causal ACI (Zero Look-Ahead Leakage)
        inp_te_tf = tf.convert_to_tensor(X_te, dtype=tf.float32)
        mc_te_samples = np.stack(
            [mc_infer_fn(inp_te_tf).numpy().flatten() * res_scale + res_mean for _ in range(20)],
            axis=0,
        )
        epistemic_te_std = np.std(mc_te_samples, axis=0)
        total_te_std = np.sqrt(epistemic_te_std ** 2 + local_ale_all[train_size:n] ** 2)
        te_ci_low, te_ci_high, q_trace = build_conformal_intervals(
            y_prev=y_prev,
            pred_log_ret=p_step[train_size:n] + res_te_det,
            total_sigma_log=total_te_std,
            q95_init=conformal_q95,
            y_true_for_causal_aci=y_true,
            alpha=0.05,
            use_aci=True,
        )
        effective_q95_mean = float(np.mean(q_trace)) if len(q_trace) > 0 else conformal_q95
        terminal_ale_std = float(local_ale_all[-1]) if len(local_ale_all) > 0 else aleatoric_std
        sim_noise_std = terminal_ale_std * float(np.clip(conformal_q95 / 1.96, 0.90, 1.85))

        metrics = {
            "RMSE": clean_float_fn(np.sqrt(mean_squared_error(y_true, hyb_te))),
            "MAE": clean_float_fn(mean_absolute_error(y_true, hyb_te)),
            "MAPE": clean_float_fn(np.mean(np.abs((y_true - hyb_te) / (np.abs(y_true) + 1e-9))) * 100),
            "DA": clean_float_fn(calc_da_fn(y_true, hyb_te, y_prev)),
        }

        dm_vs_prophet = diebold_mariano_test(y_true, hyb_te, prophet_te, h=1, power=2)
        dm_vs_naive = diebold_mariano_test(y_true, hyb_te, y_prev, h=1, power=2)
        calib_95 = evaluate_interval_calibration(
            y_true,
            te_ci_low,
            te_ci_high,
            nominal_level=0.95,
            conformal_q95=conformal_q95,
            effective_q95_mean=effective_q95_mean,
            method=CONFORMAL_METHOD_LABEL,
        )
        stat_tests = {
            "candidate_model": "Stationary Hybrid + Vĩ mô",
            "dm_comparisons": [
                {"baseline_model": "Prophet (Đơn lẻ)", "baseline_col": "Prophet", **dm_vs_prophet},
                {"baseline_model": "Naive Baseline", "baseline_col": "Naive", **dm_vs_naive},
            ],
            "uncertainty_calibration": calib_95,
        }

        macro_ar_params = {
            mc: _estimate_ar1_params(df[mc].iloc[:train_size].to_numpy(dtype=np.float64))
            for mc in macro_cols
        }

        domain_ar_params: dict = {}
        if "Basis_Pct" in domain_cols:
            domain_ar_params["Basis_Pct"] = _estimate_ar1_params(
                df["Basis_Pct"].iloc[:train_size].to_numpy(dtype=np.float64)
            )
        if "Vol_ZScore" in domain_cols:
            domain_ar_params["Vol_ZScore"] = _estimate_ar1_params(
                df["Vol_ZScore"].iloc[:train_size].to_numpy(dtype=np.float64)
            )
        if "Parkinson_Vol" in domain_cols:
            domain_ar_params["Parkinson_Base"] = float(
                np.mean(df["Parkinson_Vol"].iloc[:train_size].to_numpy(dtype=np.float64))
            )

        # 3. Prophet toàn chuỗi cho tương lai (dựng sẵn tối đa 30 phiên để Fast Cache tái sử dụng cho mọi horizon <= 30)
        report_fn(72, "Đang dựng xu hướng Prophet cho các phiên tương lai...")
        max_h = max(30, int(n_future))
        start_next = dates.iloc[-1] + pd.Timedelta(days=1)
        if is_crypto:
            f_dates_max = pd.date_range(start=start_next, periods=max_h, freq="D")
        else:
            f_dates_max = pd.bdate_range(start=start_next, periods=max_h)
        fc_full_max = fit_predict_prophet_fn(
            dates,
            log_close,
            pd.concat([dates, pd.Series(f_dates_max)], ignore_index=True),
        )
        f_dates = f_dates_max[:n_future]
        fc_full = fc_full_max.iloc[: n + n_future].copy()
        p_step_future = np.diff(fc_full_max["yhat"].values[n - 1 : n + n_future])

        # Lưu trọng số mô hình, hàm suy luận đã biên dịch & quỹ đạo Prophet 30 phiên xuống đĩa + RAM
        saved_now = time.time()
        try:
            os.makedirs(cache_dir, exist_ok=True)
            model.save(keras_path)
            joblib.dump(
                {
                    "saved_ts": saved_now,
                    "trained_date_iso": today_iso,
                    "last_bar_iso": last_bar_iso,
                    "feature_cols": feature_cols,
                    "domain_features": domain_cols,
                    "domain_ar_params": domain_ar_params,
                    "macro_features": macro_cols,
                    "time_step": time_step,
                    "scaler": scaler,
                    "res_mean": res_mean,
                    "res_scale": res_scale,
                    "aleatoric_std": aleatoric_std,
                    "conformal_q95": conformal_q95,
                    "sim_noise_std": sim_noise_std,
                    "macro_ar_params": macro_ar_params,
                    "metrics": metrics,
                    "statistical_tests": stat_tests,
                    "fc_full_30": fc_full_max,
                },
                meta_path,
            )
            with _KERAS_MODEL_LOCK:
                if len(_KERAS_MODEL_RAM) >= 4:
                    _KERAS_MODEL_RAM.pop(next(iter(_KERAS_MODEL_RAM)))
                _KERAS_MODEL_RAM[keras_path] = (saved_now, model, mc_infer_fn)
        except Exception:
            pass

    # 4. Vectorized Monte Carlo Dropout (50 kịch bản) cập nhật động 7 chỉ báo kỹ thuật + AR(1) Vĩ mô + Conformal Scale
    report_fn(86, "Đang mô phỏng 50 kịch bản Monte Carlo Dropout (Kỹ thuật + Vĩ mô + Conformal)...")
    n_mc = 50
    win_batch = np.tile(feat_sc[-time_step:, :], (n_mc, 1, 1)).astype(np.float32)
    cur_close = np.full(n_mc, float(df["Close"].iloc[-1]), dtype=np.float64)
    close_hist = np.tile(df["Close"].iloc[-20:].values.astype(np.float64), (n_mc, 1))
    ema12 = np.full(n_mc, float(df["EMA_12"].iloc[-1]), dtype=np.float64)
    ema26 = np.full(n_mc, float(df["EMA_26"].iloc[-1]), dtype=np.float64)
    ema50 = np.full(n_mc, float(df["EMA_50"].iloc[-1]), dtype=np.float64)
    avg_gain = np.full(n_mc, float(df["AVG_GAIN"].iloc[-1]), dtype=np.float64)
    avg_loss = np.full(n_mc, float(df["AVG_LOSS"].iloc[-1]), dtype=np.float64)

    macro_state = {
        mc: np.full(n_mc, float(df[mc].iloc[-1]), dtype=np.float64)
        for mc in macro_cols
    }

    f_ttm_norm = _compute_hnx_ttm_norm_array(f_dates) if "TTM_Norm" in domain_cols else None
    basis_state = None
    basis_phi, basis_sig = 0.65, 0.004
    if "Basis_Pct" in domain_cols:
        basis_state = np.full(n_mc, float(df["Basis_Pct"].iloc[-1]), dtype=np.float64)
        basis_phi, basis_sig = domain_ar_params.get("Basis_Pct", (0.65, 0.004))

    park_state = None
    park_base = 0.015
    if "Parkinson_Vol" in domain_cols:
        park_state = np.full(n_mc, float(df["Parkinson_Vol"].iloc[-1]), dtype=np.float64)
        park_base = float(domain_ar_params.get("Parkinson_Base", float(df["Parkinson_Vol"].iloc[-1])))

    volz_state = None
    volz_phi, volz_sig = 0.35, 0.45
    if "Vol_ZScore" in domain_cols:
        volz_state = np.full(n_mc, float(df["Vol_ZScore"].iloc[-1]), dtype=np.float64)
        volz_phi, volz_sig = domain_ar_params.get("Vol_ZScore", (0.35, 0.45))

    sc_means = scaler.mean_.astype(np.float64)
    sc_scales = scaler.scale_.astype(np.float64)
    mc_paths = np.zeros((n_mc, n_future), dtype=np.float64)
    rng = np.random.default_rng(42)

    if mc_infer_fn is None:
        mc_infer_fn = tf.function(
            lambda x, _m=model: _m(x, training=True),
            input_signature=[tf.TensorSpec(shape=[None, time_step, n_feats], dtype=tf.float32)],
        )

    for step_idx in range(n_future):
        _chk()
        inp = tf.convert_to_tensor(win_batch, dtype=tf.float32)
        nxt_res_sc = mc_infer_fn(inp).numpy().flatten()
        nxt_res = nxt_res_sc * res_scale + res_mean
        noise = rng.normal(0.0, sim_noise_std, size=n_mc)

        nxt_res_sim = nxt_res + noise
        nxt_log_ret = float(p_step_future[step_idx]) + nxt_res_sim
        nxt_close = cur_close * np.exp(nxt_log_ret)
        mc_paths[:, step_idx] = nxt_close

        close_hist = np.concatenate([close_hist[:, 1:], nxt_close[:, None]], axis=1)
        sma20 = np.mean(close_hist, axis=1)
        bb_std_step = np.std(close_hist, axis=1, ddof=1)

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
        bb_pos = (nxt_close - (sma20 - 2.0 * bb_std_step)) / (4.0 * bb_std_step + 1e-9)
        rsi_norm = (rsi14 - 50.0) / 50.0

        cols_step = [
            nxt_res_sim,
            nxt_log_ret,
            sma_dist,
            ema_dist,
            macd_pct,
            bb_pos,
            rsi_norm,
        ]
        nxt_basis = None
        nxt_spot_ret = nxt_log_ret
        if "Basis_Pct" in domain_cols and basis_state is not None:
            ttm_cur = float(f_ttm_norm[step_idx]) if f_ttm_norm is not None else 0.5
            decay_factor = min(1.0, max(0.15, ttm_cur))
            nxt_basis = np.clip(
                basis_phi * decay_factor * basis_state
                + rng.normal(0.0, max(basis_sig, 0.001) * decay_factor, size=n_mc),
                -0.08,
                0.08,
            )
            nxt_spot_ret = np.clip(nxt_log_ret - (nxt_basis - basis_state), -0.10, 0.10)
            basis_state = nxt_basis

        for dc in domain_cols:
            if dc == "TTM_Norm" and f_ttm_norm is not None:
                cols_step.append(np.full(n_mc, float(f_ttm_norm[step_idx]), dtype=np.float64))
            elif dc == "VN30_Spot_Ret":
                cols_step.append(nxt_spot_ret)
            elif dc == "Basis_Pct" and nxt_basis is not None:
                cols_step.append(nxt_basis)
            elif dc == "Parkinson_Vol" and park_state is not None:
                nxt_park = np.clip(
                    0.55 * park_state + 0.45 * np.maximum(np.abs(nxt_log_ret) * 0.90, park_base * 0.60),
                    0.0,
                    0.35,
                )
                park_state = nxt_park
                cols_step.append(nxt_park)
            elif dc == "Vol_ZScore" and volz_state is not None:
                nxt_volz = np.clip(
                    volz_phi * volz_state + rng.normal(0.0, max(volz_sig, 0.25), size=n_mc),
                    -3.5,
                    3.5,
                )
                volz_state = nxt_volz
                cols_step.append(nxt_volz)

        for mc in macro_cols:
            phi_m, sig_m = macro_ar_params.get(mc, (0.0, 0.005))
            nxt_m = phi_m * macro_state[mc] + rng.normal(0.0, sig_m, size=n_mc)
            macro_state[mc] = nxt_m
            cols_step.append(nxt_m)

        nxt_raw = np.column_stack(cols_step)
        nxt_sc = ((nxt_raw - sc_means) / sc_scales).astype(np.float32)
        win_batch = np.concatenate([win_batch[:, 1:, :], nxt_sc[:, None, :]], axis=1)
        cur_close = nxt_close

    f_mean = np.mean(mc_paths, axis=0)
    f_low = np.percentile(mc_paths, 2.5, axis=0)
    f_high = np.percentile(mc_paths, 97.5, axis=0)

    derivatives_analytics = (
        _build_derivatives_analytics(
            symbol=symbol,
            last_fut_close=float(df["Close"].iloc[-1]),
            last_spot_close=last_spot_close,
            last_date_ts=df["Date"].iloc[-1],
            derivative_meta=derivative_meta,
            f_mean=f_mean,
            f_low=f_low,
            f_high=f_high,
            clean_float_fn=clean_float_fn,
        )
        if is_derivative
        else None
    )

    recent_df = df.tail(180).reset_index(drop=True)
    ohlcv_recent = [
        {
            "date": r["Date"].strftime("%Y-%m-%d"),
            "open": clean_float_fn(r["Open"]),
            "high": clean_float_fn(r["High"]),
            "low": clean_float_fn(r["Low"]),
            "close": clean_float_fn(r["Close"]),
            "volume": clean_float_fn(r["Volume"]),
            "sma20": clean_float_fn(r["SMA_20"]),
            "ema50": clean_float_fn(r["EMA_50"]),
            "bb_upper": clean_float_fn(r["BB_Upper"]),
            "bb_lower": clean_float_fn(r["BB_Lower"]),
            "rsi14": clean_float_fn(r["RSI_14"]),
            "macd": clean_float_fn(r["MACD"]),
        }
        for _, r in recent_df.iterrows()
    ]

    forecast_points = [
        {
            "date": d.strftime("%Y-%m-%d"),
            "display_date": d.strftime("%d/%m/%Y"),
            "mean": clean_float_fn(m),
            "ci_lower": clean_float_fn(lo),
            "ci_upper": clean_float_fn(hi),
        }
        for d, m, lo, hi in zip(f_dates, f_mean, f_low, f_high)
    ]

    trend_tail = fc_full[["ds", "trend"]].tail(320)
    prophet_trend = [
        {
            "date": pd.to_datetime(r["ds"]).strftime("%Y-%m-%d"),
            "trend": clean_float_fn(np.exp(r["trend"])),
        }
        for _, r in trend_tail.iterrows()
    ]

    inference_ms = round((time.perf_counter() - t_start) * 1000.0, 1)

    return {
        "ticker": symbol,
        "years": n_years,
        "horizon": n_future,
        "is_crypto": is_crypto,
        "asset_class": asset_class,
        "last_close": clean_float_fn(df["Close"].iloc[-1]),
        "last_date": df["Date"].iloc[-1].strftime("%d/%m/%Y"),
        "feature_cols": feature_cols,
        "domain_features": domain_cols,
        "macro_features": macro_cols,
        "derivatives_analytics": derivatives_analytics,
        "fast_cache_hit": fast_cache_hit,
        "inference_ms": inference_ms,
        "metrics": metrics,
        "statistical_tests": stat_tests,
        "ohlcv": ohlcv_recent,
        "forecast": forecast_points,
        "prophet_trend": prophet_trend,
    }
