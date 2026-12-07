export const FINANCE_ONLY_REFUSAL_TEXT =
  "### FinQuant AI Copilot — Phạm vi Chuyên môn Tài chính\n" +
  "Xin lỗi, tôi được giới hạn **chỉ trả lời các câu hỏi trong lĩnh vực tài chính, chứng khoán, " +
  "kinh tế vĩ mô, hàng hóa, tiền số và phân tích định lượng**.\n" +
  "- **Bạn có thể hỏi về**: cổ phiếu (`VCB`, `FPT`, `SHS`, `HPG`...), `VN-Index / VN30`, " +
  "khối ngoại, tỷ giá, vàng (`GC=F`), Bitcoin, phái sinh `VN30F`, phân bổ vốn hoặc kết quả mô hình **Hybrid Prophet–LSTM**.";

const FINANCE_KEYWORDS = [
  "chứng khoán", "cổ phiếu", "cổ tức", "thị trường", "vn-index", "vnindex", "vn30", "hnx", "upcom", "hose",
  "phái sinh", "vn30f", "hợp đồng tương lai", "basis", "margin", "ký quỹ", "thanh khoản", "vốn hóa",
  "khối ngoại", "tự doanh", "niêm yết", "trái phiếu", "chứng chỉ quỹ", "etf", "chỉ số", "nhóm ngành",
  "dòng tiền", "đầu tư", "đầu cơ", "danh mục", "phân bổ vốn", "tỷ trọng", "mua ròng", "bán ròng",
  "tài chính", "kinh tế", "vĩ mô", "lãi suất", "lạm phát", "cpi", "gdp", "tỷ giá", "ngoại hối", "forex",
  "ngân hàng", "tín dụng", "nợ xấu", "tiết kiệm", "cho vay", "báo cáo tài chính", "doanh thu", "lợi nhuận",
  "p/e", "p/b", "roe", "roa", "eps", "định giá", "fed", "nhnn", "vàng", "gc=f", "dầu", "cl=f", "brent",
  "hàng hóa", "bitcoin", "btc", "eth", "crypto", "tiền số", "tài sản số", "usd", "eur", "vnd",
  "kỹ thuật", "rsi", "macd", "sma", "ema", "backtest", "prophet", "lstm", "hybrid", "mape", "rmse",
  "sharpe", "drawdown", "monte carlo", "ci 95", "dự báo", "tín hiệu", "mã này", "mã đang xem",
  "cổ này", "so sánh 4", "live forecast", "stock", "finance", "financial", "market", "invest", "portfolio",
];

const NON_FINANCE_HINTS = [
  "thời tiết", "nấu ăn", "món ăn", "công thức nấu", "bóng đá", "world cup", "ca sĩ", "bài hát",
  "bộ phim", "làm thơ", "viết thơ", "kể chuyện", "trò chơi", "tựa game", "chơi game", "du lịch",
  "bác sĩ", "uống thuốc", "chữa bệnh", "phương trình", "vật lý", "hóa học", "lịch sử", "địa lý",
  "tử vi", "phong thủy", "xổ số",
];

const AMBIGUOUS_CODES = new Set(["GAS", "CEO", "DIG", "POW", "OIL", "LAS", "FOX", "REE", "VIB", "TIN", "VND"]);

export function isFinanceTopicClient(question: string, knownCodes: string[] = []): boolean {
  const q = (question || "").trim();
  if (!q) return false;
  const ql = q.toLowerCase();

  const greetings = ["xin chào", "chào bạn", "chào", "hello", "hi", "hey", "bạn là ai", "bạn giúp được gì"];
  if (greetings.some((g) => ql === g || ql.startsWith(`${g} `) || ql.startsWith(`${g}!`))) {
    if (ql.split(/\s+/).length <= 8 && !NON_FINANCE_HINTS.some((nf) => ql.includes(nf))) {
      return true;
    }
  }

  const hasNonFin = NON_FINANCE_HINTS.some((nf) => ql.includes(nf));
  if (FINANCE_KEYWORDS.some((kw) => ql.includes(kw))) return true;
  if (hasNonFin) return false;

  const codeSet = new Set(knownCodes.map((c) => c.toUpperCase()));
  const tokens = q.match(/\b[A-Za-z0-9]{2,6}(?:\.VN)?\b/g) || [];
  for (const tok of tokens) {
    const clean = tok.toUpperCase().replace(".VN", "");
    if (codeSet.has(clean)) {
      if (!AMBIGUOUS_CODES.has(clean)) return true;
      if (tok === tok.toUpperCase() && /(cổ phiếu|mã |chứng khoán|giá |phân tích|tỷ giá)/i.test(q)) {
        return true;
      }
    }
  }
  return false;
}
