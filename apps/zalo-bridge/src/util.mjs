import fs from "node:fs";
import path from "node:path";

let counter = 0;

export function uid(prefix = "id") {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

/** Đọc JSON, trả về giá trị dự phòng nếu tệp chưa có hoặc hỏng. */
export function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, "utf8");
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** Ghi nguyên tử: ghi tệp tạm rồi đổi tên để không bao giờ để lại JSON dở dang. */
export function writeJson(file, value) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
    fs.renameSync(tmp, file);
    return true;
  } catch (error) {
    console.error("[zalo-bridge] Không ghi được", file, error?.message ?? error);
    return false;
  }
}

/** Zalo trả `ts` dạng chuỗi mili-giây; chuẩn hoá về ISO để web hiển thị. */
export function toIso(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return nowIso();
  return new Date(n).toISOString();
}

export function clampText(value, max = 4000) {
  const text = String(value ?? "");
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
