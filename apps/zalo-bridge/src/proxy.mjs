/**
 * Proxy tĩnh cho từng tài khoản Zalo.
 *
 * Vì sao cần: cầu nối chạy trên máy chủ/VPS nên mọi request tới Zalo đều mang IP
 * của máy đó. Zalo rất dễ gắn cờ IP datacenter và nhiều tài khoản dùng chung một
 * IP. Cho mỗi tài khoản một proxy dân dụng cố định giúp:
 *   - không lộ IP máy chủ,
 *   - giữ nguyên "vị trí" của tài khoản giữa các lần đăng nhập,
 *   - tách IP giữa các tài khoản.
 *
 * Lưu ý: proxy chỉ giảm rủi ro. zca-js vẫn là API không chính thức nên Zalo có
 * thể kiểm tra fingerprint/hành vi và khoá tài khoản.
 *
 * Hai lớp vận chuyển cần proxy:
 *   - HTTP API của zca-js dùng `fetch` toàn cục (của Node/undici), mà `fetch` bỏ
 *     qua tuỳ chọn `agent`. Ta truyền một polyfill dùng `undici.ProxyAgent`.
 *   - WebSocket của `ws` nhận `agent`; ta truyền `HttpsProxyAgent`.
 */
import { ProxyAgent, fetch as undiciFetch } from "undici";
import { HttpsProxyAgent } from "https-proxy-agent";

const PROTOCOLS = new Set(["http", "https"]);
const MAX_CACHED = 24;

/** @type {Map<string, ProxyAgent>} */
const dispatchers = new Map();
/** @type {Map<string, HttpsProxyAgent>} */
const agents = new Map();

function text(value) {
  return value == null ? "" : String(value).trim();
}

function remember(map, key, value) {
  if (map.size >= MAX_CACHED) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
  return value;
}

/**
 * Chuẩn hoá cấu hình proxy từ form/người dùng.
 *
 * Nhận `{ protocol, host, port, username, password }` hoặc chuỗi
 * `http://user:pass@host:port`. Trả `null` khi người dùng không bật proxy.
 * Ném lỗi tiếng Việt khi cấu hình bật nhưng thiếu/sai thông tin.
 */
export function normalizeProxy(input) {
  if (input == null) return null;

  let protocol = "http";
  let host = "";
  let port = 0;
  let username = "";
  let password = "";
  let explicit = false;

  if (typeof input === "string") {
    const raw = input.trim();
    if (!raw) return null;
    let url;
    try {
      url = new URL(raw.includes("://") ? raw : `http://${raw}`);
    } catch {
      throw new Error("Địa chỉ proxy không hợp lệ. Ví dụ đúng: http://user:matkhau@1.2.3.4:8080");
    }
    protocol = url.protocol.replace(":", "").toLowerCase();
    host = url.hostname;
    port = Number(url.port);
    username = decodeURIComponent(url.username || "");
    password = decodeURIComponent(url.password || "");
    explicit = true;
  } else {
    explicit = input.enabled === true || Boolean(text(input.host));
    // `enabled: false` = chủ động tắt proxy, kể cả khi còn dữ liệu cũ trong form.
    if (input.enabled === false) return null;
    protocol = text(input.protocol || input.scheme || "http").replace(/:$/, "").toLowerCase();
    host = text(input.host);
    port = Number(text(input.port));
    username = text(input.username);
    password = input.password == null ? "" : String(input.password);
  }

  if (!host) {
    if (explicit) throw new Error("Chưa nhập địa chỉ host của proxy.");
    return null;
  }
  if (!PROTOCOLS.has(protocol)) {
    throw new Error("Giao thức proxy chỉ hỗ trợ HTTP hoặc HTTPS (SOCKS5 chưa hỗ trợ).");
  }
  // Người dùng hay dán cả "http://1.2.3.4:8080" hoặc "1.2.3.4:8080" vào ô host.
  if (host.includes("://") || /:\d+$/.test(host) || host.startsWith("[")) {
    let parsed;
    try {
      parsed = new URL(host.includes("://") ? host : `${protocol}://${host}`);
    } catch {
      throw new Error("Host proxy không hợp lệ. Ví dụ đúng: 1.2.3.4 hoặc proxy.vn:8080");
    }
    host = parsed.hostname;
    if (!port && parsed.port) port = Number(parsed.port);
    if (!username && parsed.username) username = decodeURIComponent(parsed.username);
    if (!password && parsed.password) password = decodeURIComponent(parsed.password);
  }
  // IPv6 nhập trần (::1) → bọc ngoặc vuông để ghép URL đúng.
  if (host.includes(":") && !host.startsWith("[")) host = `[${host}]`;
  if (!/^(\[[0-9a-fA-F:]+\]|[a-zA-Z0-9._-]+)$/.test(host)) {
    throw new Error("Host proxy không hợp lệ (chỉ dùng tên miền hoặc IP).");
  }
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error("Chưa nhập cổng (port) của proxy.");
  }
  if (!Number.isInteger(port) || port > 65535) {
    throw new Error("Cổng proxy phải là số từ 1 đến 65535.");
  }

  return { protocol, host, port, username, password };
}

/** URL đầy đủ để tạo agent, đã mã hoá user/password. */
export function proxyUrl(proxy) {
  if (!proxy) return "";
  const auth = proxy.username
    ? `${encodeURIComponent(proxy.username)}${proxy.password ? `:${encodeURIComponent(proxy.password)}` : ""}@`
    : "";
  return `${proxy.protocol}://${auth}${proxy.host}:${proxy.port}`;
}

/** Thông tin an toàn để trả về trình duyệt: tuyệt đối không kèm mật khẩu. */
export function proxySummary(proxy) {
  if (!proxy) return null;
  return {
    enabled: true,
    protocol: proxy.protocol,
    host: proxy.host,
    port: proxy.port,
    username: proxy.username || undefined,
    hasPassword: Boolean(proxy.password),
  };
}

/** Nhãn ngắn hiển thị trên thẻ kênh, ví dụ `1.2.3.4:8080`. */
export function proxyLabel(proxy) {
  return proxy ? `${proxy.host}:${proxy.port}` : "";
}

/** Có cấu hình proxy chưa (dùng để bỏ qua kiểm tra khi không bật). */
export function isConfigured(proxy) {
  return Boolean(proxy && proxy.host && proxy.port);
}

/**
 * Dịch lỗi mạng thành câu tiếng Việt dễ hiểu cho người vận hành.
 * Lỗi proxy rất hay gặp: sai cổng, proxy chết, proxy đòi mật khẩu.
 */
export function describeProxyError(error) {
  const message = String(error?.message || error || "");
  const cause = error?.cause;
  const code = String(cause?.code || error?.code || "");
  const detail = String(cause?.message || "");

  if (/407|Proxy Authentication Required/i.test(message) || /407/.test(detail)) {
    return "Proxy yêu cầu đăng nhập: kiểm tra lại tên đăng nhập/mật khẩu proxy.";
  }
  if (code === "ECONNREFUSED") return "Proxy từ chối kết nối (ECONNREFUSED): sai host/port hoặc proxy đang tắt.";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "Không tìm thấy host proxy (ENOTFOUND): kiểm tra lại địa chỉ.";
  if (code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT" || /timeout|timed out/i.test(message + detail)) {
    return "Proxy không phản hồi kịp: kiểm tra mạng, cổng và tốc độ proxy.";
  }
  if (code === "ECONNRESET" || code === "UND_ERR_SOCKET") return "Proxy ngắt kết nối giữa chừng (ECONNRESET).";
  if (/certificate|self.signed|SSL|TLS/i.test(message + detail)) {
    return "Bắt tay TLS với proxy thất bại: thử chọn giao thức http:// thay vì https://.";
  }
  if (/Proxy response|other side closed|socket hang up/i.test(message + detail)) {
    return "Proxy đóng kết nối: proxy có thể giới hạn thời gian hoặc chặn HTTPS.";
  }
  return message || "Không kết nối được qua proxy.";
}

function dispatcherFor(proxy) {
  const url = proxyUrl(proxy);
  const existing = dispatchers.get(url);
  if (existing) return existing;
  return remember(dispatchers, url, new ProxyAgent(url));
}

function agentFor(proxy) {
  const url = proxyUrl(proxy);
  const existing = agents.get(url);
  if (existing) return existing;
  return remember(agents, url, new HttpsProxyAgent(url));
}

/**
 * Bộ kết nối cho zca-js: `agent` cho WebSocket, `fetch` cho HTTP API.
 * Không có proxy thì trả `null` để dùng mặc định (IP máy chạy cầu nối).
 */
export function connectorFor(proxy) {
  if (!proxy) return null;
  const dispatcher = dispatcherFor(proxy);
  return {
    proxy,
    agent: agentFor(proxy),
    fetch: (url, init) => {
      // zca-js luôn chèn `agent`; undici dùng `dispatcher` nên bỏ đi cho sạch.
      const { agent: _agent, proxy: _proxy, ...rest } = init ?? {};
      return undiciFetch(url, { ...rest, dispatcher });
    },
  };
}

/** Đọc IP thoát qua proxy — chỉ để hiển thị, không bắt buộc với mọi proxy. */
const IP_ENDPOINTS = [
  "https://www.cloudflare.com/cdn-cgi/trace",
  "https://api.ipify.org?format=json",
];

function pickIp(endpoint, body) {
  if (endpoint.includes("cdn-cgi/trace")) {
    const line = body.split("\n").find((item) => item.startsWith("ip="));
    return line ? line.slice(3).trim() : "";
  }
  try {
    return String(JSON.parse(body)?.ip || "").trim();
  } catch {
    return body.trim().slice(0, 64);
  }
}

/**
 * Kiểm tra proxy có dùng được cho Zalo hay không.
 *
 * Bước bắt buộc là mở HTTPS tới chính `chat.zalo.me` (đúng host Zalo dùng), nên
 * proxy chặn dịch vụ lạ nhưng vẫn cho Zalo sẽ không bị báo lỗi oan. Sau đó mới
 * thử lấy IP thoát để người vận hành đối chiếu với nhà cung cấp proxy.
 *
 * Trả `{ ok, ip?, latencyMs? }` hoặc `{ ok: false, error }` — không ném lỗi.
 */
export async function testProxy(input, { timeoutMs = 12_000 } = {}) {
  let proxy;
  try {
    proxy = normalizeProxy(input);
    if (!proxy) throw new Error("Chưa cấu hình proxy.");
  } catch (error) {
    return { ok: false, error: describeProxyError(error) };
  }

  const dispatcher = dispatcherFor(proxy);
  const started = Date.now();

  // Bước 1 (bắt buộc): proxy phải mở được HTTPS tới Zalo.
  try {
    const response = await undiciFetch("https://chat.zalo.me/", {
      dispatcher,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "vi,en;q=0.9",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });
    // Đọc hết body để đóng kết nối qua tunnel, tránh treo agent.
    await response.arrayBuffer();
    if (response.status === 407) {
      return { ok: false, error: "Proxy yêu cầu đăng nhập: kiểm tra lại tên đăng nhập/mật khẩu proxy." };
    }
    if (response.status >= 500) {
      return { ok: false, error: `Zalo trả mã ${response.status} qua proxy (proxy có thể chặn HTTPS).` };
    }
  } catch (error) {
    return { ok: false, error: describeProxyError(error) };
  }

  const latencyMs = Date.now() - started;

  // Bước 2 (không bắt buộc): lấy IP thoát để hiển thị.
  for (const endpoint of IP_ENDPOINTS) {
    try {
      const response = await undiciFetch(endpoint, {
        dispatcher,
        signal: AbortSignal.timeout(Math.min(timeoutMs, 8_000)),
        headers: { accept: "text/plain, application/json", "user-agent": "Mozilla/5.0 (compatible; UmBoOps/1.0)" },
      });
      const body = await response.text();
      if (!response.ok) continue;
      return { ok: true, ip: pickIp(endpoint, body) || undefined, latencyMs, proxy: proxyLabel(proxy) };
    } catch {
      /* proxy chặn dịch vụ IP — không ảnh hưởng Zalo */
    }
  }

  return { ok: true, latencyMs, proxy: proxyLabel(proxy) };
}

/**
 * Như `testProxy` nhưng ném lỗi — dùng trước khi tạo QR/khôi phục phiên để
 * KHÔNG bao giờ âm thầm quay về IP của máy chủ.
 */
export async function requireProxyUsable(proxy) {
  if (!isConfigured(proxy)) return null;
  const result = await testProxy(proxy);
  if (!result.ok) {
    throw new Error(`Proxy ${proxyLabel(proxy)} không dùng được: ${result.error}`);
  }
  return result;
}
