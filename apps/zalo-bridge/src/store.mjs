import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, MAX_MESSAGES_PER_THREAD, SESSION_DIR, STATE_FILE } from "./config.mjs";
import { readJson, uid, writeJson } from "./util.mjs";
import { snippetOf, conversationIdOf } from "./normalize.mjs";

const EMPTY = { accounts: [], conversations: {}, messages: {} };

let state = { ...EMPTY };
let saveTimer = null;

export function initStore() {
  let raw = null;
  try {
    raw = readJson(STATE_FILE, null);
  } catch (err) {
    console.error("[zalo-bridge] Không đọc được state.json, tạo lại từ đầu:", err?.message || err);
    // Sao lưu file hỏng để debug thay vì xoá mất dữ liệu
    try {
      const backup = STATE_FILE + `.corrupt.${Date.now()}.bak`;
      if (fs.existsSync(STATE_FILE)) fs.copyFileSync(STATE_FILE, backup);
    } catch { /* bỏ qua */ }
    raw = null;
  }

  // Nếu raw không phải object hợp lệ (null, string, số...), dùng EMPTY
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    raw = {};
  }

  state = {
    accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
    conversations: raw.conversations && typeof raw.conversations === "object" && !Array.isArray(raw.conversations)
      ? raw.conversations
      : {},
    messages: raw.messages && typeof raw.messages === "object" && !Array.isArray(raw.messages)
      ? raw.messages
      : {},
  };

  // Sửa dữ liệu cũ: tin không có msgId toàn cục từng bị gộp thành id ":0".
  // Lần đồng bộ kế tiếp sẽ nạp lại các tin này với id đúng (cliMsgId / mốc thời gian).
  // Đồng thời dọn các tin "sync" rỗng ruột do bản cũ phân loại sai msgType —
  // chúng chỉ hiện "[Tin nhắn syncN]" và sẽ được đồng bộ lại với nội dung đúng.
  let dirty = false;
  for (const [key, list] of Object.entries(state.messages)) {
    if (!Array.isArray(list)) { delete state.messages[key]; dirty = true; continue; }
    const cleaned = list.filter((m) => {
      if (!m || String(m.id ?? "").endsWith(":0") || m.msgId === "0") return false;
      const isBrokenSync = String(m.rawType ?? "").startsWith("sync:")
        && !m.text
        && (!Array.isArray(m.attachments) || m.attachments.length === 0);
      return !isBrokenSync;
    });
    if (cleaned.length !== list.length) { state.messages[key] = cleaned; dirty = true; }
  }
  // Ghi lại ngay để lần khởi động sau không phải dọn lại (file cũng nhỏ đi nhiều).
  if (dirty) scheduleSave();

  // Đảm bảo mỗi account đều có trạng thái hợp lệ sau khi khôi phục
  state.accounts = state.accounts.map((a) => ({
    ...a,
    status: a.status || "DISCONNECTED",
  }));

  return state;
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeJson(STATE_FILE, state);
  }, 1500);
  saveTimer.unref?.();
}

export function flushStore() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  writeJson(STATE_FILE, state);
}

/* ---------------- accounts ---------------- */

export function getAccounts() {
  return [...state.accounts].sort((a, b) => String(a.name).localeCompare(String(b.name), "vi"));
}

export function getAccount(id) {
  return state.accounts.find((a) => a.id === id) ?? null;
}

export function upsertAccount(account) {
  const next = { ...account, updatedAt: new Date().toISOString() };
  const index = state.accounts.findIndex((a) => a.id === account.id);
  if (index >= 0) state.accounts[index] = { ...state.accounts[index], ...next };
  else state.accounts.push(next);
  scheduleSave();
  return index >= 0 ? state.accounts[index] : next;
}

export function updateAccount(id, patch) {
  const account = getAccount(id);
  if (!account) return null;
  Object.assign(account, patch, { updatedAt: new Date().toISOString() });
  scheduleSave();
  return account;
}

export function removeAccountData(accountId) {
  state.accounts = state.accounts.filter((a) => a.id !== accountId);
  for (const key of Object.keys(state.conversations)) {
    if (state.conversations[key]?.accountId === accountId) delete state.conversations[key];
  }
  for (const key of Object.keys(state.messages)) {
    if (key.startsWith(`${accountId}:`)) delete state.messages[key];
  }
  scheduleSave();
}

/* ---------------- conversations ---------------- */

export function getAllConversations() {
  return Object.values(state.conversations);
}

export function getConversations(accountId) {
  return Object.values(state.conversations)
    .filter((c) => !accountId || c.accountId === accountId)
    .sort((a, b) => Number(b.lastMessageAt ?? 0) - Number(a.lastMessageAt ?? 0) || String(a.name).localeCompare(String(b.name), "vi"));
}

export function getConversation(id) {
  return state.conversations[id] ?? null;
}

export function upsertConversation(input) {
  const id = input.id ?? conversationIdOf(input.accountId, input.threadId);
  const existing = state.conversations[id] ?? {
    id,
    accountId: input.accountId,
    threadId: input.threadId,
    threadType: input.threadType,
    name: input.name || input.threadId,
    avatar: "",
    memberCount: 0,
    lastMessageAt: 0,
    lastPreview: "",
    lastSender: "",
    unread: 0,
    createdAt: new Date().toISOString(),
  };
  const next = {
    ...existing,
    ...input,
    id,
    name: input.name || existing.name,
    avatar: input.avatar ?? existing.avatar,
    unread: input.unread ?? existing.unread,
  };
  state.conversations[id] = next;
  scheduleSave();
  return next;
}

export function touchConversation({ accountId, threadId, threadType, message, name, avatar, memberCount }) {
  const id = conversationIdOf(accountId, threadId);
  const existing = state.conversations[id];
  const preview = snippetOf(message.kind, message.text, message.attachments);
  // Tin cũ nạp bù không được đổi tin xem trước, không đẩy hội thoại lên đầu và không tăng chưa đọc.
  const isNewest = !existing?.lastMessageAt || Number(message.ts) >= Number(existing.lastMessageAt);
  const updated = upsertConversation({
    id,
    accountId,
    threadId,
    threadType,
    name: name || existing?.name || message.senderName || threadId,
    avatar: avatar || existing?.avatar || "",
    memberCount: memberCount ?? existing?.memberCount ?? 0,
    ...(isNewest
      ? {
          lastMessageAt: message.ts,
          lastPreview: message.isSelf ? `Bạn: ${preview}` : preview,
          lastSender: message.senderName,
          unread: message.isSelf ? 0 : Number(existing?.unread ?? 0) + 1,
        }
      : {}),
  });
  return updated;
}

export function markRead(conversationId) {
  const conv = state.conversations[conversationId];
  if (!conv) return null;
  conv.unread = 0;
  scheduleSave();
  return conv;
}

export function incrementUnread(conversationId) {
  const conv = state.conversations[conversationId];
  if (!conv) return null;
  conv.unread = Number(conv.unread ?? 0) + 1;
  scheduleSave();
  return conv;
}

/* ---------------- messages ---------------- */

export function getMessages(conversationId, limit = 100) {
  const list = state.messages[conversationId] ?? [];
  const size = Math.max(1, Math.min(Number(limit) || 100, MAX_MESSAGES_PER_THREAD));
  return list.slice(-size);
}

/** Số tin đang giữ trong bộ đệm của một hội thoại. */
export function countMessages(conversationId) {
  return (state.messages[conversationId] ?? []).length;
}

/** Tin cũ nhất trong bộ đệm — dùng làm mốc xin Zalo gửi bù lịch sử sâu hơn. */
export function oldestMessage(conversationId) {
  return (state.messages[conversationId] ?? [])[0] ?? null;
}

/**
 * Điền tên thật cho tin đã đồng bộ (gói sync không kèm tên người gửi).
 * Chỉ thay các tên tạm "Thành viên xxxx", không đụng tên đã có.
 */
export function applySenderNames(accountId, names) {
  const entries = Object.entries(names ?? {});
  if (entries.length === 0) return 0;
  let changed = 0;
  for (const [conversationId, list] of Object.entries(state.messages)) {
    if (!conversationId.startsWith(`${accountId}:`)) continue;
    for (const message of list) {
      const name = names[message.senderId];
      if (!name || !message.senderName) continue;
      if (message.senderName === "Bạn" || !message.senderName.startsWith("Thành viên ")) continue;
      message.senderName = name;
      changed += 1;
    }
  }
  if (changed) scheduleSave();
  return changed;
}

export function appendMessage(message) {
  const key = message.conversationId;
  const list = state.messages[key] ?? [];
  // Chống trùng: kiểm tra theo id, msgId VÀ cliMsgId
  const isDup = list.some((m) => {
    if (m.id === message.id) return true;
    if (message.msgId && m.msgId === message.msgId) return true;
    if (message.cliMsgId && m.cliMsgId === message.cliMsgId) return true;
    // Cùng timestamp + cùng người gửi + cùng nội dung = rất có thể là trùng
    if (message.text && message.ts && m.ts === message.ts && m.senderId === message.senderId && m.text === message.text) return true;
    return false;
  });
  if (isDup) {
    return list[list.length - 1] ?? message;
  }
  list.push(message);
  if (list.length > MAX_MESSAGES_PER_THREAD) list.splice(0, list.length - MAX_MESSAGES_PER_THREAD);
  list.sort((a, b) => Number(a.ts) - Number(b.ts));
  state.messages[key] = list;
  scheduleSave();
  return message;
}

/**
 * Ghi tin lấy từ nguồn phụ (đồng bộ điện thoại, cloud message), nâng cấp tin cũ
 * nếu trước đây bị lưu thiếu nội dung. Trả `"added" | "updated" | "skipped"`
 * để cầu nối đếm đúng số tin mới.
 */
export function upsertMessage(message) {
  const list = state.messages[message.conversationId] ?? [];
  const index = list.findIndex((m) =>
    m.id === message.id
    || (message.msgId && m.msgId === message.msgId)
    || (message.cliMsgId && m.cliMsgId === message.cliMsgId));
  if (index < 0) {
    appendMessage(message);
    return "added";
  }
  const existing = list[index];
  // Chỉ nâng cấp bản ghi do đồng bộ tạo ra; không đụng tin thật đã đầy đủ.
  if (!String(existing.rawType ?? "").startsWith("sync:")) return "skipped";
  const better = (message.text || "").length > (existing.text || "").length
    || (message.kind !== "unknown" && message.kind !== existing.kind)
    || (message.attachments?.length ?? 0) > (existing.attachments?.length ?? 0)
    || (message.quote?.text?.length ?? 0) > (existing.quote?.text?.length ?? 0);
  if (!better) return "skipped";
  list[index] = { ...existing, ...message, id: existing.id };
  scheduleSave();
  return "updated";
}

export function appendMessages(messages) {
  for (const message of messages) appendMessage(message);
}

/** Kiểm tra tin đã có trong bộ đệm chưa (dùng khi đếm tin mới sau đồng bộ). */
export function hasMessage(conversationId, id, msgId) {
  const list = state.messages[conversationId];
  if (!list) return false;
  return list.some((m) => m.id === id || (msgId && m.msgId === msgId));
}

export function deleteMessage(conversationId, msgId) {
  const list = state.messages[conversationId];
  if (!list) return false;
  const index = list.findIndex((m) => m.msgId === msgId);
  if (index < 0) return false;
  list.splice(index, 1);
  scheduleSave();
  return true;
}

/* ---------------- sessions ---------------- */

function sessionFile(uidValue) {
  return path.join(SESSION_DIR, `${String(uidValue).replace(/[^\w.-]/g, "_")}.json`);
}

export function loadSessions() {
  try {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
    return fs
      .readdirSync(SESSION_DIR)
      .filter((name) => name.endsWith(".json"))
      .map((name) => readJson(path.join(SESSION_DIR, name), null))
      .filter((session) => session && session.uid && Array.isArray(session.cookie) && session.imei && session.userAgent);
  } catch {
    return [];
  }
}

export function saveSession(session) {
  const record = {
    ...session,
    uid: String(session.uid),
    savedAt: new Date().toISOString(),
  };
  writeJson(sessionFile(record.uid), record);
  chmodPrivate(sessionFile(record.uid));
  return record;
}

export function removeSession(uidValue) {
  try {
    fs.rmSync(sessionFile(uidValue), { force: true });
  } catch {
    /* bỏ qua */
  }
}

function chmodPrivate(file) {
  try { fs.chmodSync(file, 0o600); } catch { /* Windows không hỗ trợ đầy đủ */ }
}

export function storageSize() {
  try {
    return fs.statSync(STATE_FILE).size;
  } catch {
    return 0;
  }
}

export function newId(prefix) {
  return uid(prefix);
}

export { DATA_DIR };