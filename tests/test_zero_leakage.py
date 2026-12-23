"""
Kiểm chứng toán học Zero Data Leakage (Chống rò rỉ dữ liệu tương lai):
1. Thay đổi cực đoan chuỗi giá ở tập Test (t >= train_size) KHÔNG làm thay đổi bất kỳ giá trị nào
   ở tập Train (Rolling Log-Prophet p_step[:train_size], phần dư Res_Ret[:train_size], StandardScaler mean/scale).
2. Cơ chế ghép biến ngoại sinh vĩ mô nhân quả (pd.merge_asof direction='backward') KHÔNG để lọt cú sốc ngày t+1 về ngày t.
"""

import os
import sys
import unittest
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

import backend.server as srv
from backend.services.quant_stats import (
    build_conformal_intervals,
    compute_causal_local_volatility,
    compute_split_conformal_q95,
)


class TestZeroDataLeakage(unittest.TestCase):
    def _run_rolling_feature_pipeline(self, df_in: pd.DataFrame):
        df = df_in.copy().reset_index(drop=True)
        close = df["Close"]
        df["SMA_20"] = close.rolling(20).mean()
        df["EMA_50"] = close.ewm(span=50, adjust=False).mean()
        df["EMA_12"] = close.ewm(span=12, adjust=False).mean()
        df["EMA_26"] = close.ewm(span=26, adjust=False).mean()
        df["MACD"] = df["EMA_12"] - df["EMA_26"]
        bb_std = close.rolling(20).std(ddof=1)
        df["BB_Upper"] = df["SMA_20"] + 2.0 * bb_std
        df["BB_Lower"] = df["SMA_20"] - 2.0 * bb_std
        delta = close.diff()
        gain = delta.clip(lower=0.0).ewm(alpha=1.0 / 14.0, min_periods=14, adjust=False).mean()
        loss = (-delta).clip(lower=0.0).ewm(alpha=1.0 / 14.0, min_periods=14, adjust=False).mean()
        df["RSI_14"] = 100.0 - (100.0 / (1.0 + gain / (loss + 1e-9)))

        df["Log_Ret"] = np.log(close / close.shift(1))
        df["SMA_Dist"] = (close - df["SMA_20"]) / (df["SMA_20"] + 1e-9)
        df["EMA_Dist"] = (close - df["EMA_50"]) / (df["EMA_50"] + 1e-9)
        df["MACD_Pct"] = df["MACD"] / (close + 1e-9)
        df["BB_Pos"] = (close - df["BB_Lower"]) / (df["BB_Upper"] - df["BB_Lower"] + 1e-9)
        df["RSI_Norm"] = (df["RSI_14"] - 50.0) / 50.0
        df = df.dropna().reset_index(drop=True)

        n = len(df)
        train_size = int(n * 0.8)
        log_close = np.log(df["Close"].values)
        dates = df["Date"]

        p_step = np.zeros(n)
        fc_tr = srv._fit_predict_prophet_map_fallback(
            dates.iloc[:train_size], log_close[:train_size], dates.iloc[:train_size]
        )
        yhat_tr = fc_tr["yhat"].values
        p_step[:train_size] = np.diff(yhat_tr, prepend=yhat_tr[0])

        for b in range(train_size, n, 90):
            end_b = min(b + 90, n)
            fc_b = srv._fit_predict_prophet_map_fallback(
                dates.iloc[:b], log_close[:b], dates.iloc[b - 1 : end_b]
            )
            p_step[b:end_b] = np.diff(fc_b["yhat"].values)

        df["Res_Ret"] = df["Log_Ret"].values - p_step
        cols = ["Res_Ret", "Log_Ret", "SMA_Dist", "EMA_Dist", "MACD_Pct", "BB_Pos", "RSI_Norm"]
        sc = StandardScaler().fit(df[cols].iloc[:train_size])
        feat_sc = sc.transform(df[cols])
        return train_size, p_step, feat_sc, sc.mean_.copy(), sc.scale_.copy()

    def test_future_test_set_shock_has_zero_effect_on_train_features_and_scaler(self):
        rng = np.random.default_rng(123)
        n_raw = 320
        dates = pd.bdate_range("2024-01-02", periods=n_raw)
        prices_a = 50000.0 * np.exp(np.cumsum(rng.normal(0.0004, 0.015, size=n_raw)))
        df_a = pd.DataFrame({"Date": dates, "Close": prices_a})

        # Tạo bản sao B nhưng nhân gấp 3 lần giá ở 40 phiên tương lai cuối (tập Test)
        prices_b = prices_a.copy()
        prices_b[-40:] = prices_b[-40:] * 3.0
        df_b = pd.DataFrame({"Date": dates, "Close": prices_b})

        tr_a, p_a, f_a, mean_a, scale_a = self._run_rolling_feature_pipeline(df_a)
        tr_b, p_b, f_b, mean_b, scale_b = self._run_rolling_feature_pipeline(df_b)

        self.assertEqual(tr_a, tr_b)
        np.testing.assert_allclose(p_a[:tr_a], p_b[:tr_a], atol=1e-12, rtol=1e-12)
        np.testing.assert_allclose(f_a[:tr_a, :], f_b[:tr_a, :], atol=1e-12, rtol=1e-12)
        np.testing.assert_allclose(mean_a, mean_b, atol=1e-12, rtol=1e-12)
        np.testing.assert_allclose(scale_a, scale_b, atol=1e-12, rtol=1e-12)

    def test_causal_macro_merge_never_leaks_future_day(self):
        target_dates = pd.DataFrame({"Date": pd.to_datetime(["2026-03-02", "2026-03-03", "2026-03-04"])})
        macro_a = pd.DataFrame({
            "Date": pd.to_datetime(["2026-03-02", "2026-03-04"]),
            "SP500_Ret": [0.01, -0.02],
        })
        macro_b = pd.DataFrame({
            "Date": pd.to_datetime(["2026-03-02", "2026-03-04"]),
            "SP500_Ret": [0.01, +0.99],  # Cú sốc lớn vào ngày 04/03
        })
        m_a = pd.merge_asof(target_dates, macro_a, on="Date", direction="backward")
        m_b = pd.merge_asof(target_dates, macro_b, on="Date", direction="backward")
        # Ngày 03/03 bắt buộc chỉ nhìn thấy giá trị đã đóng cửa ngày 02/03 (0.01), tuyệt đối không lọt 0.99 của ngày 04/03
        self.assertAlmostEqual(float(m_a.loc[1, "SP500_Ret"]), 0.01, places=12)
        self.assertAlmostEqual(float(m_b.loc[1, "SP500_Ret"]), 0.01, places=12)

    def test_split_conformal_and_causal_aci_strictly_zero_lookahead(self):
        rng = np.random.default_rng(2026)
        n = 300
        train_end = 220
        cal_start = 180
        log_ret_a = rng.normal(0.0, 0.014, size=n)

        # Bản B bị thay đổi cực đoan toàn bộ tập Test từ phiên t_cut trở đi
        t_cut_test = 25
        abs_cut = train_end + t_cut_test
        log_ret_b = log_ret_a.copy()
        log_ret_b[abs_cut:] = 0.85

        vol_a = compute_causal_local_volatility(log_ret_a, train_end=train_end, base_aleatoric_std=0.012)
        vol_b = compute_causal_local_volatility(log_ret_b, train_end=train_end, base_aleatoric_std=0.012)
        # Tại phiên abs_cut (chưa quan sát log_ret[abs_cut]), biến động cục bộ phải trùng khít 100%
        np.testing.assert_allclose(vol_a[: abs_cut + 1], vol_b[: abs_cut + 1], atol=0.0, rtol=0.0)

        cal_err = np.abs(log_ret_a[cal_start:train_end] * 0.9)
        q95_a = compute_split_conformal_q95(cal_err, vol_a[cal_start:train_end], alpha=0.05)
        q95_b = compute_split_conformal_q95(cal_err, vol_b[cal_start:train_end], alpha=0.05)
        self.assertEqual(q95_a, q95_b)

        n_te = n - train_end
        y_prev = np.full(n_te, 100.0)
        pred_lr = np.zeros(n_te)
        y_true_a = y_prev * np.exp(log_ret_a[train_end:])
        y_true_b = y_true_a.copy()
        y_true_b[t_cut_test:] = 9_999_999.0

        lo_a, hi_a, qt_a = build_conformal_intervals(
            y_prev, pred_lr, vol_a[train_end:], q95_init=q95_a, y_true_for_causal_aci=y_true_a, use_aci=True
        )
        lo_b, hi_b, qt_b = build_conformal_intervals(
            y_prev, pred_lr, vol_b[train_end:], q95_init=q95_b, y_true_for_causal_aci=y_true_b, use_aci=True
        )
        # Cả dải [L, U] và hệ số q_t tại chính phiên t_cut_test không được phép bị ảnh hưởng bởi y_true[t_cut_test:]
        np.testing.assert_allclose(lo_a[: t_cut_test + 1], lo_b[: t_cut_test + 1], atol=0.0, rtol=0.0)
        np.testing.assert_allclose(hi_a[: t_cut_test + 1], hi_b[: t_cut_test + 1], atol=0.0, rtol=0.0)
        np.testing.assert_allclose(qt_a[: t_cut_test + 1], qt_b[: t_cut_test + 1], atol=0.0, rtol=0.0)


if __name__ == "__main__":
    unittest.main()
