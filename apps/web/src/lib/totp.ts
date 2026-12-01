/**
 * TOTP (RFC 6238) chạy hoàn toàn trong trình duyệt.
 *
 * - Bí mật là chuỗi Base32, đăng ký được bằng Google Authenticator, Microsoft
 *   Authenticator, Authy, 1Password… qua URI `otpauth://`.
 * - Mã 6 số đổi mỗi 30 giây, chấp nhận lệch ±1 bước để bù sai số đồng hồ.
 * - Mỗi bộ 8 mã dự phòng chỉ dùng một lần, lưu dưới dạng băm SHA‑256.
 *
 * Đây vẫn là mô phỏng phía client cho bản chạy cục bộ: kho bí mật nằm trong
 * localStorage của chính người dùng. Hệ thống thật phải giữ bí mật ở máy chủ.
 */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BACKUP_PEPPER = "umbo-totp-backup-v1";

export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;
export const TOTP_ISSUER = "Ụm Bò · Bối Bối";

/* ------------------------------------------------------------------ */
/*  Base32                                                             */
/* ------------------------------------------------------------------ */

export function base32Encode(bytes: Uint8Array): string {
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

export function base32Decode(input: string): Uint8Array {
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
  return new Uint8Array(out);
}

/** Nhóm bí mật thành cụm 4 ký tự cho dễ đọc và nhập tay. */
export function formatSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/* ------------------------------------------------------------------ */
/*  Sinh bí mật                                                        */
/* ------------------------------------------------------------------ */

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

/** 160 bit (20 byte) — kích thước khuyến nghị cho TOTP HMAC‑SHA1. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/* ------------------------------------------------------------------ */
/*  Mã TOTP                                                            */
/* ------------------------------------------------------------------ */

function hasSubtle(): boolean {
  return typeof crypto !== "undefined" && !!crypto.subtle && typeof crypto.subtle.sign === "function";
}

function stepBytes(step: number): Uint8Array {
  const bytes = new Uint8Array(8);
  let remaining = step;
  for (let i = 7; i >= 0; i -= 1) {
    bytes[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  return bytes;
}

function truncate(bytes: Uint8Array): number {
  const offset = bytes[bytes.length - 1] & 0x0f;
  return (
    ((bytes[offset] & 0x7f) << 24) |
    ((bytes[offset + 1] & 0xff) << 16) |
    ((bytes[offset + 2] & 0xff) << 8) |
    (bytes[offset + 3] & 0xff)
  );
}

/** Mã dự phòng khi trình duyệt không hỗ trợ Web Crypto (vẫn tất định theo bước). */
function liteStepCode(secret: string, step: number, digits: number): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  const input = `${secret}\u0000${step}`;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  const value = ((h1 >>> 0) * 1_000_003 + (h2 >>> 0)) % 10 ** digits;
  return value.toString().padStart(digits, "0");
}

export function totpStep(atMs = Date.now(), period = TOTP_PERIOD): number {
  return Math.floor(atMs / 1000 / period);
}

/** Mã hiện tại cho một bí mật Base32. */
export async function totpCode(
  secret: string,
  atMs = Date.now(),
  digits = TOTP_DIGITS,
  period = TOTP_PERIOD,
): Promise<string> {
  const step = totpStep(atMs, period);
  if (!hasSubtle()) return liteStepCode(secret, step, digits);
  const key = await crypto.subtle.importKey(
    "raw",
    base32Decode(secret) as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, stepBytes(step) as unknown as BufferSource);
  const code = truncate(new Uint8Array(signature)) % 10 ** digits;
  return code.toString().padStart(digits, "0");
}

export interface TotpVerification {
  ok: boolean;
  /** Bước thời gian khớp — dùng để chống dùng lại cùng một mã. */
  step: number;
}

/**
 * Kiểm tra mã nhập vào, chấp nhận lệch `window` bước mỗi phía.
 * `notBefore` chặn phát lại mã cũ đã dùng thành công.
 */
export async function verifyTotp(
  secret: string,
  token: string,
  options: { atMs?: number; window?: number; digits?: number; period?: number; notBefore?: number } = {},
): Promise<TotpVerification> {
  const digits = options.digits ?? TOTP_DIGITS;
  const period = options.period ?? TOTP_PERIOD;
  const window = options.window ?? 1;
  const atMs = options.atMs ?? Date.now();
  const normalized = token.replace(/\D/g, "");
  if (normalized.length !== digits) return { ok: false, step: 0 };

  const current = totpStep(atMs, period);
  for (let offset = -window; offset <= window; offset += 1) {
    const step = current + offset;
    if (step < 0) continue;
    const expected = await totpCode(secret, step * period * 1000, digits, period);
    if (expected === normalized) {
      if (options.notBefore !== undefined && step <= options.notBefore) {
        return { ok: false, step: 0 };
      }
      return { ok: true, step };
    }
  }
  return { ok: false, step: 0 };
}

/* ------------------------------------------------------------------ */
/*  URI đăng ký cho ứng dụng xác thực                                  */
/* ------------------------------------------------------------------ */

export function otpauthUri(secret: string, email: string, issuer = TOTP_ISSUER): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/* ------------------------------------------------------------------ */
/*  Mã dự phòng                                                        */
/* ------------------------------------------------------------------ */

/** Sinh mã dạng `XXXX-XXXX`, loại bỏ ký tự dễ nhầm (0/O, 1/I/L). */
export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    let raw = "";
    for (let j = 0; j < 8; j += 1) {
      const bytes = randomBytes(1);
      raw += BACKUP_ALPHABET[bytes[0] % BACKUP_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

export function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

function liteHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/** Băm mã dự phòng — mã có 40 bit ngẫu nhiên nên SHA‑256 một lượt là đủ. */
export async function hashBackupCode(code: string): Promise<string> {
  const input = `${BACKUP_PEPPER}\u0000${normalizeBackupCode(code)}`;
  if (!hasSubtle()) return liteHash(input);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input) as unknown as BufferSource);
  return toHex(new Uint8Array(digest));
}

/** Trả về chỉ số mã khớp (hoặc -1). */
export async function findBackupCode(code: string, hashes: string[]): Promise<number> {
  const normalized = normalizeBackupCode(code);
  if (normalized.length !== 8) return -1;
  const hash = await hashBackupCode(normalized);
  return hashes.findIndex((candidate) => candidate === hash);
}
