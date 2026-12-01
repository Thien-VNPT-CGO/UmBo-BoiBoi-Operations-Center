import { clampText, toIso } from "./util.mjs";

export const IMAGE_TYPES = new Set(["chat.photo", "chat.gif", "chat.album"]);
export const VIDEO_TYPES = new Set(["chat.video.msg", "chat.video"]);
export const STICKER_TYPES = new Set(["chat.sticker"]);
export const VOICE_TYPES = new Set(["chat.voice", "chat.audio"]);
export const FILE_TYPES = new Set(["chat.file", "share.file"]);
export const LINK_TYPES = new Set(["chat.link", "chat.recommended"]);
export const CARD_TYPES = new Set(["chat.card", "chat.ecard", "chat.bankcard", "chat.transfer"]);
export const LOCATION_TYPES = new Set(["chat.location.new", "chat.location"]);
export const POLL_TYPES = new Set(["chat.poll", "group.poll"]);
export const DOODLE_TYPES = new Set(["chat.doodle"]);
export const SYSTEM_TYPES = new Set(["chat.system", "group.system", "chat.reminder", "chat.auto-reply"]);

/** Số `msgType` trong gói đồng bộ (syncMessages) → tên loại của Zalo Web. */
const SYNC_KIND = {
  1: "text",
  31: "voice",
  32: "image",
  36: "sticker",
  37: "doodle",
  38: "link",
  43: "location",
  44: "video",
  46: "file",
  49: "image",
};

export function conversationIdOf(accountId, threadId) {
  return `${accountId}:${threadId}`;
}

export function kindOf(msgType) {
  if (!msgType) return "unknown";
  if (msgType === "webchat" || msgType === "chat.rtf" || msgType === "chat.text") return "text";
  if (IMAGE_TYPES.has(msgType)) return "image";
  if (VIDEO_TYPES.has(msgType)) return "video";
  if (STICKER_TYPES.has(msgType)) return "sticker";
  if (VOICE_TYPES.has(msgType)) return "voice";
  if (FILE_TYPES.has(msgType)) return "file";
  if (LINK_TYPES.has(msgType)) return "link";
  if (CARD_TYPES.has(msgType)) return "card";
  if (LOCATION_TYPES.has(msgType)) return "location";
  if (POLL_TYPES.has(msgType)) return "poll";
  if (DOODLE_TYPES.has(msgType)) return "doodle";
  if (SYSTEM_TYPES.has(msgType)) return "system";
  return "unknown";
}

function str(value) {
  return typeof value === "string" ? value : "";
}

/**
 * zca-js dùng `msgId = "0"` khi điện thoại không có id toàn cục; khi đó phải
 * dùng `cliMsgId` (hoặc mốc thời gian + người gửi) để không gộp nhầm nhiều tin.
 */
function messageIdOf(msgId, cliMsgId, ts, senderId) {
  const global = str(msgId);
  if (global && global !== "0") return global;
  const local = str(cliMsgId);
  if (local) return local;
  return `${Number(ts) || 0}-${senderId || "unknown"}`;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** Rút gọn nội dung để hiện ở danh sách hội thoại. */
export function snippetOf(kind, text, attachments = []) {
  if (kind === "text" && text) return clampText(text.replace(/\s+/g, " "), 120);
  if (kind === "image") return "[Hình ảnh]";
  if (kind === "video") return "[Video]";
  if (kind === "voice") return "[Tin nhắn thoại]";
  if (kind === "sticker") return "[Nhãn dán]";
  if (kind === "file") return attachments[0]?.title ? `[Tệp] ${attachments[0].title}` : "[Tệp đính kèm]";
  if (kind === "link") return attachments[0]?.title ? `[Liên kết] ${attachments[0].title}` : "[Liên kết]";
  if (kind === "card") return "[Danh thiếp]";
  if (kind === "location") return "[Vị trí]";
  if (kind === "poll") return "[Bình chọn]";
  if (kind === "doodle") return "[Hình vẽ tay]";
  if (kind === "system") return text ? clampText(text, 120) : "[Thông báo hệ thống]";
  return text ? clampText(text, 120) : "[Tin nhắn]";
}

function attachmentsOf(kind, content) {
  if (!content || typeof content !== "object") return [];

  const url = str(content.href || content.normalUrl || content.oriUrl || content.hdUrl);
  const thumb = str(content.thumb || content.thumbUrl || content.thumbnail);

  switch (kind) {
    case "image":
      return [{
        kind: "image",
        url: url || thumb || undefined,
        thumb: thumb || url || undefined,
        width: num(content.width),
        height: num(content.height),
        title: str(content.title) || undefined,
      }];
    case "video":
      return [{
        kind: "video",
        url: url || undefined,
        thumb: thumb || undefined,
        title: str(content.title) || undefined,
        durationMs: num(content.duration),
      }];
    case "voice":
      return [{
        kind: "voice",
        url: url || undefined,
        durationMs: num(content.duration),
      }];
    case "file":
      return [{
        kind: "file",
        url: url || undefined,
        title: str(content.fileName || content.title) || undefined,
        size: num(content.totalSize || content.size),
        mime: str(content.mime) || undefined,
      }];
    case "link":
      return [{
        kind: "link",
        url: str(content.href || content.src) || undefined,
        thumb: thumb || undefined,
        title: str(content.title) || undefined,
        description: str(content.description) || undefined,
      }];
    case "card":
      return [{
        kind: "card",
        title: str(content.title || content.displayName) || undefined,
        thumb: thumb || undefined,
        description: str(content.description || content.phone) || undefined,
      }];
    case "location":
      return [{
        kind: "location",
        title: str(content.title || content.address) || undefined,
        description: str(content.description) || undefined,
        lat: num(content.lat),
        lng: num(content.lng),
      }];
    case "sticker":
      return [{
        kind: "sticker",
        title: str(content.id) ? `Nhãn dán #${content.id}` : "Nhãn dán",
        thumb: str(content.uri || content.thumb) || undefined,
      }];
    case "doodle":
      return [{ kind: "doodle", url: url || undefined, thumb: thumb || undefined }];
    default:
      return [];
  }
}

function quoteOf(quote) {
  if (!quote || typeof quote !== "object") return null;
  const text = str(quote.msg);
  const attach = str(quote.attach);
  return {
    msgId: str(quote.msgId) || undefined,
    senderId: str(quote.ownerId) || undefined,
    senderName: str(quote.fromD) || undefined,
    text: clampText(text || attach || "[Tin nhắn]", 240),
    kind: kindOf(str(quote.msgType)),
  };
}

/**
 * Chuyển một `UserMessage | GroupMessage` của zca-js thành hợp đồng dùng chung.
 */
export function normalizeMessage({ account, threadId, threadType, raw, isSelf, conversation, threadName }) {
  const data = raw?.data ?? raw ?? {};
  const msgType = str(data.msgType) || "webchat";
  const kind = kindOf(msgType);
  const content = data.content;
  const isText = kind === "text";
  const text = isText
    ? (typeof content === "string" ? content : str(content?.msg ?? content?.title ?? ""))
    : (typeof content === "string" && content && content.length < 400 ? content : "");
  const attachments = attachmentsOf(kind, content);
  const conversationId = conversationIdOf(account.id, threadId);
  const senderId = str(data.uidFrom) || (isSelf ? account.uid : "");
  const derivedThreadName = threadName || conversation?.name || str(data.dName) || threadId;
  const msgId = str(data.msgId);
  const cliMsgId = str(data.cliMsgId);

  return {
    id: `${conversationId}:${messageIdOf(msgId, cliMsgId, data.ts, senderId)}`,
    conversationId,
    accountId: account.id,
    threadId,
    threadType,
    msgId: msgId && msgId !== "0" ? msgId : "",
    cliMsgId,
    at: toIso(data.ts),
    ts: Number(data.ts) || Date.now(),
    kind,
    text: clampText(text, 8000),
    attachments,
    senderId,
    senderName: isSelf ? "Bạn" : (str(data.dName) || (threadType === "user" ? derivedThreadName : `Thành viên ${senderId.slice(-4)}`)),
    isSelf: Boolean(isSelf),
    quote: quoteOf(data.quote),
    rawType: msgType,
  };
}

/**
 * Chuyển tin nhắn lấy từ gói "đồng bộ từ điện thoại" (syncMessages).
 * Gói này dùng `msgType` dạng số và `content` là chuỗi JSON cho tệp/ảnh.
 */
export function normalizeSyncedMessage({ account, threadId, threadType, raw, conversation, threadName }) {
  const kind = SYNC_KIND[Number(raw?.msgType)] ?? "unknown";
  let content = raw?.content ?? "";
  let parsed = null;
  if (typeof content === "string" && content.trim().startsWith("{")) {
    try { parsed = JSON.parse(content); } catch { parsed = null; }
  }
  const text = kind === "text" ? String(content ?? "") : "";
  const attachments = parsed ? attachmentsOf(kind, parsed) : [];
  const conversationId = conversationIdOf(account.id, threadId);
  const senderId = str(raw?.uidFrom) || (raw?.uidFrom === account.uid ? account.uid : "");
  const isSelf = senderId === account.uid;
  const derivedThreadName = threadName || conversation?.name || threadId;
  const msgId = str(raw?.msgId);
  const cliMsgId = str(raw?.cliMsgId);

  return {
    id: `${conversationId}:${messageIdOf(msgId, cliMsgId, raw?.ts, senderId)}`,
    conversationId,
    accountId: account.id,
    threadId,
    threadType,
    msgId: msgId && msgId !== "0" ? msgId : "",
    cliMsgId,
    at: toIso(raw?.ts),
    ts: Number(raw?.ts) || Date.now(),
    kind,
    text: clampText(text, 8000),
    attachments,
    senderId,
    senderName: isSelf ? "Bạn" : (threadType === "user" ? derivedThreadName : `Thành viên ${senderId.slice(-4)}`),
    isSelf,
    quote: raw?.meta?.quote
      ? { msgId: str(raw.meta.quote.msgId) || undefined, senderId: str(raw.meta.quote.ownerId) || undefined, text: "[Tin nhắn trích dẫn]", kind: "unknown" }
      : null,
    rawType: `sync:${raw?.msgType ?? ""}`,
  };
}
