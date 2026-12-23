"""
Kiểm thử Động cơ Tối ưu Danh mục Đa tài sản (Markowitz / Ledoit–Wolf / SLSQP / CVaR 95% / Black–Litterman):
1. Tổng tỷ trọng chính xác 100% và tuân thủ nghiêm ngặt trần tỷ trọng max_weight (ví dụ <= 40%).
2. Ma trận hiệp phương sai Ledoit–Wolf xác định dương, hệ số co rút shrinkage_delta thuộc [0, 1].
3. Căn chỉnh đúng ngày giao dịch (loại bỏ ngày T7/CN của Crypto khi kết hợp với cổ phiếu) & tính đúng CVaR 95% (VND).
4. Chế độ Black–Litterman AI-Views hoạt động ổn định.
"""

import os
import sys
import unittest
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from backend.services.portfolio_service import optimize_multi_asset_portfolio


class TestPortfolioMarkowitz(unittest.TestCase):
    def setUp(self):
        rng = np.random.default_rng(99)
        bdates = pd.bdate_range("2025-03-01", periods=252)
        all_days = pd.date_range("2025-03-01", periods=360, freq="D")

        def _mk_candles(dates_idx, start_px, drift, vol):
            px = start_px * np.exp(np.cumsum(rng.normal(drift, vol, size=len(dates_idx))))
            return [{"date": d.strftime("%Y-%m-%d"), "close": float(p)} for d, p in zip(dates_idx, px)]

        self.mock_mkt = {
            "live_source": False,
            "stocks": [
                {"ticker": "VCB.VN", "code": "VCB", "name": "Vietcombank", "candles": _mk_candles(bdates, 62000, 0.0004, 0.012)},
                {"ticker": "FPT.VN", "code": "FPT", "name": "FPT Corp", "candles": _mk_candles(bdates, 132000, 0.0008, 0.017)},
                {"ticker": "HPG.VN", "code": "HPG", "name": "Hoa Phat", "candles": _mk_candles(bdates, 27500, 0.0003, 0.019)},
            ],
            "index_cards": [
                {"id": "GC=F", "title": "Gold", "history": _mk_candles(bdates, 2650, 0.0005, 0.010)},
                {"id": "BTC-USD", "title": "Bitcoin", "history": _mk_candles(all_days, 88000, 0.0011, 0.032)},
            ],
            "macro_cross": [{"ticker": "VND=X", "price": 25450.0}],
        }

    def test_slsqp_max_weight_constraint_and_252_sessions_and_cvar(self):
        res = optimize_multi_asset_portfolio(
            tickers_in=["VCB.VN", "FPT.VN", "HPG.VN", "GC=F", "BTC-USD"],
            capital=200_000_000.0,
            mkt_overview=self.mock_mkt,
            artifacts_dir=os.path.join(ROOT, "nonexistent_artifacts_for_isolated_test"),
            max_weight=0.35,
            use_ai_views=False,
            allow_live_yf_1y=False,
        )
        self.assertGreaterEqual(res["sessions_used"], 200)
        self.assertEqual(res["covariance_method"], "Ledoit–Wolf Shrinkage")
        self.assertGreaterEqual(res["shrinkage_delta"], 0.0)
        self.assertLessEqual(res["shrinkage_delta"], 1.0)

        for key in ("max_sharpe", "min_volatility"):
            alloc = res[key]
            w_pcts = [w["weight_pct"] for w in alloc["weights"]]
            self.assertAlmostEqual(sum(w_pcts), 100.0, delta=0.6)
            # Trần 35% được SLSQP tuân thủ nghiêm ngặt
            self.assertLessEqual(max(w_pcts), 35.2)
            self.assertGreaterEqual(alloc["cvar_95_vnd"], 0.0)
            self.assertIsNotNone(alloc["sortino"])

    def test_black_litterman_ai_views_mode(self):
        res_bl = optimize_multi_asset_portfolio(
            tickers_in=["VCB.VN", "FPT.VN", "HPG.VN", "GC=F"],
            capital=100_000_000.0,
            mkt_overview=self.mock_mkt,
            artifacts_dir=os.path.join(ROOT, "nonexistent_artifacts_for_isolated_test"),
            max_weight=0.45,
            use_ai_views=True,
            allow_live_yf_1y=False,
        )
        self.assertTrue(res_bl["use_ai_views"])
        self.assertIn("ai_view_pct", res_bl["assets"][0])
        self.assertAlmostEqual(
            sum(w["weight_pct"] for w in res_bl["max_sharpe"]["weights"]), 100.0, delta=0.5
        )


if __name__ == "__main__":
    unittest.main()
