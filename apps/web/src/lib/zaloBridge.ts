/**
 * Cầu nối tới Zalo Bridge chạy trên máy người dùng (apps/zalo-bridge).
 *
 * Trang web **không** đăng nhập Zalo, **không** giữ cookie. Mọi phiên Zalo nằm
 * trong thư mục .data của cầu nối; ở đây chỉ có HTTP + SSE tới 127.0.0.1.
 */
import type {
  ZaloAccount, ZaloBridgeState, ZaloConversation, ZaloMessage, ZaloProxyInput, ZaloProxySummary, ZaloSyncEvent, ZaloThreadType,
} from "./types";

/** Kết quả kiểm tra proxy do cầu nối trả về. */
export interface ZaloProxyTestResult {
  ok: boolean;
  ip?: string;
  latencyMs?: number;
  proxy?: string;
  error?: string;
}

export const DEFAULT_BASE_URL = "http://127.0.0.1:4321";

function envValue(key: string): string | undefined {
  const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
  return meta.env?.[key];
}

/** URL người dùng có thể ghi đè trong tab “Cầu nối”; lưu cục bộ trên trình duyệt. */
export function storedBridgeUrl(): string | null {
  try { return localStorage.getItem("umbo-zalo-bridge-url"); } catch { return null; }
}

export function storeBridgeUrl(url: string) {
  try {
    if (url.trim()) localStorage.setItem("umbo-zalo-bridge-url", url.trim().replace(/\/+$/, ""));
    else localStorage.removeItem("umbo-zalo-bridge-url");
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

/** Lưu token cầu nối dùng chung do máy chủ cấp cho phiên đã đăng nhập. */
export function storeBridgeToken(token: string) {
  try {
    if (token.trim()) localStorage.setItem("umbo-zalo-bridge-token", token.trim());
    else localStorage.removeItem("umbo-zalo-bridge-token");
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

export const ZALO_BRIDGE_URL =
  storedBridgeUrl() || envValue("VITE_ZALO_BRIDGE_URL")?.replace(/\/+$/, "") || DEFAULT_BASE_URL;

/** Token tuỳ chọn, chỉ cần khi cầu nối đặt ZALO_BRIDGE_TOKEN. */
export function bridgeToken(): string {
  try {
    return localStorage.getItem("umbo-zalo-bridge-token") || envValue("VITE_ZALO_BRIDGE_TOKEN") || "";
  } catch {
    return envValue("VITE_ZALO_BRIDGE_TOKEN") || "";
  }
}

export class ZaloBridgeError extends Error {
  offline: boolean;
  constructor(message: string, offline = false) {
    super(message);
    this.name = "ZaloBridgeError";
    this.offline = offline;
  }
}

export interface BridgeHealth {
  ok: boolean;
  version: number;
  startedAt: string;
  accounts: number;
  listening: number;
  pendingLogins: number;
  syncing?: number;
  lastError: string | null;
  storageBytes: number;
}

export interface ZaloLoginState {
  id: string;
  label: string;
  status: "WAITING_QR" | "SCANNED" | "CONNECTING" | "CONNECTED" | "EXPIRED" | "DECLINED" | "CANCELLED" | "ERROR";
  qr: string | null;
  scannedName: string;
  scannedAvatar: string;
  accountId?: string;
  error: string | null;
}

export interface ZaloLoginEvent {
  loginId: string;
  status: ZaloLoginState["status"];
  qr?: string | null;
  name?: string;
  avatar?: string;
  accountId?: string;
  account?: ZaloAccount;
  error?: string;
}

/** Kiểm tra cầu nối có phản hồi không, kể cả khi trình duyệt chặn đọc CORS. */
async function probeBridge(baseUrl: string): Promise<boolean> {
  try {
    await fetch(`${baseUrl}/health`, { mode: "no-cors", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}

/** Thông báo lỗi sát nguyên nhân: chưa chạy, bị chặn CORS, hay bị chặn mạng nội bộ. */
async function offlineError(baseUrl: string): Promise<ZaloBridgeError> {
  const reachable = await probeBridge(baseUrl);
  const pageHttps = typeof location !== "undefined" && location.protocol === "https:";
  const loopback = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(baseUrl);
  if (reachable) {
    return new ZaloBridgeError(
      `Cầu nối tại ${baseUrl} có phản hồi nhưng trình duyệt chặn đọc dữ liệu (CORS). Dừng cầu nối, cập nhật mã nguồn rồi chạy lại npm start.`,
      true,
    );
  }
  if (pageHttps && loopback) {
    return new ZaloBridgeError(
      `Không gọi được cầu nối tại ${baseUrl}. Trang web chạy HTTPS nên trình duyệt có thể chặn truy cập mạng nội bộ: chạy npm start trong apps/zalo-bridge và bấm “Cho phép” khi trình duyệt hỏi quyền truy cập thiết bị trong mạng nội bộ.`,
      true,
    );
  }
  return new ZaloBridgeError(
    `Không gọi được cầu nối Zalo tại ${baseUrl}. Kiểm tra tiến trình apps/zalo-bridge.`,
    true,
  );
}

async function request<T>(path: string, init?: RequestInit, baseUrl = ZALO_BRIDGE_URL, timeoutMs = 25_000): Promise<T> {
  const token = bridgeToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers: {
        Accept: "application/json",
        // Chỉ gửi Content-Type khi có body: GET không cần và tránh preflight thừa.
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { "X-Bridge-Token": token } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    if (controller.signal.aborted) {
      throw new Error("Cầu nối phản hồi quá lâu. Kiểm tra cửa sổ cầu nối Zalo rồi thử lại.");
    }
    throw await offlineError(baseUrl);
  } finally {
    clearTimeout(timer);
  }
  const text = await response.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  const record = (data ?? {}) as { ok?: boolean; error?: string };
  if (!response.ok || record.ok === false) {
    throw new ZaloBridgeError(record.error || `Cầu nối trả mã ${response.status}.`);
  }
  return data as T;
}

export function bridgeHealth(baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; bridge: BridgeHealth; storage: string }>("/health", undefined, baseUrl);
}

export function bridgeAccounts(baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; accounts: ZaloAccount[] }>("/accounts", undefined, baseUrl);
}

export function bridgeConversations(accountId?: string, baseUrl = ZALO_BRIDGE_URL) {
  const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : "";
  return request<{ ok: true; conversations: ZaloConversation[] }>(`/conversations${query}`, undefined, baseUrl);
}

export function bridgeMessages(accountId: string, threadId: string, limit = 100, baseUrl = ZALO_BRIDGE_URL) {
  const query = `?accountId=${encodeURIComponent(accountId)}&threadId=${encodeURIComponent(threadId)}&limit=${limit}`;
  return request<{
    ok: true;
    conversationId: string;
    conversation: ZaloConversation | null;
    messages: ZaloMessage[];
  }>(`/messages${query}`, undefined, baseUrl);
}

/** Xin Zalo gửi thêm tin cũ hơn của hội thoại đang mở (kết quả về qua SSE `message`). */
export function bridgeOlder(input: {
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  lastMsgId?: string;
}, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true }>("/messages/older", {
    method: "POST",
    body: JSON.stringify(input),
  }, baseUrl);
}

/**
 * Kéo sâu lịch sử của một hội thoại: cầu nối "cuộn ngược" nhiều lần như Zalo Web
 * để lấy thêm tin cũ (mỗi vòng một lô, dừng khi hết hoặc đạt `rounds`).
 */
export function bridgeBackfill(input: {
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  rounds?: number;
  waitMs?: number;
}, baseUrl = ZALO_BRIDGE_URL) {
  return request<{
    ok: true;
    conversationId: string;
    loaded: number;
    total: number;
    rounds: number;
    conversation?: ZaloConversation | null;
  }>("/messages/backfill", {
    method: "POST",
    body: JSON.stringify(input),
  }, baseUrl, 180_000);
}

export function bridgeSend(input: {
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  text: string;
}, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; message: ZaloMessage }>("/messages", {
    method: "POST",
    body: JSON.stringify(input),
  }, baseUrl);
}

/** Gửi ảnh/tệp đính kèm: dữ liệu base64, cầu nối chuyển thành tệp thật trên Zalo. */
export function bridgeSendAttachment(input: {
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  text?: string;
  fileName: string;
  mime: string;
  dataBase64: string;
  thumbBase64?: string;
  width?: number;
  height?: number;
  kind?: "image" | "video" | "file";
}, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; message: ZaloMessage }>("/messages/attachment", {
    method: "POST",
    body: JSON.stringify(input),
  }, baseUrl);
}

/** Thu hồi tin nhắn của chính mình trên Zalo. */
export function bridgeRecall(input: {
  accountId: string;
  threadId: string;
  threadType: ZaloThreadType;
  msgId: string;
  cliMsgId?: string;
}, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true }>("/messages/recall", {
    method: "POST",
    body: JSON.stringify(input),
  }, baseUrl);
}

export function bridgeMarkRead(conversationId: string, baseUrl = ZALO_BRIDGE_URL) {  return request<{ ok: true; conversation: ZaloConversation | null }>("/messages/read", {
    method: "POST",
    body: JSON.stringify({ conversationId }),
  }, baseUrl);
}

export function bridgeTyping(input: { accountId: string; threadId: string; threadType: ZaloThreadType }, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: boolean }>("/typing", {
    method: "POST",
    body: JSON.stringify(input),
  }, baseUrl);
}

export function bridgeStartLogin(label?: string, proxy?: ZaloProxyInput | null, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; loginId: string; qr: string | null; status: ZaloLoginState["status"] }>("/accounts/login", {
    method: "POST",
    body: JSON.stringify({ label, proxy: proxy ?? null }),
    // Kiểm tra proxy + xin QR có thể lâu hơn 25 giây mặc định.
  }, baseUrl, 60_000);
}

/** Kiểm tra proxy tĩnh: trả IP thoát + độ trễ, không lưu gì. */
export function bridgeTestProxy(proxy: ZaloProxyInput | null, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; test: ZaloProxyTestResult }>(
    "/proxy/test", { method: "POST", body: JSON.stringify({ proxy }) }, baseUrl, 35_000,
  );
}

/** Gắn/đổi/tắt proxy tĩnh cho một kênh đã có phiên. */
export function bridgeSetProxy(accountId: string, proxy: ZaloProxyInput | null, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; proxy: ZaloProxySummary | null }>(
    `/accounts/${encodeURIComponent(accountId)}/proxy`,
    { method: "POST", body: JSON.stringify(proxy ?? { enabled: false }) },
    baseUrl,
    45_000,
  );
}

/** Kết nối lại kênh bằng cookie đã lưu (áp dụng proxy mới). */
export function bridgeReconnect(accountId: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; account: ZaloAccount; proxy: ZaloProxySummary | null }>(
    `/accounts/${encodeURIComponent(accountId)}/reconnect`,
    { method: "POST" },
    baseUrl,
    60_000,
  );
}

export function bridgeLoginState(loginId: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; login: ZaloLoginState }>(`/logins/${encodeURIComponent(loginId)}`, undefined, baseUrl);
}

export function bridgeCancelLogin(loginId: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: boolean }>(`/logins/${encodeURIComponent(loginId)}/cancel`, { method: "POST" }, baseUrl);
}

export function bridgeLogout(accountId: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true }>(`/accounts/${encodeURIComponent(accountId)}/logout`, { method: "POST" }, baseUrl);
}

export function bridgeRefresh(accountId: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; groups: number; friends: number; conversations: ZaloConversation[] }>(
    `/accounts/${encodeURIComponent(accountId)}/refresh`,
    { method: "POST" },
    baseUrl,
  );
}

export function bridgeSyncHistory(accountId: string, days = 14, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; messages: number; conversations: number; errors: unknown[] }>(
    `/accounts/${encodeURIComponent(accountId)}/sync`,
    { method: "POST", body: JSON.stringify({ days }) },
    baseUrl,
  );
}

export interface ZaloBridgeEventHandlers {
  onHello?: (payload: { bridge: BridgeHealth }) => void;
  onLogin?: (event: ZaloLoginEvent) => void;
  onAccount?: (account: ZaloAccount) => void;
  onAccountRemoved?: (payload: { accountId: string }) => void;
  onConversations?: (payload: { accountId: string; conversations: ZaloConversation[] }) => void;
  onMessage?: (payload: {
    accountId: string;
    conversationId: string;
    message: ZaloMessage;
    conversation: ZaloConversation;
  }) => void;
  onConversation?: (conversation: ZaloConversation) => void;
  onMessageRemoved?: (payload: { conversationId: string; msgId: string }) => void;
  onSync?: (event: ZaloSyncEvent) => void;
  onStatus?: (status: "connected" | "reconnecting") => void;
}

/** Mở kênh SSE; trả về hàm đóng. */
export function bridgeEvents(handlers: ZaloBridgeEventHandlers, baseUrl = ZALO_BRIDGE_URL): () => void {
  const token = bridgeToken();
  const source = new EventSource(`${baseUrl}/events${token ? `?token=${encodeURIComponent(token)}` : ""}`);
  const parse = <T,>(event: MessageEvent): T | null => {
    try { return JSON.parse(event.data) as T; } catch { return null; }
  };

  source.onopen = () => handlers.onStatus?.("connected");
  source.onerror = () => handlers.onStatus?.("reconnecting");

  source.addEventListener("hello", (event) => {
    const payload = parse<{ bridge: BridgeHealth }>(event as MessageEvent);
    if (payload) handlers.onHello?.(payload);
  });
  source.addEventListener("login", (event) => {
    const payload = parse<ZaloLoginEvent>(event as MessageEvent);
    if (payload) handlers.onLogin?.(payload);
  });
  source.addEventListener("account", (event) => {
    const payload = parse<ZaloAccount>(event as MessageEvent);
    if (payload) handlers.onAccount?.(payload);
  });
  source.addEventListener("account:removed", (event) => {
    const payload = parse<{ accountId: string }>(event as MessageEvent);
    if (payload) handlers.onAccountRemoved?.(payload);
  });
  source.addEventListener("conversations", (event) => {
    const payload = parse<{ accountId: string; conversations: ZaloConversation[] }>(event as MessageEvent);
    if (payload) handlers.onConversations?.(payload);
  });
  source.addEventListener("message", (event) => {
    const payload = parse<{
      accountId: string;
      conversationId: string;
      message: ZaloMessage;
      conversation: ZaloConversation;
    }>(event as MessageEvent);
    if (payload) handlers.onMessage?.(payload);
  });
  source.addEventListener("conversation", (event) => {
    const payload = parse<ZaloConversation>(event as MessageEvent);
    if (payload) handlers.onConversation?.(payload);
  });
  source.addEventListener("message:removed", (event) => {
    const payload = parse<{ conversationId: string; msgId: string }>(event as MessageEvent);
    if (payload) handlers.onMessageRemoved?.(payload);
  });
  source.addEventListener("sync", (event) => {
    const payload = parse<ZaloSyncEvent>(event as MessageEvent);
    if (payload) handlers.onSync?.(payload);
  });

  return () => source.close();
}

/** Suy ra trạng thái cầu nối từ lỗi/health để banner hiển thị đúng. */
export function bridgeStateFromError(error: unknown, baseUrl = ZALO_BRIDGE_URL): ZaloBridgeState {
  const offline = error instanceof ZaloBridgeError ? error.offline : false;
  return {
    status: offline ? "offline" : "error",
    baseUrl,
    error: error instanceof Error ? error.message : String(error),
  };
}
