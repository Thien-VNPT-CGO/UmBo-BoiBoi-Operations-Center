import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, "..");
export const DATA_DIR = path.join(ROOT, ".data");
export const SHOT_DIR = path.join(DATA_DIR, "shots");
export const PROFILE_DIR = path.join(DATA_DIR, "profile");

/**
 * Nhãn mặc định để dò phần tử trên Haravan Admin.
 * Có thể ghi đè trong agent.config.json mà không cần sửa mã.
 */
const DEFAULT_SELECTORS = {
  create: ["Tạo phiếu", "Tạo chuyển kho", "Tạo phiếu chuyển kho", "Thêm phiếu", "Tạo mới"],
  source: ["Kho xuất", "Từ kho", "Kho nguồn", "Chi nhánh xuất", "Kho gửi"],
  target: ["Kho nhập", "Đến kho", "Kho đích", "Chi nhánh nhập", "Kho nhận"],
  addProduct: ["Thêm sản phẩm", "Chọn sản phẩm", "Thêm hàng hóa", "Thêm dòng"],
  search: ["Tìm sản phẩm", "Tìm kiếm sản phẩm", "Tìm theo tên", "Tìm kiếm"],
  quantity: ["Số lượng", "SL", "Số lượng nhập"],
  save: ["Lưu nháp", "Lưu phiếu", "Lưu"],
  discard: ["Hủy", "Huỷ", "Đóng", "Quay lại"],
  receive: ["Nhận hàng", "Xác nhận nhận hàng", "Nhận kho"],
  confirm: ["Đồng ý", "Xác nhận", "OK", "Có"],
};

export function loadConfig() {
  const configPath = process.env.AGENT_CONFIG || path.join(ROOT, "agent.config.json");
  let file = {};
  try {
    file = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch {
    /* dùng mặc định */
  }

  const env = process.env;
  return {
    host: env.AGENT_HOST || "127.0.0.1",
    port: Number(env.AGENT_PORT || 4319),
    haravanOrigin: String(
      file.haravanOrigin || env.HARAVAN_ADMIN_ORIGIN || "https://umbomilk.myharavan.com",
    ).replace(/\/+$/, ""),
    transferPath: file.transferPath || env.HARAVAN_TRANSFER_PATH || "/admin/inventories/transfers",
    channel: file.channel || env.AGENT_CHANNEL || "",
    headless: file.headless ?? process.env.AGENT_HEADLESS === "1",
    slowMoMs: Number(file.slowMoMs ?? 120),
    timeoutMs: Number(file.timeoutMs ?? 25_000),
    selectors: { ...DEFAULT_SELECTORS, ...(file.selectors || {}) },
    configPath,
  };
}

export function ensureDirs() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
}
