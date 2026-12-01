#!/usr/bin/env node
/**
 * Mở tunnel HTTPS công khai tới dev server để Haravan gọi webhook.
 *
 * Cách dùng (terminal thứ hai, sau khi `npm run dev` đã chạy):
 *   npm run tunnel
 *
 * Script tự:
 *   1. Chạy cloudflared (ưu tiên) hoặc ngrok tới http://localhost:5173.
 *   2. Bắt URL HTTPS công khai.
 *   3. Ghi HARAVAN_PUBLIC_URL vào apps/web/.env.local (Vite tự nạp lại).
 *   4. In ra đúng URL webhook cho từng cửa hàng để dán vào Haravan Admin.
 *
 * Lưu ý: URL quick tunnel đổi mỗi lần chạy. Khi đổi URL, phải sửa lại webhook
 * trong Haravan Admin (hoặc dùng tunnel có tên miền cố định).
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");
const envLocal = join(webRoot, ".env.local");
const port = process.env.PORT || "5173";
const target = `http://localhost:${port}`;

const URL_PATTERN = /https:\/\/[a-z0-9-]+\.(?:trycloudflare\.com|ngrok-free\.app|ngrok\.app|ngrok-free\.dev)/i;

function upsertEnv(url) {
  const line = `HARAVAN_PUBLIC_URL=${url}`;
  const current = existsSync(envLocal) ? readFileSync(envLocal, "utf8") : "";
  const next = /^HARAVAN_PUBLIC_URL=.*$/m.test(current)
    ? current.replace(/^HARAVAN_PUBLIC_URL=.*$/m, line)
    : `${current}${current && !current.endsWith("\n") ? "\n" : ""}${line}\n`;
  writeFileSync(envLocal, next, "utf8");
  console.log(`\n[tunnel] Đã ghi ${line} vào apps/web/.env.local`);
}

function clearEnv() {
  if (!existsSync(envLocal)) return;
  const current = readFileSync(envLocal, "utf8");
  if (!/^HARAVAN_PUBLIC_URL=/m.test(current)) return;
  writeFileSync(envLocal, current.replace(/^HARAVAN_PUBLIC_URL=.*\r?\n?/m, ""), "utf8");
  console.log("[tunnel] Đã xoá HARAVAN_PUBLIC_URL khỏi .env.local (tunnel đã đóng).");
}

function printWebhookUrls(url) {
  const base = url.replace(/\/+$/, "");
  console.log("\n──────────────────────────────────────────────────────────");
  console.log("Dán 2 URL sau vào Haravan Admin → Cài đặt → Thông báo → Webhooks:");
  console.log(`  Ụm Bò Milk : ${base}/api/haravan/umbo/webhook`);
  console.log(`  Bối Bối    : ${base}/api/haravan/boi/webhook`);
  console.log("Chủ đề: orders/create, orders/updated, orders/cancelled, orders/paid, orders/fulfilled");
  console.log("Khi tạo webhook, dán giá trị HARAVAN_WEBHOOK_SECRET trong apps/web/.env.local vào ô secret.");
  console.log("(Máy chủ đã có sẵn secret; Haravan phải dùng đúng secret đó để chữ ký HMAC khớp.)");
  console.log("──────────────────────────────────────────────────────────\n");
}

function run(command, args, label, useShell = false) {
  console.log(`[tunnel] ${label}: ${command} ${args.join(" ")}`);
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], shell: useShell, windowsHide: true });
  let found = false;

  const scan = (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text);
    if (found) return;
    const match = text.match(URL_PATTERN);
    if (match) {
      found = true;
      upsertEnv(match[0]);
      printWebhookUrls(match[0]);
    }
  };

  child.stdout?.on("data", scan);
  child.stderr?.on("data", scan);
  child.on("error", (error) => {
    console.error(`[tunnel] Không chạy được ${command}: ${error.message}`);
    process.exitCode = 1;
  });
  child.on("exit", (code) => {
    if (found) clearEnv();
    if (!found) {
      console.error(`\n[tunnel] ${label} dừng (mã ${code}) mà chưa lấy được URL HTTPS.`);
      console.error("Kiểm tra đã đăng nhập/cài đặt tunnel chưa:");
      console.error("  cloudflared: cài từ https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/");
      console.error("  ngrok:       cài từ https://ngrok.com/download rồi chạy `ngrok config add-authtoken <token>`");
    }
  });

  const stop = () => child.kill();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

if (process.argv.includes("--ngrok")) {
  run("ngrok", ["http", port, "--log", "stdout"], "ngrok", process.platform === "win32");
} else {
  const local = join(webRoot, "tools", process.platform === "win32" ? "cloudflared.exe" : "cloudflared");
  const command = existsSync(local) ? local : "cloudflared";
  run(command, ["tunnel", "--url", target, "--no-autoupdate"], "cloudflared");
}
