"""
Kiểm thử độ chính xác của các thước đo định lượng & xử lý dữ liệu:
1. Tự động điều chỉnh chia tách / cổ tức cổ phiếu .VN (_adjust_unadjusted_vn_splits).
2. Độ chính xác chiều hướng DA loại bỏ phiên đi ngang (_calc_directional_accuracy).
3. Kiểm định Diebold–Mariano (Harvey–Leybourne–Newbold) & hiệu chuẩn dải tin cậy PICP / MPIW / PINAW.
4. Tính hợp lệ JSON chuẩn RFC (không chứa NaN/Infinity) của toàn bộ 4 mã chuẩn trong artifacts/.
"""

import json
import os
import sys
import unittest
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

import backend.server as srv
from backend.services.quant_stats import (
    CONFORMAL_METHOD_LABEL,
    build_conformal_intervals,
    compute_causal_local_volatility,
    compute_split_conformal_q95,
    diebold_mariano_test,
    evaluate_interval_calibration,
)


class TestMetricsAndSplits(unittest.TestCase):
    def test_vn_stock_dividend_split_auto_adjustment(self):
        # Mô phỏng đợt chia cổ tức bằng cổ phiếu 49.5% của VCB.VN ngày 03/03/2025 (91,862 -> 61,446)
        df = pd.DataFrame({
            "Date": pd.to_datetime([
                "2025-02-25", "2025-02-26", "2025-02-27", "2025-02-28",
                "2025-03-03", "2025-03-04", "2025-03-05",
            ]),
            "Open": [91500.0, 91200.0, 92000.0, 91862.35, 61446.39, 61500.0, 61800.0],
            "High": [92000.0, 91900.0, 92600.0, 92300.0, 61900.0, 62000.0, 62100.0],
            "Low": [91000.0, 90800.0, 91500.0, 91400.0, 61100.0, 61200.0, 61500.0],
            "Close": [91400.0, 91600.0, 92100.0, 91862.35, 61446.39, 61600.0, 61900.0],
            "Volume": [1_500_000.0] * 7,
        })
        adj = srv._adjust_unadjusted_vn_splits(df, "VCB.VN")
        jump_pct = abs(adj.loc[4, "Close"] - adj.loc[3, "Close"]) / adj.loc[3, "Close"] * 100.0
        self.assertLess(jump_pct, 1.0)
        # Khối lượng trước ngày chia phải được nhân tương ứng với hệ số ~1.495
        self.assertAlmostEqual(float(adj.loc[3, "Volume"]) / 1_500_000.0, 1.495, places=3)

    def test_directional_accuracy_excludes_flat_sessions(self):
        y_prev = np.array([100.0, 100.0, 100.0, 100.0])
        # Phiên 2 và 3 đi ngang tuyệt đối (y_true == y_prev); phiên 1 tăng (dự báo tăng -> đúng), phiên 4 giảm (dự báo tăng -> sai)
        y_true = np.array([102.0, 100.0, 100.0, 98.0])
        y_pred = np.array([101.5, 100.5, 99.5, 101.0])
        da = srv._calc_directional_accuracy(y_true, y_pred, y_prev)
        # Chỉ tính trên 2 phiên có biến động thực (1 đúng / 2 phiên = 50.0%), không bị phạt oan thành 25.0%
        self.assertAlmostEqual(da, 50.0, places=5)

    def test_diebold_mariano_and_picp_calibration(self):
        rng = np.random.default_rng(7)
        y_true = np.linspace(50.0, 80.0, 120) + rng.normal(0.0, 0.5, size=120)
        y_cand = y_true + rng.normal(0.0, 0.35, size=120)
        y_base = y_true + rng.normal(0.0, 1.80, size=120)

        dm = diebold_mariano_test(y_true, y_cand, y_base, h=1, power=2)
        self.assertTrue(dm["candidate_better"])
        self.assertLess(dm["dm_stat"], -3.0)
        self.assertTrue(dm["significant_99"])
        self.assertGreater(dm["loss_reduction_pct"], 50.0)

        cal = evaluate_interval_calibration(y_true, y_true - 1.0, y_true + 1.0, nominal_level=0.95)
        self.assertAlmostEqual(cal["picp_pct"], 100.0, places=4)
        self.assertAlmostEqual(cal["mpiw"], 2.0, places=4)

    def test_split_conformal_fat_tail_and_regime_shift_coverage(self):
        rng = np.random.default_rng(42)
        n_train, n_test = 600, 400
        # Nhiễu đuôi dày Student-t (df=3) kèm dịch chuyển tăng 2.1x độ biến động trên tập Test
        tr_ret = rng.standard_t(df=3, size=n_train) * 0.008
        te_ret = rng.standard_t(df=3, size=n_test) * (0.008 * 2.10)
        all_ret = np.concatenate([tr_ret, te_ret])

        base_std = float(np.std(tr_ret[:-80]))
        y_prev = np.full(n_test, 1000.0)
        y_true = y_prev * np.exp(te_ret)
        pred_lr = np.zeros(n_test)

        # Dải Gaussian tĩnh 1.96 * sigma_train bị hụt bao phủ nặng khi đuôi dày + biến động tăng
        naive_lo = y_prev * np.exp(-1.96 * base_std)
        naive_hi = y_prev * np.exp(+1.96 * base_std)
        naive_cal = evaluate_interval_calibration(y_true, naive_lo, naive_hi, nominal_level=0.95)
        self.assertLess(naive_cal["picp_pct"], 86.0)

        # Split Conformal + biến động cục bộ nhân quả + ACI khôi phục độ bao phủ sát chuẩn 95%
        local_vol = compute_causal_local_volatility(all_ret, train_end=n_train, base_aleatoric_std=base_std)
        q95 = compute_split_conformal_q95(np.abs(tr_ret[-80:]), local_vol[n_train - 80 : n_train], alpha=0.05)
        c_lo, c_hi, q_tr = build_conformal_intervals(
            y_prev, pred_lr, local_vol[n_train:], q95_init=q95, y_true_for_causal_aci=y_true, use_aci=True
        )
        conf_cal = evaluate_interval_calibration(
            y_true, c_lo, c_hi, nominal_level=0.95, conformal_q95=q95, effective_q95_mean=float(np.mean(q_tr))
        )
        self.assertGreaterEqual(conf_cal["picp_pct"], 91.5)
        self.assertLessEqual(conf_cal["picp_pct"], 98.5)
        self.assertEqual(conf_cal["method"], CONFORMAL_METHOD_LABEL)

    def test_all_four_benchmark_summaries_strict_json_and_enriched(self):
        for folder in ("VCB_VN", "GC_F", "FPT_VN", "EURUSD_X"):
            path = os.path.join(ROOT, "artifacts", folder, "benchmark_summary.json")
            self.assertTrue(os.path.exists(path), f"Missing {path}")
            with open(path, "r", encoding="utf-8") as f:
                raw = f.read()
            parsed = json.loads(
                raw,
                parse_constant=lambda c: (_ for _ in ()).throw(ValueError(f"Invalid JSON token {c}")),
            )
            self.assertIn("statistical_tests", parsed)
            self.assertIn("dm_comparisons", parsed["statistical_tests"])
            self.assertIn("uncertainty_calibration", parsed["statistical_tests"])
            uc = parsed["statistical_tests"]["uncertainty_calibration"]
            self.assertIn("conformal_q95", uc)
            self.assertIsNotNone(uc["conformal_q95"])
            self.assertGreaterEqual(float(uc["conformal_q95"]), 1.5)
            self.assertLessEqual(float(uc["conformal_q95"]), 3.85)
            # Cả 4 tài sản chuẩn sau hiệu chuẩn Split Conformal đều đạt Well-Calibrated quanh 95%
            self.assertGreaterEqual(float(uc["picp_pct"]), 91.5, f"{folder} PICP too low: {uc['picp_pct']}")
            self.assertLessEqual(float(uc["picp_pct"]), 98.5, f"{folder} PICP too high: {uc['picp_pct']}")


if __name__ == "__main__":
    unittest.main()
