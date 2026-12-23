"""
Kiểm thử thực thi end-to-end Pipeline Dự báo Trực tuyến Đa biến (7 Kỹ thuật + Vĩ mô) & Fast Disk Cache (< 1 giây):
- Lần 1 (force_retrain=True): Huấn luyện đầy đủ Rolling Log-Prophet + LSTM đa biến + 50 kịch bản MC, lưu trọng số xuống đĩa.
- Lần 2 (force_retrain=False): Nạp trực tiếp trọng số từ đĩa (fast_cache_hit=True), suy luận 50 kịch bản MC hoàn tất trong < 1.5 giây.
"""

import os
import shutil
import sys
import tempfile
import unittest
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

import backend.server as srv
import backend.services.ml_forecast_service as ml_srv
from backend.services.ml_forecast_service import run_upgraded_live_forecast_locked


class TestLiveMacroAndFastCache(unittest.TestCase):
    def setUp(self):
        self.orig_live_dl = ml_srv.ALLOW_LIVE_MACRO_DOWNLOAD
        ml_srv.ALLOW_LIVE_MACRO_DOWNLOAD = False
        self.tmp_art = tempfile.mkdtemp(prefix="fq_live_cache_")
        # Sao chép file CSV VCB_VN thực tế làm nguồn dữ liệu vĩ mô ngoại tuyến
        vcb_src = os.path.join(ROOT, "artifacts", "VCB_VN", "full_ohlcv_features.csv")
        os.makedirs(os.path.join(self.tmp_art, "VCB_VN"), exist_ok=True)
        shutil.copy2(vcb_src, os.path.join(self.tmp_art, "VCB_VN", "full_ohlcv_features.csv"))
        self.df_sample = pd.read_csv(
            vcb_src, usecols=["Date", "Open", "High", "Low", "Close", "Volume"]
        ).tail(260).reset_index(drop=True)
        self.df_sample["Date"] = pd.to_datetime(self.df_sample["Date"])

    def tearDown(self):
        ml_srv.ALLOW_LIVE_MACRO_DOWNLOAD = self.orig_live_dl
        shutil.rmtree(self.tmp_art, ignore_errors=True)

    def test_macro_live_training_and_sub_second_fast_disk_cache(self):
        # Lần 1: Huấn luyện đầy đủ và ghi cache trọng số xuống đĩa
        res1 = run_upgraded_live_forecast_locked(
            symbol="VCB.VN",
            n_years=2,
            n_future=7,
            df_raw=self.df_sample,
            artifacts_dir=self.tmp_art,
            is_crypto=False,
            fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
            calc_da_fn=srv._calc_directional_accuracy,
            clean_float_fn=srv._clean_float,
            report_fn=lambda _p, _s: None,
            force_retrain=True,
            use_macro=True,
        )
        self.assertFalse(res1["fast_cache_hit"])
        self.assertGreaterEqual(len(res1["macro_features"]), 1)
        self.assertEqual(len(res1["forecast"]), 7)
        self.assertIn("statistical_tests", res1)

        # Lần 2: Nạp từ Disk Fast Cache (không huấn luyện lại LSTM)
        res2 = run_upgraded_live_forecast_locked(
            symbol="VCB.VN",
            n_years=2,
            n_future=10,
            df_raw=self.df_sample,
            artifacts_dir=self.tmp_art,
            is_crypto=False,
            fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
            calc_da_fn=srv._calc_directional_accuracy,
            clean_float_fn=srv._clean_float,
            report_fn=lambda _p, _s: None,
            force_retrain=False,
            use_macro=True,
        )
        self.assertTrue(res2["fast_cache_hit"])
        self.assertEqual(len(res2["forecast"]), 10)
        # Suy luận nhanh từ Fast Cache dưới 1 giây (< 1000ms)
        self.assertLess(res2["inference_ms"], 1000.0)


if __name__ == "__main__":
    unittest.main()
