/* Domain contracts — dùng chung cho toàn hệ thống */

import type { Permission } from "./rbac";

export type Env = "LIVE" | "DEGRADED" | "DISCONNECTED" | "UNVERIFIED";
export type Group = "exec" | "commerce" | "ops" | "admin" | "system";
/** Hai thương hiệu vận hành song song trong cùng Operations Center. */
export type Brand = "UMBO" | "BOIBOI";
export type BrandScope = Brand | "ALL";
export type Severity = "P0" | "P1" | "P2" | "P3";
export type Level = "L1" | "L2" | "L3";

export type OrderStatus =
  | "DRAFT"
  | "AWAITING_CUSTOMER"
  | "CONFIRMED"
  | "PROCESSING"
  | "READY_TO_SHIP"
  | "FULFILLED"
  | "CANCELLED";
export type PayStatus = "UNPAID" | "PARTIAL" | "PAID" | "REFUND_PENDING" | "REFUNDED";
export type ShipStatus =
  | "NOT_BOOKED"
  | "BOOKING_PENDING"
  | "BOOKED"
  | "PICKUP_PENDING"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "DELIVERING"
  | "DELIVERED"
  | "FAILED_DELIVERY"
  | "RETURN_REQUESTED"
  | "RETURNING"
  | "RETURNED"
  | "CANCELLED"
  | "UNKNOWN";

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  manager: string;
  phone: string;
  hours: string;
  stockValue: number;
  revenueToday: number;
  ordersToday: number;
  targetMonth: number;
  revenueMonth: number;
  wasteRate: number;
  shift: "OPEN" | "CLOSING" | "CLOSED";
  lat: number;
  lng: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  variant: string;
  brand: Brand;
  version: string;
  status: "ACTIVE" | "PAUSED" | "DISCONTINUED";
  promo?: string;
  price: number;
  cost: number;
  unit: string;
  shelfLifeDays: number;
  color: string;
}

export interface Employee {
  id: string;
  code: string;
  name: string;
  role: string;
  branchId: string;
  phone: string;
  shift: string;
  kpi: number;
  slaMiss: number;
  chats: number;
  status: "ONLINE" | "AWAY" | "OFF";
  initials: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  tier: "Mới" | "Bạc" | "Vàng" | "Kim cương";
  city: string;
  orders: number;
  spend: number;
  lastOrder: string;
  consent: boolean;
  segment: string;
  joined: string;
}

export interface OrderItem {
  sku: string;
  name: string;
  qty: number;
  price: number;
  lot?: string;
  /** Phân loại/biến thể của sản phẩm tại thời điểm đặt. */
  variant?: string;
  image?: string;
}

/** Địa chỉ giao hàng đã chuẩn hoá từ nguồn (Haravan) để hiển thị đầy đủ trong chi tiết đơn. */
export interface OrderAddress {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  ward: string;
  district: string;
  province: string;
  country: string;
  /** Địa chỉ ghép sẵn, dùng khi cần hiển thị hoặc sao chép một dòng. */
  full: string;
}

/** Một dòng phí giao nguyên bản từ `shipping_lines` của Haravan. */
export interface OrderShippingLine {
  title: string;
  code: string;
  /** Phí tạm tính khách trả khi đặt đơn. */
  price: number;
}

/**
 * Một kiện giao hàng đọc từ Haravan (fulfillment).
 *
 * Giữ đầy đủ trường nguồn để đối soát vận chuyển và phí ship, không suy diễn:
 * hãng vận chuyển, mã vận đơn, trạng thái hãng, COD, phí chính thức và các mốc thời gian.
 */
export interface OrderFulfillment {
  id: string;
  /** Trạng thái fulfillment gốc của Haravan (`success`, `cancel`…). */
  status: string;
  carrier: string;
  /** Mã hãng vận chuyển Haravan trả (`shopeeexpress`, `other`…). */
  carrierCode: string;
  /** Gói dịch vụ hãng báo (`Standard`, `Express`…). */
  service: string;
  trackingNumber: string;
  trackingNumbers: string[];
  trackingUrl: string;
  trackingUrls: string[];
  carrierStatus: string;
  /** Mã trạng thái vận chuyển của hãng (`readytopick`, `delivered`, `cancel`…). */
  carrierStatusCode: string;
  createdAt?: string;
  updatedAt?: string;
  readyToPickAt?: string;
  pickedUpAt?: string;
  deliveringAt?: string;
  deliveredAt?: string;
  returnAt?: string;
  /** Lần giao không gặp khách. */
  failedAt?: string;
  cancelledAt?: string;
  codAmount: number;
  codStatus: string;
  codStatusCode: string;
  codPaidAt?: string;
  codReceiptAt?: string;
  /** Phí vận chuyển chính thức hãng báo (`real_shipping_fee`). */
  shippingFee: number;
  location: string;
  note?: string;
  shippingNotes?: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  ward: string;
  district: string;
  province: string;
  country: string;
  /** Tổng khối lượng kiện (gram). */
  weight: number;
  packageLength: number;
  packageWidth: number;
  packageHeight: number;
  itemCount: number;
  itemQty: number;
  insurance: boolean;
  insurancePrice: number;
  openBox: boolean;
  dropOff: boolean;
  sortCode?: string;
}

export interface Order {
  id: string;
  haravanId: string;
  brand: Brand;
  customerId: string;
  branchId: string;
  channel: "Haravan" | "Website" | "AI Chat" | "Zalo" | "Điện thoại";
  status: OrderStatus;
  payment: PayStatus;
  shipping: ShipStatus;
  items: OrderItem[];
  total: number;
  cod: number;
  createdAt: string;
  slaDueAt?: string;
  risk?: "LOW" | "MEDIUM" | "HIGH";
  note?: string;
  tags: string[];
  correlationId: string;
  /** Các trường chi tiết chỉ có khi đơn được đồng bộ từ nguồn thật. */
  email?: string;
  address?: OrderAddress;
  subtotal?: number;
  discount?: number;
  /** Mã giảm giá Haravan ghi nhận trên đơn (nếu có). */
  discountCode?: string;
  /** Phí ship tạm tính khách trả khi đặt đơn (tổng `shipping_lines.price`). */
  shippingFee?: number;
  /** Phí ship tạm tính, giữ riêng để giao diện đối chiếu với phí chính thức. */
  shippingFeeEstimated?: number;
  /** Phí ship chính thức hãng vận chuyển báo (tổng `real_shipping_fee` của các kiện). */
  shippingFeeActual?: number;
  /** Chênh lệch phí chính thức − phí tạm tính. */
  shippingFeeGap?: number;
  /** Tổng COD theo các kiện vận chuyển Haravan. */
  codActual?: number;
  /** Tổng khối lượng đơn (gram) từ Haravan. */
  shippingWeight?: number;
  /** Hình thức giao hàng từ shipping_lines của Haravan. */
  shippingMethod?: string;
  /** Mã hình thức giao hàng từ shipping_lines của Haravan. */
  shippingMethodCode?: string;
  /** Các dòng phí giao nguyên bản của Haravan. */
  shippingLines?: OrderShippingLine[];
  tax?: number;
  /** Tổng tiền đã hoàn theo danh sách refunds của Haravan. */
  refundAmount?: number;
  /** Số lần hoàn tiền Haravan ghi nhận trên đơn. */
  refundCount?: number;
  paymentMethod?: string;
  /** `source_name` gốc của Haravan (pos, web, harasocial, zalo…). */
  source?: string;
  /** Nhãn kênh hiển thị đúng như Haravan (POS, Website, Harasocial, Zalo…). */
  channelName?: string;
  /** Tên chi nhánh/cửa hàng Haravan nơi xử lý đơn (`location_name`). */
  branchName?: string;
  /** ID người tạo đơn trên Haravan (`user_id`). */
  ownerId?: string;
  /** Tên người tạo đơn trên Haravan, tra từ danh sách người dùng của cửa hàng. */
  ownerName?: string;
  storeLabel?: string;
  updatedAt?: string;
  confirmedAt?: string;
  cancelledAt?: string;
  /** Trạng thái gốc của Haravan, giữ nguyên để đối soát thay vì suy diễn. */
  financialStatus?: string;
  fulfillmentStatus?: string;
  fulfillmentCount?: number;
  fulfillments?: OrderFulfillment[];
}

export interface TrackingEvent {
  at: string;
  status: ShipStatus;
  raw: string;
  note: string;
  source: string;
}

export interface Shipment {
  id: string;
  orderId: string;
  carrier: "GHN" | "GHTK" | "Ahamove" | "GrabExpress";
  service: string;
  tracking: string;
  status: ShipStatus;
  cod: number;
  fee: number;
  coldChain: boolean;
  pickedUpAt?: string;
  eta: string;
  lastEventAt: string;
  lastVerifiedAt: string;
  attempts: number;
  events: TrackingEvent[];
  customer: string;
  address: string;
  branchId: string;
}

export interface Lot {
  id: string;
  code: string;
  sku: string;
  product: string;
  branchId: string;
  qty: number;
  reserved: number;
  mfg: string;
  exp: string;
  status: "RELEASED" | "QA_HOLD" | "QUARANTINED" | "EXPIRING" | "RECALL_BLOCKED" | "DISPOSED";
  supplierLot: string;
  temp: number;
  batchId?: string;
}

export interface ApprovalStep {
  role: string;
  name: string;
  status: "WAITING" | "APPROVED" | "REJECTED" | "SKIPPED";
  at?: string;
  note?: string;
}

export interface Approval {
  id: string;
  code: string;
  action: string;
  module: string;
  moduleLabel: string;
  objectRef: string;
  summary: string;
  rationale: string;
  requester: string;
  requesterRole: string;
  level: Level;
  amount?: number;
  qty?: number;
  risk: "Thấp" | "Trung bình" | "Cao" | "Nghiêm trọng";
  status: "PENDING" | "APPROVED" | "REJECTED" | "NEED_INFO" | "EXPIRED";
  createdAt: string;
  dueAt: string;
  policyVersion: string;
  snapshotHash: string;
  evidence: { label: string; value: string; kind: "doc" | "data" | "link" }[];
  impact: string;
  steps: ApprovalStep[];
  workflowRunId?: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  executedAt?: string;
  slaMinutes: number;
}

export interface Incident {
  id: string;
  code: string;
  title: string;
  module: string;
  severity: Severity;
  status: "OPEN" | "ACKNOWLEDGED" | "INVESTIGATING" | "CONTAINED" | "WAITING_APPROVAL" | "WAITING_EXTERNAL" | "RESOLVED" | "CLOSED" | "REOPENED";
  owner: string;
  branchId?: string;
  createdAt: string;
  slaDueAt: string;
  related: string[];
  summary: string;
  timeline: { at: string; who: string; what: string }[];
  tasks: { label: string; done: boolean; owner: string }[];
  source: string;
}

export type WorkflowState =
  | "QUEUED"
  | "RUNNING"
  | "WAITING_DATA"
  | "WAITING_APPROVAL"
  | "WAITING_EXTERNAL"
  | "WAITING_HUMAN_TASK"
  | "READY_TO_RESUME"
  | "SUCCEEDED"
  | "REJECTED"
  | "CANCELLED"
  | "PAUSED"
  | "RETRY_SCHEDULED"
  | "FAILED"
  | "DEAD_LETTER"
  | "COMPENSATION_REQUIRED";

export interface WorkflowNode {
  id: string;
  type: "trigger" | "condition" | "ai" | "approval" | "api" | "notification" | "humanTask" | "wait" | "end";
  label: string;
  detail: string;
  lane?: "main" | "alt";
  risk?: Level;
}

export interface WorkflowDef {
  id: string;
  code: string;
  name: string;
  description: string;
  module: string;
  status: "DRAFT" | "VALIDATED" | "TESTED" | "REVIEW" | "PUBLISHED" | "PAUSED" | "RETIRED";
  version: number;
  runs24h: number;
  successRate: number;
  avgSeconds: number;
  nodes: WorkflowNode[];
  triggers: string[];
  owner: string;
  updatedAt: string;
  tags: string[];
}

export interface WorkflowStepRun {
  nodeId: string;
  label: string;
  state: "DONE" | "ACTIVE" | "WAITING" | "FAILED" | "SKIPPED";
  startedAt?: string;
  endedAt?: string;
  tool?: string;
  cost?: number;
  note?: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  workflowName: string;
  state: WorkflowState;
  currentStep: string;
  startedAt: string;
  updatedAt: string;
  correlationId: string;
  actor: string;
  steps: WorkflowStepRun[];
  retries: number;
  cost: number;
  approvalId?: string;
  subject: string;
}

export interface Notif {
  id: string;
  title: string;
  body: string;
  module: string;
  route: string;
  severity: Severity;
  createdAt: string;
  read: boolean;
  channels: ("Inbox" | "Telegram" | "Zalo" | "Email" | "Web push")[];
  owner?: string;
  actionLabel?: string;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  model: string;
  status: "ACTIVE" | "PAUSED" | "DEGRADED" | "STOPPED";
  tasksToday: number;
  successRate: number;
  avgLatency: number;
  costToday: number;
  budget: number;
  tools: string[];
  lastAction: string;
  guardrail: string;
}

export interface Conversation {
  id: string;
  code: string;
  customer: string;
  avatarTone: string;
  channel: "HaraSocial" | "Zalo" | "Facebook" | "Website";
  mode: "AI" | "HUMAN" | "HANDOVER" | "AI_ESCALATED";
  intent: string;
  lastMessage: string;
  lastAt: string;
  unread: number;
  waitingSec: number;
  slaLevel: 0 | 1 | 2 | 3 | 4;
  owner?: string;
  branchId: string;
  cartValue?: number;
  messages: { id?: string; from: "customer" | "ai" | "staff" | "system"; text: string; at: string; intent?: string }[];
  draftOrder?: { items: string; total: number; status: string };
  sentiment: "positive" | "neutral" | "negative";
}

export interface Integration {
  id: string;
  name: string;
  category: string;
  env: Env;
  status: "HEALTHY" | "DEGRADED" | "ERROR" | "NOT_CONNECTED";
  latencyMs: number;
  lastSync: string;
  scopes: string[];
  fallback: string;
  note: string;
  webhooks: number;
}

export interface BackupJob {
  id: string;
  at: string;
  kind: "INCREMENTAL" | "FULL_SNAPSHOT" | "PG_BASEBACKUP" | "RESTORE_DRILL";
  module: string;
  records: number;
  sizeMb: number;
  checksum: string;
  status: "PENDING" | "UPLOADING" | "VERIFIED" | "FAILED" | "EXPIRED";
  driveFolder: string;
  durationSec: number;
}

export interface ProductionPlan {
  id: string;
  date: string;
  sku: string;
  product: string;
  demand: number;
  committed: number;
  available: number;
  suggested: number;
  capacityUsed: number;
  status: "DRAFT_PLAN" | "PENDING_APPROVAL" | "APPROVED" | "MATERIAL_RESERVED" | "IN_PRODUCTION" | "ON_HOLD" | "QA_PENDING" | "RELEASED" | "REJECTED" | "CLOSED";
  shift: string;
  line: string;
}

export interface ProductionBatch {
  id: string;
  workOrder: string;
  sku: string;
  product: string;
  qty: number;
  yieldPct: number;
  status: string;
  startedAt: string;
  exp: string;
  qa: "PENDING_INSPECTION" | "HOLD" | "RELEASED" | "REJECTED";
  ccp: { name: string; value: string; limit: string; ok: boolean }[];
}

export interface Sensor {
  id: string;
  zone: string;
  branchId: string;
  kind: "Tủ mát" | "Kho lạnh" | "Xe lạnh" | "Xưởng";
  temp: number;
  min: number;
  max: number;
  battery: number;
  status: "ONLINE" | "OFFLINE" | "STALE" | "CALIBRATION_DUE" | "FAULT";
  lastSeen: string;
  calibratedAt: string;
  series: number[];
}

export interface Excursion {
  id: string;
  sensorId: string;
  zone: string;
  severity: Severity;
  startedAt: string;
  durationMin: number;
  maxTemp: number;
  status: "DETECTED" | "ACKNOWLEDGED" | "CONTAINED" | "QA_REVIEW" | "RESOLVED";
  affectedLots: string[];
  note: string;
}

export interface Supplier {
  id: string;
  name: string;
  category: string;
  rating: number;
  otif: number;
  leadDays: number;
  payable: number;
  status: "APPROVED" | "PROBATION" | "BLOCKED";
  contact: string;
  lastDelivery: string;
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  supplierName: string;
  items: string;
  qty: number;
  amount: number;
  status: "ISSUED" | "ACKNOWLEDGED" | "PARTIAL_RECEIPT" | "RECEIVED" | "DISPUTED" | "CLOSED" | "CANCELLED";
  eta: string;
  invoiceMatch: "MATCHED" | "VARIANCE" | "PENDING";
  requester: string;
}

export interface Campaign {
  id: string;
  name: string;
  channel: "Meta" | "Google" | "TikTok" | "Zalo";
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "SCHEDULED" | "RUNNING" | "PAUSED" | "COMPLETED";
  spend: number;
  revenue: number;
  roas: number;
  cac: number;
  conversions: number;
  attribution: "PLATFORM" | "INTERNAL" | "UNATTRIBUTED";
  budget: number;
  owner: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  type: string;
  module: string;
  version: number;
  status: "DRAFT" | "IN_REVIEW" | "APPROVED" | "PUBLISHED" | "SUPERSEDED" | "EXPIRED" | "ARCHIVED";
  owner: string;
  effective: string;
  reviewDue: string;
  chunks: number;
  citations: number;
  sensitive: "Thấp" | "Trung bình" | "Cao";
}

export interface FinanceTxn {
  id: string;
  at: string;
  kind: "PAYMENT" | "COD" | "REFUND" | "FEE" | "SETTLEMENT";
  provider: string;
  ref: string;
  orderId?: string;
  amount: number;
  status: "VERIFIED" | "PENDING" | "DISCREPANCY" | "REFUNDED";
}

export interface RecoCase {
  id: string;
  type: string;
  amount: number;
  orders: string;
  owner: string;
  status: "OPEN" | "INVESTIGATING" | "PROPOSED" | "RESOLVED";
  createdAt: string;
  dueAt: string;
  note: string;
}

export interface Ticket {
  id: string;
  customer: string;
  subject: string;
  module: string;
  priority: Severity;
  status: "OPEN" | "ASSIGNED" | "WAITING_CUSTOMER" | "WAITING_APPROVAL" | "RESOLVED" | "CLOSED";
  owner: string;
  createdAt: string;
  channel: string;
}

export interface Violation {
  id: string;
  employee: string;
  type: string;
  evidence: string;
  status: "DRAFT" | "EVIDENCE_REQUIRED" | "EMPLOYEE_RESPONSE" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "SYNCED" | "APPEALED" | "CLOSED";
  impact: string;
  dueAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  branch: string;
  mfa: boolean;
  status: "ACTIVE" | "INVITED" | "SUSPENDED";
  lastLogin: string;
  scope: string;
  /** Quyền riêng của tài khoản; bỏ trống để dùng quyền mặc định của vai trò. */
  grants?: Grants;
}

/** Tập quyền hiệu lực: phân hệ được xem + thao tác được làm. */
export interface Grants {
  modules: string[];
  permissions: Permission[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  object: string;
  result: string;
  ip: string;
}

export interface Toast {
  id: string;
  title: string;
  body?: string;
  severity: Severity;
  route?: string;
  actionLabel?: string;
}

export interface ModuleState {
  code: string;
  state: "ACTIVE" | "DRAINING" | "READ_ONLY" | "MAINTENANCE" | "RECOVERING" | "DEGRADED" | "DISABLED";
  since: string;
  reason?: string;
  by?: string;
}

/**
 * Cửa sổ cập nhật / sửa lỗi do IT mở cho một phân hệ hoặc một chức năng cụ thể.
 *
 * Đây là nguồn sự thật duy nhất cho chế độ bảo trì theo chức năng:
 * - `features: ["*"]` → khóa toàn bộ phân hệ.
 * - `features: ["sync", "export"]` → chỉ khóa các chức năng đó, phần còn lại chạy bình thường.
 * - Trạng thái được suy ra theo thời gian và tự chuyển ACTIVE → COMPLETED khi hết `endsAt`.
 */
export type MaintenanceKind = "FEATURE" | "FIX" | "HOTFIX" | "DEPLOY";
export type MaintenanceStatus = "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";

export interface MaintenanceWindow {
  id: string;
  /** Mã ngắn hiển thị cho người dùng, ví dụ MW-2026-001. */
  code: string;
  title: string;
  detail: string;
  kind: MaintenanceKind;
  module: string;
  /** Mã chức năng trong phân hệ; "*" là toàn bộ phân hệ. */
  features: string[];
  startsAt: string;
  endsAt: string;
  status: MaintenanceStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  note?: string;
}

/** Dữ liệu IT nhập khi mở cửa sổ cập nhật; kho tự sinh id, mã và trạng thái. */
export interface MaintenanceInput {
  title: string;
  detail: string;
  kind: MaintenanceKind;
  module: string;
  features: string[];
  startsAt: string;
  endsAt: string;
  note?: string;
}

export interface ChartPoint {
  label: string;
  value: number;
  value2?: number;
}

/* ------------------------------------------------------------------ */
/*  M32 — Quản lý Tổng hợp Zalo                                       */
/* ------------------------------------------------------------------ */

export type ZaloThreadType = "user" | "group";

export type ZaloAccountStatus =
  | "CONNECTED"
  | "CONNECTING"
  | "DEGRADED"
  | "EXPIRED"
  | "DISCONNECTED";

/**
 * Cấu hình proxy tĩnh mà cầu nối trả về cho trình duyệt.
 * Không bao giờ chứa mật khẩu — chỉ cho biết đã đặt mật khẩu hay chưa.
 */
export interface ZaloProxySummary {
  enabled: boolean;
  protocol: "http" | "https";
  host: string;
  port: number;
  username?: string;
  hasPassword?: boolean;
}

/** Dữ liệu form proxy gửi xuống cầu nối (mật khẩu chỉ đi 1 chiều). */
export interface ZaloProxyInput {
  enabled?: boolean;
  protocol?: "http" | "https";
  host?: string;
  port?: number | string;
  username?: string;
  password?: string;
  /** Giữ mật khẩu đang lưu khi ô mật khẩu để trống. */
  keepPassword?: boolean;
}

/**
 * Một tài khoản Zalo cá nhân do cầu nối cục bộ quản lý.
 * Trang web chỉ giữ bản sao để hiển thị; cookie/phiên nằm ở máy chạy cầu nối.
 */
export interface ZaloAccount {
  id: string;
  uid: string;
  name: string;
  avatar: string;
  phone?: string;
  status: ZaloAccountStatus;
  online?: boolean;
  error?: string | null;
  createdAt?: string;
  lastConnectedAt?: string;
  /** Nhãn nội bộ do quản lý kênh đặt, ví dụ “Zalo CSKH 1”. */
  label?: string;
  /** Trạng thái đồng bộ lịch sử từ điện thoại do cầu nối cập nhật. */
  syncStatus?: "idle" | "running" | "error";
  syncError?: string | null;
  syncDays?: number;
  lastSyncedAt?: string;
  lastSyncAttemptAt?: string;
  lastSyncCount?: number;
  /** Proxy tĩnh đang gắn với kênh (không kèm mật khẩu). */
  proxy?: ZaloProxySummary | null;
}

export type ZaloMessageKind =
  | "text"
  | "image"
  | "video"
  | "voice"
  | "sticker"
  | "file"
  | "link"
  | "card"
  | "location"
  | "poll"
  | "doodle"
  | "system"
  | "unknown";

export type ZaloMessageStatus = "sending" | "sent" | "delivered" | "read" | "failed";

export interface ZaloAttachment {
  kind: "image" | "video" | "voice" | "file" | "link" | "card" | "location" | "sticker" | "doodle";
  url?: string;
  thumb?: string;
  title?: string;
  description?: string;
  size?: number;
  mime?: string;
  durationMs?: number;
  width?: number;
  height?: number;
  lat?: number;
  lng?: number;
}

export interface ZaloQuote {
  msgId?: string;
  senderId?: string;
  senderName?: string;
  text: string;
  kind: ZaloMessageKind;
}

/** Một tác động (reaction) kiểu Zalo trên một tin nhắn. */
export interface ZaloReaction {
  id: string;
  messageId: string;
  userId: string;
  userName: string;
  emoji: string;
  at: number;
}

/** Tin nhắn được ghim trong một hội thoại. */
export interface ZaloPinnedMessage {
  messageId: string;
  conversationId: string;
  pinnedBy: string;
  pinnedByName: string;
  at: number;
}

/** Một tin nhắn đã chuẩn hoá từ zca-js, giữ nguyên thời điểm gốc của Zalo. */
export interface ZaloMessage {
  id: string;
  conversationId: string;
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  msgId: string;
  cliMsgId?: string;
  /** ISO time. */
  at: string;
  /** Mili-giây gốc, dùng để sắp xếp và hiển thị. */
  ts: number;
  kind: ZaloMessageKind;
  text: string;
  attachments: ZaloAttachment[];
  senderId: string;
  senderName: string;
  isSelf: boolean;
  quote?: ZaloQuote | null;
  rawType?: string;
  /** Trạng thái giao tin (chỉ có ý nghĩa với tin nhắn mình gửi). */
  status?: ZaloMessageStatus;
  /** Danh sách tác động trên tin nhắn. */
  reactions?: ZaloReaction[];
}

export interface ZaloConversation {
  id: string;
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  name: string;
  avatar: string;
  memberCount: number;
  lastMessageAt: number;
  lastPreview: string;
  lastSender: string;
  unread: number;
  createdAt?: string;
}

export interface ZaloAssignment {
  conversationId: string;
  staffId: string;
  staffName: string;
  at: string;
  by: string;
}

/** Ca làm của một nhân viên chat trên một hoặc nhiều kênh Zalo. */
export interface ZaloShift {
  id: string;
  staffId: string;
  staffName: string;
  accountIds: string[];
  /** 1 = Thứ hai … 7 = Chủ nhật. */
  weekdays: number[];
  /** HH:mm */
  start: string;
  /** HH:mm */
  end: string;
  note?: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
}

export type ZaloBridgeStatus = "unknown" | "online" | "offline" | "error";

/** Tiến trình đồng bộ lịch sử từ điện thoại (SSE `sync`). */
export interface ZaloSyncEvent {
  accountId: string;
  phase: "start" | "progress" | "done" | "error";
  days?: number;
  auto?: boolean;
  /** Lần đồng bộ đầu tiên ngay sau khi quét QR (lấy lùi sâu hơn). */
  first?: boolean;
  type?: "device_status" | "conversations" | "messages";
  /** `SyncDeviceStatus` của zca-js khi `type = device_status`. */
  status?: number;
  label?: string;
  total?: number;
  conversations?: number;
  totalConversations?: number;
  messages?: number;
  errors?: number;
  error?: string;
  at?: string;
}

export interface ZaloBridgeState {
  status: ZaloBridgeStatus;
  baseUrl: string;
  lastSeenAt?: string;
  error?: string;
  version?: number;
  accounts?: number;
  listening?: number;
}
