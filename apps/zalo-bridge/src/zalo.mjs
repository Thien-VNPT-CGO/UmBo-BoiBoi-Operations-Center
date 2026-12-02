import { Zalo, ThreadType } from "zca-js";
import {
  AUTO_SYNC, AUTO_SYNC_CONFIRM_TIMEOUT_MS, AUTO_SYNC_DAYS, AUTO_SYNC_HOURS, AUTO_SYNC_RETRY_HOURS,
  BACKFILL_ON_MESSAGE, FIRST_SYNC_CONFIRM_TIMEOUT_MS, FIRST_SYNC_DAYS, MAX_SYNC_DAYS,
  MAX_CONVERSATIONS, MAX_MESSAGES_PER_THREAD, USER_AGENT,
} from "./config.mjs";
import {
  normalizeMessage, normalizeSyncedMessage, conversationIdOf, snippetOf,
} from "./normalize.mjs";
import * as store from "./store.mjs";
import {
  connectorFor, normalizeProxy, proxyLabel, proxySummary, requireProxyUsable,
} from "./proxy.mjs";

/**
 * Các giá trị của `LoginQRCallbackEventType` bên trong zca-js.
 * Đánh số trực tiếp để không phụ thuộc vào việc gói có re-export enum hay không.
 */
const QR_EVENT = {
  GENERATED: 0,
  EXPIRED: 1,
  SCANNED: 2,
  DECLINED: 3,
  LOGIN_INFO: 4,
};

const GROUP_BATCH = 40;

/**
 * Tạo client zca-js, gắn proxy tĩnh (nếu có) cho CẢ HTTP API và WebSocket.
 * Không có proxy thì giữ nguyên hành vi cũ (đi bằng IP máy chạy cầu nối).
 */
function createZalo(proxy) {
  const options = { logging: process.env.ZALO_DEBUG === "1", selfListen: true };
  const connector = connectorFor(proxy);
  if (connector) {
    // `agent` cho WebSocket (ws) — `fetch` cho HTTP API (undici).
    options.agent = connector.agent;
    options.polyfill = connector.fetch;
  }
  return new Zalo(options);
}

/** Giới hạn tệp đính kèm gửi qua cầu nối (Zalo giới hạn ~25 MB, ở đây chặn 8 MB cho nhẹ). */
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
/** Ảnh thu nhỏ lưu kèm tin nhắn đã gửi (base64) — đủ để hiện ngay, không phình bộ đệm. */
const MAX_THUMB_CHARS = 120_000;

/** Tên tệp an toàn, luôn có phần mở rộng vì zca-js yêu cầu `filename.extension`. */
function safeFileName(name, mime) {
  const raw = String(name || "").trim().replace(/[\\/:*?"<>|\r\n]+/g, "_").slice(-120);
  if (/\.[a-z0-9]{1,8}$/i.test(raw)) return raw;
  const ext = String(mime || "").split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "") || "bin";
  return `${raw || "tep"}.${ext}`;
}

/** Trạng thái thiết bị trả về trong quá trình đồng bộ lịch sử (zca-js `SyncDeviceStatus`). */
const SYNC_DEVICE_STATUS = {
  1: "Điện thoại đang hoạt động",
  2: "Điện thoại đang ngủ — đang đánh thức",
  3: "Chờ xác nhận trên điện thoại",
  4: "Điện thoại đã xác nhận",
  5: "Điện thoại đã xác nhận",
  6: "Bị từ chối trên điện thoại",
  7: "Đã huỷ trên điện thoại",
  8: "Điện thoại đang bận đồng bộ thiết bị khác",
  9: "Điện thoại không đủ dung lượng",
  10: "Điện thoại đã đăng xuất Zalo",
};

export class ZaloBridge {
  /**
   * @param {(type: string, payload: unknown) => void} broadcast
   */
  constructor(broadcast) {
    this.broadcast = broadcast;
    /** @type {Map<string, {api: any, uid: string, account: any, listener: any}>} */
    this.clients = new Map();
    /** @type {Map<string, any>} */
    this.logins = new Map();
    /** Tài khoản đang chạy đồng bộ lịch sử (tránh gọi chồng). */
    this.syncing = new Set();
    /** Tài khoản đang chờ kết nối lại sau khi socket bị đóng hẳn. */
    this.reconnects = new Set();
    /** Hội thoại đã xin Zalo gửi bù tin cũ trong phiên này. */
    this.backfilled = new Set();
    this.startedAt = new Date().toISOString();
    this.lastError = null;
    /** Đếm tin nhận trực tiếp qua socket để kiểm tra kênh realtime có sống. */
    this.stats = { messages: 0, lastMessageAt: null };
  }

  /* ---------------- trạng thái ---------------- */

  accounts() {
    return store.getAccounts().map((account) => {
      const client = this.clients.get(account.id);
      const live = Boolean(client?.live);
      // Giữ nguyên DEGRADED/EXPIRED do listener báo; chỉ hiện CONNECTING khi phiên
      // đang được thiết lập (trạng thái lưu là CONNECTED nhưng socket chưa sống).
      let status = account.status ?? "DISCONNECTED";
      if (live) status = "CONNECTED";
      else if (client && status === "CONNECTED") status = "CONNECTING";
      return {
        ...account,
        status,
        // Lỗi cũ lưu bằng tiếng Anh từ zca-js vẫn hiện tiếng Việt trên UI.
        syncError: account.syncError ? syncErrorText(account.syncError) : account.syncError,
        online: live,
      };
    });
  }

  health() {
    const listening = [...this.clients.values()].filter((c) => c.live).length;
    return {
      ok: true,
      version: 1,
      startedAt: this.startedAt,
      accounts: this.accounts().length,
      listening,
      pendingLogins: [...this.logins.values()].filter((login) => !["CONNECTED", "CANCELLED", "DECLINED", "EXPIRED", "ERROR"].includes(login.status)).length,
      syncing: this.syncing.size,
      lastError: this.lastError,
      messagesReceived: this.stats.messages,
      lastMessageAt: this.stats.lastMessageAt,
      storageBytes: store.storageSize(),
    };
  }

  /* ---------------- đăng nhập ---------------- */

  /**
   * Bắt đầu một phiên quét QR. Trả về ngay khi Zalo phát mã QR đầu tiên.
   * @param {{label?: string, proxy?: unknown}} input
   */
  async beginLogin(input = {}) {
    // Proxy được kiểm tra TRƯỚC khi xin mã QR: proxy chết thì báo lỗi rõ ràng,
    // tuyệt đối không âm thầm đăng nhập bằng IP của máy chủ.
    const proxy = normalizeProxy(input.proxy);
    if (proxy) await requireProxyUsable(proxy);

    const loginId = store.newId("login");
    const state = {
      id: loginId,
      label: input.label || "",
      proxy,
      status: "WAITING_QR",
      qr: null,
      scannedName: "",
      scannedAvatar: "",
      error: null,
      createdAt: new Date().toISOString(),
    };
    this.logins.set(loginId, state);

    let credentials = null;
    let resolveQr;
    const qrReady = new Promise((resolve) => { resolveQr = resolve; });

    // `selfListen`: tin nhắn do chính tài khoản gửi (từ điện thoại/Zalo Web khác)
    // cũng phải hiện trong hộp thư chung, nếu không hội thoại sẽ thiếu nửa cuộc trò chuyện.
    const zalo = createZalo(proxy);
    const loginPromise = zalo.loginQR({ userAgent: USER_AGENT, language: "vi" }, (event) => {
      // Người dùng đã huỷ: bỏ qua mọi sự kiện còn đến từ mã QR cũ.
      if (state.status === "CANCELLED") return;
      try {
        switch (event.type) {
          case QR_EVENT.GENERATED: {
            const image = String(event.data?.image ?? "");
            state.qr = image ? `data:image/png;base64,${image}` : null;
            state.status = "WAITING_QR";
            this.broadcast("login", { loginId, status: state.status, qr: state.qr });
            resolveQr(state.qr);
            break;
          }
          case QR_EVENT.EXPIRED: {
            state.status = "EXPIRED";
            this.broadcast("login", { loginId, status: state.status });
            // Zalo hết hạn mã sau ~100 giây; tự xin mã mới để người dùng quét lại.
            try { event.actions?.retry?.(); } catch { /* bỏ qua */ }
            break;
          }
          case QR_EVENT.SCANNED: {
            state.status = "SCANNED";
            state.scannedName = String(event.data?.display_name ?? "");
            state.scannedAvatar = String(event.data?.avatar ?? "");
            this.broadcast("login", {
              loginId, status: state.status,
              name: state.scannedName, avatar: state.scannedAvatar,
            });
            break;
          }
          case QR_EVENT.DECLINED: {
            state.status = "DECLINED";
            this.broadcast("login", { loginId, status: state.status });
            break;
          }
          case QR_EVENT.LOGIN_INFO: {
            credentials = event.data;
            state.status = "CONNECTING";
            this.broadcast("login", { loginId, status: state.status });
            break;
          }
          default:
            break;
        }
      } catch (error) {
        console.error("[zalo-bridge] Lỗi xử lý sự kiện QR:", error);
      }
    });

    loginPromise
      .then(async (api) => {
        // Phiên đã bị huỷ trước khi Zalo trả thông tin đăng nhập: không lưu, không mở listener.
        if (state.status === "CANCELLED") return;
        try {
          const account = await this.attach(api, credentials, state);
          state.status = "CONNECTED";
          state.accountId = account.id;
          this.broadcast("login", {
            loginId, status: state.status, accountId: account.id, account,
          });
        } catch (error) {
          state.status = "ERROR";
          state.error = messageOf(error);
          this.lastError = state.error;
          this.broadcast("login", { loginId, status: state.status, error: state.error });
        }
      })
      .catch((error) => {
        if (state.status === "CANCELLED") return;
        state.status = "ERROR";
        state.error = messageOf(error);
        this.lastError = state.error;
        console.error("[zalo-bridge] Đăng nhập QR thất bại:", state.error);
        this.broadcast("login", { loginId, status: state.status, error: state.error });
      })
      .finally(() => {
        // Giữ trạng thái 5 phút để trang web kịp đọc kết quả, sau đó dọn bộ nhớ.
        setTimeout(() => this.logins.delete(loginId), 5 * 60_000).unref?.();
      });

    const qr = await Promise.race([
      qrReady,
      new Promise((_, reject) => setTimeout(() => reject(new Error("Zalo không trả mã QR sau 25 giây")), 25_000).unref?.()),
    ]);

    return { loginId, qr, status: state.status };
  }

  getLogin(loginId) {
    const state = this.logins.get(loginId);
    if (!state) return null;
    return { ...state };
  }

  cancelLogin(loginId) {
    const state = this.logins.get(loginId);
    if (!state) return false;
    state.status = "CANCELLED";
    this.broadcast("login", { loginId, status: state.status });
    return true;
  }

  /** Đăng nhập lại các phiên đã lưu (cookie trên máy này). */
  async resumeSessions() {
    const sessions = store.loadSessions();
    if (sessions.length === 0) {
      console.log("[zalo-bridge] Không có phiên Zalo nào đã lưu.");
      return;
    }
    console.log(`[zalo-bridge] Đang khôi phục ${sessions.length} phiên Zalo…`);
    let successCount = 0;
    for (const session of sessions) {
      try {
        // `selfListen`: tin nhắn do chính tài khoản gửi (từ điện thoại/Zalo Web khác)
        // cũng phải hiện trong hộp thư chung, nếu không hội thoại sẽ thiếu nửa cuộc trò chuyện.
        const proxy = normalizeProxy(session.proxy);
        // Có proxy đã cấu hình mà proxy chết: đánh dấu DEGRADED thay vì lặng lẽ
        // dùng IP máy chủ (đúng thứ người dùng muốn tránh khi đặt proxy).
        if (proxy) await requireProxyUsable(proxy);
        const api = await createZalo(proxy).login({
          imei: session.imei,
          cookie: session.cookie,
          userAgent: session.userAgent,
        });
        await this.attach(api, session, { proxy });
        successCount++;
      } catch (error) {
        const text = messageOf(error);
        this.lastError = `Phiên ${session.uid}: ${text}`;
        console.error("[zalo-bridge] Không khôi phục được phiên", session.uid, text);
        // Đánh dấu DEGRADED thay vì EXPIRED để autoSyncAll có thể thử lại sau
        store.updateAccount(session.uid, { status: "DEGRADED", error: text });
        this.broadcast("account", store.getAccount(session.uid));
      }
    }
    console.log(`[zalo-bridge] Khôi phục xong: ${successCount}/${sessions.length} phiên thành công.`);
    // Lưu state ngay sau khi khôi phục để không mất dữ liệu nếu crash
    try { store.flushStore(); } catch { /* bỏ qua */ }
  }

  /**
   * Thử đăng nhập lại khi listener bị đóng hẳn (Zalo kick, đổi thiết bị, mạng
   * chập chờn kéo dài) bằng cookie đã lưu. Thử tối đa 5 lần, giãn dần.
   */
  scheduleReconnect(accountId, delayMs = 15_000, attempt = 1) {
    if (this.reconnects.has(accountId)) return;
    this.reconnects.add(accountId);
    setTimeout(async () => {
      this.reconnects.delete(accountId);
      // Đã ngắt kênh hoặc đã kết nối lại trong lúc chờ.
      if (!this.clients.has(accountId)) return;
      if (this.clients.get(accountId)?.live) return;
      const session = store.loadSessions().find((item) => String(item.uid) === String(accountId));
      if (!session) return;
      try {
        // `selfListen`: tin nhắn do chính tài khoản gửi (từ điện thoại/Zalo Web khác)
        // cũng phải hiện trong hộp thư chung, nếu không hội thoại sẽ thiếu nửa cuộc trò chuyện.
        const proxy = normalizeProxy(session.proxy);
        if (proxy) await requireProxyUsable(proxy);
        const api = await createZalo(proxy).login({
          imei: session.imei,
          cookie: session.cookie,
          userAgent: session.userAgent,
        });
        await this.attach(api, session, { proxy });
        console.log("[zalo-bridge] Đã kết nối lại", accountId, proxy ? `qua proxy ${proxyLabel(proxy)}` : "");
      } catch (error) {
        const text = messageOf(error);
        console.warn("[zalo-bridge] Kết nối lại thất bại", accountId, text);
        store.updateAccount(accountId, { status: "EXPIRED", error: text });
        this.broadcast("account", store.getAccount(accountId));
        if (attempt < 5) this.scheduleReconnect(accountId, Math.min(delayMs * 2, 5 * 60_000), attempt + 1);
      }
    }, delayMs).unref?.();
  }

  /** Gắn API đã đăng nhập vào cầu nối, lưu phiên và bắt đầu nghe tin. */
  async attach(api, credentials, loginState) {
    const ctx = api.getContext();
    const uidValue = String(ctx.uid);
    const existing = store.getAccount(uidValue);
    // Proxy đi kèm phiên: giữ nguyên qua các lần khôi phục/kết nối lại.
    const proxy = normalizeProxy(loginState?.proxy ?? credentials?.proxy ?? null);

    let profile = null;
    try {
      const info = await api.fetchAccountInfo();
      profile = info?.profile ?? null;
    } catch {
      profile = null;
    }

    const account = {
      id: uidValue,
      uid: uidValue,
      name:
        profile?.displayName ||
        profile?.zaloName ||
        loginState?.scannedName ||
        credentials?.displayName ||
        `Zalo ${uidValue.slice(-4)}`,
      avatar: profile?.avatar || loginState?.scannedAvatar || credentials?.avatar || "",
      phone: profile?.phoneNumber || "",
      label: loginState?.label || existing?.label || undefined,
      status: "CONNECTED",
      error: null,
      // Chỉ lưu bản tóm tắt (không có mật khẩu) để trang web hiển thị.
      proxy: proxySummary(proxy),
      createdAt: credentials?.createdAt || new Date().toISOString(),
      lastConnectedAt: new Date().toISOString(),
    };

    if (credentials?.cookie) {
      store.saveSession({
        uid: uidValue,
        cookie: credentials.cookie,
        imei: credentials.imei,
        userAgent: credentials.userAgent || USER_AGENT,
        displayName: account.name,
        avatar: account.avatar,
        phone: account.phone,
        createdAt: account.createdAt,
        // Mật khẩu proxy chỉ nằm trong tệp phiên (quyền 600), không lên trang web.
        proxy: proxy ?? null,
      });
    }

    store.upsertAccount(account);
    await this.openClient(api, account);
    this.broadcast("account", { ...account, online: true });
    void this.refreshConversations(uidValue).catch((error) => this.report(account, error));
    // Kéo lịch sử còn thiếu từ điện thoại (nếu bật và chưa đồng bộ gần đây).
    this.scheduleAutoSync(uidValue);
    return account;
  }

  async openClient(api, account) {
    const previous = this.clients.get(account.id);
    if (previous?.listener) {
      try { previous.listener.stop(); } catch { /* bỏ qua */ }
    }

    const client = { api, uid: account.id, account, listener: api.listener, live: false, cipherReady: false, cipherWaiters: [] };
    this.clients.set(account.id, client);

    const listener = api.listener;
    listener.on("cipher_key", () => {
      client.cipherReady = true;
      const waiters = client.cipherWaiters.splice(0);
      for (const resolve of waiters) resolve();
    });
    listener.on("connected", () => {
      client.live = true;
      store.updateAccount(account.id, { status: "CONNECTED", error: null, lastConnectedAt: new Date().toISOString() });
      this.broadcast("account", { ...store.getAccount(account.id), online: true });
      // Kết nối lại sau khi mất mạng: kiểm tra lịch sử còn thiếu để đồng bộ bù.
      setTimeout(() => this.scheduleAutoSync(account.id), 2_000).unref?.();
    });
    listener.on("disconnected", (_code, reason) => {
      client.live = false;
      store.updateAccount(account.id, { status: "DEGRADED", error: reason || "Mất kết nối Zalo" });
      this.broadcast("account", { ...store.getAccount(account.id), online: false });
    });
    // `closed` = zca-js đã hết lượt thử lại: phải đăng nhập lại bằng cookie đã lưu.
    listener.on("closed", (code, reason) => {
      client.live = false;
      const text = reason || `Kết nối Zalo đã đóng (mã ${code})`;
      store.updateAccount(account.id, { status: "DEGRADED", error: text });
      this.broadcast("account", { ...store.getAccount(account.id), online: false });
      console.warn("[zalo-bridge] Listener đóng", account.id, code, text);
      if (code !== 1000) this.scheduleReconnect(account.id);
    });
    listener.on("error", (error) => {
      this.lastError = messageOf(error);
      console.error("[zalo-bridge] Lỗi socket", account.id, this.lastError);
    });
    listener.on("message", (message) => {
      try { this.onMessage(account, message); } catch (error) { this.report(account, error); }
    });
    // Khi listener kết nối lại, Zalo đẩy bù các tin cũ; thêm vào bộ đệm để không mất mạch hội thoại.
    listener.on("old_messages", (messages) => {
      for (const message of messages ?? []) {
        try { this.onMessage(account, message, { fromOld: true }); } catch (error) { this.report(account, error); }
      }
    });
    // Tin bị thu hồi: xoá khỏi bộ đệm và báo web gỡ bong bóng.
    listener.on("undo", (undo) => {
      try {
        const threadId = String(undo.threadId ?? "");
        if (!threadId) return;
        const conversationId = conversationIdOf(account.id, threadId);
        // `msgId` có thể là chuỗi hoặc số tuỳ phiên bản Zalo; `globalMsgId` là phương án dự phòng.
        const msgId = String(undo.data?.msgId ?? undo.data?.content?.globalMsgId ?? "");
        if (!msgId || !store.deleteMessage(conversationId, msgId)) return;
        this.broadcast("message:removed", { conversationId, msgId });
        // Sau khi gỡ, cập nhật lại tin cuối để danh sách hội thoại không trỏ vào tin đã thu hồi.
        const remaining = store.getMessages(conversationId, 1);
        const last = remaining[remaining.length - 1];
        if (last) {
          const conversation = store.touchConversation({
            accountId: account.id,
            threadId,
            threadType: undo.isGroup ? "group" : "user",
            message: last,
          });
          if (conversation) this.broadcast("conversation", conversation);
        }
      } catch (error) { this.report(account, error); }
    });

    try {
      listener.start({ retryOnClose: true });
    } catch (error) {
      if (!/Already started/i.test(messageOf(error))) throw error;
    }
  }

  /**
   * Đổi proxy tĩnh cho một kênh đã có phiên đăng nhập.
   * Có hiệu lực từ lần kết nối lại (không đổi IP giữa phiên đang chạy).
   */
  async setAccountProxy(accountId, input = {}) {
    input = input ?? {};
    const account = store.getAccount(accountId);
    if (!account) throw new Error("Không có kênh này trên cầu nối.");
    const session = store.loadSessions().find((item) => String(item.uid) === String(accountId));
    if (!session) throw new Error("Không tìm thấy phiên đã lưu của kênh này. Hãy quét QR lại.");

    const current = normalizeProxy(session.proxy);
    const clear = input.enabled === false || input.clear === true;
    let proxy = clear ? null : normalizeProxy(input);
    // Form luôn để trống ô mật khẩu: giữ mật khẩu đang lưu nếu người dùng không nhập lại.
    if (proxy && !proxy.password && input.keepPassword && current?.password) {
      proxy = { ...proxy, password: current.password };
    }
    if (proxy) await requireProxyUsable(proxy);

    store.saveSession({ ...session, proxy: proxy ?? null });
    store.updateAccount(accountId, { proxy: proxySummary(proxy) });
    this.broadcast("account", store.getAccount(accountId));
    return { proxy: proxySummary(proxy) };
  }

  /**
   * Kết nối lại một kênh bằng cookie đã lưu — dùng sau khi đổi proxy hoặc khi
   * người dùng muốn ép lấy IP mới. Không xoá lịch sử/hội thoại đã đồng bộ.
   */
  async reconnectAccount(accountId) {
    const session = store.loadSessions().find((item) => String(item.uid) === String(accountId));
    if (!session) throw new Error("Không tìm thấy phiên đã lưu của kênh này. Hãy quét QR lại.");
    const proxy = normalizeProxy(session.proxy);
    if (proxy) await requireProxyUsable(proxy);

    const previous = this.clients.get(accountId);
    if (previous?.listener) {
      previous.live = false;
      try { previous.listener.stop(); } catch { /* bỏ qua */ }
    }

    const api = await createZalo(proxy).login({
      imei: session.imei,
      cookie: session.cookie,
      userAgent: session.userAgent,
    });
    const account = await this.attach(api, session, { proxy });
    return { account, proxy: proxySummary(proxy) };
  }

  async logout(accountId) {
    const client = this.clients.get(accountId);
    if (client?.listener) {
      try { client.listener.stop(); } catch { /* bỏ qua */ }
    }
    this.clients.delete(accountId);
    this.syncing.delete(accountId);
    this.reconnects.delete(accountId);
    for (const key of [...this.backfilled]) {
      if (key.startsWith(`${accountId}:`)) this.backfilled.delete(key);
    }
    store.removeSession(accountId);
    store.removeAccountData(accountId);
    this.broadcast("account:removed", { accountId });
    return true;
  }

  /* ---------------- hội thoại & tin nhắn ---------------- */

  async refreshConversations(accountId) {
    const client = this.clients.get(accountId);
    if (!client) return store.getConversations(accountId);

    const groups = [];
    try {
      const all = await client.api.getAllGroups();
      const ids = Object.keys(all?.gridVerMap ?? {});
      for (let i = 0; i < ids.length && groups.length < MAX_CONVERSATIONS; i += GROUP_BATCH) {
        const batch = ids.slice(i, i + GROUP_BATCH);
        try {
          const info = await client.api.getGroupInfo(batch);
          const map = info?.gridInfoMap ?? {};
          for (const groupId of batch) {
            const g = map[groupId];
            if (!g) continue;
            groups.push(store.upsertConversation({
              accountId,
              threadId: groupId,
              threadType: "group",
              name: g.name || groupId,
              avatar: g.avt || g.fullAvt || "",
              memberCount: Number(g.totalMember) || 0,
            }));
          }
        } catch (error) {
          this.report(client.account, error);
        }
      }
    } catch (error) {
      this.report(client.account, error);
    }

    let friends = [];
    try {
      const list = await client.api.getAllFriends(5000, 1);
      friends = (Array.isArray(list) ? list : []).slice(0, MAX_CONVERSATIONS).map((friend) =>
        store.upsertConversation({
          accountId,
          threadId: String(friend.userId),
          threadType: "user",
          name: friend.displayName || friend.zaloName || String(friend.userId),
          avatar: friend.avatar || "",
          memberCount: 0,
        }),
      );
    } catch (error) {
      this.report(client.account, error);
    }

    const conversations = store.getConversations(accountId);
    this.broadcast("conversations", { accountId, conversations });
    return { groups: groups.length, friends: friends.length, conversations };
  }

  onMessage(account, message, { fromOld = false } = {}) {
    const threadType = message.type === ThreadType.Group ? "group" : "user";
    const threadId = String(message.threadId);
    const conversationId = conversationIdOf(account.id, threadId);
    const existing = store.getConversation(conversationId);
    const normalized = normalizeMessage({
      account,
      threadId,
      threadType,
      raw: message.data,
      isSelf: message.isSelf,
      conversation: existing,
    });

    // Chống trùng: kiểm tra cả msgId lẫn cliMsgId trước khi thêm
    const isDuplicate = store.hasMessage(conversationId, normalized.id, normalized.msgId || normalized.cliMsgId);
    if (isDuplicate) return;

    store.appendMessage(normalized);
    this.stats.messages += 1;
    this.stats.lastMessageAt = new Date().toISOString();
    if (process.env.ZALO_DEBUG === "1") {
      console.log(`[zalo-bridge] tin ${fromOld ? "cũ" : "mới"} ${conversationId} · ${normalized.kind}`);
    }
    const conversation = store.touchConversation({
      accountId: account.id,
      threadId,
      threadType,
      message: normalized,
    });

    // Tin cũ (đồng bộ/đẩy bù) chỉ ghi vào bộ đệm: phát từng tin sẽ làm ngập SSE
    // khi lịch sử có hàng nghìn tin. Web nạp lại khi đồng bộ xong hoặc khi mở hội thoại.
    if (!fromOld) {
      this.broadcast("message", {
        accountId: account.id,
        conversationId: conversation.id,
        message: normalized,
        conversation,
        fromOld,
      });
    }

    // Hội thoại chưa có tin nào trước đó: xin Zalo gửi bù lịch sử gần nhất một lần.
    if (!fromOld && BACKFILL_ON_MESSAGE) this.backfillThread(account, threadId, threadType, normalized);
  }

  /**
   * Xin Zalo gửi các tin cũ hơn của một hội thoại (không cần xác nhận trên điện thoại).
   * Kết quả về qua sự kiện `old_messages` và được phát tiếp ra web.
   */
  backfillThread(account, threadId, threadType, message) {
    const key = `${account.id}:${threadId}`;
    if (this.backfilled.has(key)) return;
    const before = store.getMessages(conversationIdOf(account.id, threadId), 40);
    if (before.length >= 40) return; // bộ đệm đã có lịch sử, không xin thêm tự động
    this.backfilled.add(key);
    const client = this.clients.get(account.id);
    if (!client?.live) return;
    // Ưu tiên cloud message (nội dung đầy đủ như Zalo Web); lỗi mới xin `old_messages`.
    void this.backfillHistory({ accountId: account.id, threadId, threadType, rounds: 3 })
      .catch(() => {
        const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
        try {
          client.api.listener.requestOldMessages(type, message?.msgId || message?.cliMsgId || null);
        } catch (error) {
          console.warn("[zalo-bridge] Không xin được tin cũ", account.id, threadId, messageOf(error));
        }
      });
  }

  /** Web yêu cầu tải thêm tin cũ hơn nữa cho hội thoại đang mở. */
  requestOlder({ accountId, threadId, threadType, lastMsgId }) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error("Tài khoản Zalo chưa kết nối trên cầu nối.");
    if (!client.live) throw new Error("Kênh đang mất kết nối, chờ kết nối lại rồi thử.");
    const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
    client.api.listener.requestOldMessages(type, lastMsgId || null);
    return true;
  }

  /** Tra tên hiển thị thật cho danh sách uid (gói đồng bộ chỉ trả id). */
  async resolveSenderNames(client, ids) {
    const names = {};
    const list = [...ids].filter(Boolean).slice(0, 300);
    const CHUNK = 40;
    for (let i = 0; i < list.length; i += CHUNK) {
      const chunk = list.slice(i, i + CHUNK);
      const missing = chunk.filter((id) => !names[id]);

      if (missing.length > 0) {
        try {
          const res = await client.api.getUserInfo(missing);
          for (const [id, profile] of Object.entries(res?.changed_profiles ?? {})) {
            const name = profile?.displayName || profile?.zaloName || profile?.username;
            if (id && name) names[id] = name;
          }
        } catch { /* một số id là thành viên nhóm, thử cách khác bên dưới */ }
      }

      const rest = chunk.filter((id) => !names[id]);
      if (rest.length > 0) {
        try {
          const res = await client.api.getGroupMembersInfo(rest);
          for (const [id, profile] of Object.entries(res?.profiles ?? {})) {
            const name = profile?.displayName || profile?.zaloName;
            if (id && name) names[id] = name;
          }
        } catch { /* giữ tên tạm */ }
      }
    }
    return names;
  }

  /** Tra tên + ảnh đại diện thật cho hội thoại đang mang tên tạm (bằng id). */
  async resolveThreadMeta(client, accountId, threads) {
    const users = threads.filter((t) => t.threadType === "user").map((t) => t.threadId);
    const groups = threads.filter((t) => t.threadType === "group").map((t) => t.threadId);
    const CHUNK = 40;
    const updated = [];

    for (let i = 0; i < users.length; i += CHUNK) {
      const chunk = users.slice(i, i + CHUNK);
      try {
        const res = await client.api.getUserInfo(chunk);
        for (const [id, profile] of Object.entries(res?.changed_profiles ?? {})) {
          const name = profile?.displayName || profile?.zaloName || profile?.username;
          if (!id || !name) continue;
          updated.push(store.upsertConversation({
            accountId,
            threadId: id,
            threadType: "user",
            name,
            avatar: profile?.avatar || "",
          }));
        }
      } catch { /* giữ tên tạm */ }
    }

    for (let i = 0; i < groups.length; i += CHUNK) {
      const chunk = groups.slice(i, i + CHUNK);
      try {
        const res = await client.api.getGroupInfo(chunk);
        for (const [id, info] of Object.entries(res?.gridInfoMap ?? {})) {
          if (!id || !info?.name) continue;
          updated.push(store.upsertConversation({
            accountId,
            threadId: id,
            threadType: "group",
            name: info.name,
            avatar: info.fullAvt || info.avt || "",
            memberCount: Number(info.totalMember) || 0,
          }));
        }
      } catch { /* giữ tên tạm */ }
    }

    return updated;
  }

  /**
   * Lấy sâu lịch sử một hội thoại đúng như Zalo Web: gọi dịch vụ **cloud message**
   * với con trỏ `lastMsgId`, mỗi trang ~50 tin, lặp tới khi `hasMore = 0`.
   * Đây chính là API Zalo Web dùng khi kéo lên xem tin cũ nên tin về đầy đủ
   * nội dung, loại, ảnh, trích dẫn — không bị "sync0/sync4" như gói đồng bộ.
   *
   * Nếu dịch vụ cloud không trả (một số hội thoại cá nhân cũ), quay về cách cũ:
   * `requestOldMessages` + chờ sự kiện `old_messages` như trước.
   */
  async backfillHistory({ accountId, threadId, threadType, rounds = 12, waitMs = 3000 }) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error("Tài khoản Zalo chưa kết nối trên cầu nối.");
    if (!client.live) throw new Error("Kênh đang mất kết nối, chờ kết nối lại rồi thử.");

    const account = store.getAccount(accountId) ?? { id: accountId, uid: client.uid };
    const conversationId = conversationIdOf(accountId, threadId);
    const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
    const conversation = store.getConversation(conversationId);
    const threadName = conversation?.name;
    const maxRounds = Math.max(1, Math.min(Number(rounds) || 12, 300));
    const wait = Math.max(800, Math.min(Number(waitMs) || 3000, 8000));
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const limitReached = () => store.countMessages(conversationId) >= MAX_MESSAGES_PER_THREAD;

    let loaded = 0;
    let round = 0;
    let isOld = 0;
    let cursor = store.oldestMessage(conversationId)?.msgId || "";
    const senderIds = new Set();

    // ---- 1) Cloud message: phân trang lùi theo con trỏ (giống Zalo Web) ----
    const cloudAvailable = typeof client.api?.getCloudMessage === "function";
    let emptyStreak = 0;
    for (; cloudAvailable && round < maxRounds; round += 1) {
      if (limitReached()) break;
      let page;
      try {
        page = await client.api.getCloudMessage(threadId, cursor || undefined, { isOld });
      } catch (error) {
        // -69: máy chủ báo không còn gì để tải — đã chạm đáy lịch sử.
        if (Number(error?.code ?? 0) !== -69) {
          console.warn("[zalo-bridge] cloud message lỗi:", messageOf(error));
        }
        break;
      }
      const items = Array.isArray(page?.groupMsgs) ? page.groupMsgs : [];
      for (const item of items) {
        if (limitReached()) break;
        // Tin nhóm: `dName` trong cloud là tên nhóm, không phải tên người gửi.
        const raw = threadType === "group" && item?.data
          ? { data: { ...item.data, dName: "" } }
          : item;
        const normalized = normalizeMessage({
          account,
          threadId,
          threadType,
          raw,
          isSelf: Boolean(item?.isSelf),
          conversation,
          threadName,
        });
        const outcome = store.upsertMessage(normalized);
        if (outcome === "skipped") continue;
        loaded += 1;
        if (!normalized.isSelf && normalized.senderId) senderIds.add(normalized.senderId);
      }

      const nextCursor = String(page?.lastMsgId ?? "");
      const moved = Boolean(nextCursor && nextCursor !== "0" && nextCursor !== cursor);
      if (moved) cursor = nextCursor;
      isOld = Number(page?.isOld) || 0;
      const hasMore = Number(page?.hasMore) === 1;
      emptyStreak = items.length === 0 ? emptyStreak + 1 : 0;
      this.broadcast("backfill", {
        accountId,
        conversationId,
        threadId,
        round: round + 1,
        rounds: maxRounds,
        loaded,
        total: store.countMessages(conversationId),
      });
      // Dịch vụ cloud có thể trả vài trang rỗng liên tiếp (khoảng trống dữ liệu):
      // chỉ dừng khi hết `hasMore`, con trỏ không nhích, hoặc rỗng 3 trang liền.
      if (!hasMore || !moved || emptyStreak >= 3) break;
      await sleep(120);
    }

    // ---- 2) Dự phòng: xin Zalo đẩy bù qua listener (không cần xác nhận điện thoại) ----
    // Chạy khi cloud không có/ không trả được tin nào: đây mới là đường lấy lịch sử
    // từ điện thoại cho các hội thoại chưa nằm trong kho cloud của Zalo.
    if (loaded === 0) {
      let idle = 0;
      const fallbackRounds = Math.max(1, Math.min(maxRounds, 10));
      for (let fRound = 0; fRound < fallbackRounds; fRound += 1) {
        if (limitReached()) break;
        const oldest = store.oldestMessage(conversationId);
        const before = store.countMessages(conversationId);
        client.api.listener.requestOldMessages(type, oldest?.msgId || oldest?.cliMsgId || null);
        let waited = 0;
        let count = before;
        while (waited < wait) {
          await sleep(250);
          waited += 250;
          count = store.countMessages(conversationId);
          if (count > before) break;
        }
        const gained = count - before;
        loaded += gained;
        this.broadcast("backfill", {
          accountId,
          conversationId,
          threadId,
          round: fRound + 1,
          rounds: fallbackRounds,
          loaded,
          total: count,
        });
        if (gained === 0 && ++idle >= 2) break;
        if (gained > 0) idle = 0;
        await sleep(350);
      }
    }

    // Tra tên thật cho thành viên nhóm (cloud chỉ trả uid).
    if (senderIds.size > 0 && threadType === "group") {
      try {
        const names = await this.resolveSenderNames(client, senderIds);
        const renamed = store.applySenderNames(accountId, names);
        if (renamed > 0) this.broadcast("sync", { accountId, phase: "names", renamed });
      } catch (error) {
        console.warn("[zalo-bridge] Không tra được tên người gửi:", messageOf(error));
      }
    }

    return {
      conversationId,
      loaded,
      total: store.countMessages(conversationId),
      rounds: round,
      conversation: store.getConversation(conversationId),
    };
  }

  async sendText({ accountId, threadId, threadType, text }) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error("Tài khoản Zalo chưa kết nối trên cầu nối.");
    const body = String(text ?? "").trim();
    if (!body) throw new Error("Nội dung tin nhắn trống.");
    if (body.length > 8000) throw new Error("Tin nhắn quá dài (tối đa 8000 ký tự).");

    const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
    const response = await client.api.sendMessage({ msg: body }, threadId, type);

    const ts = Date.now();
    const conversationId = conversationIdOf(accountId, threadId);
    const msgId = String(response?.message?.msgId ?? `local-${ts}`);
    const normalized = {
      id: `${conversationId}:${msgId}`,
      conversationId,
      accountId,
      threadId,
      threadType,
      msgId,
      cliMsgId: "",
      at: new Date(ts).toISOString(),
      ts,
      kind: "text",
      text: body,
      attachments: [],
      senderId: accountId,
      senderName: "Bạn",
      isSelf: true,
      quote: null,
      rawType: "webchat",
    };
    // Listener có thể đã nhận chính tin này trước khi HTTP trả về; appendMessage giữ bản đầu.
    const stored = store.appendMessage(normalized);
    const updated = store.touchConversation({
      accountId, threadId, threadType, message: stored,
    });
    this.broadcast("message", {
      accountId,
      conversationId: stored.conversationId,
      message: stored,
      conversation: updated,
    });
    return stored;
  }

  /* ---------------- tệp đính kèm ---------------- */

  async sendAttachment({ accountId, threadId, threadType, text, fileName, mime, dataBase64, thumbBase64, width, height, kind }) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error("Tài khoản Zalo chưa kết nối trên cầu nối.");
    if (!client.live) throw new Error("Kênh đang mất kết nối, chờ kết nối lại rồi thử.");

    const data = Buffer.from(String(dataBase64 || ""), "base64");
    if (!data.length) throw new Error("Thiếu dữ liệu tệp đính kèm.");
    if (data.length > MAX_ATTACHMENT_BYTES) {
      throw new Error(`Tệp quá lớn (tối đa ${Math.round(MAX_ATTACHMENT_BYTES / 1024 / 1024)} MB).`);
    }

    const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
    const body = String(text ?? "").trim();
    const name = safeFileName(fileName, mime);
    const response = await client.api.sendMessage({
      msg: body,
      attachments: [{
        data,
        filename: name,
        metadata: {
          totalSize: data.length,
          ...(Number(width) > 0 ? { width: Number(width) } : {}),
          ...(Number(height) > 0 ? { height: Number(height) } : {}),
        },
      }],
    }, threadId, type);

    const ts = Date.now();
    const conversationId = conversationIdOf(accountId, threadId);
    const msgId = String(response?.message?.msgId ?? response?.attachment?.[0]?.msgId ?? `local-${ts}`);
    const attachmentKind = kind === "image" || kind === "video" ? kind : "file";
    const thumb = String(thumbBase64 || "");
    let preview = thumb && thumb.length <= MAX_THUMB_CHARS ? `data:${mime || "image/jpeg"};base64,${thumb}` : "";
    // Không tạo được ảnh thu nhỏ: dùng chính dữ liệu gốc nếu còn nhẹ, để bong bóng không trống.
    if (!preview && attachmentKind === "image" && data.length <= 400 * 1024) {
      preview = `data:${mime || "image/jpeg"};base64,${String(dataBase64)}`;
    }
    const normalized = {
      id: `${conversationId}:${msgId}`,
      conversationId,
      accountId,
      threadId,
      threadType,
      msgId,
      cliMsgId: "",
      at: new Date(ts).toISOString(),
      ts,
      kind: attachmentKind,
      text: body,
      attachments: [{
        kind: attachmentKind,
        url: preview || undefined,
        thumb: preview || undefined,
        title: name,
        mime: mime || "",
        size: data.length,
        ...(Number(width) > 0 ? { width: Number(width) } : {}),
        ...(Number(height) > 0 ? { height: Number(height) } : {}),
      }],
      senderId: accountId,
      senderName: "Bạn",
      isSelf: true,
      quote: null,
      rawType: "webchat",
    };
    const stored = store.appendMessage(normalized);
    const updated = store.touchConversation({ accountId, threadId, threadType, message: stored });
    this.broadcast("message", {
      accountId,
      conversationId: stored.conversationId,
      message: stored,
      conversation: updated,
    });
    return stored;
  }

  /** Thu hồi tin nhắn của chính mình trên Zalo (trong 24 giờ như ứng dụng). */
  async recallMessage({ accountId, threadId, threadType, msgId, cliMsgId }) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error("Tài khoản Zalo chưa kết nối trên cầu nối.");
    if (!client.live) throw new Error("Kênh đang mất kết nối, chờ kết nối lại rồi thử.");
    if (!msgId) throw new Error("Thiếu mã tin nhắn cần thu hồi.");
    const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
    await client.api.undo({ msgId, cliMsgId: cliMsgId || msgId }, threadId, type);
    const conversationId = conversationIdOf(accountId, threadId);
    if (store.deleteMessage(conversationId, String(msgId))) {
      this.broadcast("message:removed", { conversationId, msgId: String(msgId) });
    }
    return true;
  }

  async sendTyping({ accountId, threadId, threadType }) {    const client = this.clients.get(accountId);
    if (!client) return false;
    const type = threadType === "group" ? ThreadType.Group : ThreadType.User;
    try {
      await client.api.sendTypingEvent(threadId, type);
      return true;
    } catch {
      return false;
    }
  }

  markRead(conversationId) {
    const conv = store.markRead(conversationId);
    if (conv) this.broadcast("conversation", conv);
    return conv;
  }

  /** Chờ listener nhận khoá mã hoá trước khi gọi syncMessages. */
  waitForCipher(client, timeoutMs = 20_000) {
    if (client.cipherReady) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let timer = null;
      const done = () => {
        if (timer) clearTimeout(timer);
        // Xoá waiter khỏi danh sách để tránh rò rỉ bộ nhớ
        const idx = client.cipherWaiters.indexOf(done);
        if (idx >= 0) client.cipherWaiters.splice(idx, 1);
        if (client.cipherReady) resolve();
        else reject(new Error("Hết thời gian chờ khoá mã hoá từ Zalo"));
      };
      client.cipherWaiters.push(done);
      timer = setTimeout(done, timeoutMs);
    });
  }

  /**
   * Tự đồng bộ lịch sử từ điện thoại khi vừa đăng nhập/khôi phục phiên.
   * Bỏ qua nếu lần đồng bộ gần nhất (hoặc lần thử gần nhất) còn trong hạn.
   */
  scheduleAutoSync(accountId) {
    if (!AUTO_SYNC) return;
    const client = this.clients.get(accountId);
    if (!client || this.syncing.has(accountId)) return;
    const account = store.getAccount(accountId);
    if (!account) return;
    // Kênh vừa quét QR chưa từng đồng bộ: lấy lùi sâu hơn để có dữ liệu cũ ngay.
    const first = !account.lastSyncedAt;
    const lastSuccess = account.lastSyncedAt ? Date.parse(account.lastSyncedAt) : 0;
    const lastAttempt = account.lastSyncAttemptAt ? Date.parse(account.lastSyncAttemptAt) : 0;
    if (!first && Date.now() - lastSuccess < AUTO_SYNC_HOURS * 3_600_000) return;
    // Lần đồng bộ đầu lỗi (điện thoại chưa kịp xác nhận) thì thử lại sớm hơn.
    const retryHours = first ? Math.min(AUTO_SYNC_RETRY_HOURS, 0.05) : AUTO_SYNC_RETRY_HOURS;
    if (Date.now() - lastAttempt < retryHours * 3_600_000) return;
    // Bản cũ chỉ đồng bộ 30 ngày và đã đánh dấu "xong": tự nâng một lần lên mốc sâu
    // (tối đa 1 lần/ngày) để có lịch sử cũ mà không bắt người dùng bấm tay.
    const lastDeepAttempt = account.lastDeepSyncAttemptAt ? Date.parse(account.lastDeepSyncAttemptAt) : 0;
    const escalate = !first
      && !account.deepSyncedAt
      && Date.now() - lastDeepAttempt > 24 * 3_600_000;
    const days = first || escalate ? FIRST_SYNC_DAYS : AUTO_SYNC_DAYS;
    if (escalate) store.updateAccount(accountId, { lastDeepSyncAttemptAt: new Date().toISOString() });
    void (async () => {
      try {
        await this.waitForCipher(client, 30_000);
        if (!this.clients.has(accountId) || this.syncing.has(accountId)) return;
        if (!client.live) {
          console.warn("[zalo-bridge] Bỏ qua đồng bộ tự động: kênh chưa kết nối", accountId);
          return;
        }
        await this.syncHistory({ accountId, days, auto: true, first });
      } catch (error) {
        const text = messageOf(error);
        console.warn("[zalo-bridge] Tự đồng bộ chưa hoàn tất:", text);
        // Ghi lỗi vào account để UI hiển thị, nhưng không đánh dấu EXPIRED
        store.updateAccount(accountId, { syncError: syncErrorText(text), syncStatus: "error" });
        this.broadcast("account", { ...store.getAccount(accountId), online: Boolean(client.live) });
      }
    })();
  }

  /** Quét lại các kênh đang kết nối để tự đồng bộ định kỳ (hoặc thử lại sau lỗi). */
  autoSyncAll() {
    for (const accountId of this.clients.keys()) {
      try { this.scheduleAutoSync(accountId); } catch (error) { console.warn("[zalo-bridge] autoSyncAll:", messageOf(error)); }
    }
  }

  /**
   * Đồng bộ lịch sử từ điện thoại (giống "Đồng bộ tin nhắn" của Zalo Web).
   * Người dùng có thể phải xác nhận trên ứng dụng Zalo; tiến trình phát qua SSE `sync`.
   */
  async syncHistory({ accountId, days = 14, auto = false, first = false }) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error("Tài khoản Zalo chưa kết nối trên cầu nối.");
    if (this.syncing.has(accountId)) throw new Error("Tài khoản này đang đồng bộ, chờ xong rồi thử lại.");
    this.syncing.add(accountId);

    const span = Math.max(1, Math.min(Number(days) || 14, MAX_SYNC_DAYS));
    const from = Date.now() - span * 86_400_000;
    const startedAt = new Date().toISOString();
    const patch = (value) => {
      store.updateAccount(accountId, value);
      const account = store.getAccount(accountId);
      if (account) this.broadcast("account", { ...account, online: Boolean(client.live) });
    };

    patch({ syncStatus: "running", syncError: null, syncDays: span, lastSyncAttemptAt: startedAt });
    this.broadcast("sync", { accountId, phase: "start", days: span, auto, first, at: startedAt });

    try {
      const result = await client.api.syncMessages({
        from,
        messages: true,
        deviceName: "UmBoMilk · Zalo Hub",
        confirmTimeout: auto
          ? (first ? FIRST_SYNC_CONFIRM_TIMEOUT_MS : AUTO_SYNC_CONFIRM_TIMEOUT_MS)
          : Math.max(120_000, FIRST_SYNC_CONFIRM_TIMEOUT_MS),
        batchTimeout: 30_000,
        onProgress: (progress) => {
          const payload = { accountId, phase: "progress", days: span, auto, first, ...progress };
          if (progress?.type === "device_status") {
            payload.label = SYNC_DEVICE_STATUS[progress.status] ?? `Trạng thái thiết bị ${progress.status}`;
          }
          this.broadcast("sync", payload);
        },
      });

      let count = 0;
      const senderIds = new Set();
      /** Mẫu đầu tiên của mỗi `msgType` trong gói đồng bộ — để soát khi Zalo đổi định dạng. */
      const typeSamples = new Map();
      for (const synced of result?.conversations ?? []) {
        if (!synced.threadId) continue;
        const threadId = String(synced.threadId);
        const threadType = synced.type === ThreadType.Group ? "group" : "user";
        const convId = conversationIdOf(accountId, threadId);
        const existing = store.getConversation(convId);
        const conversation = store.upsertConversation({
          accountId,
          threadId,
          threadType,
          name: existing?.name || threadId,
          avatar: existing?.avatar || "",
          memberCount: existing?.memberCount || 0,
        });
        for (const raw of synced.messages ?? []) {
          const typeKey = String(raw?.msgType ?? "");
          if (!typeSamples.has(typeKey)) {
            const sample = typeof raw?.content === "string" ? raw.content : JSON.stringify(raw?.content);
            typeSamples.set(typeKey, String(sample ?? "").slice(0, 160));
          }
          const normalized = normalizeSyncedMessage({
            account: client.account,
            threadId,
            threadType,
            raw,
            conversation: store.getConversation(convId),
          });
          const outcome = store.upsertMessage(normalized);
          if (outcome === "skipped") continue;
          count += 1;
          if (!normalized.isSelf && normalized.senderId) senderIds.add(normalized.senderId);
        }
        const list = store.getMessages(convId, 1);
        const last = list[list.length - 1];
        if (last) {
          const conv = store.getConversation(convId);
          const preview = snippetOf(last.kind, last.text, last.attachments);
          const updatedConv = store.upsertConversation({
            ...conv,
            lastMessageAt: last.ts,
            lastPreview: last.isSelf ? `Bạn: ${preview}` : preview,
            lastSender: last.senderName,
          });
          this.broadcast("conversation", updatedConv);
        }
      }

      // Soát định dạng gói đồng bộ: mỗi msgType một mẫu nội dung, ghi log để hỗ trợ.
      if (typeSamples.size > 0) {
        const summary = [...typeSamples].map(([type, sample]) => `${type}="${sample}"`).join(" · ");
        console.log(`[zalo-bridge] Đồng bộ ${accountId}: msgType mẫu → ${summary.slice(0, 1500)}`);
      }

      // Gói đồng bộ không kèm tên người gửi: tra tên thật để thay "Thành viên xxxx".
      if (senderIds.size > 0) {
        try {
          const names = await this.resolveSenderNames(client, senderIds);
          const renamed = store.applySenderNames(accountId, names);
          if (renamed > 0) this.broadcast("sync", { accountId, phase: "names", renamed });
        } catch (error) {
          console.warn("[zalo-bridge] Không tra được tên người gửi:", messageOf(error));
        }
      }

      // Hội thoại do gói đồng bộ tạo ra thường chỉ có tên tạm = id: tra tên/ảnh thật.
      const unnamed = store.getConversations(accountId)
        .filter((c) => !c.name || c.name === c.threadId)
        .slice(0, 300);
      if (unnamed.length > 0) {
        try {
          const fixed = await this.resolveThreadMeta(client, accountId, unnamed);
          for (const conversation of fixed) this.broadcast("conversation", conversation);
          if (fixed.length > 0) this.broadcast("sync", { accountId, phase: "names", renamed: fixed.length });
        } catch (error) {
          console.warn("[zalo-bridge] Không tra được tên hội thoại:", messageOf(error));
        }
      }

      const conversations = store.getConversations(accountId);
      const lastSyncedAt = new Date().toISOString();
      patch({
        syncStatus: "idle",
        syncError: null,
        lastSyncedAt,
        lastSyncCount: count,
        ...(span >= FIRST_SYNC_DAYS ? { deepSyncedAt: lastSyncedAt } : {}),
      });
      this.broadcast("sync", {
        accountId, phase: "done", days: span, auto,
        messages: count, conversations: conversations.length,
        errors: result?.errors?.length ?? 0, at: lastSyncedAt,
      });
      this.broadcast("conversations", { accountId, conversations });
      return { messages: count, conversations: conversations.length, errors: result?.errors ?? [] };
    } catch (error) {
      const text = syncErrorText(messageOf(error));
      patch({ syncStatus: "error", syncError: text });
      this.broadcast("sync", { accountId, phase: "error", days: span, auto, error: text });
      throw error;
    } finally {
      this.syncing.delete(accountId);
    }
  }

  report(account, error) {
    const text = messageOf(error);
    this.lastError = text;
    console.error("[zalo-bridge]", account?.id ?? "", text);
    if (account?.id) this.broadcast("account", { ...store.getAccount(account.id), online: false, error: text });
  }
}

function messageOf(error) {
  if (!error) return "Lỗi không xác định";
  if (typeof error === "string") return error;
  return error.message || String(error);
}

/** Dịch các lỗi đồng bộ thường gặp của zca-js sang tiếng Việt để hiện trên UI. */
function syncErrorText(text) {
  const value = String(text || "");
  const rules = [
    [/did not answer the sync request/i, "Điện thoại không phản hồi yêu cầu đồng bộ — mở Zalo trên điện thoại rồi thử lại."],
    [/not confirmed on the phone in time/i, "Chưa xác nhận yêu cầu đồng bộ trên điện thoại trong thời gian chờ."],
    [/rejected on the phone/i, "Yêu cầu đồng bộ đã bị từ chối trên điện thoại."],
    [/cancelled on the phone/i, "Đồng bộ đã bị huỷ trên điện thoại."],
    [/phone is busy/i, "Điện thoại đang đồng bộ với thiết bị khác, thử lại sau."],
    [/not enough storage/i, "Điện thoại không đủ dung lượng để đồng bộ."],
    [/logged out/i, "Tài khoản đã đăng xuất trên điện thoại."],
    [/listener is not started|listener not started/i, "Listener Zalo chưa sẵn sàng, thử lại sau vài giây."],
    [/stopped sending sync data/i, "Điện thoại ngừng gửi dữ liệu đồng bộ — giữ Zalo mở và thử lại."],
    [/cipher/i, "Chưa nhận được khoá mã hoá từ Zalo, thử lại sau vài giây."],
    [/cannot decompress zstd|fzstd/i, "Máy chủ thiếu bộ giải nén zstd (fzstd). Chạy npm install trong apps/zalo-bridge hoặc nâng Node lên 22.15+."],
  ];
  for (const [pattern, message] of rules) if (pattern.test(value)) return message;
  return value;
}
