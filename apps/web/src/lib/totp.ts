/**
 * Tham số TOTP dùng chung cho giao diện.
 *
 * Mã hoá/kiểm tra TOTP chạy ở máy chủ (`vite.auth.ts`). Trình duyệt chỉ nhận
 * bí mật một lần để vẽ mã QR lúc đăng ký, và không giữ bí mật sau khi xác nhận.
 */

export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;
export const TOTP_ISSUER = "Ụm Bò · Bối Bối";

/** Nhóm bí mật thành cụm 4 ký tự cho dễ đọc và nhập tay. */
export function formatSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/** URI đăng ký cho Google Authenticator, Microsoft Authenticator, Authy, 1Password… */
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
