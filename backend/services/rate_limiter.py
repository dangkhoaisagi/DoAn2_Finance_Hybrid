"""
Bộ giới hạn tần suất cửa sổ trượt (Sliding-Window Rate Limiter) đa luồng cho FinQuant PRO:
Bảo vệ các endpoint nhạy cảm (Đăng nhập, Khôi phục OTP Gmail, Huấn luyện AI TensorFlow, Hỏi đáp Copilot)
trước tấn công dò mật khẩu, spam SMTP hoặc làm cạn kiệt tài nguyên CPU/Quota.
"""

from __future__ import annotations

from collections import deque
import math
import threading
import time
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse


class SlidingWindowRateLimiter:
    def __init__(self):
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = {}
        self.enabled: bool = True

    def check_and_record(self, key: str, max_requests: int, window_sec: float) -> tuple[bool, int]:
        """Trả về (allowed, retry_after_sec)."""
        if not self.enabled:
            return True, 0
        now = time.monotonic()
        cutoff = now - float(window_sec)
        with self._lock:
            q = self._hits.get(key)
            if q is None:
                q = deque()
                self._hits[key] = q
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= max_requests:
                retry_after = max(1, int(math.ceil(q[0] + window_sec - now)))
                return False, retry_after
            q.append(now)
            # Dọn rác định kỳ nếu dictionary lớn
            if len(self._hits) > 4096:
                stale_keys = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
                for sk in stale_keys[:1024]:
                    self._hits.pop(sk, None)
            return True, 0

    def reset_all(self):
        with self._lock:
            self._hits.clear()


GLOBAL_RATE_LIMITER = SlidingWindowRateLimiter()

# Cấu hình định mức: (bucket_name, max_requests, window_sec, label_vi)
_ROUTE_POLICIES: list[tuple[str, set[str], str, int, float, str]] = [
    (
        "/api/auth/forgot-password",
        {"POST"},
        "auth_otp",
        8,
        300.0,
        "gửi mã khôi phục mật khẩu OTP",
    ),
    (
        "/api/auth/reset-password",
        {"POST"},
        "auth_otp",
        10,
        300.0,
        "xác thực đặt lại mật khẩu",
    ),
    (
        "/api/auth/login",
        {"POST"},
        "auth_login",
        15,
        300.0,
        "đăng nhập",
    ),
    (
        "/api/auth/register",
        {"POST"},
        "auth_register",
        10,
        300.0,
        "đăng ký tài khoản",
    ),
    (
        "/api/live-forecast/jobs",
        {"POST"},
        "ai_training",
        8,
        300.0,
        "khởi tạo tác vụ huấn luyện AI trực tuyến",
    ),
    (
        "/api/live-forecast",
        {"POST"},
        "ai_training",
        8,
        300.0,
        "dự báo AI trực tuyến",
    ),
    (
        "/api/copilot",
        {"POST"},
        "copilot_chat",
        25,
        60.0,
        "hỏi đáp Trợ lý AI Copilot",
    ),
]


def _extract_client_identity(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for", "").strip()
    if xff:
        ip = xff.split(",")[0].strip()
    elif request.client and request.client.host:
        ip = request.client.host
    else:
        ip = "local"
    auth = request.headers.get("authorization", "").strip()
    if auth.lower().startswith("bearer ") and len(auth) > 15:
        tok_tail = auth[-12:]
        return f"{ip}:tok:{tok_tail}"
    return ip


def match_rate_policy(path: str, method: str):
    m_up = method.upper()
    for p_exact, methods, bucket, max_req, win_sec, label_vi in _ROUTE_POLICIES:
        if path == p_exact and m_up in methods:
            return bucket, max_req, win_sec, label_vi
    return None


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        policy = match_rate_policy(request.url.path, request.method)
        if policy is None:
            return await call_next(request)
        bucket, max_req, win_sec, label_vi = policy
        ident = _extract_client_identity(request)
        allowed, retry_after = GLOBAL_RATE_LIMITER.check_and_record(
            f"{bucket}:{ident}", max_req, win_sec
        )
        if not allowed:
            return JSONResponse(
                {
                    "error": (
                        f"Bạn đã thao tác {label_vi} quá nhanh "
                        f"(giới hạn {max_req} lần / {int(win_sec)} giây). "
                        f"Vui lòng thử lại sau {retry_after} giây."
                    ),
                    "retry_after_sec": retry_after,
                    "rate_limited": True,
                },
                status_code=429,
                headers={"Retry-After": str(retry_after)},
            )
        return await call_next(request)
