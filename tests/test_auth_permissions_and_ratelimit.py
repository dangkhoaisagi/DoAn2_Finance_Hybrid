"""
Kiểm thử Bảo mật, Phân quyền, Chống dò OTP, Cảnh báo Chủ động Gmail & Rate Limiting 429:
Sử dụng cơ sở dữ liệu SQLite tạm độc lập để không tác động tới dữ liệu thật.
"""

import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

import backend.db as db
from backend.services.alert_notifier import (
    _RECENT_DISPATCH_TS,
    check_alert_condition,
    dispatch_triggered_user_alerts,
)
from backend.services.rate_limiter import SlidingWindowRateLimiter


class TestAuthPermissionsAndRateLimit(unittest.TestCase):
    def setUp(self):
        self.tmp_db = os.path.join(tempfile.gettempdir(), f"fq_unit_{os.getpid()}_{id(self)}.db")
        self.orig_path = db.SQLITE_FALLBACK_PATH
        self.orig_state = dict(db._DB_STATE)

        db.SQLITE_FALLBACK_PATH = self.tmp_db
        db._init_sqlite_fallback()
        db._DB_STATE.update({
            "initialized": True,
            "engine": "sqlite_fallback",
            "server": None,
            "database": self.tmp_db,
            "driver": "sqlite3",
            "conn_str": None,
            "note": "unit test sqlite",
        })

    def tearDown(self):
        db.SQLITE_FALLBACK_PATH = self.orig_path
        db._DB_STATE.clear()
        db._DB_STATE.update(self.orig_state)
        _RECENT_DISPATCH_TS.clear()
        if os.path.exists(self.tmp_db):
            try:
                os.remove(self.tmp_db)
            except OSError:
                pass

    def test_permissions_avatar_whitelist_likes_and_otp_lockout(self):
        u1 = db.register_user("quant_u1", "Quant One", "Secret123!", "u1@gmail.com")["user"]
        u2 = db.register_user("quant_u2", "Quant Two", "Secret123!", "u2@gmail.com")["user"]

        # Chặn URL độc hại
        with self.assertRaises(ValueError):
            db.update_user_profile(u1["id"], "Quant One", "u1@gmail.com", "", "Trader", "", "", avatar_url="javascript:alert(1)")

        # Chặn sửa/xóa bài viết hệ thống (UserId IS NULL)
        seed_post_id = int(db.list_posts()[0]["id"])
        with self.assertRaises(ValueError):
            db.update_post(seed_post_id, u1, "Title", "Body", "bullish")
        with self.assertRaises(ValueError):
            db.delete_post(seed_post_id, u1)

        # Chặn guest like & đồng bộ giảm LikesCount khi xóa user
        with self.assertRaises(ValueError):
            db.toggle_like(seed_post_id, None)
        liked_cnt = db.toggle_like(seed_post_id, u2)["likes"]
        admin_u = db.login_user("admin", "Abc@1234")["user"]
        db.admin_delete_user(admin_u, u2["id"])
        after_cnt = [p for p in db.list_posts() if int(p["id"]) == seed_post_id][0]["likes"]
        self.assertEqual(after_cnt, liked_cnt - 1)

        # Khóa OTP sau 5 lần nhập sai liên tiếp
        conn, _ = db._connect()
        now_vn = db._now_vn()
        exp_iso = (now_vn + db.dt.timedelta(minutes=10)).isoformat()
        conn.cursor().execute(
            "INSERT INTO PasswordResetCodes (UserId, Email, OtpCode, ExpiresAt, Used, CreatedAt) VALUES (?,?,?,?,0,?)",
            (u1["id"], "u1@gmail.com", "888999", exp_iso, now_vn.isoformat()),
        )
        conn.commit()
        conn.close()

        for i in range(5):
            with self.assertRaises(ValueError):
                db.confirm_password_reset("u1@gmail.com", f"11111{i}", "NewPass123!")
        # Lần thứ 6 dù nhập đúng mã 888999 vẫn bị chặn vì mã đã bị hủy
        with self.assertRaises(ValueError):
            db.confirm_password_reset("u1@gmail.com", "888999", "NewPass123!")

    def test_proactive_alert_trigger_and_cooldown(self):
        u1 = db.register_user("alert_u", "Alert Investor", "Secret123!", "investor@gmail.com")["user"]
        created = db.create_price_alert(u1["id"], "FPT.VN", "price_above", 130000.0, "Breakout 130k")

        trig, cur_v = check_alert_condition("price_above", 130000.0, {"price": 135000.0, "rsi14": 62.0})
        self.assertTrue(trig)
        self.assertEqual(cur_v, 135000.0)

        # Unknown ticker hoặc rsi=None không bao giờ kích hoạt giả
        trig_unk, _ = check_alert_condition("rsi_below", 35.0, None)
        self.assertFalse(trig_unk)

        # Kiểm tra ghi nhận LastTriggeredAt khi khớp
        dispatch_triggered_user_alerts(
            db,
            {"FPT.VN": {"price": 135000.0, "rsi14": 62.0, "change_pct": 2.1, "name": "FPT"}},
            async_email=False,
        )
        alerts = [a for a in db.list_price_alerts(u1["id"]) if a["id"] == created["id"]]
        self.assertIsNotNone(alerts[0]["last_triggered_at"])

    def test_sliding_window_rate_limiter_enforces_429_quota(self):
        limiter = SlidingWindowRateLimiter()
        for _ in range(3):
            ok, retry = limiter.check_and_record("auth_otp:127.0.0.1", max_requests=3, window_sec=60.0)
            self.assertTrue(ok)
            self.assertEqual(retry, 0)
        ok4, retry4 = limiter.check_and_record("auth_otp:127.0.0.1", max_requests=3, window_sec=60.0)
        self.assertFalse(ok4)
        self.assertGreaterEqual(retry4, 1)

    def test_azure_sql_wake_retry_diagnostics_and_reconnect(self):
        from unittest.mock import MagicMock, patch
        import pyodbc

        self.assertIn("Error 40613", db._format_sqlserver_error("('HY000', '... 40613 ... is not currently available')"))
        self.assertIn("Error 40615", db._format_sqlserver_error("Client with IP is not allowed to access the server (40615)"))
        self.assertIn("Error 18456", db._format_sqlserver_error("Login failed for user 'sa' (18456)"))
        self.assertIn("Error 11001", db._format_sqlserver_error("No such host is known (11001)"))

        mock_env = {
            "SQLSERVER_SERVER": "demo-wake.database.windows.net",
            "SQLSERVER_DB": "Finance_Hybrid_DB",
            "SQLSERVER_USER": "demo_user",
            "SQLSERVER_PASSWORD": "demo_password",
        }

        def _make_healthy_conn():
            cur = MagicMock()
            cur.fetchone.side_effect = [(11,), (1,)]
            conn = MagicMock()
            conn.cursor.return_value = cur
            conn.__enter__.return_value = conn
            conn.__exit__.return_value = False
            return conn

        # Case A: 3 lần đầu lỗi 40613 (đang ngủ đông), lần thứ 4 Azure thức dậy -> kết nối lại thành công
        wake_calls = {"n": 0}

        def _connect_wake(*_args, **_kwargs):
            wake_calls["n"] += 1
            if wake_calls["n"] <= 3:
                raise RuntimeError("('HY000', '... 40613 ... is not currently available')")
            return _make_healthy_conn()

        with (
            patch.dict(db.os.environ, mock_env, clear=False),
            patch.object(db, "_AZURE_WAKE_BACKOFF_SECS", (0.0, 0.0, 0.0, 0.0)),
            patch.object(db, "_pick_odbc_driver", return_value="ODBC Driver 17 for SQL Server"),
            patch.object(db, "load_dotenv_files", return_value=None),
            patch.object(pyodbc, "connect", side_effect=_connect_wake),
        ):
            st_ok = db.reconnect_sqlserver()
            self.assertTrue(st_ok["is_sqlserver"])
            self.assertEqual(st_ok["engine"], "sqlserver")
            # 3 lỗi + 1 probe thành công + 1 kết nối kiểm tra schema fast-path = 5 lần gọi
            self.assertEqual(wake_calls["n"], 5)

        # Case B: Lỗi vĩnh viễn 11001 -> dừng ngay ở lần 1 (không sleep retry) và trả chẩn đoán sạch
        db._DB_STATE.update({"initialized": True, "engine": "sqlite_fallback", "conn_str": None, "note": "reset"})
        perm_calls = {"n": 0}

        def _connect_perm(*_args, **_kwargs):
            perm_calls["n"] += 1
            raise RuntimeError("('08001', '... No such host is known (11001)')")

        with (
            patch.dict(db.os.environ, mock_env, clear=False),
            patch.object(db, "_AZURE_WAKE_BACKOFF_SECS", (0.0, 0.0, 0.0, 0.0)),
            patch.object(db, "_pick_odbc_driver", return_value="ODBC Driver 17 for SQL Server"),
            patch.object(db, "load_dotenv_files", return_value=None),
            patch.object(pyodbc, "connect", side_effect=_connect_perm),
        ):
            st_fail = db.reconnect_sqlserver()
            self.assertFalse(st_fail["is_sqlserver"])
            self.assertEqual(st_fail["engine"], "sqlite_fallback")
            self.assertEqual(perm_calls["n"], 1)
            self.assertIn("Error 11001", st_fail["label"])


if __name__ == "__main__":
    unittest.main()
