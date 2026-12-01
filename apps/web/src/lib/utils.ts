import type { Env, Severity } from "./types";

/* deterministic PRNG */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T,>(r: () => number, arr: T[]): T => arr[Math.floor(r() * arr.length)];
export const int = (r: () => number, min: number, max: number) => Math.floor(r() * (max - min + 1)) + min;

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export const fmtVND = (n: number, compact = false) => {
  if (compact) return fmtCompact(n) + "₫";
  return new Intl.NumberFormat("vi-VN").format(Math.round(n)) + "₫";
};

export function fmtCompact(n: number) {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2).replace(/\.00$/, "") + " tỷ";
  if (abs >= 1_000_000) return (n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(/\.0$/, "") + " tr";
  if (abs >= 1_000) return (n / 1_000).toFixed(0) + "k";
  return String(Math.round(n));
}

export const fmtNum = (n: number) => new Intl.NumberFormat("vi-VN").format(Math.round(n));

export const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

export function timeAgo(iso: string) {
  const t = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - t);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} ngày trước`;
  return fmtDate(iso);
}

export function fmtDate(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export function fmtTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function fmtDateTime(iso: string) {
  return `${fmtTime(iso)} · ${fmtDate(iso)}`;
}

export function minutesAgo(m: number) {
  return new Date(Date.now() - m * 60000).toISOString();
}
export function hoursAgo(h: number) {
  return new Date(Date.now() - h * 3600000).toISOString();
}
export function daysAgo(d: number) {
  return new Date(Date.now() - d * 86400000).toISOString();
}
export function daysAhead(d: number) {
  return new Date(Date.now() + d * 86400000).toISOString();
}
export function hoursAhead(h: number) {
  return new Date(Date.now() + h * 3600000).toISOString();
}

export function countdown(iso: string) {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return { text: "Quá hạn", overdue: true, minutes: 0 };
  const m = Math.ceil(diff / 60000);
  if (m < 60) return { text: `còn ${m} phút`, overdue: false, minutes: m };
  const h = Math.floor(m / 60);
  if (h < 24) return { text: `còn ${h}h${m % 60 ? " " + (m % 60) + "m" : ""}`, overdue: false, minutes: m };
  return { text: `còn ${Math.floor(h / 24)} ngày`, overdue: false, minutes: m };
}

export const maskPhone = (p: string) => {
  const digits = p.replace(/\D/g, "");
  if (digits.length < 7) return "••••••";
  return `${digits.slice(0, 3)} ••• ${digits.slice(-3)}`;
};
export const maskEmail = (e: string) => {
  const [a, b] = e.split("@");
  if (!b) return "•••";
  return `${a.slice(0, 2)}•••@${b}`;
};
export const maskAddress = (a: string) => {
  const parts = a.split(",");
  return parts.length > 1 ? `••• ${parts[parts.length - 1].trim()}` : "•••";
};

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();

let counter = 0;
export const uid = (prefix = "id") => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/* ---------- status tone ---------- */
export type ToneKey = "ok" | "warn" | "danger" | "info" | "violet" | "brand" | "slate";
export const toneStyle = (tone: ToneKey) => ({
  background: `var(--${tone === "brand" ? "brand" : tone}-soft)`,
  color: `var(--${tone})`,
});
export const toneBg = (tone: ToneKey) => tone === "brand" ? "var(--brand)" : `var(--${tone})`;

const STATUS_MAP: Record<string, { label: string; tone: ToneKey }> = {
  // orders
  DRAFT: { label: "Nháp", tone: "slate" },
  AWAITING_CUSTOMER: { label: "Chờ khách xác nhận", tone: "warn" },
  CONFIRMED: { label: "Đã xác nhận", tone: "info" },
  PROCESSING: { label: "Đang soạn", tone: "violet" },
  READY_TO_SHIP: { label: "Sẵn sàng giao", tone: "brand" },
  FULFILLED: { label: "Hoàn tất", tone: "ok" },
  CANCELLED: { label: "Đã hủy", tone: "slate" },
  // payment
  UNPAID: { label: "Chưa thanh toán", tone: "warn" },
  PARTIAL: { label: "Thanh toán một phần", tone: "warn" },
  PAID: { label: "Đã thanh toán", tone: "ok" },
  REFUND_PENDING: { label: "Chờ hoàn tiền", tone: "danger" },
  REFUNDED: { label: "Đã hoàn tiền", tone: "slate" },
  // shipping
  NOT_BOOKED: { label: "Chưa tạo vận đơn", tone: "slate" },
  BOOKING_PENDING: { label: "Đang tạo vận đơn", tone: "warn" },
  BOOKED: { label: "Đã tạo vận đơn", tone: "info" },
  PICKUP_PENDING: { label: "Chờ lấy hàng", tone: "warn" },
  PICKED_UP: { label: "Đã lấy hàng", tone: "violet" },
  IN_TRANSIT: { label: "Đang vận chuyển", tone: "info" },
  DELIVERING: { label: "Đang giao", tone: "brand" },
  DELIVERED: { label: "Giao thành công", tone: "ok" },
  FAILED_DELIVERY: { label: "Giao thất bại", tone: "danger" },
  RETURN_REQUESTED: { label: "Yêu cầu hoàn", tone: "danger" },
  RETURNING: { label: "Đang hoàn", tone: "warn" },
  RETURNED: { label: "Đã hoàn về kho", tone: "slate" },
  UNKNOWN: { label: "Không xác định", tone: "slate" },
  // lots
  RELEASED: { label: "Đã cho lưu hành", tone: "ok" },
  QA_HOLD: { label: "Chất lượng giữ", tone: "warn" },
  QUARANTINED: { label: "Cách ly", tone: "violet" },
  EXPIRING: { label: "Cận hạn", tone: "warn" },
  RECALL_BLOCKED: { label: "Khóa thu hồi", tone: "danger" },
  DISPOSED: { label: "Đã tiêu hủy", tone: "slate" },
  // generic
  PENDING: { label: "Chờ xử lý", tone: "warn" },
  PENDING_INSPECTION: { label: "Chờ kiểm nghiệm", tone: "warn" },
  HOLD: { label: "Giữ", tone: "warn" },
  REJECTED: { label: "Từ chối", tone: "danger" },
  APPROVED: { label: "Đã duyệt", tone: "ok" },
  NEED_INFO: { label: "Cần bổ sung", tone: "warn" },
  EXPIRED: { label: "Hết hạn", tone: "slate" },
  EXECUTED: { label: "Đã thực thi", tone: "ok" },
  // incident
  OPEN: { label: "Mở", tone: "danger" },
  ACKNOWLEDGED: { label: "Đã tiếp nhận", tone: "warn" },
  INVESTIGATING: { label: "Đang điều tra", tone: "info" },
  CONTAINED: { label: "Đã khoanh vùng", tone: "violet" },
  WAITING_APPROVAL: { label: "Chờ duyệt", tone: "warn" },
  WAITING_EXTERNAL: { label: "Chờ bên ngoài", tone: "warn" },
  RESOLVED: { label: "Đã giải quyết", tone: "ok" },
  CLOSED: { label: "Đã đóng", tone: "slate" },
  REOPENED: { label: "Mở lại", tone: "danger" },
  // runs
  QUEUED: { label: "Trong hàng đợi", tone: "slate" },
  RUNNING: { label: "Đang chạy", tone: "info" },
  WAITING_DATA: { label: "Chờ dữ liệu", tone: "warn" },
  WAITING_HUMAN_TASK: { label: "Chờ nhiệm vụ", tone: "warn" },
  READY_TO_RESUME: { label: "Sẵn sàng chạy tiếp", tone: "brand" },
  SUCCEEDED: { label: "Thành công", tone: "ok" },
  PAUSED: { label: "Tạm dừng", tone: "warn" },
  RETRY_SCHEDULED: { label: "Hẹn thử lại", tone: "warn" },
  FAILED: { label: "Thất bại", tone: "danger" },
  DEAD_LETTER: { label: "Không xử lý được", tone: "danger" },
  COMPENSATION_REQUIRED: { label: "Cần bù trừ", tone: "danger" },
  // modules / integrations
  ACTIVE: { label: "Hoạt động", tone: "ok" },
  DRAINING: { label: "Đang xả hàng đợi", tone: "warn" },
  READ_ONLY: { label: "Chỉ đọc", tone: "warn" },
  MAINTENANCE: { label: "Bảo trì", tone: "violet" },
  RECOVERING: { label: "Đang phục hồi", tone: "info" },
  DEGRADED: { label: "Suy giảm", tone: "warn" },
  DISABLED: { label: "Tắt", tone: "slate" },
  HEALTHY: { label: "Khỏe", tone: "ok" },
  ERROR: { label: "Lỗi", tone: "danger" },
  NOT_CONNECTED: { label: "Chưa kết nối", tone: "slate" },
  // workflow defs
  VALIDATED: { label: "Đã kiểm tra hợp lệ", tone: "info" },
  TESTED: { label: "Đã kiểm thử", tone: "violet" },
  REVIEW: { label: "Chờ duyệt", tone: "warn" },
  PUBLISHED: { label: "Đã phát hành", tone: "ok" },
  RETIRED: { label: "Ngừng dùng", tone: "slate" },
  // docs
  IN_REVIEW: { label: "Đang duyệt", tone: "warn" },
  SUPERSEDED: { label: "Đã thay thế", tone: "slate" },
  ARCHIVED: { label: "Lưu trữ", tone: "slate" },
  // backups
  UPLOADING: { label: "Đang tải lên", tone: "info" },
  VERIFIED: { label: "Đã xác minh", tone: "ok" },
  // prod
  PENDING_APPROVAL: { label: "Chờ duyệt", tone: "warn" },
  MATERIAL_RESERVED: { label: "Đã giữ nguyên liệu", tone: "info" },
  IN_PRODUCTION: { label: "Đang sản xuất", tone: "violet" },
  ON_HOLD: { label: "Tạm giữ", tone: "warn" },
  QA_PENDING: { label: "Chờ kiểm chất lượng", tone: "warn" },
  CLOSED_PLAN: { label: "Đã đóng", tone: "slate" },
  // generic statuses
  MATCHED: { label: "Khớp", tone: "ok" },
  VARIANCE: { label: "Chênh lệch", tone: "danger" },
  ISSUED: { label: "Đã phát hành", tone: "info" },
  ACKNOWLEDGED_PO: { label: "NCC xác nhận", tone: "violet" },
  PARTIAL_RECEIPT: { label: "Nhận một phần", tone: "warn" },
  RECEIVED: { label: "Đã nhận", tone: "ok" },
  DISPUTED: { label: "Tranh chấp", tone: "danger" },
  OPENED: { label: "Mở", tone: "danger" },
  // nhân sự & trạng thái vận hành
  ONLINE: { label: "Trực tuyến", tone: "ok" },
  AWAY: { label: "Tạm vắng", tone: "warn" },
  OFF: { label: "Ngoại tuyến", tone: "slate" },
  OFFLINE: { label: "Ngoại tuyến", tone: "slate" },
  OK: { label: "Ổn định", tone: "ok" },
  WARN: { label: "Cảnh báo", tone: "warn" },
  SUSPENDED: { label: "Tạm khóa", tone: "danger" },
  INVITED: { label: "Đã mời", tone: "info" },
  ACK: { label: "Đã tiếp nhận", tone: "warn" },
  UNACK: { label: "Chưa tiếp nhận", tone: "danger" },
  ASSIGNED: { label: "Đã giao việc", tone: "info" },
  BLOCKED: { label: "Bị chặn", tone: "danger" },
  COMPLETED: { label: "Hoàn thành", tone: "ok" },
  DONE: { label: "Đã xong", tone: "ok" },
  CLOSING: { label: "Đang đóng", tone: "warn" },
  SCHEDULED: { label: "Đã lên lịch", tone: "info" },
  SYNCED: { label: "Đã đồng bộ", tone: "ok" },
  STALE: { label: "Dữ liệu cũ", tone: "warn" },
  WAITING: { label: "Đang chờ", tone: "warn" },
  WAITING_CUSTOMER: { label: "Chờ khách", tone: "warn" },
  PENDING_REVIEW: { label: "Chờ duyệt", tone: "warn" },
  PROBATION: { label: "Thử việc", tone: "info" },
  PROPOSED: { label: "Đề xuất", tone: "info" },
  FAULT: { label: "Lỗi thiết bị", tone: "danger" },
  VERIFICATION: { label: "Đang xác minh", tone: "info" },
  DETECTED: { label: "Đã phát hiện", tone: "warn" },
  DISCREPANCY: { label: "Sai lệch", tone: "danger" },
  CAPA_PENDING: { label: "Chờ CAPA", tone: "warn" },
  CALIBRATION_DUE: { label: "Quá hạn hiệu chuẩn", tone: "warn" },
  DRAFT_PLAN: { label: "Kế hoạch nháp", tone: "slate" },
  EMPLOYEE_RESPONSE: { label: "Chờ nhân viên giải trình", tone: "warn" },
  QA_REVIEW: { label: "QA đang duyệt", tone: "info" },
  BACKOFF: { label: "Chờ thử lại", tone: "warn" },
};

export function statusMeta(key: string): { label: string; tone: ToneKey } {
  return STATUS_MAP[key] ?? {
    label: key.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()),
    tone: "slate",
  };
}

/** Nhãn tiếng Việt cho các giá trị dạng tag hiển thị trong bảng. */
const TAG_LABELS: Record<string, string> = {
  PAYMENT: "Thanh toán", COD: "Thu hộ (COD)", REFUND: "Hoàn tiền", FEE: "Phí",
  ORDER: "Đơn hàng", APPROVAL: "Duyệt", BACKUP: "Sao lưu", COLDCHAIN: "Chuỗi lạnh",
  QUALITY: "Chất lượng", INCIDENT: "Sự cố", SHIPMENT: "Vận chuyển",
  INVENTORY: "Tồn kho", SYSTEM: "Hệ thống", USER: "Người dùng",
  HARAVAN: "Haravan", WEBSITE: "Website", ZALO: "Zalo", TELEGRAM: "Telegram",
  DRIVE: "Drive", GHN: "GHN", GHTK: "GHTK", MOMO: "MoMo", VNPAY: "VNPay",
  ONLINE: "Trực tuyến", OFFLINE: "Ngoại tuyến", STALE: "Dữ liệu cũ",
  HEALTHY: "Ổn định", WARNING: "Cảnh báo", CRITICAL: "Nghiêm trọng",
  INBOUND: "Nhập kho", OUTBOUND: "Xuất kho", TRANSFER: "Chuyển kho",
  ADJUSTMENT: "Điều chỉnh", RESERVE: "Giữ hàng", RELEASE: "Xả giữ",
  MANUAL: "Thủ công", AUTO: "Tự động", AI: "AI", HUMAN: "Nhân viên",
  SELLER: "Người bán", CARRIER: "Đơn vị vận chuyển", PARTNER: "Đối tác",
  INBOUND_PO: "Nhập theo đơn mua", PRODUCTION: "Sản xuất",
  SENSOR: "Cảm biến", GATEWAY: "Cổng kết nối", MANUAL_ENTRY: "Nhập tay",
  INTERNAL: "Nội bộ", PLATFORM: "Nền tảng", META: "Meta", TIKTOK: "TikTok",
  GOOGLE: "Google", SHOPEE: "Shopee", LAZADA: "Lazada",
  PUBLISHED_DOC: "Đã phát hành", DRAFT: "Nháp", REVIEW_DOC: "Chờ duyệt",
  "AI Chat": "Hội thoại AI", Website: "Website", Haravan: "Haravan", "Điện thoại": "Điện thoại",
  LIVE: "Trực tiếp", SANDBOX: "Hộp cát", MOCK: "Giả lập", UNVERIFIED: "Chưa xác minh",
  DEGRADED: "Suy giảm", DISCONNECTED: "Mất kết nối",
  Menu: "Thực đơn", Script: "Kịch bản", Runbook: "Sổ tay vận hành", Guide: "Hướng dẫn", FAQ: "Hỏi đáp",
  INCREMENTAL: "Tăng dần", FULL_SNAPSHOT: "Ảnh chụp toàn bộ", PG_BASEBACKUP: "Sao lưu gốc PostgreSQL",
  RESTORE_DRILL: "Diễn tập khôi phục", DEDUPED: "Đã loại trùng", RECORDED: "Đã ghi nhận",
  "Web push": "Thông báo đẩy", Email: "Thư điện tử",
};

export function tagLabel(value: string): string {
  return TAG_LABELS[value] ?? STATUS_MAP[value]?.label ?? value;
}

export function optionLabel(value: string): string {
  return STATUS_MAP[value]?.label ?? TAG_LABELS[value] ?? value;
}

/** Nhãn tiếng Việt cho kênh thông báo (giá trị lưu vẫn giữ nguyên). */
const CHANNEL_LABELS: Record<string, string> = {
  Inbox: "Hộp thư",
  Telegram: "Telegram",
  Zalo: "Zalo",
  "Zalo OA": "Zalo OA",
  Email: "Thư điện tử",
  "Web push": "Thông báo đẩy",
  "AI Chat": "Hội thoại AI",
  Website: "Website",
  Haravan: "Haravan",
  "Điện thoại": "Điện thoại",
};

export function channelLabel(channel: string): string {
  return CHANNEL_LABELS[channel] ?? channel;
}

/** Nhãn tiếng Việt cho hành động kỹ thuật trong nhật ký (giá trị lưu vẫn giữ nguyên). */
const ACTION_LABELS: Record<string, string> = {
  "3way.variance": "Đối chiếu 3 chiều sai lệch",
  "approval.decide": "Duyệt yêu cầu",
  "approval.request": "Tạo yêu cầu duyệt",
  "approval.view": "Xem yêu cầu duyệt",
  "approval.execute": "Thực thi phê duyệt",
  "backup.verified": "Xác minh sao lưu",
  "batch.release": "Xuất lô",
  "budget.block": "Chặn ngân sách",
  "cart.abandoned": "Giỏ hàng bị bỏ quên",
  "cart.draft.create": "Tạo giỏ nháp",
  "cart.skip_optout": "Bỏ qua từ chối nhận",
  "case.create": "Tạo hồ sơ",
  "case.review": "Rà soát hồ sơ",
  "chat.reply": "Trả lời hội thoại",
  "chat.takeover": "Tiếp quản hội thoại",
  "checklist.complete": "Hoàn tất danh sách kiểm tra",
  "circuit_break.open": "Mở cầu dao bảo vệ",
  "coldchain.excursion": "Vượt ngưỡng chuỗi lạnh",
  "coverage.gap": "Lỗ hổng giám sát",
  "doc.expired": "Tài liệu hết hiệu lực",
  "doc.publish": "Phát hành tài liệu",
  "grn.create": "Tạo phiếu nhận hàng",
  "incident.ack": "Tiếp nhận sự cố",
  "incident.open": "Mở sự cố",
  "incident.resolve": "Giải quyết sự cố",
  "integration.circuit_break": "Cầu dao bảo vệ kết nối",
  "inventory.count.create": "Tạo phiếu kiểm kê",
  "lot.block": "Khóa lô",
  "material.check": "Kiểm tra nguyên liệu",
  "payment.callback": "Nhận phản hồi thanh toán",
  "payment.verified": "Xác minh thanh toán",
  "plan.propose": "Đề xuất kế hoạch",
  "po.request": "Yêu cầu đơn mua",
  "quality.result.create": "Tạo kết quả chất lượng",
  "rag.retrieve": "Truy xuất tri thức",
  "reco.propose": "Đề xuất gợi ý",
  "recommendation.create": "Tạo đề xuất",
  "reconciliation.discrepancy": "Sai lệch đối soát",
  "refund.request": "Yêu cầu hoàn tiền",
  "send.skip_optout": "Bỏ qua từ chối nhận",
  "sensor.offline": "Cảm biến ngoại tuyến",
  "shift.closing": "Đóng ca",
  "sync.metrics": "Đồng bộ chỉ số",
  "sync.retry": "Thử lại đồng bộ",
  "target.sync": "Đồng bộ mục tiêu",
  "test.result": "Kết quả kiểm thử",
  "ticket.classify": "Phân loại yêu cầu",
  "ticket.escalate": "Chuyển cấp yêu cầu",
  "webhook.received": "Nhận webhook",
  "order.confirm": "Xác nhận đơn",
  "order.confirmed": "Đơn đã xác nhận",
  "module.state": "Chuyển trạng thái phân hệ",
  "ai.kill_switch.on": "Bật công tắc dừng AI",
  "ai.kill_switch.off": "Tắt công tắc dừng AI",
  "shipment.status_changed": "Trạng thái vận đơn thay đổi",
  "queue.lag": "Hàng đợi bị trễ",
  "integration.token_expiry": "Mã truy cập kết nối hết hạn",
  "session.login": "Đăng nhập phiên",
  "session.logout": "Đăng xuất phiên",
  "iam.user.create": "Cấp tài khoản",
  "iam.user.update": "Cập nhật tài khoản",
  "iam.user.mfa": "Xác thực hai lớp",
  "iam.role.update": "Cập nhật quyền vai trò",
  "permission.denied": "Từ chối do thiếu quyền",
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

const RESULT_LABELS: Record<string, string> = {
  OK: "Đạt",
  DENIED: "Bị từ chối",
  BACKOFF: "Chờ thử lại",
  RECORDED: "Đã ghi nhận",
  DEDUPED: "Đã loại trùng",
  OPEN: "Mở",
  PENDING: "Chờ xử lý",
  WARN: "Cảnh báo",
  FAILED: "Thất bại",
  SUCCEEDED: "Thành công",
};

export function resultLabel(result: string): string {
  return RESULT_LABELS[result] ?? statusMeta(result).label;
}

export const severityTone = (s: Severity): ToneKey =>
  s === "P0" ? "danger" : s === "P1" ? "danger" : s === "P2" ? "warn" : "info";

export const envTone = (env: Env): ToneKey =>
  env === "LIVE" ? "ok" : env === "SANDBOX" ? "info" : env === "DEGRADED" ? "warn" : env === "DISCONNECTED" || env === "UNVERIFIED" ? "danger" : "slate";

export const envLabel: Record<Env, string> = {
  LIVE: "Trực tiếp",
  SANDBOX: "Hộp cát",
  MOCK: "Giả lập",
  DEGRADED: "Suy giảm",
  DISCONNECTED: "Mất kết nối",
  UNVERIFIED: "Chưa xác minh",
};

export const severityLabel: Record<Severity, string> = { P0: "P0 Khẩn cấp", P1: "P1 Nghiêm trọng", P2: "P2 Cần xử lý", P3: "P3 Thông tin" };

export function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export function shiftNow() {
  const h = new Date().getHours();
  return h >= 23 || h < 6;
}

export function seededSeries(n: number, base: number, variance: number, seed = 42, trend = 0) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const wave = Math.sin(i / 3.1) * variance * 0.35;
    const noise = (r() - 0.5) * variance;
    return Math.max(0, Math.round(base + wave + noise + trend * i));
  });
}

export function relativeDay(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString();
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
