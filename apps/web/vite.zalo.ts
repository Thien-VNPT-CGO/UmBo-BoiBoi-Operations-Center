/**
 * Zalo connector cho M31 — Zalo QR · Nhập & điều chuyển.
 *
 * Phạm vi hợp lệ:
 *  - Nhận webhook từ Zalo Bot Platform / OA đã được cấp quyền.
 *  - Xác thực chữ ký HMAC-SHA256 nếu có ZALO_WEBHOOK_SECRET.
 *  - Giữ sự kiện trong bộ đệm ngắn để trình duyệt poll về.
 *
 * KHÔNG:
 *  - Đăng nhập tài khoản Zalo cá nhân, lưu cookie/session, quét QR login.
 *  - Tự động hoá tài khoản cá nhân trái điều khoản của Zalo.
 *  - Gửi tin vào nhóm khi chưa có quyền của bot/OA.
 *
 * Biến môi trường:
 *   ZALO_BOT_TOKEN            token bot/OA (bắt buộc để coi là đã cấu hình)
 *   ZALO_BOT_ID               ID bot/OA (chỉ để hiển thị)
 *   ZALO_WEBHOOK_SECRET       secret ký webhook
 *   ZALO_WEBHOOK_ALLOW_UNSIGNED=1  chỉ dùng khi thử nội bộ
 *   ZALO_PUBLIC_URL           URL công khai (mặc định dùng HARAVAN_PUBLIC_URL)
 */
import type { Connect, Plugin } from "vite";
import { loadEnv } from "vite";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

declare const process: { env: Record<string, string | undefined> };

const MAX_BYTES = 1024 * 1024;
const MAX_EVENTS = 200;

interface ZaloConfig {
  token: string;
  botId: string;
  webhookSecret: string;
  allowUnsigned: boolean;
  publicUrl: string;
}

interface ZaloEvent {
  id: string;
  groupId: string;
  groupName?: string;
  text: string;
  sender?: string;
  at: string;
  verified: boolean;
  rawType?: string;
}

interface ProxyRequest {
  url?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  on?(event: string, listener: (chunk?: unknown) => void): void;
}

interface ProxyResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

function sendJson(res: ProxyResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req: ProxyRequest, limit = MAX_BYTES): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!req.on) {
      resolve("");
      return;
    }
    let size = 0;
    const chunks: string[] = [];
    req.on("data", (chunk) => {
      const value = typeof chunk === "string" ? chunk : String(chunk ?? "");
      size += value.length;
      if (size > limit) {
        reject(new Error("Payload vượt quá 1 MB"));
        return;
      }
      chunks.push(value);
    });
    req.on("end", () => resolve(chunks.join("")));
    req.on("error", (error) => reject(error instanceof Error ? error : new Error(String(error))));
  });
}

function headerValue(req: ProxyRequest, name: string): string | undefined {
  const value = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function signatureMatches(secret: string, raw: string, signature: string): boolean {
  const hex = createHmac("sha256", secret).update(raw).digest("hex");
  const base64 = createHmac("sha256", secret).update(raw).digest("base64");
  const clean = signature.replace(/^sha256=/i, "").trim();
  return safeEqual(hex, clean) || safeEqual(base64, clean);
}

const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

function objectOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

/**
 * Hỗ trợ nhiều dạng payload webhook của Zalo Bot/OA. Không suy đoán trường
 * không tồn tại; nếu thiếu group id hoặc text thì trả null và webhook vẫn 200.
 */
function extractMessage(body: unknown): Omit<ZaloEvent, "at" | "verified"> | null {
  const root = objectOf(body);
  const data = objectOf(root.data);
  const message = objectOf(root.message ?? data.message ?? data);
  const chat = objectOf(message.chat ?? data.chat ?? root.chat ?? root.group);
  const sender = objectOf(message.from ?? message.sender ?? data.sender ?? root.sender);

  const text = str(message.text)
    || str(message.content)
    || str(root.text)
    || str(data.text)
    || str(root.content)
    || str(data.content);
  if (!text) return null;

  const groupId = str(chat.id)
    || str(message.chat_id)
    || str(chat.chat_id)
    || str(root.chat_id)
    || str(data.chat_id)
    || str(root.group_id)
    || str(data.group_id)
    || str(root.groupId)
    || str(data.groupId);
  if (!groupId) return null;

  const id = str(message.msg_id)
    || str(message.message_id)
    || str(root.msg_id)
    || str(root.message_id)
    || str(data.msg_id)
    || str(data.message_id)
    || str(root.id)
    || createHash("sha1").update(`${groupId}:${text}:${str(root.timestamp)}`).digest("hex").slice(0, 20);

  return {
    id,
    groupId,
    groupName: str(chat.name) || str(root.group_name) || str(data.group_name) || undefined,
    text,
    sender: str(sender.display_name) || str(sender.name) || str(root.sender_name) || str(data.sender_name) || undefined,
    rawType: str(root.event_name) || str(data.event_name) || str(root.event) || undefined,
  };
}

export function zaloProxy(): Plugin {
  let config: ZaloConfig = {
    token: "", botId: "", webhookSecret: "", allowUnsigned: false, publicUrl: "",
  };
  const events: ZaloEvent[] = [];
  const seen = new Set<string>();

  const pushEvent = (event: ZaloEvent) => {
    if (seen.has(event.id)) return false;
    seen.add(event.id);
    if (seen.size > MAX_EVENTS * 4) {
      let drop = seen.size - MAX_EVENTS * 4;
      for (const key of seen) {
        seen.delete(key);
        if (--drop <= 0) break;
      }
    }
    events.unshift(event);
    if (events.length > MAX_EVENTS) events.pop();
    return true;
  };

  const handler: Connect.NextHandleFunction = async (req, res) => {
    const request = req as unknown as ProxyRequest;
    const response = res as unknown as ProxyResponse;
    const rawUrl = request.url ?? "/";
    const path = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
    const [pathname, search = ""] = path.split("?");
    const method = (request.method ?? "GET").toUpperCase();

    if (pathname === "/status" || pathname === "/" || pathname === "/health") {
      sendJson(response, 200, {
        configured: Boolean(config.token),
        official: config.token ? "ZALO_BOT" : "UNVERIFIED",
        botId: config.botId || null,
        webhookPath: "/api/zalo/webhook",
        webhookUrl: config.publicUrl ? `${config.publicUrl}/api/zalo/webhook` : null,
        webhookConfigured: Boolean(config.webhookSecret) || config.allowUnsigned,
        lastEventAt: events[0]?.at ?? null,
        eventCount: events.length,
        hint: config.token
          ? undefined
          : "Đặt ZALO_BOT_TOKEN và ZALO_WEBHOOK_SECRET trong apps/web/.env.local. Khi chưa cấu hình, trang M31 vẫn cho quét QR nhóm và dán tin nhắn thủ công.",
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    if (pathname === "/events") {
      if (method !== "GET") {
        sendJson(response, 405, { error: "Chỉ hỗ trợ GET /api/zalo/events" });
        return;
      }
      const params = new URLSearchParams(search);
      const after = Number(params.get("after") ?? "0");
      const list = Number.isFinite(after) && after > 0
        ? events.filter((event) => new Date(event.at).getTime() > after)
        : events;
      sendJson(response, 200, {
        events: list,
        lastEventAt: events[0]?.at ?? null,
        configured: Boolean(config.token),
      });
      return;
    }

    if (pathname === "/webhook") {
      if (method !== "POST") {
        sendJson(response, 405, { error: "Webhook Zalo gửi bằng POST" });
        return;
      }
      if (!config.webhookSecret && !config.allowUnsigned) {
        sendJson(response, 503, {
          error: "Chưa cấu hình ZALO_WEBHOOK_SECRET",
          hint: "Đặt ZALO_WEBHOOK_SECRET trong apps/web/.env.local. Chỉ dùng ZALO_WEBHOOK_ALLOW_UNSIGNED=1 khi thử nội bộ.",
        });
        return;
      }

      let raw = "";
      try {
        raw = await readBody(request);
      } catch (error) {
        sendJson(response, 413, { error: error instanceof Error ? error.message : "Không đọc được payload" });
        return;
      }

      if (config.webhookSecret) {
        const signature = headerValue(request, "x-zalo-signature") ?? headerValue(request, "x-zalo-oa-signature");
        if (!signature) {
          sendJson(response, 401, { error: "Thiếu chữ ký X-Zalo-Signature" });
          return;
        }
        if (!signatureMatches(config.webhookSecret, raw, signature)) {
          console.warn("[zalo] webhook bị từ chối: chữ ký không khớp");
          sendJson(response, 401, { error: "Chữ ký webhook không hợp lệ" });
          return;
        }
      }

      let parsed: unknown = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        sendJson(response, 400, { error: "Payload webhook không phải JSON hợp lệ" });
        return;
      }

      const extracted = extractMessage(parsed);
      if (!extracted) {
        // Sự kiện không phải tin nhắn văn bản (follow, reaction…) — nhận nhưng bỏ qua.
        sendJson(response, 200, { ok: true, ignored: true, reason: "Không phải tin nhắn văn bản có group id." });
        return;
      }

      const event: ZaloEvent = {
        ...extracted,
        at: new Date().toISOString(),
        verified: Boolean(config.webhookSecret),
      };
      const added = pushEvent(event);
      if (added) console.log(`[zalo] tin nhắn nhóm ${event.groupId} · ${event.text.slice(0, 60)}`);
      sendJson(response, 200, { ok: true, duplicate: !added, id: event.id });
      return;
    }

    sendJson(response, 404, { error: `Không có endpoint ${pathname}` });
  };

  return {
    name: "umbo-zalo-connector",
    configResolved(resolved) {
      const envDir = typeof resolved.envDir === "string" ? resolved.envDir : resolved.root;
      const env = loadEnv(resolved.mode, envDir, "");
      const pick = (key: string) => String(process.env[key] ?? env[key] ?? "").trim();
      config = {
        token: pick("ZALO_BOT_TOKEN"),
        botId: pick("ZALO_BOT_ID"),
        webhookSecret: pick("ZALO_WEBHOOK_SECRET"),
        allowUnsigned: pick("ZALO_WEBHOOK_ALLOW_UNSIGNED") === "1",
        publicUrl: pick("ZALO_PUBLIC_URL") || pick("HARAVAN_PUBLIC_URL"),
      };
    },
    configureServer(server) {
      server.middlewares.use("/api/zalo", handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/zalo", handler);
    },
  };
}
