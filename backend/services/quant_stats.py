"""
Kiểm định thống kê học thuật & Hiệu chuẩn bất định cho dự báo chuỗi thời gian tài chính:
1. Kiểm định Diebold–Mariano (1995) kèm hiệu chỉnh mẫu hữu hạn Harvey–Leybourne–Newbold (1997).
2. Split Conformal Prediction chuẩn hóa theo biến động cục bộ nhân quả (Papadopoulos et al., 2008; Lei et al., 2018)
   kết hợp Adaptive Conformal Inference (ACI — Gibbs & Candès, NeurIPS 2021) đảm bảo Zero Data Leakage.
3. Đánh giá hiệu chuẩn vùng tin cậy 95% (PICP, MPIW, PINAW, Relative Width, Conformal q95).
"""

from __future__ import annotations

import math
import numpy as np
import pandas as pd
from scipy import stats


CONFORMAL_METHOD_LABEL = "MC Dropout + Split Conformal (ACI)"


def _safe_float(val, digits: int | None = None) -> float | None:
    try:
        f = float(val)
        if not math.isfinite(f):
            return None
        return round(f, digits) if digits is not None else f
    except (TypeError, ValueError):
        return None


def diebold_mariano_test(
    y_true: np.ndarray | list[float],
    y_pred_candidate: np.ndarray | list[float],
    y_pred_baseline: np.ndarray | list[float],
    h: int = 1,
    power: int = 2,
) -> dict:
    """
    Kiểm định Diebold–Mariano (DM) có hiệu chỉnh Harvey–Leybourne–Newbold (HLN) giữa:
      - Mô hình đề xuất (y_pred_candidate, ví dụ Stationary Hybrid + Vĩ mô)
      - Mô hình đối chứng (y_pred_baseline, ví dụ Prophet, LSTM, Naive)

    Quy ước dấu:
      d_t = |e_cand,t|^power - |e_base,t|^power
      => DM < 0 nghĩa là mô hình đề xuất có sai số nhỏ hơn mô hình đối chứng.
    """
    yt = np.asarray(y_true, dtype=np.float64)
    yc = np.asarray(y_pred_candidate, dtype=np.float64)
    yb = np.asarray(y_pred_baseline, dtype=np.float64)

    mask = np.isfinite(yt) & np.isfinite(yc) & np.isfinite(yb)
    yt, yc, yb = yt[mask], yc[mask], yb[mask]
    n = int(len(yt))
    if n < 8:
        return {
            "n_obs": n,
            "dm_stat": 0.0,
            "p_value": 1.0,
            "significant_95": False,
            "significant_99": False,
            "significance_code": "ns",
            "candidate_better": False,
            "loss_reduction_pct": 0.0,
            "conclusion": "Mẫu kiểm định quá ngắn để kết luận thống kê.",
        }

    err_c = yt - yc
    err_b = yt - yb
    if power == 1:
        loss_c = np.abs(err_c)
        loss_b = np.abs(err_b)
    else:
        loss_c = err_c * err_c
        loss_b = err_b * err_b

    d = loss_c - loss_b
    d_mean = float(np.mean(d))
    d_centered = d - d_mean

    # Phương sai tự tương quan Newey–West bậc (h - 1)
    h_eff = max(1, int(h))
    gamma_0 = float(np.dot(d_centered, d_centered)) / n
    var_d = gamma_0
    for lag in range(1, min(h_eff, n - 1)):
        weight = 1.0 - lag / float(h_eff)
        gamma_k = float(np.dot(d_centered[lag:], d_centered[:-lag])) / n
        var_d += 2.0 * weight * gamma_k

    # Chặn trường hợp hai chuỗi dự báo trùng hệt nhau hoặc phương sai âm do làm tròn
    if var_d <= 1e-18:
        return {
            "n_obs": n,
            "dm_stat": 0.0,
            "p_value": 1.0,
            "significant_95": False,
            "significant_99": False,
            "significance_code": "ns",
            "candidate_better": d_mean < 0,
            "loss_reduction_pct": 0.0,
            "conclusion": "Hai mô hình có sai số tương đương nhau.",
        }

    dm_raw = d_mean / math.sqrt(var_d / n)
    # Hệ số hiệu chỉnh mẫu hữu hạn Harvey–Leybourne–Newbold (1997)
    hln_factor = math.sqrt(max(1e-6, (n + 1.0 - 2.0 * h_eff + (h_eff * (h_eff - 1.0)) / n) / n))
    dm_stat = dm_raw * hln_factor
    p_val = float(2.0 * stats.t.sf(abs(dm_stat), df=max(1, n - 1)))

    mean_loss_b = float(np.mean(loss_b))
    mean_loss_c = float(np.mean(loss_c))
    if power == 2:
        # Chuyển về % giảm RMSE cho trực quan với bảng kết quả
        rmse_b = math.sqrt(max(0.0, mean_loss_b))
        rmse_c = math.sqrt(max(0.0, mean_loss_c))
        red_pct = ((rmse_b - rmse_c) / max(1e-12, rmse_b)) * 100.0
    else:
        red_pct = ((mean_loss_b - mean_loss_c) / max(1e-12, mean_loss_b)) * 100.0

    cand_better = dm_stat < 0
    if p_val < 0.01:
        sig_code = "*** (p < 0.01)"
    elif p_val < 0.05:
        sig_code = "** (p < 0.05)"
    elif p_val < 0.10:
        sig_code = "* (p < 0.10)"
    else:
        sig_code = "ns (p ≥ 0.10)"

    if cand_better and p_val < 0.05:
        conclusion = f"Hybrid vượt trội có ý nghĩa thống kê ({sig_code}, giảm {red_pct:.1f}% RMSE)."
    elif cand_better:
        conclusion = f"Hybrid có sai số thấp hơn (-{red_pct:.1f}% RMSE) nhưng chênh lệch chưa vượt ngưỡng 95%."
    elif p_val < 0.05:
        conclusion = f"Mô hình đối chứng có sai số thấp hơn có ý nghĩa thống kê ({sig_code})."
    else:
        conclusion = "Tương đương thống kê với chuẩn Random-Walk / Baseline (không khác biệt ở mức 95%)."

    return {
        "n_obs": n,
        "dm_stat": _safe_float(dm_stat, 4) or 0.0,
        "p_value": _safe_float(p_val, 6) if p_val >= 1e-6 else 0.000001,
        "significant_95": bool(p_val < 0.05),
        "significant_99": bool(p_val < 0.01),
        "significance_code": sig_code,
        "candidate_better": bool(cand_better),
        "loss_reduction_pct": _safe_float(red_pct, 2) or 0.0,
        "conclusion": conclusion,
    }


def compute_causal_local_volatility(
    log_returns: np.ndarray | list[float],
    train_end: int,
    base_aleatoric_std: float,
    ewma_span: int = 20,
    blend_local: float = 0.65,
) -> np.ndarray:
    """
    Ước lượng độ lệch chuẩn nhiễu cục bộ nhân quả (Strictly Causal Local Volatility) tại mỗi phiên t:
      - Tại bước t, chỉ sử dụng lợi suất quá khứ r_0, ..., r_{t-1} (ghi nhận phương sai EWMA TRƯỚC khi cập nhật r_t).
      - Tuyệt đối không nhìn trước r_t hay bất kỳ dữ liệu nào từ t trở đi (Zero Look-Ahead Leakage).
      - Chuẩn hóa tỷ số biến động theo mặt bằng tập Train (< train_end) để thích ứng với dịch chuyển chế độ biến động
        (Volatility Regime Shift) như Vàng (GC=F) hay cổ phiếu tăng trưởng (FPT.VN).
    """
    lr = np.asarray(log_returns, dtype=np.float64)
    n = len(lr)
    base_std = max(float(base_aleatoric_std), 1e-6)
    if n == 0:
        return np.array([], dtype=np.float64)

    alpha_ewm = 2.0 / (max(2.0, float(ewma_span)) + 1.0)
    ewm_var = np.empty(n, dtype=np.float64)
    # Khởi tạo từ phương sai nửa đầu tập Train để ổn định biên đầu
    warm_end = max(2, min(int(train_end), 30))
    warm_slice = lr[1:warm_end]
    warm_finite = warm_slice[np.isfinite(warm_slice)]
    running_var = float(np.mean(warm_finite * warm_finite)) if len(warm_finite) > 0 else (base_std * base_std)
    running_var = max(running_var, 1e-10)

    for i in range(n):
        # Ghi nhận phương sai dự báo cho phiên i TRƯỚC KHI quan sát lr[i] (100% nhân quả t | t-1)
        ewm_var[i] = running_var
        r_i = float(lr[i]) if np.isfinite(lr[i]) else 0.0
        running_var = (1.0 - alpha_ewm) * running_var + alpha_ewm * (r_i * r_i)

    ewm_std = np.sqrt(np.maximum(ewm_var, 1e-12))
    tr_end_clamped = max(1, min(int(train_end), n))
    tr_start_clamped = min(30, max(0, tr_end_clamped - 1))
    tr_ref = ewm_std[tr_start_clamped:tr_end_clamped]
    tr_mean_ewm = float(np.mean(tr_ref)) if len(tr_ref) > 0 else base_std

    rel_regime = np.clip(ewm_std / max(tr_mean_ewm, 1e-8), 0.45, 3.20)
    w = float(np.clip(blend_local, 0.0, 1.0))
    return base_std * (w * rel_regime + (1.0 - w) * 1.0)


def compute_split_conformal_q95(
    cal_abs_errors: np.ndarray | list[float],
    cal_sigmas: np.ndarray | list[float],
    alpha: float = 0.05,
    min_q: float = 1.645,
    max_q: float = 3.80,
) -> float:
    """
    Tính hệ số phân vị Split Conformal hữu hạn mẫu q_{1-alpha} trên tập Calibration (phần đuôi Validation của tập Train):
      s_i = |r_i - r_hat_i| / sigma_total_i
      q_{1-alpha} = Quantile(s_1..s_m, min(1, ceil((m + 1)*(1 - alpha)) / m))
    Không sử dụng bất kỳ điểm dữ liệu nào của tập Test.
    """
    err = np.abs(np.asarray(cal_abs_errors, dtype=np.float64))
    sig = np.maximum(np.asarray(cal_sigmas, dtype=np.float64), 1e-8)
    mask = np.isfinite(err) & np.isfinite(sig)
    if not np.any(mask):
        return 1.96

    scores = err[mask] / sig[mask]
    m = int(len(scores))
    if m < 5:
        return 1.96

    q_level = min(1.0, math.ceil((m + 1) * (1.0 - float(alpha))) / float(m))
    try:
        raw_q = float(np.quantile(scores, q_level, method="higher"))
    except TypeError:
        raw_q = float(np.quantile(scores, q_level, interpolation="higher"))
    return float(np.clip(raw_q, min_q, max_q))


def build_conformal_intervals(
    y_prev: np.ndarray | list[float],
    pred_log_ret: np.ndarray | list[float],
    total_sigma_log: np.ndarray | list[float],
    q95_init: float,
    y_true_for_causal_aci: np.ndarray | list[float] | None = None,
    alpha: float = 0.05,
    use_aci: bool = True,
    aci_lr: float = 0.18,
    min_q: float = 1.50,
    max_q: float = 4.20,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Dựng dải dự báo [CI_Lower_95, CI_Upper_95] bằng Split Conformal + Adaptive Conformal Inference (ACI nhân quả):
      - Tại phiên t: dải [L_t, U_t] CHỈ phụ thuộc vào y_{t-1}, pred_log_ret_t, total_sigma_log_t và q_t (chốt từ t-1).
      - Sau khi phiên t khép lại: mới kiểm tra y_t có nằm trong [L_t, U_t] hay không để cập nhật q_{t+1} cho phiên kế tiếp.
      - Đảm bảo 100% nhân quả (thay đổi y_true[t:] hoàn toàn không ảnh hưởng đến [L_t, U_t]).
    """
    yp = np.asarray(y_prev, dtype=np.float64)
    plr = np.asarray(pred_log_ret, dtype=np.float64)
    sig = np.maximum(np.asarray(total_sigma_log, dtype=np.float64), 1e-8)
    yt = np.asarray(y_true_for_causal_aci, dtype=np.float64) if y_true_for_causal_aci is not None else None

    n_steps = len(yp)
    ci_low = np.empty(n_steps, dtype=np.float64)
    ci_high = np.empty(n_steps, dtype=np.float64)
    q_trace = np.empty(n_steps, dtype=np.float64)

    q_curr = float(np.clip(q95_init, min_q, max_q))
    for t in range(n_steps):
        q_trace[t] = q_curr
        half_band = q_curr * float(sig[t])
        ci_low[t] = float(yp[t]) * math.exp(float(plr[t]) - half_band)
        ci_high[t] = float(yp[t]) * math.exp(float(plr[t]) + half_band)

        if use_aci and yt is not None and t < len(yt):
            yt_val = float(yt[t])
            if math.isfinite(yt_val):
                err_t = 0.0 if (ci_low[t] <= yt_val <= ci_high[t]) else 1.0
                q_curr = float(np.clip(q_curr + float(aci_lr) * (err_t - float(alpha)), min_q, max_q))

    return ci_low, ci_high, q_trace


def evaluate_interval_calibration(
    y_true: np.ndarray | list[float],
    ci_lower: np.ndarray | list[float],
    ci_upper: np.ndarray | list[float],
    nominal_level: float = 0.95,
    conformal_q95: float | None = None,
    effective_q95_mean: float | None = None,
    method: str = CONFORMAL_METHOD_LABEL,
) -> dict:
    """
    Đánh giá chất lượng định lượng bất định (Uncertainty Quantification) của dải CI 95%:
      - PICP (%): Prediction Interval Coverage Probability (tỷ lệ giá thực nằm trong [L, U])
      - MPIW: Mean Prediction Interval Width (độ rộng tuyệt đối trung bình)
      - PINAW (%): Prediction Interval Normalized Average Width = MPIW / (y_max - y_min)
      - Relative_Width (%): Độ rộng tương đối trung bình so với mức giá thực tế
      - Conformal q95: Hệ số phân vị Split Conformal hiệu chuẩn từ tập Validation nội bộ
    """
    yt = np.asarray(y_true, dtype=np.float64)
    lo = np.asarray(ci_lower, dtype=np.float64)
    hi = np.asarray(ci_upper, dtype=np.float64)

    mask = np.isfinite(yt) & np.isfinite(lo) & np.isfinite(hi)
    yt, lo, hi = yt[mask], lo[mask], hi[mask]
    n = int(len(yt))
    if n == 0:
        return {
            "method": method,
            "conformal_q95": _safe_float(conformal_q95, 4),
            "effective_q95_mean": _safe_float(effective_q95_mean if effective_q95_mean is not None else conformal_q95, 4),
            "nominal_pct": round(nominal_level * 100.0, 1),
            "picp_pct": 0.0,
            "coverage_gap_pct": -round(nominal_level * 100.0, 1),
            "mpiw": 0.0,
            "pinaw_pct": 0.0,
            "relative_width_pct": 0.0,
            "covered_sessions": 0,
            "total_sessions": 0,
            "calibration_grade": "Thiếu dữ liệu",
        }

    lo_clean = np.minimum(lo, hi)
    hi_clean = np.maximum(lo, hi)
    inside = (yt >= lo_clean) & (yt <= hi_clean)
    covered = int(np.sum(inside))
    picp = (covered / float(n)) * 100.0
    nominal_pct = nominal_level * 100.0
    gap = picp - nominal_pct

    widths = hi_clean - lo_clean
    mpiw = float(np.mean(widths))
    y_range = float(np.max(yt) - np.min(yt))
    pinaw = (mpiw / max(1e-9, y_range)) * 100.0
    rel_width = float(np.mean(widths / np.maximum(np.abs(yt), 1e-9))) * 100.0

    if abs(gap) <= 3.5:
        grade = "Hiệu chuẩn Chuẩn xác (Well-Calibrated)"
    elif gap > 3.5:
        grade = "An toàn / Thận trọng (Conservative)"
    elif picp >= 88.0:
        grade = "Khá sát ngưỡng 95% (Acceptable)"
    else:
        grade = "Dải hẹp (Under-dispersed)"

    return {
        "method": method,
        "conformal_q95": _safe_float(conformal_q95, 4),
        "effective_q95_mean": _safe_float(effective_q95_mean if effective_q95_mean is not None else conformal_q95, 4),
        "nominal_pct": round(nominal_pct, 1),
        "picp_pct": _safe_float(picp, 2) or 0.0,
        "coverage_gap_pct": _safe_float(gap, 2) or 0.0,
        "mpiw": _safe_float(mpiw, 4 if mpiw < 10 else 2) or 0.0,
        "pinaw_pct": _safe_float(pinaw, 2) or 0.0,
        "relative_width_pct": _safe_float(rel_width, 2) or 0.0,
        "covered_sessions": covered,
        "total_sessions": n,
        "calibration_grade": grade,
    }


def compute_benchmark_statistical_report(
    pred_df: pd.DataFrame,
    conformal_q95: float | None = None,
    effective_q95_mean: float | None = None,
    method: str = CONFORMAL_METHOD_LABEL,
) -> dict:
    """Tổng hợp báo cáo kiểm định DM Test + PICP/MPIW/Conformal đầy đủ từ bảng test_predictions.csv."""
    if pred_df is None or pred_df.empty or "Actual" not in pred_df.columns or "Hybrid_Macro" not in pred_df.columns:
        return {}

    y_true = pred_df["Actual"].to_numpy(dtype=np.float64)
    y_hyb = pred_df["Hybrid_Macro"].to_numpy(dtype=np.float64)

    comparisons = []
    pairs = [
        ("Prophet (Đơn lẻ)", "Prophet"),
        ("LSTM (Đơn lẻ)", "LSTM"),
        ("Hybrid (Thuần kỹ thuật)", "Hybrid_Tech"),
        ("Naive Baseline", "Naive"),
    ]
    for label, col in pairs:
        if col in pred_df.columns:
            dm_res = diebold_mariano_test(y_true, y_hyb, pred_df[col].to_numpy(dtype=np.float64), h=1, power=2)
            comparisons.append({
                "baseline_model": label,
                "baseline_col": col,
                **dm_res,
            })

    calibration = {}
    if "CI_Lower_95" in pred_df.columns and "CI_Upper_95" in pred_df.columns:
        calibration = evaluate_interval_calibration(
            y_true,
            pred_df["CI_Lower_95"].to_numpy(dtype=np.float64),
            pred_df["CI_Upper_95"].to_numpy(dtype=np.float64),
            nominal_level=0.95,
            conformal_q95=conformal_q95,
            effective_q95_mean=effective_q95_mean,
            method=method,
        )

    return {
        "candidate_model": "Hybrid + Vĩ mô (Full)",
        "dm_comparisons": comparisons,
        "uncertainty_calibration": calibration,
    }
