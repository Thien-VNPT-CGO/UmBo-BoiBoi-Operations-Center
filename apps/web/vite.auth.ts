/**
 * Máy chủ xác thực — chạy trong tiến trình Vite (dev và preview trên VPS).
 *
 * Vì sao phải ở máy chủ:
 *  - Mật khẩu, bí mật TOTP và danh sách phiên không được nằm trong trình duyệt.
 *    Nếu để ở localStorage, bất kỳ ai mở URL công khai cũng tự nhận quyền quản trị.
 *  - Phiên đăng nhập dùng cookie HttpOnly; JavaScript trong trang không đọc được.
 *  - Mọi thao tác quản trị (cấp mật khẩu tạm, đặt lại 2FA, đồng bộ tài khoản) đều
 *    kiểm tra vai trò ở phía máy chủ, không tin dữ liệu do trình duyệt gửi lên.
 *
 * Kho dữ liệu: JSON trên đĩa (`AUTH_STORE_DIR`, mặc định `apps/web/.auth`).
 * Tệp chứa băm scrypt + bí mật TOTP nên phải nằm ngoài thư mục public và được
 * gitignore. Ghi nguyên tử (tệp tạm → rename) để không hỏng kho khi mất điện.
 *
 * Biến môi trường:
 *   AUTH_STORE_DIR       thư mục lưu kho (mặc định <root>/.auth)
 *   AUTH_SETUP_TOKEN     mã khởi tạo lần đầu; bỏ trống sẽ tự sinh ở
 *                        <AUTH_STORE_DIR>/setup-token.txt
 *   AUTH_COOKIE_SECURE=1 ép cookie Secure khi chạy sau proxy không gửi
 *                        X-Forwarded-Proto (mặc định tự nhận diện https)
 */
import type { Connect, Plugin } from "vite";
import { loadEnv } from "vite";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { defaultGrantsForRole } from "./src/lib/rbac";

declare const process: { env: Record<string, string | undefined> };

/* ------------------------------------------------------------------ */
/*  Kiểu dữ liệu                                                       */
/* ------------------------------------------------------------------ */

interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: string;
  branch: string;
  mfa: boolean;
  status: "ACTIVE" | "INVITED" | "SUSPENDED";
  lastLogin: string;
  scope: string;
  grants?: { modules: string[]; permissions: string[] };
}

interface StoredCredential {
  salt: string;
  hash: string;
  mustChange: boolean;
  updatedAt: number;
}

interface BackupEntry {
  hash: string;
  usedAt?: number;
}

interface StoredTotp {
  secret: string;
  digits: number;
  period: number;
  enabledAt: number;
  /** Bước thời gian đã dùng thành công gần nhất — chống phát lại mã. */
  lastStep: number;
  backup: BackupEntry[];
}

interface LockState {
  attempts: number;
  lockedUntil: number;
  lastAt: number;
}

interface StoredSession {
  userId: string;
  createdAt: number;
  expiresAt: number;
  remember: boolean;
}

interface PendingMfa {
  userId: string;
  mode: "totp" | "enroll";
  /** Bí mật mới, chỉ tồn tại tới khi người dùng xác nhận mã đầu tiên. */
  secret?: string;
  /** Mã dự phòng đã băm; bản rõ chỉ trả về một lần cho trình duyệt. */
  backup?: BackupEntry[];
  remember: boolean;
  expiresAt: number;
  attempts: number;
}

/**
 * Phân công hội thoại Zalo — dùng chung cho mọi máy đăng nhập.
 *
 * Trước đây cấu hình này chỉ nằm trong `localStorage` của trình duyệt đã phân
 * công, nên nhân viên chat đăng nhập ở máy khác không thấy hội thoại/tin nhắn.
 * Lưu ở kho xác thực để mọi tài khoản (admin, quản lý kênh, nhân viên chat)
 * nhìn thấy cùng một hộp thư.
 */
interface StoredZaloAssignment {
  conversationId: string;
  staffId: string;
  staffName: string;
  at: string;
  by: string;
}

interface StoredZaloShift {
  id: string;
  staffId: string;
  staffName: string;
  accountIds: string[];
  weekdays: number[];
  start: string;
  end: string;
  note?: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
}

interface StoredZaloConfig {
  assignments: Record<string, StoredZaloAssignment>;
  shifts: StoredZaloShift[];
  updatedAt: string;
}

interface AuthDb {
  version: 2;
  users: Record<string, StoredUser>;
  credentials: Record<string, StoredCredential>;
  totp: Record<string, StoredTotp>;
  locks: Record<string, LockState>;
  sessions: Record<string, StoredSession>;
  pending: Record<string, PendingMfa>;
  /** Cấu hình hộp thư Zalo dùng chung (phân công + ca làm). */
  zalo: StoredZaloConfig;
}

interface AuthConfig {
  dir: string;
  setupToken: string;
  cookieSecure: boolean;
  /**
   * Cầu nối Zalo dùng chung (chạy trên máy chủ, sau HTTPS). Để trống thì trình
   * duyệt dùng cầu nối cục bộ `http://127.0.0.1:4321` như trước.
   */
  bridgeUrl: string;
  /** Token của cầu nối dùng chung; chỉ trả cho phiên hợp lệ có quyền xem M32. */
  bridgeToken: string;
}

interface ProxyRequest {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string; encrypted?: boolean };
  on?(event: string, listener: (chunk?: unknown) => void): void;
}

interface ProxyResponse {
  statusCode: number;
  setHeader(name: string, value: string | string[]): void;
  end(body?: string): void;
}

/* ------------------------------------------------------------------ */
/*  Hằng số                                                            */
/* ------------------------------------------------------------------ */

const COOKIE = "umbo_sid";
const MAX_BODY_BYTES = 128 * 1024;
const SESSION_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PENDING_TTL_MS = 10 * 60 * 1000;
const PENDING_MAX_ATTEMPTS = 5;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MINUTES = 5;
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_FAILURES = 30;
const TOTP_DIGITS = 6;
const TOTP_PERIOD = 30;
const BACKUP_PEPPER = "umbo-totp-backup-v1";
const BOOTSTRAP_ID = "U-001";
const BOOTSTRAP_EMAIL = "admin@umbomilk.boiboi.vn";
/** Email quản trị gốc của bản cũ — tự chuyển sang BOOTSTRAP_EMAIL khi nạp kho/đồng bộ. */
const LEGACY_BOOTSTRAP_EMAIL = "admin@umbomilk.local";

/** Vai trò nhạy cảm — phải khớp `roleDef(...).sensitive` trong src/lib/rbac.ts. */
const SENSITIVE_ROLES = new Set([
  "Quản trị hệ thống",
  "Tổng giám đốc",
  "Quản lý vận hành",
  "QA/QC",
  "Kế toán",
]);

const scryptAsync = promisify(scrypt) as unknown as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

/* ------------------------------------------------------------------ */
/*  Tiện ích HTTP                                                      */
/* ------------------------------------------------------------------ */

function sendJson(res: ProxyResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
}

function readBody(req: ProxyRequest, limit = MAX_BODY_BYTES): Promise<string> {
  return new Promise((resolveBody, reject) => {
    if (!req.on) {
      resolveBody("");
      return;
    }
    let size = 0;
    const chunks: string[] = [];
    req.on("data", (chunk) => {
      const value = typeof chunk === "string" ? chunk : String(chunk ?? "");
      size += value.length;
      if (size > limit) {
        reject(new Error("Dữ liệu gửi lên quá lớn."));
        return;
      }
      chunks.push(value);
    });
    req.on("end", () => resolveBody(chunks.join("")));
    req.on("error", (error) => reject(error instanceof Error ? error : new Error(String(error))));
  });
}

async function readJson(req: ProxyRequest): Promise<Record<string, unknown>> {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    throw new Error("Dữ liệu JSON không hợp lệ.");
  }
}

function headerValue(req: ProxyRequest, name: string): string | undefined {
  const value = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function clientIp(req: ProxyRequest): string {
  const forwarded = headerValue(req, "x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.socket?.remoteAddress ?? "unknown";
}

function isSecureRequest(req: ProxyRequest, config: AuthConfig): boolean {
  if (config.cookieSecure) return true;
  if (headerValue(req, "x-forwarded-proto")?.split(",")[0].trim() === "https") return true;
  return req.socket?.encrypted === true;
}

/** Chặn CSRF: nếu trình duyệt gửi Origin thì Origin phải trùng Host của máy chủ. */
function sameOrigin(req: ProxyRequest): boolean {
  const origin = headerValue(req, "origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const forwarded = headerValue(req, "x-forwarded-host")?.split(",")[0].trim();
    const hosts = [headerValue(req, "host"), forwarded].filter((value): value is string => Boolean(value));
    return hosts.length === 0 || hosts.includes(originHost);
  } catch {
    return false;
  }
}

function cookiesOf(req: ProxyRequest): Record<string, string> {
  const raw = headerValue(req, "cookie") ?? "";
  const out: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      out[key] = part.slice(index + 1).trim();
    }
  }
  return out;
}

function sessionCookie(req: ProxyRequest, config: AuthConfig, token: string, ttlMs: number): string {
  const parts = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(ttlMs / 1000))}`,
  ];
  if (isSecureRequest(req, config)) parts.push("Secure");
  return parts.join("; ");
}

/* ------------------------------------------------------------------ */
/*  Tiện ích mã hoá                                                    */
/* ------------------------------------------------------------------ */

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

async function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return { salt: salt.toString("hex"), hash: hash.toString("hex") };
}

async function verifyPassword(credential: StoredCredential, password: string): Promise<boolean> {
  try {
    const salt = Buffer.from(credential.salt, "hex");
    const hash = await scryptAsync(password, salt, 64);
    return safeEqual(hash.toString("hex"), credential.hash);
  } catch {
    return false;
  }
}

export function passwordValid(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function temporaryPassword(): string {
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const pick = (alphabet: string, count: number) => {
    let out = "";
    for (let i = 0; i < count; i += 1) out += alphabet[randomBytes(1)[0] % alphabet.length];
    return out;
  };
  return `Ub@${pick(digits, 4)}${pick(upper, 2)}${pick(lower, 2)}`;
}

/* ------------------------------------------------------------------ */
/*  TOTP (RFC 6238) — chạy ở máy chủ                                   */
/* ------------------------------------------------------------------ */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function totpStep(atMs = Date.now()): number {
  return Math.floor(atMs / 1000 / TOTP_PERIOD);
}

function totpCode(secret: string, step: number): string {
  const key = base32Decode(secret);
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(step / 0x1_0000_0000), 0);
  message.writeUInt32BE(step >>> 0, 4);
  const digest = createHmac("sha1", key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(value % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

function verifyTotp(secret: string, token: string, notBefore = -1): { ok: boolean; step: number } {
  const digits = token.replace(/\D/g, "");
  if (digits.length !== TOTP_DIGITS) return { ok: false, step: 0 };
  const current = totpStep();
  for (let offset = -1; offset <= 1; offset += 1) {
    const step = current + offset;
    if (step < 0) continue;
    if (safeEqual(totpCode(secret, step), digits)) {
      if (step <= notBefore) return { ok: false, step: 0 };
      return { ok: true, step };
    }
  }
  return { ok: false, step: 0 };
}

function backupHash(code: string): string {
  return sha256(`${BACKUP_PEPPER}\u0000${code.toUpperCase().replace(/[^A-Z0-9]/g, "")}`);
}

function generateBackupCodes(): { plain: string[]; hashed: BackupEntry[] } {
  const plain: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    let raw = "";
    const bytes = randomBytes(8);
    for (let j = 0; j < 8; j += 1) raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    plain.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return { plain, hashed: plain.map((code) => ({ hash: backupHash(code) })) };
}

/** Xác thực mã TOTP hoặc mã dự phòng; đánh dấu mã dự phòng đã dùng. */
function verifySecondFactor(record: StoredTotp, code: string): boolean {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (normalized.length === 8 && !/^\d{8}$/.test(normalized)) {
    const hash = backupHash(normalized);
    const entry = record.backup.find((item) => item.hash === hash);
    if (!entry || entry.usedAt) return false;
    entry.usedAt = Date.now();
    return true;
  }
  const result = verifyTotp(record.secret, code, record.lastStep);
  if (!result.ok) return false;
  record.lastStep = result.step;
  return true;
}

/* ------------------------------------------------------------------ */
/*  Kho dữ liệu                                                        */
/* ------------------------------------------------------------------ */

function bootstrapUser(): StoredUser {
  return {
    id: BOOTSTRAP_ID,
    name: "Quản trị hệ thống",
    email: BOOTSTRAP_EMAIL,
    role: "Quản trị hệ thống",
    branch: "Hệ thống",
    mfa: true,
    status: "ACTIVE",
    lastLogin: new Date().toISOString(),
    scope: "Toàn hệ thống",
  };
}

function emptyDb(): AuthDb {
  return {
    version: 2,
    users: { [BOOTSTRAP_ID]: bootstrapUser() },
    credentials: {},
    totp: {},
    locks: {},
    sessions: {},
    pending: {},
    zalo: { assignments: {}, shifts: [], updatedAt: "" },
  };
}

/** Chuyển email quản trị gốc của bản cũ sang miền mới; trả về true nếu có thay đổi. */
function migrateLegacyBootstrapEmail(db: AuthDb): boolean {
  const root = db.users[BOOTSTRAP_ID];
  if (root && root.email.trim().toLowerCase() === LEGACY_BOOTSTRAP_EMAIL) {
    root.email = BOOTSTRAP_EMAIL;
    return true;
  }
  return false;
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Một phân công hợp lệ tối thiểu phải có hội thoại và nhân viên phụ trách. */
function normalizeZaloAssignment(raw: unknown): StoredZaloAssignment | null {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!record) return null;
  const conversationId = textOf(record.conversationId);
  const staffId = textOf(record.staffId);
  if (!conversationId || !staffId) return null;
  return {
    conversationId,
    staffId,
    staffName: textOf(record.staffName) || staffId,
    at: textOf(record.at) || new Date().toISOString(),
    by: textOf(record.by) || "Hệ thống",
  };
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function normalizeZaloShift(raw: unknown): StoredZaloShift | null {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!record) return null;
  const id = textOf(record.id);
  const staffId = textOf(record.staffId);
  if (!id || !staffId) return null;
  const start = textOf(record.start);
  const end = textOf(record.end);
  if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) return null;
  const accountIds = Array.isArray(record.accountIds)
    ? Array.from(new Set(record.accountIds.map(textOf).filter(Boolean))).slice(0, 200)
    : [];
  const weekdays = Array.isArray(record.weekdays)
    ? Array.from(new Set(record.weekdays.filter((day): day is number => typeof day === "number" && day >= 1 && day <= 7))).sort()
    : [];
  return {
    id,
    staffId,
    staffName: textOf(record.staffName) || staffId,
    accountIds,
    weekdays,
    start,
    end,
    note: textOf(record.note) || undefined,
    active: record.active !== false,
    createdAt: textOf(record.createdAt) || new Date().toISOString(),
    createdBy: textOf(record.createdBy) || "Hệ thống",
  };
}

function normalizeZaloConfig(raw: unknown): StoredZaloConfig {
  const out: StoredZaloConfig = { assignments: {}, shifts: [], updatedAt: "" };
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!record) return out;
  const assignments = record.assignments && typeof record.assignments === "object"
    ? (record.assignments as Record<string, unknown>)
    : {};
  for (const rawAssignment of Object.values(assignments)) {
    if (Object.keys(out.assignments).length >= 20_000) break;
    const assignment = normalizeZaloAssignment(rawAssignment);
    if (assignment) out.assignments[assignment.conversationId] = assignment;
  }
  if (Array.isArray(record.shifts)) {
    for (const rawShift of record.shifts.slice(0, 500)) {
      const shift = normalizeZaloShift(rawShift);
      if (shift && !out.shifts.some((existing) => existing.id === shift.id)) out.shifts.push(shift);
    }
  }
  out.updatedAt = textOf(record.updatedAt);
  return out;
}

function normalizeDb(raw: unknown): AuthDb {
  const parsed = raw && typeof raw === "object" ? (raw as Partial<AuthDb>) : {};
  const db = emptyDb();
  if (parsed.users && typeof parsed.users === "object") {
    for (const [id, user] of Object.entries(parsed.users)) {
      if (!user || typeof user.id !== "string" || typeof user.email !== "string") continue;
      db.users[id] = {
        id: user.id,
        name: typeof user.name === "string" ? user.name : user.email,
        email: user.email,
        role: typeof user.role === "string" ? user.role : "Nhân viên hội thoại",
        branch: typeof user.branch === "string" ? user.branch : "",
        mfa: user.mfa === true,
        status: user.status === "INVITED" || user.status === "SUSPENDED" ? user.status : "ACTIVE",
        lastLogin: typeof user.lastLogin === "string" ? user.lastLogin : "",
        scope: typeof user.scope === "string" ? user.scope : "",
        grants: user.grants && typeof user.grants === "object" ? user.grants : undefined,
      };
    }
  }
  // Tài khoản gốc luôn tồn tại và luôn là quản trị đang hoạt động.
  db.users[BOOTSTRAP_ID] = { ...bootstrapUser(), ...(db.users[BOOTSTRAP_ID] ?? {}), role: "Quản trị hệ thống", status: "ACTIVE" };
  migrateLegacyBootstrapEmail(db);
  if (parsed.credentials && typeof parsed.credentials === "object") db.credentials = parsed.credentials;
  if (parsed.totp && typeof parsed.totp === "object") db.totp = parsed.totp;
  if (parsed.locks && typeof parsed.locks === "object") db.locks = parsed.locks;
  if (parsed.sessions && typeof parsed.sessions === "object") db.sessions = parsed.sessions;
  if (parsed.pending && typeof parsed.pending === "object") db.pending = parsed.pending;
  db.zalo = normalizeZaloConfig((parsed as { zalo?: unknown }).zalo);
  return db;
}

function publicUser(user: StoredUser): StoredUser {
  return { ...user };
}

function userByEmail(db: AuthDb, email: string): StoredUser | undefined {
  const normalized = email.trim().toLowerCase();
  return Object.values(db.users).find((user) => user.email.toLowerCase() === normalized);
}

type SessionLookup = { key: string; user: StoredUser; record: StoredSession };

function sessionOf(db: AuthDb, req: ProxyRequest): SessionLookup | null {
  const token = cookiesOf(req)[COOKIE];
  if (!token) return null;
  const key = sha256(token);
  const record = db.sessions[key];
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    delete db.sessions[key];
    return null;
  }
  const user = db.users[record.userId];
  if (!user || user.status !== "ACTIVE") return null;
  return { key, user, record };
}

function isAdmin(user: StoredUser): boolean {
  if (user.role === "Quản trị hệ thống") return true;
  return Array.isArray(user.grants?.permissions) && user.grants.permissions.includes("iam.manage");
}

/** Quyền hiệu lực của tài khoản: quyền riêng trước, sau đó tới quyền vai trò. */
function effectiveGrants(user: StoredUser): { modules: string[]; permissions: string[] } {
  return user.grants ?? defaultGrantsForRole(user.role);
}

/** Ai được dùng hộp thư M32 (và nhận token cầu nối dùng chung). */
function canUseZaloHub(user: StoredUser): boolean {
  return isAdmin(user) || effectiveGrants(user).modules.includes("M32");
}

function zaloConfigPayload(db: AuthDb): StoredZaloConfig {
  return {
    assignments: db.zalo.assignments,
    shifts: db.zalo.shifts,
    updatedAt: db.zalo.updatedAt,
  };
}

function sessionPayload(user: StoredUser, record: StoredSession, mustChange: boolean) {
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    issuedAt: record.createdAt,
    expiresAt: record.expiresAt,
    remember: record.remember,
    mustChange,
    mfaVerified: true,
  };
}

function createSession(db: AuthDb, userId: string, remember: boolean): { token: string; record: StoredSession } {
  const token = randomToken();
  const record: StoredSession = {
    userId,
    createdAt: Date.now(),
    expiresAt: Date.now() + (remember ? SESSION_REMEMBER_MS : SESSION_TTL_MS),
    remember,
  };
  db.sessions[sha256(token)] = record;
  return { token, record };
}

function revokeSessions(db: AuthDb, userId: string, keepKey?: string): void {
  for (const [key, record] of Object.entries(db.sessions)) {
    if (record.userId === userId && key !== keepKey) delete db.sessions[key];
  }
}

function prune(db: AuthDb): void {
  const now = Date.now();
  for (const [key, record] of Object.entries(db.sessions)) {
    if (record.expiresAt <= now) delete db.sessions[key];
  }
  for (const [id, pending] of Object.entries(db.pending)) {
    if (pending.expiresAt <= now) delete db.pending[id];
  }
}

function createPending(db: AuthDb, user: StoredUser, remember: boolean, mode: "totp" | "enroll") {
  const id = randomToken(18);
  const pending: PendingMfa = {
    userId: user.id,
    mode,
    remember,
    expiresAt: Date.now() + PENDING_TTL_MS,
    attempts: 0,
  };
  let backupCodes: string[] | undefined;
  if (mode === "enroll") {
    pending.secret = newTotpSecret();
    const generated = generateBackupCodes();
    pending.backup = generated.hashed;
    backupCodes = generated.plain;
  }
  db.pending[id] = pending;
  return { id, pending, backupCodes };
}

function pendingPayload(id: string, pending: PendingMfa, backupCodes?: string[]) {
  return {
    id,
    userId: pending.userId,
    mode: pending.mode,
    secret: pending.mode === "enroll" ? pending.secret : undefined,
    backupCodes,
    expiresAt: pending.expiresAt,
    attempts: pending.attempts,
  };
}

/* ------------------------------------------------------------------ */
/*  Cấu hình & vòng đời plugin                                         */
/* ------------------------------------------------------------------ */

interface AuthState {
  config: AuthConfig;
  db: AuthDb;
  file: string;
  enrollDrafts: Map<string, { secret: string; expiresAt: number }>;
  ipFailures: Map<string, { count: number; resetAt: number }>;
}

function readConfig(mode: string, envDir: string, root: string): AuthConfig {
  const env = loadEnv(mode, envDir, "");
  const dir = resolve(root, env.AUTH_STORE_DIR?.trim() || ".auth");
  return {
    dir,
    setupToken: env.AUTH_SETUP_TOKEN?.trim() || "",
    cookieSecure: env.AUTH_COOKIE_SECURE === "1" || env.AUTH_COOKIE_SECURE === "true",
    bridgeUrl: env.ZALO_BRIDGE_URL?.trim().replace(/\/+$/, "") || "",
    bridgeToken: env.ZALO_BRIDGE_TOKEN?.trim() || "",
  };
}

function setupTokenFor(config: AuthConfig): string {
  if (config.setupToken) return config.setupToken;
  const file = join(config.dir, "setup-token.txt");
  try {
    if (existsSync(file)) {
      const stored = readFileSync(file, "utf8").trim();
      if (stored) return stored;
    }
    mkdirSync(config.dir, { recursive: true });
    const token = randomBytes(18).toString("base64url");
    writeFileSync(file, `${token}\n`, { mode: 0o600 });
    try {
      chmodSync(file, 0o600);
    } catch {
      /* Windows không hỗ trợ mode — bỏ qua */
    }
    return token;
  } catch {
    // Không ghi được tệp: dùng mã tạm trong bộ nhớ, chỉ in ra console máy chủ.
    const token = randomBytes(18).toString("base64url");
    console.warn(`[auth] không ghi được ${file}; mã khởi tạo tạm thời: ${token}`);
    return token;
  }
}

export function authServer(): Plugin {
  let state: AuthState = {
    config: { dir: "", setupToken: "", cookieSecure: false, bridgeUrl: "", bridgeToken: "" },
    db: emptyDb(),
    file: "",
    enrollDrafts: new Map(),
    ipFailures: new Map(),
  };

  const persist = (db: AuthDb) => {
    state.db = db;
    prune(db);
    const file = state.file;
    if (!file) return;
    try {
      mkdirSync(state.config.dir, { recursive: true });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
      renameSync(tmp, file);
      try {
        chmodSync(file, 0o600);
      } catch {
        /* Windows */
      }
    } catch (error) {
      console.error("[auth] không ghi được kho xác thực:", error);
    }
  };

  const failIp = (ip: string): boolean => {
    const now = Date.now();
    const entry = state.ipFailures.get(ip);
    if (!entry || entry.resetAt <= now) {
      state.ipFailures.set(ip, { count: 1, resetAt: now + IP_WINDOW_MS });
      return true;
    }
    entry.count += 1;
    return entry.count <= IP_MAX_FAILURES;
  };

  const clearIp = (ip: string) => state.ipFailures.delete(ip);

  /* ---------------- Đăng nhập / phiên ---------------- */

  const handleLogin = async (req: ProxyRequest, res: ProxyResponse) => {
    const body = await readJson(req);
    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";
    const remember = body.remember === true;
    const ip = clientIp(req);
    const db = state.db;

    if (!failIp(ip)) {
      sendJson(res, 429, { ok: false, error: "Quá nhiều lần đăng nhập thất bại từ địa chỉ này. Thử lại sau 10 phút." });
      return;
    }
    if (!email.trim() || !password) {
      sendJson(res, 400, { ok: false, error: "Nhập email và mật khẩu để tiếp tục." });
      return;
    }

    const user = userByEmail(db, email);
    if (!user) {
      sendJson(res, 401, { ok: false, error: "Email hoặc mật khẩu không đúng." });
      return;
    }

    const lock = db.locks[user.id];
    if (lock && lock.lockedUntil > Date.now()) {
      sendJson(res, 423, {
        ok: false,
        error: `Tài khoản tạm khóa do nhập sai quá ${MAX_LOGIN_ATTEMPTS} lần. Thử lại sau ít phút.`,
        lockedUntil: lock.lockedUntil,
      });
      return;
    }

    const credential = db.credentials[user.id];
    if (!credential) {
      sendJson(res, 401, {
        ok: false,
        error: "Tài khoản chưa thiết lập mật khẩu. Nhờ quản trị cấp mật khẩu tạm.",
      });
      return;
    }

    const valid = await verifyPassword(credential, password);
    if (!valid) {
      const attempts = (lock?.attempts ?? 0) + 1;
      const shouldLock = attempts >= MAX_LOGIN_ATTEMPTS;
      db.locks[user.id] = {
        attempts: shouldLock ? 0 : attempts,
        lockedUntil: shouldLock ? Date.now() + LOCK_MINUTES * 60 * 1000 : 0,
        lastAt: Date.now(),
      };
      persist(db);
      if (shouldLock) {
        sendJson(res, 423, {
          ok: false,
          error: `Đã nhập sai ${MAX_LOGIN_ATTEMPTS} lần. Tài khoản tạm khóa ${LOCK_MINUTES} phút.`,
          lockedUntil: db.locks[user.id].lockedUntil,
        });
        return;
      }
      sendJson(res, 401, {
        ok: false,
        error: `Email hoặc mật khẩu không đúng. Còn ${MAX_LOGIN_ATTEMPTS - attempts} lần thử.`,
      });
      return;
    }

    clearIp(ip);

    if (user.status === "INVITED") {
      sendJson(res, 403, { ok: false, error: "Tài khoản chưa được kích hoạt. Liên hệ quản trị để kích hoạt." });
      return;
    }
    if (user.status === "SUSPENDED") {
      sendJson(res, 403, { ok: false, error: "Tài khoản đang bị tạm khóa. Liên hệ quản trị để mở lại." });
      return;
    }
    if (SENSITIVE_ROLES.has(user.role) && !user.mfa) {
      sendJson(res, 403, {
        ok: false,
        error: "Vai trò nhạy cảm bắt buộc bật MFA trước khi đăng nhập. Liên hệ quản trị hệ thống.",
      });
      return;
    }

    db.locks[user.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    user.lastLogin = new Date().toISOString();

    const record = db.totp[user.id];
    if (user.mfa || record) {
      const { id, pending, backupCodes } = createPending(db, user, remember, record ? "totp" : "enroll");
      persist(db);
      sendJson(res, 200, {
        ok: true,
        stage: "mfa",
        pending: pendingPayload(id, pending, backupCodes),
      });
      return;
    }

    const created = createSession(db, user.id, remember);
    persist(db);
    res.setHeader("Set-Cookie", sessionCookie(req, state.config, created.token, created.record.expiresAt - Date.now()));
    sendJson(res, 200, {
      ok: true,
      stage: "session",
      session: sessionPayload(user, created.record, credential.mustChange),
    });
  };

  const handleMfa = async (req: ProxyRequest, res: ProxyResponse) => {
    const body = await readJson(req);
    const pendingId = typeof body.pendingId === "string" ? body.pendingId : "";
    const code = typeof body.code === "string" ? body.code : "";
    const db = state.db;
    const pending = db.pending[pendingId];

    if (!pending) {
      sendJson(res, 410, { ok: false, error: "Phiên xác thực đã hết hạn. Đăng nhập lại." });
      return;
    }
    if (pending.expiresAt <= Date.now()) {
      delete db.pending[pendingId];
      persist(db);
      sendJson(res, 410, { ok: false, error: "Mã xác thực đã hết hiệu lực. Đăng nhập lại." });
      return;
    }
    if (pending.attempts >= PENDING_MAX_ATTEMPTS) {
      delete db.pending[pendingId];
      persist(db);
      sendJson(res, 429, { ok: false, error: "Sai mã quá số lần cho phép. Đăng nhập lại để bắt đầu phiên mới." });
      return;
    }

    const user = db.users[pending.userId];
    if (!user || user.status !== "ACTIVE") {
      delete db.pending[pendingId];
      persist(db);
      sendJson(res, 403, { ok: false, error: "Tài khoản không còn hoạt động." });
      return;
    }

    const reject = (message: string) => {
      pending.attempts += 1;
      if (pending.attempts >= PENDING_MAX_ATTEMPTS) {
        delete db.pending[pendingId];
        persist(db);
        sendJson(res, 429, { ok: false, error: "Sai mã quá số lần cho phép. Đăng nhập lại để bắt đầu phiên mới." });
        return;
      }
      persist(db);
      sendJson(res, 401, {
        ok: false,
        error: `${message} Còn ${PENDING_MAX_ATTEMPTS - pending.attempts} lần thử.`,
        attempts: pending.attempts,
      });
    };

    if (pending.mode === "enroll") {
      if (!pending.secret) {
        delete db.pending[pendingId];
        persist(db);
        sendJson(res, 410, { ok: false, error: "Thiết lập 2FA đã hết hiệu lực. Đăng nhập lại." });
        return;
      }
      const result = verifyTotp(pending.secret, code);
      if (!result.ok) {
        reject("Mã xác thực không đúng. Kiểm tra đồng hồ thiết bị rồi thử lại.");
        return;
      }
      db.totp[user.id] = {
        secret: pending.secret,
        digits: TOTP_DIGITS,
        period: TOTP_PERIOD,
        enabledAt: Date.now(),
        lastStep: result.step,
        backup: pending.backup ?? [],
      };
      user.mfa = true;
    } else {
      const record = db.totp[user.id];
      if (!record) {
        delete db.pending[pendingId];
        persist(db);
        sendJson(res, 410, { ok: false, error: "Thiết bị 2FA đã bị gỡ. Đăng nhập lại để tiếp tục." });
        return;
      }
      const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const isBackup = normalized.length === 8 && !/^\d{8}$/.test(normalized);
      const digits = code.replace(/\D/g, "");
      if (!isBackup && digits.length !== TOTP_DIGITS) {
        reject(`Nhập đủ ${TOTP_DIGITS} chữ số của mã xác thực hoặc mã dự phòng.`);
        return;
      }
      if (!verifySecondFactor(record, code)) {
        reject(isBackup ? "Mã dự phòng không hợp lệ hoặc đã dùng." : "Mã xác thực không đúng.");
        return;
      }
    }

    delete db.pending[pendingId];
    const credential = db.credentials[user.id];
    const created = createSession(db, user.id, pending.remember);
    persist(db);
    res.setHeader("Set-Cookie", sessionCookie(req, state.config, created.token, created.record.expiresAt - Date.now()));
    sendJson(res, 200, {
      ok: true,
      stage: "session",
      session: sessionPayload(user, created.record, credential?.mustChange ?? false),
    });
  };

  /* ---------------- Thiết lập lần đầu ---------------- */

  const handleSetup = async (req: ProxyRequest, res: ProxyResponse) => {
    const body = await readJson(req);
    const password = typeof body.password === "string" ? body.password : "";
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const db = state.db;

    if (Object.keys(db.credentials).length > 0) {
      sendJson(res, 409, { ok: false, error: "Tài khoản quản trị đã được thiết lập. Hãy đăng nhập." });
      return;
    }

    const expected = setupTokenFor(state.config);
    if (!token || !safeEqual(token, expected)) {
      sendJson(res, 403, {
        ok: false,
        error:
          `Mã khởi tạo không đúng. Dùng đúng mã trong tệp ${join(state.config.dir, "setup-token.txt")} ` +
          "trên máy chủ đang chạy (không dùng mã của máy local).",
      });
      return;
    }
    if (!passwordValid(password)) {
      sendJson(res, 400, { ok: false, error: "Mật khẩu chưa đáp ứng đủ yêu cầu bảo mật." });
      return;
    }

    const user = db.users[BOOTSTRAP_ID] ?? bootstrapUser();
    db.users[BOOTSTRAP_ID] = user;
    const { salt, hash } = await hashPassword(password);
    db.credentials[user.id] = { salt, hash, mustChange: false, updatedAt: Date.now() };
    db.locks[user.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    user.mfa = true;
    user.lastLogin = new Date().toISOString();

    const { id, pending, backupCodes } = createPending(db, user, true, "enroll");
    persist(db);
    sendJson(res, 200, {
      ok: true,
      stage: "mfa",
      pending: pendingPayload(id, pending, backupCodes),
    });
  };

  /* ---------------- Mật khẩu ---------------- */

  const handleChangePassword = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    const body = await readJson(req);
    const currentPassword = typeof body.current === "string" ? body.current : "";
    const nextPassword = typeof body.next === "string" ? body.next : "";
    if (!passwordValid(nextPassword)) {
      sendJson(res, 400, { ok: false, error: "Mật khẩu mới chưa đáp ứng đủ yêu cầu bảo mật." });
      return;
    }
    if (currentPassword === nextPassword) {
      sendJson(res, 400, { ok: false, error: "Mật khẩu mới phải khác mật khẩu hiện tại." });
      return;
    }
    const db = state.db;
    const credential = db.credentials[current.user.id];
    if (!credential || !(await verifyPassword(credential, currentPassword))) {
      sendJson(res, 401, { ok: false, error: "Mật khẩu hiện tại không đúng." });
      return;
    }
    const { salt, hash } = await hashPassword(nextPassword);
    db.credentials[current.user.id] = { salt, hash, mustChange: false, updatedAt: Date.now() };
    db.locks[current.user.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    revokeSessions(db, current.user.id, current.key);
    persist(db);
    const record = db.sessions[current.key];
    sendJson(res, 200, {
      ok: true,
      session: record ? sessionPayload(current.user, record, false) : undefined,
    });
  };

  const handleTempPassword = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    if (!isAdmin(current.user)) {
      sendJson(res, 403, { ok: false, error: "Cần quyền quản trị tài khoản để cấp mật khẩu tạm." });
      return;
    }
    const body = await readJson(req);
    const userId = typeof body.userId === "string" ? body.userId : "";
    const db = state.db;
    const target = db.users[userId];
    if (!target) {
      sendJson(res, 404, { ok: false, error: "Tài khoản không tồn tại." });
      return;
    }
    if (target.id === current.user.id) {
      sendJson(res, 400, { ok: false, error: "Không cấp mật khẩu tạm cho chính mình. Dùng chức năng Đổi mật khẩu." });
      return;
    }
    const password = temporaryPassword();
    const { salt, hash } = await hashPassword(password);
    db.credentials[target.id] = { salt, hash, mustChange: true, updatedAt: Date.now() };
    db.locks[target.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    revokeSessions(db, target.id);
    persist(db);
    sendJson(res, 200, { ok: true, password });
  };

  /* ---------------- 2FA ---------------- */

  const handleTotpBegin = async (_req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    if (state.db.totp[current.user.id]) {
      sendJson(res, 409, { ok: false, error: "Tài khoản đã bật xác thực hai lớp." });
      return;
    }
    const secret = newTotpSecret();
    state.enrollDrafts.set(current.user.id, { secret, expiresAt: Date.now() + PENDING_TTL_MS });
    sendJson(res, 200, { ok: true, secret });
  };

  const handleTotpEnable = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    const body = await readJson(req);
    const secret = typeof body.secret === "string" ? body.secret : "";
    const code = typeof body.code === "string" ? body.code : "";
    const db = state.db;
    if (db.totp[current.user.id]) {
      sendJson(res, 409, { ok: false, error: "Tài khoản đã bật xác thực hai lớp." });
      return;
    }
    const draft = state.enrollDrafts.get(current.user.id);
    if (!draft || draft.expiresAt <= Date.now() || !safeEqual(draft.secret, secret)) {
      sendJson(res, 410, { ok: false, error: "Phiên đăng ký 2FA đã hết hiệu lực. Tạo lại mã QR." });
      return;
    }
    const result = verifyTotp(secret, code);
    if (!result.ok) {
      sendJson(res, 401, { ok: false, error: "Mã xác thực không đúng. Kiểm tra đồng hồ thiết bị rồi thử lại." });
      return;
    }
    const generated = generateBackupCodes();
    db.totp[current.user.id] = {
      secret,
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD,
      enabledAt: Date.now(),
      lastStep: result.step,
      backup: generated.hashed,
    };
    current.user.mfa = true;
    state.enrollDrafts.delete(current.user.id);
    persist(db);
    sendJson(res, 200, { ok: true, backupCodes: generated.plain });
  };

  const checkOwnPassword = async (userId: string, password: string): Promise<boolean> => {
    const credential = state.db.credentials[userId];
    if (!credential) return false;
    return verifyPassword(credential, password);
  };

  const handleTotpDisable = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    const body = await readJson(req);
    const password = typeof body.password === "string" ? body.password : "";
    const code = typeof body.code === "string" ? body.code : "";
    if (SENSITIVE_ROLES.has(current.user.role)) {
      sendJson(res, 403, {
        ok: false,
        error: `Vai trò “${current.user.role}” là nhạy cảm nên bắt buộc giữ xác thực hai lớp.`,
      });
      return;
    }
    const db = state.db;
    const record = db.totp[current.user.id];
    if (!record) {
      sendJson(res, 404, { ok: false, error: "Tài khoản chưa bật xác thực hai lớp." });
      return;
    }
    if (!password) {
      sendJson(res, 400, { ok: false, error: "Nhập mật khẩu hiện tại để xác nhận." });
      return;
    }
    if (!(await checkOwnPassword(current.user.id, password))) {
      sendJson(res, 401, { ok: false, error: "Mật khẩu hiện tại không đúng." });
      return;
    }
    if (!verifySecondFactor(record, code)) {
      sendJson(res, 401, { ok: false, error: "Mã xác thực hoặc mã dự phòng không đúng." });
      return;
    }
    delete db.totp[current.user.id];
    current.user.mfa = false;
    persist(db);
    sendJson(res, 200, { ok: true });
  };

  const handleTotpRegenerate = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    const body = await readJson(req);
    const password = typeof body.password === "string" ? body.password : "";
    const code = typeof body.code === "string" ? body.code : "";
    const db = state.db;
    const record = db.totp[current.user.id];
    if (!record) {
      sendJson(res, 404, { ok: false, error: "Tài khoản chưa bật xác thực hai lớp." });
      return;
    }
    if (!(await checkOwnPassword(current.user.id, password))) {
      sendJson(res, 401, { ok: false, error: "Mật khẩu hiện tại không đúng." });
      return;
    }
    if (!verifySecondFactor(record, code)) {
      sendJson(res, 401, { ok: false, error: "Mã xác thực hoặc mã dự phòng không đúng." });
      return;
    }
    const generated = generateBackupCodes();
    record.backup = generated.hashed;
    persist(db);
    sendJson(res, 200, { ok: true, backupCodes: generated.plain });
  };

  const handleTotpReset = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    if (!isAdmin(current.user)) {
      sendJson(res, 403, { ok: false, error: "Cần quyền quản trị tài khoản để đặt lại 2FA." });
      return;
    }
    const body = await readJson(req);
    const userId = typeof body.userId === "string" ? body.userId : "";
    const db = state.db;
    const target = db.users[userId];
    if (!target) {
      sendJson(res, 404, { ok: false, error: "Tài khoản không tồn tại." });
      return;
    }
    if (!db.totp[userId]) {
      sendJson(res, 404, { ok: false, error: "Tài khoản chưa đăng ký xác thực hai lớp." });
      return;
    }
    delete db.totp[userId];
    revokeSessions(db, userId, userId === current.user.id ? current.key : undefined);
    persist(db);
    sendJson(res, 200, { ok: true });
  };

  /* ---------------- Danh bạ tài khoản ---------------- */

  const handleUsers = async (_req: ProxyRequest, res: ProxyResponse, _current: SessionLookup) => {
    const db = state.db;
    const credentials: Record<string, true> = {};
    for (const id of Object.keys(db.credentials)) credentials[id] = true;
    const totp: Record<string, { enrolled: boolean; enabledAt?: number; backupRemaining: number; backupTotal: number }> = {};
    for (const [id, record] of Object.entries(db.totp)) {
      totp[id] = {
        enrolled: true,
        enabledAt: record.enabledAt,
        backupRemaining: record.backup.filter((entry) => !entry.usedAt).length,
        backupTotal: record.backup.length,
      };
    }
    sendJson(res, 200, {
      ok: true,
      users: Object.values(db.users).map(publicUser),
      credentials,
      totp,
    });
  };

  const handleUsersSync = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    if (!isAdmin(current.user)) {
      sendJson(res, 403, { ok: false, error: "Cần quyền quản trị tài khoản để đồng bộ danh bạ." });
      return;
    }
    const body = await readJson(req);
    const incoming = Array.isArray(body.users) ? body.users : [];
    if (incoming.length > 500) {
      sendJson(res, 400, { ok: false, error: "Danh sách tài khoản vượt quá giới hạn." });
      return;
    }
    const db = state.db;
    for (const raw of incoming) {
      if (!raw || typeof raw !== "object") continue;
      const user = raw as Record<string, unknown>;
      const id = typeof user.id === "string" ? user.id.trim() : "";
      const email = typeof user.email === "string" ? user.email.trim() : "";
      if (!id || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
      const status = user.status === "INVITED" || user.status === "SUSPENDED" ? user.status : "ACTIVE";
      const grants =
        user.grants && typeof user.grants === "object" && Array.isArray((user.grants as { modules?: unknown }).modules)
          ? (user.grants as StoredUser["grants"])
          : undefined;
      const clash = Object.values(db.users).find(
        (existing) => existing.id !== id && existing.email.toLowerCase() === email.toLowerCase(),
      );
      if (clash) continue;
      db.users[id] = {
        id,
        name: typeof user.name === "string" && user.name.trim() ? user.name.trim() : email,
        email,
        role: typeof user.role === "string" && user.role.trim() ? user.role.trim() : "Nhân viên hội thoại",
        branch: typeof user.branch === "string" ? user.branch : "",
        mfa: user.mfa === true,
        status,
        lastLogin: typeof user.lastLogin === "string" ? user.lastLogin : "",
        scope: typeof user.scope === "string" ? user.scope : "",
        grants,
      };
    }
    // Không cho phép hạ quyền hoặc khóa tài khoản gốc.
    db.users[BOOTSTRAP_ID] = {
      ...(db.users[BOOTSTRAP_ID] ?? bootstrapUser()),
      role: "Quản trị hệ thống",
      status: "ACTIVE",
      mfa: true,
    };
    migrateLegacyBootstrapEmail(db);
    persist(db);
    sendJson(res, 200, { ok: true, users: Object.values(db.users).map(publicUser) });
  };

  /* ---------------- Hộp thư Zalo dùng chung ---------------- */

  /**
   * Phân công hội thoại + ca làm Zalo được lưu ở máy chủ để admin, quản lý kênh
   * và nhân viên chat đăng nhập ở máy nào cũng thấy cùng một cấu hình.
   */
  const handleZaloConfigGet = (res: ProxyResponse, current: SessionLookup) => {
    if (!canUseZaloHub(current.user)) {
      sendJson(res, 403, { ok: false, error: "Tài khoản không có quyền dùng hộp thư Zalo." });
      return;
    }
    sendJson(res, 200, { ok: true, ...zaloConfigPayload(state.db) });
  };

  /**
   * Ghi bản vá phân công/ca làm. Gửi `null` cho một khoá nghĩa là bỏ phân công
   * hoặc xoá ca. Chỉ người có quyền phân công / xếp ca mới ghi được, nên máy
   * nhân viên chat chỉ đọc cấu hình dùng chung.
   */
  const handleZaloConfigSave = async (req: ProxyRequest, res: ProxyResponse, current: SessionLookup) => {
    if (!canUseZaloHub(current.user)) {
      sendJson(res, 403, { ok: false, error: "Tài khoản không có quyền dùng hộp thư Zalo." });
      return;
    }
    const body = await readJson(req);
    const admin = isAdmin(current.user);
    const grants = effectiveGrants(current.user);
    const canAssign = admin
      || grants.permissions.includes("zalo.inbox.assign")
      || grants.permissions.includes("zalo.channels.manage");
    const canShifts = admin || grants.permissions.includes("zalo.shifts.manage");

    if (body.assignments !== undefined && !canAssign) {
      sendJson(res, 403, { ok: false, error: "Cần quyền “Phân công hội thoại Zalo” để lưu phân công." });
      return;
    }
    if (body.shifts !== undefined && !canShifts) {
      sendJson(res, 403, { ok: false, error: "Cần quyền “Cấu hình ca làm Zalo” để lưu ca làm." });
      return;
    }

    const db = state.db;
    let changed = false;

    if (body.assignments && typeof body.assignments === "object") {
      const patch = body.assignments as Record<string, unknown>;
      for (const [key, value] of Object.entries(patch)) {
        const conversationId = textOf(key);
        if (!conversationId) continue;
        if (value === null) {
          if (db.zalo.assignments[conversationId]) {
            delete db.zalo.assignments[conversationId];
            changed = true;
          }
          continue;
        }
        const assignment = normalizeZaloAssignment(value);
        if (!assignment) continue;
        db.zalo.assignments[assignment.conversationId] = assignment;
        changed = true;
      }
    }

    if (body.shifts && typeof body.shifts === "object") {
      const patch = body.shifts as Record<string, unknown>;
      for (const [key, value] of Object.entries(patch)) {
        const id = textOf(key);
        if (!id) continue;
        if (value === null) {
          const before = db.zalo.shifts.length;
          db.zalo.shifts = db.zalo.shifts.filter((shift) => shift.id !== id);
          if (db.zalo.shifts.length !== before) changed = true;
          continue;
        }
        const shift = normalizeZaloShift({ ...(value as Record<string, unknown>), id });
        if (!shift) continue;
        const index = db.zalo.shifts.findIndex((existing) => existing.id === shift.id);
        if (index >= 0) db.zalo.shifts[index] = shift;
        else db.zalo.shifts.push(shift);
        changed = true;
      }
    }

    if (changed) {
      db.zalo.updatedAt = new Date().toISOString();
      persist(db);
    }
    sendJson(res, 200, { ok: true, ...zaloConfigPayload(db) });
  };

  /* ---------------- Router ---------------- */

  const router = async (req: ProxyRequest, res: ProxyResponse) => {
    const rawUrl = req.url ?? "/";
    const normalized = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
    const path = normalized.split("?")[0];
    const method = (req.method ?? "GET").toUpperCase();
    const db = state.db;

    if (method === "GET" && (path === "/session" || path === "/" || path === "/bootstrap")) {
      const lookup = sessionOf(db, req);
      if (!lookup) {
        sendJson(res, 200, {
          ok: true,
          setupRequired: Object.keys(db.credentials).length === 0,
          session: null,
        });
        return;
      }
      const credential = db.credentials[lookup.user.id];
      sendJson(res, 200, {
        ok: true,
        setupRequired: false,
        session: sessionPayload(lookup.user, lookup.record, credential?.mustChange ?? false),
      });
      return;
    }

    if (method === "GET" && path === "/users") {
      const lookup = sessionOf(db, req);
      if (!lookup) {
        sendJson(res, 401, { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại." });
        return;
      }
      await handleUsers(req, res, lookup);
      return;
    }

    /**
     * Cấu hình cầu nối Zalo dùng chung.
     *
     * Cầu nối giữ phiên Zalo nên không thể để trình duyệt tự gọi nếu chạy sau
     * HTTPS: trình duyệt chặn gọi HTTP nội bộ/LAN. Máy chủ trả địa chỉ tương đối
     * cùng nguồn (vd `/zalo-bridge`) + token cho tài khoản đã đăng nhập và được
     * xem M32; người không có quyền không lấy được token.
     */
    if (method === "GET" && path === "/bridge") {
      const lookup = sessionOf(db, req);
      if (!lookup) {
        sendJson(res, 401, { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại." });
        return;
      }
      const canUseHub = canUseZaloHub(lookup.user);
      if (!canUseHub) {
        sendJson(res, 403, { ok: false, error: "Tài khoản không có quyền dùng hộp thư Zalo." });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        baseUrl: state.config.bridgeUrl || null,
        token: state.config.bridgeUrl ? state.config.bridgeToken || null : null,
      });
      return;
    }

    if (method === "GET" && path === "/zalo-config") {
      const lookup = sessionOf(db, req);
      if (!lookup) {
        sendJson(res, 401, { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại." });
        return;
      }
      handleZaloConfigGet(res, lookup);
      return;
    }

    if (method !== "POST") {
      sendJson(res, 405, { ok: false, error: "Phương thức không được hỗ trợ." });
      return;
    }

    if (!sameOrigin(req)) {
      sendJson(res, 403, { ok: false, error: "Yêu cầu không cùng nguồn gốc." });
      return;
    }

    if (path === "/setup") {
      await handleSetup(req, res);
      return;
    }
    if (path === "/login") {
      await handleLogin(req, res);
      return;
    }
    if (path === "/mfa") {
      await handleMfa(req, res);
      return;
    }
    if (path === "/logout") {
      const lookup = sessionOf(db, req);
      if (lookup) {
        delete db.sessions[lookup.key];
        persist(db);
      }
      res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
      sendJson(res, 200, { ok: true });
      return;
    }

    const current = sessionOf(db, req);
    if (!current) {
      sendJson(res, 401, { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại." });
      return;
    }

    if (path === "/password") {
      await handleChangePassword(req, res, current);
      return;
    }
    if (path === "/password/temp") {
      await handleTempPassword(req, res, current);
      return;
    }
    if (path === "/totp/begin") {
      await handleTotpBegin(req, res, current);
      return;
    }
    if (path === "/totp/enable") {
      await handleTotpEnable(req, res, current);
      return;
    }
    if (path === "/totp/disable") {
      await handleTotpDisable(req, res, current);
      return;
    }
    if (path === "/totp/regenerate") {
      await handleTotpRegenerate(req, res, current);
      return;
    }
    if (path === "/totp/reset") {
      await handleTotpReset(req, res, current);
      return;
    }
    if (path === "/users/sync") {
      await handleUsersSync(req, res, current);
      return;
    }
    if (path === "/zalo-config") {
      await handleZaloConfigSave(req, res, current);
      return;
    }

    sendJson(res, 404, { ok: false, error: "Không tìm thấy điểm cuối xác thực." });
  };

  const handler = async (req: ProxyRequest, res: ProxyResponse) => {
    try {
      await router(req, res);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Lỗi không xác định.";
      console.error("[auth] yêu cầu thất bại:", message);
      if (!res.statusCode || res.statusCode === 200) sendJson(res, 500, { ok: false, error: message });
    }
  };

  const attach = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use("/api/auth", handler as unknown as Connect.NextHandleFunction);
  };

  return {
    name: "umbo-auth-server",
    configResolved(resolved) {
      const envDir = typeof resolved.envDir === "string" ? resolved.envDir : resolved.root;
      state.config = readConfig(resolved.mode, envDir, resolved.root);
      state.file = join(state.config.dir, "auth.json");
      try {
        if (existsSync(state.file)) {
          const parsedFile: unknown = JSON.parse(readFileSync(state.file, "utf8"));
          const rawRootEmail =
            parsedFile && typeof parsedFile === "object" && "users" in parsedFile
              ? (parsedFile as { users?: Record<string, { email?: unknown }> }).users?.[BOOTSTRAP_ID]?.email
              : undefined;
          state.db = normalizeDb(parsedFile);
          // Ghi lại kho để email quản trị gốc cũ được thay bằng miền mới.
          if (typeof rawRootEmail === "string" && rawRootEmail.trim().toLowerCase() === LEGACY_BOOTSTRAP_EMAIL) {
            persist(state.db);
          }
        } else {
          state.db = emptyDb();
        }
      } catch (error) {
        console.error("[auth] không đọc được kho xác thực, tạo kho mới:", error);
        state.db = emptyDb();
      }
      prune(state.db);
      const setupRequired = Object.keys(state.db.credentials).length === 0;
      if (setupRequired) {
        const tokenFile = join(state.config.dir, "setup-token.txt");
        setupTokenFor(state.config);
        console.log(
          `[auth] chưa có mật khẩu quản trị. Khởi tạo tại /login bằng mã trong ${tokenFile}` +
            `${state.config.setupToken ? " (hoặc biến AUTH_SETUP_TOKEN)" : ""}.`,
        );
      } else {
        console.log(`[auth] kho xác thực: ${state.file} · ${Object.keys(state.db.users).length} tài khoản · ${Object.keys(state.db.sessions).length} phiên.`);
      }
    },
    configureServer(server) {
      attach(server);
    },
    configurePreviewServer(server) {
      attach(server);
    },
  };
}
