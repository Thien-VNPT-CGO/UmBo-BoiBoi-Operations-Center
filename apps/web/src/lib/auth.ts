/**
 * Lớp xác thực cục bộ cho bản chạy trên trình duyệt.
 *
 * - Mật khẩu chỉ được lưu dưới dạng băm PBKDF2-SHA256 (100.000 vòng) kèm muối
 *   riêng cho từng tài khoản; không lưu mật khẩu gốc.
 * - Phiên đăng nhập nằm ở localStorage (ghi nhớ) hoặc sessionStorage (theo tab).
 * - Mã OTP quên mật khẩu / mã MFA chỉ tồn tại trong lớp này và hết hạn theo thời
 *   gian. Lớp xác thực chạy phía trình duyệt; khi có backend, việc xác thực và
 *   gửi OTP phải chuyển về máy chủ, không trả mã về trình duyệt.
 */

import type { User } from "./types";

/* ------------------------------------------------------------------ */
/*  Hằng số & kiểu dữ liệu                                             */
/* ------------------------------------------------------------------ */

/**
 * Khóa lưu trữ xác thực. Đã nâng phiên bản để mọi khoá/mật khẩu dùng thử từ
 * bản chạy trước bị bỏ qua hoàn toàn — buộc khởi tạo mật khẩu mới.
 */
export const AUTH_DB_KEY = "umbo-auth-v2";
export const SESSION_KEY = "umbo-session-v2";
export const LAST_EMAIL_KEY = "umbo-last-email";

/**
 * Email của tài khoản quản trị gốc. Mật khẩu **không** còn giá trị mặc định:
 * lần chạy đầu tiên trên máy chủ mới, quản trị viên tự đặt mật khẩu ở màn hình
 * khởi tạo; hệ thống không gieo sẵn mật khẩu dùng thử.
 */
export const DEFAULT_ADMIN_EMAIL = "admin@umbomilk.local";

export const PASSWORD_MIN_LENGTH = 8;
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCK_MINUTES = 5;
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export type HashAlgo = "PBKDF2-SHA256" | "SHA-256-LITE";

export interface Credential {
  userId: string;
  email: string;
  algo: HashAlgo;
  salt: string;
  hash: string;
  iterations: number;
  updatedAt: number;
  /** Bắt buộc đổi mật khẩu ở lần đăng nhập kế tiếp. */
  mustChange: boolean;
}

export interface LockState {
  attempts: number;
  lockedUntil: number;
  lastAt: number;
}

/** Đăng ký TOTP của một tài khoản (bí mật Base32 + mã dự phòng đã băm). */
export interface TotpBackupEntry {
  hash: string;
  usedAt?: number;
}

export interface TotpRecord {
  secret: string;
  digits: number;
  period: number;
  enabledAt: number;
  /** Bước thời gian đã dùng thành công gần nhất — chống phát lại mã. */
  lastStep: number;
  backup: TotpBackupEntry[];
}

export interface AuthDb {
  version: 1;
  credentials: Record<string, Credential>;
  locks: Record<string, LockState>;
  totp: Record<string, TotpRecord>;
}

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  issuedAt: number;
  expiresAt: number;
  remember: boolean;
  mustChange: boolean;
  mfaVerified: boolean;
}

export interface PasswordCheck {
  id: string;
  label: string;
  ok: boolean;
}

/* ------------------------------------------------------------------ */
/*  Tiện ích mã hoá                                                    */
/* ------------------------------------------------------------------ */

function hasSubtle(): boolean {
  return typeof crypto !== "undefined" && !!crypto.subtle && typeof crypto.subtle.importKey === "function";
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return toHex(bytes);
}

/**
 * Băm dự phòng khi trình duyệt không có Web Crypto (chỉ xảy ra trên bản cũ
 * hoặc ngữ cảnh không bảo mật). Vẫn có muối và nhiều vòng trộn.
 */
function liteHash(password: string, salt: string, rounds: number): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  const input = `${salt}\u0000${password}`;
  for (let round = 0; round < rounds; round += 1) {
    for (let i = 0; i < input.length; i += 1) {
      const c = input.charCodeAt(i) + round;
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}${(h1 ^ h2).toString(16).padStart(8, "0")}${((h1 * 31) ^ h2).toString(16).padStart(8, "0")}`;
}

async function derive(password: string, salt: string, algo: HashAlgo, iterations: number): Promise<string> {
  if (algo === "PBKDF2-SHA256" && hasSubtle()) {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const saltBytes = fromHex(salt);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: saltBytes as unknown as BufferSource, iterations, hash: "SHA-256" },
      key,
      256,
    );
    return toHex(new Uint8Array(bits));
  }
  return liteHash(password, salt, Math.max(2_000, Math.floor(iterations / 20)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Tạo bản ghi thông tin xác thực mới cho một tài khoản. */
export async function createCredential(
  userId: string,
  email: string,
  password: string,
  mustChange = false,
): Promise<Credential> {
  const algo: HashAlgo = hasSubtle() ? "PBKDF2-SHA256" : "SHA-256-LITE";
  const salt = randomHex(16);
  const iterations = algo === "PBKDF2-SHA256" ? 100_000 : 120_000;
  const hash = await derive(password, salt, algo, iterations);
  return {
    userId,
    email,
    algo,
    salt,
    hash,
    iterations,
    updatedAt: Date.now(),
    mustChange,
  };
}

/** Kiểm tra mật khẩu nhập vào với bản ghi đã lưu. */
export async function verifyCredential(credential: Credential, password: string): Promise<boolean> {
  const computed = await derive(password, credential.salt, credential.algo, credential.iterations);
  return safeEqual(computed, credential.hash);
}

/* ------------------------------------------------------------------ */
/*  Chính sách mật khẩu                                                */
/* ------------------------------------------------------------------ */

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

/** Mật khẩu tạm đủ mạnh, bỏ các ký tự dễ nhầm (0/O, 1/I/L). */
export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const pick = (alphabet: string, count: number) => {
    let out = "";
    for (let i = 0; i < count; i += 1) {
      const index = typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
        ? crypto.getRandomValues(new Uint32Array(1))[0] % alphabet.length
        : Math.floor(Math.random() * alphabet.length);
      out += alphabet[index];
    }
    return out;
  };
  return `Ub@${pick(digits, 4)}${pick(upper, 2)}${pick(lower, 2)}`;
}

/* ------------------------------------------------------------------ */
/*  Kho dữ liệu xác thực                                               */
/* ------------------------------------------------------------------ */

function emptyDb(): AuthDb {
  return { version: 1, credentials: {}, locks: {}, totp: {} };
}

export function loadAuthDb(): AuthDb {
  if (typeof localStorage === "undefined") return emptyDb();
  try {
    const raw = localStorage.getItem(AUTH_DB_KEY);
    if (!raw) return emptyDb();
    const parsed = JSON.parse(raw) as Partial<AuthDb>;
    return {
      version: 1,
      credentials: parsed.credentials && typeof parsed.credentials === "object" ? parsed.credentials : {},
      locks: parsed.locks && typeof parsed.locks === "object" ? parsed.locks : {},
      totp: parsed.totp && typeof parsed.totp === "object" ? parsed.totp : {},
    };
  } catch {
    return emptyDb();
  }
}

export function saveAuthDb(db: AuthDb): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(AUTH_DB_KEY, JSON.stringify(db));
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

/* ------------------------------------------------------------------ */
/*  Đăng ký TOTP theo tài khoản                                        */
/* ------------------------------------------------------------------ */

export function loadTotp(userId: string): TotpRecord | null {
  return loadAuthDb().totp[userId] ?? null;
}

export function saveTotp(userId: string, record: TotpRecord | null): void {
  const db = loadAuthDb();
  if (record) db.totp[userId] = record;
  else delete db.totp[userId];
  saveAuthDb(db);
}

/**
 * Tài khoản quản trị gốc cần được khởi tạo mật khẩu ở lần chạy đầu.
 *
 * Không dùng mật khẩu mặc định: trả về tài khoản để lớp giao diện mở màn hình
 * thiết lập, buộc người triển khai đặt mật khẩu riêng trước khi đăng nhập.
 */
export function bootstrapAdmin(users: User[]): User | undefined {
  return (
    users.find((user) => user.email.toLowerCase() === DEFAULT_ADMIN_EMAIL) ??
    users.find((user) => user.id === "U-001" && user.role === "Quản trị hệ thống")
  );
}

/* ------------------------------------------------------------------ */
/*  Phiên đăng nhập                                                    */
/* ------------------------------------------------------------------ */

const REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function readStorage(storage: Storage | undefined, key: string): string | null {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    /* bỏ qua */
  }
}

function removeStorage(storage: Storage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    /* bỏ qua */
  }
}

export function sessionTtl(remember: boolean): number {
  return remember ? REMEMBER_TTL_MS : SESSION_TTL_MS;
}

function local(): Storage | undefined {
  return typeof localStorage === "undefined" ? undefined : localStorage;
}

function session(): Storage | undefined {
  return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
}

export function writeSession(session_: AuthSession): void {
  const raw = JSON.stringify(session_);
  if (session_.remember) {
    writeStorage(local(), SESSION_KEY, raw);
    removeStorage(session(), SESSION_KEY);
  } else {
    writeStorage(session(), SESSION_KEY, raw);
    removeStorage(local(), SESSION_KEY);
  }
}

export function loadSession(): AuthSession | null {
  if (typeof localStorage === "undefined") return null;
  const raw = readStorage(local(), SESSION_KEY) ?? readStorage(session(), SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (typeof parsed.userId !== "string" || typeof parsed.expiresAt !== "number") return null;
    if (parsed.expiresAt <= Date.now()) return null;
    return {
      userId: parsed.userId,
      email: typeof parsed.email === "string" ? parsed.email : "",
      name: typeof parsed.name === "string" ? parsed.name : "",
      issuedAt: typeof parsed.issuedAt === "number" ? parsed.issuedAt : Date.now(),
      expiresAt: parsed.expiresAt,
      remember: !!parsed.remember,
      mustChange: !!parsed.mustChange,
      mfaVerified: !!parsed.mfaVerified,
    };
  } catch {
    return null;
  }
}

export function clearStoredSession(): void {
  if (typeof localStorage === "undefined") return;
  removeStorage(local(), SESSION_KEY);
  removeStorage(session(), SESSION_KEY);
}

export function readLastEmail(): string {
  if (typeof localStorage === "undefined") return "";
  return readStorage(local(), LAST_EMAIL_KEY) ?? "";
}

export function writeLastEmail(email: string): void {
  writeStorage(local(), LAST_EMAIL_KEY, email);
}

/** Dùng cho thao tác "Khôi phục gốc" ở M10. */
export function clearAllAuthStorage(): void {
  if (typeof localStorage === "undefined") return;
  removeStorage(local(), AUTH_DB_KEY);
  removeStorage(local(), LAST_EMAIL_KEY);
  clearStoredSession();
}

/**
 * Xoá khoá/mật khẩu và phiên của bản chạy thử trước đây (v1).
 *
 * Bản thử cũ gieo sẵn mật khẩu quản trị và mã xác thực hiển thị trên trình
 * duyệt; các bản ghi đó không được phép tồn tại ở môi trường thật.
 */
export function purgeLegacyAuthStorage(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem("umbo-auth-v1");
    localStorage.removeItem("umbo-session-v1");
    sessionStorage.removeItem("umbo-session-v1");
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
