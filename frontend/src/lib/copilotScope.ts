export const FINANCE_ONLY_REFUSAL_TEXT =
  "### FinQuant AI Copilot — Phạm vi Chuyên môn Tài chính\n" +
  "Xin lỗi, tôi được giới hạn **chỉ trả lời các câu hỏi trong lĩnh vực tài chính, chứng khoán, " +
  "kinh tế vĩ mô, hàng hóa, tiền số và phân tích định lượng**.\n" +
  "- **Bạn có thể hỏi về**: cổ phiếu (`VCB`, `FPT`, `SHS`, `HPG`...), `VN-Index / VN30`, " +
  "khối ngoại, tỷ giá, vàng (`GC=F`), Bitcoin, phái sinh `VN30F`, phân bổ vốn hoặc kết quả mô hình **Hybrid Prophet–LSTM**.";

const STRONG_FINANCE_KEYWORDS = [
  "chứng khoán", "cổ phiếu", "cổ tức", "cổ phần", "cổ đông", "chia tách", "room ngoại",
  "thị trường", "vn-index", "vnindex", "vn30", "hnx", "upcom", "hose",
  "phái sinh", "vn30f", "hợp đồng tương lai", "basis", "margin", "ký quỹ", "thanh khoản", "vốn hóa",
  "khối ngoại", "tự doanh", "niêm yết", "trái phiếu", "chứng chỉ quỹ", "chỉ số", "nhóm ngành",
  "dòng tiền", "đầu tư", "đầu cơ", "danh mục", "phân bổ vốn", "tỷ trọng", "mua ròng", "bán ròng",
  "tài chính", "kinh tế", "vĩ mô", "lãi suất", "lạm phát", "tỷ giá", "ngoại hối", "forex",
  "ngân hàng", "tín dụng", "nợ xấu", "casa", "vốn lưu động", "lợi tức", "kết quả kinh doanh", "báo cáo thường niên",
  "tiết kiệm", "cho vay", "báo cáo tài chính", "bctc", "doanh thu", "lợi nhuận",
  "p/e", "p/b", "định giá", "nhnn", "giá vàng", "gc=f", "dầu thô", "giá dầu", "cl=f", "kc=f", "si=f", "brent",
  "hàng hóa", "comex", "cbot", "bitcoin", "ethereum", "crypto", "tiền số", "tiền điện tử", "tài sản số",
  "macd", "bollinger", "fibonacci", "ichimoku", "ohlcv", "backtest", "prophet", "lstm", "hybrid", "mape", "rmse",
  "sharpe", "drawdown", "monte carlo", "ci 95", "markowitz", "mã này", "mã đang xem",
  "cổ này", "so sánh 4", "live forecast", "stock", "finance", "financial", "market", "invest", "portfolio", "dividend",
];

const WORD_BOUNDARY_KEYWORDS = [
  "ipo", "etf", "cpi", "gdp", "pmi", "fdi", "nim", "eps", "roe", "roa", "dcf", "fed", "sbv",
  "xau", "wti", "btc", "eth", "coin", "usd", "eur", "jpy", "cny", "dxy", "rsi", "sma", "ema", "mae",
];

const WEAK_FINANCE_KEYWORDS = [
  "vàng", "bạc", "cà phê", "dầu", "thuế", "quỹ", "thu nhập", "chi tiêu", "ngân sách", "bảo hiểm", "tài sản",
];

const MARKET_CONTEXT_HINTS = [
  "giá ", "thị trường", "hợp đồng", "sàn ", "ice", "comex", "cbot", "xuất khẩu", "nhập khẩu",
  "tài chính", "đầu tư", "doanh nghiệp", "ngân hàng", "lợi suất", "tăng", "giảm", "dự báo", "xu hướng",
  "thu nhập cá nhân", "thuế tndn", "thuế tncn", "quỹ mở", "quỹ đầu tư", "tài sản ròng", "quản lý quỹ",
];

const NON_FINANCE_HINTS = [
  "thời tiết", "dự báo thời tiết", "nấu ăn", "món ăn", "công thức nấu", "pha cà phê", "quán cà phê", "uống cà phê",
  "trang sức bạc", "nhẫn bạc", "bóng đá", "world cup", "ca sĩ", "bài hát",
  "bộ phim", "làm thơ", "viết thơ", "kể chuyện", "trò chơi", "tựa game", "chơi game", "du lịch",
  "bác sĩ", "uống thuốc", "chữa bệnh", "phương trình", "đạo hàm", "tích phân", "vật lý", "hóa học", "lịch sử", "địa lý",
  "tử vi", "phong thủy", "xổ số", "vietlott",
];

const AMBIGUOUS_CODES = new Set(["GAS", "CEO", "DIG", "POW", "OIL", "LAS", "FOX", "REE", "VIB", "TIN", "VND"]);

function hasWordToken(textLower: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i").test(textLower);
}

export function isFinanceTopicClient(question: string, knownCodes: string[] = []): boolean {
  const q = (question || "").trim();
  if (!q) return false;
  const ql = q.toLowerCase();

  const greetings = ["xin chào", "chào bạn", "chào", "hello", "hi", "hey", "bạn là ai", "bạn giúp được gì"];
  if (greetings.some((g) => ql === g || ql.startsWith(`${g} `) || ql.startsWith(`${g}!`) || ql.startsWith(`${g},`))) {
    if (ql.split(/\s+/).length <= 8 && !NON_FINANCE_HINTS.some((nf) => ql.includes(nf))) {
      return true;
    }
  }

  const hasNonFin = NON_FINANCE_HINTS.some((nf) => ql.includes(nf));
  const hasStrongKw =
    STRONG_FINANCE_KEYWORDS.some((kw) => ql.includes(kw)) ||
    WORD_BOUNDARY_KEYWORDS.some((kw) => hasWordToken(ql, kw));

  if (hasStrongKw) {
    if (
      !hasNonFin ||
      /(chứng khoán|cổ phiếu|vn-index|vnindex|vn30|gc=f|forex|tỷ giá|lãi suất)/i.test(ql)
    ) {
      return true;
    }
  }
  if (hasNonFin) return false;

  const codeSet = new Set(knownCodes.map((c) => c.toUpperCase()));
  const tokens = q.match(/\b[A-Za-z0-9]{2,6}(?:\.VN|=F|=X|-USD)?\b/g) || [];
  for (const tok of tokens) {
    const clean = tok.toUpperCase().replace(".VN", "");
    if (codeSet.has(clean)) {
      if (!AMBIGUOUS_CODES.has(clean)) return true;
      if (tok === tok.toUpperCase() && /(cổ phiếu|mã |chứng khoán|giá |phân tích|mua|bán|tỷ giá|usd)/i.test(q)) {
        return true;
      }
    }
  }

  if (
    WEAK_FINANCE_KEYWORDS.some((wk) => ql.includes(wk)) &&
    MARKET_CONTEXT_HINTS.some((mc) => ql.includes(mc))
  ) {
    return true;
  }

  return false;
}
