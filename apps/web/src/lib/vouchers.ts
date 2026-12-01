/**
 * Phiếu thu – phiếu chi sinh từ đơn Haravan thật.
 *
 * Nguyên tắc:
 * - Không bịa số: mỗi phiếu gắn với một đơn thật đã đồng bộ.
 * - Phiếu thu ghi nhận tiền khách đã trả (kể cả đơn sau đó hoàn tiền).
 * - Phiếu chi ghi nhận tiền hoàn lại khách theo refunds của Haravan.
 * - Đơn huỷ vẫn có phiếu nếu thực tế đã phát sinh thu/chi, để sổ quỹ không lệch.
 */

import type { Brand } from "./types";
import type { RevenueOrder, RevenueReport } from "./revenue";

export type VoucherKind = "PT" | "PC";

export interface Voucher {
  /** Khoá duy nhất, dùng cho bảng và tra cứu khi in. */
  id: string;
  kind: VoucherKind;
  kindLabel: string;
  /** Số phiếu theo dạng PT-UB-20261128-001. */
  number: string;
  dateISO: string;
  brand: Brand;
  brandLabel: string;
  storeLabel: string;
  orderCode: string;
  partyName: string;
  partyAddress: string;
  reason: string;
  method: string;
  methodLabel: string;
  amount: number;
  note: string;
}

export interface VoucherSummary {
  receipts: number;
  payments: number;
  net: number;
  receiptCount: number;
  paymentCount: number;
  totalCount: number;
  orders: number;
}

const BRAND_CODE: Record<Brand, string> = { UMBO: "UB", BOIBOI: "BB" };

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

function dayKeyOf(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "00000000";
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

/** Quy đổi cổng thanh toán Haravan sang hình thức quỹ thực tế. */
function methodOf(row: RevenueOrder, kind: VoucherKind): { method: string; methodLabel: string } {
  const raw = String(row.method ?? "").toUpperCase();
  const refund = kind === "PC";
  if (raw === "COD" || row.cod > 0) {
    return { method: "COD", methodLabel: refund ? "Tiền mặt (hoàn COD)" : "Tiền mặt (thu hộ COD)" };
  }
  if (raw.includes("BANK") || raw.includes("TRANSFER")) {
    return { method: "BANK", methodLabel: refund ? "Chuyển khoản hoàn tiền" : "Chuyển khoản" };
  }
  if (raw.includes("MOMO") || raw.includes("VNPAY") || raw.includes("ZALO") || raw.includes("PAY")) {
    return { method: "ONLINE", methodLabel: refund ? "Hoàn qua cổng thanh toán" : "Thanh toán online" };
  }
  if (raw.includes("CASH")) {
    return { method: "CASH", methodLabel: refund ? "Tiền mặt hoàn khách" : "Tiền mặt" };
  }
  return {
    method: raw || "CASH",
    methodLabel: refund ? "Hoàn tiền" : row.methodLabel || "Tiền mặt",
  };
}

/** Tiền khách đã trả trước khi trừ hoàn tiền, chỉ tính đơn Haravan báo đã thu. */
function paidGross(row: RevenueOrder): number {
  if (row.order.payment !== "PAID" && row.order.payment !== "REFUNDED") return 0;
  return Math.max(0, row.total);
}

export function buildVouchers(report: RevenueReport): Voucher[] {
  const rows = [...report.rows].sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));
  const counters = new Map<string, number>();
  const vouchers: Voucher[] = [];

  const push = (kind: VoucherKind, row: RevenueOrder, amount: number, dateISO: string, reason: string) => {
    if (!(amount > 0)) return;
    const brandCode = BRAND_CODE[row.brand] ?? "UB";
    const day = dayKeyOf(dateISO);
    const key = `${kind}-${brandCode}-${day}`;
    const seq = (counters.get(key) ?? 0) + 1;
    counters.set(key, seq);
    const method = methodOf(row, kind);
    vouchers.push({
      id: `${key}-${pad(seq, 3)}`,
      kind,
      kindLabel: kind === "PT" ? "Phiếu thu" : "Phiếu chi",
      number: `${kind}-${brandCode}-${day}-${pad(seq, 3)}`,
      dateISO,
      brand: row.brand,
      brandLabel: row.brandLabel,
      storeLabel: row.storeLabel,
      orderCode: row.order.id,
      partyName: row.customerName,
      partyAddress: row.order.address?.full ?? row.province,
      reason,
      method: method.method,
      methodLabel: method.methodLabel,
      amount,
      note: row.note,
    });
  };

  for (const row of rows) {
    const received = paidGross(row);
    if (received > 0) {
      const isCod = row.method.toUpperCase() === "COD" || row.cod > 0;
      const date = isCod && row.deliveredAt ? row.deliveredAt : row.dateISO;
      push("PT", row, received, date, `Thu tiền bán hàng đơn ${row.order.id}`);
    }
    if (row.refunded > 0) {
      const date = row.cancelledAt || row.deliveredAt || row.dateISO;
      push("PC", row, row.refunded, date, `Hoàn tiền cho khách đơn ${row.order.id}`);
    }
  }

  return vouchers.sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO));
}

export function voucherSummary(vouchers: Voucher[]): VoucherSummary {
  let receipts = 0;
  let payments = 0;
  let receiptCount = 0;
  let paymentCount = 0;
  const orders = new Set<string>();
  for (const voucher of vouchers) {
    orders.add(voucher.orderCode);
    if (voucher.kind === "PT") {
      receipts += voucher.amount;
      receiptCount += 1;
    } else {
      payments += voucher.amount;
      paymentCount += 1;
    }
  }
  return {
    receipts,
    payments,
    net: receipts - payments,
    receiptCount,
    paymentCount,
    totalCount: vouchers.length,
    orders: orders.size,
  };
}

/* ------------------------------------------------------------------ */
/*  Đọc số tiền bằng chữ tiếng Việt                                     */
/* ------------------------------------------------------------------ */

const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
const GROUP_UNITS = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ", " triệu tỷ"];

function readTriple(value: number, forceHundred: boolean): string {
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor((value % 100) / 10);
  const units = value % 10;
  const parts: string[] = [];

  if (hundreds > 0 || forceHundred) parts.push(`${DIGITS[hundreds]} trăm`);

  if (tens > 1) {
    parts.push(`${DIGITS[tens]} mươi`);
    if (units === 1) parts.push("mốt");
    else if (units === 4) parts.push("tư");
    else if (units === 5) parts.push("lăm");
    else if (units > 0) parts.push(DIGITS[units]);
  } else if (tens === 1) {
    parts.push("mười");
    if (units === 5) parts.push("lăm");
    else if (units > 0) parts.push(DIGITS[units]);
  } else if (units > 0) {
    if (hundreds > 0 || forceHundred) parts.push("lẻ");
    parts.push(DIGITS[units]);
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/** Ví dụ 1.234.567 → "Một triệu hai trăm ba mươi tư nghìn năm trăm sáu mươi bảy đồng". */
export function amountInWords(amount: number): string {
  const value = Math.round(Math.abs(amount));
  if (value === 0) return "Không đồng";

  const groups: number[] = [];
  let rest = value;
  while (rest > 0) {
    groups.push(rest % 1000);
    rest = Math.floor(rest / 1000);
  }

  const words: string[] = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const group = groups[index];
    if (group === 0) continue;
    const belowHighest = index < groups.length - 1;
    const text = readTriple(group, belowHighest && group < 100);
    words.push(`${text}${GROUP_UNITS[index] ?? ""}`);
  }

  const joined = words.join(" ").replace(/\s+/g, " ").trim();
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)} đồng`;
}
