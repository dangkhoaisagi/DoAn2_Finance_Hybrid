"""
Động cơ Tối ưu Danh mục Đa tài sản Nâng cao (Institutional Quant Portfolio Engine):
1. Khung lịch chuẩn 1 năm (lên tới 252 phiên giao dịch), căn chỉnh đồng ngày & quy đổi tỷ giá USD/VND.
2. Co rút ma trận hiệp phương sai Ledoit–Wolf (Shrinkage Estimator) khử nhiễu ngoài mẫu.
3. Quy hoạch bậc hai có ràng buộc tỷ trọng tối đa/tối thiểu (SLSQP Constrained Optimization).
4. Đo lường rủi ro đuôi thực chiến: VaR 95%, CVaR 95% (Expected Shortfall bằng VND), Sortino Ratio & Max Drawdown.
5. Chế độ Black–Litterman nhẹ (AI-Views): Kết hợp lợi suất lịch sử với kỳ vọng dự báo ngắn hạn từ mô hình Hybrid AI.
"""

from __future__ import annotations

import os
import threading
import time
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sklearn.covariance import LedoitWolf

_YF_1Y_CACHE: dict[str, tuple[float, dict[str, float]]] = {}
_YF_1Y_LOCK = threading.Lock()
_YF_1Y_TTL_SEC = 1800.0


def is_usd_quoted_asset(ticker: str) -> bool:
    tk = str(ticker or "").strip().upper()
    if tk.endswith(".VN") or tk == "VND=X":
        return False
    if tk.endswith("-USD") or tk.endswith("=F") or tk == "EURUSD=X":
        return True
    return False


def is_crypto_asset(ticker: str) -> bool:
    return str(ticker or "").strip().upper().endswith("-USD")


def _read_artifact_1y_series(artifacts_dir: str, folder: str, max_rows: int = 260) -> dict[str, float]:
    p = os.path.join(artifacts_dir, folder, "full_ohlcv_features.csv")
    if not os.path.exists(p):
        return {}
    try:
        df = pd.read_csv(p, usecols=["Date", "Close"]).dropna().tail(max_rows)
        return {
            str(r["Date"])[:10]: float(r["Close"])
            for _, r in df.iterrows()
            if float(r["Close"]) > 0
        }
    except Exception:
        return {}


def _fetch_1y_yf_cached(tickers: list[str], adjust_vn_fn=None) -> dict[str, dict[str, float]]:
    now = time.time()
    out: dict[str, dict[str, float]] = {}
    need: list[str] = []
    with _YF_1Y_LOCK:
        for tk in tickers:
            hit = _YF_1Y_CACHE.get(tk)
            if hit and (now - hit[0] < _YF_1Y_TTL_SEC) and len(hit[1]) >= 60:
                out[tk] = hit[1]
            else:
                need.append(tk)

    if need:
        try:
            import yfinance as yf

            raw = yf.download(
                need,
                period="1y",
                group_by="ticker",
                auto_adjust=True,
                threads=True,
                progress=False,
            )
            if raw is not None and not raw.empty:
                for tk in need:
                    try:
                        if isinstance(raw.columns, pd.MultiIndex):
                            lvl0 = set(raw.columns.get_level_values(0))
                            lvl1 = set(raw.columns.get_level_values(1))
                            if tk in lvl0:
                                sub = raw[tk].copy()
                            elif tk in lvl1:
                                sub = raw.xs(tk, axis=1, level=1).copy()
                            else:
                                continue
                        elif len(need) == 1:
                            sub = raw.copy()
                        else:
                            continue
                        sub = sub.dropna(subset=["Close"]).reset_index()
                        sub = sub.rename(columns={sub.columns[0]: "Date"})
                        if adjust_vn_fn is not None:
                            sub = adjust_vn_fn(sub, tk)
                        ser_d = {
                            pd.to_datetime(r["Date"]).strftime("%Y-%m-%d"): float(r["Close"])
                            for _, r in sub.tail(260).iterrows()
                            if float(r["Close"]) > 0
                        }
                        if len(ser_d) >= 30:
                            out[tk] = ser_d
                            with _YF_1Y_LOCK:
                                _YF_1Y_CACHE[tk] = (now, ser_d)
                    except Exception:
                        pass
        except Exception:
            pass
    return out


def _compute_ai_annualized_view(closes_vnd: np.ndarray) -> float:
    """
    Tính kỳ vọng lợi suất năm hóa (AI-View) theo cơ chế Stationary Log-Trend + Động lượng RSI/EMA hồi quy trung bình,
    được kẹp biên hợp lý [-45%, +65%/năm] để kết hợp vào hậu nghiệm Black–Litterman.
    """
    arr = np.asarray(closes_vnd, dtype=np.float64)
    if len(arr) < 20:
        return 0.08
    log_p = np.log(np.maximum(arr, 1e-8))
    win = min(60, len(log_p))
    y_w = log_p[-win:] - log_p[-1]
    t = np.arange(win, dtype=np.float64) - float(win - 1)
    weights = np.power(0.96, np.arange(win - 1, -1, -1))
    w_s = np.sqrt(weights)
    X = np.column_stack([np.ones(win) * w_s, (t / max(1.0, win - 1)) * w_s])
    beta, *_ = np.linalg.lstsq(X, y_w * w_s, rcond=None)
    slope_daily = float(beta[1]) / max(1.0, float(win - 1))

    s = pd.Series(arr)
    ema12 = float(s.ewm(span=12, adjust=False).mean().iloc[-1])
    ema36 = float(s.ewm(span=min(36, len(arr)), adjust=False).mean().iloc[-1])
    ema_drift = np.log((ema12 + 1e-9) / (ema36 + 1e-9)) / 18.0

    # Hồi quy nhẹ khi RSI quá mua (>75) hoặc quá bán (<28)
    delta = s.diff().dropna()
    gain = float(delta.clip(lower=0.0).ewm(alpha=1.0 / 14.0, adjust=False).mean().iloc[-1])
    loss = float((-delta.clip(upper=0.0)).ewm(alpha=1.0 / 14.0, adjust=False).mean().iloc[-1])
    rsi = 100.0 - (100.0 / (1.0 + gain / (loss + 1e-9)))
    rsi_tilt = -0.0004 if rsi > 75.0 else (0.0005 if rsi < 28.0 else 0.0)

    daily_view = 0.55 * slope_daily + 0.45 * ema_drift + rsi_tilt
    return float(np.clip(daily_view * 252.0, -0.45, 0.65))


def _evaluate_allocation_risk(
    w: np.ndarray,
    mu: np.ndarray,
    cov_ann: np.ndarray,
    simple_rets: np.ndarray,
    capital: float,
    rf_rate: float,
) -> dict:
    """Tính đầy đủ lợi suất kỳ vọng, biến động, Sharpe, Sortino, VaR 95%, CVaR 95% (VND) và Max Drawdown."""
    w_clean = np.maximum(0.0, np.asarray(w, dtype=np.float64))
    w_sum = float(np.sum(w_clean))
    w_clean = w_clean / w_sum if w_sum > 1e-12 else np.ones_like(w_clean) / len(w_clean)

    port_ret_ann = float(w_clean @ mu)
    port_vol_ann = float(np.sqrt(max(1e-12, float(w_clean @ cov_ann @ w_clean))))
    sharpe = (port_ret_ann - rf_rate) / max(port_vol_ann, 1e-6)

    # Chuỗi lợi suất ngày thực nghiệm của danh mục
    daily_p = w_clean @ simple_rets  # shape (T-1,)
    downside = np.minimum(0.0, daily_p - rf_rate / 252.0)
    downside_vol_ann = float(np.sqrt(np.mean(downside * downside) * 252.0))
    sortino = (port_ret_ann - rf_rate) / max(downside_vol_ann, 1e-4)

    # VaR 95% và CVaR 95% (Expected Shortfall) theo ngày (số dương biểu thị mức tổn thất)
    q05 = float(np.percentile(daily_p, 5.0))
    tail_losses = daily_p[daily_p <= q05]
    es_daily = float(np.mean(tail_losses)) if len(tail_losses) > 0 else q05
    var_95_pct = max(0.0, -q05 * 100.0)
    cvar_95_pct = max(0.0, -es_daily * 100.0)
    cvar_95_vnd = round((cvar_95_pct / 100.0) * float(capital), 0)

    # Max Drawdown lịch sử của danh mục trên cửa sổ quan sát
    eq_curve = np.cumprod(1.0 + daily_p)
    running_peak = np.maximum.accumulate(eq_curve)
    drawdowns = (eq_curve - running_peak) / np.maximum(running_peak, 1e-9)
    max_dd_pct = float(np.min(drawdowns) * 100.0) if len(drawdowns) > 0 else 0.0

    return {
        "weights_vec": w_clean,
        "expected_return_pct": round(port_ret_ann * 100.0, 2),
        "volatility_pct": round(port_vol_ann * 100.0, 2),
        "sharpe": round(sharpe, 2),
        "sortino": round(sortino, 2),
        "var_95_daily_pct": round(var_95_pct, 2),
        "cvar_95_daily_pct": round(cvar_95_pct, 2),
        "cvar_95_vnd": cvar_95_vnd,
        "max_drawdown_pct": round(max_dd_pct, 2),
    }


def optimize_multi_asset_portfolio(
    *,
    tickers_in: list[str],
    capital: float,
    mkt_overview: dict,
    artifacts_dir: str,
    adjust_vn_fn=None,
    rf_rate: float = 0.045,
    max_weight: float = 0.45,
    min_weight: float = 0.0,
    use_ai_views: bool = False,
    allow_live_yf_1y: bool = True,
) -> dict:
    """
    Tối ưu danh mục đa tài sản chuẩn Quỹ Định lượng:
      - Khớp lịch lên tới 252 phiên (1 năm)
      - Ledoit–Wolf Covariance Shrinkage
      - SLSQP Quadratic Programming với ràng buộc min_weight <= w_i <= max_weight
      - CVaR 95% (VND), Sortino Ratio, Max Drawdown & Black–Litterman AI-Views
    """
    dated_map: dict[str, tuple[str, dict[str, float]]] = {}

    for s in mkt_overview.get("stocks", []):
        candles_src = s.get("candles_1y") or s.get("candles") or []
        d_ser = {
            str(c["date"])[:10]: float(c["close"])
            for c in candles_src
            if c.get("date") and c.get("close") and float(c["close"]) > 0
        }
        if len(d_ser) >= 15:
            dated_map[s["ticker"].upper()] = (s["name"], d_ser)
            dated_map[s["code"].upper()] = (s["name"], d_ser)

    for card in mkt_overview.get("index_cards", []):
        cid = str(card.get("id") or "").upper()
        if cid in ("GC=F", "BTC-USD"):
            d_ser = {
                str(h["date"])[:10]: float(h["close"])
                for h in (card.get("history") or [])
                if h.get("date") and h.get("close") and float(h["close"]) > 0
            }
            if len(d_ser) >= 15:
                dated_map[cid] = (card["title"], d_ser)

    # Ưu tiên bổ sung chuỗi dài 252 phiên từ artifacts cho 4 mã chuẩn nếu sẵn có
    artifact_meta = [
        ("VCB_VN", "VCB.VN", "Vietcombank"),
        ("FPT_VN", "FPT.VN", "CTCP FPT"),
        ("GC_F", "GC=F", "Vàng quốc tế"),
        ("EURUSD_X", "EURUSD=X", "EUR/USD"),
    ]
    for folder, tk, label in artifact_meta:
        art_ser = _read_artifact_1y_series(artifacts_dir, folder, max_rows=260)
        if len(art_ser) >= 30:
            if tk in dated_map:
                lbl_cur, cur_ser = dated_map[tk]
                merged_ser = {**art_ser, **cur_ser}
                dated_map[tk] = (lbl_cur, merged_ser)
                if tk.endswith(".VN"):
                    dated_map[tk[:-3]] = (lbl_cur, merged_ser)
            else:
                dated_map[tk] = (label, art_ser)

    usdvnd_spot = 25425.0
    for mc in mkt_overview.get("macro_cross", []):
        if str(mc.get("ticker", "")).upper() == "VND=X" and mc.get("price"):
            usdvnd_spot = float(mc["price"])
            break

    # Chuẩn hóa danh sách mã được chọn
    clean_tickers: list[str] = []
    skipped_tickers: list[str] = []
    seen: set[str] = set()

    # Tải bổ sung chuỗi 1 năm (252 phiên) qua cache Yahoo Finance cho các mã đang chỉ có ~65 nến khi có mạng
    cand_norm = [str(x).strip().upper() for x in tickers_in if str(x).strip()]
    if allow_live_yf_1y and bool(mkt_overview.get("live_source")):
        short_yf_tks = []
        for raw_t in cand_norm[:8]:
            t_yf = f"{raw_t}.VN" if (len(raw_t) == 3 and raw_t.isalnum()) else raw_t
            cur_len = len(dated_map.get(raw_t, ("", {}))[1])
            if cur_len < 160 and ("." in t_yf or "=" in t_yf or "-" in t_yf):
                short_yf_tks.append(t_yf)
        if short_yf_tks:
            fetched_1y = _fetch_1y_yf_cached(short_yf_tks, adjust_vn_fn=adjust_vn_fn)
            for t_yf, ser_1y in fetched_1y.items():
                lbl = dated_map.get(t_yf, (t_yf, {}))[0]
                old_ser = dated_map.get(t_yf, (t_yf, {}))[1]
                combined = {**ser_1y, **old_ser}
                dated_map[t_yf] = (lbl, combined)
                if t_yf.endswith(".VN"):
                    dated_map[t_yf[:-3]] = (lbl, combined)

    for raw_t in cand_norm:
        t = raw_t
        if t not in dated_map and f"{t}.VN" in dated_map:
            t = f"{t}.VN"
        if t and t in dated_map and t not in seen:
            seen.add(t)
            clean_tickers.append(t)
        elif raw_t and raw_t not in seen and raw_t not in skipped_tickers:
            skipped_tickers.append(raw_t)

    if len(clean_tickers) < 2:
        for fb_t in ("VCB.VN", "FPT.VN", "HPG.VN", "GC=F"):
            if fb_t in dated_map and fb_t not in seen:
                seen.add(fb_t)
                clean_tickers.append(fb_t)
            if len(clean_tickers) >= 4:
                break
    clean_tickers = clean_tickers[:8]
    k = len(clean_tickers)

    # Căn chỉnh trên cùng một trục ngày giao dịch (lên tới 252 phiên = 1 năm)
    df_native = pd.DataFrame({t: pd.Series(dated_map[t][1], dtype=float) for t in clean_tickers})
    df_native.index = pd.to_datetime(df_native.index)
    df_native = df_native.sort_index()
    if any(not is_crypto_asset(t) for t in clean_tickers):
        df_native = df_native[df_native.index.day_of_week < 5]
    df_aligned = df_native.ffill(limit=3).dropna(how="any").tail(252)

    if len(df_aligned) < 12:
        min_len = max(12, min(min(len(dated_map[t][1]) for t in clean_tickers), 252))
        native_mat = np.array(
            [[v for _, v in sorted(dated_map[t][1].items())][-min_len:] for t in clean_tickers],
            dtype=float,
        )
    else:
        native_mat = df_aligned[clean_tickers].to_numpy(dtype=float).T  # shape (k, T)

    n_sessions = int(native_mat.shape[1])

    # Quy đổi tài sản USD sang VND để tính lợi suất & rủi ro đồng nhất cho nhà đầu tư Việt Nam
    vnd_mat = native_mat.copy()
    for i, tk in enumerate(clean_tickers):
        if is_usd_quoted_asset(tk):
            vnd_mat[i, :] = vnd_mat[i, :] * usdvnd_spot

    simple_rets = np.diff(vnd_mat, axis=1) / np.maximum(vnd_mat[:, :-1], 1e-8)  # shape (k, T-1)
    ann_factor = 252.0
    mu_hist = np.mean(simple_rets, axis=1) * ann_factor

    # Co rút ma trận hiệp phương sai Ledoit–Wolf (Shrinkage)
    try:
        lw = LedoitWolf().fit(simple_rets.T)
        cov_ann = lw.covariance_ * ann_factor
        shrinkage_delta = round(float(lw.shrinkage_), 4)
        cov_estimator_name = "Ledoit–Wolf Shrinkage"
    except Exception:
        cov_ann = np.cov(simple_rets) * ann_factor
        if cov_ann.ndim == 0:
            cov_ann = np.array([[float(cov_ann)]])
        shrinkage_delta = 0.0
        cov_estimator_name = "Sample Covariance"

    cov_ann = cov_ann + np.eye(k) * 1e-6
    vol_ann = np.sqrt(np.diag(cov_ann))

    corr_mat = np.corrcoef(simple_rets)
    if corr_mat.ndim == 0:
        corr_mat = np.array([[1.0]])
    corr_mat = np.nan_to_num(corr_mat, nan=0.0)
    np.fill_diagonal(corr_mat, 1.0)

    # Tính kỳ vọng AI-Views (Black–Litterman Posterior)
    ai_views_vec = np.array([_compute_ai_annualized_view(vnd_mat[i, :]) for i in range(k)], dtype=np.float64)
    if use_ai_views:
        # Black–Litterman kết hợp Prior cân bằng thị trường/lịch sử và Quan điểm dự báo AI (tau = 0.05)
        tau = 0.05
        w_eq_vec = np.ones(k, dtype=np.float64) / float(k)
        pi_eq = 0.5 * mu_hist + 0.5 * (2.5 * (cov_ann @ w_eq_vec) + rf_rate)
        tau_cov = tau * cov_ann + np.eye(k) * 1e-6
        omega_diag = np.diag(np.diag(tau_cov) * 1.25)
        inv_tau_cov = np.linalg.pinv(tau_cov)
        inv_omega = np.linalg.pinv(omega_diag)
        mu = np.linalg.pinv(inv_tau_cov + inv_omega) @ (inv_tau_cov @ pi_eq + inv_omega @ ai_views_vec)
    else:
        mu = mu_hist.copy()

    # Đảm bảo ràng buộc [min_w, max_w] luôn có nghiệm khả thi (k * min_w <= 1 <= k * max_w)
    min_lb = float(np.clip(min_weight, 0.0, round(0.8 / k, 4)))
    min_feasible_ub = round(1.0 / float(k) + 0.02, 4)
    eff_max_w = float(np.clip(max(float(max_weight), min_feasible_ub), min_feasible_ub, 1.0))
    bounds = [(min_lb, eff_max_w) for _ in range(k)]
    eq_constraint = {"type": "eq", "fun": lambda w: float(np.sum(w)) - 1.0}
    w0 = np.ones(k, dtype=np.float64) / float(k)

    # 1. Tối ưu SLSQP: Min Volatility
    res_minvol = minimize(
        lambda w: float(w @ cov_ann @ w),
        w0,
        method="SLSQP",
        bounds=bounds,
        constraints=[eq_constraint],
        options={"maxiter": 300, "ftol": 1e-10},
    )
    w_minvol = res_minvol.x if res_minvol.success else w0

    # 2. Tối ưu SLSQP: Max Sharpe Ratio (đa điểm khởi tạo để tránh cực trị địa phương)
    def _neg_sharpe(w):
        ret_p = float(w @ mu)
        vol_p = float(np.sqrt(max(1e-12, float(w @ cov_ann @ w))))
        return -(ret_p - rf_rate) / vol_p

    best_w_sharpe = w0.copy()
    best_sh_val = -_neg_sharpe(w0)
    starts = [w0, w_minvol]
    top_idx = int(np.argmax(mu))
    w_tilt = np.full(k, (1.0 - min(eff_max_w, 0.7)) / max(1, k - 1))
    if k > 1:
        w_tilt[top_idx] = min(eff_max_w, 0.7)
        w_tilt = np.clip(w_tilt, min_lb, eff_max_w)
        w_tilt = w_tilt / np.sum(w_tilt)
        starts.append(w_tilt)

    for st_w in starts:
        res_sh = minimize(
            _neg_sharpe,
            st_w,
            method="SLSQP",
            bounds=bounds,
            constraints=[eq_constraint],
            options={"maxiter": 300, "ftol": 1e-10},
        )
        if res_sh.success:
            cand_val = -_neg_sharpe(res_sh.x)
            if cand_val > best_sh_val:
                best_sh_val = cand_val
                best_w_sharpe = res_sh.x

    # 3. Sinh đám mây kịch bản + Đường biên hiệu quả SLSQP chính xác tuân thủ trần max_weight
    rng = np.random.default_rng(42)
    raw_sim = rng.dirichlet(np.ones(k), size=900)
    # Chiếu các mẫu Dirichlet vào miền ràng buộc [min_lb, eff_max_w]
    clipped_sim = np.clip(raw_sim, min_lb, eff_max_w)
    clipped_sim = clipped_sim / np.maximum(np.sum(clipped_sim, axis=1, keepdims=True), 1e-9)
    # Lọc các mẫu thỏa mãn trần tỷ trọng (sai số <= 1e-3)
    valid_mask = np.max(clipped_sim, axis=1) <= (eff_max_w + 1e-3)
    cloud_w = clipped_sim[valid_mask][:240]
    if len(cloud_w) < 20:
        cloud_w = np.tile(w0, (25, 1))

    # Dò 18 điểm chính xác trên Đường biên Hiệu quả bằng SLSQP
    r_min_bound = float(w_minvol @ mu)
    r_max_bound = float(np.max(cloud_w @ mu))
    r_max_bound = max(r_max_bound, float(best_w_sharpe @ mu))
    frontier_exact_w = []
    if r_max_bound - r_min_bound > 1e-5:
        for target_r in np.linspace(r_min_bound, r_max_bound, 18):
            res_f = minimize(
                lambda w: float(w @ cov_ann @ w),
                w0,
                method="SLSQP",
                bounds=bounds,
                constraints=[
                    eq_constraint,
                    {"type": "eq", "fun": lambda w, tr=float(target_r): float(w @ mu) - tr},
                ],
                options={"maxiter": 180, "ftol": 1e-9},
            )
            if res_f.success:
                frontier_exact_w.append(res_f.x)

    all_frontier_w = np.vstack([cloud_w, *(frontier_exact_w if frontier_exact_w else [w_minvol, best_w_sharpe])])
    f_rets = all_frontier_w @ mu
    f_vols = np.sqrt(np.einsum("ij,jk,ik->i", all_frontier_w, cov_ann, all_frontier_w))
    f_sharpes = (f_rets - rf_rate) / np.maximum(f_vols, 1e-6)

    frontier_pts = [
        {
            "vol": round(float(f_vols[i] * 100.0), 2),
            "ret": round(float(f_rets[i] * 100.0), 2),
            "sharpe": round(float(f_sharpes[i]), 2),
        }
        for i in range(len(all_frontier_w))
    ]

    def _pack_strategy(w_vec: np.ndarray, label_name: str) -> dict:
        ev = _evaluate_allocation_risk(w_vec, mu, cov_ann, simple_rets, capital, rf_rate)
        wv = ev.pop("weights_vec")
        return {
            "name": label_name,
            **ev,
            "weights": [
                {
                    "ticker": clean_tickers[i],
                    "name": dated_map[clean_tickers[i]][0],
                    "weight_pct": round(float(wv[i] * 100.0), 1),
                    "amount_vnd": round(float(wv[i] * capital), 0),
                }
                for i in range(k)
            ],
        }

    assets_info = [
        {
            "ticker": clean_tickers[i],
            "name": dated_map[clean_tickers[i]][0],
            "last_price": round(float(native_mat[i, -1]), 4 if native_mat[i, -1] < 10 else 2),
            "ann_return_pct": round(float(mu[i] * 100.0), 2),
            "hist_return_pct": round(float(mu_hist[i] * 100.0), 2),
            "ai_view_pct": round(float(ai_views_vec[i] * 100.0), 2),
            "ann_vol_pct": round(float(vol_ann[i] * 100.0), 2),
        }
        for i in range(k)
    ]

    return {
        "tickers": clean_tickers,
        "skipped_tickers": skipped_tickers,
        "capital": capital,
        "rf_rate_pct": round(rf_rate * 100.0, 2),
        "sessions_used": n_sessions,
        "covariance_method": cov_estimator_name,
        "shrinkage_delta": shrinkage_delta,
        "optimizer": "SLSQP Quadratic Programming",
        "max_weight_pct": round(eff_max_w * 100.0, 1),
        "min_weight_pct": round(min_lb * 100.0, 1),
        "use_ai_views": bool(use_ai_views),
        "usdvnd_rate": round(usdvnd_spot, 2),
        "assets": assets_info,
        "correlation": [[round(float(corr_mat[r, c]), 2) for c in range(k)] for r in range(k)],
        "max_sharpe": _pack_strategy(best_w_sharpe, "Tối đa hóa Sharpe (SLSQP Khuyên dùng)"),
        "min_volatility": _pack_strategy(w_minvol, "Rủi ro Thấp nhất (Phòng thủ)"),
        "equal_weight": _pack_strategy(w0, "Phân bổ Đều (Đối chứng 1/N)"),
        "frontier": frontier_pts,
    }
