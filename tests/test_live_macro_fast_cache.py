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
import numpy as np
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
        # Sao chép file CSV VCB_VN và GC_F thực tế làm nguồn dữ liệu vĩ mô ngoại tuyến
        vcb_src = os.path.join(ROOT, "artifacts", "VCB_VN", "full_ohlcv_features.csv")
        os.makedirs(os.path.join(self.tmp_art, "VCB_VN"), exist_ok=True)
        shutil.copy2(vcb_src, os.path.join(self.tmp_art, "VCB_VN", "full_ohlcv_features.csv"))
        gc_src = os.path.join(ROOT, "artifacts", "GC_F", "full_ohlcv_features.csv")
        os.makedirs(os.path.join(self.tmp_art, "GC_F"), exist_ok=True)
        shutil.copy2(gc_src, os.path.join(self.tmp_art, "GC_F", "full_ohlcv_features.csv"))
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

    def test_vn30f1m_derivatives_features_basis_fair_value_and_fast_cache(self):
        is_d1, sym1, meta1 = srv._resolve_vn_derivative_symbol("VN30F1M")
        is_d2, sym2, _meta2 = srv._resolve_vn_derivative_symbol("VN30F2701")
        self.assertTrue(is_d1)
        self.assertEqual(sym1, "VN30F1M")
        self.assertTrue(is_d2)
        self.assertEqual(sym2, "VN30F1M")

        rng = np.random.default_rng(7)
        n_rows = 260
        dates = pd.bdate_range("2025-12-01", periods=n_rows)
        spot_close = 1520.0 * np.exp(np.cumsum(rng.normal(0.0004, 0.011, size=n_rows)))
        basis = 4.5 * np.sin(np.linspace(0, 12.0 * np.pi, n_rows)) + rng.normal(0.0, 2.0, size=n_rows)
        fut_close = spot_close + basis

        df_spot = pd.DataFrame({
            "Date": dates,
            "Open": spot_close * 0.998,
            "High": spot_close * 1.008,
            "Low": spot_close * 0.992,
            "Close": spot_close,
            "Volume": rng.integers(150_000_000, 350_000_000, size=n_rows).astype(float),
        })
        df_fut = pd.DataFrame({
            "Date": dates,
            "Open": fut_close * 0.997,
            "High": fut_close * 1.009,
            "Low": fut_close * 0.991,
            "Close": fut_close,
            "Volume": rng.integers(180_000, 420_000, size=n_rows).astype(float),
        })

        res1 = run_upgraded_live_forecast_locked(
            symbol="VN30F1M",
            n_years=2,
            n_future=7,
            df_raw=df_fut,
            artifacts_dir=self.tmp_art,
            is_crypto=False,
            fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
            calc_da_fn=srv._calc_directional_accuracy,
            clean_float_fn=srv._clean_float,
            report_fn=lambda _p, _s: None,
            force_retrain=True,
            use_macro=True,
            underlying_spot_df=df_spot,
            derivative_meta=meta1,
        )
        self.assertFalse(res1["fast_cache_hit"])
        self.assertEqual(res1["asset_class"], "derivatives")
        for col in ("TTM_Norm", "VN30_Spot_Ret", "Basis_Pct"):
            self.assertIn(col, res1["domain_features"])
            self.assertIn(col, res1["feature_cols"])
        da = res1["derivatives_analytics"]
        self.assertIsNotNone(da)
        self.assertIn(da["action"], ("LONG", "SHORT", "NEUTRAL"))
        self.assertGreater(da["fair_value"], 0.0)
        self.assertGreater(da["est_margin_per_contract_vnd"], 0)

        res2 = run_upgraded_live_forecast_locked(
            symbol="VN30F1M",
            n_years=2,
            n_future=7,
            df_raw=df_fut,
            artifacts_dir=self.tmp_art,
            is_crypto=False,
            fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
            calc_da_fn=srv._calc_directional_accuracy,
            clean_float_fn=srv._clean_float,
            report_fn=lambda _p, _s: None,
            force_retrain=False,
            use_macro=True,
            underlying_spot_df=df_spot,
            derivative_meta=meta1,
        )
        self.assertTrue(res2["fast_cache_hit"])
        self.assertLess(res2["inference_ms"], 1000.0)
        self.assertIsNotNone(res2["derivatives_analytics"])

    def test_crypto_specialized_features_and_altcoin_btc_lead(self):
        btc_cols = [c for _tk, c in ml_srv.select_macro_specs_for_symbol("BTC-USD")]
        eth_cols = [c for _tk, c in ml_srv.select_macro_specs_for_symbol("ETH-USD")]
        for col in ("NASDAQ_Ret", "DXY_Ret", "VIX_Ret"):
            self.assertIn(col, btc_cols)
        for col in ("BTC_Lead_Ret", "NASDAQ_Ret", "DXY_Ret"):
            self.assertIn(col, eth_cols)

        df_eth = self.df_sample.copy()
        base_close = float(df_eth["Close"].iloc[-1])
        scale = 2500.0 / max(base_close, 1e-6)
        for col in ("Open", "High", "Low", "Close"):
            df_eth[col] = df_eth[col] * scale

        res1 = run_upgraded_live_forecast_locked(
            symbol="ETH-USD",
            n_years=2,
            n_future=7,
            df_raw=df_eth,
            artifacts_dir=self.tmp_art,
            is_crypto=True,
            fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
            calc_da_fn=srv._calc_directional_accuracy,
            clean_float_fn=srv._clean_float,
            report_fn=lambda _p, _s: None,
            force_retrain=True,
            use_macro=True,
        )
        self.assertFalse(res1["fast_cache_hit"])
        self.assertEqual(res1["asset_class"], "crypto")
        self.assertTrue(res1["is_crypto"])
        for col in ("Parkinson_Vol", "Vol_ZScore"):
            self.assertIn(col, res1["domain_features"])
            self.assertIn(col, res1["feature_cols"])
        self.assertIsNone(res1["derivatives_analytics"])
        self.assertEqual(len(res1["forecast"]), 7)

        res2 = run_upgraded_live_forecast_locked(
            symbol="ETH-USD",
            n_years=2,
            n_future=7,
            df_raw=df_eth,
            artifacts_dir=self.tmp_art,
            is_crypto=True,
            fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
            calc_da_fn=srv._calc_directional_accuracy,
            clean_float_fn=srv._clean_float,
            report_fn=lambda _p, _s: None,
            force_retrain=False,
            use_macro=True,
        )
        self.assertTrue(res2["fast_cache_hit"])
        self.assertLess(res2["inference_ms"], 1000.0)

    def test_mixed_datetime_resolution_us_vs_s_merge_asof_safe(self):
        import time

        _is_d, _sym, meta_vn30 = srv._resolve_vn_derivative_symbol("VN30F1M")
        rng = np.random.default_rng(19)
        n_rows = 260
        dates_us = pd.bdate_range("2025-12-01", periods=n_rows).astype("datetime64[us]")
        dates_s = dates_us.astype("datetime64[s]")

        spot_close = 1540.0 * np.exp(np.cumsum(rng.normal(0.0003, 0.010, size=n_rows)))
        fut_close = spot_close + 3.0 * np.sin(np.linspace(0, 10.0 * np.pi, n_rows))

        df_fut = pd.DataFrame({
            "Date": dates_us,
            "Open": fut_close * 0.998,
            "High": fut_close * 1.007,
            "Low": fut_close * 0.993,
            "Close": fut_close,
            "Volume": rng.integers(150_000, 350_000, size=n_rows).astype(float),
        })
        df_spot = pd.DataFrame({
            "Date": dates_s,
            "Open": spot_close * 0.998,
            "High": spot_close * 1.007,
            "Low": spot_close * 0.993,
            "Close": spot_close,
            "Volume": rng.integers(120_000_000, 300_000_000, size=n_rows).astype(float),
        })
        self.assertEqual(str(df_fut["Date"].dtype), "datetime64[us]")
        self.assertEqual(str(df_spot["Date"].dtype), "datetime64[s]")

        specs = ml_srv.select_macro_specs_for_symbol("VN30F1M")
        cache_key = ("|".join(s[0] for s in specs), 2)
        cached_macro = {
            col_name: pd.DataFrame({
                "Date": dates_s,
                col_name: rng.normal(0.0, 0.008, size=n_rows),
            })
            for _yf_tk, col_name in specs
        }

        with ml_srv._MACRO_RAM_LOCK:
            had_prev = cache_key in ml_srv._MACRO_RAM_CACHE
            prev_val = ml_srv._MACRO_RAM_CACHE.get(cache_key)
            ml_srv._MACRO_RAM_CACHE[cache_key] = (time.time(), cached_macro)

        try:
            macro_df, active_macro_cols = ml_srv._load_macro_log_returns(
                df_fut["Date"], "VN30F1M", 2, self.tmp_art
            )
            self.assertEqual(len(macro_df), n_rows)
            self.assertEqual(len(active_macro_cols), len(specs))

            res = run_upgraded_live_forecast_locked(
                symbol="VN30F1M",
                n_years=2,
                n_future=7,
                df_raw=df_fut,
                artifacts_dir=self.tmp_art,
                is_crypto=False,
                fit_predict_prophet_fn=srv._fit_predict_prophet_map_fallback,
                calc_da_fn=srv._calc_directional_accuracy,
                clean_float_fn=srv._clean_float,
                report_fn=lambda _p, _s: None,
                force_retrain=True,
                use_macro=True,
                underlying_spot_df=df_spot,
                derivative_meta=meta_vn30,
            )
            for col in ("TTM_Norm", "VN30_Spot_Ret", "Basis_Pct"):
                self.assertIn(col, res["domain_features"])
            self.assertEqual(len(res["macro_features"]), len(specs))
            self.assertEqual(len(res["forecast"]), 7)
        finally:
            with ml_srv._MACRO_RAM_LOCK:
                if had_prev:
                    ml_srv._MACRO_RAM_CACHE[cache_key] = prev_val
                else:
                    ml_srv._MACRO_RAM_CACHE.pop(cache_key, None)


if __name__ == "__main__":
    unittest.main()
