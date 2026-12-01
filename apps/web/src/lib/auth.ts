/**
 * Chính sách mật khẩu & tiện ích xác thực phía giao diện.
 *
 * Lưu ý: từ bản chạy máy chủ, mật khẩu, bí mật TOTP và phiên đăng nhập **không**
 * còn nằm trong trình duyệt. Việc băm/kiểm tra mật khẩu do `vite.auth.ts` thực
 * hiện bằng scrypt trên máy chủ; tệp này chỉ giữ quy tắc hiển thị và kiểm tra
 * sớm để báo lỗi ngay trong biểu mẫu.
 */

/** Email của tài khoản quản trị gốc (mật khẩu do người triển khai đặt lần đầu). */
export const DEFAULT_ADMIN_EMAIL = "admin@umbomilk.local";

export const PASSWORD_MIN_LENGTH = 8;

export const LAST_EMAIL_KEY = "umbo-last-email";

export interface PasswordCheck {
  id: string;
  label: string;
  ok: boolean;
}

export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { id: "length", label: `Tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`, ok: password.length >= PASSWORD_MIN_LENGTH },
    { id: "upper", label: "Có chữ in hoa (A–Z)", ok: /[A-Z]/.test(password) },
    { id: "lower", label: "Có chữ thường (a–z)", ok: /[a-z]/.test(password) },
    { id: "digit", label: "Có chữ số (0–9)", ok: /\d/.test(password) },
    { id: "special", label: "Có ký tự đặc biệt (!@#$…)", ok: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function passwordValid(password: string): boolean {
  return passwordChecks(password).every((check) => check.ok);
}

/** 0–5, dùng cho thanh đo độ mạnh. */
export function passwordScore(password: string): number {
  if (!password) return 0;
  return passwordChecks(password).filter((check) => check.ok).length;
}

const PASSWORD_LABELS = ["Chưa nhập", "Rất yếu", "Yếu", "Trung bình", "Mạnh", "Rất mạnh"] as const;

export function passwordStrength(password: string): { score: number; label: string; tone: string } {
  const score = passwordScore(password);
  const tone = score <= 1 ? "danger" : score === 2 ? "warn" : score === 3 ? "info" : score === 4 ? "brand" : "ok";
  return { score, label: PASSWORD_LABELS[score] ?? "Rất mạnh", tone };
}

export function readLastEmail(): string {
  if (typeof localStorage === "undefined") return "";
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeLastEmail(email: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LAST_EMAIL_KEY, email);
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

/**
 * Dọn dấu vết xác thực của bản chạy cũ (khi còn lưu mật khẩu trong trình duyệt).
 *
 * Các khóa này không còn được đọc ở bất kỳ đâu; xóa để không còn bản sao mật
 * khẩu/bí mật 2FA nằm lại trên máy người dùng.
 */
export function purgeLegacyAuthStorage(): void {
  if (typeof localStorage === "undefined") return;
  try {
    for (const key of ["umbo-auth-v1", "umbo-auth-v2", "umbo-session-v1", "umbo-session-v2"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
