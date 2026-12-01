/**
 * Tổng hợp doanh thu từ đơn Haravan thật.
 *
 * Nguyên tắc kế toán:
 * - Doanh thu gộp = tổng giá trị đơn (đã trừ chiết khấu, gồm phí giao và thuế).
 * - Doanh thu hàng hoá = doanh thu gộp − phí giao − thuế.
 * - Đã thu chỉ tính đơn có trạng thái thanh toán PAID; đơn một phần không tự suy ra số tiền.
 * - Còn phải thu = đơn UNPAID/PARTIAL chưa huỷ.
 * - COD chờ thu = tiền thu hộ của đơn chưa thanh toán.
 *
 * Không có số liệu mẫu: mọi chỉ số đều tính trực tiếp từ `state.orders`.
 */

import type { Brand, Customer, Order, OrderStatus, PayStatus } from "./types";
import { fmtDate, fmtNum, fmtVND, statusMeta } from "./utils";

export type RevenuePreset = "today" | "7d" | "30d" | "90d" | "month" | "quarter" | "year" | "all" | "custom";

export interface RevenueFilters {
  preset: RevenuePreset;
  /** yyyy-mm-dd, chỉ dùng khi preset = custom */
  from: string;
  to: string;
  brand: Brand | "ALL";
  payment: PayStatus | "ALL";
  status: OrderStatus | "ALL";
  method: string;
  search: string;
}

export const defaultRevenueFilters = (): RevenueFilters => ({
  preset: "all",
  from: "",
  to: "",
  brand: "ALL",
  payment: "ALL",
  status: "ALL",
  method: "ALL",
  search: "",
});

export const PRESET_LABEL: Record<RevenuePreset, string> = {
  today: "Hôm nay",
  "7d": "7 ngày",
  "30d": "30 ngày",
  "90d": "90 ngày",
  month: "Tháng này",
  quarter: "Quý này",
  year: "Năm nay",
  all: "Toàn bộ",
  custom: "Tuỳ chọn",
};

export const brandLabel = (brand: Brand): string => (brand === "UMBO" ? "Ụm Bò Milk" : "Bối Bối");

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
const parseDay = (value: string): Date | null => {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

export interface RevenueRange {
  startMs: number;
  endMs: number;
  label: string;
  days: number;
  fromISO: string;
  toISO: string;
}

export function resolveRange(filters: RevenueFilters, orders: Order[]): RevenueRange {
  const now = new Date();
  let start: Date;
  let end: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (filters.preset) {
    case "today":
      start = end;
      break;
    case "7d":
      start = new Date(end.getTime() - 6 * DAY);
      break;
    case "30d":
      start = new Date(end.getTime() - 29 * DAY);
      break;
    case "90d":
      start = new Date(end.getTime() - 89 * DAY);
      break;
    case "month":
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "quarter":
      start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
      break;
    case "year":
      start = new Date(now.getFullYear(), 0, 1);
      break;
    case "custom": {
      const from = parseDay(filters.from);
      const to = parseDay(filters.to);
      start = from ?? new Date(end.getTime() - 29 * DAY);
      end = to ?? end;
      if (start.getTime() > end.getTime()) {
        const swap = start;
        start = end;
        end = swap;
      }
      break;
    }
    case "all":
    default: {
      const times = orders
        .map((order) => Date.parse(order.createdAt))
        .filter((time) => Number.isFinite(time));
      start = times.length ? new Date(Math.min(...times)) : new Date(now.getFullYear(), 0, 1);
      end = times.length ? new Date(Math.max(...times)) : end;
      break;
    }
  }

  const startMs = startOfDay(start);
  const endMs = endOfDay(end);
  const days = Math.max(1, Math.round((startMs === endMs ? DAY : endMs - startMs + 1) / DAY));
  const label = filters.preset === "today"
    ? `Hôm nay · ${fmtDate(new Date(startMs).toISOString())}`
    : filters.preset === "all"
      ? `Toàn bộ dữ liệu đã nạp · ${fmtDate(new Date(startMs).toISOString())} – ${fmtDate(new Date(endMs).toISOString())}`
      : `${fmtDate(new Date(startMs).toISOString())} – ${fmtDate(new Date(endMs).toISOString())}`;

  return {
    startMs,
    endMs,
    label,
    days,
    fromISO: new Date(startMs).toISOString(),
    toISO: new Date(endMs).toISOString(),
  };
}

export interface RevenueOrder {
  order: Order;
  brand: Brand;
  brandLabel: string;
  storeLabel: string;
  customerName: string;
  customerCode: string;
  dateISO: string;
  dayKey: string;
  monthKey: string;
  isCancelled: boolean;
  total: number;
  subtotal: number;
  discount: number;
  shippingFee: number;
  /** Phí ship tạm tính khách trả (shipping_lines Haravan). */
  shippingFeeEstimated: number;
  /** Phí ship chính thức hãng báo (real_shipping_fee các kiện). */
  shippingFeeActual: number;
  /** Chênh lệch phí chính thức − tạm tính. */
  shippingFeeGap: number;
  tax: number;
  goods: number;
  cod: number;
  collected: number;
  outstanding: number;
  refunded: number;
  refundCount: number;
  itemQty: number;
  method: string;
  methodLabel: string;
  ageDays: number;
  tracking: string;
  carrier: string;
  source: string;
  province: string;
  customerTier: string;
  note: string;
  tags: string;
  confirmedAt: string;
  cancelledAt: string;
  deliveredAt: string;
  shippingMethod: string;
  discountCode: string;
  fulfillmentCount: number;
}

const cancelledOrder = (order: Order): boolean =>
  order.status === "CANCELLED" || Boolean(order.cancelledAt) || order.financialStatus === "voided";

const orderCod = (order: Order): number => {
  if (order.cod > 0) return order.cod;
  return (order.fulfillments ?? []).reduce((sum, fulfillment) => sum + fulfillment.codAmount, 0);
};

const paymentMethodOf = (order: Order): string => {
  const method = String(order.paymentMethod ?? "").trim();
  if (method) return method;
  return orderCod(order) > 0 ? "COD" : "";
};

const methodLabelOf = (method: string): string => {
  if (!method) return "Chưa xác định";
  const upper = method.toUpperCase();
  if (upper === "COD") return "COD (thu hộ)";
  if (upper.includes("BANK") || upper.includes("TRANSFER")) return "Chuyển khoản";
  if (upper.includes("MOMO")) return "MoMo";
  if (upper.includes("VNPAY")) return "VNPay";
  if (upper.includes("ZALO")) return "ZaloPay";
  if (upper.includes("CASH")) return "Tiền mặt";
  return method;
};

export function mapRevenueOrder(order: Order, customer: Customer | undefined, now = Date.now()): RevenueOrder {
  const total = Math.max(0, Number(order.total) || 0);
  const subtotal = Math.max(0, Number(order.subtotal ?? total) || 0);
  const discount = Math.max(0, Number(order.discount) || 0);
  const shippingFeeEstimated = Math.max(0, Number(order.shippingFeeEstimated ?? order.shippingFee) || 0);
  const shippingFeeActual = Math.max(0, Number(order.shippingFeeActual) || 0);
  const shippingFeeGap = order.shippingFeeActual === undefined ? 0 : shippingFeeActual - shippingFeeEstimated;
  const shippingFee = shippingFeeEstimated;
  const tax = Math.max(0, Number(order.tax) || 0);
  const goods = Math.max(0, total - shippingFee - tax);
  const isCancelled = cancelledOrder(order);
  const cod = orderCod(order);
  const paid = order.payment === "PAID";
  const refunded = order.refundAmount && order.refundAmount > 0
    ? order.refundAmount
    : order.payment === "REFUNDED" ? total : 0;
  const collected = isCancelled ? 0 : paid ? Math.max(0, total - refunded) : 0;
  const outstanding = isCancelled
    ? 0
    : order.payment === "UNPAID"
      ? total
      : order.payment === "PARTIAL"
        ? Math.max(0, total - refunded)
        : 0;
  const method = paymentMethodOf(order);
  const firstFulfillment = (order.fulfillments ?? [])[0];
  const created = Date.parse(order.createdAt);
  const date = new Date(Number.isFinite(created) ? created : now);

  return {
    order,
    brand: order.brand,
    brandLabel: brandLabel(order.brand),
    storeLabel: order.storeLabel ?? "",
    customerName: customer?.name ?? order.address?.name ?? "Khách lẻ",
    customerCode: customer?.code ?? "—",
    dateISO: order.createdAt,
    dayKey: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    monthKey: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
    isCancelled,
    total,
    subtotal,
    discount,
    shippingFee,
    shippingFeeEstimated,
    shippingFeeActual,
    shippingFeeGap,
    tax,
    goods,
    cod,
    collected,
    outstanding,
    refunded,
    refundCount: order.refundCount ?? 0,
    itemQty: order.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0),
    method,
    methodLabel: methodLabelOf(method),
    ageDays: Math.max(0, Math.floor((now - (Number.isFinite(created) ? created : now)) / DAY)),
    tracking: firstFulfillment?.trackingNumber ?? "",
    carrier: firstFulfillment?.carrier ?? "",
    source: order.source ?? "",
    province: order.address?.province ?? customer?.city ?? "",
    customerTier: customer?.tier ?? "",
    note: order.note ?? "",
    tags: order.tags.join(", "),
    confirmedAt: order.confirmedAt ?? "",
    cancelledAt: order.cancelledAt ?? "",
    deliveredAt: (order.fulfillments ?? [])
      .map((fulfillment) => fulfillment.deliveredAt ?? "")
      .filter(Boolean)
      .sort()
      .pop() ?? "",
    shippingMethod: order.shippingMethod ?? "",
    discountCode: order.discountCode ?? "",
    fulfillmentCount: order.fulfillmentCount ?? (order.fulfillments ?? []).length,
  };
}

export interface RevenueSummary {
  orders: number;
  cancelledOrders: number;
  gross: number;
  goods: number;
  netRevenue: number;
  collected: number;
  outstanding: number;
  refunded: number;
  codPending: number;
  discount: number;
  shippingFee: number;
  shippingFeeActual: number;
  shippingFeeGap: number;
  tax: number;
  items: number;
  customers: number;
  aov: number;
  collectRate: number;
  discountRate: number;
  codShare: number;
  cancelRate: number;
  previousGross: number;
  grossDelta: number;
}

export interface RevenueDaily {
  key: string;
  label: string;
  gross: number;
  collected: number;
  outstanding: number;
  cod: number;
  orders: number;
}

export interface RevenueBreakdown {
  key: string;
  label: string;
  gross: number;
  collected: number;
  outstanding: number;
  orders: number;
  tone?: string;
}

export interface RevenueProduct {
  sku: string;
  name: string;
  qty: number;
  revenue: number;
  orders: number;
}

export interface RevenueCustomer {
  id: string;
  name: string;
  code: string;
  revenue: number;
  collected: number;
  outstanding: number;
  orders: number;
}

export interface RevenueAnomaly {
  id: string;
  orderId: string;
  kind: string;
  reason: string;
  amount: number;
  tone: "danger" | "warn" | "info" | "violet";
}

export interface AgingBucket {
  key: string;
  label: string;
  amount: number;
  orders: number;
}

export interface RevenueReport {
  filters: RevenueFilters;
  range: RevenueRange;
  rows: RevenueOrder[];
  summary: RevenueSummary;
  daily: RevenueDaily[];
  brands: RevenueBreakdown[];
  payments: RevenueBreakdown[];
  statuses: RevenueBreakdown[];
  methods: RevenueBreakdown[];
  products: RevenueProduct[];
  customers: RevenueCustomer[];
  anomalies: RevenueAnomaly[];
  aging: AgingBucket[];
  previousRows: RevenueOrder[];
}

const matchesFilters = (row: RevenueOrder, filters: RevenueFilters): boolean => {
  if (filters.brand !== "ALL" && row.brand !== filters.brand) return false;
  if (filters.payment !== "ALL" && row.order.payment !== filters.payment) return false;
  if (filters.status !== "ALL" && row.order.status !== filters.status) return false;
  if (filters.method !== "ALL" && (row.method || "UNKNOWN") !== filters.method) return false;
  const needle = filters.search.trim().toLowerCase();
  if (needle) {
    const haystack = [
      row.order.id,
      row.order.haravanId,
      row.customerName,
      row.customerCode,
      row.storeLabel,
      row.methodLabel,
      row.tracking,
      ...row.order.items.map((item) => `${item.sku} ${item.name}`),
    ].join(" ").toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
};

const sumBy = <T,>(items: T[], pick: (item: T) => number) => items.reduce((sum, item) => sum + pick(item), 0);

function buildDaily(rows: RevenueOrder[], range: RevenueRange): RevenueDaily[] {
  const live = rows.filter((row) => !row.isCancelled);
  const useMonth = range.days > 62;
  const buckets = new Map<string, RevenueDaily>();

  const cursor = new Date(range.startMs);
  const end = new Date(range.endMs);
  if (useMonth) cursor.setDate(1);
  while (cursor.getTime() <= end.getTime()) {
    const key = useMonth
      ? `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`
      : `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    buckets.set(key, {
      key,
      label: useMonth ? `${String(cursor.getMonth() + 1).padStart(2, "0")}/${String(cursor.getFullYear()).slice(2)}` : `${String(cursor.getDate()).padStart(2, "0")}/${String(cursor.getMonth() + 1).padStart(2, "0")}`,
      gross: 0,
      collected: 0,
      outstanding: 0,
      cod: 0,
      orders: 0,
    });
    if (useMonth) cursor.setMonth(cursor.getMonth() + 1);
    else cursor.setDate(cursor.getDate() + 1);
  }

  for (const row of live) {
    const key = useMonth ? row.monthKey : row.dayKey;
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.gross += row.total;
    bucket.collected += row.collected;
    bucket.outstanding += row.outstanding;
    bucket.cod += row.cod;
    bucket.orders += 1;
  }

  return Array.from(buckets.values());
}

function buildBreakdown(rows: RevenueOrder[], keyOf: (row: RevenueOrder) => string, labelOf: (key: string) => string): RevenueBreakdown[] {
  const map = new Map<string, RevenueBreakdown>();
  for (const row of rows) {
    if (row.isCancelled) continue;
    const key = keyOf(row) || "UNKNOWN";
    const current = map.get(key) ?? { key, label: labelOf(key), gross: 0, collected: 0, outstanding: 0, orders: 0 };
    current.gross += row.total;
    current.collected += row.collected;
    current.outstanding += row.outstanding;
    current.orders += 1;
    map.set(key, current);
  }
  return Array.from(map.values()).sort((a, b) => b.gross - a.gross);
}

const TONES = ["brand", "violet", "info", "ok", "warn", "danger"];

export function buildRevenueReport(
  orders: Order[],
  customers: Customer[],
  filters: RevenueFilters,
  now = Date.now(),
): RevenueReport {
  const range = resolveRange(filters, orders);
  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));
  const allRows = orders.map((order) => mapRevenueOrder(order, customerMap.get(order.customerId), now));

  const inRange = (row: RevenueOrder) => {
    const time = Date.parse(row.dateISO);
    return Number.isFinite(time) && time >= range.startMs && time <= range.endMs;
  };

  const rows = allRows.filter((row) => inRange(row) && matchesFilters(row, filters));
  const previousRange: RevenueRange = (() => {
    const length = Math.max(DAY, range.endMs - range.startMs + 1);
    const endMs = range.startMs - 1;
    const startMs = endMs - length + 1;
    return {
      startMs,
      endMs,
      days: Math.max(1, Math.round(length / DAY)),
      label: `${fmtDate(new Date(startMs).toISOString())} – ${fmtDate(new Date(endMs).toISOString())}`,
      fromISO: new Date(startMs).toISOString(),
      toISO: new Date(endMs).toISOString(),
    };
  })();
  const previousRows = allRows.filter((row) => {
    const time = Date.parse(row.dateISO);
    return Number.isFinite(time) && time >= previousRange.startMs && time <= previousRange.endMs && matchesFilters(row, filters);
  });

  const live = rows.filter((row) => !row.isCancelled);
  const cancelled = rows.filter((row) => row.isCancelled);
  const gross = sumBy(live, (row) => row.total);
  const collected = sumBy(live, (row) => row.collected);
  const outstanding = sumBy(live, (row) => row.outstanding);
  const refunded = sumBy(live, (row) => row.refunded);
  const codPending = sumBy(live.filter((row) => row.order.payment !== "PAID" && row.order.payment !== "REFUNDED"), (row) => row.cod);
  const discount = sumBy(live, (row) => row.discount);
  const shippingFee = sumBy(live, (row) => row.shippingFee);
  const shippingFeeActual = sumBy(live, (row) => row.shippingFeeActual);
  const shippingFeeGap = sumBy(live, (row) => row.shippingFeeGap);
  const tax = sumBy(live, (row) => row.tax);
  const goods = sumBy(live, (row) => row.goods);
  const previousGross = sumBy(previousRows.filter((row) => !row.isCancelled), (row) => row.total);
  const orderCount = live.length;

  const summary: RevenueSummary = {
    orders: orderCount,
    cancelledOrders: cancelled.length,
    gross,
    goods,
    netRevenue: gross - refunded,
    collected,
    outstanding,
    refunded,
    codPending,
    discount,
    shippingFee,
    shippingFeeActual,
    shippingFeeGap,
    tax,
    items: sumBy(live, (row) => row.itemQty),
    customers: new Set(live.map((row) => row.order.customerId)).size,
    aov: orderCount > 0 ? gross / orderCount : 0,
    collectRate: gross > 0 ? (collected / gross) * 100 : 0,
    discountRate: gross + discount > 0 ? (discount / (gross + discount)) * 100 : 0,
    codShare: gross > 0 ? (codPending / gross) * 100 : 0,
    cancelRate: rows.length > 0 ? (cancelled.length / rows.length) * 100 : 0,
    previousGross,
    grossDelta: previousGross > 0 ? ((gross - previousGross) / previousGross) * 100 : 0,
  };

  const products = new Map<string, RevenueProduct>();
  for (const row of live) {
    const lineSum = row.order.items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0), 0);
    const factor = lineSum > 0 ? row.goods / lineSum : 0;
    for (const item of row.order.items) {
      const key = item.sku || item.name;
      const current = products.get(key) ?? { sku: item.sku || "—", name: item.name, qty: 0, revenue: 0, orders: 0 };
      const qty = Number(item.qty) || 0;
      current.qty += qty;
      current.revenue += qty * (Number(item.price) || 0) * factor;
      current.orders += 1;
      products.set(key, current);
    }
  }

  const customerAgg = new Map<string, RevenueCustomer>();
  for (const row of live) {
    const key = row.order.customerId;
    const current = customerAgg.get(key) ?? {
      id: key,
      name: row.customerName,
      code: row.customerCode,
      revenue: 0,
      collected: 0,
      outstanding: 0,
      orders: 0,
    };
    current.revenue += row.total;
    current.collected += row.collected;
    current.outstanding += row.outstanding;
    current.orders += 1;
    customerAgg.set(key, current);
  }

  const aging: AgingBucket[] = [
    { key: "0-7", label: "0–7 ngày", amount: 0, orders: 0 },
    { key: "8-30", label: "8–30 ngày", amount: 0, orders: 0 },
    { key: "31-60", label: "31–60 ngày", amount: 0, orders: 0 },
    { key: "60+", label: "Trên 60 ngày", amount: 0, orders: 0 },
  ];
  for (const row of live) {
    if (row.outstanding <= 0) continue;
    const bucket = row.ageDays <= 7 ? aging[0] : row.ageDays <= 30 ? aging[1] : row.ageDays <= 60 ? aging[2] : aging[3];
    bucket.amount += row.outstanding;
    bucket.orders += 1;
  }

  const anomalies: RevenueAnomaly[] = [];
  for (const row of live) {
    if (row.outstanding > 0 && row.order.status === "FULFILLED") {
      anomalies.push({ id: `${row.order.id}-fulfilled-unpaid`, orderId: row.order.id, kind: "Giao rồi chưa thu", reason: `Đơn đã hoàn tất nhưng thanh toán ${statusMeta(row.order.payment).label.toLowerCase()}`, amount: row.outstanding, tone: "danger" });
    }
    if (row.cod > 0 && row.order.payment !== "PAID" && row.ageDays > 7) {
      anomalies.push({ id: `${row.order.id}-cod-age`, orderId: row.order.id, kind: "COD quá hạn", reason: `Đã ${row.ageDays} ngày chưa đối soát COD`, amount: row.cod, tone: "warn" });
    }
    if (row.order.payment === "PARTIAL") {
      anomalies.push({ id: `${row.order.id}-partial`, orderId: row.order.id, kind: "Thanh toán một phần", reason: "Haravan chưa trả số tiền còn lại, cần xác nhận thủ công", amount: row.total, tone: "warn" });
    }
    if (row.refunded > 0) {
      anomalies.push({ id: `${row.order.id}-refund`, orderId: row.order.id, kind: "Đã hoàn tiền", reason: "Cần đối chiếu chứng từ hoàn tiền với sao kê", amount: row.refunded, tone: "violet" });
    }
    if (row.total <= 0) {
      anomalies.push({ id: `${row.order.id}-zero`, orderId: row.order.id, kind: "Đơn 0₫", reason: "Kiểm tra giá bán, chiết khấu hoặc đơn huỷ", amount: 0, tone: "info" });
    }
    if (row.subtotal > 0 && row.discount > row.subtotal * 0.5) {
      anomalies.push({ id: `${row.order.id}-discount`, orderId: row.order.id, kind: "Chiết khấu cao", reason: `Giảm ${Math.round((row.discount / row.subtotal) * 100)}% tạm tính`, amount: row.discount, tone: "warn" });
    }
    if (!row.method && row.total > 0) {
      anomalies.push({ id: `${row.order.id}-method`, orderId: row.order.id, kind: "Thiếu phương thức", reason: "Haravan không trả phương thức thanh toán", amount: row.total, tone: "info" });
    }
  }

  const brands = buildBreakdown(rows, (row) => row.brand, (key) => brandLabel(key as Brand)).map((item, index) => ({
    ...item,
    tone: item.key === "BOIBOI" ? "violet" : "brand",
    label: item.label || `Thương hiệu ${index + 1}`,
  }));
  const payments = buildBreakdown(rows, (row) => row.order.payment, (key) => statusMeta(key).label).map((item, index) => ({ ...item, tone: TONES[index % TONES.length] }));
  const statuses = buildBreakdown(rows, (row) => row.order.status, (key) => statusMeta(key).label).map((item, index) => ({ ...item, tone: TONES[(index + 1) % TONES.length] }));
  const methods = buildBreakdown(rows, (row) => row.method || "UNKNOWN", (key) => methodLabelOf(key === "UNKNOWN" ? "" : key)).map((item, index) => ({ ...item, tone: TONES[(index + 2) % TONES.length] }));

  return {
    filters,
    range,
    rows,
    summary,
    daily: buildDaily(rows, range),
    brands,
    payments,
    statuses,
    methods,
    products: Array.from(products.values()).sort((a, b) => b.revenue - a.revenue),
    customers: Array.from(customerAgg.values()).sort((a, b) => b.revenue - a.revenue),
    anomalies: anomalies.slice(0, 80),
    aging,
    previousRows,
  };
}

/* ------------------------------------------------------------------ */
/*  Danh mục cột xuất báo cáo                                          */
/* ------------------------------------------------------------------ */

export type RevenueColumnKind = "text" | "money" | "num" | "date" | "status";

export interface RevenueColumn {
  key: string;
  label: string;
  group: "Đơn hàng" | "Doanh thu" | "Thanh toán" | "Giao hàng" | "Khách hàng";
  kind: RevenueColumnKind;
  align: "left" | "right";
  desc: string;
  core?: boolean;
  available: (report: RevenueReport) => boolean;
  raw: (row: RevenueOrder) => string | number;
}

const anyRow = (report: RevenueReport, pick: (row: RevenueOrder) => boolean) => report.rows.some(pick);
const anyLive = (report: RevenueReport, pick: (row: RevenueOrder) => boolean) => report.rows.some((row) => !row.isCancelled && pick(row));

export const REVENUE_COLUMNS: RevenueColumn[] = [
  { key: "code", label: "Mã đơn", group: "Đơn hàng", kind: "text", align: "left", desc: "Mã đơn hiển thị trên Haravan", core: true, available: () => true, raw: (row) => row.order.id },
  { key: "date", label: "Ngày tạo", group: "Đơn hàng", kind: "date", align: "left", desc: "Ngày đơn được tạo trên Haravan", core: true, available: () => true, raw: (row) => row.dateISO },
  { key: "brand", label: "Thương hiệu", group: "Đơn hàng", kind: "text", align: "left", desc: "Ụm Bò Milk hoặc Bối Bối", available: (report) => report.brands.length > 1, raw: (row) => row.brandLabel },
  { key: "store", label: "Cửa hàng", group: "Đơn hàng", kind: "text", align: "left", desc: "Tên cửa hàng Haravan", available: (report) => new Set(report.rows.map((row) => row.storeLabel).filter(Boolean)).size > 1, raw: (row) => row.storeLabel },
  { key: "source", label: "Nguồn đơn", group: "Đơn hàng", kind: "text", align: "left", desc: "source_name Haravan (POS, web, Facebook…)", available: (report) => anyRow(report, (row) => Boolean(row.source)), raw: (row) => row.source || "—" },
  { key: "status", label: "Trạng thái đơn", group: "Đơn hàng", kind: "status", align: "left", desc: "Trạng thái xử lý đơn", core: true, available: () => true, raw: (row) => row.order.status },
  { key: "confirmedAt", label: "Ngày xác nhận", group: "Đơn hàng", kind: "date", align: "left", desc: "confirmed_at Haravan", available: (report) => anyRow(report, (row) => Boolean(row.confirmedAt)), raw: (row) => row.confirmedAt || "—" },
  { key: "cancelledAt", label: "Ngày huỷ", group: "Đơn hàng", kind: "date", align: "left", desc: "cancelled_at Haravan", available: (report) => anyRow(report, (row) => Boolean(row.cancelledAt)), raw: (row) => row.cancelledAt || "—" },
  { key: "tags", label: "Thẻ đơn", group: "Đơn hàng", kind: "text", align: "left", desc: "Tags Haravan trên đơn", available: (report) => anyRow(report, (row) => Boolean(row.tags)), raw: (row) => row.tags || "—" },
  { key: "note", label: "Ghi chú đơn", group: "Đơn hàng", kind: "text", align: "left", desc: "Ghi chú khách/hệ thống trên đơn", available: (report) => anyRow(report, (row) => Boolean(row.note)), raw: (row) => row.note || "—" },
  { key: "customer", label: "Khách hàng", group: "Khách hàng", kind: "text", align: "left", desc: "Tên khách hàng trên đơn", available: (report) => report.customers.length > 0, raw: (row) => row.customerName },
  { key: "customerCode", label: "Mã khách", group: "Khách hàng", kind: "text", align: "left", desc: "Mã khách nội bộ/Haravan", available: (report) => report.customers.length > 0, raw: (row) => row.customerCode },
  { key: "customerTier", label: "Hạng khách", group: "Khách hàng", kind: "text", align: "left", desc: "Hạng thành viên theo chi tiêu Haravan", available: (report) => anyRow(report, (row) => Boolean(row.customerTier)), raw: (row) => row.customerTier || "—" },
  { key: "province", label: "Tỉnh/Thành", group: "Khách hàng", kind: "text", align: "left", desc: "Khu vực giao hàng trên đơn", available: (report) => anyRow(report, (row) => Boolean(row.province)), raw: (row) => row.province || "—" },
  { key: "items", label: "SL sản phẩm", group: "Đơn hàng", kind: "num", align: "right", desc: "Tổng số lượng sản phẩm trong đơn", available: () => true, raw: (row) => row.itemQty },
  { key: "subtotal", label: "Tạm tính", group: "Doanh thu", kind: "money", align: "right", desc: "Giá trị hàng trước giảm giá", available: (report) => anyLive(report, (row) => row.subtotal > 0), raw: (row) => row.subtotal },
  { key: "discount", label: "Giảm giá", group: "Doanh thu", kind: "money", align: "right", desc: "Tổng chiết khấu của đơn", available: (report) => anyLive(report, (row) => row.discount > 0), raw: (row) => row.discount },
  { key: "discountCode", label: "Mã giảm giá", group: "Doanh thu", kind: "text", align: "left", desc: "Mã khuyến mãi Haravan áp dụng", available: (report) => anyRow(report, (row) => Boolean(row.discountCode)), raw: (row) => row.discountCode || "—" },
  { key: "shippingFee", label: "Phí ship tạm tính", group: "Giao hàng", kind: "money", align: "right", desc: "Phí vận chuyển khách trả trên shipping_lines Haravan", available: (report) => anyLive(report, (row) => row.shippingFee > 0), raw: (row) => row.shippingFee },
  { key: "shippingFeeActual", label: "Phí ship chính thức", group: "Giao hàng", kind: "money", align: "right", desc: "Tổng real_shipping_fee hãng vận chuyển báo trên các kiện", available: (report) => anyLive(report, (row) => row.shippingFeeActual > 0), raw: (row) => row.shippingFeeActual },
  { key: "shippingFeeGap", label: "Chênh lệch phí ship", group: "Giao hàng", kind: "money", align: "right", desc: "Phí chính thức trừ phí tạm tính; dương là hãng thu cao hơn", available: (report) => anyLive(report, (row) => row.shippingFeeGap !== 0), raw: (row) => row.shippingFeeGap },
  { key: "shippingMethod", label: "Hình thức giao", group: "Giao hàng", kind: "text", align: "left", desc: "Tiêu đề shipping_lines Haravan", available: (report) => anyRow(report, (row) => Boolean(row.shippingMethod)), raw: (row) => row.shippingMethod || "—" },
  { key: "tax", label: "Thuế", group: "Doanh thu", kind: "money", align: "right", desc: "Thuế Haravan ghi nhận trên đơn", available: (report) => anyLive(report, (row) => row.tax > 0), raw: (row) => row.tax },
  { key: "total", label: "Tổng đơn", group: "Doanh thu", kind: "money", align: "right", desc: "Số tiền cuối cùng của đơn", core: true, available: () => true, raw: (row) => row.total },
  { key: "goods", label: "Doanh thu hàng hoá", group: "Doanh thu", kind: "money", align: "right", desc: "Tổng đơn trừ phí giao và thuế", available: () => true, raw: (row) => row.goods },
  { key: "payment", label: "Thanh toán", group: "Thanh toán", kind: "status", align: "left", desc: "Trạng thái thanh toán Haravan", core: true, available: () => true, raw: (row) => row.order.payment },
  { key: "method", label: "Phương thức", group: "Thanh toán", kind: "text", align: "left", desc: "COD, chuyển khoản, ví điện tử…", available: (report) => report.methods.length > 1 || anyRow(report, (row) => !row.method), raw: (row) => row.methodLabel },
  { key: "collected", label: "Đã thu", group: "Thanh toán", kind: "money", align: "right", desc: "Tiền thực thu của đơn đã thanh toán, đã trừ hoàn tiền", core: true, available: () => true, raw: (row) => row.collected },
  { key: "outstanding", label: "Còn phải thu", group: "Thanh toán", kind: "money", align: "right", desc: "Đơn chưa thanh toán hoặc thanh toán một phần", available: (report) => report.summary.outstanding > 0, raw: (row) => row.outstanding },
  { key: "cod", label: "COD", group: "Thanh toán", kind: "money", align: "right", desc: "Tiền thu hộ của đơn", available: (report) => anyLive(report, (row) => row.cod > 0), raw: (row) => row.cod },
  { key: "refunded", label: "Hoàn tiền", group: "Thanh toán", kind: "money", align: "right", desc: "Giá trị đơn đã hoàn tiền", available: (report) => report.summary.refunded > 0, raw: (row) => row.refunded },
  { key: "refundCount", label: "Số lần hoàn", group: "Thanh toán", kind: "num", align: "right", desc: "Số giao dịch hoàn tiền Haravan ghi nhận", available: (report) => anyLive(report, (row) => row.refundCount > 0), raw: (row) => row.refundCount },
  { key: "ageDays", label: "Số ngày chờ thu", group: "Thanh toán", kind: "num", align: "right", desc: "Tuổi công nợ tính từ ngày tạo đơn", available: (report) => report.summary.outstanding > 0, raw: (row) => row.ageDays },
  { key: "fulfillment", label: "Trạng thái giao", group: "Giao hàng", kind: "text", align: "left", desc: "Trạng thái fulfillment gốc của Haravan", available: (report) => anyRow(report, (row) => Boolean(row.order.fulfillmentStatus)), raw: (row) => row.order.fulfillmentStatus ?? "—" },
  { key: "carrier", label: "Đơn vị giao", group: "Giao hàng", kind: "text", align: "left", desc: "Đơn vị vận chuyển trên fulfillment", available: (report) => anyRow(report, (row) => Boolean(row.carrier)), raw: (row) => row.carrier || "—" },
  { key: "tracking", label: "Mã vận đơn", group: "Giao hàng", kind: "text", align: "left", desc: "Mã theo dõi của đơn vị giao", available: (report) => anyRow(report, (row) => Boolean(row.tracking)), raw: (row) => row.tracking || "—" },
  { key: "deliveredAt", label: "Ngày giao", group: "Giao hàng", kind: "date", align: "left", desc: "Ngày giao thành công từ fulfillment", available: (report) => anyRow(report, (row) => Boolean(row.deliveredAt)), raw: (row) => row.deliveredAt || "—" },
  { key: "fulfillmentCount", label: "Số kiện giao", group: "Giao hàng", kind: "num", align: "right", desc: "Số fulfillment Haravan đã tạo", available: (report) => anyRow(report, (row) => row.fulfillmentCount > 0), raw: (row) => row.fulfillmentCount },
];

export const columnByKey = new Map(REVENUE_COLUMNS.map((column) => [column.key, column]));

export function defaultColumnKeys(report: RevenueReport): string[] {
  const base = ["code", "date", "brand", "customer", "items", "total", "collected", "outstanding", "payment", "status"];
  return base.filter((key) => {
    const column = columnByKey.get(key);
    return column?.available(report);
  });
}

export function formatColumnValue(column: RevenueColumn, row: RevenueOrder): string {
  const value = column.raw(row);
  switch (column.kind) {
    case "money":
      return typeof value === "number" ? fmtVND(value) : String(value);
    case "num":
      return typeof value === "number" ? fmtNum(value) : String(value);
    case "date":
      return value && String(value) !== "—" ? fmtDate(String(value)) : "—";
    case "status":
      return statusMeta(String(value)).label;
    default:
      return String(value ?? "—") || "—";
  }
}

export function columnTotal(column: RevenueColumn, report: RevenueReport): number | null {
  if (column.kind !== "money" && column.kind !== "num") return null;
  if (column.key === "ageDays") return null;
  return report.rows.filter((row) => !row.isCancelled).reduce((sum, row) => sum + Number(column.raw(row) || 0), 0);
}

/* ------------------------------------------------------------------ */
/*  Trí tuệ thông minh: gợi ý cột & nhận định cho kế toán               */
/* ------------------------------------------------------------------ */

export interface SmartInsight {
  id: string;
  title: string;
  detail: string;
  tone: "ok" | "warn" | "danger" | "info" | "violet" | "brand";
}

export interface SmartSuggestion {
  key: string;
  label: string;
  reason: string;
  score: number;
}

export interface SmartAnalysis {
  headline: string;
  insights: SmartInsight[];
  suggestions: SmartSuggestion[];
  recommended: string[];
}

export interface CoverageInfo {
  loaded?: number;
  remote?: number;
  lastSync?: string;
}

export function smartAnalysis(report: RevenueReport, coverage: CoverageInfo = {}): SmartAnalysis {
  const { summary } = report;
  const insights: SmartInsight[] = [];

  if (summary.previousGross > 0) {
    const up = summary.grossDelta >= 0;
    insights.push({
      id: "trend",
      title: `Doanh thu ${up ? "tăng" : "giảm"} ${Math.abs(summary.grossDelta).toFixed(1)}% so với kỳ trước`,
      detail: `Kỳ này ${fmtVND(summary.gross)} · kỳ trước ${fmtVND(summary.previousGross)}.`,
      tone: up ? "ok" : "danger",
    });
  } else if (summary.gross > 0) {
    insights.push({
      id: "trend-base",
      title: `Doanh thu kỳ này ${fmtVND(summary.gross)}`,
      detail: "Chưa có kỳ trước tương ứng để so sánh; cần thêm dữ liệu lịch sử để tính tăng trưởng.",
      tone: "info",
    });
  }

  if (summary.gross > 0) {
    const rate = summary.collectRate;
    insights.push({
      id: "collect",
      title: `Đã thu ${rate.toFixed(1)}% doanh thu`,
      detail: `Còn ${fmtVND(summary.outstanding)} chưa thu, trong đó COD chờ đối soát ${fmtVND(summary.codPending)}.`,
      tone: rate >= 90 ? "ok" : rate >= 70 ? "warn" : "danger",
    });
  }

  if (summary.discount > 0) {
    insights.push({
      id: "discount",
      title: `Chiết khấu chiếm ${summary.discountRate.toFixed(1)}% giá trị hàng`,
      detail: `Tổng giảm giá ${fmtVND(summary.discount)}. ${summary.discountRate > 12 ? "Nên tách cột giảm giá để kiểm soát chính sách giá." : "Mức giảm đang trong tầm kiểm soát."}`,
      tone: summary.discountRate > 12 ? "warn" : "info",
    });
  }

  if (summary.refunded > 0) {
    insights.push({
      id: "refund",
      title: `Có ${fmtVND(summary.refunded)} hoàn tiền`,
      detail: `Doanh thu sau hoàn tiền còn ${fmtVND(summary.netRevenue)}. Cần đối chiếu chứng từ hoàn tiền với sao kê trước khi khoá kỳ.`,
      tone: "violet",
    });
  }

  if (summary.codPending > 0) {
    insights.push({
      id: "cod",
      title: `COD chờ thu ${fmtVND(summary.codPending)}`,
      detail: `Chiếm ${summary.codShare.toFixed(1)}% doanh thu. Đây là khoản dễ lệch nhất khi đối soát với đơn vị vận chuyển.`,
      tone: summary.codShare > 40 ? "warn" : "info",
    });
  }

  if (summary.cancelledOrders > 0) {
    insights.push({
      id: "cancel",
      title: `${summary.cancelledOrders} đơn huỷ (${summary.cancelRate.toFixed(1)}%)`,
      detail: `Giá trị huỷ không được ghi vào doanh thu. ${summary.cancelRate > 12 ? "Tỷ lệ huỷ cao, nên rà soát nguyên nhân." : "Tỷ lệ huỷ trong ngưỡng bình thường."}`,
      tone: summary.cancelRate > 12 ? "danger" : "warn",
    });
  }

  if (report.brands.length > 1) {
    const top = report.brands[0];
    const share = summary.gross > 0 ? (top.gross / summary.gross) * 100 : 0;
    insights.push({
      id: "brand",
      title: `${top.label} đóng góp ${share.toFixed(0)}% doanh thu`,
      detail: report.brands.map((brand) => `${brand.label}: ${fmtVND(brand.gross)}`).join(" · "),
      tone: "brand",
    });
  }

  if (report.products.length > 0 && summary.goods > 0) {
    const top = report.products[0];
    const share = (top.revenue / summary.goods) * 100;
    if (share > 35) {
      insights.push({
        id: "product",
        title: `Top sản phẩm chiếm ${share.toFixed(0)}% doanh thu hàng hoá`,
        detail: `${top.name} · ${fmtNum(top.qty)} sản phẩm · ${fmtVND(top.revenue)}.`,
        tone: "info",
      });
    }
  }

  if (coverage.remote && coverage.loaded && coverage.loaded < coverage.remote) {
    insights.push({
      id: "coverage",
      title: `Mới nạp ${fmtNum(coverage.loaded)}/${fmtNum(coverage.remote)} đơn trên Haravan`,
      detail: "Báo cáo chỉ phản ánh các đơn đã đồng bộ. Cần tăng giới hạn đồng bộ để chốt kỳ đầy đủ.",
      tone: "warn",
    });
  }

  const missingMethod = report.rows.filter((row) => !row.isCancelled && !row.method && row.total > 0).length;
  if (missingMethod > 0) {
    insights.push({
      id: "method-missing",
      title: `${missingMethod} đơn thiếu phương thức thanh toán`,
      detail: "Nên bổ sung cột phương thức để đối soát theo kênh thu tiền.",
      tone: "warn",
    });
  }

  const suggestionMap: Record<string, { reason: string; score: number }> = {
    code: { reason: "Khoá đối chiếu bắt buộc giữa sổ và Haravan", score: 100 },
    date: { reason: "Xác định kỳ kế toán của từng đơn", score: 99 },
    total: { reason: "Cột doanh thu gộp cốt lõi", score: 98 },
    payment: { reason: "Phân biệt doanh thu và tiền đã về", score: 97 },
    status: { reason: "Loại đơn huỷ khỏi doanh thu", score: 92 },
    collected: { reason: "Số tiền thực thu theo trạng thái Haravan", score: 91 },
    outstanding: { reason: `${fmtVND(summary.outstanding)} còn phải thu cần theo dõi`, score: 90 },
    cod: { reason: `${fmtVND(summary.codPending)} COD chờ đối soát`, score: 88 },
    method: { reason: "Đối soát theo kênh thu tiền (COD/chuyển khoản/ví)", score: 84 },
    discount: { reason: `Giảm giá ${fmtVND(summary.discount)} cần kiểm soát`, score: 78 },
    refunded: { reason: `${fmtVND(summary.refunded)} hoàn tiền cần chứng từ`, score: 76 },
    refundCount: { reason: "Đếm giao dịch hoàn tiền để đối chiếu sao kê", score: 74 },
    tax: { reason: `Thuế ${fmtVND(summary.tax)} phải khớp tờ khai`, score: 72 },
    shippingFee: { reason: `Phí giao ${fmtVND(summary.shippingFee)} cần tách khỏi doanh thu hàng`, score: 70 },
    goods: { reason: "Doanh thu thuần hàng hoá để tính lãi gộp", score: 69 },
    brand: { reason: "Tách báo cáo theo từng thương hiệu", score: 66 },
    store: { reason: "Đối chiếu theo từng cửa hàng Haravan", score: 62 },
    source: { reason: "Đối chiếu doanh thu theo kênh bán (POS/web/social)", score: 57 },
    confirmedAt: { reason: "Xác định thời điểm ghi nhận doanh thu", score: 55 },
    cancelledAt: { reason: "Kiểm tra thời điểm huỷ đơn", score: 47 },
    tags: { reason: "Lọc đơn theo nhãn vận hành", score: 45 },
    note: { reason: "Ghi chú đối soát của đơn", score: 40 },
    customer: { reason: "Đối chiếu công nợ theo khách", score: 60 },
    customerCode: { reason: "Khoá khách hàng ổn định khi xuất Excel", score: 58 },
    customerTier: { reason: "Phân tích doanh thu theo hạng khách", score: 52 },
    province: { reason: "Phân tích doanh thu theo khu vực giao", score: 49 },
    discountCode: { reason: "Kiểm soát hiệu quả mã khuyến mãi", score: 57 },
    shippingMethod: { reason: "Đối chiếu phí giao theo hình thức vận chuyển", score: 53 },
    deliveredAt: { reason: "Đối chiếu doanh thu với ngày giao thành công", score: 56 },
    fulfillmentCount: { reason: "Kiểm tra số kiện giao của đơn", score: 43 },
    items: { reason: "Đối chiếu số lượng với vận đơn", score: 56 },
    ageDays: { reason: "Phân tích tuổi công nợ", score: 54 },
    subtotal: { reason: "Kiểm tra giá gốc trước chiết khấu", score: 50 },
    fulfillment: { reason: "Đối chiếu trạng thái giao với doanh thu", score: 48 },
    carrier: { reason: "Tổng hợp COD theo đơn vị vận chuyển", score: 46 },
    tracking: { reason: "Tra cứu vận đơn khi có chênh lệch", score: 44 },
  };

  const suggestions: SmartSuggestion[] = REVENUE_COLUMNS
    .filter((column) => column.available(report))
    .map((column) => {
      const meta = suggestionMap[column.key];
      return {
        key: column.key,
        label: column.label,
        reason: meta?.reason ?? column.desc,
        score: meta?.score ?? (column.core ? 90 : 40),
      };
    })
    .sort((a, b) => b.score - a.score);

  const recommended = suggestions.filter((item) => item.score >= 58).slice(0, 10).map((item) => item.key);
  const headline = summary.gross > 0
    ? `${summary.orders} đơn · ${fmtVND(summary.gross)} doanh thu · ${summary.collectRate.toFixed(0)}% đã thu`
    : "Chưa có đơn trong kỳ đã chọn";

  return { headline, insights: insights.slice(0, 6), suggestions, recommended };
}
