/**
 * Cầu nối dữ liệu Haravan (chỉ đọc), hỗ trợ nhiều cửa hàng.
 *
 * Trình duyệt không gọi trực tiếp apis.haravan.com và không bao giờ thấy token.
 * Mọi request đi qua proxy cùng nguồn `/api/haravan/{store}/*` (xem `vite.haravan.ts`).
 */
import type {
  Brand, Customer, Order, OrderAddress, OrderFulfillment, OrderItem, OrderStatus, OrderShippingLine, PayStatus, ShipStatus,
} from "./types";
import { combineShipStatus, fulfillmentShipStatus } from "./shipping";

const BASE = "/api/haravan";

export class HaravanError extends Error {
  status: number;
  hint?: string;
  storeKey?: string;
  constructor(message: string, status: number, hint?: string, storeKey?: string) {
    super(message);
    this.name = "HaravanError";
    this.status = status;
    this.hint = hint;
    this.storeKey = storeKey;
  }
}

export interface HaravanStoreHealth {
  key: string;
  label: string;
  domain: string | null;
  configured: boolean;
  tokenFingerprint: string | null;
  webhookConfigured?: boolean;
  webhookUrl?: string | null;
  webhookHits?: number;
  pollHits?: number;
  lastWebhookAt?: string | null;
  lastEventAt?: string | null;
}

export interface HaravanHealth {
  configured: boolean;
  apiBase: string;
  writeEnabled: boolean;
  publicUrl?: string | null;
  stores: HaravanStoreHealth[];
  realtime?: HaravanRealtimeInfo;
  /** Tương thích cũ: cửa hàng đầu tiên. */
  shopDomain: string | null;
  tokenFingerprint: string | null;
  checkedAt: string;
}

export interface HaravanRealtimeInfo {
  pollMs: number;
  webhook: boolean;
  eventCount: number;
  lastEventAt: string | null;
  lastPollAt: string | null;
  subscribers: number;
}

export interface HaravanRealtimeState {
  state: "off" | "connecting" | "live" | "polling";
  transport: "sse" | "poll";
  events: number;
  lastEventAt?: string;
  source?: "webhook" | "poll";
  pollMs?: number;
}

export interface HaravanLiveEvent {
  type: "order";
  store: string;
  storeLabel: string;
  topic: string;
  order: HaravanOrder;
  at: string;
  source: "webhook" | "poll";
}

export interface HaravanLiveHello {
  type: "hello";
  pollMs: number;
  webhook: boolean;
  publicUrl?: string | null;
  stores: { key: string; label: string; webhookConfigured: boolean; webhookUrl?: string | null }[];
  lastEventAt: string | null;
  now: string;
}

export interface HaravanLiveTick {
  orderId: string;
  store: string;
  storeLabel: string;
  topic: string;
  at: string;
  source: "webhook" | "poll";
}

export interface HaravanLineItem {
  id?: number;
  sku?: string | null;
  title?: string;
  name?: string;
  quantity?: number;
  price?: number | string;
  product_id?: number;
  variant_id?: number;
  variant_title?: string | null;
  image?: { src?: string | null } | null;
}

export interface HaravanAddress {
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  address1?: string | null;
  address2?: string | null;
  ward?: string | null;
  district?: string | null;
  province?: string | null;
  city?: string | null;
  country?: string | null;
}

export interface HaravanCustomerRef {
  id?: number;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  orders_count?: number;
  total_spent?: number | string;
  last_order_date?: string | null;
  accepts_marketing?: boolean;
  created_at?: string;
  default_address?: HaravanAddress | null;
}

export interface HaravanFulfillment {
  id?: number;
  status?: string | null;
  tracking_company?: string | null;
  tracking_company_code?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  tracking_numbers?: string[] | null;
  tracking_urls?: string[] | null;
  carrier_status_name?: string | null;
  carrier_status_code?: string | null;
  carrier_cod_status_name?: string | null;
  carrier_cod_status_code?: string | null;
  carrier_service_package_name?: string | null;
  carrier_service_code?: string | null;
  created_at?: string;
  updated_at?: string | null;
  ready_to_pick_date?: string | null;
  picking_date?: string | null;
  delivering_date?: string | null;
  delivered_date?: string | null;
  return_date?: string | null;
  not_meet_customer_date?: string | null;
  cancel_date?: string | null;
  cod_paid_date?: string | null;
  cod_receipt_date?: string | null;
  cod_amount?: number | string;
  real_shipping_fee?: number | string;
  location_name?: string | null;
  note?: string | null;
  shipping_notes?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  shipping_address?: string | null;
  shipping_phone?: string | null;
  address?: string | null;
  ward?: string | null;
  district?: string | null;
  province?: string | null;
  country?: string | null;
  zip_code?: string | null;
  total_weight?: number | string;
  package_length?: number | string;
  package_width?: number | string;
  package_height?: number | string;
  is_insurance?: boolean | null;
  insurance_price?: number | string;
  is_open_box?: boolean | null;
  is_drop_off?: boolean | null;
  sort_code?: string | null;
  line_items?: { quantity?: number }[] | null;
}

export interface HaravanOrder {
  id: number;
  name?: string;
  order_number?: string;
  created_at?: string;
  updated_at?: string;
  cancelled_at?: string | null;
  closed_at?: string | null;
  confirmed_at?: string | null;
  financial_status?: string;
  fulfillment_status?: string | null;
  cancelled_status?: string;
  closed_status?: string;
  confirmed_status?: string;
  total_price?: number | string;
  subtotal_price?: number | string;
  total_discounts?: number | string;
  total_tax?: number | string;
  total_weight?: number | string;
  gateway?: string | null;
  gateway_code?: string | null;
  note?: string | null;
  tags?: string | null;
  email?: string | null;
  source_name?: string | null;
  /** Chi nhánh/cửa hàng nơi đơn được xử lý. */
  location_id?: number | null;
  location_name?: string | null;
  assigned_location_id?: number | null;
  assigned_location_name?: string | null;
  /** ID người dùng Haravan (POS) đã tạo/xử lý đơn. */
  user_id?: number | string | null;
  confirm_user?: number | string | null;
  line_items?: HaravanLineItem[];
  shipping_lines?: {
    code?: string | null;
    price?: number | string;
    title?: string | null;
    source?: string | null;
  }[];
  discount_codes?: { code?: string | null; amount?: number | string; type?: string | null }[];
  customer?: HaravanCustomerRef | null;
  shipping_address?: HaravanAddress | null;
  billing_address?: HaravanAddress | null;
  fulfillments?: HaravanFulfillment[];
  refunds?: { id?: number; amount?: number | string; created_at?: string | null }[];
}

export interface HaravanUser {
  id?: number;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
}

export interface HaravanProductImage {
  id?: number;
  src?: string | null;
  alt?: string | null;
  position?: number;
  width?: number;
  height?: number;
}

export interface HaravanProductOption {
  id?: number;
  name?: string | null;
  position?: number;
  values?: string[];
}

export interface HaravanProductVariant {
  id?: number;
  title?: string | null;
  sku?: string | null;
  barcode?: string | null;
  price?: number | string;
  compare_at_price?: number | string | null;
  inventory_quantity?: number;
  inventory_management?: string | null;
  inventory_policy?: string | null;
  option1?: string | null;
  option2?: string | null;
  option3?: string | null;
  weight?: number;
  weight_unit?: string | null;
  grams?: number;
  position?: number;
  requires_shipping?: boolean;
  taxable?: boolean;
}

export interface HaravanProduct {
  id: number;
  title?: string;
  body_html?: string | null;
  body_plain?: string | null;
  handle?: string;
  vendor?: string;
  product_type?: string;
  tags?: string | string[] | null;
  created_at?: string;
  updated_at?: string;
  published_at?: string | null;
  published_scope?: string | null;
  template_suffix?: string | null;
  only_hide_from_list?: boolean | null;
  not_allow_promotion?: boolean | null;
  options?: HaravanProductOption[];
  images?: HaravanProductImage[];
  image?: HaravanProductImage | null;
  variants?: HaravanProductVariant[];
}

/** Một biến thể đã chuẩn hóa, đủ để hiển thị và đối chiếu với dòng hàng của đơn. */
export interface HaravanProductVariantSummary {
  id: string;
  title: string;
  sku: string;
  barcode: string;
  price: number;
  compareAtPrice: number;
  inventory: number;
  inventoryManagement: string;
  inventoryPolicy: string;
  weight: number;
  weightUnit: string;
  options: string[];
}

/** Toàn bộ thông tin sản phẩm đọc từ Haravan (không suy diễn thêm). */
export interface HaravanProductSummary {
  id: string;
  name: string;
  sku: string;
  price: number;
  priceMax: number;
  compareAtPrice: number;
  inventory: number;
  storeKey: string;
  storeLabel: string;
  handle: string;
  vendor: string;
  productType: string;
  tags: string[];
  description: string;
  imageUrl: string;
  images: string[];
  options: { name: string; values: string[] }[];
  variants: HaravanProductVariantSummary[];
  variantCount: number;
  inStock: boolean;
  /** Haravan có bật theo dõi tồn kho cho sản phẩm này không. */
  inventoryTracked: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  url: string;
}

export interface HaravanStoreState {
  key: string;
  label: string;
  domain?: string;
  status: "CONNECTED" | "ERROR" | "PENDING";
  orderCount: number;
  remoteOrderCount?: number;
  customerCount: number;
  productCount: number;
  latencyMs?: number;
  rateLimit?: string;
  tokenFingerprint?: string;
  webhookConfigured?: boolean;
  webhookUrl?: string;
  webhookHits?: number;
  pollHits?: number;
  lastWebhookAt?: string;
  lastSyncAt?: string;
  error?: string;
  hint?: string;
}

export interface HaravanState {
  configured: boolean;
  status: "DISCONNECTED" | "CHECKING" | "SYNCING" | "CONNECTED" | "ERROR";
  stores: HaravanStoreState[];
  shopDomain?: string;
  apiBase?: string;
  publicUrl?: string;
  writeEnabled: boolean;
  tokenFingerprint?: string;
  lastSyncAt?: string;
  lastCheckedAt?: string;
  error?: string;
  hint?: string;
  orderCount: number;
  remoteOrderCount?: number;
  productCount: number;
  customerCount: number;
  latencyMs?: number;
  rateLimit?: string;
  productSample: HaravanProductSummary[];
  realtime: HaravanRealtimeState;
  recentEvents: HaravanLiveTick[];
}

export const initialHaravanState: HaravanState = {
  configured: false,
  status: "DISCONNECTED",
  stores: [],
  writeEnabled: false,
  orderCount: 0,
  productCount: 0,
  customerCount: 0,
  productSample: [],
  realtime: { state: "off", transport: "poll", events: 0 },
  recentEvents: [],
};

export interface HaravanStoreSync {
  key: string;
  label: string;
  domain?: string;
  tokenFingerprint?: string;
  webhookConfigured?: boolean;
  webhookUrl?: string;
  webhookHits?: number;
  pollHits?: number;
  lastWebhookAt?: string;
  status: "CONNECTED" | "ERROR";
  orderCount: number;
  remoteOrderCount?: number;
  customerCount: number;
  productCount: number;
  latencyMs: number;
  rateLimit?: string;
  lastSyncAt?: string;
  error?: string;
  hint?: string;
}

export interface HaravanSyncResult {
  health: HaravanHealth;
  orders: Order[];
  customers: Customer[];
  stores: HaravanStoreSync[];
  failures: { key: string; label: string; error: string; hint?: string }[];
  remoteOrderCount?: number;
  productCount: number;
  productSample: HaravanProductSummary[];
  latencyMs: number;
  rateLimit?: string;
  syncedAt: string;
}

const num = (value: unknown): number => {
  const parsed = typeof value === "string" ? Number(value.replace(/[^0-9.-]/g, "")) : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const iso = (value: unknown, fallback = new Date().toISOString()): string => {
  if (typeof value !== "string" || !value) return fallback;
  const time = Date.parse(value);
  return Number.isNaN(time) ? fallback : new Date(time).toISOString();
};

/** Chuỗi sạch từ dữ liệu Haravan; `undefined` khi rỗng. */
const text = (value: unknown): string => String(value ?? "").trim();

/** Mốc thời gian tuỳ chọn: chỉ trả ISO khi Haravan có giá trị hợp lệ. */
const isoOrUndefined = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
};

function storeCode(key: string): string {
  if (key === "umbo") return "Ụm Bò";
  if (key === "boi") return "Bối Bối";
  return key.toUpperCase();
}

async function request<T>(path: string, storeKey?: string): Promise<{ data: T; latencyMs: number; rateLimit?: string }> {
  const prefix = storeKey ? `/${encodeURIComponent(storeKey)}` : "";
  let response: Response;
  try {
    response = await fetch(`${BASE}${prefix}${path}`, { headers: { Accept: "application/json" } });
  } catch {
    throw new HaravanError(
      "Không kết nối được máy chủ proxy Haravan",
      0,
      "Kiểm tra máy chủ phát triển còn chạy không, rồi thử lại.",
      storeKey,
    );
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try { body = JSON.parse(text); } catch { body = text; }
  }

  if (!response.ok) {
    const record = body as Record<string, unknown> | null;
    const message = typeof record?.error === "string"
      ? record.error
      : `Haravan trả về HTTP ${response.status}`;
    throw new HaravanError(
      message,
      response.status,
      typeof record?.hint === "string" ? record.hint : undefined,
      storeKey,
    );
  }

  return {
    data: body as T,
    latencyMs: num(response.headers.get("x-haravan-latency")),
    rateLimit: response.headers.get("x-haravan-rate-limit") ?? undefined,
  };
}

export async function haravanHealth(): Promise<HaravanHealth> {
  const { data } = await request<HaravanHealth>("/health");
  return data;
}

/* ------------------------------------------------------------------ */
/*  Kho & phiếu điều chuyển (chỉ dùng cho M30)                         */
/* ------------------------------------------------------------------ */

export interface HaravanLocation {
  id: number | string;
  name: string;
  address1?: string | null;
  city?: string | null;
  province?: string | null;
  active?: boolean;
  [key: string]: unknown;
}

export interface HaravanTransferLine {
  product_id?: number | string;
  product_variant_id?: number | string;
  variant_id?: number | string;
  quantity?: number | string;
  sku?: string | null;
  [key: string]: unknown;
}

export interface HaravanTransfer {
  id?: number | string;
  transfer_number?: string;
  from_loc_id?: number | string;
  to_loc_id?: number | string;
  note?: string;
  total?: number;
  line_items?: HaravanTransferLine[];
  [key: string]: unknown;
}

async function parseUpstream<T>(response: Response, storeKey?: string): Promise<T> {
  const raw = await response.text();
  let body: unknown = null;
  if (raw) {
    try { body = JSON.parse(raw); } catch { body = raw; }
  }
  if (!response.ok) {
    const record = body as Record<string, unknown> | null;
    const message = typeof record?.error === "string"
      ? record.error
      : typeof record?.errors === "string"
        ? record.errors
        : `Haravan trả về HTTP ${response.status}`;
    throw new HaravanError(
      message,
      response.status,
      typeof record?.hint === "string" ? record.hint : undefined,
      storeKey,
    );
  }
  return body as T;
}

export async function haravanPost<T>(path: string, body: unknown, storeKey?: string): Promise<T> {
  const prefix = storeKey ? `/${encodeURIComponent(storeKey)}` : "";
  let response: Response;
  try {
    response = await fetch(`${BASE}${prefix}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new HaravanError(
      "Không kết nối được máy chủ proxy Haravan",
      0,
      "Kiểm tra máy chủ phát triển còn chạy không, rồi thử lại.",
      storeKey,
    );
  }
  return parseUpstream<T>(response, storeKey);
}

export async function fetchHaravanLocations(storeKey: string): Promise<HaravanLocation[]> {
  const { data } = await request<{ locations?: HaravanLocation[] }>("/locations.json?limit=250", storeKey);
  return Array.isArray(data.locations) ? data.locations : [];
}

export async function fetchHaravanTransfer(storeKey: string, id: string | number): Promise<HaravanTransfer | null> {
  const encoded = encodeURIComponent(String(id));
  const paths = [
    `/inventorytransfer/detail/${encoded}.json`,
    `/inventories/transfer/${encoded}.json`,
  ];
  for (const path of paths) {
    try {
      const { data } = await request<{ transfer?: HaravanTransfer; inventorytransfer?: HaravanTransfer } | HaravanTransfer>(path, storeKey);
      const record = data as { transfer?: HaravanTransfer; inventorytransfer?: HaravanTransfer };
      const transfer = record?.transfer ?? record?.inventorytransfer ?? (data as HaravanTransfer);
      if (transfer && typeof transfer === "object") return transfer;
    } catch {
      /* thử đường dẫn kế tiếp */
    }
  }
  return null;
}

/**
 * Đọc danh sách phiếu điều chuyển gần đây để chống trùng.
 * Trả mảng rỗng khi Haravan không hỗ trợ lọc — người gọi tự cảnh báo.
 */
export async function findHaravanTransfers(
  storeKey: string,
  toLocationId: string,
  limit = 50,
): Promise<HaravanTransfer[]> {
  const params = new URLSearchParams({
    to_location_id: toLocationId,
    limit: String(Math.min(Math.max(limit, 1), 250)),
  });
  const { data } = await request<{ transfers?: HaravanTransfer[] }>(
    `/inventories/transfers.json?${params.toString()}`,
    storeKey,
  );
  return Array.isArray(data.transfers) ? data.transfers : [];
}

export interface OrderQuery {
  limit?: number;
  page?: number;
  status?: "open" | "closed" | "cancelled" | "any";
  createdAtMin?: string;
}

export async function fetchHaravanOrders(storeKey: string, query: OrderQuery = {}): Promise<HaravanOrder[]> {
  const params = new URLSearchParams({
    limit: String(Math.min(query.limit ?? 50, 50)),
    page: String(query.page ?? 1),
    status: query.status ?? "any",
    order: "created_at desc",
  });
  if (query.createdAtMin) params.set("created_at_min", query.createdAtMin);
  const { data } = await request<{ orders?: HaravanOrder[] }>(`/orders.json?${params.toString()}`, storeKey);
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function fetchHaravanOrderCount(storeKey: string): Promise<number> {
  const { data } = await request<{ count?: number }>("/orders/count.json?status=any", storeKey);
  return num(data.count);
}

/**
 * Nạp nhiều trang đơn Haravan (tối đa 50 đơn/trang theo API).
 * Dùng cho đồng bộ sâu phục vụ báo cáo doanh thu; mặc định toàn hệ thống vẫn chỉ nạp 1 trang.
 */
export async function fetchHaravanOrdersPaged(storeKey: string, limit: number): Promise<HaravanOrder[]> {
  const total = Math.max(1, Math.min(Math.round(limit), 500));
  const pageSize = 50;
  const pages = Math.ceil(total / pageSize);
  const out: HaravanOrder[] = [];
  for (let page = 1; page <= pages; page += 1) {
    const batch = await fetchHaravanOrders(storeKey, { limit: pageSize, page });
    out.push(...batch);
    if (batch.length < pageSize) break;
    if (page < pages) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return out.slice(0, total);
}

export async function fetchHaravanProducts(storeKey: string, limit = 50, page = 1): Promise<HaravanProduct[]> {
  const params = new URLSearchParams({
    limit: String(Math.min(Math.max(limit, 1), 50)),
    page: String(Math.max(page, 1)),
  });
  const { data } = await request<{ products?: HaravanProduct[] }>(`/products.json?${params.toString()}`, storeKey);
  return Array.isArray(data.products) ? data.products : [];
}

/**
 * Đọc toàn bộ danh mục sản phẩm của một cửa hàng theo từng trang 50 sản phẩm.
 * Haravan giới hạn `limit` tối đa 50 mỗi lần gọi nên phải phân trang để lấy đủ.
 */
export async function fetchAllHaravanProducts(
  storeKey: string,
  options: { pageSize?: number; maxPages?: number } = {},
): Promise<HaravanProduct[]> {
  const pageSize = Math.min(Math.max(options.pageSize ?? 50, 1), 50);
  const maxPages = Math.max(options.maxPages ?? 20, 1);
  const products: HaravanProduct[] = [];
  const seen = new Set<number>();

  for (let page = 1; page <= maxPages; page += 1) {
    const batch = await fetchHaravanProducts(storeKey, pageSize, page);
    for (const product of batch) {
      if (product?.id === undefined || product.id === null || seen.has(product.id)) continue;
      seen.add(product.id);
      products.push(product);
    }
    if (batch.length < pageSize) break;
  }

  return products;
}

export async function fetchHaravanCustomers(storeKey: string, limit = 50): Promise<HaravanCustomerRef[]> {
  const { data } = await request<{ customers?: HaravanCustomerRef[] }>(`/customers.json?limit=${Math.min(limit, 50)}`, storeKey);
  return Array.isArray(data.customers) ? data.customers : [];
}

/**
 * Danh sách người dùng của cửa hàng để tra tên người tạo đơn từ `user_id`.
 * Lỗi quyền đọc người dùng không được làm hỏng đồng bộ đơn hàng.
 */
export async function fetchHaravanUsers(storeKey: string, limit = 250): Promise<HaravanUser[]> {
  try {
    const { data } = await request<{ users?: HaravanUser[] }>(`/users.json?limit=${Math.min(Math.max(limit, 1), 250)}`, storeKey);
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return [];
  }
}

/** Gọi thật một endpoint dữ liệu để xác minh token có quyền đọc. */
export async function haravanProbe(storeKey?: string): Promise<{ health: HaravanHealth; remoteOrderCount: number; latencyMs: number; rateLimit?: string }> {
  const health = await haravanHealth();
  if (!health.configured) return { health, remoteOrderCount: 0, latencyMs: 0 };
  const target = storeKey ?? health.stores.find((store) => store.configured)?.key;
  if (!target) return { health, remoteOrderCount: 0, latencyMs: 0 };
  const { data, latencyMs, rateLimit } = await request<{ count?: number }>("/orders/count.json?status=any", target);
  return { health, remoteOrderCount: num(data.count), latencyMs, rateLimit };
}

function inferBrand(order: HaravanOrder): Brand {
  const text = (order.line_items ?? [])
    .map((item) => `${item.sku ?? ""} ${item.title ?? ""}`)
    .join(" ")
    .toLowerCase();
  if (/boi[-_ ]/.test(text) || /bối|bánh|croissant|flan/.test(text)) return "BOIBOI";
  return "UMBO";
}

/** Haravan POS thường trả shipping_address rỗng; chỉ chọn địa chỉ có nội dung thật. */
function hasAddressContent(address: HaravanAddress | null | undefined): boolean {
  return Boolean(address && [
    address.name, address.first_name, address.last_name, address.phone,
    address.address1, address.address2, address.ward, address.district, address.province, address.city,
  ].some((value) => String(value ?? "").trim()));
}

function pickHaravanAddress(order: HaravanOrder): HaravanAddress | null {
  const ref = order.customer ?? null;
  return [order.shipping_address, order.billing_address, ref?.default_address]
    .find(hasAddressContent) ?? null;
}

/** Bỏ email giả do Haravan sinh cho khách vãng lai. */
function pickEmail(...values: (string | null | undefined)[]): string | undefined {
  return values
    .map((value) => String(value ?? "").trim())
    .find((value) => value && !/^guest@haravan\.com$/i.test(value));
}

/**
 * Nhãn kênh hiển thị theo đúng cách Haravan đặt tên cho `source_name`.
 * Giá trị lạ do ứng dụng khác tạo sẽ giữ nguyên để không bịa kênh.
 */
const HARAVAN_SOURCE_LABELS: Record<string, string> = {
  web: "Website",
  website: "Website",
  pos: "POS",
  haravan_draft_order: "Đơn nháp Haravan",
  iphone: "iPhone",
  android: "Android",
  harasocial: "Harasocial",
  facebook: "Facebook",
  instagram: "Instagram",
  zalo: "Zalo",
  tiktok: "TikTok",
  shopee: "Shopee",
  lazada: "Lazada",
  tiki: "Tiki",
  sendo: "Sendo",
  google: "Google",
  chat: "Chat",
  email: "Email",
  sms: "SMS",
  api: "API",
  haravan: "Haravan",
};

export function haravanSourceLabel(source?: string | null): string | undefined {
  const clean = text(source);
  if (!clean) return undefined;
  return HARAVAN_SOURCE_LABELS[clean.toLowerCase()] ?? clean;
}

/** Danh bạ người dùng theo cửa hàng, dùng cho cả đồng bộ lẫn sự kiện realtime. */
const userDirectory = new Map<string, Map<string, string>>();

function haravanUserName(user: HaravanUser | undefined): string {
  if (!user) return "";
  const name = [user.last_name, user.first_name].map(text).filter(Boolean).join(" ").trim();
  return name || text(user.email);
}

function inferBranch(order: HaravanOrder): string {
  const address = pickOrderAddress(order);
  const province = `${address?.province ?? ""} ${address?.district ?? ""} ${address?.ward ?? ""} ${address?.line1 ?? ""}`.toLowerCase();
  if (province.includes("hồ chí minh") || province.includes("ho chi minh") || province.includes("sài gòn") || province.includes("hcm")) return "SG01";
  if (province.includes("đà nẵng") || province.includes("da nang")) return "DN01";
  if (province.includes("cần thơ") || province.includes("can tho")) return "CT01";
  return "HN01";
}

function mapOrderStatus(order: HaravanOrder): OrderStatus {
  if (order.cancelled_at || order.cancelled_status === "cancelled") return "CANCELLED";
  if (order.fulfillment_status === "fulfilled" || order.closed_status === "closed") return "FULFILLED";
  if (order.confirmed_status === "confirmed" || order.confirmed_at) return "PROCESSING";
  return "CONFIRMED";
}

function mapPayStatus(order: HaravanOrder): PayStatus {
  switch (order.financial_status) {
    case "paid": return "PAID";
    case "partially_paid": return "PARTIAL";
    case "refunded":
    case "partially_refunded": return "REFUNDED";
    default: return "UNPAID";
  }
}

function mapShipStatus(order: HaravanOrder, fulfillments: OrderFulfillment[]): ShipStatus {
  if (order.cancelled_at || order.cancelled_status === "cancelled") return "CANCELLED";
  if (fulfillments.length > 0) {
    return combineShipStatus(fulfillments.map(fulfillmentShipStatus));
  }
  if (order.fulfillment_status === "fulfilled") return "DELIVERED";
  if (order.fulfillment_status === "partial") return "IN_TRANSIT";
  return "NOT_BOOKED";
}

function customerName(source: HaravanCustomerRef | null | undefined, fallback = "Khách Haravan"): string {
  const name = [source?.last_name, source?.first_name].filter(Boolean).join(" ").trim();
  return name || source?.email || fallback;
}

/** Ghép địa chỉ Haravan thành một bản ghi đầy đủ để chi tiết đơn không phải suy diễn. */
function mapHaravanAddress(address: HaravanAddress | null | undefined): OrderAddress | undefined {
  if (!hasAddressContent(address)) return undefined;
  const name = String(address?.name ?? "").trim()
    || [address?.last_name, address?.first_name].filter(Boolean).join(" ").trim();
  const line1 = String(address?.address1 ?? "").trim();
  const line2 = String(address?.address2 ?? "").trim();
  const ward = String(address?.ward ?? "").trim();
  const district = String(address?.district ?? "").trim();
  const province = String(address?.province ?? address?.city ?? "").trim();
  const country = String(address?.country ?? "").trim();
  const full = [line1, line2, ward, district, province, country].filter(Boolean).join(", ");
  return {
    name,
    phone: String(address?.phone ?? "").trim(),
    line1,
    line2,
    ward,
    district,
    province,
    country,
    full,
  };
}

/** Địa chỉ giao trên kiện: Haravan POS thường để `shipping_address` dạng văn bản. */
function mapFulfillmentAddress(fulfillment: HaravanFulfillment): OrderAddress | undefined {
  const line1 = text(fulfillment.shipping_address) || text(fulfillment.address);
  const ward = text(fulfillment.ward);
  const district = text(fulfillment.district);
  const province = text(fulfillment.province);
  const country = text(fulfillment.country);
  const name = [text(fulfillment.last_name), text(fulfillment.first_name)].filter(Boolean).join(" ");
  const phone = text(fulfillment.shipping_phone);
  if (![line1, ward, district, province, country, name, phone].some(Boolean)) return undefined;
  return {
    name,
    phone,
    line1,
    line2: "",
    ward,
    district,
    province,
    country,
    full: [line1, ward, district, province, country].filter(Boolean).join(", "),
  };
}

/** Ưu tiên địa chỉ đơn; đơn POS không có địa chỉ thì lấy từ kiện giao đầu tiên. */
function pickOrderAddress(order: HaravanOrder): OrderAddress | undefined {
  const primary = mapHaravanAddress(pickHaravanAddress(order));
  if (primary) return primary;
  for (const fulfillment of order.fulfillments ?? []) {
    const mapped = mapFulfillmentAddress(fulfillment);
    if (mapped) return mapped;
  }
  return undefined;
}

interface MapOptions {
  storeKey: string;
  storeLabel: string;
  /** Cửa hàng riêng cho từng thương hiệu: gán cứng thay vì đoán theo SKU. */
  brand?: Brand;
  /** Nhiều cửa hàng có thể trùng mã đơn, cần phân biệt trên giao diện. */
  decorateId: boolean;
  /** Bản đồ `user_id → tên người tạo đơn` của cửa hàng. */
  users?: Map<string, string>;
}

/** Fulfillment của Haravan là nguồn thật cho kiện giao, mã vận đơn và phí ship chính thức. */
function mapHaravanFulfillments(order: HaravanOrder): OrderFulfillment[] {
  return (order.fulfillments ?? []).map((fulfillment, index) => {
    const trackingNumbers = [
      ...(fulfillment.tracking_numbers ?? []),
      ...(fulfillment.tracking_number ? [fulfillment.tracking_number] : []),
    ].map(text).filter(Boolean);
    const trackingUrls = [
      ...(fulfillment.tracking_urls ?? []),
      ...(fulfillment.tracking_url ? [fulfillment.tracking_url] : []),
    ].map(text).filter(Boolean);
    const recipientName = [text(fulfillment.last_name), text(fulfillment.first_name)]
      .filter(Boolean)
      .join(" ");
    const lineItems = fulfillment.line_items ?? [];
    return {
      id: String(fulfillment.id ?? `${order.id}-F${index + 1}`),
      status: text(fulfillment.status),
      carrier: text(fulfillment.tracking_company),
      carrierCode: text(fulfillment.tracking_company_code),
      service: text(fulfillment.carrier_service_package_name) || text(fulfillment.carrier_service_code),
      trackingNumber: trackingNumbers[0] ?? "",
      trackingNumbers: Array.from(new Set(trackingNumbers)),
      trackingUrl: trackingUrls[0] ?? "",
      trackingUrls: Array.from(new Set(trackingUrls)),
      carrierStatus: text(fulfillment.carrier_status_name),
      carrierStatusCode: text(fulfillment.carrier_status_code),
      createdAt: isoOrUndefined(fulfillment.created_at),
      updatedAt: isoOrUndefined(fulfillment.updated_at),
      readyToPickAt: isoOrUndefined(fulfillment.ready_to_pick_date),
      pickedUpAt: isoOrUndefined(fulfillment.picking_date),
      deliveringAt: isoOrUndefined(fulfillment.delivering_date),
      deliveredAt: isoOrUndefined(fulfillment.delivered_date),
      returnAt: isoOrUndefined(fulfillment.return_date),
      failedAt: isoOrUndefined(fulfillment.not_meet_customer_date),
      cancelledAt: isoOrUndefined(fulfillment.cancel_date),
      codAmount: num(fulfillment.cod_amount),
      codStatus: text(fulfillment.carrier_cod_status_name),
      codStatusCode: text(fulfillment.carrier_cod_status_code),
      codPaidAt: isoOrUndefined(fulfillment.cod_paid_date),
      codReceiptAt: isoOrUndefined(fulfillment.cod_receipt_date),
      shippingFee: num(fulfillment.real_shipping_fee),
      location: text(fulfillment.location_name),
      note: text(fulfillment.note) || undefined,
      shippingNotes: text(fulfillment.shipping_notes) || undefined,
      recipientName,
      recipientPhone: text(fulfillment.shipping_phone),
      address: text(fulfillment.shipping_address) || text(fulfillment.address),
      ward: text(fulfillment.ward),
      district: text(fulfillment.district),
      province: text(fulfillment.province),
      country: text(fulfillment.country),
      weight: num(fulfillment.total_weight),
      packageLength: num(fulfillment.package_length),
      packageWidth: num(fulfillment.package_width),
      packageHeight: num(fulfillment.package_height),
      itemCount: lineItems.length,
      itemQty: lineItems.reduce((sum, item) => sum + num(item.quantity), 0),
      insurance: Boolean(fulfillment.is_insurance),
      insurancePrice: num(fulfillment.insurance_price),
      openBox: Boolean(fulfillment.is_open_box),
      dropOff: Boolean(fulfillment.is_drop_off),
      sortCode: text(fulfillment.sort_code) || undefined,
    };
  });
}

/** Haravan đôi khi trả tiêu đề/mã giao hàng rỗng hoặc chỉ có dấu chấm. */
function meaningfulShippingText(value: unknown): string {
  const clean = text(value);
  return clean && !/^[.\-–—]+$/.test(clean) ? clean : "";
}

export function mapHaravanOrder(order: HaravanOrder, options: MapOptions): { order: Order; customer: Customer } {
  const ref = order.customer ?? null;
  const store = options.storeKey;
  const customerId = ref?.id ? `HRV-CUS-${store}-${ref.id}` : `HRV-GUEST-${store}-${order.id}`;
  const address = pickOrderAddress(order);
  const email = pickEmail(ref?.email, order.email);
  const total = num(order.total_price);
  const subtotal = num(order.subtotal_price);
  const discount = num(order.total_discounts);
  const tax = num(order.total_tax);
  const rawShippingLines = order.shipping_lines ?? [];
  const shippingLines: OrderShippingLine[] = rawShippingLines.map((line) => ({
    title: text(line.title),
    code: text(line.code),
    price: num(line.price),
  }));
  const hasShippingLines = rawShippingLines.length > 0;
  const shippingLineFee = shippingLines.reduce((sum, line) => sum + line.price, 0);
  // Phí tạm tính = shipping_lines Haravan (khách trả khi đặt). Nếu nguồn thiếu hẳn
  // dòng phí thì mới suy ra từ chênh lệch tổng, đã trừ thuế để không lẫn vào phí ship.
  const shippingFeeEstimated = hasShippingLines
    ? shippingLineFee
    : subtotal > 0 ? Math.max(0, total - subtotal + discount - tax) : 0;
  const fulfillments = mapHaravanFulfillments(order);
  // Phí chính thức = tổng real_shipping_fee các kiện hãng đã báo.
  const shippingFeeActual = fulfillments.length > 0
    ? fulfillments.reduce((sum, fulfillment) => sum + fulfillment.shippingFee, 0)
    : undefined;
  const shippingFeeGap = shippingFeeActual === undefined ? undefined : shippingFeeActual - shippingFeeEstimated;
  const codActual = fulfillments.reduce((sum, fulfillment) => sum + fulfillment.codAmount, 0);
  const shippingMethod = rawShippingLines
    .map((line) => meaningfulShippingText(line.title) || meaningfulShippingText(line.code))
    .find(Boolean) || undefined;
  const shippingMethodCode = meaningfulShippingText(rawShippingLines[0]?.code) || undefined;
  const items: OrderItem[] = (order.line_items ?? []).map((item) => ({
    sku: item.sku || `HV-${item.variant_id ?? item.id ?? "NA"}`,
    name: item.title || item.name || "Sản phẩm Haravan",
    qty: num(item.quantity),
    price: num(item.price),
    variant: item.variant_title && item.variant_title !== "Default Title" ? item.variant_title : undefined,
    image: item.image?.src ?? undefined,
  }));

  const customer: Customer = {
    id: customerId,
    code: `HRV-${store.toUpperCase()}-${ref?.id ?? `GUEST-${order.id}`}`,
    name: customerName(ref, address?.name || "Khách lẻ Haravan"),
    phone: ref?.phone || address?.phone || "",
    email: email || "",
    tier: num(ref?.total_spent) >= 5_000_000 ? "Kim cương"
      : num(ref?.total_spent) >= 2_000_000 ? "Vàng"
        : num(ref?.total_spent) >= 500_000 ? "Bạc" : "Mới",
    city: address?.province || "",
    orders: num(ref?.orders_count),
    spend: num(ref?.total_spent),
    lastOrder: ref?.last_order_date ? iso(ref.last_order_date) : iso(order.created_at),
    consent: Boolean(ref?.accepts_marketing),
    segment: options.storeLabel,
    joined: iso(ref?.created_at, iso(order.created_at)),
  };

  const ownerId = order.user_id !== undefined && order.user_id !== null && String(order.user_id) !== "0"
    ? String(order.user_id)
    : undefined;
  const users = options.users ?? userDirectory.get(store);
  const ownerName = ownerId ? users?.get(ownerId) : undefined;
  const branchName = text(order.location_name) || text(order.assigned_location_name) || undefined;
  const channelName = haravanSourceLabel(order.source_name);

  const baseName = order.name || `HRV-${order.id}`;
  const mapped: Order = {
    id: options.decorateId ? `${baseName} · ${storeCode(store)}` : baseName,
    haravanId: `${store}:${order.id}`,
    brand: options.brand ?? inferBrand(order),
    customerId,
    branchId: inferBranch(order),
    branchName,
    channel: "Haravan",
    channelName,
    ownerId,
    ownerName,
    status: mapOrderStatus(order),
    payment: mapPayStatus(order),
    shipping: mapShipStatus(order, fulfillments),
    items,
    total,
    cod: order.gateway_code === "COD" ? total : 0,
    createdAt: iso(order.created_at),
    slaDueAt: new Date(Date.parse(iso(order.created_at)) + 4 * 3_600_000).toISOString(),
    risk: total >= 3_000_000 ? "HIGH" : total >= 1_500_000 ? "MEDIUM" : "LOW",
    note: order.note ?? undefined,
    tags: (order.tags ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
    correlationId: `hrv-${store}-${order.id}`,
    email: email || undefined,
    address,
    subtotal: subtotal || total,
    discount,
    discountCode: (order.discount_codes ?? []).map((code) => String(code.code ?? "").trim()).filter(Boolean).join(", ") || undefined,
    shippingFee: shippingFeeEstimated,
    shippingFeeEstimated,
    shippingFeeActual,
    shippingFeeGap,
    codActual: codActual || undefined,
    shippingWeight: num(order.total_weight) || undefined,
    shippingMethod,
    shippingMethodCode,
    shippingLines,
    tax,
    paymentMethod: order.gateway || order.gateway_code || undefined,
    source: order.source_name || undefined,
    storeLabel: options.storeLabel,
    updatedAt: order.updated_at ? iso(order.updated_at) : undefined,
    confirmedAt: order.confirmed_at ? iso(order.confirmed_at) : undefined,
    cancelledAt: order.cancelled_at ? iso(order.cancelled_at) : undefined,
    financialStatus: order.financial_status || undefined,
    fulfillmentStatus: order.fulfillment_status || undefined,
    fulfillmentCount: fulfillments.length,
    fulfillments,
    refundAmount: (order.refunds ?? []).reduce((sum, refund) => sum + num(refund.amount), 0) || undefined,
    refundCount: (order.refunds ?? []).length || undefined,
  };

  return { order: mapped, customer };
}

function toTags(value: HaravanProduct["tags"]): string[] {
  if (Array.isArray(value)) return value.map((tag) => String(tag).trim()).filter(Boolean);
  return String(value ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
}

/** Chuyển mô tả HTML của Haravan thành văn bản thuần để hiển thị an toàn. */
function htmlToText(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function storefrontBase(domain?: string): string {
  if (!domain) return "";
  const clean = domain.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  return clean ? `https://${clean}` : "";
}

function mapVariant(variant: HaravanProductVariant, fallbackId: string, index: number): HaravanProductVariantSummary {
  const options = [variant.option1, variant.option2, variant.option3]
    .map((option) => String(option ?? "").trim())
    .filter(Boolean);
  return {
    id: String(variant.id ?? `${fallbackId}-${index + 1}`),
    title: String(variant.title ?? "").trim() || "Mặc định",
    sku: String(variant.sku ?? "").trim(),
    barcode: String(variant.barcode ?? "").trim(),
    price: num(variant.price),
    compareAtPrice: num(variant.compare_at_price),
    inventory: num(variant.inventory_quantity),
    inventoryManagement: String(variant.inventory_management ?? ""),
    inventoryPolicy: String(variant.inventory_policy ?? ""),
    weight: num(variant.grams ?? variant.weight),
    weightUnit: String(variant.weight_unit ?? (variant.grams === undefined ? "" : "g")),
    options,
  };
}

export function mapHaravanProduct(
  product: HaravanProduct,
  storeKey: string,
  storeLabel: string,
  domain?: string,
): HaravanProductSummary {
  const remoteId = `${storeKey}:${product.id}`;
  const rawVariants = Array.isArray(product.variants) ? product.variants : [];
  const variants = rawVariants.map((variant, index) => mapVariant(variant, remoteId, index));
  const validPrices = variants.map((variant) => variant.price).filter((price) => price > 0);
  const images = (Array.isArray(product.images) ? product.images : [])
    .map((image) => String(image?.src ?? "").trim())
    .filter(Boolean);
  const primaryImage = String(product.image?.src ?? "").trim() || images[0] || "";
  const firstSku = variants.find((variant) => variant.sku)?.sku;
  const handle = String(product.handle ?? "").trim();
  const base = storefrontBase(domain);

  return {
    id: remoteId,
    name: String(product.title ?? "").trim() || `Sản phẩm ${product.id}`,
    sku: firstSku || `HV-${rawVariants[0]?.id ?? product.id}`,
    price: validPrices.length > 0 ? Math.min(...validPrices) : 0,
    priceMax: validPrices.length > 0 ? Math.max(...validPrices) : 0,
    compareAtPrice: variants.reduce((max, variant) => Math.max(max, variant.compareAtPrice), 0),
    inventory: variants.reduce((sum, variant) => sum + variant.inventory, 0),
    storeKey,
    storeLabel,
    handle,
    vendor: String(product.vendor ?? "").trim(),
    productType: String(product.product_type ?? "").trim(),
    tags: toTags(product.tags),
    description: String(product.body_plain ?? "").trim() || htmlToText(product.body_html),
    imageUrl: primaryImage,
    images: images.length > 0 ? images : (primaryImage ? [primaryImage] : []),
    options: (Array.isArray(product.options) ? product.options : []).map((option) => ({
      name: String(option?.name ?? "").trim(),
      values: (Array.isArray(option?.values) ? option.values : []).map((value) => String(value).trim()).filter(Boolean),
    })).filter((option) => option.name || option.values.length > 0),
    variants: variants.length > 0 ? variants : [{
      id: remoteId,
      title: "Mặc định",
      sku: firstSku || `HV-${product.id}`,
      barcode: "",
      price: 0,
      compareAtPrice: 0,
      inventory: 0,
      inventoryManagement: "",
      inventoryPolicy: "",
      weight: 0,
      weightUnit: "",
      options: [],
    }],
    variantCount: Math.max(variants.length, 1),
    inStock: variants.some((variant) => variant.inventory > 0),
    inventoryTracked: variants.some((variant) => Boolean(variant.inventoryManagement)),
    publishedAt: product.published_at ? iso(product.published_at, "") : "",
    createdAt: product.created_at ? iso(product.created_at, "") : "",
    updatedAt: product.updated_at ? iso(product.updated_at, "") : "",
    url: base && handle ? `${base}/products/${handle}` : "",
  };
}

function brandForStore(key: string): Brand | undefined {
  if (key === "umbo") return "UMBO";
  if (key === "boi") return "BOIBOI";
  return undefined;
}

interface StoreSyncOutput {
  state: HaravanStoreSync;
  orders: Order[];
  customers: Customer[];
  products: HaravanProductSummary[];
}

async function syncStore(store: HaravanStoreHealth, limit: number, decorateId: boolean): Promise<StoreSyncOutput> {
  const startedAt = Date.now();
  const [ordersRaw, customersRaw, productsRaw, usersRaw] = [
    await fetchHaravanOrdersPaged(store.key, limit),
    await fetchHaravanCustomers(store.key, limit),
    await fetchAllHaravanProducts(store.key),
    await fetchHaravanUsers(store.key),
  ];

  const users = new Map<string, string>();
  for (const user of usersRaw) {
    if (user.id === undefined || user.id === null) continue;
    const name = haravanUserName(user);
    if (name) users.set(String(user.id), name);
  }
  userDirectory.set(store.key, users);

  let remoteOrderCount: number | undefined;
  let rateLimit: string | undefined;
  try {
    const count = await request<{ count?: number }>("/orders/count.json?status=any", store.key);
    remoteOrderCount = num(count.data.count);
    rateLimit = count.rateLimit;
  } catch {
    remoteOrderCount = undefined;
  }

  const options: MapOptions = {
    storeKey: store.key,
    storeLabel: store.label,
    brand: brandForStore(store.key),
    decorateId,
    users,
  };

  const mappedOrders = ordersRaw.map((order) => mapHaravanOrder(order, options));
  const customerMap = new Map<string, Customer>();
  for (const customer of customersRaw) {
    const mapped = mapHaravanOrder({ id: 0, customer }, options).customer;
    customerMap.set(mapped.id, mapped);
  }
  for (const item of mappedOrders) customerMap.set(item.customer.id, item.customer);

  const products = productsRaw.map((product) => mapHaravanProduct(product, store.key, store.label, store.domain ?? undefined));

  return {
    state: {
      key: store.key,
      label: store.label,
      domain: store.domain ?? undefined,
      tokenFingerprint: store.tokenFingerprint ?? undefined,
      webhookConfigured: store.webhookConfigured,
      webhookUrl: store.webhookUrl ?? undefined,
      webhookHits: store.webhookHits,
      pollHits: store.pollHits,
      lastWebhookAt: store.lastWebhookAt ?? undefined,
      status: "CONNECTED",
      orderCount: mappedOrders.length,
      remoteOrderCount,
      customerCount: customerMap.size,
      productCount: products.length,
      latencyMs: Date.now() - startedAt,
      rateLimit,
      lastSyncAt: new Date().toISOString(),
    },
    orders: mappedOrders.map((item) => item.order),
    customers: Array.from(customerMap.values()),
    products,
  };
}

/**
 * Đồng bộ tất cả cửa hàng đã cấu hình.
 * Một cửa hàng lỗi không làm mất dữ liệu của cửa hàng còn lại.
 */
export async function syncHaravan(limit = 50): Promise<HaravanSyncResult> {
  const health = await haravanHealth();
  if (!health.configured) {
    throw new HaravanError(
      "Chưa cấu hình token Haravan",
      503,
      "Thêm HARAVAN_UMBO_TOKEN và HARAVAN_BOI_TOKEN vào apps/web/.env.local rồi khởi động lại máy chủ.",
    );
  }

  const startedAt = Date.now();
  const decorateId = health.stores.length > 1;
  const outputs: StoreSyncOutput[] = [];
  const failures: HaravanSyncResult["failures"] = [];

  for (const store of health.stores) {
    try {
      outputs.push(await syncStore(store, limit, decorateId));
    } catch (error) {
      const haravanError = error instanceof HaravanError ? error : null;
      failures.push({
        key: store.key,
        label: store.label,
        error: haravanError?.message ?? (error instanceof Error ? error.message : "Lỗi không xác định"),
        hint: haravanError?.hint,
      });
    }
  }

  if (outputs.length === 0) {
    const first = failures[0];
    throw new HaravanError(
      first?.error ?? "Không đồng bộ được cửa hàng Haravan nào",
      first ? 502 : 500,
      first?.hint ?? "Kiểm tra token và quyền đọc của từng cửa hàng.",
      first?.key,
    );
  }

  const orderMap = new Map<string, Order>();
  for (const output of outputs) {
    for (const order of output.orders) orderMap.set(`${order.haravanId}`, order);
  }
  const customerMap = new Map<string, Customer>();
  for (const output of outputs) {
    for (const customer of output.customers) customerMap.set(customer.id, customer);
  }
  const productSample: HaravanProductSummary[] = [];
  for (const output of outputs) {
    for (const product of output.products) productSample.push(product);
  }

  const stores: HaravanStoreSync[] = [
    ...outputs.map((output) => output.state),
    ...failures.map((failure) => ({
      key: failure.key,
      label: failure.label,
      status: "ERROR" as const,
      orderCount: 0,
      customerCount: 0,
      productCount: 0,
      latencyMs: 0,
      error: failure.error,
      hint: failure.hint,
    })),
  ];
  const remoteOrderCount = stores.reduce((sum, store) => sum + (store.remoteOrderCount ?? 0), 0) || undefined;

  return {
    health,
    orders: Array.from(orderMap.values()),
    customers: Array.from(customerMap.values()),
    stores,
    failures,
    remoteOrderCount,
    productCount: outputs.reduce((sum, output) => sum + output.products.length, 0),
    productSample,
    latencyMs: Date.now() - startedAt,
    rateLimit: outputs.find((output) => output.state.rateLimit)?.state.rateLimit,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * Kênh thời gian thực từ proxy: SSE đẩy sự kiện đơn hàng xuống trình duyệt.
 * EventSource tự kết nối lại khi mất mạng; trả về hàm đóng kết nối.
 */
export function subscribeHaravanLive(handlers: {
  onOpen?: () => void;
  onHello?: (hello: HaravanLiveHello) => void;
  onEvent: (event: HaravanLiveEvent) => void;
  onError?: () => void;
}): () => void {
  if (typeof window === "undefined" || typeof EventSource === "undefined") return () => undefined;
  const source = new EventSource(`${BASE}/stream`);
  source.onopen = () => handlers.onOpen?.();
  source.onerror = () => handlers.onError?.();
  source.addEventListener("hello", (event) => {
    try {
      handlers.onHello?.(JSON.parse((event as MessageEvent).data as string) as HaravanLiveHello);
    } catch {
      /* bỏ qua payload hỏng */
    }
  });
  source.addEventListener("order", (event) => {
    try {
      handlers.onEvent(JSON.parse((event as MessageEvent).data as string) as HaravanLiveEvent);
    } catch {
      /* bỏ qua payload hỏng */
    }
  });
  return () => source.close();
}

/** Chuẩn hóa một đơn nhận từ SSE/webhook sang hợp đồng nội bộ. */
export function mapHaravanLiveOrder(
  storeKey: string,
  storeLabel: string,
  order: HaravanOrder,
  decorateId: boolean,
): { order: Order; customer: Customer } {
  return mapHaravanOrder(order, {
    storeKey,
    storeLabel,
    brand: brandForStore(storeKey),
    decorateId,
  });
}
