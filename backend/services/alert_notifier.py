"""
Dịch vụ Giám sát & Gửi Cảnh báo Giá Chủ động qua Gmail SMTP (Proactive Price Alert Notifier):
- Theo dõi định kỳ nền (mỗi 180 giây) toàn bộ cảnh báo giá đang bật của người dùng.
- Khi cảnh báo chạm ngưỡng, ghi nhận thời điểm khớp (LastTriggeredAt) vào CSDL và gửi email thông báo HTML
  qua Gmail SMTP với thời gian giãn cách chống spam (cooldown 6 giờ / cảnh báo).
"""

from __future__ import annotations

import threading
import time

CONDITION_LABELS_VI = {
    "price_above": "Giá vượt lên ≥",
    "price_below": "Giá lùi xuống ≤",
    "rsi_below": "RSI(14) quá bán ≤",
    "rsi_above": "RSI(14) quá mua ≥",
    "change_pct_above": "Tăng trong phiên (%) ≥",
}

_ALERT_DAEMON_STARTED = False
_ALERT_DAEMON_LOCK = threading.Lock()
_DISPATCH_LOCK = threading.Lock()
# Lưu mốc gửi gần nhất trên RAM (alert_id -> epoch_sec) song hành cùng cột LastEmailSentAt trong SQL
_RECENT_DISPATCH_TS: dict[int, float] = {}
_EMAIL_COOLDOWN_SEC = 6 * 3600.0


def _fmt_val(val: float, ctype: str) -> str:
    if "pct" in ctype:
        return f"{val:+.2f}%"
    if "rsi" in ctype:
        return f"{val:.1f}"
    if 0 < abs(val) < 10:
        return f"{val:,.4f}"
    return f"{val:,.2f}"


def check_alert_condition(ctype: str, threshold: float, cur_info: dict | None, is_active: bool = True) -> tuple[bool, float]:
    """Đánh giá một điều kiện cảnh báo dựa trên snapshot giá & RSI(14) thực tế."""
    if not is_active or cur_info is None:
        return False, 0.0
    thr = float(threshold)
    rsi_now = cur_info.get("rsi14")
    if ctype == "price_above":
        cur_val = float(cur_info["price"])
        return (cur_val >= thr and cur_val > 0), cur_val
    if ctype == "price_below":
        cur_val = float(cur_info["price"])
        return (0 < cur_val <= thr), cur_val
    if ctype == "rsi_below":
        cur_val = float(rsi_now) if rsi_now is not None else 0.0
        return ((rsi_now is not None) and (cur_val <= thr)), cur_val
    if ctype == "rsi_above":
        cur_val = float(rsi_now) if rsi_now is not None else 0.0
        return ((rsi_now is not None) and (cur_val >= thr)), cur_val
    cur_val = float(cur_info.get("change_pct", 0.0))
    return (cur_val >= thr), cur_val


def dispatch_triggered_user_alerts(db_mod, lookup: dict[str, dict], async_email: bool = True) -> int:
    """
    Quét toàn bộ cảnh báo cá nhân đang bật (UserId IS NOT NULL), cập nhật LastTriggeredAt
    và gửi email qua Gmail SMTP nếu chưa gửi trong vòng 6 giờ gần nhất.
    """
    try:
        rows = db_mod.list_active_user_alerts_with_emails()
    except Exception:
        return 0

    now = time.time()
    smtp_ready = bool(db_mod.get_smtp_status().get("configured"))
    notified_cnt = 0

    for row in rows:
        aid = int(row["id"])
        tk = str(row["ticker"]).upper()
        cur_info = lookup.get(tk)
        trig, cur_val = check_alert_condition(row["condition_type"], row["threshold"], cur_info, row["is_active"])
        if not trig:
            continue

        with _DISPATCH_LOCK:
            last_ram_ts = _RECENT_DISPATCH_TS.get(aid, 0.0)
            if now - last_ram_ts < _EMAIL_COOLDOWN_SEC:
                continue
            if row.get("email_cooldown_active"):
                _RECENT_DISPATCH_TS[aid] = now
                continue
            _RECENT_DISPATCH_TS[aid] = now

        email_to = str(row.get("email") or "").strip()
        should_email = bool(smtp_ready and email_to and "@" in email_to)
        try:
            db_mod.mark_alert_triggered(aid, email_sent=should_email)
        except Exception:
            pass

        if should_email:
            notified_cnt += 1
            cond_lbl = CONDITION_LABELS_VI.get(row["condition_type"], row["condition_type"])
            thr_s = _fmt_val(float(row["threshold"]), row["condition_type"])
            cur_s = _fmt_val(float(cur_val), row["condition_type"])
            asset_name = (cur_info or {}).get("name") or tk

            def _send_task(
                _to=email_to,
                _name=row.get("display_name") or row.get("username") or "Nhà đầu tư",
                _uname=row.get("username") or "user",
                _tk=tk,
                _aname=asset_name,
                _clbl=cond_lbl,
                _thrs=thr_s,
                _curs=cur_s,
                _note=row.get("note") or "",
            ):
                ok, _msg = db_mod.send_gmail_price_alert(
                    to_email=_to,
                    display_name=_name,
                    ticker=_tk,
                    asset_name=_aname,
                    condition_label=_clbl,
                    threshold_str=_thrs,
                    current_str=_curs,
                    note=_note,
                )
                if ok:
                    db_mod.log_audit(
                        _uname,
                        "PRICE_ALERT_EMAIL",
                        f"Đã gửi Gmail cảnh báo {_tk} ({_clbl} {_thrs}, hiện tại {_curs}) tới {_to}",
                    )

            if async_email:
                threading.Thread(target=_send_task, daemon=True).start()
            else:
                _send_task()

    return notified_cnt


def start_proactive_alert_daemon(build_lookup_fn, db_mod, interval_sec: float = 180.0):
    """Khởi chạy luồng nền giám sát giá & gửi Gmail tự động mỗi 3 phút."""
    global _ALERT_DAEMON_STARTED
    with _ALERT_DAEMON_LOCK:
        if _ALERT_DAEMON_STARTED:
            return
        _ALERT_DAEMON_STARTED = True

    def _loop():
        time.sleep(12.0)
        while True:
            try:
                lookup = build_lookup_fn()
                if lookup:
                    dispatch_triggered_user_alerts(db_mod, lookup, async_email=False)
            except Exception:
                pass
            time.sleep(max(30.0, float(interval_sec)))

    threading.Thread(target=_loop, name="finquant-alert-monitor", daemon=True).start()
