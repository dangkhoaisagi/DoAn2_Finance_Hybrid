import concurrent.futures
import datetime as dt
from email.utils import parsedate_to_datetime
import html
import hashlib
import json
import os
import re
import threading
import time
import urllib.request
import xml.etree.ElementTree as ET

# Bộ ảnh tài chính độ phân giải cao (Unsplash CDN) làm dự phòng theo từng chuyên mục khi bài RSS thiếu thẻ <img>
CATEGORY_FALLBACK_IMAGES: dict[str, list[str]] = {
    "stocks": [
        "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1642790106117-e829e14a795f?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1535320903710-d993d3d77d29?auto=format&fit=crop&w=1000&q=80",
    ],
    "corp": [
        "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1554469384-e58fac16e23a?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1000&q=80",
    ],
    "macro": [
        "https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1580519542036-c47de6196ba5?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1000&q=80",
    ],
    "commodity": [
        "https://images.unsplash.com/photo-1610375461246-83df859d849d?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1518546305927-5a555bb7020d?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1589758438368-0ad531db3366?auto=format&fit=crop&w=1000&q=80",
    ],
    "crypto": [
        "https://images.unsplash.com/photo-1518546305927-5a555bb7020d?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1621761191319-c6fb62004040?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1000&q=80",
    ],
}

CAT_LABELS = {
    "stocks": "Chứng khoán VN",
    "corp": "Doanh nghiệp",
    "macro": "Kinh tế Vĩ mô",
    "commodity": "Hàng hóa & Vàng",
    "crypto": "Tài sản số 24/7",
}

CAT_GRADIENTS = {
    "stocks": "from-blue-600/45 via-sky-500/25 to-obsidian-950",
    "corp": "from-emerald-600/40 via-cyan-500/20 to-obsidian-950",
    "macro": "from-indigo-600/40 via-blue-500/20 to-obsidian-950",
    "commodity": "from-amber-500/45 via-orange-600/25 to-obsidian-950",
    "crypto": "from-purple-600/45 via-sky-500/25 to-obsidian-950",
}

# Các nguồn RSS báo chí tài chính - kinh tế chính thống tại Việt Nam (cập nhật liên tục từng phút)
RSS_SOURCES = [
    {
        "name": "CafeF Chứng khoán",
        "url": "https://cafef.vn/thi-truong-chung-khoan.rss",
        "default_cat": "stocks",
    },
    {
        "name": "VnEconomy Chứng khoán",
        "url": "https://vneconomy.vn/chung-khoan.rss",
        "default_cat": "stocks",
    },
    {
        "name": "CafeF Doanh nghiệp",
        "url": "https://cafef.vn/doanh-nghiep.rss",
        "default_cat": "corp",
    },
    {
        "name": "CafeF Tài chính",
        "url": "https://cafef.vn/tai-chinh-ngan-hang.rss",
        "default_cat": "macro",
    },
    {
        "name": "VnExpress Kinh doanh",
        "url": "https://vnexpress.net/rss/kinh-doanh.rss",
        "default_cat": "macro",
    },
    {
        "name": "Tuổi Trẻ Kinh doanh",
        "url": "https://tuoitre.vn/rss/kinh-doanh.rss",
        "default_cat": "macro",
    },
    {
        "name": "Dân Trí Kinh doanh",
        "url": "https://dantri.com.vn/rss/kinh-doanh.rss",
        "default_cat": "stocks",
    },
]

KNOWN_VN_TICKERS = [
    "VCB", "FPT", "HPG", "VNM", "TCB", "MBB", "VPB", "ACB", "STB", "SSI",
    "VND", "HCM", "VIC", "VHM", "VRE", "MSN", "MWG", "PNJ", "GAS", "PLX",
    "POW", "CTG", "BID", "SHB", "HDB", "VIB", "TPB", "LPB", "GVR", "DGC",
    "DCM", "DPM", "KBC", "IDC", "VGC", "DIG", "NVL", "PDR", "KDH", "NLG",
    "VJC", "HVN", "GMD", "HAH", "PVD", "PVS", "BSR", "FRT", "DGW", "CMG",
]

KEYWORD_TICKER_MAP = [
    (("ngân hàng", "lãi suất", "tín dụng", "vietcombank"), ["VCB", "TCB", "MBB"]),
    (("công nghệ", "ai", "bán dẫn", "chuyển đổi số", "fpt"), ["FPT"]),
    (("thép", "đầu tư công", "hòa phát", "xây dựng", "vật liệu"), ["HPG"]),
    (("vàng", "kim loại quý", "trang sức", "sjc", "nhẫn"), ["PNJ"]),
    (("dầu", "khí", "năng lượng", "xăng", "điện"), ["GAS", "PLX"]),
    (("chứng khoán", "vn-index", "vnindex", "vn30", "thanh khoản", "khối ngoại"), ["SSI", "VCB", "FPT"]),
    (("bất động sản", "nhà ở", "khu công nghiệp", "đất"), ["VHM", "VIC"]),
    (("bán lẻ", "tiêu dùng", "sữa", "xuất khẩu"), ["MWG", "VNM"]),
    (("tỷ giá", "usd", "ngoại hối", "fed", "lạm phát"), ["VCB", "HPG", "VNM"]),
    (("bitcoin", "crypto", "ethereum", "tiền số", "blockchain", "tài sản số"), ["SSI", "FPT"]),
]

_NEWS_CACHE: dict = {"ts": 0.0, "items": [], "highlights": []}
_NEWS_LOCK = threading.RLock()
_NEWS_BUILD_LOCK = threading.Lock()
_NEWS_REFRESHING = False
CACHE_TTL_SEC = 180.0
_NEWS_STALE_SEC = 86400.0
_NEWS_CACHE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "news_cache.json")


def _load_news_disk_cache():
    try:
        if not os.path.exists(_NEWS_CACHE_FILE):
            return None
        mtime = os.path.getmtime(_NEWS_CACHE_FILE)
        with open(_NEWS_CACHE_FILE, "r", encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, dict) and d.get("items"):
            return mtime, d["items"], d.get("highlights") or d["items"][:10]
    except Exception:
        pass
    return None


def _save_news_disk_cache(items: list[dict], highlights: list[dict]):
    try:
        if not items or not any(it.get("isLive") for it in items):
            return
        tmp = f"{_NEWS_CACHE_FILE}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"items": items, "highlights": highlights}, f, ensure_ascii=False)
        os.replace(tmp, _NEWS_CACHE_FILE)
    except Exception:
        pass


def _trigger_bg_news_refresh():
    global _NEWS_REFRESHING
    with _NEWS_LOCK:
        if _NEWS_REFRESHING:
            return
        _NEWS_REFRESHING = True

    def _bg():
        global _NEWS_REFRESHING
        try:
            get_live_market_news(force_refresh=True)
        except Exception:
            pass
        finally:
            with _NEWS_LOCK:
                _NEWS_REFRESHING = False

    threading.Thread(target=_bg, daemon=True).start()


def _evaluate_market_impact(title: str, summary: str, cat: str, ts: float) -> tuple[str, str, float]:
    combined = f"{title} {summary}".lower()
    pos_kws = (
        "tăng mạnh", "tăng trưởng", "vượt đỉnh", "mua ròng", "lãi lớn", "lãi kỷ lục",
        "kỷ lục", "hạ lãi suất", "nâng hạng", "tích cực", "cổ tức", "đột biến",
        "hồi phục", "khởi sắc", "bứt phá", "vượt kế hoạch", "hưởng lợi", "đón sóng",
    )
    neg_kws = (
        "bán ròng", "giảm mạnh", "lao dốc", "áp lực", "rủi ro", "thua lỗ", "báo lỗ",
        "thanh tra", "xử phạt", "cảnh báo", "điều chỉnh", "thận trọng", "suy giảm",
        "căng thẳng", "bốc hơi", "thủng đáy", "nợ xấu",
    )
    pos_hits = sum(1 for k in pos_kws if k in combined)
    neg_hits = sum(1 for k in neg_kws if k in combined)

    if pos_hits > neg_hits:
        tone, label = "positive", "Tích cực"
    elif neg_hits > pos_hits:
        tone, label = "negative", "Thận trọng"
    else:
        tone, label = "watch", "Tác động CK"

    cat_boost = {
        "stocks": 35.0,
        "macro": 26.0,
        "corp": 24.0,
        "commodity": 16.0,
        "crypto": 10.0,
    }.get(cat, 15.0)
    stock_kw_hits = sum(
        4.0
        for k in (
            "vn-index", "vnindex", "vn30", "cổ phiếu", "chứng khoán", "khối ngoại",
            "thanh khoản", "ngân hàng", "lãi suất", "tỷ giá", "fed", "lợi nhuận", "cổ tức",
        )
        if k in combined
    )
    age_hours = max(0.0, (time.time() - ts) / 3600.0)
    recency_score = max(0.0, 48.0 - age_hours * 4.5)
    relevance = round(cat_boost + stock_kw_hits + (pos_hits + neg_hits) * 3.5 + recency_score, 2)
    return tone, label, relevance


def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = html.unescape(raw)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _extract_image_from_rss_item(item: ET.Element, raw_desc: str) -> str:
    # 1. Tìm trong thẻ <enclosure url="..." /> hoặc <media:content url="..." /> hoặc <media:thumbnail url="..." />
    for child in item:
        tag_lower = child.tag.lower()
        if tag_lower.endswith(("enclosure", "content", "thumbnail")):
            u = (child.attrib.get("url") or child.attrib.get("src") or "").strip()
            if u.startswith("http") and any(ext in u.lower() for ext in (".jpg", ".jpeg", ".png", ".webp", "image", "thumb", "photo", "cdn", "vnecdn", "cafefcdn")):
                return u
    # 2. Tìm trong chuỗi HTML của <description>
    if raw_desc:
        unesc = html.unescape(raw_desc)
        m = re.search(r'<img[^>]+(?:data-src|src)=["\'](https?://[^"\'>\s]+)["\']', unesc, flags=re.IGNORECASE)
        if m:
            url = m.group(1).strip()
            # Nâng chất lượng ảnh thumbnail của CafeF / VnExpress nếu là ảnh thu nhỏ
            url = re.sub(r"/zoom/\d+_\d+/", "/thumb_w/680/", url)
            return url
    return ""


def _classify_category(title: str, summary: str, default_cat: str) -> str:
    combined = f"{title} {summary}".lower()
    if any(k in combined for k in ("bitcoin", "btc", "ethereum", "crypto", "tiền số", "tiền mã hóa", "blockchain", "tài sản số")):
        return "crypto"
    if any(k in combined for k in ("giá vàng", "vàng sjc", "vàng nhẫn", "vàng thế giới", "dầu thô", "hàng hóa", "kim loại quý", "bạc", "quặng sắt")):
        return "commodity"
    if any(k in combined for k in ("vn-index", "vnindex", "vn30", "cổ phiếu", "chứng khoán", "khối ngoại", "thanh khoản", "cổ tức", "hose", "hnx", "upcom")):
        return "stocks"
    if any(k in combined for k in ("lãi suất", "tỷ giá", "gdp", "lạm phát", "cpi", "fed", "ngân hàng nhà nước", "vĩ mô", "xuất nhập khẩu", "trái phiếu", "fdi")):
        return "macro"
    if any(k in combined for k in ("doanh thu", "lợi nhuận", "tập đoàn", "doanh nghiệp", "hợp đồng", "nhà máy", "dự án", "bất động sản")):
        return "corp"
    return default_cat


def _detect_tickers(title: str, summary: str, cat: str) -> list[str]:
    found: list[str] = []
    upper_text = f" {title} {summary} ".upper()
    for tk in KNOWN_VN_TICKERS:
        if re.search(rf"\b{tk}\b", upper_text):
            if tk not in found:
                found.append(tk)
        if len(found) >= 4:
            break

    if not found:
        lower_text = f"{title} {summary}".lower()
        for kws, tks in KEYWORD_TICKER_MAP:
            if any(k in lower_text for k in kws):
                for t in tks:
                    if t not in found:
                        found.append(t)
            if len(found) >= 3:
                break

    if not found:
        defaults = {
            "stocks": ["VCB", "FPT", "SSI"],
            "corp": ["FPT", "HPG", "MWG"],
            "macro": ["VCB", "TCB", "VNM"],
            "commodity": ["PNJ", "GAS", "PLX"],
            "crypto": ["FPT", "SSI"],
        }
        found = defaults.get(cat, ["VCB", "FPT"])
    return found[:4]


def _format_relative_time(pub_dt: dt.datetime | None) -> tuple[str, float]:
    now = dt.datetime.now(dt.timezone.utc)
    if pub_dt is None:
        return "Vừa cập nhật", now.timestamp()
    if pub_dt.tzinfo is None:
        pub_dt = pub_dt.replace(tzinfo=dt.timezone(dt.timedelta(hours=7)))
    ts = pub_dt.timestamp()
    diff_sec = max(30, int(now.timestamp() - ts))
    if diff_sec < 3600:
        mins = max(1, diff_sec // 60)
        return f"{mins} phút trước", ts
    if diff_sec < 86400:
        hrs = diff_sec // 3600
        return f"{hrs} giờ trước", ts
    days = diff_sec // 86400
    if days <= 3:
        return f"{days} ngày trước", ts
    return pub_dt.astimezone(dt.timezone(dt.timedelta(hours=7))).strftime("%d/%m/%Y %H:%M"), ts


def _build_ai_analysis(title: str, summary: str, cat: str, tickers: list[str]) -> tuple[list[str], list[str]]:
    tk_str = ", ".join(tickers[:3])
    if cat == "stocks":
        bullets = [
            f"Tín hiệu dòng tiền trên nhóm mã liên quan ({tk_str}) đang tác động trực tiếp đến xung lực ngắn hạn của chỉ số VN-Index.",
            "Mô hình Stationary Hybrid Prophet–LSTM khuyến nghị quan sát hệ số thanh khoản KL/TB20 và dải tin cậy CI 95% trước khi giải ngân.",
            "Có thể bấm trực tiếp vào mã cổ phiếu bên dưới để kiểm tra quỹ đạo dự báo T+14 và chỉ báo RSI(14)/MACD.",
        ]
    elif cat == "commodity":
        bullets = [
            "Biến động giá Vàng (GC=F) và năng lượng quốc tế có độ tương quan cao với chỉ số DXY và lợi suất trái phiếu Mỹ US10Y.",
            f"Nhóm cổ phiếu hưởng lợi/chịu ảnh hưởng trực tiếp trên sàn chứng khoán Việt Nam gồm: {tk_str}.",
            "Trong giai đoạn biến động hàng hóa mạnh, quạt phân phối Monte Carlo 50 kịch bản giúp định lượng biên rủi ro đuôi chính xác hơn.",
        ]
    elif cat == "macro":
        bullets = [
            "Các biến số vĩ mô (tỷ giá, lãi suất, dòng vốn FDI) được tích hợp làm biến ngoại sinh (Exogenous Regressors) trong tầng Log-Prophet.",
            f"Nhóm ngành nhạy cảm với thông tin vĩ mô này gồm Ngân hàng và Sản xuất xuất khẩu ({tk_str}).",
            "Sự ổn định của biến ngoại sinh giúp thu hẹp độ rộng vùng bất định 95% trên đồ thị dự báo đa phiên.",
        ]
    elif cat == "crypto":
        bullets = [
            "Thị trường tài sản số giao dịch liên tục 24/7 (365 ngày/năm), đòi hỏi lịch dự báo không nghỉ cuối tuần (freq='D').",
            "Bạn có thể gõ trực tiếp BTC-USD hoặc ETH-USD vào ô Tìm kiếm hoặc mục Dự báo Live để huấn luyện mô hình thời gian thực.",
            "Chú ý kiểm soát tỷ trọng vốn theo đường biên hiệu quả Markowitz khi kết hợp tài sản biến động cao.",
        ]
    else:
        bullets = [
            f"Chuyển động kinh doanh của doanh nghiệp tác động trực tiếp đến kỳ vọng tăng trưởng EPS và xu hướng dài hạn của mã {tk_str}.",
            "Tầng Rolling Log-Prophet giúp bóc tách xu hướng tăng trưởng cơ bản của doanh nghiệp khỏi các nhiễu động đầu cơ ngắn hạn.",
            f"Bấm nút 'Dự báo AI cho {tickers[0]}' bên dưới để chạy mô phỏng định lượng trực tuyến với dữ liệu mới nhất.",
        ]

    p1 = summary if len(summary) > 40 else f"{title}. Thông tin vừa được cập nhật trực tiếp từ nguồn báo chí tài chính chính thống."
    p2 = (
        f"Dưới góc nhìn phân tích định lượng của FinQuant PRO, thông tin thuộc nhóm '{CAT_LABELS.get(cat, 'Thị trường')}' "
        f"có liên hệ mật thiết tới biến động giá và thanh khoản của các mã {tk_str}. "
        "Nhà đầu tư có thể đối chiếu tốc độ thay đổi giá thực tế với đường dự báo Hybrid (Prophet + LSTM + Vĩ mô) để xác nhận điểm đảo chiều hoặc tiếp diễn xu hướng."
    )
    p3 = (
        "Để xem toàn văn bài báo gốc cùng hình ảnh chi tiết từ tòa soạn, bạn có thể nhấn vào nút 'Đọc bài báo gốc' ở góc dưới bên phải."
    )
    return bullets, [p1, p2, p3]


def _fetch_single_rss(src: dict) -> list[dict]:
    req = urllib.request.Request(
        src["url"],
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
            "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=4.2) as resp:
        raw_bytes = resp.read()

    xml_text = raw_bytes.decode("utf-8", errors="ignore").lstrip("\ufeff \t\r\n")
    root = ET.fromstring(xml_text)
    channel = root.find("channel")
    items = channel.findall("item") if channel is not None else root.findall(".//item")

    results: list[dict] = []
    for item in items[:12]:
        raw_title = (item.findtext("title") or "").strip()
        title = _strip_html(raw_title)
        if len(title) < 15:
            continue
        link = (item.findtext("link") or "").strip()
        raw_desc = item.findtext("description") or ""
        summary = _strip_html(raw_desc)
        if len(summary) < 20:
            summary = f"{title} — Cập nhật tin tức thị trường tài chính và chứng khoán mới nhất từ {src['name']}."
        elif len(summary) > 260:
            summary = summary[:257].rsplit(" ", 1)[0] + "..."

        pub_str = (item.findtext("pubDate") or "").strip()
        pub_dt = None
        if pub_str:
            try:
                pub_dt = parsedate_to_datetime(pub_str)
            except Exception:
                pub_dt = None

        rel_time, ts = _format_relative_time(pub_dt)
        cat = _classify_category(title, summary, src["default_cat"])
        img_url = _extract_image_from_rss_item(item, raw_desc)
        fallbacks = CATEGORY_FALLBACK_IMAGES.get(cat, CATEGORY_FALLBACK_IMAGES["stocks"])
        h_idx = int(hashlib.md5(title.encode("utf-8")).hexdigest()[:6], 16)
        fallback_img = fallbacks[h_idx % len(fallbacks)]
        if not img_url:
            img_url = fallback_img

        tickers = _detect_tickers(title, summary, cat)
        ai_bullets, paragraphs = _build_ai_analysis(title, summary, cat, tickers)
        impact_tone, impact_label, stock_rel = _evaluate_market_impact(title, summary, cat, ts)
        art_id = "live_" + hashlib.md5((link or title).encode("utf-8")).hexdigest()[:10]

        results.append(
            {
                "id": art_id,
                "cat": cat,
                "catLabel": CAT_LABELS.get(cat, "Thị trường"),
                "title": title,
                "summary": summary,
                "time": rel_time,
                "timestamp": ts,
                "source": src["name"],
                "url": link,
                "imageUrl": img_url,
                "fallbackImageUrl": fallback_img,
                "readMin": max(2, min(6, len(summary) // 70 + 2)),
                "gradient": CAT_GRADIENTS.get(cat, CAT_GRADIENTS["stocks"]),
                "tickers": tickers,
                "impactTone": impact_tone,
                "impactLabel": impact_label,
                "stockRelevance": stock_rel,
                "aiBullets": ai_bullets,
                "paragraphs": paragraphs,
                "isLive": True,
            }
        )
    return results


def _curated_fallback_articles() -> list[dict]:
    now_ts = time.time()
    base = [
        {
            "id": "cur_1",
            "cat": "stocks",
            "title": "Dòng tiền nội và khối ngoại đồng thuận gom nhóm Ngân hàng & Công nghệ vốn hóa lớn",
            "summary": "Thanh khoản rổ VN30 duy trì trên ngưỡng trung bình 20 phiên, dẫn dắt bởi nhóm cổ phiếu nền tảng cơ bản tốt và biên lợi nhuận ổn định.",
            "time": "15 phút trước",
            "timestamp": now_ts - 900,
            "source": "FinQuant Research",
            "url": "https://cafef.vn/thi-truong-chung-khoan.chn",
            "imageUrl": CATEGORY_FALLBACK_IMAGES["stocks"][0],
            "tickers": ["FPT", "VCB", "TCB", "MBB"],
        },
        {
            "id": "cur_2",
            "cat": "corp",
            "title": "FPT đẩy mạnh mảng AI & Bán dẫn toàn cầu, doanh thu ký mới nước ngoài duy trì đà tăng trưởng hai chữ số",
            "summary": "Các hợp đồng chuyển đổi số quy mô lớn tại Nhật Bản, Mỹ và châu Âu tiếp tục củng cố nền tảng tăng trưởng dài hạn cho cổ phiếu đầu ngành công nghệ.",
            "time": "38 phút trước",
            "timestamp": now_ts - 2280,
            "source": "Bản tin Doanh nghiệp",
            "url": "https://vnexpress.net/kinh-doanh",
            "imageUrl": CATEGORY_FALLBACK_IMAGES["corp"][1],
            "tickers": ["FPT"],
        },
        {
            "id": "cur_3",
            "cat": "commodity",
            "title": "Giá Vàng thế giới (GC=F) và vàng nhẫn trong nước neo cao trước biến động lợi suất trái phiếu Mỹ",
            "summary": "Dòng vốn phòng thủ duy trì vị thế trên thị trường kim loại quý khi giới đầu tư theo dõi sát dữ liệu lạm phát và lộ trình lãi suất của Fed.",
            "time": "1 giờ trước",
            "timestamp": now_ts - 3600,
            "source": "Thị trường Quốc tế",
            "url": "https://cafef.vn/tai-chinh-quoc-te.chn",
            "imageUrl": CATEGORY_FALLBACK_IMAGES["commodity"][0],
            "tickers": ["PNJ", "GAS"],
        },
        {
            "id": "cur_4",
            "cat": "macro",
            "title": "Tỷ giá EUR/USD và USD/VND ổn định, giảm áp lực chi phí tài chính cho nhóm doanh nghiệp sản xuất",
            "summary": "Biến động ngoại hối hạ nhiệt tạo điều kiện thuận lợi cho dòng vốn đầu tư gián tiếp và hoạt động xuất nhập khẩu cuối năm.",
            "time": "2 giờ trước",
            "timestamp": now_ts - 7200,
            "source": "Kinh tế Vĩ mô",
            "url": "https://vnexpress.net/kinh-doanh/vi-mo",
            "imageUrl": CATEGORY_FALLBACK_IMAGES["macro"][0],
            "tickers": ["HPG", "VNM", "VCB"],
        },
        {
            "id": "cur_5",
            "cat": "crypto",
            "title": "Bitcoin & Ethereum giao dịch sôi động xuyên tuần: Ứng dụng lịch liên tục 24/7 trong dự báo AI",
            "summary": "Khác với cổ phiếu nghỉ giao dịch cuối tuần, thị trường tài sản số đòi hỏi lịch dự báo liên tục (freq='D') và cập nhật động chỉ báo RSI/Bollinger.",
            "time": "2 giờ trước",
            "timestamp": now_ts - 8400,
            "source": "Digital Assets Desk",
            "url": "https://finance.yahoo.com/crypto/",
            "imageUrl": CATEGORY_FALLBACK_IMAGES["crypto"][1],
            "tickers": ["SSI", "FPT"],
        },
        {
            "id": "cur_6",
            "cat": "corp",
            "title": "Nhóm Thép & Hạ tầng đón sóng giải ngân đầu tư công giai đoạn nước rút",
            "summary": "Sản lượng tiêu thụ thép xây dựng nội địa cải thiện tích cực cùng tiến độ thi công hàng loạt dự án giao thông trọng điểm.",
            "time": "3 giờ trước",
            "timestamp": now_ts - 10800,
            "source": "Bản tin Ngành",
            "url": "https://cafef.vn/doanh-nghiep.chn",
            "imageUrl": CATEGORY_FALLBACK_IMAGES["corp"][0],
            "tickers": ["HPG", "GAS", "PLX"],
        },
    ]
    out: list[dict] = []
    for item in base:
        cat = item["cat"]
        ai_bullets, paragraphs = _build_ai_analysis(item["title"], item["summary"], cat, item["tickers"])
        impact_tone, impact_label, stock_rel = _evaluate_market_impact(
            item["title"], item["summary"], cat, item["timestamp"]
        )
        out.append(
            {
                **item,
                "catLabel": CAT_LABELS[cat],
                "fallbackImageUrl": item["imageUrl"],
                "readMin": 3,
                "gradient": CAT_GRADIENTS[cat],
                "impactTone": impact_tone,
                "impactLabel": impact_label,
                "stockRelevance": stock_rel,
                "aiBullets": ai_bullets,
                "paragraphs": paragraphs,
                "isLive": False,
            }
        )
    return out


def get_live_market_news(force_refresh: bool = False) -> dict:
    now = time.time()
    stale_payload = None
    with _NEWS_LOCK:
        if not _NEWS_CACHE["items"] and not force_refresh:
            disk = _load_news_disk_cache()
            if disk is not None:
                _NEWS_CACHE["ts"] = disk[0]
                _NEWS_CACHE["items"] = disk[1]
                _NEWS_CACHE["highlights"] = disk[2]
        if (not force_refresh) and _NEWS_CACHE["items"]:
            age = now - _NEWS_CACHE["ts"]
            pack = {
                "articles": _NEWS_CACHE["items"],
                "market_highlights": _NEWS_CACHE.get("highlights") or _NEWS_CACHE["items"][:10],
                "updated_at": dt.datetime.fromtimestamp(_NEWS_CACHE["ts"]).strftime("%H:%M:%S %d/%m/%Y"),
                "cached": True,
                "total": len(_NEWS_CACHE["items"]),
            }
            if age < CACHE_TTL_SEC:
                return pack
            if age < _NEWS_STALE_SEC:
                stale_payload = pack

    if stale_payload is not None:
        _trigger_bg_news_refresh()
        return stale_payload

    with _NEWS_BUILD_LOCK:
        now2 = time.time()
        with _NEWS_LOCK:
            if (not force_refresh) and _NEWS_CACHE["items"] and (now2 - _NEWS_CACHE["ts"] < CACHE_TTL_SEC):
                return {
                    "articles": _NEWS_CACHE["items"],
                    "market_highlights": _NEWS_CACHE.get("highlights") or _NEWS_CACHE["items"][:10],
                    "updated_at": dt.datetime.fromtimestamp(_NEWS_CACHE["ts"]).strftime("%H:%M:%S %d/%m/%Y"),
                    "cached": True,
                    "total": len(_NEWS_CACHE["items"]),
                }

        gathered: list[dict] = []
        seen_titles: set[str] = set()

        pool = concurrent.futures.ThreadPoolExecutor(max_workers=len(RSS_SOURCES))
        fut_map = {pool.submit(_fetch_single_rss, src): src for src in RSS_SOURCES}
        try:
            for fut in concurrent.futures.as_completed(fut_map, timeout=5.5):
                try:
                    items = fut.result()
                    for it in items:
                        norm_t = it["title"].lower()[:45]
                        if norm_t not in seen_titles:
                            seen_titles.add(norm_t)
                            gathered.append(it)
                except Exception:
                    continue
        except concurrent.futures.TimeoutError:
            # Bỏ qua các đầu báo phản hồi chậm hơn 5.5s để không làm treo endpoint
            pass
        finally:
            pool.shutdown(wait=False, cancel_futures=True)

        # Sắp xếp bài mới nhất lên đầu
        gathered.sort(key=lambda x: x.get("timestamp", 0), reverse=True)

        # Nếu toàn bộ RSS tạm lỗi: ưu tiên giữ tin live cũ trong RAM/disk trước, sau đó mới dùng bản dự phòng
        if len(gathered) == 0:
            with _NEWS_LOCK:
                if _NEWS_CACHE["items"]:
                    return {
                        "articles": _NEWS_CACHE["items"],
                        "market_highlights": _NEWS_CACHE.get("highlights") or _NEWS_CACHE["items"][:10],
                        "updated_at": dt.datetime.fromtimestamp(_NEWS_CACHE["ts"]).strftime("%H:%M:%S %d/%m/%Y"),
                        "cached": True,
                        "total": len(_NEWS_CACHE["items"]),
                    }
            gathered = _curated_fallback_articles()

        final_items = gathered[:24]
        # Chọn lọc danh sách tin nóng nhất tác động trực tiếp lên chứng khoán (ưu tiên độ nóng + mới nhất)
        highlights = sorted(
            final_items,
            key=lambda x: (x.get("stockRelevance", 0.0), x.get("timestamp", 0.0)),
            reverse=True,
        )[:10]

        cur_ts = time.time()
        with _NEWS_LOCK:
            _NEWS_CACHE["ts"] = cur_ts
            _NEWS_CACHE["items"] = final_items
            _NEWS_CACHE["highlights"] = highlights
        _save_news_disk_cache(final_items, highlights)

        return {
            "articles": final_items,
            "market_highlights": highlights,
            "updated_at": dt.datetime.now().strftime("%H:%M:%S %d/%m/%Y"),
            "cached": False,
            "total": len(final_items),
        }
