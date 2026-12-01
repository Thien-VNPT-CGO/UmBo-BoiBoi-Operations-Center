import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, "..");
/** Thư mục dữ liệu (phiên Zalo + bộ đệm). Đặt ngoài mã nguồn khi chạy trên máy chủ. */
export const DATA_DIR = process.env.ZALO_BRIDGE_DATA_DIR
  ? path.resolve(process.env.ZALO_BRIDGE_DATA_DIR)
  : path.join(ROOT, ".data");
export const SESSION_DIR = path.join(DATA_DIR, "sessions");
export const STATE_FILE = path.join(DATA_DIR, "state.json");

export const PORT = Number(process.env.ZALO_BRIDGE_PORT || 4321);
export const HOST = process.env.ZALO_BRIDGE_HOST || "127.0.0.1";
/** Nếu đặt, mọi request phải kèm header `x-bridge-token`. Chỉ dùng khi không chạy localhost. */
export const TOKEN = process.env.ZALO_BRIDGE_TOKEN || "";

/** Chỉ cho phép trang chạy trên máy này gọi cầu nối. */
export const CORS_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * Origin HTTPS của bản web đã triển khai được phép gọi cầu nối cục bộ.
 *
 * Trang web trên máy chủ vẫn có thể gọi cầu nối ở `127.0.0.1` của người dùng,
 * nhưng trình duyệt chỉ cho đọc phản hồi khi cầu nối trả `Access-Control-Allow-Origin`
 * đúng origin đó. Khai báo thêm bằng `ZALO_BRIDGE_ORIGINS` (phân tách bằng dấu phẩy)
 * nếu chạy web ở tên miền khác.
 */
export const ALLOWED_ORIGINS = new Set(
  (process.env.ZALO_BRIDGE_ORIGINS || "https://operations-center-umbomilk-boiboi.duckdns.org")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean),
);

/** Origin có được phép đọc phản hồi không (localhost luôn được phép). */
export function isOriginAllowed(origin) {
  if (!origin) return false;
  if (CORS_ORIGIN.test(origin)) return true;
  return ALLOWED_ORIGINS.has(origin.replace(/\/+$/, ""));
}

/** Số tin nhắn giữ lại cho mỗi hội thoại trong bộ đệm cục bộ. */
export const MAX_MESSAGES_PER_THREAD = Math.max(100, Math.min(Number(process.env.ZALO_MAX_MESSAGES || 5000) || 5000, 20000));

/** Số hội thoại tối đa nạp từ danh bạ (tránh tài khoản có hàng nghìn bạn). */
export const MAX_CONVERSATIONS = 800;

/**
 * Tự đồng bộ lịch sử từ điện thoại khi kết nối / khôi phục phiên.
 * Điện thoại phải online và có thể phải bấm xác nhận trong ứng dụng Zalo.
 */
export const AUTO_SYNC = process.env.ZALO_AUTO_SYNC !== "0";
/** Số ngày đồng bộ định kỳ cho kênh đã từng đồng bộ. */
export const AUTO_SYNC_DAYS = Math.max(1, Math.min(Number(process.env.ZALO_AUTO_SYNC_DAYS || 7) || 7, 365));
/** Lần đồng bộ đầu tiên ngay sau khi quét QR: lấy lùi sâu hơn để có dữ liệu cũ. */
export const FIRST_SYNC_DAYS = Math.max(1, Math.min(Number(process.env.ZALO_FIRST_SYNC_DAYS || 90) || 90, 3650));
/** Giới hạn số ngày cho một yêu cầu đồng bộ (thủ công hoặc tự động). */
export const MAX_SYNC_DAYS = Math.max(1, Math.min(Number(process.env.ZALO_MAX_SYNC_DAYS || 365) || 365, 3650));
export const AUTO_SYNC_HOURS = Math.max(1, Math.min(Number(process.env.ZALO_AUTO_SYNC_HOURS || 6) || 6, 168));
/** Sau lần thất bại, chờ bao lâu mới tự thử lại (giờ). */
export const AUTO_SYNC_RETRY_HOURS = Math.max(0.25, Math.min(Number(process.env.ZALO_AUTO_SYNC_RETRY_HOURS || 2) || 2, 24));
export const AUTO_SYNC_CONFIRM_TIMEOUT_MS =
  Math.max(5, Math.min(Number(process.env.ZALO_AUTO_SYNC_CONFIRM_TIMEOUT || 45) || 45, 300)) * 1000;
/** Lần đồng bộ đầu tiên chờ xác nhận lâu hơn vì người dùng vừa quét QR và đang cầm điện thoại. */
export const FIRST_SYNC_CONFIRM_TIMEOUT_MS =
  Math.max(10, Math.min(Number(process.env.ZALO_FIRST_SYNC_CONFIRM_TIMEOUT || 120) || 120, 300)) * 1000;
/** Khi có tin mới ở hội thoại chưa có lịch sử, xin Zalo gửi bù tin cũ hơn. */
export const BACKFILL_ON_MESSAGE = process.env.ZALO_BACKFILL !== "0";

export const USER_AGENT =
  process.env.ZALO_USER_AGENT ||
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";

export const BRIDGE_VERSION = "1.0.0";

export function ensureDirs() {
  fs.mkdirSync(SESSION_DIR, { recursive: true });
}
