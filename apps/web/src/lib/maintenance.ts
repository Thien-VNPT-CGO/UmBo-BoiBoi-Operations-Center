import type {
  MaintenanceInput, MaintenanceKind, MaintenanceStatus, MaintenanceWindow,
} from "./types";
import { uid } from "./utils";

export const MAINTENANCE_STORAGE_KEY = "umbo-maintenance-v1";

export const MAINTENANCE_KIND_LABEL: Record<MaintenanceKind, string> = {
  FEATURE: "Cập nhật tính năng",
  FIX: "Sửa lỗi",
  HOTFIX: "Hotfix khẩn",
  DEPLOY: "Triển khai phiên bản",
};

export const MAINTENANCE_STATUS_LABEL: Record<MaintenanceStatus, string> = {
  SCHEDULED: "Đã lên lịch",
  ACTIVE: "Đang bảo trì",
  COMPLETED: "Đã hoàn tất",
  CANCELLED: "Đã huỷ",
};

export const MAINTENANCE_KIND_TONE: Record<MaintenanceKind, string> = {
  FEATURE: "violet",
  FIX: "warn",
  HOTFIX: "danger",
  DEPLOY: "info",
};

export function isWindowActive(window: MaintenanceWindow, now = Date.now()): boolean {
  if (window.status === "CANCELLED" || window.status === "COMPLETED") return false;
  const start = Date.parse(window.startsAt);
  const end = Date.parse(window.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return now >= start && now < end;
}

export function isWindowScheduled(window: MaintenanceWindow, now = Date.now()): boolean {
  if (window.status !== "SCHEDULED") return false;
  const start = Date.parse(window.startsAt);
  const end = Date.parse(window.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return now < start && now < end;
}

/** Trạng thái hiệu lực tại thời điểm hiện tại, kể cả khi bản ghi chưa được tick. */
export function effectiveStatus(window: MaintenanceWindow, now = Date.now()): MaintenanceStatus {
  if (window.status === "CANCELLED" || window.status === "COMPLETED") return window.status;
  const start = Date.parse(window.startsAt);
  const end = Date.parse(window.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return window.status;
  if (now >= end) return "COMPLETED";
  if (now >= start) return "ACTIVE";
  return "SCHEDULED";
}

/** Cập nhật trạng thái đã lưu theo thời gian; trả về null nếu không có gì đổi. */
export function reconcileWindow(window: MaintenanceWindow, now = Date.now()): MaintenanceWindow | null {
  const next = effectiveStatus(window, now);
  if (next === window.status) return null;
  const at = new Date(now).toISOString();
  if (next === "ACTIVE") {
    return { ...window, status: next, startedAt: window.startedAt ?? window.startsAt, updatedAt: at };
  }
  if (next === "COMPLETED") {
    return { ...window, status: next, completedAt: at, updatedAt: at };
  }
  return { ...window, status: next, updatedAt: at };
}

export function progressOf(window: MaintenanceWindow, now = Date.now()): number {
  const start = Date.parse(window.startsAt);
  const end = Date.parse(window.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
}

/** "12:34" khi dưới 1 giờ, "2h 05m" khi dài hơn. */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return "đang hoàn tất";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatWindowTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit",
  });
}

/** Giá trị cho input datetime-local, theo giờ máy người dùng. */
export function toDateTimeLocal(iso: string | number | Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocal(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function defaultMaintenanceInput(module = "M02"): MaintenanceInput {
  const start = new Date();
  const end = new Date(start.getTime() + 30 * 60_000);
  return {
    title: "",
    detail: "",
    kind: "FIX",
    module,
    features: ["*"],
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    note: "",
  };
}

let windowCounter = 0;

export function buildWindow(input: MaintenanceInput, createdBy: string, existingCount: number): MaintenanceWindow {
  const now = new Date();
  const year = now.getFullYear();
  const sequence = String(existingCount + 1 + windowCounter++).padStart(3, "0");
  const status = effectiveStatus({
    id: "", code: "", title: input.title, detail: input.detail, kind: input.kind,
    module: input.module, features: input.features, startsAt: input.startsAt, endsAt: input.endsAt,
    status: "SCHEDULED", createdBy, createdAt: now.toISOString(), updatedAt: now.toISOString(),
  });
  return {
    id: uid("MW"),
    code: `MW-${year}-${sequence}`,
    title: input.title.trim(),
    detail: input.detail.trim(),
    kind: input.kind,
    module: input.module,
    features: input.features.length ? input.features : ["*"],
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    status,
    createdBy,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    startedAt: status === "ACTIVE" ? input.startsAt : undefined,
    note: input.note?.trim() || undefined,
  };
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Đọc danh sách cửa sổ từ localStorage, bỏ bản ghi hỏng thay vì làm sập ứng dụng. */
export function parseStoredWindows(raw: string | null): MaintenanceWindow[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const out: MaintenanceWindow[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const value = item as Record<string, unknown>;
      const id = asString(value.id);
      const module = asString(value.module);
      const startsAt = asString(value.startsAt);
      const endsAt = asString(value.endsAt);
      if (!id || !module || !startsAt || !endsAt) continue;
      const features = Array.isArray(value.features)
        ? value.features.filter((feature): feature is string => typeof feature === "string" && feature.length > 0)
        : ["*"];
      const status = ["SCHEDULED", "ACTIVE", "COMPLETED", "CANCELLED"].includes(String(value.status))
        ? value.status as MaintenanceStatus
        : "SCHEDULED";
      const window: MaintenanceWindow = {
        id,
        code: asString(value.code) ?? id,
        title: asString(value.title) ?? "Cập nhật hệ thống",
        detail: asString(value.detail) ?? "",
        kind: ["FEATURE", "FIX", "HOTFIX", "DEPLOY"].includes(String(value.kind))
          ? value.kind as MaintenanceKind
          : "FIX",
        module,
        features: features.length ? features : ["*"],
        startsAt,
        endsAt,
        status,
        createdBy: asString(value.createdBy) ?? "IT",
        createdAt: asString(value.createdAt) ?? startsAt,
        updatedAt: asString(value.updatedAt) ?? startsAt,
        startedAt: asString(value.startedAt),
        completedAt: asString(value.completedAt),
        cancelledAt: asString(value.cancelledAt),
        note: asString(value.note),
      };
      const reconciled = reconcileWindow(window, now);
      out.push(reconciled ?? window);
    }
    return out;
  } catch {
    return [];
  }
}

export function sortWindows(windows: MaintenanceWindow[]): MaintenanceWindow[] {
  return [...windows].sort((a, b) => {
    const rank = (window: MaintenanceWindow) => (window.status === "ACTIVE" ? 0 : window.status === "SCHEDULED" ? 1 : 2);
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return Date.parse(a.startsAt) - Date.parse(b.startsAt);
  });
}
