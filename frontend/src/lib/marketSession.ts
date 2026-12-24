export type MarketSessionScope = "vn_equity" | "vn_derivatives" | "crypto" | "commodities";
export type MarketSessionTone = "open" | "lunch" | "after_hours" | "closed";

export interface MarketSessionInfo {
  code: string;
  tone: MarketSessionTone;
  isOpen: boolean;
  statusLabel: string;
  detailLabel: string;
  dateLine: string;
  vnClock: string;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const DAY_NAMES_VI = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
] as const;

const VN_HOLIDAYS_EXACT: Record<string, string> = {
  // 2025
  "2025-01-01": "Tết Dương lịch",
  "2025-01-27": "Nghỉ Tết Ất Tỵ",
  "2025-01-28": "Nghỉ Tết Ất Tỵ",
  "2025-01-29": "Nghỉ Tết Ất Tỵ",
  "2025-01-30": "Nghỉ Tết Ất Tỵ",
  "2025-01-31": "Nghỉ Tết Ất Tỵ",
  "2025-04-07": "Giỗ Tổ Hùng Vương",
  "2025-04-30": "Ngày Giải phóng miền Nam",
  "2025-05-01": "Quốc tế Lao động",
  "2025-05-02": "Nghỉ hoán đổi 30/4 - 1/5",
  "2025-09-01": "Nghỉ lễ Quốc khánh",
  "2025-09-02": "Quốc khánh 2/9",
  // 2026
  "2026-01-01": "Tết Dương lịch",
  "2026-01-02": "Nghỉ Tết Dương lịch",
  "2026-02-16": "Nghỉ Tết Bính Ngọ",
  "2026-02-17": "Nghỉ Tết Bính Ngọ",
  "2026-02-18": "Nghỉ Tết Bính Ngọ",
  "2026-02-19": "Nghỉ Tết Bính Ngọ",
  "2026-02-20": "Nghỉ Tết Bính Ngọ",
  "2026-04-27": "Nghỉ bù Giỗ Tổ Hùng Vương",
  "2026-04-30": "Ngày Giải phóng miền Nam",
  "2026-05-01": "Quốc tế Lao động",
  "2026-09-01": "Nghỉ lễ Quốc khánh",
  "2026-09-02": "Quốc khánh 2/9",
  // 2027
  "2027-01-01": "Tết Dương lịch",
  "2027-02-05": "Nghỉ Tết Đinh Mùi",
  "2027-02-08": "Nghỉ Tết Đinh Mùi",
  "2027-02-09": "Nghỉ Tết Đinh Mùi",
  "2027-02-10": "Nghỉ Tết Đinh Mùi",
  "2027-02-11": "Nghỉ Tết Đinh Mùi",
  "2027-04-16": "Giỗ Tổ Hùng Vương",
  "2027-04-30": "Ngày Giải phóng miền Nam",
  "2027-05-03": "Nghỉ bù Quốc tế Lao động",
  "2027-09-02": "Quốc khánh 2/9",
  "2027-09-03": "Nghỉ lễ Quốc khánh",
};

const FIXED_HOLIDAYS_MD: Record<string, string> = {
  "01-01": "Tết Dương lịch",
  "04-30": "Ngày Giải phóng miền Nam",
  "05-01": "Quốc tế Lao động",
  "09-02": "Quốc khánh 2/9",
};

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

interface VnParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 = Sun ... 6 = Sat
  hour: number;
  minute: number;
  curMin: number;
  dateLine: string;
  vnClock: string;
}

function getVnParts(now: Date): VnParts {
  const shifted = new Date(now.getTime() + VN_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const weekday = shifted.getUTCDay();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return {
    year,
    month,
    day,
    weekday,
    hour,
    minute,
    curMin: hour * 60 + minute,
    dateLine: `${DAY_NAMES_VI[weekday]}, ${pad2(day)}/${pad2(month)}/${year}`,
    vnClock: `${pad2(hour)}:${pad2(minute)}`,
  };
}

export function formatDurationVi(totalMinutes: number): string {
  if (totalMinutes <= 0) return "dưới 1 phút";
  const rounded = Math.ceil(totalMinutes);
  if (rounded < 60) return `${rounded} phút`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
}

export function getVnHolidayName(year: number, month: number, day: number): string | null {
  const ymd = `${year}-${pad2(month)}-${pad2(day)}`;
  if (VN_HOLIDAYS_EXACT[ymd]) return VN_HOLIDAYS_EXACT[ymd];
  if (year < 2025 || year > 2027) {
    const md = `${pad2(month)}-${pad2(day)}`;
    if (FIXED_HOLIDAYS_MD[md]) return FIXED_HOLIDAYS_MD[md];
  }
  return null;
}

function findNextTradingDayVn(
  year: number,
  month: number,
  day: number
): { label: string; daysAhead: number } {
  const baseMs = Date.UTC(year, month - 1, day);
  for (let offset = 1; offset <= 14; offset++) {
    const d = new Date(baseMs + offset * 86_400_000);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const dt = d.getUTCDate();
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    if (getVnHolidayName(y, m, dt)) continue;
    return {
      label: `${DAY_NAMES_VI[wd]}, ${pad2(dt)}/${pad2(m)}`,
      daysAhead: offset,
    };
  }
  return { label: "phiên kế tiếp", daysAhead: 1 };
}

export function subViewToSessionScope(subView: string): MarketSessionScope {
  if (subView === "derivatives") return "vn_derivatives";
  if (subView === "crypto") return "crypto";
  if (subView === "commodities") return "commodities";
  return "vn_equity";
}

export function getMarketSessionInfo(
  now: Date,
  scope: MarketSessionScope = "vn_equity"
): MarketSessionInfo {
  const vn = getVnParts(now);

  if (scope === "crypto") {
    return {
      code: "crypto_24_7",
      tone: "open",
      isOpen: true,
      statusLabel: "Đang giao dịch 24/7",
      detailLabel: "Liên tục cả tuần · Định giá USD",
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (scope === "commodities") {
    // CME / COMEX / MXV: mở cửa từ Thứ Hai 05:00 VN đến Thứ Bảy 04:00 VN
    const isWeekendClosed =
      vn.weekday === 0 ||
      (vn.weekday === 6 && vn.curMin >= 240) ||
      (vn.weekday === 1 && vn.curMin < 300);
    if (isWeekendClosed) {
      return {
        code: "commodities_closed",
        tone: "closed",
        isOpen: false,
        statusLabel: "Nghỉ cuối tuần",
        detailLabel: "Sàn quốc tế mở lại Thứ Hai lúc 05:00",
        dateLine: vn.dateLine,
        vnClock: vn.vnClock,
      };
    }
    return {
      code: "commodities_open",
      tone: "open",
      isOpen: true,
      statusLabel: "Đang giao dịch quốc tế",
      detailLabel: "CME / COMEX / MXV trực tuyến",
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  const isDerivatives = scope === "vn_derivatives";
  const openMin = isDerivatives ? 525 : 540; // 08:45 (phái sinh) | 09:00 (cơ sở)
  const openClock = isDerivatives ? "08:45" : "09:00";
  const atoEndMin = isDerivatives ? 540 : 555; // 09:00 | 09:15
  const morningEndMin = 690; // 11:30
  const afternoonStartMin = 780; // 13:00
  const atcStartMin = 870; // 14:30
  const atcEndMin = 885; // 14:45
  const closeMin = isDerivatives ? 885 : 900; // 14:45 (phái sinh) | 15:00 (cơ sở PLO/Thỏa thuận)

  const holiday = getVnHolidayName(vn.year, vn.month, vn.day);
  const isWeekend = vn.weekday === 0 || vn.weekday === 6;

  if (isWeekend) {
    const next = findNextTradingDayVn(vn.year, vn.month, vn.day);
    return {
      code: "weekend",
      tone: "closed",
      isOpen: false,
      statusLabel: "Nghỉ cuối tuần",
      detailLabel: `Mở lại ${next.label} lúc ${openClock}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (holiday) {
    const next = findNextTradingDayVn(vn.year, vn.month, vn.day);
    return {
      code: "holiday",
      tone: "closed",
      isOpen: false,
      statusLabel: "Nghỉ lễ",
      detailLabel: `${holiday} · Mở lại ${next.label} lúc ${openClock}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (vn.curMin < openMin) {
    return {
      code: "pre_open",
      tone: "closed",
      isOpen: false,
      statusLabel: "Chưa mở cửa",
      detailLabel: `${isDerivatives ? "Phiên sáng phái sinh" : "Phiên sáng"} sau ${formatDurationVi(openMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (vn.curMin < atoEndMin) {
    return {
      code: "ato",
      tone: "open",
      isOpen: true,
      statusLabel: "Đang giao dịch · ATO",
      detailLabel: `${isDerivatives ? "Phái sinh sáng" : "Phiên sáng"} · Nghỉ trưa sau ${formatDurationVi(morningEndMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (vn.curMin < morningEndMin) {
    return {
      code: "morning_open",
      tone: "open",
      isOpen: true,
      statusLabel: "Đang giao dịch",
      detailLabel: `${isDerivatives ? "Phái sinh sáng" : "Phiên sáng"} · Nghỉ trưa sau ${formatDurationVi(morningEndMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (vn.curMin < afternoonStartMin) {
    return {
      code: "lunch_break",
      tone: "lunch",
      isOpen: false,
      statusLabel: "Nghỉ trưa",
      detailLabel: `Phiên chiều sau ${formatDurationVi(afternoonStartMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (vn.curMin < atcStartMin) {
    return {
      code: "afternoon_open",
      tone: "open",
      isOpen: true,
      statusLabel: "Đang giao dịch",
      detailLabel: `${isDerivatives ? "Phái sinh chiều" : "Phiên chiều"} · ATC sau ${formatDurationVi(atcStartMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (vn.curMin < atcEndMin) {
    return {
      code: "atc",
      tone: "open",
      isOpen: true,
      statusLabel: "Đang giao dịch · ATC",
      detailLabel: `Khớp lệnh đóng cửa · Còn ${formatDurationVi(atcEndMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  if (!isDerivatives && vn.curMin < closeMin) {
    return {
      code: "plo_putthrough",
      tone: "after_hours",
      isOpen: true,
      statusLabel: "Thỏa thuận / PLO",
      detailLabel: `Kết thúc phiên sau ${formatDurationVi(closeMin - vn.curMin)}`,
      dateLine: vn.dateLine,
      vnClock: vn.vnClock,
    };
  }

  const next = findNextTradingDayVn(vn.year, vn.month, vn.day);
  const detailLabel =
    next.daysAhead === 1
      ? `Mở lại sau ${formatDurationVi(1440 - vn.curMin + openMin)} (${openClock} ngày mai)`
      : `Mở lại ${next.label} lúc ${openClock}`;

  return {
    code: "closed",
    tone: "closed",
    isOpen: false,
    statusLabel: "Đã đóng cửa",
    detailLabel,
    dateLine: vn.dateLine,
    vnClock: vn.vnClock,
  };
}
