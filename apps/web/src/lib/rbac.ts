/**
 * Phân quyền theo vai trò (RBAC) cho bản mô phỏng.
 *
 * - Mỗi vai trò có danh sách phân hệ được xem và danh sách quyền thao tác.
 * - Quyền thao tác được kiểm tra ở giao diện trước khi gọi hành động.
 * - Phạm vi dòng (chi nhánh) và mức duyệt tối đa được ghi kèm để hiển thị.
 *
 * Đây là lớp mô phỏng phía trình duyệt. Trong hệ thống thật, backend phải
 * kiểm tra lại cùng một ma trận quyền cho mọi API/socket — không tin client.
 */

import type { Grants } from "./types";

export type Permission =
  | "orders.update"
  | "orders.refund"
  | "orders.export"
  | "inventory.adjust"
  | "inventory.transfer"
  | "shipping.book"
  | "quality.release"
  | "approvals.decide"
  | "approvals.export"
  | "ai.control"
  | "workflows.publish"
  | "data.backup"
  | "data.restore"
  | "system.maintenance"
  | "iam.manage"
  | "integrations.manage"
  | "products.publish"
  | "finance.export"
  | "reports.export"
  | "notifications.manage"
  | "copilot.use"
  | "zalo.accounts.connect"
  | "zalo.channels.manage"
  | "zalo.inbox.viewAll"
  | "zalo.inbox.assign"
  | "zalo.inbox.reply"
  | "zalo.shifts.manage";

export type RoleName =
  | "Quản trị hệ thống"
  | "Tổng giám đốc"
  | "Quản lý vận hành"
  | "Quản lý chi nhánh"
  | "Trưởng nhóm hội thoại"
  | "Nhân viên hội thoại"
  | "Quản lý kênh Zalo"
  | "Nhân viên chat Zalo"
  | "Nhân viên kho"
  | "Nhân viên sản xuất"
  | "QA/QC"
  | "Kế toán"
  | "Kỹ sư hệ thống"
  | "Tiếp thị"
  | "Dịch vụ AI";

export type ApprovalLevel = "L1" | "L2" | "L3";

export interface RoleDef {
  name: RoleName;
  /** Mô tả ngắn hiển thị trong trang phân quyền. */
  note: string;
  /** Phạm vi dòng mặc định khi cấp tài khoản mới. */
  scope: string;
  sensitive: boolean;
  maxApprovalLevel: ApprovalLevel | null;
  /** Mã phân hệ được xem; "*" là toàn bộ phân hệ. */
  modules: "*" | string[];
  permissions: Permission[];
}

export const PERMISSION_LABELS: Record<Permission, string> = {
  "orders.update": "Cập nhật đơn hàng",
  "orders.refund": "Tạo yêu cầu hoàn tiền",
  "orders.export": "Xuất dữ liệu đơn hàng",
  "inventory.adjust": "Điều chỉnh tồn kho",
  "inventory.transfer": "Tạo phiếu nhập/điều chuyển nháp",
  "shipping.book": "Đặt vận chuyển / giao lại",
  "quality.release": "Cho lô lưu hành",
  "approvals.decide": "Quyết định hồ sơ duyệt",
  "approvals.export": "Xuất hàng chờ duyệt",
  "ai.control": "Điều khiển tác nhân AI",
  "workflows.publish": "Phát hành quy trình",
  "data.backup": "Chạy sao lưu",
  "data.restore": "Diễn tập khôi phục",
  "system.maintenance": "Đổi trạng thái phân hệ",
  "iam.manage": "Cấp và thu hồi tài khoản",
  "integrations.manage": "Quản lý kết nối",
  "products.publish": "Phát hành giá & sản phẩm",
  "finance.export": "Xuất dữ liệu tài chính",
  "reports.export": "Xuất báo cáo",
  "notifications.manage": "Quản lý thông báo",
  "copilot.use": "Sử dụng trợ lý AI",
  "zalo.accounts.connect": "Kết nối tài khoản Zalo (QR)",
  "zalo.channels.manage": "Quản lý kênh Zalo",
  "zalo.inbox.viewAll": "Xem mọi hội thoại Zalo",
  "zalo.inbox.assign": "Phân công hội thoại Zalo",
  "zalo.inbox.reply": "Trả lời hội thoại Zalo",
  "zalo.shifts.manage": "Cấu hình ca làm Zalo",
};

export const PERMISSION_GROUPS: { group: string; permissions: Permission[] }[] = [
  { group: "Bán hàng & giao hàng", permissions: ["orders.update", "orders.refund", "orders.export", "shipping.book"] },
  { group: "Kho & chất lượng", permissions: ["inventory.adjust", "inventory.transfer", "quality.release"] },
  { group: "Xét duyệt & tài chính", permissions: ["approvals.decide", "approvals.export", "finance.export", "reports.export"] },
  { group: "AI & quy trình", permissions: ["ai.control", "workflows.publish", "copilot.use"] },
  { group: "Dữ liệu & hệ thống", permissions: ["data.backup", "data.restore", "system.maintenance", "integrations.manage", "notifications.manage"] },
  { group: "Danh tính & sản phẩm", permissions: ["iam.manage", "products.publish"] },
  { group: "Zalo & hội thoại", permissions: ["zalo.accounts.connect", "zalo.channels.manage", "zalo.shifts.manage", "zalo.inbox.viewAll", "zalo.inbox.assign", "zalo.inbox.reply"] },
];

const ALL: Permission[] = Object.keys(PERMISSION_LABELS) as Permission[];

export const ROLE_DEFS: RoleDef[] = [
  {
    name: "Quản trị hệ thống",
    note: "Toàn quyền, không dùng chung tài khoản; MFA bắt buộc",
    scope: "Toàn hệ thống",
    sensitive: true,
    maxApprovalLevel: "L3",
    modules: "*",
    permissions: ALL,
  },
  {
    name: "Tổng giám đốc",
    note: "Xem toàn bộ, duyệt L3 theo hạn mức, không quản trị danh tính",
    scope: "Toàn hệ thống",
    sensitive: true,
    maxApprovalLevel: "L3",
    modules: "*",
    permissions: [
      "orders.export", "approvals.decide", "approvals.export", "ai.control",
      "products.publish", "finance.export", "reports.export", "copilot.use",
      "zalo.inbox.viewAll",
    ],
  },
  {
    name: "Quản lý vận hành",
    note: "Điều hành liên chi nhánh; không tự duyệt hồ sơ do mình tạo",
    scope: "Nhiều chi nhánh",
    sensitive: true,
    maxApprovalLevel: "L3",
    modules: [
      "M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10",
      "M11", "M12", "M13", "M14", "M15", "M16", "M17", "M18", "M19",
      "M20", "M21", "M22", "M23", "M24", "M25", "M26", "M27", "M28", "M29", "M30", "M31", "M32",
    ],
    permissions: [
      "orders.update", "orders.export", "inventory.adjust", "inventory.transfer", "shipping.book",
      "approvals.decide", "approvals.export", "ai.control", "workflows.publish",
      "data.backup", "data.restore", "system.maintenance", "products.publish",
      "notifications.manage", "reports.export", "copilot.use", "zalo.inbox.viewAll",
    ],
  },
  {
    name: "Quản lý chi nhánh",
    note: "Phạm vi dòng theo chi nhánh được gán",
    scope: "Chi nhánh được gán",
    sensitive: false,
    maxApprovalLevel: "L2",
    modules: [
      "M01", "M02", "M03", "M04", "M06", "M08", "M13", "M18",
      "M19", "M20", "M22", "M26", "M27", "M28", "M30", "M31",
    ],
    permissions: [
      "orders.update", "shipping.book", "inventory.adjust", "inventory.transfer",
      "approvals.decide", "notifications.manage", "reports.export", "copilot.use",
    ],
  },
  {
    name: "Trưởng nhóm hội thoại",
    note: "Duyệt L1, điều phối hội thoại, không xem tài chính",
    scope: "Hội thoại được gán",
    sensitive: false,
    maxApprovalLevel: "L1",
    modules: ["M01", "M02", "M03", "M04", "M19", "M24", "M27"],
    permissions: ["orders.update", "approvals.decide", "reports.export", "copilot.use"],
  },
  {
    name: "Nhân viên hội thoại",
    note: "Chỉ hội thoại được gán; không xem tài chính/QA",
    scope: "Hội thoại được gán",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M02", "M03", "M04", "M19", "M24", "M27"],
    permissions: ["copilot.use"],
  },
  {
    name: "Quản lý kênh Zalo",
    note: "Quản lý tài khoản Zalo, phân công nhân viên chat và ca làm; không cấp tài khoản hệ thống",
    scope: "Kênh Zalo được giao",
    sensitive: false,
    maxApprovalLevel: "L1",
    modules: ["M01", "M02", "M19", "M24", "M27", "M32"],
    permissions: [
      "zalo.accounts.connect", "zalo.channels.manage", "zalo.shifts.manage",
      "zalo.inbox.viewAll", "zalo.inbox.assign", "zalo.inbox.reply",
      "reports.export", "copilot.use",
    ],
  },
  {
    name: "Nhân viên chat Zalo",
    note: "Chỉ hội thoại được phân công; trả lời trong phạm vi ca làm",
    scope: "Hội thoại được phân công",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M02", "M19", "M24", "M32"],
    permissions: ["zalo.inbox.reply", "copilot.use"],
  },
  {
    name: "Nhân viên kho",
    note: "Kho được gán; không sửa sổ cái trực tiếp",
    scope: "Kho được gán",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M01", "M02", "M06", "M08", "M18", "M21", "M26", "M30", "M31"],
    permissions: ["inventory.adjust", "inventory.transfer", "reports.export", "copilot.use"],
  },
  {
    name: "Nhân viên sản xuất",
    note: "Chỉ đọc kế hoạch, mẻ và chất lượng",
    scope: "Nhà máy được gán",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M01", "M08", "M16", "M17", "M18", "M21"],
    permissions: [],
  },
  {
    name: "QA/QC",
    note: "Không tự xuất lô nếu thiếu kiểm thử",
    scope: "Lô & QA",
    sensitive: true,
    maxApprovalLevel: null,
    modules: ["M01", "M08", "M17", "M18", "M21", "M24", "M26"],
    permissions: ["quality.release", "reports.export", "copilot.use"],
  },
  {
    name: "Kế toán",
    note: "Người tạo – người duyệt với hoàn tiền",
    scope: "Hai chi nhánh",
    sensitive: true,
    maxApprovalLevel: "L2",
    modules: ["M01", "M02", "M09", "M13", "M21", "M22", "M27"],
    permissions: [
      "orders.refund", "orders.export", "approvals.decide", "approvals.export",
      "finance.export", "reports.export", "copilot.use",
    ],
  },
  {
    name: "Kỹ sư hệ thống",
    note: "Không đọc PII/tài chính mặc định",
    scope: "Hệ thống (không PII)",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M01", "M07", "M11", "M12", "M14", "M15", "M24", "M25", "M26", "M31"],
    permissions: [
      "integrations.manage", "system.maintenance", "data.backup", "data.restore",
      "workflows.publish", "notifications.manage", "reports.export", "copilot.use",
    ],
  },
  {
    name: "Tiếp thị",
    note: "Tiếp thị (chưa kích hoạt); không xem PII đầy đủ",
    scope: "Tiếp thị",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M01", "M05", "M19", "M23", "M24", "M27", "M28"],
    permissions: ["reports.export", "copilot.use"],
  },
  {
    name: "Dịch vụ AI",
    note: "Danh sách công cụ hẹp; luân chuyển mã truy cập theo tác nhân",
    scope: "Hệ thống",
    sensitive: false,
    maxApprovalLevel: null,
    modules: ["M01", "M12", "M24", "M25"],
    permissions: [],
  },
];

export const ROLE_MAP = Object.fromEntries(ROLE_DEFS.map((r) => [r.name, r])) as Record<RoleName, RoleDef>;

/** Toàn bộ mã phân hệ M01–M32, dùng cho vai trò có phạm vi "*". */
export const ALL_MODULE_CODES = Array.from({ length: 32 }, (_, i) => `M${String(i + 1).padStart(2, "0")}`);

/**
 * Chức năng lớn (phân hệ) → các chức năng nhỏ (quyền thao tác).
 * Dùng để render ma trận tick chọn khi phân quyền.
 * Quyền "xem phân hệ" chính là việc tick chọn phân hệ ở cấp ngoài.
 */
export const MODULE_ACTIONS: Record<string, { permission: Permission; label: string }[]> = {
  M01: [{ permission: "reports.export", label: "Xuất báo cáo tổng hợp" }],
  M02: [
    { permission: "orders.update", label: "Tạo và cập nhật đơn" },
    { permission: "orders.refund", label: "Tạo yêu cầu hoàn tiền" },
    { permission: "orders.export", label: "Xuất dữ liệu đơn hàng" },
  ],
  M06: [{ permission: "shipping.book", label: "Đặt vận chuyển và giao lại" }],
  M07: [{ permission: "notifications.manage", label: "Quản lý mẫu và kênh thông báo" }],
  M08: [{ permission: "inventory.adjust", label: "Điều chỉnh tồn kho" }],
  M09: [
    { permission: "finance.export", label: "Xuất dữ liệu tài chính" },
    { permission: "reports.export", label: "Xuất báo cáo doanh thu" },
  ],
  M10: [{ permission: "iam.manage", label: "Cấp, sửa và thu hồi tài khoản" }],
  M11: [{ permission: "integrations.manage", label: "Quản lý kết nối và mã truy cập" }],
  M12: [{ permission: "ai.control", label: "Điều khiển tác nhân AI" }],
  M13: [
    { permission: "approvals.decide", label: "Quyết định hồ sơ duyệt" },
    { permission: "approvals.export", label: "Xuất hàng chờ duyệt" },
  ],
  M14: [{ permission: "system.maintenance", label: "Đổi trạng thái phân hệ" }],
  M15: [
    { permission: "data.backup", label: "Chạy sao lưu" },
    { permission: "data.restore", label: "Diễn tập khôi phục" },
  ],
  M17: [{ permission: "quality.release", label: "Cho lô lưu hành" }],
  M25: [{ permission: "workflows.publish", label: "Phát hành quy trình" }],
  M27: [{ permission: "copilot.use", label: "Sử dụng trợ lý AI" }],
  M28: [{ permission: "products.publish", label: "Phát hành giá và sản phẩm" }],
  M30: [{ permission: "inventory.transfer", label: "Tạo phiếu nhập/điều chuyển nháp" }],
  M31: [
    { permission: "inventory.transfer", label: "Tạo phiếu nhập/điều chuyển nháp từ nhóm Zalo" },
    { permission: "integrations.manage", label: "Liên kết nhóm Zalo và cấu hình webhook" },
  ],
  M32: [
    { permission: "zalo.accounts.connect", label: "Quét QR kết nối tài khoản Zalo" },
    { permission: "zalo.channels.manage", label: "Thêm, gỡ kênh Zalo và gán nhân viên" },
    { permission: "zalo.shifts.manage", label: "Cấu hình ca làm cho nhân viên chat" },
    { permission: "zalo.inbox.assign", label: "Phân công hội thoại cho nhân viên" },
    { permission: "zalo.inbox.reply", label: "Trả lời hội thoại Zalo" },
    { permission: "zalo.inbox.viewAll", label: "Xem toàn bộ hội thoại của kênh" },
  ],
};

/** Quyền mặc định của một vai trò, đã chuẩn hoá phạm vi "*" thành danh sách mã. */
export function defaultGrantsForRole(role: string): Grants {
  const def = roleDef(role);
  return {
    modules: def.modules === "*" ? [...ALL_MODULE_CODES] : [...def.modules],
    permissions: [...def.permissions],
  };
}

export function canAccessWithGrants(grants: Grants, code: string): boolean {
  return grants.modules.includes(code);
}

export function hasPermissionIn(grants: Grants, permission: Permission): boolean {
  return grants.permissions.includes(permission);
}

const FALLBACK_ROLE: RoleDef = {
  name: "Nhân viên hội thoại",
  note: "Vai trò chưa được cấu hình — mặc định quyền tối thiểu",
  scope: "Không xác định",
  sensitive: false,
  maxApprovalLevel: null,
  modules: ["M01"],
  permissions: [],
};

export function roleDef(role: string): RoleDef {
  return ROLE_MAP[role as RoleName] ?? FALLBACK_ROLE;
}

export function permissionsOf(role: string): Set<Permission> {
  return new Set(roleDef(role).permissions);
}

export function canAccessModule(role: string, code: string): boolean {
  const def = roleDef(role);
  return def.modules === "*" || def.modules.includes(code);
}

const LEVEL_RANK: Record<ApprovalLevel, number> = { L1: 1, L2: 2, L3: 3 };

export function canApproveLevel(role: string, level: ApprovalLevel): boolean {
  const max = roleDef(role).maxApprovalLevel;
  if (!max) return false;
  return LEVEL_RANK[level] <= LEVEL_RANK[max];
}

export function isKnownRole(role: string): role is RoleName {
  return role in ROLE_MAP;
}

export function roleNames(): RoleName[] {
  return ROLE_DEFS.map((r) => r.name);
}
