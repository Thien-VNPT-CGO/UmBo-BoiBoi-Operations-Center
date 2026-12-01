/**
 * Cầu nối tới Zalo Bridge chạy trên máy người dùng (apps/zalo-bridge).
 *
 * Trang web **không** đăng nhập Zalo, **không** giữ cookie. Mọi phiên Zalo nằm
 * trong thư mục .data của cầu nối; ở đây chỉ có HTTP + SSE tới 127.0.0.1.
 */
import type {
  ZaloAccount, ZaloBridgeState, ZaloConversation, ZaloMessage, ZaloSyncEvent, ZaloThreadType,
} from "./types";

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

async function request<T>(path: string, init?: RequestInit, baseUrl = ZALO_BRIDGE_URL): Promise<T> {
  const token = bridgeToken();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { "X-Bridge-Token": token } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ZaloBridgeError(`Không gọi được cầu nối Zalo tại ${baseUrl}. Kiểm tra tiến trình apps/zalo-bridge.`, true);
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

export function bridgeMarkRead(conversationId: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; conversation: ZaloConversation | null }>("/messages/read", {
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

export function bridgeStartLogin(label?: string, baseUrl = ZALO_BRIDGE_URL) {
  return request<{ ok: true; loginId: string; qr: string | null; status: ZaloLoginState["status"] }>("/accounts/login", {
    method: "POST",
    body: JSON.stringify({ label }),
  }, baseUrl);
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
