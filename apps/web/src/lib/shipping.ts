/**
 * Chuẩn hóa dữ liệu vận chuyển Haravan cho M02 (chi tiết đơn) và M06 (cổng vận chuyển).
 *
 * Nguồn duy nhất là `fulfillments` của Haravan: hãng vận chuyển, mã vận đơn,
 * trạng thái hãng, COD, phí ship chính thức và các mốc thời gian.
 */
import type { Brand, Order, OrderFulfillment, ShipStatus } from "./types";

const hasAny = (value: string, ...needles: string[]) => needles.some((needle) => value.includes(needle));

/**
 * Trạng thái vận chuyển suy ra từ mã trạng thái hãng (`carrier_status_code`).
 *
 * Không dùng `fulfillment.status = success` để kết luận đã giao: đó là trạng thái
 * tạo kiện thành công, còn giao hay chưa do hãng vận chuyển báo.
 */
export function fulfillmentShipStatus(
  fulfillment: Pick<OrderFulfillment, "status" | "carrierStatusCode">,
): ShipStatus {
  const code = String(fulfillment.carrierStatusCode ?? "").trim().toLowerCase();
  const status = String(fulfillment.status ?? "").trim().toLowerCase();
  const signal = code || status;

  if (!signal) return "BOOKED";
  if (hasAny(signal, "cancel", "huỷ", "hủy")) return "CANCELLED";
  if (hasAny(signal, "returned", "return_to_sender", "returned_to_sender")) return "RETURNED";
  if (hasAny(signal, "waitingforreturn", "waiting_for_return", "waiting-return")) return "RETURN_REQUESTED";
  if (hasAny(signal, "returning", "return")) return "RETURNING";
  if (hasAny(signal, "notmeet", "not_meet", "failed", "fail", "khonggap", "không gặp")) return "FAILED_DELIVERY";
  if (code && hasAny(code, "delivered", "complete")) return "DELIVERED";
  if (hasAny(signal, "delivering", "delivery", "danggiao", "đang giao")) return "DELIVERING";
  if (hasAny(signal, "readytopick", "ready_to_pick", "ready-to-pick", "pickup_pending", "chờ lấy")) return "PICKUP_PENDING";
  if (hasAny(signal, "picked", "picking", "pickup", "pickedup")) return "PICKED_UP";
  if (hasAny(signal, "transit", "in_transit", "vanchuyen")) return "IN_TRANSIT";
  if (hasAny(signal, "pending")) return "BOOKED";
  if (status === "success" || status === "open") return "BOOKED";
  return "UNKNOWN";
}

/** Thứ tự ưu tiên khi một đơn có nhiều kiện ở nhiều trạng thái khác nhau. */
const STATUS_PRIORITY: ShipStatus[] = [
  "CANCELLED",
  "RETURNED",
  "RETURNING",
  "RETURN_REQUESTED",
  "FAILED_DELIVERY",
  "DELIVERED",
  "DELIVERING",
  "IN_TRANSIT",
  "PICKED_UP",
  "PICKUP_PENDING",
  "BOOKING_PENDING",
  "BOOKED",
  "NOT_BOOKED",
  "UNKNOWN",
];

/** Gộp trạng thái nhiều kiện: kiện bất thường/hoàn hàng luôn được ưu tiên hiển thị. */
export function combineShipStatus(statuses: ShipStatus[]): ShipStatus {
  for (const status of STATUS_PRIORITY) {
    if (statuses.includes(status)) return status;
  }
  return "UNKNOWN";
}

/** Danh mục nhà vận chuyển: tên hiển thị, trang theo dõi và mẫu link vận đơn. */
export interface CarrierProfile {
  key: string;
  name: string;
  /** Trang chủ hãng. */
  website: string;
  /** Trang tra cứu vận đơn khi không dựng được link trực tiếp. */
  trackingPage: string;
  hotline?: string;
  /** Từ khoá nhận diện từ `tracking_company` / `tracking_company_code`. */
  match: string[];
  /** Mẫu link tra cứu trực tiếp theo mã vận đơn. */
  buildTrackingUrl?: (code: string) => string;
}

const OTHER_CARRIER: CarrierProfile = {
  key: "other",
  name: "Giao nội bộ / Khác",
  website: "",
  trackingPage: "",
  match: [],
};

/**
 * Nhận diện hãng từ dữ liệu Haravan. Haravan trả tên kèm chi nhánh
 * (ví dụ `SPX Express - KEN STORE`) nên phải so khớp theo từ khoá.
 */
const CARRIER_DIRECTORY: CarrierProfile[] = [
  {
    key: "spx",
    name: "SPX Express",
    website: "https://spx.vn",
    trackingPage: "https://spx.vn",
    match: ["spx", "shopeeexpress", "shopee express"],
    buildTrackingUrl: (code) => `https://spx.vn/track?${encodeURIComponent(code)}`,
  },
  {
    key: "ghn",
    name: "GHN",
    website: "https://ghn.vn",
    trackingPage: "https://donhang.ghn.vn",
    match: ["ghn", "giaohangnhanh", "giao hàng nhanh"],
    buildTrackingUrl: (code) => `https://donhang.ghn.vn/?order_code=${encodeURIComponent(code)}`,
  },
  {
    key: "ghtk",
    name: "GHTK",
    website: "https://ghtk.vn",
    trackingPage: "https://i.ghtk.vn",
    match: ["ghtk", "giaohangtietkiem", "giao hàng tiết kiệm"],
    buildTrackingUrl: (code) => `https://i.ghtk.vn/${encodeURIComponent(code)}`,
  },
  {
    key: "viettelpost",
    name: "Viettel Post",
    website: "https://viettelpost.com.vn",
    trackingPage: "https://viettelpost.com.vn/tra-cuu-hanh-trinh-don",
    hotline: "1900 8095",
    match: ["viettelpost", "viettel post", "viettel"],
  },
  {
    key: "jnt",
    name: "J&T Express",
    website: "https://jtexpress.vn",
    trackingPage: "https://jtexpress.vn/tracking",
    hotline: "1900 1088",
    match: ["j&t", "jnt", "jtexpress", "j&t express"],
  },
  {
    key: "ninjavan",
    name: "Ninja Van",
    website: "https://www.ninjavan.co/vi-vn",
    trackingPage: "https://www.ninjavan.co/vi-vn/tracking",
    match: ["ninjavan", "ninja van", "ninja"],
  },
  {
    key: "best",
    name: "Best Express",
    website: "https://bestexpress.vn",
    trackingPage: "https://bestexpress.vn/tra-cuu-don-hang",
    match: ["bestexpress", "best express"],
  },
  {
    key: "ahamove",
    name: "Ahamove",
    website: "https://ahamove.com",
    trackingPage: "https://ahamove.com",
    match: ["ahamove"],
  },
  {
    key: "grab",
    name: "GrabExpress",
    website: "https://www.grab.com/vn/express/",
    trackingPage: "https://www.grab.com/vn/express/",
    match: ["grab"],
  },
];

/** Hồ sơ hãng vận chuyển từ tên/mã Haravan. */
export function carrierProfile(carrier: string, carrierCode?: string): CarrierProfile {
  const haystack = `${carrier} ${carrierCode ?? ""}`.trim().toLowerCase();
  if (!haystack) return OTHER_CARRIER;
  return CARRIER_DIRECTORY.find((profile) => profile.match.some((needle) => haystack.includes(needle)))
    ?? { ...OTHER_CARRIER, name: carrier.trim() || OTHER_CARRIER.name };
}

/**
 * Link theo dõi vận đơn: ưu tiên `tracking_url` Haravan trả, sau đó dựng link
 * từ hãng nếu biết mẫu, cuối cùng là trang tra cứu của hãng.
 */
export function fulfillmentTrackingUrl(
  fulfillment: Pick<OrderFulfillment, "carrier" | "carrierCode" | "trackingNumber" | "trackingUrl">,
): string {
  if (fulfillment.trackingUrl) return fulfillment.trackingUrl;
  const profile = carrierProfile(fulfillment.carrier, fulfillment.carrierCode);
  if (fulfillment.trackingNumber && profile.buildTrackingUrl) {
    return profile.buildTrackingUrl(fulfillment.trackingNumber);
  }
  return profile.trackingPage;
}

/** Nhãn kênh dự phòng khi Haravan chưa trả tên cửa hàng. */
export function channelLabelOf(order: Pick<Order, "brand" | "storeLabel">): string {
  return order.storeLabel?.trim() || (order.brand === "UMBO" ? "Ụm Bò Milk" : "Bối Bối");
}

/** Khoá kênh: lấy từ `haravanId` dạng `umbo:12345`. */
export function channelKeyOf(order: Pick<Order, "haravanId" | "brand" | "storeLabel">): string {
  return order.haravanId?.split(":")[0] || order.storeLabel?.trim() || order.brand;
}

/** Một dòng vận đơn phẳng dùng cho bảng M06. */
export interface ShipmentRow {
  id: string;
  orderId: string;
  haravanId: string;
  brand: Brand;
  storeLabel: string;
  /** Khoá kênh Haravan (`umbo`, `boi`…). */
  channelKey: string;
  /** Tên kênh hiển thị. */
  channelLabel: string;
  customerName: string;
  phone: string;
  address: string;
  createdAt: string;
  deliveredAt?: string;
  status: ShipStatus;
  carrier: string;
  carrierCode: string;
  service: string;
  trackingNumber: string;
  trackingUrl: string;
  /** Link theo dõi đã chuẩn hoá (Haravan hoặc hãng). */
  trackingLink: string;
  carrierStatus: string;
  carrierStatusCode: string;
  /** Trang chủ hãng vận chuyển. */
  carrierWebsite: string;
  /** Trang tra cứu vận đơn của hãng. */
  carrierTrackingPage: string;
  codAmount: number;
  codStatus: string;
  /** Phí ship chính thức của kiện (real_shipping_fee). */
  shippingFee: number;
  /** Phí ship tạm tính của đơn (shipping_lines) — dùng đối chiếu. */
  estimatedFee: number;
  location: string;
  weight: number;
  itemQty: number;
  orderTotal: number;
  fulfillment: OrderFulfillment;
  order: Order;
}

/** Trải toàn bộ đơn thành các kiện giao để hiển thị ở cổng vận chuyển. */
export function buildShipmentRows(orders: Order[]): ShipmentRow[] {
  const rows: ShipmentRow[] = [];
  for (const order of orders) {
    const fulfillments = order.fulfillments ?? [];
    for (const fulfillment of fulfillments) {
      const profile = carrierProfile(fulfillment.carrier, fulfillment.carrierCode);
      rows.push({
        id: `${order.id}::${fulfillment.id}`,
        orderId: order.id,
        haravanId: order.haravanId,
        brand: order.brand,
        storeLabel: order.storeLabel ?? "",
        channelKey: channelKeyOf(order),
        channelLabel: channelLabelOf(order),
        customerName: order.address?.name || fulfillment.recipientName || "Khách lẻ",
        phone: order.address?.phone || fulfillment.recipientPhone || "",
        address: order.address?.full || fulfillment.address || "",
        createdAt: fulfillment.createdAt ?? order.createdAt,
        deliveredAt: fulfillment.deliveredAt,
        status: fulfillmentShipStatus(fulfillment),
        carrier: fulfillment.carrier,
        carrierCode: fulfillment.carrierCode,
        service: fulfillment.service,
        trackingNumber: fulfillment.trackingNumber,
        trackingUrl: fulfillment.trackingUrl,
        trackingLink: fulfillmentTrackingUrl(fulfillment),
        carrierStatus: fulfillment.carrierStatus,
        carrierStatusCode: fulfillment.carrierStatusCode,
        carrierWebsite: profile.website,
        carrierTrackingPage: profile.trackingPage,
        codAmount: fulfillment.codAmount,
        codStatus: fulfillment.codStatus,
        shippingFee: fulfillment.shippingFee,
        estimatedFee: order.shippingFeeEstimated ?? order.shippingFee ?? 0,
        location: fulfillment.location,
        weight: fulfillment.weight,
        itemQty: fulfillment.itemQty,
        orderTotal: order.total,
        fulfillment,
        order,
      });
    }
  }
  return rows;
}

/** Hiển thị khối lượng: dưới 1 kg dùng gram, từ 1 kg dùng kg. */
export function formatWeight(grams: number): string {
  if (!Number.isFinite(grams) || grams <= 0) return "—";
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${Number.isInteger(kg) ? kg : kg.toFixed(2).replace(/0$/, "")} kg`;
  }
  return `${Math.round(grams)} g`;
}

/** Kích thước kiện (cm), bỏ qua cạnh chưa khai báo. */
export function formatDimensions(length: number, width: number, height: number): string {
  const dims = [length, width, height].filter((value) => Number.isFinite(value) && value > 0);
  if (dims.length === 0) return "—";
  return `${dims.map((value) => Math.round(value)).join(" × ")} cm`;
}

export type ShippingEventSource = "haravan" | "carrier";

export interface FulfillmentMilestone {
  at: string;
  title: string;
  detail: string;
  tone: string;
  /** Bên phát sinh sự kiện: Haravan hay hãng vận chuyển. */
  source: ShippingEventSource;
  sourceLabel: string;
  rawStatus?: string;
  rawStatusCode?: string;
  location?: string;
  trackingNumber?: string;
  codAmount?: number;
  shippingFee?: number;
}

/**
 * Các mốc vận chuyển lấy đúng trường ngày của Haravan.
 *
 * Mỗi mốc ghi rõ nguồn: `haravan` khi Haravan tạo kiện/ghi nhận đối soát,
 * `carrier` khi hãng báo trạng thái. Không suy diễn thêm mốc không có dữ liệu.
 */
export function fulfillmentTimeline(fulfillment: OrderFulfillment): FulfillmentMilestone[] {
  const carrier = fulfillment.carrier || "Hãng vận chuyển";
  const carrierLabel = carrierProfile(fulfillment.carrier, fulfillment.carrierCode).name || carrier;
  const tracking = fulfillment.trackingNumber || undefined;
  const location = fulfillment.location || undefined;
  const codAmount = fulfillment.codAmount > 0 ? fulfillment.codAmount : undefined;
  const created = fulfillment.createdAt ? Date.parse(fulfillment.createdAt) : NaN;
  const ready = fulfillment.readyToPickAt ? Date.parse(fulfillment.readyToPickAt) : NaN;
  // Haravan thường ghi ready_to_pick_date trùng lúc tạo kiện: bỏ mốc lặp.
  const showReady = Boolean(fulfillment.readyToPickAt) && !(Number.isFinite(created) && Number.isFinite(ready) && Math.abs(ready - created) < 60_000);

  const items: (Omit<FulfillmentMilestone, "at"> & { at?: string })[] = [
    {
      at: fulfillment.createdAt,
      title: "Haravan tạo kiện giao",
      detail: [carrier, fulfillment.service, tracking, location].filter(Boolean).join(" · "),
      tone: "info",
      source: "haravan",
      sourceLabel: "Haravan",
      trackingNumber: tracking,
      location,
      shippingFee: fulfillment.shippingFee,
      codAmount,
    },
    ...(showReady ? [{
      at: fulfillment.readyToPickAt,
      title: "Hãng nhận yêu cầu lấy hàng",
      detail: `${carrier} đã nhận yêu cầu lấy kiện`,
      tone: "info",
      source: "carrier" as const,
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
    }] : []),
    {
      at: fulfillment.pickedUpAt,
      title: "Hãng đã lấy hàng",
      detail: `${carrier} đã lấy kiện${location ? ` tại ${location}` : ""}`,
      tone: "brand",
      source: "carrier",
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
      location,
    },
    {
      at: fulfillment.deliveringAt,
      title: "Đang giao hàng",
      detail: `${carrier} đang giao kiện đến người nhận`,
      tone: "brand",
      source: "carrier",
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
    },
    {
      at: fulfillment.deliveredAt,
      title: "Giao thành công",
      detail: `${carrier} đã giao cho người nhận`,
      tone: "ok",
      source: "carrier",
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
      codAmount,
    },
    {
      at: fulfillment.failedAt,
      title: "Giao không gặp khách",
      detail: `${carrier} báo giao không thành công${location ? ` tại ${location}` : ""}`,
      tone: "danger",
      source: "carrier",
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
      location,
    },
    {
      at: fulfillment.returnAt,
      title: "Hoàn hàng",
      detail: `${carrier} đang hoàn kiện về người gửi`,
      tone: "warn",
      source: "carrier",
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
    },
    {
      at: fulfillment.cancelledAt,
      title: "Hủy vận đơn",
      detail: `${carrier} đã huỷ vận đơn`,
      tone: "danger",
      source: "carrier",
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
    },
    ...(codAmount ? [{
      at: fulfillment.codPaidAt,
      title: "Hãng đã thu COD",
      detail: `${carrier} báo đã thu hộ từ khách${fulfillment.codStatus ? ` · đối soát: ${fulfillment.codStatus}` : ""}`,
      tone: "ok",
      source: "carrier" as const,
      sourceLabel: carrierLabel,
      trackingNumber: tracking,
      codAmount,
    }] : []),
    ...(codAmount ? [{
      at: fulfillment.codReceiptAt,
      title: "Haravan ghi nhận đã nhận COD",
      detail: "Đối soát thu hộ giữa hãng vận chuyển và Haravan",
      tone: "ok",
      source: "haravan" as const,
      sourceLabel: "Haravan",
      trackingNumber: tracking,
      codAmount,
    }] : []),
  ];
  return items
    .filter((item): item is FulfillmentMilestone => Boolean(item.at))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Chênh lệch phí chính thức so với phí tạm tính (null khi chưa có phí chính thức). */
export function shippingFeeGap(estimated?: number, actual?: number): number | null {
  if (actual === undefined || actual === null) return null;
  return actual - (estimated ?? 0);
}
