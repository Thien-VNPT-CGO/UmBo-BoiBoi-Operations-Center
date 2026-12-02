import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from "react";
import type {
  Approval, AuditEntry, Customer, Grants, Incident, MaintenanceInput, MaintenanceWindow, ModuleState,
  Notif, Order, Shipment, Toast, User, WorkflowRun, BrandScope,
  ZaloAccount, ZaloAssignment, ZaloBridgeState, ZaloConversation, ZaloMessage, ZaloShift, ZaloSyncEvent,
} from "../lib/types";
import { modules as moduleCatalog, moduleByCode } from "../data/modules";
import { featuresLabel, WHOLE_MODULE_FEATURE } from "../data/features";
import {
  MAINTENANCE_KIND_LABEL, MAINTENANCE_STORAGE_KEY, buildWindow, formatWindowTime, isWindowActive,
  isWindowScheduled, parseStoredWindows, reconcileWindow, sortWindows,
} from "../lib/maintenance";
import {
  haravanHealth, HaravanError, initialHaravanState, syncHaravan as runHaravanSync,
  subscribeHaravanLive, mapHaravanLiveOrder,
  type HaravanLiveHello, type HaravanLiveTick, type HaravanState,
} from "../lib/haravan";
import { buildModuleData, type DataSnapshot, type ModuleDataInfo } from "../lib/dataSources";
import { uid, fmtVND, statusMeta } from "../lib/utils";
import {
  canApproveLevel, defaultGrantsForRole, roleDef, PERMISSION_LABELS,
  type ApprovalLevel, type Permission,
} from "../lib/rbac";
import { DEFAULT_BASE_URL, storedBridgeUrl } from "../lib/zaloBridge";
import { DEFAULT_ADMIN_EMAIL, LEGACY_ADMIN_EMAIL } from "../lib/auth";
import { authApi } from "../lib/authApi";

export interface ActivityItem {
  id: string;
  at: string;
  kind: "order" | "shipment" | "approval" | "incident" | "backup" | "ai" | "quality" | "coldchain" | "maintenance";
  title: string;
  detail: string;
  route: string;
  tone: string;
}

export interface AppState {
  theme: "light" | "dark";
  brandScope: BrandScope;
  users: User[];
  currentUserId: string;
  /** Ghi đè quyền mặc định theo vai trò; không có thì dùng ROLE_DEFS. */
  roleGrants: Record<string, Grants>;
  notifications: Notif[];
  approvals: Approval[];
  incidents: Incident[];
  runs: WorkflowRun[];
  modules: ModuleState[];
  /** Cửa sổ cập nhật / bảo trì theo phân hệ hoặc chức năng, do IT mở ở M14. */
  maintenanceWindows: MaintenanceWindow[];
  orders: Order[];
  customers: Customer[];
  haravan: HaravanState;
  shipments: Shipment[];
  audits: AuditEntry[];
  activity: ActivityItem[];
  toasts: Toast[];
  aiPaused: boolean;
  revenueDelta: number;
  ordersDelta: number;
  tick: number;
  lastEventAt: string;
  liveMode: boolean;
  /* --- M32 · Quản lý Tổng hợp Zalo --- */
  /** Bản sao tài khoản Zalo đọc từ cầu nối cục bộ. */
  zaloAccounts: ZaloAccount[];
  zaloConversations: ZaloConversation[];
  /** Tin nhắn theo `conversationId` (chỉ giữ trong bộ nhớ + bản đệm cầu nối). */
  zaloMessages: Record<string, ZaloMessage[]>;
  /** Phân công hội thoại do người dùng lưu trên máy này. */
  zaloAssignments: Record<string, ZaloAssignment>;
  zaloShifts: ZaloShift[];
  zaloBridge: ZaloBridgeState;
  /** Tiến trình đồng bộ lịch sử gần nhất theo tài khoản (không lưu xuống đĩa). */
  zaloSync: Record<string, ZaloSyncEvent>;
}

type Decision = "APPROVED" | "REJECTED" | "NEED_INFO";

/** Số tin giữ trong bộ nhớ web cho mỗi hội thoại (cầu nối giữ tối đa 2000). */
const MAX_LOCAL_MESSAGES = 5000;

type Action =
  | { type: "TOGGLE_THEME" }
  | { type: "SET_THEME"; theme: "light" | "dark" }
  | { type: "SET_BRAND_SCOPE"; scope: BrandScope }
  | { type: "TOAST_PUSH"; toast: Toast }
  | { type: "TOAST_DISMISS"; id: string }
  | { type: "NOTIF_READ"; id: string }
  | { type: "NOTIF_READ_ALL" }
  | { type: "DECIDE_APPROVAL"; id: string; decision: Decision; note?: string; actor: string }
  | { type: "EXECUTE_APPROVAL"; id: string }
  | { type: "SET_MODULE_STATE"; code: string; state: ModuleState["state"]; reason?: string; by: string }
  | { type: "MAINTENANCE_CREATE"; window: MaintenanceWindow }
  | { type: "MAINTENANCE_TICK"; now: string }
  | { type: "MAINTENANCE_END"; id: string; actor: string; note?: string }
  | { type: "MAINTENANCE_CANCEL"; id: string; actor: string; note?: string }
  | { type: "MAINTENANCE_HYDRATE"; windows: MaintenanceWindow[] }
  | { type: "TOGGLE_AI" }
  | { type: "HARAVAN_PATCH"; patch: Partial<HaravanState> }
  | {
      type: "HARAVAN_SYNC_OK";
      orders: Order[];
      customers: Customer[];
      stores: HaravanState["stores"];
      at: string;
      shopDomain?: string;
      apiBase?: string;
      writeEnabled: boolean;
      tokenFingerprint?: string;
      remoteOrderCount?: number;
      productCount: number;
      productSample: HaravanState["productSample"];
      latencyMs: number;
      rateLimit?: string;
    }
  | { type: "HARAVAN_SYNC_ERROR"; error: string; hint?: string }
  | { type: "HARAVAN_REALTIME"; patch: Partial<HaravanState["realtime"]> }
  | { type: "HARAVAN_HELLO"; hello: HaravanLiveHello }
  | { type: "HARAVAN_LIVE"; order: Order; customer: Customer; tick: HaravanLiveTick }
  | { type: "SET_LIVE_MODE"; on: boolean }
  | { type: "SET_CURRENT_USER"; id: string }
  | { type: "SESSION_LOGIN"; id: string }
  | { type: "SESSION_RESTORE"; id: string }
  | { type: "HYDRATE_USERS"; users: User[]; currentUserId?: string }
  | { type: "SESSION_LOGOUT"; actor: string }
  | { type: "CREATE_USER"; user: User }
  | { type: "UPDATE_USER"; id: string; patch: Partial<User> }
  | { type: "SET_USER_MFA"; id: string; mfa: boolean; reason?: "enable" | "disable" | "reset" }
  | { type: "SET_ROLE_GRANTS"; role: string; grants: Grants }
  | { type: "PERMISSION_DENIED"; permission: Permission; object: string }
  | { type: "ZALO_BRIDGE"; patch: Partial<ZaloBridgeState> }
  | { type: "ZALO_SET_ACCOUNTS"; accounts: ZaloAccount[] }
  | { type: "ZALO_UPSERT_ACCOUNT"; account: ZaloAccount }
  | { type: "ZALO_REMOVE_ACCOUNT"; accountId: string }
  | { type: "ZALO_SET_CONVERSATIONS"; conversations: ZaloConversation[] }
  | { type: "ZALO_UPSERT_CONVERSATION"; conversation: ZaloConversation }
  | { type: "ZALO_SET_MESSAGES"; conversationId: string; messages: ZaloMessage[] }
  | { type: "ZALO_PUSH_MESSAGE"; message: ZaloMessage }
  | { type: "ZALO_REMOVE_MESSAGE"; conversationId: string; msgId: string }
  | { type: "ZALO_ASSIGN"; conversationId: string; staffId: string; staffName: string }
  | { type: "ZALO_UNASSIGN"; conversationId: string }
  | { type: "ZALO_SHIFT_SAVE"; shift: ZaloShift }
  | { type: "ZALO_SHIFT_DELETE"; id: string }
  | {
      type: "ZALO_APPLY_SHARED";
      assignments: Record<string, ZaloAssignment>;
      shifts: ZaloShift[];
      /** true: máy chủ là nguồn chuẩn, thay toàn bộ cấu hình trên máy. */
      replace: boolean;
    }
  | { type: "ZALO_MARK_READ"; conversationId: string }
  | { type: "ZALO_SYNC"; event: ZaloSyncEvent };

/**
 * Tài khoản khởi tạo duy nhất.
 *
 * Đây không phải dữ liệu minh hoạ: hệ thống cần ít nhất một Quản trị hệ thống
 * đang hoạt động để đăng nhập và cấp tài khoản thật. Mọi tài khoản khác do
 * người dùng tạo trong M10 và được lưu cục bộ trên máy này.
 */
const BOOTSTRAP_ADMIN: User = {
  id: "U-001",
  name: "Quản trị hệ thống",
  email: DEFAULT_ADMIN_EMAIL,
  role: "Quản trị hệ thống",
  branch: "Hệ thống",
  mfa: true,
  status: "ACTIVE",
  lastLogin: new Date().toISOString(),
  scope: "Toàn hệ thống",
};

const USERS_KEY = "umbo-users-v2";
const ROLE_GRANTS_KEY = "umbo-role-grants-v1";

/** Chỉ giữ tài khoản thật do người dùng tạo; luôn bảo đảm còn Quản trị hệ thống. */
function loadUsers(): User[] {
  if (typeof localStorage === "undefined") return [BOOTSTRAP_ADMIN];
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) return [BOOTSTRAP_ADMIN];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [BOOTSTRAP_ADMIN];
    const list = parsed.filter((u): u is User =>
      !!u && typeof u === "object" && typeof (u as User).id === "string" && typeof (u as User).role === "string",
    );
    if (list.length === 0) return [BOOTSTRAP_ADMIN];
    // Tự chuyển email quản trị gốc đã lưu ở bản cũ sang miền mới.
    const migrated = list.map((u) =>
      u.id === BOOTSTRAP_ADMIN.id && (u.email ?? "").toLowerCase() === LEGACY_ADMIN_EMAIL
        ? { ...u, email: DEFAULT_ADMIN_EMAIL }
        : u,
    );
    // Luôn phải còn ít nhất một Quản trị hệ thống đang hoạt động.
    if (!migrated.some((u) => u.role === "Quản trị hệ thống" && u.status === "ACTIVE")) return [BOOTSTRAP_ADMIN, ...migrated];
    return migrated;
  } catch {
    return [BOOTSTRAP_ADMIN];
  }
}

function loadRoleGrants(): Record<string, Grants> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(ROLE_GRANTS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, Grants> = {};
    for (const [role, grants] of Object.entries(parsed as Record<string, Grants>)) {
      if (grants && Array.isArray(grants.modules) && Array.isArray(grants.permissions)) out[role] = grants;
    }
    return out;
  } catch {
    return {};
  }
}

const ZALO_CONFIG_KEY = "umbo-zalo-config-v1";
const ZALO_CACHE_KEY = "umbo-zalo-cache-v1";

interface ZaloConfigFile {
  assignments: Record<string, ZaloAssignment>;
  shifts: ZaloShift[];
  bridgeUrl: string;
}

function loadZaloConfig(): ZaloConfigFile {
  const fallback: ZaloConfigFile = {
    assignments: {},
    shifts: [],
    bridgeUrl: storedBridgeUrl() || DEFAULT_BASE_URL,
  };
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(ZALO_CONFIG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ZaloConfigFile>;
    return {
      assignments: parsed.assignments && typeof parsed.assignments === "object" ? parsed.assignments : {},
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts.filter((s): s is ZaloShift => !!s && typeof s.id === "string") : [],
      bridgeUrl: typeof parsed.bridgeUrl === "string" && parsed.bridgeUrl ? parsed.bridgeUrl : fallback.bridgeUrl,
    };
  } catch {
    return fallback;
  }
}

function loadZaloCache(): { accounts: ZaloAccount[]; conversations: ZaloConversation[] } {
  const empty = { accounts: [], conversations: [] };
  if (typeof localStorage === "undefined") return empty;
  try {
    const raw = localStorage.getItem(ZALO_CACHE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as { accounts?: unknown; conversations?: unknown };
    const accounts = Array.isArray(parsed.accounts)
      ? parsed.accounts.filter((a): a is ZaloAccount => !!a && typeof (a as ZaloAccount).id === "string")
      : [];
    const conversations = Array.isArray(parsed.conversations)
      ? parsed.conversations.filter((c): c is ZaloConversation => !!c && typeof (c as ZaloConversation).id === "string")
      : [];
    return { accounts, conversations };
  } catch {
    return empty;
  }
}

function initialModules(): ModuleState[] {  const since = new Date().toISOString();
  return moduleCatalog.map((module) => ({ code: module.code, state: "ACTIVE" as const, since }));
}

function loadMaintenanceWindows(): MaintenanceWindow[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return parseStoredWindows(localStorage.getItem(MAINTENANCE_STORAGE_KEY));
  } catch {
    return [];
  }
}

function initialState(): AppState {
  const stored = typeof localStorage !== "undefined" ? localStorage.getItem("umbo-theme") : null;
  const prefersDark = typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const urlTheme = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("theme") : null;
  // Danh tính do lớp xác thực máy chủ quyết định (cookie HttpOnly). Trước khi
  // phiên được tải, chỉ dùng tài khoản gốc làm mặc định; bỏ qua ?user= để không
  // thể vượt qua đăng nhập. Danh bạ thật được nạp bằng HYDRATE_USERS.
  const users = loadUsers();
  const currentUserId = users.some((u) => u.id === BOOTSTRAP_ADMIN.id) ? BOOTSTRAP_ADMIN.id : users[0].id;
  const zaloConfig = loadZaloConfig();
  const zaloCache = loadZaloCache();
  return {
    theme: urlTheme === "light" || urlTheme === "dark" ? urlTheme : (stored as "light" | "dark") ?? (prefersDark ? "dark" : "light"),
    brandScope: "ALL",
    users,
    currentUserId,
    roleGrants: loadRoleGrants(),
    // Dữ liệu nghiệp vụ bắt đầu rỗng: chỉ Haravan (hoặc nguồn thật khác) được nạp vào.
    notifications: [],
    approvals: [],
    incidents: [],
    runs: [],
    modules: initialModules(),
    maintenanceWindows: loadMaintenanceWindows(),
    orders: [],
    customers: [],
    haravan: initialHaravanState,
    shipments: [],
    audits: [],
    activity: [],
    toasts: [],
    aiPaused: false,
    revenueDelta: 0,
    ordersDelta: 0,
    tick: 0,
    lastEventAt: new Date().toISOString(),
    liveMode: false,
    zaloAccounts: zaloCache.accounts,
    zaloConversations: zaloCache.conversations,
    zaloMessages: {},
    zaloAssignments: zaloConfig.assignments,
    zaloShifts: zaloConfig.shifts,
    zaloBridge: {
      status: "unknown",
      baseUrl: zaloConfig.bridgeUrl || DEFAULT_BASE_URL,
    },
    zaloSync: {},
  };
}

function currentUserOf(state: AppState): User {
  return state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
}

/** Quyền hiệu lực của vai trò (đã tính ghi đè nếu quản trị đã chỉnh). */
function roleGrantsOf(state: AppState, role: string): Grants {
  return state.roleGrants[role] ?? defaultGrantsForRole(role);
}

/** Quyền hiệu lực của tài khoản: quyền riêng trước, sau đó tới quyền vai trò. */
function userGrantsOf(state: AppState, user: User): Grants {
  return user.grants ?? roleGrantsOf(state, user.role);
}

function pushActivity(state: AppState, item: Omit<ActivityItem, "id" | "at">): ActivityItem[] {
  return [{ ...item, id: uid("ACT"), at: new Date().toISOString() }, ...state.activity].slice(0, 40);
}

function notify(state: AppState, n: Omit<Notif, "id" | "createdAt" | "read">): Notif[] {
  return [{ ...n, id: uid("NT"), createdAt: new Date().toISOString(), read: false }, ...state.notifications].slice(0, 80);
}

function toast(state: AppState, t: Omit<Toast, "id">): Toast[] {
  return [...state.toasts, { ...t, id: uid("TST") }].slice(-4);
}

function audit(state: AppState, actor: string, action: string, object: string, result = "OK"): AuditEntry[] {
  return [
    { id: uid("AUD"), at: new Date().toISOString(), actor, action, object, result, ip: "local" },
    ...state.audits,
  ].slice(0, 60);
}

const USER_PATCH_LABELS: Record<string, string> = {
  role: "vai trò",
  scope: "phạm vi dòng",
  mfa: "MFA",
  status: "trạng thái",
  lastLogin: "lần đăng nhập",
  name: "họ tên",
  email: "email",
  branch: "chi nhánh",
  grants: "quyền chi tiết",
};

function patchLabel(patch: Partial<User>): string {
  return Object.keys(patch).map((k) => USER_PATCH_LABELS[k] ?? k).join(", ");
}

function moduleNameOf(code: string): string {
  return moduleByCode[code]?.name ?? code;
}

function moduleRouteOf(code: string): string {
  return moduleByCode[code]?.route ?? "/maintenance";
}

function maintenanceScope(window: MaintenanceWindow): string {
  return `${window.module} · ${featuresLabel(window.module, window.features)}`;
}

function maintenanceWindowLabel(window: MaintenanceWindow): string {
  return `${window.code} · ${maintenanceScope(window)}`;
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "TOGGLE_THEME":
      return { ...state, theme: state.theme === "light" ? "dark" : "light" };
    case "SET_THEME":
      return { ...state, theme: action.theme };
    case "SET_BRAND_SCOPE":
      return { ...state, brandScope: action.scope };
    case "TOAST_PUSH":
      return { ...state, toasts: [...state.toasts, action.toast].slice(-4) };
    case "TOAST_DISMISS":
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };
    case "NOTIF_READ":
      return { ...state, notifications: state.notifications.map((n) => n.id === action.id ? { ...n, read: true } : n) };
    case "NOTIF_READ_ALL":
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case "DECIDE_APPROVAL": {
      const approval = state.approvals.find((a) => a.id === action.id);
      if (!approval) return state;
      const decisions = state.approvals.map((a) => a.id === action.id ? {
        ...a, status: action.decision, decidedBy: action.actor, decidedAt: new Date().toISOString(),
        decisionNote: action.note, steps: a.steps.map((s, i) => i === a.steps.length - 1 ? { ...s, status: action.decision === "APPROVED" ? "APPROVED" as const : action.decision === "REJECTED" ? "REJECTED" as const : s.status, at: new Date().toISOString(), note: action.note } : s),
      } : a);
      const statusLabel = action.decision === "APPROVED" ? "đã được duyệt" : action.decision === "REJECTED" ? "bị từ chối" : "cần bổ sung";
      return {
        ...state,
        approvals: decisions,
        runs: state.runs.map((r) => r.approvalId === action.id ? {
          ...r,
          state: action.decision === "APPROVED" ? "READY_TO_RESUME" : action.decision === "REJECTED" ? "REJECTED" : "WAITING_DATA",
          updatedAt: new Date().toISOString(),
        } : r),
        activity: pushActivity(state, {
          kind: "approval", title: `${approval.code} ${statusLabel}`,
          detail: `${approval.action} · ${approval.objectRef}`, route: "/approvals", tone: action.decision === "APPROVED" ? "ok" : "warn",
        }),
        notifications: notify(state, {
          title: `${approval.code} ${statusLabel}`, body: `${approval.summary} — quyết định bởi ${action.actor}.`,
          module: "M13", route: "/approvals", severity: "P2", channels: ["Inbox"], owner: approval.requester,
        }),
        audits: audit(state, action.actor, `approval.${action.decision.toLowerCase()}`, approval.code),
        toasts: toast(state, { title: `${approval.code} ${statusLabel}`, body: action.decision === "APPROVED" ? "Quy trình sẽ tự chạy tiếp sau khi xác minh." : "Đã dừng quy trình, lưu lý do.", severity: "P3", route: "/approvals" }),
      };
    }
    case "EXECUTE_APPROVAL": {
      const approval = state.approvals.find((a) => a.id === action.id);
      if (!approval || approval.status !== "APPROVED" || approval.executedAt) return state;
      return {
        ...state,
        approvals: state.approvals.map((a) => a.id === action.id ? { ...a, executedAt: new Date().toISOString() } : a),
        runs: state.runs.map((r) => r.approvalId === action.id ? {
          ...r, state: "SUCCEEDED", currentStep: "Hoàn tất", updatedAt: new Date().toISOString(),
          steps: r.steps.map((s) => ({ ...s, state: "DONE" as const })),
        } : r),
        activity: pushActivity(state, {
          kind: "approval", title: `${approval.code} đã thực thi`, detail: `${approval.action} · ${approval.objectRef} · verified`,
          route: "/approvals", tone: "ok",
        }),
        notifications: notify(state, {
          title: `${approval.code} đã thực thi`, body: `${approval.summary} — quy trình đã kiểm tra lại quyền, dữ liệu và thực hiện ý định hành động.`,
          module: "M13", route: "/approvals", severity: "P2", channels: ["Inbox"], owner: approval.requester,
        }),
        audits: audit(state, "Bộ máy quy trình", "approval.execute", approval.code),
        toasts: toast(state, { title: `${approval.code} đã thực thi`, body: "Đã xác minh kết quả, cập nhật dòng thời gian.", severity: "P3", route: "/approvals" }),
      };
    }
    case "SET_MODULE_STATE": {
      const prevMod = state.modules.find((m) => m.code === action.code);
      return {
        ...state,
        modules: state.modules.map((m) => m.code === action.code ? {
          ...m, state: action.state, reason: action.reason, by: action.by, since: new Date().toISOString(),
        } : m),
        notifications: notify(state, {
          title: `${action.code} → ${action.state}`, body: action.reason ?? "Trạng thái phân hệ được cập nhật bởi người có quyền.",
          module: "M14", route: "/maintenance", severity: action.state === "ACTIVE" ? "P3" : "P2", channels: ["Inbox"], owner: action.by,
        }),
        audits: audit(state, action.by, "module.state", `${action.code} ${prevMod?.state ?? ""} → ${action.state}`),
        activity: pushActivity(state, {
          kind: "incident", title: `Phân hệ ${action.code} → ${action.state}`, detail: action.reason ?? "cập nhật vận hành", route: "/maintenance", tone: action.state === "ACTIVE" ? "ok" : "warn",
        }),
        toasts: toast(state, { title: `Phân hệ ${action.code}`, body: `Đã chuyển sang ${action.state}`, severity: "P3", route: "/maintenance" }),
      };
    }
    case "MAINTENANCE_CREATE": {
      const window = action.window;
      const scope = maintenanceScope(window);
      const route = moduleRouteOf(window.module);
      const active = isWindowActive(window);
      const scheduled = isWindowScheduled(window);
      const kind = MAINTENANCE_KIND_LABEL[window.kind];
      const when = formatWindowTime(window.endsAt);
      return {
        ...state,
        maintenanceWindows: sortWindows([window, ...state.maintenanceWindows]),
        notifications: notify(state, active ? {
          title: `IT đang cập nhật ${window.module}`,
          body: `${scope} — ${window.title}. ${kind}, dự kiến hoàn tất ${when}. Các phân hệ khác vẫn hoạt động bình thường.`,
          module: window.module, route, severity: "P2", channels: ["Inbox"], owner: window.createdBy,
          actionLabel: "Xem tiến trình",
        } : {
          title: scheduled ? `Đã lên lịch cập nhật ${window.module}` : `Đã ghi nhận cửa sổ ${window.code}`,
          body: scheduled
            ? `${scope} — ${window.title}. Bắt đầu ${formatWindowTime(window.startsAt)}, dự kiến xong ${when}. Chỉ phạm vi này bị ảnh hưởng.`
            : `${scope} — ${window.title}. Cửa sổ đã kết thúc hoặc không còn hiệu lực.`,
          module: window.module, route, severity: "P3", channels: ["Inbox"], owner: window.createdBy,
        }),
        audits: audit(state, window.createdBy, "maintenance.open", `${window.code} · ${scope} · ${kind} · ${window.startsAt} → ${window.endsAt}`),
        activity: pushActivity(state, {
          kind: "maintenance",
          title: active ? `IT đang cập nhật ${window.module} · ${featuresLabel(window.module, window.features)}` : `Lịch cập nhật ${window.module} · ${featuresLabel(window.module, window.features)}`,
          detail: `${window.title} · ${window.createdBy}${active ? " · các phân hệ khác không bị ảnh hưởng" : ` · bắt đầu ${formatWindowTime(window.startsAt)}`}`,
          route: "/maintenance",
          tone: active ? "warn" : "info",
        }),
        toasts: toast(state, {
          title: active ? `IT đang cập nhật ${window.module}` : `Đã lên lịch cập nhật ${window.module}`,
          body: active
            ? `${featuresLabel(window.module, window.features)} chuyển sang bảo trì. Các chức năng khác vẫn hoạt động bình thường.`
            : `${window.title} · bắt đầu ${formatWindowTime(window.startsAt)}.`,
          severity: active ? "P2" : "P3",
          route: "/maintenance",
        }),
      };
    }
    case "MAINTENANCE_TICK": {
      const now = Date.parse(action.now);
      if (!Number.isFinite(now)) return state;
      let draft: AppState = state;
      let changed = false;
      for (const window of state.maintenanceWindows) {
        const reconciled = reconcileWindow(window, now);
        if (!reconciled) continue;
        changed = true;
        draft = {
          ...draft,
          maintenanceWindows: draft.maintenanceWindows.map((item) => item.id === reconciled.id ? reconciled : item),
        };
        const scope = maintenanceScope(reconciled);
        const route = moduleRouteOf(reconciled.module);
        if (reconciled.status === "ACTIVE") {
          draft = {
            ...draft,
            notifications: notify(draft, {
              title: `Bắt đầu cập nhật ${reconciled.module}`,
              body: `${scope} — ${reconciled.title}. Dự kiến hoàn tất ${formatWindowTime(reconciled.endsAt)}. Các phân hệ khác vẫn hoạt động bình thường.`,
              module: reconciled.module, route, severity: "P2", channels: ["Inbox"], owner: reconciled.createdBy,
              actionLabel: "Xem tiến trình",
            }),
            audits: audit(draft, "Bộ hẹn giờ bảo trì", "maintenance.start", `${reconciled.code} · ${scope}`),
            activity: pushActivity(draft, {
              kind: "maintenance",
              title: `Bắt đầu cập nhật ${reconciled.module} · ${featuresLabel(reconciled.module, reconciled.features)}`,
              detail: `${reconciled.title} · ${reconciled.createdBy} · các phân hệ khác không bị ảnh hưởng`,
              route: "/maintenance", tone: "warn",
            }),
            toasts: toast(draft, {
              title: `IT đang cập nhật ${reconciled.module}`,
              body: `${featuresLabel(reconciled.module, reconciled.features)} chuyển sang bảo trì. Các chức năng khác vẫn hoạt động bình thường.`,
              severity: "P2", route: "/maintenance",
            }),
          };
        } else if (reconciled.status === "COMPLETED") {
          draft = {
            ...draft,
            notifications: notify(draft, {
              title: `Đã hoàn tất cập nhật ${reconciled.module}`,
              body: `${scope} — ${reconciled.title}. Chức năng đã mở lại; các phân hệ khác vẫn hoạt động bình thường.`,
              module: reconciled.module, route, severity: "P3", channels: ["Inbox"], owner: reconciled.createdBy,
            }),
            audits: audit(draft, "Bộ hẹn giờ bảo trì", "maintenance.complete", `${reconciled.code} · ${scope}`),
            activity: pushActivity(draft, {
              kind: "maintenance",
              title: `Hoàn tất cập nhật ${reconciled.module} · ${featuresLabel(reconciled.module, reconciled.features)}`,
              detail: `${reconciled.title} · chức năng đã mở lại`,
              route: "/maintenance", tone: "ok",
            }),
            toasts: toast(draft, {
              title: `Đã hoàn tất cập nhật ${reconciled.module}`,
              body: `${featuresLabel(reconciled.module, reconciled.features)} đã mở lại bình thường.`,
              severity: "P3", route,
            }),
          };
        }
      }
      return changed ? { ...draft, maintenanceWindows: sortWindows(draft.maintenanceWindows) } : state;
    }
    case "MAINTENANCE_END": {
      const window = state.maintenanceWindows.find((item) => item.id === action.id);
      if (!window || window.status === "COMPLETED" || window.status === "CANCELLED") return state;
      const at = new Date().toISOString();
      const next: MaintenanceWindow = {
        ...window,
        status: "COMPLETED",
        completedAt: at,
        updatedAt: at,
        note: action.note?.trim() || window.note,
      };
      const scope = maintenanceScope(window);
      return {
        ...state,
        maintenanceWindows: sortWindows(state.maintenanceWindows.map((item) => item.id === window.id ? next : item)),
        notifications: notify(state, {
          title: `Đã kết thúc cập nhật ${window.module}`,
          body: `${scope} — ${window.title}. Chức năng đã mở lại bởi ${action.actor}.`,
          module: window.module, route: moduleRouteOf(window.module), severity: "P3", channels: ["Inbox"], owner: action.actor,
        }),
        audits: audit(state, action.actor, "maintenance.end", `${window.code} · ${scope}${action.note ? ` · ${action.note}` : ""}`),
        activity: pushActivity(state, {
          kind: "maintenance", title: `Kết thúc cập nhật ${window.module} · ${featuresLabel(window.module, window.features)}`,
          detail: `${window.title} · ${action.actor}`, route: "/maintenance", tone: "ok",
        }),
        toasts: toast(state, {
          title: `Đã mở lại ${window.module}`,
          body: `${featuresLabel(window.module, window.features)} hoạt động bình thường trở lại.`,
          severity: "P3", route: moduleRouteOf(window.module),
        }),
      };
    }
    case "MAINTENANCE_CANCEL": {
      const window = state.maintenanceWindows.find((item) => item.id === action.id);
      if (!window || window.status === "COMPLETED" || window.status === "CANCELLED") return state;
      const at = new Date().toISOString();
      const next: MaintenanceWindow = {
        ...window,
        status: "CANCELLED",
        cancelledAt: at,
        updatedAt: at,
        note: action.note?.trim() || window.note,
      };
      const scope = maintenanceScope(window);
      return {
        ...state,
        maintenanceWindows: sortWindows(state.maintenanceWindows.map((item) => item.id === window.id ? next : item)),
        notifications: notify(state, {
          title: `Đã huỷ cửa sổ cập nhật ${window.code}`,
          body: `${scope} — ${window.title}. Không còn chặn chức năng nào.`,
          module: window.module, route: moduleRouteOf(window.module), severity: "P3", channels: ["Inbox"], owner: action.actor,
        }),
        audits: audit(state, action.actor, "maintenance.cancel", `${window.code} · ${scope}${action.note ? ` · ${action.note}` : ""}`),
        activity: pushActivity(state, {
          kind: "maintenance", title: `Huỷ cập nhật ${window.module} · ${featuresLabel(window.module, window.features)}`,
          detail: `${window.title} · ${action.actor}`, route: "/maintenance", tone: "slate",
        }),
        toasts: toast(state, {
          title: `Đã huỷ cửa sổ ${window.code}`,
          body: "Không có chức năng nào bị chặn bởi cửa sổ này.",
          severity: "P3", route: "/maintenance",
        }),
      };
    }
    case "MAINTENANCE_HYDRATE":
      if (JSON.stringify(action.windows) === JSON.stringify(state.maintenanceWindows)) return state;
      return { ...state, maintenanceWindows: sortWindows(action.windows) };
    case "TOGGLE_AI": {
      const next = !state.aiPaused;
      return {
        ...state,
        aiPaused: next,
        notifications: notify(state, {
          title: next ? "Dừng khẩn cấp đã bật" : "AI đã hoạt động trở lại",
          body: next ? "Toàn bộ tác nhân dừng nhận tác vụ mới. Quy trình đang chờ duyệt vẫn giữ trạng thái." : "Đã mở lại hàng đợi AI sau khi người có quyền xác nhận.",
          module: "M12", route: "/ai", severity: next ? "P1" : "P3", channels: ["Inbox", "Telegram"], owner: currentUserOf(state).name,
        }),
        audits: audit(state, currentUserOf(state).name, next ? "ai.kill_switch.on" : "ai.kill_switch.off", "Cổng AI"),
        activity: pushActivity(state, { kind: "ai", title: next ? "Công tắc dừng AI đã bật" : "AI hoạt động trở lại", detail: "Thao tác bởi Ops Manager", route: "/ai", tone: next ? "danger" : "ok" }),
        toasts: toast(state, { title: next ? "Đã dừng toàn bộ AI" : "Đã bật lại AI", body: next ? "Tác nhân không nhận nhiệm vụ mới" : "Hàng đợi được mở khóa", severity: next ? "P1" : "P3", route: "/ai" }),
      };
    }
    case "SET_CURRENT_USER": {
      const target = state.users.find((u) => u.id === action.id);
      const blockedMfa = target && target.status === "ACTIVE" && roleDef(target.role).sensitive && !target.mfa;
      if (!target || target.status !== "ACTIVE" || blockedMfa) {
        return {
          ...state,
          toasts: toast(state, {
            title: "Không thể đăng nhập",
            body: !target ? "Tài khoản không tồn tại." : blockedMfa ? "Vai trò nhạy cảm bắt buộc MFA trước khi đăng nhập." : target.status === "SUSPENDED" ? "Tài khoản đang bị tạm khóa." : "Tài khoản chưa kích hoạt. Bật MFA và kích hoạt trước khi dùng.",
            severity: "P2",
            route: "/iam",
          }),
        };
      }
      return {
        ...state,
        currentUserId: target.id,
        audits: audit(state, target.name, "session.login", `${target.email} · ${target.role}`),
        toasts: toast(state, { title: `Xin chào ${target.name.split(" ").slice(-1)[0]}`, body: `${target.role} · ${target.scope}`, severity: "P3", route: "/dashboard" }),
      };
    }
    case "SESSION_LOGIN": {
      const target = state.users.find((u) => u.id === action.id);
      if (!target) return state;
      const at = new Date().toISOString();
      return {
        ...state,
        currentUserId: target.id,
        users: state.users.map((u) => u.id === target.id ? { ...u, lastLogin: at } : u),
        audits: audit(state, target.name, "session.login", `${target.email} · ${target.role} · xác thực máy chủ`),
        toasts: toast(state, {
          title: `Xin chào ${target.name.split(" ").slice(-1)[0]}`,
          body: `${target.role} · ${target.scope}`,
          severity: "P3",
          route: "/dashboard",
        }),
      };
    }
    case "SESSION_RESTORE": {
      const target = state.users.find((u) => u.id === action.id);
      if (!target) return state;
      return { ...state, currentUserId: target.id };
    }
    case "HYDRATE_USERS": {
      const list = action.users.length > 0 ? action.users : state.users;
      const requested = action.currentUserId ?? state.currentUserId;
      const next =
        list.find((u) => u.id === requested && u.status === "ACTIVE") ??
        list.find((u) => u.role === "Quản trị hệ thống" && u.status === "ACTIVE") ??
        list[0];
      return { ...state, users: list, currentUserId: next?.id ?? state.currentUserId };
    }
    case "SESSION_LOGOUT": {
      return {
        ...state,
        toasts: [],
        audits: audit(state, action.actor, "session.logout", "Đăng xuất khỏi phiên làm việc"),
      };
    }
    case "CREATE_USER": {
      const actor = currentUserOf(state);
      if (!userGrantsOf(state, actor).permissions.includes("iam.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.create", action.user.email, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Vai trò hiện tại không được cấp tài khoản. Cần quyền “Cấp và thu hồi tài khoản”.", severity: "P2", route: "/iam" }),
        };
      }
      if (roleDef(action.user.role).sensitive && !action.user.mfa) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.create", `${action.user.email} · thiếu MFA`, "DENIED"),
          toasts: toast(state, { title: "Bắt buộc MFA", body: `Vai trò “${action.user.role}” là nhạy cảm. Bật MFA trước khi cấp tài khoản.`, severity: "P2", route: "/iam" }),
        };
      }
      return {
        ...state,
        users: [...state.users, action.user],
        audits: audit(state, actor.name, "iam.user.create", `${action.user.email} · ${action.user.role}`),
        toasts: toast(state, { title: "Đã cấp tài khoản", body: `${action.user.name} · ${action.user.role}. Lời mời đã tạo, cần bật MFA trước khi dùng.`, severity: "P3", route: "/iam" }),
      };
    }
    case "UPDATE_USER": {
      const actor = currentUserOf(state);
      const target = state.users.find((u) => u.id === action.id);
      if (!target) return state;
      if (!userGrantsOf(state, actor).permissions.includes("iam.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.update", target.email, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Vai trò hiện tại không được sửa tài khoản. Cần quyền “Cấp và thu hồi tài khoản”.", severity: "P2", route: "/iam" }),
        };
      }
      const admins = state.users.filter((u) => u.role === "Quản trị hệ thống" && u.status === "ACTIVE");
      const demotingAdmin = target.role === "Quản trị hệ thống" && ((action.patch.role && action.patch.role !== "Quản trị hệ thống") || action.patch.status === "SUSPENDED");
      if (target.id === actor.id && (action.patch.role || action.patch.grants || (action.patch.status && action.patch.status !== "ACTIVE"))) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.update", `${target.email} · tự đổi quyền/khóa`, "DENIED"),
          toasts: toast(state, { title: "Không thể tự hạ quyền", body: "Không ai được tự đổi vai trò, tự sửa quyền chi tiết hoặc tự khóa tài khoản của mình.", severity: "P2", route: "/iam" }),
        };
      }
      if (demotingAdmin && admins.length <= 1) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.update", `${target.email} · quản trị cuối cùng`, "DENIED"),
          toasts: toast(state, { title: "Không thể bỏ quản trị cuối cùng", body: "Cần ít nhất một Quản trị hệ thống đang hoạt động.", severity: "P2", route: "/iam" }),
        };
      }
      const nextRole = action.patch.role ?? target.role;
      const nextMfa = action.patch.mfa ?? target.mfa;
      if (roleDef(nextRole).sensitive && !nextMfa) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.update", `${target.email} · thiếu MFA cho ${nextRole}`, "DENIED"),
          toasts: toast(state, { title: "Bắt buộc MFA", body: `Vai trò “${nextRole}” là nhạy cảm. Bật MFA trước khi gán hoặc tắt MFA.`, severity: "P2", route: "/iam" }),
        };
      }
      return {
        ...state,
        users: state.users.map((u) => {
          if (u.id !== action.id) return u;
          const next: User = { ...u, ...action.patch };
          if (action.patch.role && !("grants" in action.patch)) delete next.grants;
          return next;
        }),
        audits: audit(state, actor.name, "iam.user.update", `${target.email} · ${patchLabel(action.patch)}`),
        toasts: toast(state, { title: "Đã cập nhật tài khoản", body: `${target.name}${action.patch.role ? ` → ${action.patch.role}` : ""}${action.patch.status ? ` · ${statusMeta(action.patch.status).label}` : ""}${action.patch.grants ? " · đã lưu quyền chi tiết" : ""}`, severity: "P3", route: "/iam" }),
      };
    }
    case "SET_USER_MFA": {
      const actor = currentUserOf(state);
      const target = state.users.find((u) => u.id === action.id);
      if (!target) return state;
      const isSelf = actor.id === target.id;
      const allowed = isSelf || userGrantsOf(state, actor).permissions.includes("iam.manage");
      if (!allowed) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.mfa", target.email, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Chỉ quản trị hệ thống hoặc chính chủ tài khoản mới đổi được xác thực hai lớp.", severity: "P2", route: "/iam" }),
        };
      }
      if (!action.mfa && roleDef(target.role).sensitive) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.user.mfa", `${target.email} · tắt 2FA cho ${target.role}`, "DENIED"),
          toasts: toast(state, { title: "Bắt buộc giữ 2FA", body: `Vai trò “${target.role}” là nhạy cảm nên không thể tắt xác thực hai lớp.`, severity: "P2", route: "/iam" }),
        };
      }
      const detail = action.reason === "reset" ? "đặt lại thiết bị 2FA" : action.mfa ? "bật 2FA" : "tắt 2FA";
      return {
        ...state,
        users: state.users.map((u) => (u.id === target.id ? { ...u, mfa: action.mfa } : u)),
        audits: audit(state, actor.name, "iam.user.mfa", `${target.email} · ${detail}`),
        toasts: toast(state, {
          title:
            action.reason === "reset"
              ? "Đã đặt lại 2FA"
              : action.mfa
                ? "Đã bật xác thực hai lớp"
                : "Đã tắt xác thực hai lớp",
          body:
            action.reason === "reset"
              ? `${target.name} sẽ đăng ký lại thiết bị xác thực ở lần đăng nhập tới.`
              : `${target.name} · ${target.email}`,
          severity: action.mfa || action.reason === "reset" ? "P3" : "P2",
          route: "/iam",
        }),
      };
    }
    case "SET_ROLE_GRANTS": {
      const actor = currentUserOf(state);
      if (!userGrantsOf(state, actor).permissions.includes("iam.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.role.update", action.role, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Cần quyền “Cấp và thu hồi tài khoản” để sửa quyền của vai trò.", severity: "P2", route: "/iam" }),
        };
      }
      if (action.role === actor.role) {
        return {
          ...state,
          audits: audit(state, actor.name, "iam.role.update", `${action.role} · vai trò đang dùng`, "DENIED"),
          toasts: toast(state, { title: "Không thể tự sửa vai trò đang dùng", body: "Nhờ một Quản trị hệ thống khác chỉnh quyền cho vai trò của bạn để tránh tự khóa quyền.", severity: "P2", route: "/iam" }),
        };
      }
      return {
        ...state,
        roleGrants: { ...state.roleGrants, [action.role]: action.grants },
        audits: audit(state, actor.name, "iam.role.update", `${action.role} · ${action.grants.modules.length} phân hệ · ${action.grants.permissions.length} quyền`),
        toasts: toast(state, { title: "Đã cập nhật quyền vai trò", body: `${action.role}: ${action.grants.modules.length} phân hệ, ${action.grants.permissions.length} quyền thao tác.`, severity: "P3", route: "/iam" }),
      };
    }
    case "PERMISSION_DENIED": {
      const actor = currentUserOf(state);
      return {
        ...state,
        audits: audit(state, actor.name, "permission.denied", `${PERMISSION_LABELS[action.permission]} · ${action.object}`, "DENIED"),
      };
    }
    case "ZALO_BRIDGE":
      return { ...state, zaloBridge: { ...state.zaloBridge, ...action.patch } };
    case "ZALO_SET_ACCOUNTS": {
      const labels = new Map(state.zaloAccounts.map((a) => [a.id, a.label]));
      return {
        ...state,
        zaloAccounts: action.accounts.map((a) => ({ ...a, label: a.label ?? labels.get(a.id) })),
      };
    }
    case "ZALO_UPSERT_ACCOUNT": {
      const existing = state.zaloAccounts.find((a) => a.id === action.account.id);
      const account: ZaloAccount = {
        ...existing,
        ...action.account,
        label: action.account.label ?? existing?.label,
      };
      const others = state.zaloAccounts.filter((a) => a.id !== account.id);
      return {
        ...state,
        zaloAccounts: [...others, account].sort((a, b) => String(a.name).localeCompare(String(b.name), "vi")),
      };
    }
    case "ZALO_REMOVE_ACCOUNT": {
      const messages = { ...state.zaloMessages };
      for (const key of Object.keys(messages)) if (key.startsWith(`${action.accountId}:`)) delete messages[key];
      const assignments = { ...state.zaloAssignments };
      for (const [key, value] of Object.entries(assignments)) if (key.startsWith(`${action.accountId}:`)) delete assignments[key];
      return {
        ...state,
        zaloAccounts: state.zaloAccounts.filter((a) => a.id !== action.accountId),
        zaloConversations: state.zaloConversations.filter((c) => c.accountId !== action.accountId),
        zaloMessages: messages,
        zaloAssignments: assignments,
        zaloShifts: state.zaloShifts.map((s) => ({
          ...s,
          accountIds: s.accountIds.filter((id) => id !== action.accountId),
        })),
      };
    }
    case "ZALO_SET_CONVERSATIONS": {
      const map = new Map(state.zaloConversations.map((c) => [c.id, c]));
      for (const conversation of action.conversations) {
        map.set(conversation.id, { ...map.get(conversation.id), ...conversation });
      }
      return {
        ...state,
        zaloConversations: [...map.values()].sort((a, b) => Number(b.lastMessageAt ?? 0) - Number(a.lastMessageAt ?? 0)),
      };
    }
    case "ZALO_UPSERT_CONVERSATION": {
      const existing = state.zaloConversations.find((c) => c.id === action.conversation.id);
      const conversation = { ...existing, ...action.conversation };
      const others = state.zaloConversations.filter((c) => c.id !== conversation.id);
      return {
        ...state,
        zaloConversations: [conversation, ...others].sort((a, b) => Number(b.lastMessageAt ?? 0) - Number(a.lastMessageAt ?? 0)),
      };
    }
    case "ZALO_SET_MESSAGES": {
      const existing = state.zaloMessages[action.conversationId] ?? [];
      // Dữ liệu từ cầu nối là nguồn đúng: thay hẳn cửa sổ tin đang xem.
      const map = new Map<string, ZaloMessage>();
      for (const message of action.messages) map.set(message.id, message);
      // Chỉ giữ tin đang gửi (chưa kịp lưu cầu nối) và tin mới hơn lô vừa tải
      // (sự kiện SSE có thể về sau lúc chụp dữ liệu). Tin cũ rác bị loại bỏ.
      const newest = action.messages.reduce((max, m) => Math.max(max, Number(m.ts) || 0), 0);
      for (const message of existing) {
        if (map.has(message.id)) continue;
        if (message.status === "sending" || (Number(message.ts) || 0) > newest) map.set(message.id, message);
      }
      const messages = [...map.values()].sort((a, b) => a.ts - b.ts).slice(-MAX_LOCAL_MESSAGES);
      return { ...state, zaloMessages: { ...state.zaloMessages, [action.conversationId]: messages } };
    }
    case "ZALO_PUSH_MESSAGE": {
      const message = action.message;
      const existing = state.zaloMessages[message.conversationId] ?? [];
      // Chống trùng theo id, msgId và cliMsgId của Zalo (listener + HTTP + sync có thể cùng phát một tin).
      const isDup = existing.some((m) =>
        m.id === message.id ||
        (message.msgId && m.msgId === message.msgId) ||
        (message.cliMsgId && m.cliMsgId === message.cliMsgId),
      );
      if (isDup) return state;
      const messages = [...existing, message].sort((a, b) => a.ts - b.ts).slice(-MAX_LOCAL_MESSAGES);
      const conv = state.zaloConversations.find((c) => c.id === message.conversationId);
      if (!conv) return { ...state, zaloMessages: { ...state.zaloMessages, [message.conversationId]: messages } };
      // Tin cũ nạp bù không được đẩy hội thoại lên đầu hay đổi tin xem trước.
      const isNewest = !conv.lastMessageAt || message.ts >= Number(conv.lastMessageAt);
      const nextConv = isNewest
        ? {
            ...conv,
            lastMessageAt: message.ts,
            lastPreview: message.isSelf ? `Bạn: ${message.text || "[Tệp đính kèm]"}` : (message.text || "[Tệp đính kèm]"),
            lastSender: message.senderName,
            unread: message.isSelf ? 0 : conv.unread,
          }
        : conv;
      const conversations = isNewest
        ? state.zaloConversations
            .map((c) => (c.id === conv.id ? nextConv : c))
            .sort((a, b) => Number(b.lastMessageAt ?? 0) - Number(a.lastMessageAt ?? 0))
        : state.zaloConversations;
      return { ...state, zaloMessages: { ...state.zaloMessages, [message.conversationId]: messages }, zaloConversations: conversations };
    }
    case "ZALO_REMOVE_MESSAGE": {
      const existing = state.zaloMessages[action.conversationId];
      if (!existing) return state;
      const messages = existing.filter((message) => message.msgId !== action.msgId && message.id !== action.msgId);
      if (messages.length === existing.length) return state;
      return { ...state, zaloMessages: { ...state.zaloMessages, [action.conversationId]: messages } };
    }
    case "ZALO_ASSIGN": {
      const actor = currentUserOf(state);
      const grants = userGrantsOf(state, actor);
      if (!grants.permissions.includes("zalo.inbox.assign") && !grants.permissions.includes("zalo.channels.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "zalo.assign", action.conversationId, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Cần quyền “Phân công hội thoại Zalo” hoặc “Quản lý kênh Zalo”.", severity: "P2", route: "/zalo-hub" }),
        };
      }
      const assignment: ZaloAssignment = {
        conversationId: action.conversationId,
        staffId: action.staffId,
        staffName: action.staffName,
        at: new Date().toISOString(),
        by: actor.name,
      };
      return {
        ...state,
        zaloAssignments: { ...state.zaloAssignments, [action.conversationId]: assignment },
        audits: audit(state, actor.name, "zalo.assign", `${action.conversationId} → ${action.staffName}`),
        toasts: toast(state, { title: "Đã phân công hội thoại", body: `${action.staffName} phụ trách hội thoại này.`, severity: "P3", route: "/zalo-hub" }),
      };
    }
    case "ZALO_UNASSIGN": {
      const actor = currentUserOf(state);
      const grants = userGrantsOf(state, actor);
      if (!grants.permissions.includes("zalo.inbox.assign") && !grants.permissions.includes("zalo.channels.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "zalo.unassign", action.conversationId, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Cần quyền “Phân công hội thoại Zalo”.", severity: "P2", route: "/zalo-hub" }),
        };
      }
      const assignments = { ...state.zaloAssignments };
      delete assignments[action.conversationId];
      return {
        ...state,
        zaloAssignments: assignments,
        audits: audit(state, actor.name, "zalo.unassign", action.conversationId),
      };
    }
    case "ZALO_SHIFT_SAVE": {
      const actor = currentUserOf(state);
      if (!userGrantsOf(state, actor).permissions.includes("zalo.shifts.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "zalo.shift.save", action.shift.id, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Cần quyền “Cấu hình ca làm Zalo”.", severity: "P2", route: "/zalo-hub" }),
        };
      }
      const exists = state.zaloShifts.some((s) => s.id === action.shift.id);
      return {
        ...state,
        zaloShifts: exists
          ? state.zaloShifts.map((s) => (s.id === action.shift.id ? action.shift : s))
          : [...state.zaloShifts, action.shift],
        audits: audit(state, actor.name, exists ? "zalo.shift.update" : "zalo.shift.create", `${action.shift.staffName} · ${action.shift.start}–${action.shift.end}`),
        toasts: toast(state, { title: exists ? "Đã cập nhật ca làm" : "Đã thêm ca làm", body: `${action.shift.staffName} · ${action.shift.start}–${action.shift.end}`, severity: "P3", route: "/zalo-hub" }),
      };
    }
    case "ZALO_SHIFT_DELETE": {
      const actor = currentUserOf(state);
      if (!userGrantsOf(state, actor).permissions.includes("zalo.shifts.manage")) {
        return {
          ...state,
          audits: audit(state, actor.name, "zalo.shift.delete", action.id, "DENIED"),
          toasts: toast(state, { title: "Không đủ quyền", body: "Cần quyền “Cấu hình ca làm Zalo”.", severity: "P2", route: "/zalo-hub" }),
        };
      }
      return {
        ...state,
        zaloShifts: state.zaloShifts.filter((s) => s.id !== action.id),
        audits: audit(state, actor.name, "zalo.shift.delete", action.id),
      };
    }
    case "ZALO_APPLY_SHARED": {
      if (action.replace) {
        return { ...state, zaloAssignments: action.assignments, zaloShifts: action.shifts };
      }
      // Máy chủ chưa có cấu hình (bản cũ chỉ lưu trên máy): giữ dữ liệu đang có
      // để lần ghi đầu tiên đẩy lên, không làm mất phân công đã thao tác.
      return {
        ...state,
        zaloAssignments: { ...action.assignments, ...state.zaloAssignments },
        zaloShifts: [
          ...action.shifts,
          ...state.zaloShifts.filter((shift) => !action.shifts.some((item) => item.id === shift.id)),
        ],
      };
    }
    case "ZALO_MARK_READ":
      return {
        ...state,
        zaloConversations: state.zaloConversations.map((c) => c.id === action.conversationId ? { ...c, unread: 0 } : c),
      };
    case "ZALO_SYNC":
      return {
        ...state,
        zaloSync: { ...state.zaloSync, [action.event.accountId]: action.event },
      };
    case "HARAVAN_PATCH": {
      const haravan: HaravanState = { ...state.haravan, ...action.patch };
      if (action.patch.status === "DISCONNECTED") {
        haravan.realtime = { ...haravan.realtime, state: "off", transport: "poll" };
      }
      return { ...state, haravan };
    }
    case "HARAVAN_SYNC_OK": {
      const failed = action.stores.filter((store) => store.status === "ERROR");
      return {
        ...state,
        orders: action.orders,
        customers: action.customers,
        haravan: {
          ...state.haravan,
          configured: true,
          status: failed.length === action.stores.length && failed.length > 0 ? "ERROR" : "CONNECTED",
          stores: action.stores,
          shopDomain: action.shopDomain,
          apiBase: action.apiBase,
          writeEnabled: action.writeEnabled,
          tokenFingerprint: action.tokenFingerprint,
          lastSyncAt: action.at,
          lastCheckedAt: action.at,
          error: failed.length
            ? failed.map((store) => `${store.label}: ${store.error ?? "lỗi đồng bộ"}`).join(" · ")
            : undefined,
          hint: failed[0]?.hint,
          orderCount: action.orders.length,
          remoteOrderCount: action.remoteOrderCount,
          productCount: action.productCount,
          customerCount: action.customers.length,
          latencyMs: action.latencyMs,
          rateLimit: action.rateLimit,
          productSample: action.productSample,
        },
      };
    }
    case "HARAVAN_SYNC_ERROR":
      return {
        ...state,
        haravan: { ...state.haravan, status: "ERROR", error: action.error, hint: action.hint },
      };
    case "HARAVAN_REALTIME":
      return {
        ...state,
        haravan: {
          ...state.haravan,
          realtime: { ...state.haravan.realtime, ...action.patch },
        },
      };
    case "HARAVAN_HELLO": {
      const hello = action.hello;
      return {
        ...state,
        haravan: {
          ...state.haravan,
          publicUrl: hello.publicUrl ?? state.haravan.publicUrl,
          stores: state.haravan.stores.map((store) => {
            const live = hello.stores.find((item) => item.key === store.key);
            if (!live) return store;
            return {
              ...store,
              webhookConfigured: live.webhookConfigured,
              webhookUrl: live.webhookUrl ?? store.webhookUrl,
            };
          }),
        },
      };
    }
    case "HARAVAN_LIVE": {
      const previous = state.orders.find((order) => order.haravanId === action.order.haravanId);
      // Webhook/poll có thể trả đơn thiếu fulfillments: giữ kiện gần nhất thay vì xoá.
      const incoming = previous
        && (action.order.fulfillments?.length ?? 0) === 0
        && (previous.fulfillments?.length ?? 0) > 0
        ? {
          ...action.order,
          fulfillments: previous.fulfillments,
          fulfillmentCount: previous.fulfillmentCount,
          shippingLines: previous.shippingLines ?? action.order.shippingLines,
          shippingFeeActual: previous.shippingFeeActual,
          shippingFeeGap: previous.shippingFeeGap,
          codActual: previous.codActual,
        }
        : action.order;
      const existed = state.orders.some((order) => order.haravanId === action.order.haravanId);
      const orders = existed
        ? state.orders.map((order) => (order.haravanId === action.order.haravanId ? incoming : order))
        : [incoming, ...state.orders].slice(0, 500);
      const hadCustomer = state.customers.some((customer) => customer.id === action.customer.id);
      const customers = hadCustomer
        ? state.customers.map((customer) => (customer.id === action.customer.id ? action.customer : customer))
        : [action.customer, ...state.customers];
      const stores = state.haravan.stores.map((store) => {
        if (store.key !== action.tick.store) return store;
        return {
          ...store,
          orderCount: orders.filter((order) => order.haravanId?.startsWith(`${store.key}:`)).length,
          customerCount: hadCustomer ? store.customerCount : store.customerCount + 1,
          lastSyncAt: action.tick.at,
        };
      });
      const topic = action.tick.topic;
      const topicLabel = topic.endsWith("/create") ? "Đơn mới"
        : topic.endsWith("/cancelled") ? "Đơn huỷ"
          : topic.endsWith("/paid") ? "Đơn đã thanh toán"
            : topic.endsWith("/fulfilled") ? "Đơn đã giao"
              : "Cập nhật đơn";
      return {
        ...state,
        orders,
        customers,
        haravan: {
          ...state.haravan,
          stores,
          orderCount: orders.length,
          customerCount: customers.length,
          lastSyncAt: action.tick.at,
          realtime: {
            ...state.haravan.realtime,
            state: state.haravan.realtime.state === "off" ? "live" : state.haravan.realtime.state,
            events: state.haravan.realtime.events + 1,
            lastEventAt: action.tick.at,
            source: action.tick.source,
          },
          recentEvents: [action.tick, ...state.haravan.recentEvents].slice(0, 8),
        },
        activity: [
          {
            id: uid("ACT"),
            at: action.tick.at,
            kind: "order" as const,
            title: `${topicLabel} từ ${action.tick.storeLabel}`,
            detail: `${action.order.id} · ${action.order.brand === "BOIBOI" ? "Bối Bối" : "Ụm Bò"} · ${fmtVND(action.order.total)}`,
            route: "/orders",
            tone: "ok",
          },
          ...state.activity,
        ].slice(0, 60),
        notifications: existed || Date.parse(action.tick.at) < Date.now() - 120_000
          ? state.notifications
          : notify(state, {
              title: `${topicLabel} · ${action.tick.storeLabel}`,
              body: `${action.order.id} · ${fmtVND(action.order.total)} · đồng bộ từ Haravan`,
              module: "M02",
              route: "/orders",
              severity: "P3",
              channels: ["Inbox"],
            }),
      };
    }
    case "SET_LIVE_MODE":
      return { ...state, liveMode: action.on };
    default:
      return state;
  }
}

interface Ctx {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  unread: number;
  pendingApprovals: number;
  addToast: (t: Omit<Toast, "id">) => void;
  currentUser: User;
  role: ReturnType<typeof roleDef>;
  permissions: Set<Permission>;
  can: (p: Permission) => boolean;
  canAccess: (code: string) => boolean;
  canApprove: (level: ApprovalLevel) => boolean;
  requirePermission: (p: Permission, object: string) => boolean;
  haravan: HaravanState;
  syncHaravan: (opts?: { notify?: boolean; limit?: number }) => Promise<void>;
  /** Trạng thái nguồn dữ liệu thật của từng phân hệ, tính lại theo dữ liệu hiện có. */
  moduleData: Record<string, ModuleDataInfo>;
  /** Cửa sổ cập nhật/bảo trì đang có, gồm cả lịch đã lên và lịch sử gần nhất. */
  maintenanceWindows: MaintenanceWindow[];
  /** Cửa sổ đang khóa toàn bộ phân hệ (features = ["*"]). */
  activeWholeModuleMaintenance: (code: string) => MaintenanceWindow | null;
  /** Cửa sổ đã lên lịch nhưng chưa tới giờ cho toàn bộ phân hệ. */
  upcomingWholeModuleMaintenance: (code: string) => MaintenanceWindow | null;
  /** Các cửa sổ đang khóa một phần chức năng của phân hệ. */
  activeFeatureWindows: (code: string) => MaintenanceWindow[];
  /** Cửa sổ đang ảnh hưởng tới một chức năng cụ thể (gồm cả "*"). */
  featureMaintenance: (code: string, feature: string) => MaintenanceWindow | null;
  /** Trạng thái hiệu lực của phân hệ, đã tính cửa sổ bảo trì. */
  moduleStateOf: (code: string) => ModuleState["state"];
  /** Trả về thông báo lỗi, hoặc null nếu đã mở cửa sổ thành công. */
  createMaintenance: (input: MaintenanceInput) => string | null;
  endMaintenance: (id: string, note?: string) => void;
  cancelMaintenance: (id: string, note?: string) => void;
  /* --- M32 · Quản lý Tổng hợp Zalo --- */
  /** Phân công hội thoại; trả về false nếu thiếu quyền. */
  zaloAssign: (conversationId: string, staff: { id: string; name: string }) => boolean;
  zaloUnassign: (conversationId: string) => boolean;
  zaloSaveShift: (input: {
    id?: string;
    staffId: string;
    staffName: string;
    accountIds: string[];
    weekdays: number[];
    start: string;
    end: string;
    note?: string;
    active: boolean;
  }) => boolean;
  zaloDeleteShift: (id: string) => boolean;
  zaloSetBridgeUrl: (url: string) => void;
  /** Nạp phân công + ca làm Zalo dùng chung từ máy chủ (gọi sau khi đăng nhập). */
  zaloSyncFromServer: () => Promise<void>;
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", state.theme === "dark");
    localStorage.setItem("umbo-theme", state.theme);
  }, [state.theme]);

  useEffect(() => {
    localStorage.setItem("umbo-user", state.currentUserId);
  }, [state.currentUserId]);

  useEffect(() => {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(state.users));
    } catch {
      /* bỏ qua khi trình duyệt chặn lưu trữ */
    }
  }, [state.users]);

  useEffect(() => {
    try {
      localStorage.setItem(ROLE_GRANTS_KEY, JSON.stringify(state.roleGrants));
    } catch {
      /* bỏ qua khi trình duyệt chặn lưu trữ */
    }
  }, [state.roleGrants]);

  useEffect(() => {
    try {
      localStorage.setItem(MAINTENANCE_STORAGE_KEY, JSON.stringify(state.maintenanceWindows));
    } catch {
      /* bỏ qua khi trình duyệt chặn lưu trữ */
    }
  }, [state.maintenanceWindows]);

  /**
   * Phân công + ca làm Zalo được lưu ở máy chủ (kho xác thực) để admin, quản lý
   * kênh và nhân viên chat đăng nhập ở máy nào cũng thấy cùng một hộp thư.
   * `localStorage` bên dưới chỉ còn là bản đệm ngoại tuyến.
   */
  const zaloSharedRef = useRef<{ assignments: Record<string, ZaloAssignment>; shifts: ZaloShift[] } | null>(null);
  const zaloPushTimer = useRef<number | null>(null);

  const zaloSyncFromServer = useCallback(async () => {
    try {
      const config = await authApi.zaloConfig();
      const assignments = config.assignments ?? {};
      const shifts = config.shifts ?? [];
      const hasConfig = Boolean(config.updatedAt) || Object.keys(assignments).length > 0 || shifts.length > 0;
      zaloSharedRef.current = { assignments, shifts };
      dispatch({ type: "ZALO_APPLY_SHARED", assignments, shifts, replace: hasConfig });
    } catch {
      /* chưa đăng nhập hoặc mất mạng: giữ cấu hình đang có trên máy */
    }
  }, []);

  const currentGrants = userGrantsOf(state, currentUserOf(state));
  const canWriteAssignments = currentGrants.permissions.includes("zalo.inbox.assign")
    || currentGrants.permissions.includes("zalo.channels.manage");
  const canWriteShifts = currentGrants.permissions.includes("zalo.shifts.manage");

  /** Bản vá còn chờ gửi máy chủ (gộp nhiều thao tác liên tiếp). */
  const zaloPendingRef = useRef<{
    assignments: Record<string, ZaloAssignment | null>;
    shifts: Record<string, ZaloShift | null>;
  }>({ assignments: {}, shifts: {} });

  const flushZaloConfig = useCallback(() => {
    zaloPushTimer.current = null;
    const patch = zaloPendingRef.current;
    const empty = Object.keys(patch.assignments).length === 0 && Object.keys(patch.shifts).length === 0;
    if (empty) return;
    zaloPendingRef.current = { assignments: {}, shifts: {} };
    void authApi.saveZaloConfig({
      ...(Object.keys(patch.assignments).length > 0 ? { assignments: patch.assignments } : {}),
      ...(Object.keys(patch.shifts).length > 0 ? { shifts: patch.shifts } : {}),
    })
      .then((config) => {
        const pending = zaloPendingRef.current;
        const stillPending = Object.keys(pending.assignments).length > 0 || Object.keys(pending.shifts).length > 0;
        if (!stillPending) {
          zaloSharedRef.current = { assignments: config.assignments ?? {}, shifts: config.shifts ?? [] };
        }
      })
      .catch(() => {
        // Mất mạng/hết phiên: gộp lại để lần thay đổi sau gửi tiếp, không mất thao tác.
        const pending = zaloPendingRef.current;
        zaloPendingRef.current = {
          assignments: { ...patch.assignments, ...pending.assignments },
          shifts: { ...patch.shifts, ...pending.shifts },
        };
      });
  }, []);

  /** Ghi thay đổi phân công/ca làm lên máy chủ (chỉ người có quyền mới gửi). */
  useEffect(() => {
    const synced = zaloSharedRef.current;
    if (!synced) return;
    if (!canWriteAssignments && !canWriteShifts) return;

    const assignments: Record<string, ZaloAssignment | null> = {};
    const shifts: Record<string, ZaloShift | null> = {};

    if (canWriteAssignments) {
      for (const [id, item] of Object.entries(state.zaloAssignments)) {
        const before = synced.assignments[id];
        if (!before || before.staffId !== item.staffId || before.staffName !== item.staffName || before.at !== item.at) {
          assignments[id] = item;
        }
      }
      for (const id of Object.keys(synced.assignments)) {
        if (!state.zaloAssignments[id]) assignments[id] = null;
      }
    }

    if (canWriteShifts) {
      for (const shift of state.zaloShifts) {
        const before = synced.shifts.find((item) => item.id === shift.id);
        if (!before || JSON.stringify(before) !== JSON.stringify(shift)) shifts[shift.id] = shift;
      }
      for (const shift of synced.shifts) {
        if (!state.zaloShifts.some((item) => item.id === shift.id)) shifts[shift.id] = null;
      }
    }

    if (Object.keys(assignments).length === 0 && Object.keys(shifts).length === 0) return;

    // Ghi nhận ngay để hiệu ứng không gửi lặp; bản vá chờ vẫn được gửi ở nhịp kế tiếp.
    zaloSharedRef.current = { assignments: state.zaloAssignments, shifts: state.zaloShifts };
    zaloPendingRef.current = {
      assignments: { ...zaloPendingRef.current.assignments, ...assignments },
      shifts: { ...zaloPendingRef.current.shifts, ...shifts },
    };
    if (zaloPushTimer.current) return;
    zaloPushTimer.current = window.setTimeout(flushZaloConfig, 350);
  }, [state.zaloAssignments, state.zaloShifts, canWriteAssignments, canWriteShifts, flushZaloConfig]);

  /** Cấu hình Zalo (phân công, ca làm, URL cầu nối) — bản đệm trên máy này. */
  useEffect(() => {
    try {
      const config: ZaloConfigFile = {
        assignments: state.zaloAssignments,
        shifts: state.zaloShifts,
        bridgeUrl: state.zaloBridge.baseUrl,
      };
      localStorage.setItem(ZALO_CONFIG_KEY, JSON.stringify(config));
    } catch {
      /* bỏ qua khi trình duyệt chặn lưu trữ */
    }
  }, [state.zaloAssignments, state.zaloShifts, state.zaloBridge.baseUrl]);

  /** Bản đệm danh bạ/hội thoại để lần mở sau có ngữ cảnh trước khi cầu nối trả lời. */
  useEffect(() => {
    try {
      localStorage.setItem(ZALO_CACHE_KEY, JSON.stringify({
        accounts: state.zaloAccounts,
        conversations: state.zaloConversations.slice(0, 400),
      }));
    } catch {
      /* bỏ qua khi trình duyệt chặn lưu trữ */
    }
  }, [state.zaloAccounts, state.zaloConversations]);

  /** Đồng bộ cửa sổ bảo trì giữa các tab trên cùng máy. */
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== MAINTENANCE_STORAGE_KEY) return;
      dispatch({ type: "MAINTENANCE_HYDRATE", windows: parseStoredWindows(event.newValue) });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /** Nhịp 3 giây: tự chuyển lịch → đang bảo trì → hoàn tất, không cần tải lại trang. */
  useEffect(() => {
    const timer = window.setInterval(() => {
      dispatch({ type: "MAINTENANCE_TICK", now: new Date().toISOString() });
    }, 3_000);
    return () => window.clearInterval(timer);
  }, []);

  const syncDepthRef = useRef(50);
  const syncHaravan = useCallback(async (opts?: { notify?: boolean; limit?: number }) => {
    const limit = opts?.limit ?? syncDepthRef.current;
    syncDepthRef.current = limit;
    dispatch({ type: "HARAVAN_PATCH", patch: { status: "SYNCING", error: undefined, hint: undefined } });
    try {
      const result = await runHaravanSync(limit);
      dispatch({
        type: "HARAVAN_SYNC_OK",
        orders: result.orders,
        customers: result.customers,
        stores: result.stores,
        at: result.syncedAt,
        shopDomain: result.health.shopDomain ?? undefined,
        apiBase: result.health.apiBase,
        writeEnabled: result.health.writeEnabled,
        tokenFingerprint: result.health.tokenFingerprint ?? undefined,
        remoteOrderCount: result.remoteOrderCount,
        productCount: result.productCount,
        productSample: result.productSample,
        latencyMs: result.latencyMs,
        rateLimit: result.rateLimit,
      });
      if (opts?.notify) {
        const failed = result.failures.length;
        dispatch({
          type: "TOAST_PUSH",
          toast: {
            id: uid("TST"),
            title: failed ? "Đồng bộ Haravan một phần" : "Đã đồng bộ Haravan",
            body: `${result.stores.length} cửa hàng · ${result.orders.length} đơn · ${result.customers.length} khách hàng · ${result.productCount} sản phẩm${failed ? ` · ${failed} cửa hàng lỗi` : ""}. Dữ liệu thật đã được nạp, không dùng bản mẫu.`,
            severity: failed ? "P2" : "P3",
            route: "/integrations",
          },
        });
      }
    } catch (error) {
      const haravanError = error instanceof HaravanError ? error : null;
      const message = haravanError?.message ?? (error instanceof Error ? error.message : "Lỗi không xác định");
      if (haravanError?.status === 503) {
        dispatch({
          type: "HARAVAN_PATCH",
          patch: { configured: false, status: "DISCONNECTED", error: message, hint: haravanError.hint },
        });
      } else {
        dispatch({ type: "HARAVAN_SYNC_ERROR", error: message, hint: haravanError?.hint });
      }
      if (opts?.notify) {
        dispatch({
          type: "TOAST_PUSH",
          toast: {
            id: uid("TST"),
            title: "Không đồng bộ được Haravan",
            body: `${message}${haravanError?.hint ? ` — ${haravanError.hint}` : ""}`,
            severity: "P1",
            route: "/integrations",
          },
        });
      }
    }
  }, []);

  /** Lần mở đầu tiên: kiểm tra cấu hình và tự đồng bộ nếu token đã có. */
  const haravanBootstrapped = useRef(false);
  useEffect(() => {
    if (haravanBootstrapped.current) return;
    haravanBootstrapped.current = true;
    // Không dùng cờ "cancelled": React StrictMode chạy effect hai lần ở chế độ phát triển,
    // cờ đó sẽ huỷ lần đồng bộ đầu tiên và lần thứ hai bị ref chặn.
    void (async () => {
      try {
        const health = await haravanHealth();
        dispatch({
          type: "HARAVAN_PATCH",
          patch: {
            configured: health.configured,
            shopDomain: health.shopDomain ?? undefined,
            apiBase: health.apiBase,
            publicUrl: health.publicUrl ?? undefined,
            writeEnabled: health.writeEnabled,
            tokenFingerprint: health.tokenFingerprint ?? undefined,
            stores: health.stores.map((store) => ({
              key: store.key,
              label: store.label,
              domain: store.domain ?? undefined,
              tokenFingerprint: store.tokenFingerprint ?? undefined,
              webhookConfigured: store.webhookConfigured,
              webhookUrl: store.webhookUrl ?? undefined,
              webhookHits: store.webhookHits,
              pollHits: store.pollHits,
              lastWebhookAt: store.lastWebhookAt ?? undefined,
              status: "PENDING" as const,
              orderCount: 0,
              customerCount: 0,
              productCount: 0,
            })),
            status: health.configured ? "CHECKING" : "DISCONNECTED",
          },
        });
        if (health.configured) await syncHaravan();
      } catch {
        dispatch({ type: "HARAVAN_PATCH", patch: { status: "DISCONNECTED" } });
      }
    })();
  }, [syncHaravan]);

  /** Kênh thời gian thực: SSE đẩy đơn mới/cập nhật ngay khi Haravan báo. */
  useEffect(() => {
    if (!state.haravan.configured) return;
    const decorate = state.haravan.stores.length > 1;
    dispatch({ type: "HARAVAN_REALTIME", patch: { state: "connecting", transport: "sse" } });
    const close = subscribeHaravanLive({
      onOpen: () => dispatch({ type: "HARAVAN_REALTIME", patch: { state: "live", transport: "sse" } }),
      onHello: (hello) => {
        dispatch({ type: "HARAVAN_HELLO", hello });
        dispatch({
          type: "HARAVAN_REALTIME",
          patch: { state: "live", transport: "sse", pollMs: hello.pollMs },
        });
      },
      onEvent: (event) => {
        const mapped = mapHaravanLiveOrder(event.store, event.storeLabel, event.order, decorate);
        dispatch({
          type: "HARAVAN_LIVE",
          order: mapped.order,
          customer: mapped.customer,
          tick: {
            orderId: mapped.order.id,
            store: event.store,
            storeLabel: event.storeLabel,
            topic: event.topic,
            at: event.at,
            source: event.source,
          },
        });
      },
      onError: () => dispatch({ type: "HARAVAN_REALTIME", patch: { state: "polling", transport: "poll" } }),
    });
    return close;
  }, [state.haravan.configured, state.haravan.stores.length]);

  /**
   * Đồng bộ nền dự phòng: realtime đang sống thì chỉ quét lại mỗi 2 phút,
   * mất SSE thì quay về 20 giây. Bỏ qua khi tab đang ẩn.
   */
  useEffect(() => {
    if (state.haravan.status !== "CONNECTED") return;
    const interval = state.haravan.realtime.state === "live" ? 120_000 : 20_000;
    const timer = window.setInterval(() => {
      if (!document.hidden) void syncHaravan();
    }, interval);
    return () => window.clearInterval(timer);
  }, [state.haravan.status, state.haravan.realtime.state, syncHaravan]);

  const pendingApprovals = state.approvals.filter((a) => a.status === "PENDING").length;

  const moduleData = useMemo(() => {
    const snapshot: DataSnapshot = {
      haravanConfigured: state.haravan.configured,
      haravanStatus: state.haravan.status,
      orders: state.orders.length,
      customers: state.customers.length,
      products: state.haravan.productSample.length,
      approvals: state.approvals.length,
      incidents: state.incidents.length,
      runs: state.runs.length,
      notifications: state.notifications.length,
      shipments: state.orders.reduce((sum, order) => sum + (order.fulfillments?.length ?? 0), 0),
      users: state.users.length,
    };
    return buildModuleData(snapshot);
  }, [
    state.haravan.configured,
    state.haravan.status,
    state.orders,
    state.customers.length,
    state.haravan.productSample.length,
    state.approvals.length,
    state.incidents.length,
    state.runs.length,
    state.notifications.length,
    state.users.length,
  ]);

  const addToast = (t: Omit<Toast, "id">) => dispatch({ type: "TOAST_PUSH", toast: { ...t, id: uid("TST") } });

  const currentUser = currentUserOf(state);
  const role = roleDef(currentUser.role);
  const effectiveGrants = useMemo(() => userGrantsOf(state, currentUser), [state.users, state.roleGrants, currentUser]);
  const permissions = useMemo(() => new Set(effectiveGrants.permissions), [effectiveGrants]);
  const can = (p: Permission) => permissions.has(p);
  const canAccess = (code: string) => effectiveGrants.modules.includes(code);
  const unread = state.notifications.filter((n) => !n.read && canAccess(n.module)).length;
  const canApprove = (level: ApprovalLevel) => canApproveLevel(currentUser.role, level);
  const requirePermission = (p: Permission, object: string) => {
    const allowed = permissions.has(p);
    if (!allowed) {
      dispatch({ type: "PERMISSION_DENIED", permission: p, object });
      addToast({
        title: "Không đủ quyền",
        body: `Tài khoản “${currentUser.name}” (${currentUser.role}) không có quyền “${PERMISSION_LABELS[p]}”. Liên hệ Quản trị hệ thống nếu cần cấp quyền.`,
        severity: "P2",
        route: "/iam",
      });
    }
    return allowed;
  };

  const activeWholeModuleMaintenance = (code: string) => {
    const now = Date.now();
    return state.maintenanceWindows.find((window) =>
      window.module === code && window.features.includes(WHOLE_MODULE_FEATURE) && isWindowActive(window, now)
    ) ?? null;
  };

  const upcomingWholeModuleMaintenance = (code: string) => {
    const now = Date.now();
    return state.maintenanceWindows.find((window) =>
      window.module === code && window.features.includes(WHOLE_MODULE_FEATURE) && isWindowScheduled(window, now)
    ) ?? null;
  };

  const activeFeatureWindows = (code: string) => {
    const now = Date.now();
    return state.maintenanceWindows.filter((window) =>
      window.module === code &&
      !window.features.includes(WHOLE_MODULE_FEATURE) &&
      isWindowActive(window, now)
    );
  };

  const featureMaintenance = (code: string, feature: string) => {
    const now = Date.now();
    return state.maintenanceWindows.find((window) =>
      window.module === code &&
      isWindowActive(window, now) &&
      (window.features.includes(WHOLE_MODULE_FEATURE) || window.features.includes(feature))
    ) ?? null;
  };

  const moduleStateOf = (code: string): ModuleState["state"] => {
    if (activeWholeModuleMaintenance(code)) return "MAINTENANCE";
    return state.modules.find((module) => module.code === code)?.state ?? "ACTIVE";
  };

  const createMaintenance = (input: MaintenanceInput): string | null => {
    if (!can("system.maintenance")) {
      dispatch({ type: "PERMISSION_DENIED", permission: "system.maintenance", object: "Mở cửa sổ cập nhật" });
      addToast({
        title: "Không đủ quyền",
        body: `Tài khoản “${currentUser.name}” (${currentUser.role}) không có quyền “${PERMISSION_LABELS["system.maintenance"]}”. Cần vai trò IT/Kỹ sư hệ thống hoặc Quản trị hệ thống.`,
        severity: "P2",
        route: "/iam",
      });
      return "Không đủ quyền mở cửa sổ cập nhật.";
    }
    if (!moduleByCode[input.module]) return "Phân hệ không hợp lệ.";
    if (!input.features.length) return "Chọn ít nhất một chức năng cần bảo trì.";
    if (!input.title.trim()) return "Nhập tiêu đề cập nhật để người dùng hiểu đang diễn ra việc gì.";
    const start = Date.parse(input.startsAt);
    const end = Date.parse(input.endsAt);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return "Thời gian bắt đầu/kết thúc không hợp lệ.";
    if (end <= start) return "Thời điểm kết thúc phải sau thời điểm bắt đầu.";
    if (end <= Date.now()) return "Thời điểm kết thúc phải ở tương lai thì cửa sổ mới có hiệu lực.";
    const window = buildWindow(input, currentUser.name, state.maintenanceWindows.length);
    dispatch({ type: "MAINTENANCE_CREATE", window });
    return null;
  };

  const endMaintenance = (id: string, note?: string) => {
    if (!can("system.maintenance")) {
      requirePermission("system.maintenance", "Kết thúc cửa sổ cập nhật");
      return;
    }
    dispatch({ type: "MAINTENANCE_END", id, actor: currentUser.name, note });
  };

  const cancelMaintenance = (id: string, note?: string) => {
    if (!can("system.maintenance")) {
      requirePermission("system.maintenance", "Huỷ cửa sổ cập nhật");
      return;
    }
    dispatch({ type: "MAINTENANCE_CANCEL", id, actor: currentUser.name, note });
  };

  /* ---------------- M32 · Quản lý Tổng hợp Zalo ---------------- */

  const zaloAssign = (conversationId: string, staff: { id: string; name: string }) => {
    if (!can("zalo.inbox.assign") && !can("zalo.channels.manage")) {
      requirePermission("zalo.inbox.assign", "Phân công hội thoại Zalo");
      return false;
    }
    dispatch({ type: "ZALO_ASSIGN", conversationId, staffId: staff.id, staffName: staff.name });
    return true;
  };

  const zaloUnassign = (conversationId: string) => {
    if (!can("zalo.inbox.assign") && !can("zalo.channels.manage")) {
      requirePermission("zalo.inbox.assign", "Bỏ phân công hội thoại Zalo");
      return false;
    }
    dispatch({ type: "ZALO_UNASSIGN", conversationId });
    return true;
  };

  const zaloSaveShift: Ctx["zaloSaveShift"] = (input) => {
    if (!can("zalo.shifts.manage")) {
      requirePermission("zalo.shifts.manage", "Cấu hình ca làm Zalo");
      return false;
    }
    const member = state.users.find((u) => u.id === input.staffId);
    if (!member || member.status !== "ACTIVE" || !member.role.includes("Nhân viên chat Zalo")) {
      addToast({
        title: "Không xếp ca được",
        body: "Ca làm chỉ dành cho nhân viên có vai trò “Nhân viên chat Zalo”.",
        severity: "P2",
        route: "/zalo-hub",
      });
      return false;
    }
    const shift: ZaloShift = {
      id: input.id ?? uid("ZSHIFT"),
      staffId: input.staffId,
      staffName: input.staffName,
      accountIds: input.accountIds,
      weekdays: input.weekdays,
      start: input.start,
      end: input.end,
      note: input.note,
      active: input.active,
      createdAt: new Date().toISOString(),
      createdBy: currentUser.name,
    };
    dispatch({ type: "ZALO_SHIFT_SAVE", shift });
    return true;
  };

  const zaloDeleteShift = (id: string) => {
    if (!can("zalo.shifts.manage")) {
      requirePermission("zalo.shifts.manage", "Xoá ca làm Zalo");
      return false;
    }
    dispatch({ type: "ZALO_SHIFT_DELETE", id });
    return true;
  };

  const zaloSetBridgeUrl = (url: string) => {
    dispatch({ type: "ZALO_BRIDGE", patch: { baseUrl: url.replace(/\/+$/, ""), status: "unknown", error: undefined } });
  };

  const value = useMemo(
    () => ({
      state, dispatch, unread, pendingApprovals, addToast, currentUser, role, permissions,
      can, canAccess, canApprove, requirePermission, haravan: state.haravan, syncHaravan, moduleData,
      maintenanceWindows: state.maintenanceWindows,
      activeWholeModuleMaintenance, upcomingWholeModuleMaintenance, activeFeatureWindows,
      featureMaintenance, moduleStateOf, createMaintenance, endMaintenance, cancelMaintenance,
      zaloAssign, zaloUnassign, zaloSaveShift, zaloDeleteShift, zaloSetBridgeUrl, zaloSyncFromServer,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, unread, pendingApprovals, currentUser, role, permissions, syncHaravan, moduleData, state.maintenanceWindows, zaloSyncFromServer],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp phải được dùng bên trong AppProvider");
  return ctx;
}
