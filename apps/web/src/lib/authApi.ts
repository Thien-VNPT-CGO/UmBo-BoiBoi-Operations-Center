/**
 * Cầu nối tới máy chủ xác thực (`/api/auth/*`).
 *
 * Toàn bộ mật khẩu, bí mật TOTP và phiên đăng nhập nằm ở máy chủ. Trình duyệt
 * chỉ giữ cookie HttpOnly do máy chủ đặt; JavaScript không đọc được cookie này
 * và không có bản sao mật khẩu nào trong localStorage.
 */
import type { User, ZaloAssignment, ZaloShift } from "./types";

export interface ApiSession {
  userId: string;
  email: string;
  name: string;
  role: string;
  issuedAt: number;
  expiresAt: number;
  remember: boolean;
  mustChange: boolean;
  mfaVerified: boolean;
}

export interface ApiPendingMfa {
  id: string;
  userId: string;
  mode: "totp" | "enroll";
  /** Chỉ có ở chế độ đăng ký lần đầu; dùng để vẽ mã QR. */
  secret?: string;
  /** Mã dự phòng dạng bản rõ, chỉ trả về một lần. */
  backupCodes?: string[];
  expiresAt: number;
  attempts: number;
}

export interface ApiTotpStatus {
  enrolled: boolean;
  enabledAt?: number;
  backupRemaining: number;
  backupTotal: number;
}

export interface ApiDirectory {
  users: User[];
  credentials: Record<string, true>;
  totp: Record<string, ApiTotpStatus>;
}

export class AuthApiError extends Error {
  readonly status: number;
  readonly lockedUntil?: number;

  constructor(message: string, status: number, lockedUntil?: number) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
    this.lockedUntil = lockedUntil;
  }
}

interface ApiEnvelope {
  ok?: boolean;
  error?: string;
  lockedUntil?: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/auth${path}`, {
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch {
    throw new AuthApiError("Không kết nối được dịch vụ xác thực. Kiểm tra máy chủ rồi thử lại.", 0);
  }

  let data: (ApiEnvelope & Record<string, unknown>) | null = null;
  try {
    data = (await response.json()) as ApiEnvelope & Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!response.ok || data?.ok === false) {
    const message = typeof data?.error === "string" && data.error
      ? data.error
      : `Dịch vụ xác thực trả lỗi ${response.status}.`;
    throw new AuthApiError(
      message,
      response.status,
      typeof data?.lockedUntil === "number" ? data.lockedUntil : undefined,
    );
  }
  return (data ?? {}) as T;
}

const post = <T,>(path: string, body: unknown) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export const authApi = {
  session: () =>
    request<{ setupRequired: boolean; session: ApiSession | null }>("/session"),

  setup: (password: string, token: string) =>
    post<{ stage: "mfa"; pending: ApiPendingMfa }>("/setup", { password, token }),

  login: (email: string, password: string, remember: boolean) =>
    post<{ stage: "mfa"; pending: ApiPendingMfa } | { stage: "session"; session: ApiSession }>(
      "/login",
      { email, password, remember },
    ),

  mfa: (pendingId: string, code: string) =>
    post<{ stage: "session"; session: ApiSession }>("/mfa", { pendingId, code }),

  logout: () => post<{ ok: true }>("/logout", {}),

  changePassword: (current: string, next: string) =>
    post<{ session?: ApiSession }>("/password", { current, next }),

  temporaryPassword: (userId: string) => post<{ password: string }>("/password/temp", { userId }),

  totpBegin: () => post<{ secret: string }>("/totp/begin", {}),
  totpEnable: (secret: string, code: string) =>
    post<{ backupCodes: string[] }>("/totp/enable", { secret, code }),
  totpDisable: (password: string, code: string) => post<{ ok: true }>("/totp/disable", { password, code }),
  totpRegenerate: (password: string, code: string) =>
    post<{ backupCodes: string[] }>("/totp/regenerate", { password, code }),
  totpReset: (userId: string) => post<{ ok: true }>("/totp/reset", { userId }),

  users: () =>
    request<{ users: User[]; credentials: Record<string, true>; totp: Record<string, ApiTotpStatus> }>("/users"),

  syncUsers: (users: User[]) => post<{ users: User[] }>("/users/sync", { users }),

  /**
   * Cấu hình cầu nối Zalo dùng chung (chạy trên máy chủ, sau HTTPS).
   * Chỉ trả về khi phiên hợp lệ và tài khoản được xem M32.
   */
  bridgeConfig: () =>
    request<{ baseUrl: string | null; token: string | null }>("/bridge"),

  /**
   * Cấu hình hộp thư Zalo dùng chung (phân công + ca làm), lưu ở máy chủ.
   * Mọi tài khoản có quyền xem M32 đều đọc được; chỉ người có quyền phân công
   * hoặc xếp ca mới ghi được.
   */
  zaloConfig: () =>
    request<{ assignments: Record<string, ZaloAssignment>; shifts: ZaloShift[]; updatedAt: string }>("/zalo-config"),

  /**
   * Ghi bản vá phân công/ca làm. Giá trị `null` là bỏ phân công/xoá ca.
   */
  saveZaloConfig: (patch: {
    assignments?: Record<string, ZaloAssignment | null>;
    shifts?: Record<string, ZaloShift | null>;
  }) =>
    request<{ assignments: Record<string, ZaloAssignment>; shifts: ZaloShift[]; updatedAt: string }>(
      "/zalo-config",
      { method: "POST", body: JSON.stringify(patch ?? {}) },
    ),
};
