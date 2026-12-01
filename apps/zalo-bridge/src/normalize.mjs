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

/** Các khoá thường gặp trong JSON nội dung của gói đồng bộ/cloud. */
const SYNC_KIND_HINT = [
  [/photo|image|picture|album|gif/, "image"],
  [/video/, "video"],
  [/sticker/, "sticker"],
  [/voice|audio/, "voice"],
  [/file|document/, "file"],
  [/link|recommend/, "link"],
  [/location|geo/, "location"],
  [/doodle|draw/, "doodle"],
  [/card|contact/, "card"],
];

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
  if (typeof value === "string") return value;
  // Zalo trả id/bội số dạng số trong một số gói (quote.globalMsgId, cliMsgType...).
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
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
    msgId: str(quote.msgId || quote.globalMsgId) || undefined,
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
 * Gói này dùng `msgType` dạng số nội bộ của Zalo (không cùng bảng với Zalo Web)
 * và `content` là chuỗi thuần hoặc JSON cho tệp/ảnh. Vì vậy phải suy luận loại
 * từ chính nội dung thay vì tin tuyệt đối vào con số.
 */
export function normalizeSyncedMessage({ account, threadId, threadType, raw, conversation, threadName, senderNames }) {
  const rawText = typeof raw?.content === "string" ? raw.content : "";
  const trimmed = rawText.trim();
  let parsed = null;
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try { parsed = JSON.parse(trimmed); } catch { parsed = null; }
  }

  const attach = Array.isArray(raw?.meta?.attachs) ? raw.meta.attachs[0] : null;
  // Ảnh album trả về mảng: lấy phần tử đầu để suy loại, vẫn giữ đủ đính kèm.
  const body = Array.isArray(parsed) ? (parsed[0] ?? null) : parsed;
  const kind = syncedKindOf(raw, body, attach);
  const attachments = Array.isArray(parsed) && kind === "image"
    ? parsed.map((item) => attachmentsOf("image", item)[0]).filter(Boolean)
    : syncedAttachmentsOf(kind, body, attach);
  let contentText = parsed ? "" : rawText;
  // Nội dung JSON không có tệp đính kèm: có thể là văn bản/trích dẫn dạng rich text.
  if (body && attachments.length === 0) {
    contentText = str(body.msg) || str(body.title) || str(body.text) || str(body.description) || "";
  }
  const conversationId = conversationIdOf(account.id, threadId);
  const senderId = str(raw?.uidFrom) || (raw?.uidFrom === account.uid ? account.uid : "");
  const isSelf = senderId === account.uid;
  const derivedThreadName = threadName || conversation?.name || threadId;
  const msgId = str(raw?.msgId);
  const cliMsgId = str(raw?.cliMsgId);
  const knownName = senderNames?.[senderId];
  const quote = raw?.meta?.quote;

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
    text: clampText(contentText, 8000),
    attachments,
    senderId,
    senderName: isSelf
      ? "Bạn"
      : (knownName || (threadType === "user" ? derivedThreadName : `Thành viên ${String(senderId).slice(-4)}`)),
    isSelf,
    quote: quote
      ? {
        msgId: str(quote.globalMsgId ?? quote.msgId) || undefined,
        senderId: str(quote.ownerId) || undefined,
        senderName: str(quote.fromD) || undefined,
        text: clampText(str(quote.msg) || str(quote.attach) || "[Tin nhắn]", 240),
        kind: "text",
      }
      : null,
    rawType: `sync:${raw?.msgType ?? ""}`,
  };
}

/**
 * Loại tin từ gói đồng bộ: gói này dùng `msgType` dạng số nội bộ, không cùng
 * bảng với Zalo Web (cùng một số có thể là văn bản hoặc ảnh tuỳ phiên bản),
 * nên chỉ suy loại từ chính nội dung/meta. Không nhận ra thì coi là văn bản —
 * đó chính là lỗi trước đây khiến tin đồng bộ bị bỏ trắng ("[Tin nhắn sync4]").
 */
function syncedKindOf(raw, parsed, attach) {
  const hint = `${str(attach?.type)} ${str(attach?.action)} ${str(attach?.extInfo)} ${str(parsed?.type)} ${str(parsed?.action)}`.toLowerCase();
  for (const [pattern, kind] of SYNC_KIND_HINT) {
    if (pattern.test(hint)) return kind;
  }

  if (parsed) {
    const href = str(parsed.href || parsed.normalUrl || parsed.oriUrl || parsed.hdUrl || parsed.src);
    const thumb = str(parsed.thumb || parsed.thumbUrl || parsed.thumbnail);
    if (parsed.id && parsed.catId) return "sticker";
    if (href && /\.(mp4|mov|webm|m4v)(\?|$)/i.test(href)) return "video";
    if (href && /\.(jpe?g|png|gif|webp|bmp|heic)(\?|$)/i.test(href)) return "image";
    if (href && thumb) return "image";
    if (parsed.totalSize || parsed.size || parsed.fileName) return "file";
    if (href) return "link";
    if (thumb) return "image";
    if (parsed.lat || parsed.lng) return "location";
  }

  if (attach && (attach.href || attach.thumb)) {
    const href = str(attach.href);
    if (/\.(mp4|mov|webm|m4v)(\?|$)/i.test(href)) return "video";
    if (/\.(jpe?g|png|gif|webp|bmp|heic)(\?|$)/i.test(href)) return "image";
    if (attach.title) return "link";
    if (attach.thumb) return "image";
  }

  // Luôn có nội dung chữ: đây là tin văn bản (kể cả khi số msgType lạ).
  if (str(raw?.content).trim()) return "text";
  return "text";
}

function syncedAttachmentsOf(kind, parsed, attach) {
  if (parsed) {
    const list = attachmentsOf(kind, parsed);
    if (list.length) return list;
  }
  if (!attach || (kind === "text" && !attach.href && !attach.thumb)) return [];
  return [{
    kind: kind === "text" ? "file" : kind,
    url: str(attach.href) || undefined,
    thumb: str(attach.thumb) || undefined,
    title: str(attach.title) || undefined,
    description: str(attach.description) || undefined,
  }];
}
