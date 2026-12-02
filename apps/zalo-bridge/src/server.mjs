/**
 * Cầu nối Zalo cá nhân cho phân hệ M32 — Quản lý Tổng hợp Zalo.
 *
 * Chạy trên máy người dùng, chỉ mở cổng trên 127.0.0.1. Trang web không bao giờ
 * đăng nhập Zalo, không giữ cookie; mọi phiên nằm trong thư mục .data của cầu nối.
 *
 * Cảnh báo: zca-js mô phỏng Zalo Web, không phải API chính thức. Tài khoản có thể
 * bị Zalo cảnh báo hoặc khóa. Chỉ dùng cho tài khoản nội bộ đã được chủ tài khoản
 * đồng ý.
 */
import http from "node:http";
import fs from "node:fs";
import zlib from "node:zlib";
import { URL } from "node:url";
import {
  BRIDGE_VERSION, DATA_DIR, HOST, PORT, TOKEN, ensureDirs, isOriginAllowed,
} from "./config.mjs";
import * as store from "./store.mjs";
import { ZaloBridge } from "./zalo.mjs";
import { testProxy } from "./proxy.mjs";
import { flushStore } from "./store.mjs";

ensureDirs();
store.initStore();

/**
 * Gói đồng bộ lịch sử Zalo nén bằng zstd. `node:zlib` chỉ giải nén được từ
 * Node.js 22.15; máy chủ cũ hơn cần gói `fzstd` (zca-js tự dùng khi thiếu).
 * Thiếu cả hai thì mọi lần đồng bộ đều lỗi nên phải báo rõ ngay khi khởi động.
 */
async function checkZstdSupport() {
  if (typeof zlib.zstdDecompressSync === "function") {
    console.log(`[zalo-bridge] Giải nén zstd: node:zlib (Node ${process.versions.node}).`);
    return;
  }
  try {
    await import("fzstd");
    console.log(`[zalo-bridge] Giải nén zstd: fzstd (Node ${process.versions.node} chưa hỗ trợ sẵn).`);
  } catch {
    console.error(
      "[zalo-bridge] THIẾU BỘ GIẢI NÉN ZSTD: đồng bộ lịch sử Zalo sẽ lỗi. " +
        "Chạy `npm install` trong apps/zalo-bridge (cài fzstd) hoặc nâng Node lên 22.15+.",
    );
  }
}

await checkZstdSupport();

/* ---------------- SSE ---------------- */

const clients = new Set();

function broadcast(type, payload) {
  const frame = `event: ${type}\ndata: ${JSON.stringify(payload ?? null)}\n\n`;
  for (const res of clients) {
    try { res.write(frame); } catch { clients.delete(res); }
  }
}

const bridge = new ZaloBridge(broadcast);

/* ---------------- HTTP helpers ---------------- */

function cors(req, res) {
  const origin = req.headers.origin || "";
  if (isOriginAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    // Chrome/Edge: trang HTTPS công khai gọi 127.0.0.1 phải qua preflight
    // Private Network Access, thiếu header này trình duyệt chặn request.
    if (req.headers["access-control-request-private-network"] === "true") {
      res.setHeader("Access-Control-Allow-Private-Network", "true");
    }
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Bridge-Token");
  res.setHeader("Access-Control-Max-Age", "600");
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function fail(res, status, error) {
  sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) });
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Payload quá lớn"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("JSON không hợp lệ");
  }
}

/** Ảnh/tệp đính kèm gửi dạng base64 nên cần giới hạn lớn hơn tin nhắn văn bản. */
async function readJsonLarge(req) {
  const raw = await readBody(req, 12 * 1024 * 1024);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("JSON không hợp lệ");
  }
}

function authorised(req, url) {
  if (!TOKEN) return true;
  const header = req.headers["x-bridge-token"];
  const query = url.searchParams.get("token");
  return header === TOKEN || query === TOKEN;
}

/* ---------------- server ---------------- */

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const path = url.pathname;

  if (!authorised(req, url)) {
    sendJson(res, 401, { ok: false, error: "Thiếu hoặc sai X-Bridge-Token." });
    return;
  }

  try {
    /* ---------- giao diện kiểm tra nhanh ---------- */
    if (req.method === "GET" && path === "/") {
      const health = bridge.health();
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(`<!doctype html><html lang="vi"><meta charset="utf-8">
<title>UmBoMilk · Zalo Bridge</title>
<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:48px auto;padding:0 20px;color:#1b1b1f}
code{background:#f2f2f6;padding:2px 6px;border-radius:6px}
td{padding:6px 12px;border-bottom:1px solid #eee}</style>
<h1>Zalo Bridge ${BRIDGE_VERSION}</h1>
<p>Đang chạy trên <code>${HOST}:${PORT}</code>. Dữ liệu phiên nằm trong <code>${DATA_DIR}</code>.</p>
<table>
<tr><td>Tài khoản đã lưu</td><td>${health.accounts}</td></tr>
<tr><td>Đang nghe tin</td><td>${health.listening}</td></tr>
<tr><td>Bộ đệm</td><td>${Math.round(health.storageBytes / 1024)} KB</td></tr>
</table>
<p>Mở trang web và vào <strong>M32 · Quản lý Tổng hợp Zalo</strong> để quét QR.</p>
</body></html>`);
      return;
    }

    if (req.method === "GET" && path === "/health") {
      sendJson(res, 200, { ok: true, bridge: bridge.health(), storage: DATA_DIR });
      return;
    }

    /**
     * Chẩn đoán lịch sử cloud message của một hội thoại (cần token như mọi route khác).
     * Trả đúng một trang thô để soát loại tin/nội dung khi Zalo đổi định dạng.
     */
    if (req.method === "GET" && path === "/debug/cloud-page") {
      const accountId = url.searchParams.get("accountId");
      const threadId = String(url.searchParams.get("threadId") ?? "");
      const cursor = url.searchParams.get("cursor") || undefined;
      const isOld = Number(url.searchParams.get("isOld") || 0);
      const limit = Math.max(1, Math.min(Number(url.searchParams.get("limit")) || 5, 50));
      const client = bridge.clients?.get(accountId);
      if (!client) return sendJson(res, 400, { ok: false, error: "Tài khoản Zalo chưa kết nối trên cầu nối." });
      try {
        const page = await client.api.getCloudMessage(threadId, cursor, { isOld });
        const msgs = (page?.groupMsgs ?? []).slice(0, limit).map((item) => {
          const data = item?.data ?? item;
          return {
            msgId: data?.msgId,
            cliMsgId: data?.cliMsgId,
            msgType: data?.msgType,
            uidFrom: data?.uidFrom,
            ts: data?.ts,
            isSelf: Boolean(item?.isSelf),
            content: typeof data?.content === "string" ? data.content.slice(0, 300) : data?.content,
            quote: data?.quote ? data.quote : null,
            propertyExt: data?.propertyExt ?? null,
          };
        });
        sendJson(res, 200, {
          ok: true,
          hasMore: page?.hasMore,
          isOld: page?.isOld,
          lastMsgId: page?.lastMsgId,
          count: (page?.groupMsgs ?? []).length,
          msgs,
        });
      } catch (error) {
        sendJson(res, 500, { ok: false, error: String(error?.message || error), code: error?.code });
      }
      return;
    }

    /* ---------- tài khoản ---------- */
    if (req.method === "GET" && path === "/accounts") {
      sendJson(res, 200, { ok: true, accounts: bridge.accounts() });
      return;
    }

    if (req.method === "POST" && path === "/accounts/login") {
      const body = await readJson(req);
      const result = await bridge.beginLogin({ label: body.label, proxy: body.proxy });
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    /**
     * Kiểm tra proxy tĩnh trước khi lưu/đăng nhập: gọi ra một dịch vụ IP công khai
     * qua proxy và trả về IP thoát + độ trễ. Mật khẩu không bao giờ bị ghi log.
     */
    if (req.method === "POST" && path === "/proxy/test") {
      const body = await readJson(req);
      const result = await testProxy(body.proxy ?? body);
      // Bọc trong `test` để cờ `ok` của HTTP không lẫn với kết quả kiểm tra.
      sendJson(res, 200, { ok: true, test: result });
      return;
    }

    const loginMatch = path.match(/^\/logins\/([^/]+)$/);
    if (req.method === "GET" && loginMatch) {
      const state = bridge.getLogin(decodeURIComponent(loginMatch[1]));
      if (!state) return sendJson(res, 404, { ok: false, error: "Không có phiên đăng nhập này." });
      sendJson(res, 200, { ok: true, login: state });
      return;
    }

    const cancelMatch = path.match(/^\/logins\/([^/]+)\/cancel$/);
    if (req.method === "POST" && cancelMatch) {
      const ok = bridge.cancelLogin(decodeURIComponent(cancelMatch[1]));
      sendJson(res, ok ? 200 : 404, { ok });
      return;
    }

    const accountMatch = path.match(/^\/accounts\/([^/]+)(?:\/(refresh|sync|logout|proxy|reconnect))?$/);
    if (accountMatch) {
      const accountId = decodeURIComponent(accountMatch[1]);
      const action = accountMatch[2] || "";

      if (req.method === "POST" && action === "logout") {
        await bridge.logout(accountId);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === "POST" && action === "proxy") {
        const body = await readJson(req);
        const result = await bridge.setAccountProxy(accountId, body);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (req.method === "POST" && action === "reconnect") {
        const result = await bridge.reconnectAccount(accountId);
        sendJson(res, 200, { ok: true, account: result.account, proxy: result.proxy });
        return;
      }

      if (req.method === "POST" && action === "refresh") {
        const result = await bridge.refreshConversations(accountId);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (req.method === "POST" && action === "sync") {
        const body = await readJson(req);
        const result = await bridge.syncHistory({ accountId, days: body.days });
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
    }

    /* ---------- hội thoại & tin nhắn ---------- */
    if (req.method === "GET" && path === "/conversations") {
      const accountId = url.searchParams.get("accountId") || undefined;
      sendJson(res, 200, { ok: true, conversations: store.getConversations(accountId) });
      return;
    }

    if (req.method === "GET" && path === "/messages") {
      const accountId = url.searchParams.get("accountId") || "";
      const threadId = url.searchParams.get("threadId") || "";
      if (!accountId || !threadId) return sendJson(res, 400, { ok: false, error: "Thiếu accountId/threadId." });
      const conversationId = `${accountId}:${threadId}`;
      const messages = store.getMessages(conversationId, Number(url.searchParams.get("limit")) || 100);
      const conversation = store.getConversation(conversationId);
      sendJson(res, 200, { ok: true, conversationId, conversation, messages });
      return;
    }

    if (req.method === "POST" && path === "/messages") {
      const body = await readJson(req);
      const message = await bridge.sendText({
        accountId: body.accountId,
        threadId: String(body.threadId ?? ""),
        threadType: body.threadType === "group" ? "group" : "user",
        text: body.text,
      });
      sendJson(res, 200, { ok: true, message });
      return;
    }

    if (req.method === "POST" && path === "/messages/attachment") {
      const body = await readJsonLarge(req);
      const message = await bridge.sendAttachment({
        accountId: body.accountId,
        threadId: String(body.threadId ?? ""),
        threadType: body.threadType === "group" ? "group" : "user",
        text: body.text,
        fileName: body.fileName,
        mime: body.mime,
        dataBase64: body.dataBase64,
        thumbBase64: body.thumbBase64,
        width: body.width,
        height: body.height,
        kind: body.kind,
      });
      sendJson(res, 200, { ok: true, message });
      return;
    }

    if (req.method === "POST" && path === "/messages/recall") {
      const body = await readJson(req);
      await bridge.recallMessage({
        accountId: body.accountId,
        threadId: String(body.threadId ?? ""),
        threadType: body.threadType === "group" ? "group" : "user",
        msgId: body.msgId,
        cliMsgId: body.cliMsgId,
      });
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && path === "/messages/read") {
      const body = await readJson(req);
      const conversationId = body.conversationId || `${body.accountId}:${body.threadId}`;
      const conversation = bridge.markRead(conversationId);
      sendJson(res, 200, { ok: true, conversation });
      return;
    }

    if (req.method === "POST" && path === "/messages/older") {
      const body = await readJson(req);
      const accountId = body.accountId;
      const threadId = String(body.threadId ?? "");
      const threadType = body.threadType === "group" ? "group" : "user";
      const lastMsgId = body.lastMsgId ? String(body.lastMsgId) : null;
      const client = bridge.clients?.get(accountId);
      if (!client) return sendJson(res, 400, { ok: false, error: "Tài khoản Zalo chưa kết nối trên cầu nối." });
      // Đợi khoá mã hoá sẵn sàng (tối đa 20 giây) để tránh lỗi listener chưa khởi tạo.
      await bridge.waitForCipher(client, 20_000);
      if (!client.live) return sendJson(res, 400, { ok: false, error: "Kênh đang mất kết nối, chờ kết nối lại rồi thử." });
      bridge.requestOlder({ accountId, threadId, threadType, lastMsgId });
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && path === "/messages/backfill") {
      const body = await readJson(req);
      const accountId = body.accountId;
      const threadId = String(body.threadId ?? "");
      const threadType = body.threadType === "group" ? "group" : "user";
      const client = bridge.clients?.get(accountId);
      if (!client) return sendJson(res, 400, { ok: false, error: "Tài khoản Zalo chưa kết nối trên cầu nối." });
      await bridge.waitForCipher(client, 20_000);
      if (!client.live) return sendJson(res, 400, { ok: false, error: "Kênh đang mất kết nối, chờ kết nối lại rồi thử." });
      const result = await bridge.backfillHistory({
        accountId,
        threadId,
        threadType,
        rounds: body.rounds,
        waitMs: body.waitMs,
      });
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (req.method === "POST" && path === "/typing") {
      const body = await readJson(req);
      const ok = await bridge.sendTyping({
        accountId: body.accountId,
        threadId: String(body.threadId ?? ""),
        threadType: body.threadType === "group" ? "group" : "user",
      });
      sendJson(res, 200, { ok });
      return;
    }

    /* ---------- SSE ---------- */
    if (req.method === "GET" && path === "/events") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.write("retry: 3000\n\n");
      res.write(`event: hello\ndata: ${JSON.stringify({ bridge: bridge.health() })}\n\n`);
      clients.add(res);

      const heartbeat = setInterval(() => {
        try { res.write(`event: ping\ndata: ${Date.now()}\n\n`); } catch { /* bỏ qua */ }
      }, 25_000);
      heartbeat.unref?.();

      const cleanup = () => {
        clearInterval(heartbeat);
        clients.delete(res);
      };
      req.on("close", cleanup);
      req.on("error", cleanup);
      return;
    }

    sendJson(res, 404, { ok: false, error: `Không có endpoint ${req.method} ${path}` });
  } catch (error) {
    console.error("[zalo-bridge] Lỗi xử lý", req.method, path, error);
    fail(res, 500, error);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[zalo-bridge] Zalo Bridge ${BRIDGE_VERSION} chạy tại http://${HOST}:${PORT}`);
  console.log(`[zalo-bridge] Dữ liệu: ${DATA_DIR}`);
  console.log("[zalo-bridge] Đang khôi phục phiên đã lưu…");
  bridge.resumeSessions().then(() => {
    const health = bridge.health();
    console.log(`[zalo-bridge] Sẵn sàng · ${health.accounts} tài khoản · ${health.listening} đang nghe tin`);
  });
  // Quét định kỳ: tự đồng bộ lại sau lỗi hoặc theo chu kỳ AUTO_SYNC_HOURS.
  setInterval(() => bridge.autoSyncAll(), 15 * 60_000).unref?.();
});

function shutdown(signal) {
  console.log(`\n[zalo-bridge] Nhận ${signal}, đang đóng…`);
  try { flushStore(); } catch { /* bỏ qua */ }
  for (const res of clients) {
    try { res.end(); } catch { /* bỏ qua */ }
  }
  clients.clear();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref?.();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Giữ tham chiếu để không bị coi là import thừa.
export { bridge, server, fs };
