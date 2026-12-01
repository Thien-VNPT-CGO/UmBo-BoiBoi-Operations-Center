/**
 * Haravan proxy — giữ token ở phía server, không bao giờ gửi xuống trình duyệt.
 *
 * Hỗ trợ nhiều cửa hàng Haravan (mỗi thương hiệu một store, một token riêng):
 *   HARAVAN_UMBO_TOKEN / HARAVAN_UMBO_DOMAIN   → /api/haravan/umbo/*
 *   HARAVAN_BOI_TOKEN  / HARAVAN_BOI_DOMAIN    → /api/haravan/boi/*
 *   HARAVAN_ACCESS_TOKEN (một store duy nhất)  → /api/haravan/*
 *
 * Thời gian thực:
 *   GET  /api/haravan/stream             → SSE, đẩy sự kiện đơn hàng xuống trình duyệt
 *   POST /api/haravan/<store>/webhook    → nhận webhook Haravan (xác thực HMAC-SHA256)
 *   Poll dự phòng mỗi HARAVAN_POLL_MS (mặc định 8 giây) khi chưa có webhook.
 */
import type { Connect, Plugin } from "vite";
import { loadEnv } from "vite";

declare const process: { env: Record<string, string | undefined> };

const DEFAULT_BASE = "https://apis.haravan.com/com";
const DEFAULT_POLL_MS = 5_000;
/** Chỉ cho phép các nhóm tài nguyên đọc dữ liệu đã biết. */
const ALLOWED_PATH = /^\/(orders|products|customers|users|shop|locations|transactions|refunds|inventory_levels|inventory_adjustments|inventory_locations|inventories|inventorytransfer|collects|smart_collections|custom_collections)(\/|\.|$)/i;
/**
 * Ghi dữ liệu chỉ mở đúng hai endpoint tạo phiếu nháp của M30.
 * Không mở toàn bộ nhóm `inventories` để tránh ghi nhầm.
 */
const WRITE_ALLOWED_PATH = /^\/(inventories\/transfer\.json|inventories\/adjustorset\.json)$/i;

interface StoreConfig {
  key: string;
  label: string;
  domain: string;
  token: string;
  webhookSecret: string;
}

interface HaravanConfig {
  stores: StoreConfig[];
  base: string;
  writeEnabled: boolean;
  timeoutMs: number;
  pollMs: number;
  webhookSecret: string;
  allowUnsignedWebhook: boolean;
  /** URL công khai (https) dùng để dựng đường dẫn webhook hiển thị cho người dùng. */
  publicUrl: string;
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
  write?(chunk: string): boolean;
  end(body?: string): void;
  on?(event: string, listener: () => void): void;
}

interface LiveEvent {
  type: "order";
  store: string;
  storeLabel: string;
  topic: string;
  order: Record<string, unknown>;
  at: string;
  source: "webhook" | "poll";
}

function cleanDomain(value: string): string {
  return value.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

function cleanPublicUrl(value: string): string {
  if (!value) return "";
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function readConfig(mode: string, envDir: string): HaravanConfig {
  const env = loadEnv(mode, envDir, "");
  const pick = (key: string) => String(process.env[key] ?? env[key] ?? "").trim();
  const timeout = Number(pick("HARAVAN_TIMEOUT_MS"));
  const poll = Number(pick("HARAVAN_POLL_MS"));

  const stores: StoreConfig[] = [];
  const umboToken = pick("HARAVAN_UMBO_TOKEN");
  const boiToken = pick("HARAVAN_BOI_TOKEN");
  const umboDomain = cleanDomain(pick("HARAVAN_UMBO_DOMAIN"));
  const boiDomain = cleanDomain(pick("HARAVAN_BOI_DOMAIN"));
  const webhookSecret = pick("HARAVAN_WEBHOOK_SECRET");

  // Chỉ cần một trong hai thương hiệu có cấu hình là khai báo cả hai,
  // để giao diện hiển thị rõ cửa hàng nào còn thiếu token.
  if (umboToken || boiToken || umboDomain || boiDomain) {
    stores.push({
      key: "umbo", label: "Ụm Bò Milk", domain: umboDomain, token: umboToken,
      webhookSecret: pick("HARAVAN_UMBO_WEBHOOK_SECRET") || webhookSecret,
    });
    stores.push({
      key: "boi", label: "Bối Bối", domain: boiDomain, token: boiToken,
      webhookSecret: pick("HARAVAN_BOI_WEBHOOK_SECRET") || webhookSecret,
    });
  } else {
    const legacyToken = pick("HARAVAN_ACCESS_TOKEN");
    if (legacyToken) {
      const domain = cleanDomain(pick("HARAVAN_SHOP_DOMAIN"));
      stores.push({
        key: "default", label: domain || "Haravan", domain, token: legacyToken,
        webhookSecret,
      });
    }
  }

  return {
    stores,
    base: (pick("HARAVAN_API_BASE") || DEFAULT_BASE).replace(/\/+$/, ""),
    writeEnabled: pick("HARAVAN_ALLOW_WRITE") === "1",
    timeoutMs: Number.isFinite(timeout) && timeout >= 1000 ? timeout : 20_000,
    pollMs: Number.isFinite(poll) && poll >= 5_000 ? poll : DEFAULT_POLL_MS,
    webhookSecret,
    allowUnsignedWebhook: pick("HARAVAN_WEBHOOK_ALLOW_UNSIGNED") === "1",
    publicUrl: cleanPublicUrl(pick("HARAVAN_PUBLIC_URL")),
  };
}

/** Vân tay token: đủ để đối chiếu, không thể khôi phục token. */
function fingerprint(token: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < token.length; i += 1) {
    const c = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 + c, 0x85ebca6b);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return `${hex(h1)}${hex(h2)}`;
}

function sendJson(res: ProxyResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(payload);
}

function headerValue(req: ProxyRequest, name: string): string | undefined {
  const lower = name.toLowerCase();
  const raw = req.headers?.[lower] ?? req.headers?.[name];
  return Array.isArray(raw) ? raw[0] : raw;
}

function readRawBody(req: ProxyRequest, limit = 1_500_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!req.on) {
      resolve("");
      return;
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    req.on("data", (chunk) => {
      const view = chunk instanceof Uint8Array ? chunk : new TextEncoder().encode(String(chunk ?? ""));
      size += view.byteLength;
      if (size > limit) {
        reject(new Error("Payload webhook quá lớn"));
        return;
      }
      chunks.push(view);
    });
    req.on("end", () => {
      const total = chunks.reduce((sum, item) => sum + item.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const item of chunks) {
        merged.set(item, offset);
        offset += item.byteLength;
      }
      resolve(new TextDecoder().decode(merged));
    });
    req.on("error", (error) => reject(error instanceof Error ? error : new Error(String(error))));
  });
}

async function hmacBase64(secret: string, body: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("WebCrypto không khả dụng trên máy chủ này");
  const encoder = new TextEncoder();
  const key = await subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await subtle.sign("HMAC", key, encoder.encode(body));
  let binary = "";
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function describeUpstreamError(body: unknown, status: number): string {
  if (typeof body === "string") {
    const trimmed = body.trim();
    return trimmed ? trimmed.slice(0, 300) : `Haravan trả về HTTP ${status}`;
  }
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    for (const key of ["errors", "error_description", "error", "message"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim().slice(0, 300);
    }
  }
  return `Haravan trả về HTTP ${status}`;
}

function hintFor(status: number): string | undefined {
  if (status === 401 || status === 403) {
    return "Token Haravan không hợp lệ hoặc thiếu quyền. Kiểm tra lại private app: cần quyền đọc đơn hàng, sản phẩm, khách hàng.";
  }
  if (status === 404) return "Không tìm thấy tài nguyên. Kiểm tra HARAVAN_API_BASE và đường dẫn API.";
  if (status === 429) return "Đã chạm giới hạn tần suất của Haravan (80 request / 4 request mỗi giây). Đợi vài giây rồi thử lại.";
  return undefined;
}

interface StoreLiveStats {
  webhookHits: number;
  pollHits: number;
  lastWebhookAt?: string;
  lastEventAt?: string;
}

function storeHealth(store: StoreConfig, publicUrl: string, stats?: StoreLiveStats) {
  const base = publicUrl ? publicUrl.replace(/\/+$/, "") : "";
  return {
    key: store.key,
    label: store.label,
    domain: store.domain || null,
    configured: Boolean(store.token),
    tokenFingerprint: store.token ? fingerprint(store.token) : null,
    webhookConfigured: Boolean(store.webhookSecret),
    webhookUrl: base ? `${base}/api/haravan/${store.key}/webhook` : null,
    webhookHits: stats?.webhookHits ?? 0,
    pollHits: stats?.pollHits ?? 0,
    lastWebhookAt: stats?.lastWebhookAt ?? null,
    lastEventAt: stats?.lastEventAt ?? null,
  };
}

export function haravanProxy(): Plugin {
  let config: HaravanConfig = {
    stores: [], base: DEFAULT_BASE, writeEnabled: false, timeoutMs: 20_000,
    pollMs: DEFAULT_POLL_MS, webhookSecret: "", allowUnsignedWebhook: false, publicUrl: "",
  };

  /** Mỗi cửa hàng có hàng đợi riêng để giữ nhịp ≤ 4 request/giây. */
  const queues = new Map<string, Promise<unknown>>();
  const schedule = <T,>(storeKey: string, task: () => Promise<T>): Promise<T> => {
    const previous = queues.get(storeKey) ?? Promise.resolve();
    const run = previous.then(async () => {
      const started = Date.now();
      try {
        return await task();
      } finally {
        const gap = 280 - (Date.now() - started);
        if (gap > 0) await new Promise((resolve) => setTimeout(resolve, gap));
      }
    });
    queues.set(storeKey, run.catch(() => undefined));
    return run;
  };

  const callUpstream = (store: StoreConfig, rest: string, method: string, body?: string) =>
    schedule(store.key, async () => {
      const signal = AbortSignal.timeout(config.timeoutMs);
      return fetch(`${config.base}${rest}`, {
        method,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${store.token}`,
        },
        body: method === "POST" ? (body ?? JSON.stringify({})) : undefined,
        signal,
      });
    });

  // ── Trung tâm sự kiện thời gian thực ────────────────────────────────
  const subscribers = new Set<(event: LiveEvent) => void>();
  const history: LiveEvent[] = [];
  const versions = new Map<string, string>();
  const storeStats = new Map<string, StoreLiveStats>();
  const statsFor = (storeKey: string): StoreLiveStats => {
    let stats = storeStats.get(storeKey);
    if (!stats) {
      stats = { webhookHits: 0, pollHits: 0 };
      storeStats.set(storeKey, stats);
    }
    return stats;
  };
  let eventCount = 0;
  let lastEventAt: string | undefined;
  let lastPollAt: string | undefined;

  const emitOrder = (store: StoreConfig, topic: string, order: Record<string, unknown>, source: "webhook" | "poll") => {
    const id = order?.id;
    if (id === undefined || id === null) return;
    const key = `${store.key}:${id}`;
    const version = String(order.updated_at ?? order.created_at ?? "");
    if (version && versions.get(key) === version) return;
    if (version) versions.set(key, version);
    if (versions.size > 4_000) {
      let drop = versions.size - 4_000;
      for (const stale of versions.keys()) {
        versions.delete(stale);
        if (--drop <= 0) break;
      }
    }
    const event: LiveEvent = {
      type: "order",
      store: store.key,
      storeLabel: store.label,
      topic,
      order,
      at: new Date().toISOString(),
      source,
    };
    eventCount += 1;
    lastEventAt = event.at;
    const stats = statsFor(store.key);
    stats.lastEventAt = event.at;
    if (source === "webhook") {
      stats.webhookHits += 1;
      stats.lastWebhookAt = event.at;
    } else {
      stats.pollHits += 1;
    }
    history.unshift(event);
    if (history.length > 20) history.pop();
    for (const send of subscribers) {
      try {
        send(event);
      } catch {
        /* trình duyệt đã đóng kết nối, bỏ qua */
      }
    }
    console.log(`[haravan:${store.key}] realtime ${topic} · đơn ${String(id)} (${source})`);
  };

  const openStream = (res: ProxyResponse, storeKey?: string) => {
    const write = res.write?.bind(res);
    if (!write) {
      sendJson(res, 500, { error: "Máy chủ không hỗ trợ SSE" });
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    // Đệm 2 KB giúp proxy/CDN (Cloudflare, nginx) xả header ngay thay vì gom SSE.
    write(`: ${" ".repeat(2048)}\n\n`);
    write("retry: 3000\n\n");
    write(`event: hello\ndata: ${JSON.stringify({
      type: "hello",
      pollMs: config.pollMs,
      webhook: config.stores.some((item) => item.webhookSecret) || config.allowUnsignedWebhook,
      publicUrl: config.publicUrl || null,
      stores: config.stores.map((item) => ({
        key: item.key,
        label: item.label,
        webhookConfigured: Boolean(item.webhookSecret),
        webhookUrl: config.publicUrl ? `${config.publicUrl}/api/haravan/${item.key}/webhook` : null,
      })),
      lastEventAt,
      now: new Date().toISOString(),
    })}\n\n`);
    for (const event of [...history].reverse()) {
      if (!storeKey || event.store === storeKey) write(`event: order\ndata: ${JSON.stringify(event)}\n\n`);
    }
    const send = (event: LiveEvent) => {
      if (storeKey && event.store !== storeKey) return;
      write(`event: order\ndata: ${JSON.stringify(event)}\n\n`);
    };
    subscribers.add(send);
    let cleanup = () => {};
    const ping = setInterval(() => {
      try {
        write(": ping\n\n");
      } catch {
        cleanup();
      }
    }, 15_000);
    cleanup = () => {
      clearInterval(ping);
      subscribers.delete(send);
    };
    res.on?.("close", cleanup);
    console.log(`[haravan] SSE mở${storeKey ? ` cho ${storeKey}` : ""} · ${subscribers.size} kết nối`);
  };

  // ── Poll dự phòng khi chưa có webhook ───────────────────────────────
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  const baseline = new Set<string>();

  const pollOnce = async () => {
    if (config.stores.length === 0) return;
    for (const store of config.stores) {
      if (!store.token) continue;
      try {
        const since = new Date(Date.now() - 10 * 60_000).toISOString();
        const upstream = await callUpstream(
          store,
          `/orders.json?limit=50&status=any&updated_at_min=${encodeURIComponent(since)}&order=created_at%20desc`,
          "GET",
        );
        if (!upstream.ok) continue;
        const data = await upstream.json() as { orders?: Array<Record<string, unknown>> };
        const orders = Array.isArray(data.orders) ? data.orders : [];
        for (const order of orders) {
          const key = `${store.key}:${order.id}`;
          const version = String(order.updated_at ?? order.created_at ?? "");
          if (!baseline.has(store.key)) {
            if (version) versions.set(key, version);
            continue;
          }
          if (version && versions.get(key) === version) continue;
          emitOrder(store, "orders/updated", order, "poll");
        }
        baseline.add(store.key);
        lastPollAt = new Date().toISOString();
      } catch (error) {
        console.warn(`[haravan:${store.key}] poll lỗi: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };

  const startPolling = () => {
    if (pollTimer || config.stores.length === 0) return;
    pollTimer = setInterval(() => { void pollOnce(); }, config.pollMs);
    void pollOnce();
    console.log(`[haravan] realtime: SSE + poll mỗi ${Math.round(config.pollMs / 1000)}s${config.stores.some((store) => store.webhookSecret) ? " · webhook đã bật" : ""}`);
  };

  const stopPolling = () => {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  };

  const handler = async (req: ProxyRequest, res: ProxyResponse) => {
    const started = Date.now();
    const rawUrl = req.url ?? "/";
    const normalizedUrl = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
    // Tách query string ra khỏi path: Haravan xác thực Callback URL bằng
    //   GET /api/haravan/<store>/webhook?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
    // Nếu để nguyên query trong path, route không khớp và bị chặn 403.
    const [path, queryString = ""] = normalizedUrl.split("?");
    const query = new URLSearchParams(queryString);
    const method = (req.method ?? "GET").toUpperCase();

    // GET /api/haravan/health — tổng hợp mọi cửa hàng, không lộ token.
    if (path === "/health" || path === "/") {
      const primary = config.stores.find((store) => store.token);
      sendJson(res, 200, {
        configured: config.stores.some((store) => Boolean(store.token)),
        apiBase: config.base,
        writeEnabled: config.writeEnabled,
        publicUrl: config.publicUrl || null,
        stores: config.stores.map((store) => storeHealth(store, config.publicUrl, statsFor(store.key))),
        realtime: {
          pollMs: config.pollMs,
          webhook: config.stores.some((store) => Boolean(store.webhookSecret)) || config.allowUnsignedWebhook,
          eventCount,
          lastEventAt: lastEventAt ?? null,
          lastPollAt: lastPollAt ?? null,
          subscribers: subscribers.size,
        },
        // Tương thích giao diện cũ: cửa hàng đầu tiên đã có token.
        shopDomain: primary?.domain || null,
        tokenFingerprint: primary ? fingerprint(primary.token) : null,
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    // SSE dùng chung cho tất cả cửa hàng.
    if (path === "/stream" || path === "/events") {
      if (method !== "GET") {
        sendJson(res, 405, { error: `Phương thức ${method} bị chặn`, hint: "SSE chỉ hỗ trợ GET." });
        return;
      }
      openStream(res);
      return;
    }

    // Tách khoá cửa hàng ở đoạn đầu đường dẫn.
    const segments = path.replace(/^\//, "").split("/");
    const first = (segments[0] ?? "").toLowerCase();
    let store = config.stores.find((item) => item.key === first);
    let rest = path;
    if (store) {
      rest = `/${segments.slice(1).join("/")}`;
    } else {
      // Tương thích cấu hình một cửa hàng: /api/haravan/orders.json
      const configured = config.stores.filter((item) => item.token);
      if (configured.length === 1) {
        store = configured[0];
        rest = path;
      }
    }

    if (!config.stores.some((item) => item.token)) {
      sendJson(res, 503, {
        error: "Chưa cấu hình token Haravan",
        hint: "Thêm HARAVAN_UMBO_TOKEN và HARAVAN_BOI_TOKEN (hoặc HARAVAN_ACCESS_TOKEN nếu chỉ có một cửa hàng) vào apps/web/.env rồi khởi động lại.",
      });
      return;
    }

    if (!store) {
      sendJson(res, 400, {
        error: `Không xác định được cửa hàng cho đường dẫn: ${path}`,
        hint: `Dùng tiền tố cửa hàng: ${config.stores.map((item) => `/api/haravan/${item.key}/...`).join(", ")}.`,
        stores: config.stores.map((item) => item.key),
      });
      return;
    }

    if (rest === "/health" || rest === "/") {
      sendJson(res, 200, { ...storeHealth(store, config.publicUrl, statsFor(store.key)), checkedAt: new Date().toISOString() });
      return;
    }

    if (rest === "/stream" || rest === "/events") {
      if (method !== "GET") {
        sendJson(res, 405, { error: `Phương thức ${method} bị chặn`, hint: "SSE chỉ hỗ trợ GET." });
        return;
      }
      openStream(res, store.key);
      return;
    }

    // Webhook Haravan: POST /api/haravan/<store>/webhook
    if (rest === "/webhook" || rest === "/webhooks") {
      // Bước "Đăng ký webhook" trên Haravan Admin kiểm tra Callback URL bằng
      // GET kiểu Meta: gửi hub.verify_token (chính là secret) + hub.challenge,
      // và chỉ chấp nhận khi máy chủ trả lại nguyên văn hub.challenge.
      if (method === "GET" && (query.get("hub.mode") === "subscribe" || query.has("hub.challenge"))) {
        const verifyToken = (query.get("hub.verify_token") ?? "").trim();
        const challenge = query.get("hub.challenge") ?? "";
        if (store.webhookSecret && verifyToken && safeEqual(store.webhookSecret, verifyToken)) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(challenge);
          console.log(`[haravan:${store.key}] xác thực webhook OK`);
          return;
        }
        console.warn(`[haravan:${store.key}] xác thực webhook thất bại: verify_token không khớp secret`);
        sendJson(res, 403, {
          error: "Verify Token không khớp",
          store: store.key,
          hint: "hub.verify_token phải trùng HARAVAN_WEBHOOK_SECRET (hoặc HARAVAN_UMBO_WEBHOOK_SECRET / HARAVAN_BOI_WEBHOOK_SECRET) trong apps/web/.env.",
        });
        return;
      }
      if (method !== "POST") {
        sendJson(res, 405, { error: `Phương thức ${method} bị chặn`, hint: "Webhook Haravan gửi bằng POST." });
        return;
      }
      const secret = store.webhookSecret;
      if (!secret && !config.allowUnsignedWebhook) {
        sendJson(res, 503, {
          error: `Chưa cấu hình webhook secret cho ${store.label}`,
          hint: "Điền HARAVAN_WEBHOOK_SECRET (hoặc HARAVAN_UMBO_WEBHOOK_SECRET / HARAVAN_BOI_WEBHOOK_SECRET) trong apps/web/.env. Chỉ dùng HARAVAN_WEBHOOK_ALLOW_UNSIGNED=1 khi thử nghiệm nội bộ.",
        });
        return;
      }
      let raw = "";
      try {
        raw = await readRawBody(req);
      } catch (error) {
        sendJson(res, 413, { error: error instanceof Error ? error.message : "Không đọc được payload" });
        return;
      }
      if (secret) {
        const signature = headerValue(req, "x-haravan-hmacsha256");
        if (!signature) {
          sendJson(res, 401, { error: "Thiếu chữ ký X-Haravan-Hmacsha256", store: store.key });
          return;
        }
        let expected = "";
        try {
          expected = await hmacBase64(secret, raw);
        } catch (error) {
          sendJson(res, 500, { error: error instanceof Error ? error.message : "Không tính được chữ ký" });
          return;
        }
        if (!safeEqual(expected, signature)) {
          console.warn(`[haravan:${store.key}] webhook bị từ chối: chữ ký không khớp`);
          sendJson(res, 401, { error: "Chữ ký webhook không hợp lệ", store: store.key });
          return;
        }
      }
      let parsed: unknown = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        sendJson(res, 400, { error: "Payload webhook không phải JSON hợp lệ" });
        return;
      }
      const record = (parsed ?? {}) as Record<string, unknown>;
      const order = (record.order ?? record) as Record<string, unknown>;
      const topic = headerValue(req, "x-haravan-topic")
        ?? (typeof record.topic === "string" ? record.topic : undefined)
        ?? "orders/updated";
      if (order?.id === undefined || order?.id === null) {
        sendJson(res, 400, { error: "Payload không chứa đơn hàng (thiếu id)", store: store.key, topic });
        return;
      }
      // Webhook Haravan có thể chỉ gửi đơn rút gọn: đọc lại đơn đầy đủ để có
      // fulfillments, trạng thái hãng, phí ship thật và mã vận đơn mới nhất.
      // Giới hạn chờ 5 giây để Haravan luôn nhận phản hồi nhanh.
      let fullOrder = order;
      if (store.token) {
        const enriched = await Promise.race([
          callUpstream(store, `/orders/${encodeURIComponent(String(order.id))}.json`, "GET")
            .then(async (upstream) => {
              if (!upstream.ok) return null;
              const data = await upstream.json() as { order?: Record<string, unknown> };
              return data?.order && typeof data.order === "object" ? data.order : null;
            })
            .catch((error) => {
              console.warn(`[haravan:${store.key}] webhook enrich lỗi: ${error instanceof Error ? error.message : String(error)}`);
              return null;
            }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000)),
        ]);
        if (enriched) fullOrder = enriched;
      }
      emitOrder(store, topic, fullOrder, "webhook");
      sendJson(res, 200, { ok: true, store: store.key, topic, at: new Date().toISOString() });
      return;
    }

    if (!store.token) {
      sendJson(res, 503, {
        error: `Cửa hàng ${store.label} chưa có token`,
        hint: "Điền token tương ứng trong apps/web/.env rồi khởi động lại.",
      });
      return;
    }

    if (!ALLOWED_PATH.test(rest)) {
      sendJson(res, 403, { error: `Đường dẫn không được phép: ${rest}`, hint: "Proxy Haravan chỉ mở các nhóm tài nguyên đọc dữ liệu đã được duyệt." });
      return;
    }

    if (method !== "GET" && !(config.writeEnabled && method === "POST")) {
      sendJson(res, 405, {
        error: `Phương thức ${method} bị chặn`,
        hint: "Mặc định proxy chỉ đọc. Đặt HARAVAN_ALLOW_WRITE=1 nếu thực sự cần ghi dữ liệu thật.",
      });
      return;
    }

    if (method === "POST" && !WRITE_ALLOWED_PATH.test(rest)) {
      sendJson(res, 403, {
        error: `Đường dẫn ghi không được phép: ${rest}`,
        hint: "M30 chỉ mở /inventories/transfer.json và /inventories/adjustorset.json.",
      });
      return;
    }

    const target = `${config.base}${rest}`;
    try {
      const payload = method === "POST" ? await readRawBody(req, 5_000_000) : undefined;
      const upstream = await callUpstream(store, rest, method, payload);
      const text = await upstream.text();
      const rateLimit = upstream.headers.get("x-haravan-api-call-limit") ?? "";
      const retryAfter = upstream.headers.get("retry-after") ?? "";
      const latency = Date.now() - started;

      if (!upstream.ok) {
        let parsed: unknown = text;
        try { parsed = text ? JSON.parse(text) : null; } catch { /* giữ nguyên text */ }
        sendJson(res, upstream.status, {
          error: describeUpstreamError(parsed, upstream.status),
          hint: hintFor(upstream.status),
          status: upstream.status,
          store: store.key,
        }, {
          "x-haravan-latency": String(latency),
          "x-haravan-store": store.key,
          ...(rateLimit ? { "x-haravan-rate-limit": rateLimit } : {}),
          ...(retryAfter ? { "retry-after": retryAfter } : {}),
        });
        console.warn(`[haravan:${store.key}] ${method} ${rest} → ${upstream.status} (${latency}ms)`);
        return;
      }

      res.statusCode = upstream.status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("x-haravan-latency", String(latency));
      res.setHeader("x-haravan-store", store.key);
      if (rateLimit) res.setHeader("x-haravan-rate-limit", rateLimit);
      res.end(text);
      console.log(`[haravan:${store.key}] ${method} ${rest} → ${upstream.status} (${latency}ms)${rateLimit ? ` · hạn mức ${rateLimit}` : ""}`);
    } catch (error) {
      const aborted = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      const message = error instanceof Error ? error.message : String(error);
      sendJson(res, aborted ? 504 : 502, {
        error: aborted ? "Haravan không phản hồi trong thời gian cho phép" : `Không gọi được Haravan: ${message}`,
        hint: aborted
          ? "Kiểm tra kết nối mạng của máy chủ hoặc tăng HARAVAN_TIMEOUT_MS."
          : "Kiểm tra HARAVAN_API_BASE, kết nối mạng và việc token còn hiệu lực.",
        store: store.key,
      });
      console.warn(`[haravan:${store.key}] ${method} ${rest} → lỗi: ${message} (${target})`);
    }
  };

  const attach = (server: { middlewares: Connect.Server; httpServer?: { on(event: string, listener: () => void): unknown } | null }) => {
    server.middlewares.use("/api/haravan", handler as unknown as Connect.NextHandleFunction);
    startPolling();
    server.httpServer?.on("close", stopPolling);
  };

  return {
    name: "umbo-haravan-proxy",
    configResolved(resolved) {
      const envDir = typeof resolved.envDir === "string" ? resolved.envDir : resolved.root;
      config = readConfig(resolved.mode, envDir);
      if (config.stores.length > 0) {
        for (const store of config.stores) {
          if (store.token) {
            console.log(`[haravan:${store.key}] đã nạp token ${fingerprint(store.token)} · ${config.base}${store.domain ? ` · ${store.domain}` : ""}`);
          } else {
            console.log(`[haravan:${store.key}] chưa có token — cửa hàng này sẽ bị bỏ qua`);
          }
        }
        console.log(`[haravan] realtime SSE tại /api/haravan/stream · webhook ${config.stores.some((store) => store.webhookSecret) || config.allowUnsignedWebhook ? "bật" : "chưa cấu hình secret"}${config.publicUrl ? ` · URL công khai ${config.publicUrl}` : " · chưa đặt HARAVAN_PUBLIC_URL"}`);
      } else {
        console.log("[haravan] chưa có token — các phân hệ dùng dữ liệu Haravan sẽ chờ dữ liệu thật.");
      }
    },
    configureServer(server) {
      attach(server as unknown as Parameters<typeof attach>[0]);
    },
    configurePreviewServer(server) {
      attach(server as unknown as Parameters<typeof attach>[0]);
    },
  };
}
