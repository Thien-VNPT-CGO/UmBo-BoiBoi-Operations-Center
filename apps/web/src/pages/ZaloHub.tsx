import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Clock, Copy, Download,
  ExternalLink, FileText, History, Image as ImageIcon, Inbox, Info, Link2, Loader2, LogOut, MapPin, MessageCircleMore,
  Mic, MoreHorizontal, Network, Pencil, Phone, Plus, QrCode, Radio, RefreshCw, Reply, Search, Send, ShieldAlert, ShieldCheck, Smartphone,
  Smile, Sticker, Trash2, UserCheck, Users, Video, Wifi, WifiOff, X,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, CardHeader, ConfirmDialog, EmptyState, Modal, Tabs, ToneChip, Toggle } from "../components/ui";
import { useApp } from "../store/AppStore";
import { cn, fmtTime, initials, timeAgo } from "../lib/utils";
import {
  bridgeAccounts, bridgeBackfill, bridgeCancelLogin, bridgeConversations, bridgeHealth, bridgeLoginState, bridgeLogout,
  bridgeMarkRead, bridgeMessages, bridgeRecall, bridgeReconnect, bridgeRefresh, bridgeSend, bridgeSendAttachment,
  bridgeSetProxy, bridgeStartLogin, bridgeSyncHistory, bridgeTestProxy,
  bridgeTyping, bridgeEvents, bridgeStateFromError, storeBridgeUrl, storeBridgeToken,
  type ZaloLoginState, type ZaloProxyTestResult,
} from "../lib/zaloBridge";
import { authApi } from "../lib/authApi";
import type {
  ZaloAccount, ZaloAccountStatus, ZaloAttachment, ZaloConversation, ZaloMessage, ZaloPinnedMessage,
  ZaloProxyInput, ZaloProxySummary, ZaloReaction, ZaloShift, ZaloSyncEvent, ZaloMessageStatus,
} from "../lib/types";
import { EmojiPicker, MessageReactions, TypingIndicator, ChatToolbar, ImageViewer, type ImageViewerItem } from "../components/chat";

/* ------------------------------------------------------------------ */
/*  Hằng số & tiện ích                                                 */
/* ------------------------------------------------------------------ */

type Tab = "inbox" | "channels" | "team" | "bridge";

const ACCOUNT_STATUS: Record<ZaloAccountStatus, { label: string; tone: string }> = {
  CONNECTED: { label: "Đang hoạt động", tone: "ok" },
  CONNECTING: { label: "Đang kết nối", tone: "warn" },
  DEGRADED: { label: "Mất kết nối", tone: "warn" },
  EXPIRED: { label: "Phiên hết hạn", tone: "danger" },
  DISCONNECTED: { label: "Chưa kết nối", tone: "slate" },
};

const WEEKDAYS = [
  { value: 1, label: "T2" }, { value: 2, label: "T3" }, { value: 3, label: "T4" },
  { value: 4, label: "T5" }, { value: 5, label: "T6" }, { value: 6, label: "T7" },
  { value: 7, label: "CN" },
];

const TERMINAL_LOGIN = new Set(["CONNECTED", "DECLINED", "CANCELLED", "ERROR", "EXPIRED"]);

/** Bộ lọc nhanh trong danh sách hội thoại (kiểu Zalo Web). */
const CONV_FILTER_TABS: { id: "all" | "unread" | "assigned"; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "unread", label: "Chưa đọc" },
  { id: "assigned", label: "Phân công" },
];

/** Số tin tối đa tải mỗi lần xem (bộ đệm cầu nối giữ tối đa 5000 tin/hội thoại). */
const MESSAGE_PAGE = 150;
const MAX_VIEW_MESSAGES = 5000;

interface StaffOption {
  id: string;
  name: string;
  role: string;
}

/** Cụm ảnh liên tiếp được gom lại để hiển thị gọn như album Zalo. */
interface ImageAlbum {
  leadId: string;
  images: ZaloAttachment[];
  time: number;
  /** Số tin nhắn ảnh trong cụm (mỗi tin thường là một ảnh). */
  messageCount: number;
}

function formatBytes(size?: number) {
  if (!size || size <= 0) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(ts: number) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (dayKey(ts) === dayKey(today.getTime())) return "Hôm nay";
  if (dayKey(ts) === dayKey(yesterday.getTime())) return "Hôm qua";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function lastSeen(ts: number) {
  if (!ts) return "Chưa có tin nhắn";
  return timeAgo(new Date(ts).toISOString());
}

/** Ca làm đang bao phủ thời điểm hiện tại của một nhân viên trên một kênh. */
function shiftNowFor(shifts: ZaloShift[], staffId: string, accountId: string) {
  const now = new Date();
  const weekday = now.getDay() === 0 ? 7 : now.getDay();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toMinutes = (value: string) => {
    const [h, m] = value.split(":").map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  return shifts.find((shift) => {
    if (!shift.active || shift.staffId !== staffId) return false;
    if (shift.accountIds.length > 0 && !shift.accountIds.includes(accountId)) return false;
    const start = toMinutes(shift.start);
    // "00:00" ở giờ kết thúc nghĩa là hết ngày (24:00), không phải 0 phút.
    const end = toMinutes(shift.end) || 1440;
    if (start < end) {
      return shift.weekdays.includes(weekday) && minutes >= start && minutes < end;
    }
    // Ca qua đêm: phần trước 00:00 thuộc ngày bắt đầu, phần sau 00:00 thuộc ngày hôm trước.
    const startWeekday = minutes >= start ? weekday : (weekday === 1 ? 7 : weekday - 1);
    return shift.weekdays.includes(startWeekday) && (minutes >= start || minutes < end);
  }) ?? null;
}

/* ------------------------------------------------------------------ */
/*  Trang chính                                                        */
/* ------------------------------------------------------------------ */

export default function ZaloHub() {
  const {
    state, dispatch, currentUser, can, requirePermission, addToast,
    zaloAssign, zaloUnassign, zaloSaveShift, zaloDeleteShift, zaloSetBridgeUrl,
  } = useApp();

  const bridgeUrl = state.zaloBridge.baseUrl;
  const [tab, setTab] = useState<Tab>("inbox");
  const [search, setSearch] = useState("");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  /** Bộ lọc nhanh kiểu Zalo Web: tất cả / chưa đọc / được phân công. */
  const [convFilter, setConvFilter] = useState<"all" | "unread" | "assigned">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Điện thoại/máy tính bảng nhỏ: hộp thư và khung chat là hai màn hình riêng như Zalo app. */
  const isMobile = useIsMobile();
  /** Dưới 1280px chưa đủ chỗ cho cột thông tin → mở thành màn hình riêng. */
  const isCompactLayout = useIsMobile(1279);
  /** Vùng hộp thư, dùng để đo phần màn hình còn lại trên điện thoại. */
  const appRef = useRef<HTMLDivElement | null>(null);

  /**
   * Điện thoại: hộp thư chiếm đúng phần màn hình còn lại (chiều cao thanh trên,
   * tiêu đề trang, thẻ cảnh báo… thay đổi tuỳ tài khoản) thay vì trừ một con số cố định.
   */
  useEffect(() => {
    if (!isMobile) {
      document.documentElement.style.removeProperty("--zw-mobile-h");
      return;
    }
    let last = 0;
    const measure = () => {
      const el = appRef.current;
      if (!el) return;
      const docTop = el.getBoundingClientRect().top + window.scrollY;
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      const next = Math.max(320, Math.round(viewport - docTop - 10));
      if (Math.abs(next - last) < 2) return;
      last = next;
      document.documentElement.style.setProperty("--zw-mobile-h", `${next}px`);
    };
    measure();
    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 400);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(document.body);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      observer?.disconnect();
      document.documentElement.style.removeProperty("--zw-mobile-h");
    };
  }, [isMobile, tab]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  /** Tác động trên từng tin nhắn (máy khách, sẽ gộp với dữ liệu cầu nối sau khi có API). */
  const [reactionsByMessage, setReactionsByMessage] = useState<Record<string, ZaloReaction[]>>({});
  /** ID nhân viên đang nhập tin (không bao gồm chính mình). */
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  /** Ai đã xem từng tin nhắn (máy khách). */
  const [seenBy, setSeenBy] = useState<Record<string, string[]>>({});
  /** Tin nhắn đang được chọn để trả lời trích dẫn. */
  const [replyTo, setReplyTo] = useState<ZaloMessage | null>(null);
  /** Menu chuột phải trên một tin nhắn. */
  const [contextMenu, setContextMenu] = useState<{ message: ZaloMessage; x: number; y: number } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  /** Ảnh đang xem toàn màn hình (index trong danh sách ảnh của hội thoại). */
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  /** Tin nhắn đã ghim theo hội thoại (lưu trên máy như Zalo Web). */
  const [pinnedBy, setPinnedBy] = useState<Record<string, string>>({});
  /** Ô tìm kiếm trong hội thoại đang mở. */
  const [convSearchOpen, setConvSearchOpen] = useState(false);
  const [convSearch, setConvSearch] = useState("");
  const [searchHit, setSearchHit] = useState(0);
  /** Ẩn/hiện cột thông tin hội thoại bên phải. */
  const [showInfo, setShowInfo] = useState(true);
  /** Tin nhắn đã xoá khỏi máy (không ảnh hưởng Zalo). */
  const [hiddenIds, setHiddenIds] = useState<Record<string, true>>({});
  /** Đang kéo sâu lịch sử cũ của hội thoại đang mở. */
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [backfillNote, setBackfillNote] = useState("");
  /** Ô chọn tệp ẩn của nút “Đính kèm”. */
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  /** Ô soạn tin, tự giãn theo nội dung như Zalo. */
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(132, el.scrollHeight)}px`;
  }, [draft, selectedId]);
  const [qrOpen, setQrOpen] = useState(false);
  /** Kênh đang mở hộp thoại cấu hình proxy tĩnh. */
  const [proxyAccount, setProxyAccount] = useState<ZaloAccount | null>(null);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ZaloShift | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "logout" | "sync"; accountId: string } | null>(null);
  const [syncDays, setSyncDays] = useState(90);
  const [confirmBusy, setConfirmBusy] = useState(false);
  /** Tăng sau mỗi lần đồng bộ xong để tải lại tin của hội thoại đang mở. */
  const [syncTick, setSyncTick] = useState(0);
  /** Số tin đang tải cho hội thoại đang mở (bấm “Tải thêm tin cũ” để tăng). */
  const [msgView, setMsgView] = useState<{ id: string; limit: number }>({ id: "", limit: MESSAGE_PAGE });
  const [olderBusy, setOlderBusy] = useState(false);
  /** Chiều cao khung chat trước khi chèn tin cũ, để giữ nguyên vị trí cuộn. */
  const pendingPrepend = useRef<number | null>(null);
  /** Hội thoại đã từng được yêu cầu tải tin cũ tự động (tránh gọi lặp). */
  const olderAutoRequested = useRef<Set<string>>(new Set());
  /** Biến môi trường: bật tự động kéo tin cũ khi mở hội thoại chưa có dữ liệu. */
  const AUTO_OLDER_ON_OPEN = true;

  const canViewAll = can("zalo.inbox.viewAll");
  const canReply = can("zalo.inbox.reply");
  const canConnect = can("zalo.accounts.connect");
  const canManageChannels = can("zalo.channels.manage");
  const canManageShifts = can("zalo.shifts.manage");
  const canAssign = can("zalo.inbox.assign") || canManageChannels;

  const staffOptions: StaffOption[] = useMemo(
    () => state.users
      .filter((u) => u.status === "ACTIVE")
      .map((u) => ({ id: u.id, name: u.name, role: u.role }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi")),
    [state.users],
  );
  /** Ca làm chỉ dành cho nhân viên có vai trò “Nhân viên chat Zalo”. */
  const zaloChatStaff = useMemo(
    () => staffOptions.filter((s) => s.role.includes("Nhân viên chat Zalo")),
    [staffOptions],
  );
  const zaloChatStaffIds = useMemo(
    () => new Set(zaloChatStaff.map((s) => s.id)),
    [zaloChatStaff],
  );
  /** Bỏ qua ca cũ (nếu có) của nhân viên không phải chat Zalo. */
  const zaloShifts = useMemo(
    () => state.zaloShifts.filter((s) => zaloChatStaffIds.has(s.staffId)),
    [state.zaloShifts, zaloChatStaffIds],
  );

  /**
   * Phạm vi kênh của nhân viên chat theo ca làm.
   * - Chưa xếp ca nào: hiểu là làm việc trên mọi kênh (tài khoản mới chưa cấu hình
   *   ca vẫn phải thấy tin nhắn, thay vì hộp thư trống).
   * - Có ca: chỉ các kênh trong ca (ca không chọn kênh = mọi kênh).
   */
  const myShiftScope = useMemo(() => {
    const accountIds = new Set<string>();
    let hasShift = false;
    let allChannels = false;
    for (const shift of zaloShifts) {
      if (!shift.active || shift.staffId !== currentUser.id) continue;
      hasShift = true;
      if (shift.accountIds.length === 0) allChannels = true;
      else for (const id of shift.accountIds) accountIds.add(id);
    }
    return { hasShift, allChannels, accountIds };
  }, [zaloShifts, currentUser.id]);

  /** Chỉ mở modal ca làm khi đã có nhân viên chat Zalo để xếp ca. */
  const openShiftEditor = (shift: ZaloShift | null) => {
    if (zaloChatStaff.length === 0) {
      addToast({
        title: "Chưa có nhân viên chat Zalo",
        body: "Vào M10 · IAM gán vai trò “Nhân viên chat Zalo” trước khi xếp ca. Các vai trò khác không có ca làm.",
        severity: "P2",
        route: "/zalo-hub",
      });
      return;
    }
    setEditingShift(shift);
    setShiftOpen(true);
  };
  const userNamesMap = useMemo(
    () => Object.fromEntries(staffOptions.map((s) => [s.id, s.name])),
    [staffOptions],
  );

  /* ---------------- nạp dữ liệu từ cầu nối ---------------- */

  const reload = useCallback(async () => {
    try {
      const health = await bridgeHealth(bridgeUrl);
      dispatch({
        type: "ZALO_BRIDGE",
        patch: {
          status: "online",
          version: health.bridge.version,
          accounts: health.bridge.accounts,
          listening: health.bridge.listening,
          lastSeenAt: new Date().toISOString(),
          error: undefined,
        },
      });
      const [accounts, conversations] = await Promise.all([
        bridgeAccounts(bridgeUrl),
        bridgeConversations(undefined, bridgeUrl),
      ]);
      dispatch({ type: "ZALO_SET_ACCOUNTS", accounts: Array.isArray(accounts.accounts) ? accounts.accounts : [] });
      dispatch({ type: "ZALO_SET_CONVERSATIONS", conversations: conversations.conversations });
    } catch (error) {
      dispatch({ type: "ZALO_BRIDGE", patch: bridgeStateFromError(error, bridgeUrl) });
    }
  }, [bridgeUrl, dispatch]);

  useEffect(() => {
    void reload();
    const timer = window.setInterval(() => { void reload(); }, 20_000);
    return () => window.clearInterval(timer);
  }, [reload]);

  /**
   * Cầu nối dùng chung: máy chủ trả địa chỉ cùng nguồn (`/zalo-bridge`) và token
   * cho phiên đã đăng nhập có quyền xem M32. Nhờ vậy Quản lý kênh Zalo (và mọi
   * máy khác) dùng đúng cầu nối trên VPS thay vì 127.0.0.1 của riêng admin.
   * Nếu máy chủ chưa cấu hình, giữ nguyên cầu nối cục bộ.
   */
  const appliedSharedBridge = useRef(false);
  useEffect(() => {
    if (appliedSharedBridge.current) return;
    appliedSharedBridge.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const config = await authApi.bridgeConfig();
        if (cancelled || !config.baseUrl) return;
        storeBridgeUrl(config.baseUrl);
        storeBridgeToken(config.token ?? "");
        if (config.baseUrl !== bridgeUrl) {
          dispatch({
            type: "ZALO_BRIDGE",
            patch: { baseUrl: config.baseUrl, status: "unknown", error: undefined },
          });
        } else {
          // Token vừa được cấp/thay đổi: thử lại ngay với cấu hình mới.
          void reload();
        }
      } catch {
        /* Máy chủ chưa cấu hình cầu nối dùng chung — giữ cầu nối cục bộ. */
      }
    })();
    return () => { cancelled = true; };
  }, [bridgeUrl, dispatch, reload]);

  useEffect(() => bridgeEvents({
    onHello: ({ bridge }) => dispatch({
      type: "ZALO_BRIDGE",
      patch: {
        status: "online",
        version: bridge.version,
        accounts: bridge.accounts,
        listening: bridge.listening,
        lastSeenAt: new Date().toISOString(),
        error: undefined,
      },
    }),
    onAccount: (account) => dispatch({ type: "ZALO_UPSERT_ACCOUNT", account }),
    onAccountRemoved: ({ accountId }) => dispatch({ type: "ZALO_REMOVE_ACCOUNT", accountId }),
    onConversations: ({ conversations }) => dispatch({ type: "ZALO_SET_CONVERSATIONS", conversations }),
    onConversation: (conversation) => dispatch({ type: "ZALO_UPSERT_CONVERSATION", conversation }),
    onMessage: ({ message, conversation }) => {
      dispatch({ type: "ZALO_UPSERT_CONVERSATION", conversation });
      dispatch({ type: "ZALO_PUSH_MESSAGE", message });
    },
    onMessageRemoved: ({ conversationId, msgId }) => {
      dispatch({ type: "ZALO_REMOVE_MESSAGE", conversationId, msgId });
    },
    onSync: (event) => {
      dispatch({ type: "ZALO_SYNC", event });
      if (event.phase === "done") setSyncTick((n) => n + 1);
    },
  }, bridgeUrl), [bridgeUrl, dispatch]);

  /* ---------------- lọc hội thoại ---------------- */

  const conversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    return state.zaloConversations
      .filter((c) => {
        if (accountFilter !== "all" && c.accountId !== accountFilter) return false;
        if (!canViewAll) {
          const assignment = state.zaloAssignments[c.id];
          // Hội thoại đã giao cho nhân viên khác thì không hiện.
          if (assignment && assignment.staffId !== currentUser.id) return false;
          // Chưa phân công: chỉ hiện trong phạm vi kênh của ca làm; chưa xếp ca
          // thì xem được mọi kênh để không bị hộp thư trống.
          const inScope = !myShiftScope.hasShift
            || myShiftScope.allChannels
            || myShiftScope.accountIds.has(c.accountId);
          if (!assignment && !inScope) return false;
        }
        if (!query) return true;
        return (
          c.name.toLowerCase().includes(query) ||
          c.lastPreview.toLowerCase().includes(query) ||
          c.threadId.includes(query)
        );
      })
      .sort((a, b) => Number(b.lastMessageAt ?? 0) - Number(a.lastMessageAt ?? 0));
  }, [state.zaloConversations, state.zaloAssignments, accountFilter, canViewAll, currentUser.id, search, myShiftScope]);

  /** Danh sách hiển thị sau bộ lọc nhanh (Chưa đọc / Được phân công). */
  const visibleConversations = useMemo(() => {
    if (convFilter === "unread") return conversations.filter((c) => Number(c.unread ?? 0) > 0);
    if (convFilter === "assigned") return conversations.filter((c) => Boolean(state.zaloAssignments[c.id]));
    return conversations;
  }, [conversations, convFilter, state.zaloAssignments]);

  const selected = useMemo(
    () => state.zaloConversations.find((c) => c.id === selectedId) ?? null,
    [state.zaloConversations, selectedId],
  );

  useEffect(() => {
    if (visibleConversations.length === 0) {
      if (selectedId && !state.zaloConversations.some((c) => c.id === selectedId)) setSelectedId(null);
      return;
    }
    if (!selectedId) {
      // Trên điện thoại luôn mở danh sách khách trước, nhân viên tự chọn người cần chat.
      if (!isMobile) setSelectedId(visibleConversations[0].id);
      return;
    }
    if (!visibleConversations.some((c) => c.id === selectedId)) {
      setSelectedId(isMobile ? null : visibleConversations[0].id);
    }
  }, [visibleConversations, selectedId, state.zaloConversations, isMobile]);

  /** Mở khách khác trên điện thoại: đóng bảng thông tin để chat chiếm trọn màn hình. */
  useEffect(() => {
    if (isCompactLayout) setShowInfo(false);
  }, [selectedId, isCompactLayout]);

  /** Khoá cuộn trang nền khi màn hình chat đang phủ toàn bộ điện thoại. */
  useEffect(() => {
    if (!isMobile || !selectedId) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [isMobile, selectedId]);

  const messages = selected
    ? (state.zaloMessages[selected.id] ?? []).filter((message) => !hiddenIds[message.id])
    : [];
  const msgLimit = selected && msgView.id === selected.id ? msgView.limit : MESSAGE_PAGE;

  /**
   * Gom các tin chỉ có ảnh, liên tiếp, cùng người gửi (trong 2 phút) thành một cụm.
   * Zalo gửi mỗi ảnh thành một tin riêng, gom lại giúp khung chat gọn và không bị
   * trôi mất tin nhắn khi khách hoặc sale gửi nhiều ảnh một lúc.
   */
  const albums = useMemo(() => {
    const byMessage = new Map<string, ImageAlbum>();
    const followers = new Set<string>();
    const isAlbumImage = (message: ZaloMessage) => (
      message.kind !== "system"
      && !message.text.trim()
      && message.attachments.length > 0
      && message.attachments.every((attachment) => attachment.kind === "image")
    );

    let index = 0;
    while (index < messages.length) {
      const lead = messages[index];
      if (!isAlbumImage(lead)) {
        index += 1;
        continue;
      }
      const group: ZaloMessage[] = [lead];
      let cursor = index + 1;
      while (cursor < messages.length) {
        const next = messages[cursor];
        const previous = group[group.length - 1];
        if (!isAlbumImage(next)) break;
        if (next.senderId !== lead.senderId || next.isSelf !== lead.isSelf) break;
        if (next.ts - previous.ts > 2 * 60_000) break;
        if (dayKey(next.ts) !== dayKey(lead.ts)) break;
        group.push(next);
        cursor += 1;
      }
      if (group.length >= 2) {
        const album: ImageAlbum = {
          leadId: lead.id,
          images: group.flatMap((message) => message.attachments),
          time: group[group.length - 1].ts,
          messageCount: group.length,
        };
        for (const message of group) byMessage.set(message.id, album);
        for (const message of group.slice(1)) followers.add(message.id);
        index = cursor;
      } else {
        index += 1;
      }
    }
    return { byMessage, followers };
  }, [messages]);

  /** Toàn bộ ảnh trong hội thoại — dùng cho trình xem ảnh kiểu Zalo (chuyển trái/phải). */
  const galleryItems = useMemo<ImageViewerItem[]>(() => messages.flatMap((message) =>
    message.attachments
      .filter((attachment) => attachment.kind === "image" && (attachment.url || attachment.thumb))
      .map((attachment, index) => ({
        id: `${message.id}-${index}`,
        url: attachment.url,
        thumb: attachment.thumb,
        title: attachment.title,
        senderName: message.senderName,
        at: message.ts,
      }))), [messages]);

  const openImage = useCallback((url?: string) => {
    if (!url) return;
    const index = galleryItems.findIndex((item) => item.url === url || item.thumb === url);
    setGalleryIndex(index >= 0 ? index : 0);
  }, [galleryItems]);

  /** Tin nhắn đang ghim của hội thoại (như dải “Tin nhắn đã ghim” trên Zalo). */
  const pinnedMessage = selected ? messages.find((message) => message.id === pinnedBy[selected.id]) ?? null : null;

  /** Từ khoá tìm trong hội thoại đang mở. */
  const searchMatches = useMemo(() => {
    const keyword = convSearch.trim().toLowerCase();
    if (!keyword) return [] as string[];
    return messages
      .filter((message) => (message.text || "").toLowerCase().includes(keyword))
      .map((message) => message.id);
  }, [messages, convSearch]);

  const scrollToMessage = (messageId: string) => {
    const host = scrollRef.current;
    const target = host?.querySelector<HTMLElement>(`[data-msg-id="${messageId}"]`);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.classList.add("is-flash");
    window.setTimeout(() => target.classList.remove("is-flash"), 1200);
  };

  const jumpToMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const next = (searchHit + delta + searchMatches.length) % searchMatches.length;
    setSearchHit(next);
    scrollToMessage(searchMatches[next]);
  };

  /* ---------------- ca làm của nhân viên chat ---------------- */
  /** Nhân viên chat có ca áp dụng cho kênh này không; nếu có thì chỉ gửi trong ca. */
  const shiftApplies = Boolean(
    selected && !canViewAll && zaloShifts.some((shift) =>
      shift.active &&
      shift.staffId === currentUser.id &&
      (shift.accountIds.length === 0 || shift.accountIds.includes(selected.accountId)),
    ),
  );
  const onShift = !shiftApplies || Boolean(
    selected && shiftNowFor(zaloShifts, currentUser.id, selected.accountId),
  );
  const canSendNow = canReply && onShift;

  /* ---------------- tải tin nhắn & đánh dấu đã đọc ---------------- */

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    const { accountId, threadId } = selected;
    bridgeMessages(accountId, threadId, msgLimit, bridgeUrl)
      .then((result) => {
        if (cancelled) return;
        dispatch({ type: "ZALO_SET_MESSAGES", conversationId: result.conversationId, messages: result.messages });
      })
      .catch(() => { /* cầu nối có thể đang tắt; SSE/ô soạn vẫn dùng được khi bật lại */ });
    return () => { cancelled = true; };
  }, [selected?.id, selected?.accountId, selected?.threadId, bridgeUrl, dispatch, syncTick, msgLimit]);

  /**
   * Dự phòng cho SSE: nếu proxy/mạng chặn kênh sự kiện, cứ 15 giây tải lại tin
   * của hội thoại đang mở để dữ liệu mới vẫn xuất hiện gần như tức thời.
   */
  useEffect(() => {
    if (!selected) return;
    const { accountId, threadId } = selected;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      bridgeMessages(accountId, threadId, msgLimit, bridgeUrl)
        .then((result) => {
          dispatch({ type: "ZALO_SET_MESSAGES", conversationId: result.conversationId, messages: result.messages });
        })
        .catch(() => { /* cầu nối có thể đang tắt; thử lại ở nhịp kế tiếp */ });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [selected?.id, selected?.accountId, selected?.threadId, bridgeUrl, dispatch, msgLimit]);

  useEffect(() => {
    if (!selected || selected.unread === 0) return;
    dispatch({ type: "ZALO_MARK_READ", conversationId: selected.id });
    bridgeMarkRead(selected.id, bridgeUrl).catch(() => { /* bỏ qua */ });
  }, [selected?.id, selected?.unread, bridgeUrl, dispatch]);

  /** Tự động kéo dữ liệu cũ từ Zalo khi mở hội thoại còn trống / ít dữ liệu. */
  useEffect(() => {
    if (!selected || !AUTO_OLDER_ON_OPEN) return;
    if (olderAutoRequested.current.has(selected.id)) return;
    // Chỉ tự kéo khi khung chat đang hiển thị ít tin (hoặc trống) và cầu nối đang online.
    if (bridge.status !== "online") return;
    const enough = messages.length >= msgLimit;
    if (enough) return;
    if (state.zaloBridge.status !== "online") return;
    const timer = window.setTimeout(async () => {
      if (olderAutoRequested.current.has(selected.id)) return;
      olderAutoRequested.current.add(selected.id);
      try {
        const result = await bridgeBackfill({
          accountId: selected.accountId,
          threadId: selected.threadId,
          threadType: selected.threadType,
          rounds: 3,
        }, bridgeUrl);
        if (result.loaded > 0) {
          const target = Math.min(MAX_VIEW_MESSAGES, Math.max(msgLimit, result.total) + MESSAGE_PAGE);
          setMsgView({ id: selected.id, limit: target });
          const fresh = await bridgeMessages(selected.accountId, selected.threadId, target, bridgeUrl);
          dispatch({ type: "ZALO_SET_MESSAGES", conversationId: fresh.conversationId, messages: fresh.messages });
          addToast({
            title: `Đã nạp thêm ${result.loaded} tin cũ`,
            body: "Kéo lên để xem tiếp, hoặc bấm “Tải toàn bộ lịch sử” trong cột thông tin.",
            severity: "P3",
            route: "/zalo-hub",
          });
        }
      } catch (error) {
        olderAutoRequested.current.delete(selected.id);
        addToast({
          title: "Không tải được dữ liệu cũ",
          body: error instanceof Error ? error.message : String(error),
          severity: "P2",
          route: "/zalo-hub",
        });
      }
    }, 1_500);
    return () => window.clearTimeout(timer);
  }, [selected, messages.length, msgLimit, state.zaloBridge.status, bridgeUrl, dispatch, addToast]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    // Vừa chèn tin cũ ở đầu: giữ nguyên nội dung người dùng đang xem.
    if (pendingPrepend.current !== null) {
      const previousHeight = pendingPrepend.current;
      pendingPrepend.current = null;
      node.scrollTop += node.scrollHeight - previousHeight;
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [selected?.id, messages.length]);

  const loadOlder = async () => {
    if (!selected || olderBusy) return;
    pendingPrepend.current = scrollRef.current?.scrollHeight ?? null;
    // Còn trong bộ đệm cầu nối: chỉ cần mở rộng cửa sổ tải.
    if (msgLimit < MAX_VIEW_MESSAGES && messages.length >= msgLimit) {
      setMsgView({ id: selected.id, limit: Math.min(MAX_VIEW_MESSAGES, msgLimit + 300) });
      return;
    }
    // Đã hết bộ đệm cục bộ: cầu nối "cuộn ngược" thêm vài lô tin cũ từ Zalo.
    setOlderBusy(true);
    try {
      const result = await bridgeBackfill({
        accountId: selected.accountId,
        threadId: selected.threadId,
        threadType: selected.threadType,
        rounds: 4,
      }, bridgeUrl);
      if (result.loaded > 0) {
        const target = Math.min(MAX_VIEW_MESSAGES, Math.max(msgLimit, result.total) + MESSAGE_PAGE);
        setMsgView({ id: selected.id, limit: target });
        const fresh = await bridgeMessages(selected.accountId, selected.threadId, target, bridgeUrl);
        dispatch({ type: "ZALO_SET_MESSAGES", conversationId: fresh.conversationId, messages: fresh.messages });
        addToast({
          title: `Đã tải thêm ${result.loaded} tin cũ`,
          body: "Cuộn lên để xem tiếp, hoặc bấm “Tải toàn bộ lịch sử” trong cột thông tin.",
          severity: "P3",
          route: "/zalo-hub",
        });
      } else {
        pendingPrepend.current = null;
        addToast({
          title: "Chưa lấy thêm được tin cũ",
          body: "Zalo chỉ nhả lịch sử khi điện thoại đang mở Zalo và online. Mở ứng dụng trên điện thoại rồi thử lại, hoặc bấm “Đồng bộ” ở tab Kênh & tài khoản.",
          severity: "P3",
          route: "/zalo-hub",
        });
      }
    } catch (error) {
      pendingPrepend.current = null;
      addToast({
        title: "Không tải được tin cũ",
        body: error instanceof Error ? error.message : String(error),
        severity: "P2",
        route: "/zalo-hub",
      });
    } finally {
      setOlderBusy(false);
    }
  };

  /**
   * Tải sâu toàn bộ lịch sử hội thoại đang mở: gọi cầu nối nhiều đợt, mỗi đợt
   * cuộn ngược ~50 trang (2.500 tin) tới khi Zalo không còn gì để trả.
   * Đây là bản tương đương thao tác kéo lên thật lâu trong Zalo Web.
   */
  const runBackfill = async () => {
    if (!selected || backfillBusy) return;
    setBackfillBusy(true);
    setBackfillNote("Đang xin Zalo gửi tin cũ…");
    const thread = selected;
    const deadline = Date.now() + 150_000;
    let loaded = 0;
    let total = 0;
    let passes = 0;
    try {
      // Mỗi đợt 40 trang × ~50 tin = ~2.000 tin; dừng khi hết tin hoặc hết thời gian.
      for (let pass = 0; pass < 8; pass += 1) {
        const result = await bridgeBackfill({
          accountId: thread.accountId,
          threadId: thread.threadId,
          threadType: thread.threadType,
          rounds: 40,
        }, bridgeUrl);
        loaded += result.loaded;
        total = result.total;
        passes += 1;
        setBackfillNote(`Đã tải ${loaded} tin · bộ đệm ${total} tin`);
        if (result.loaded === 0 || Date.now() > deadline) break;
      }
      const target = Math.min(MAX_VIEW_MESSAGES, Math.max(msgLimit, total + MESSAGE_PAGE));
      setMsgView({ id: thread.id, limit: target });
      // Nạp lại toàn bộ cửa sổ tin để thứ tự và nội dung khớp bộ đệm cầu nối.
      const fresh = await bridgeMessages(thread.accountId, thread.threadId, target, bridgeUrl);
      dispatch({ type: "ZALO_SET_MESSAGES", conversationId: fresh.conversationId, messages: fresh.messages });
      setBackfillNote(`Đã tải ${loaded} tin · bộ đệm ${total} tin · ${passes} đợt`);
      addToast({
        title: loaded > 0 ? `Đã tải thêm ${loaded} tin cũ` : "Chưa lấy thêm được tin cũ",
        body: loaded > 0
          ? `Hội thoại này đang giữ ${total} tin trên cầu nối.`
          : "Zalo chỉ nhả lịch sử khi điện thoại đang mở Zalo và online (có thể phải bấm xác nhận). Mở Zalo trên điện thoại rồi bấm lại nút này.",
        severity: "P3",
        route: "/zalo-hub",
      });
    } catch (error) {
      setBackfillNote(loaded > 0 ? `Đã tải ${loaded} tin trước khi lỗi` : "");
      addToast({
        title: "Không tải được lịch sử cũ",
        body: error instanceof Error ? error.message : String(error),
        severity: "P2",
        route: "/zalo-hub",
      });
    } finally {
      setBackfillBusy(false);
    }
  };

  /* ---------------- gửi tin ---------------- */

  const typingAt = useRef(0);
  const typingTimer = useRef<number | null>(null);
  const handleDraft = (value: string) => {
    setDraft(value);
    if (!selected || !canSendNow) return;
    const now = Date.now();
    if (now - typingAt.current < 3500) return;
    typingAt.current = now;
    // Đánh dấu chính mình đang nhập (hiển thị cho người kia nếu cầu nối phát hành typing event).
    setTypingUsers((prev) => new Set([...prev, currentUser.id]));
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => {
      setTypingUsers((prev) => {
        const next = new Set(prev);
        next.delete(currentUser.id);
        return next;
      });
    }, 3000);
    bridgeTyping({ accountId: selected.accountId, threadId: selected.threadId, threadType: selected.threadType }, bridgeUrl)
      .catch(() => { /* không quan trọng */ });
  };

  // Dừng typing khi đổi hội thoại hoặc thoát trang.
  useEffect(() => {
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
    };
  }, []);

  const handleSend = async () => {
    if (!selected) return;
    const body = draft.trim();
    if (!body) return;
    if (!canReply) {
      requirePermission("zalo.inbox.reply", "Gửi tin nhắn Zalo");
      return;
    }
    if (!onShift) {
      addToast({
        title: "Ngoài ca làm",
        body: "Bạn chỉ gửi được tin trong khung giờ ca làm đã được Quản lý kênh cấu hình cho kênh này.",
        severity: "P2",
        route: "/zalo-hub",
      });
      return;
    }
    setSending(true);
    try {
      const result = await bridgeSend({
        accountId: selected.accountId,
        threadId: selected.threadId,
        threadType: selected.threadType,
        text: body,
      }, bridgeUrl);
      dispatch({ type: "ZALO_PUSH_MESSAGE", message: result.message });
      setDraft("");
      setReplyTo(null);
    } catch (error) {
      addToast({
        title: "Không gửi được tin nhắn",
        body: error instanceof Error ? error.message : String(error),
        severity: "P2",
        route: "/zalo-hub",
      });
    } finally {
      setSending(false);
    }
  };

  /* ---------------- biểu tượng cảm xúc & đính kèm ---------------- */

  const insertAtCursor = (text: string) => {
    if (!selected) return;
    const textarea = document.querySelector('textarea[placeholder*="Nhắn cho"]') as HTMLTextAreaElement | null;
    if (!textarea) {
      setDraft(draft + text);
      return;
    }
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + text + draft.slice(end);
    setDraft(next);
    textarea.focus();
    textarea.setSelectionRange(start + text.length, start + text.length);
  };

  const handleEmojiSelect = (emoji: string) => {
    insertAtCursor(emoji);
    setEmojiPickerOpen(false);
  };

  /** Đọc tệp thành base64 (bỏ tiền tố `data:...;base64,`). */
  const fileToBase64 = (file: File) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.slice(result.indexOf(",") + 1) : "");
    };
    reader.onerror = () => reject(new Error("Không đọc được tệp."));
    reader.readAsDataURL(file);
  });

  /** Ảnh thu nhỏ + kích thước gốc để hiện ngay sau khi gửi (Zalo trả URL thật sau đó). */
  const makeThumb = (file: File) => new Promise<{ thumb: string; width: number; height: number }>((resolve) => {
    if (!file.type.startsWith("image/")) return resolve({ thumb: "", width: 0, height: 0 });
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 360 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve({ thumb: "", width: img.width, height: img.height });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.72);
      URL.revokeObjectURL(url);
      resolve({ thumb: data.slice(data.indexOf(",") + 1), width: img.width, height: img.height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve({ thumb: "", width: 0, height: 0 }); };
    img.src = url;
  });

  /**
   * Gửi ảnh/tệp thật qua cầu nối (zca-js tải lên Zalo). Khi chọn nhiều ảnh, gửi lần
   * lượt từng ảnh; giao diện tự gom các ảnh liên tiếp thành một cụm cho gọn.
   */
  const sendAttachments = async (files: File[]) => {
    if (!selected || files.length === 0 || uploadingFile) return;
    if (!canSendNow) {
      addToast({
        title: "Chưa gửi được tệp",
        body: canReply ? "Ngoài ca làm nên không thể gửi tệp." : "Bạn cần quyền “Trả lời hội thoại Zalo”.",
        severity: "P2",
        route: "/zalo-hub",
      });
      return;
    }
    const tooLarge = files.filter((file) => file.size > 8 * 1024 * 1024);
    const queue = files.filter((file) => file.size <= 8 * 1024 * 1024);
    if (tooLarge.length > 0) {
      addToast({
        title: tooLarge.length === 1 ? "Tệp quá lớn" : `${tooLarge.length} tệp quá lớn`,
        body: "Cầu nối chỉ gửi được tệp tối đa 8 MB nên các tệp này đã bị bỏ qua.",
        severity: "P2",
        route: "/zalo-hub",
      });
    }
    if (queue.length === 0) return;

    setUploadingFile(true);
    let sentImages = 0;
    let sentFiles = 0;
    const failed: string[] = [];
    try {
      for (const file of queue) {
        try {
          const isImage = file.type.startsWith("image/");
          const [dataBase64, meta] = await Promise.all([fileToBase64(file), makeThumb(file)]);
          await bridgeSendAttachment({
            accountId: selected.accountId,
            threadId: selected.threadId,
            threadType: selected.threadType,
            fileName: file.name,
            mime: file.type || "application/octet-stream",
            dataBase64,
            thumbBase64: meta.thumb,
            width: meta.width || undefined,
            height: meta.height || undefined,
            kind: isImage ? "image" : "file",
          });
          if (isImage) sentImages += 1;
          else sentFiles += 1;
        } catch {
          failed.push(file.name);
        }
      }
    } finally {
      setUploadingFile(false);
    }

    const sentTotal = sentImages + sentFiles;
    if (sentTotal > 0) {
      const imagePart = sentImages > 0 ? `${sentImages} ảnh` : "";
      const filePart = sentFiles > 0 ? `${sentFiles} tệp` : "";
      addToast({
        title: sentTotal === 1
          ? (sentImages === 1 ? "Đã gửi ảnh" : "Đã gửi tệp")
          : `Đã gửi ${sentTotal} tệp`,
        body: sentTotal === 1
          ? queue.find((file) => !failed.includes(file.name))?.name ?? ""
          : [imagePart, filePart].filter(Boolean).join(" · "),
        severity: "P3",
        route: "/zalo-hub",
      });
    }
    if (failed.length > 0) {
      addToast({
        title: failed.length === 1 ? "Không gửi được tệp" : `Không gửi được ${failed.length} tệp`,
        body: failed.join(", "),
        severity: "P2",
        route: "/zalo-hub",
      });
    }
  };

  const handleAddImage = (files: File[]) => { void sendAttachments(files); };

  const handleAddSticker = (_stickerId: string) => {
    addToast({
      title: "Nhãn dán Zalo",
      body: "Bộ nhãn dán của Zalo cần API chính thức nên cầu nối chưa gửi được. Nhãn dán nhận về vẫn hiển thị đầy đủ.",
      severity: "P3",
      route: "/zalo-hub",
    });
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!selected) return;
    setReactionsByMessage((prev) => {
      const current = prev[messageId] ?? [];
      const meIndex = current.findIndex((r) => r.userId === currentUser.id && r.emoji === emoji);
      let next: ZaloReaction[];
      if (meIndex >= 0) {
        next = current.filter((_, i) => i !== meIndex);
      } else {
        next = [
          ...current,
          {
            id: "r-" + Date.now() + "-" + Math.random().toString(36).slice(2),
            messageId,
            userId: currentUser.id,
            userName: currentUser.name,
            emoji,
            at: Date.now(),
          },
        ];
      }
      return { ...prev, [messageId]: next };
    });
  };

  const handleReplyTo = (message: ZaloMessage) => {
    setReplyTo(message);
    const textarea = document.querySelector('textarea[placeholder*="Nhắn cho"]') as HTMLTextAreaElement | null;
    textarea?.focus();
  };

  const handleCancelReply = () => {
    setReplyTo(null);
  };

  /* ---------------- menu chuột phải trên tin nhắn ---------------- */

  /** Mở menu thao tác tại một điểm trên màn hình (giữ menu trong khung nhìn như Zalo). */
  const openContextMenuAt = (clientX: number, clientY: number, message: ZaloMessage) => {
    const width = 208;
    const height = 340;
    const x = Math.max(8, Math.min(clientX, window.innerWidth - width - 8));
    const y = Math.max(8, Math.min(clientY, window.innerHeight - height - 8));
    setContextMenu({ message, x, y });
  };

  const openContextMenu = (e: React.MouseEvent, message: ZaloMessage) => {
    e.preventDefault();
    openContextMenuAt(e.clientX, e.clientY, message);
  };

  /** Điện thoại: nhấn giữ tin nhắn để mở menu thao tác (trả lời, cảm xúc, ghim, thu hồi…). */
  const longPressTimer = useRef<number | null>(null);
  const longPressStart = (e: React.TouchEvent, message: ZaloMessage) => {
    const touch = e.touches[0];
    if (!touch) return;
    const { clientX, clientY } = touch;
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null;
      openContextMenuAt(clientX, clientY, message);
    }, 450);
  };
  const longPressCancel = () => {
    if (!longPressTimer.current) return;
    window.clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };

  const closeContextMenu = () => {
    setContextMenu(null);
  };

  const handleDeleteOwnMessage = () => {
    if (!contextMenu) return;
    const { message } = contextMenu;
    setHiddenIds((prev) => ({ ...prev, [message.id]: true }));
    closeContextMenu();
    addToast({
      title: "Đã xoá khỏi máy",
      body: "Tin nhắn chỉ bị ẩn trên trình duyệt này; trên Zalo vẫn còn.",
      severity: "P3",
      route: "/zalo-hub",
    });
  };

  const handlePinMessage = () => {
    if (!contextMenu || !selected) return;
    const { message } = contextMenu;
    setPinnedBy((prev) => {
      const next = { ...prev };
      if (next[selected.id] === message.id) delete next[selected.id];
      else next[selected.id] = message.id;
      return next;
    });
    closeContextMenu();
  };

  const handleUnpinMessage = () => {
    if (!selected) return;
    setPinnedBy((prev) => {
      const next = { ...prev };
      delete next[selected.id];
      return next;
    });
  };

  /** Thu hồi tin nhắn thật trên Zalo (giống “Thu hồi” trong ứng dụng). */
  const handleRecallMessage = async (message: ZaloMessage) => {
    if (!selected) return;
    closeContextMenu();
    try {
      await bridgeRecall({
        accountId: selected.accountId,
        threadId: selected.threadId,
        threadType: selected.threadType,
        msgId: message.msgId,
        cliMsgId: message.cliMsgId,
      });
      addToast({ title: "Đã thu hồi tin nhắn", body: "Tin nhắn đã được gỡ trên Zalo.", severity: "P3", route: "/zalo-hub" });
    } catch (error) {
      addToast({
        title: "Không thu hồi được",
        body: error instanceof Error ? error.message : "Cầu nối chưa phản hồi.",
        severity: "P2",
        route: "/zalo-hub",
      });
    }
  };

  useEffect(() => {
    const onClick = () => closeContextMenu();
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  /* ---------------- thao tác tài khoản ---------------- */

  const refreshAccount = async (accountId: string) => {
    if (!canManageChannels && !canConnect) {
      requirePermission("zalo.channels.manage", "Làm mới danh bạ Zalo");
      return;
    }
    try {
      const result = await bridgeRefresh(accountId, bridgeUrl);
      dispatch({ type: "ZALO_SET_CONVERSATIONS", conversations: result.conversations });
      addToast({
        title: "Đã làm mới danh bạ",
        body: `${result.groups} nhóm · ${result.friends} liên hệ cá nhân.`,
        severity: "P3",
        route: "/zalo-hub",
      });
    } catch (error) {
      addToast({
        title: "Không làm mới được",
        body: error instanceof Error ? error.message : String(error),
        severity: "P2",
        route: "/zalo-hub",
      });
    }
  };

  const runConfirmed = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      if (confirm.kind === "logout") {
        await bridgeLogout(confirm.accountId, bridgeUrl);
        dispatch({ type: "ZALO_REMOVE_ACCOUNT", accountId: confirm.accountId });
        addToast({ title: "Đã ngắt kết nối Zalo", body: "Phiên đã lưu trên máy này đã bị xoá.", severity: "P3", route: "/zalo-hub" });
      } else {
        const result = await bridgeSyncHistory(confirm.accountId, syncDays, bridgeUrl);
        await reload();
        addToast({
          title: "Đã đồng bộ lịch sử",
          body: `${result.messages} tin nhắn trong ${result.conversations} hội thoại (${syncDays} ngày gần nhất, lấy từ điện thoại).`,
          severity: result.errors.length ? "P2" : "P3",
          route: "/zalo-hub",
        });
      }
      setConfirm(null);
    } catch (error) {
      addToast({
        title: confirm.kind === "logout" ? "Không ngắt được phiên" : "Không đồng bộ được",
        body: error instanceof Error ? error.message : String(error),
        severity: "P2",
        route: "/zalo-hub",
      });
    } finally {
      setConfirmBusy(false);
    }
  };

  const updateLabel = (account: ZaloAccount, label: string) => {
    if (!canManageChannels) {
      requirePermission("zalo.channels.manage", "Đặt nhãn kênh Zalo");
      return;
    }
    dispatch({ type: "ZALO_UPSERT_ACCOUNT", account: { ...account, label: label.trim() || undefined } });
  };

  /* ---------------- số liệu ---------------- */

  const onlineAccounts = state.zaloAccounts.filter((a) => a.status === "CONNECTED").length;
  const unreadTotal = conversations.reduce((sum, c) => sum + Number(c.unread ?? 0), 0);
  const assignedCount = Object.values(state.zaloAssignments)
    .filter((assignment) => canViewAll || assignment.staffId === currentUser.id).length;
  const bridge = state.zaloBridge;
  const bridgeOnline = bridge.status === "online";

  const tabs = [
    { id: "inbox" as Tab, label: "Hộp thư", count: unreadTotal || undefined },
    { id: "channels" as Tab, label: "Kênh & tài khoản", count: state.zaloAccounts.length || undefined },
    { id: "team" as Tab, label: "Nhân viên & ca làm", count: zaloShifts.length || undefined },
    { id: "bridge" as Tab, label: "Cầu nối" },
  ];

  return (
    <>
      <PageHeader
        code="M32"
        title="Quản lý Tổng hợp Zalo"
        compact
        description="Một hộp thư cho toàn bộ tài khoản Zalo cá nhân: đọc và trả lời ngay tại đây, phân công hội thoại cho nhân viên chat và xếp ca làm theo kênh."
        badges={
          <span className="chip" style={{ background: `var(--${bridgeOnline ? "ok" : bridge.status === "offline" ? "danger" : "warn"}-soft)`, color: `var(--${bridgeOnline ? "ok" : bridge.status === "offline" ? "danger" : "warn"})` }}>
            <span className="dot" style={{ background: `var(--${bridgeOnline ? "ok" : bridge.status === "offline" ? "danger" : "warn"})` }} />
            <span className="hidden sm:inline">
              {bridgeOnline ? `Cầu nối trực tuyến · ${onlineAccounts}/${state.zaloAccounts.length} kênh` : bridge.status === "offline" ? "Cầu nối chưa chạy" : "Đang kiểm tra cầu nối"}
            </span>
            <span className="sm:hidden">
              {bridgeOnline ? `Trực tuyến ${onlineAccounts}/${state.zaloAccounts.length}` : bridge.status === "offline" ? "Ngoại tuyến" : "Đang kiểm tra"}
            </span>
          </span>
        }
        actions={
          <>
            <button className="btn btn-sm" onClick={() => { void reload(); }} title="Làm mới hộp thư">
              <RefreshCw size={13} /> <span className="hidden sm:inline">Làm mới</span>
            </button>
            <button
              className="btn btn-primary btn-sm"
              title="Kết nối tài khoản Zalo"
              onClick={() => canConnect ? setQrOpen(true) : requirePermission("zalo.accounts.connect", "Kết nối tài khoản Zalo")}
            >
              <QrCode size={13} /> <span className="hidden sm:inline">Kết nối Zalo</span>
            </button>
          </>
        }
        tabs={<Tabs tabs={tabs} value={tab} onChange={setTab} />}
      />

      {!bridgeOnline && (
        <Card className="mb-3 border-warn/40 p-3" style={{ borderColor: "var(--warn)" }}>
          <div className="flex flex-wrap items-start gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>
              <WifiOff size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Cầu nối Zalo cục bộ chưa sẵn sàng</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Hộp thư chỉ hiển thị dữ liệu thật từ cầu nối. Mở terminal tại <code className="rounded bg-surface-3 px-1">apps/zalo-bridge</code>,
                chạy <code className="rounded bg-surface-3 px-1">npm start</code> rồi bấm “Làm mới”. Trang web không đăng nhập Zalo và không lưu cookie.
                Trình duyệt có thể hỏi quyền truy cập mạng nội bộ — chọn “Cho phép”.
              </p>
              {bridge.error && <p className="mt-1 text-[0.7rem] text-danger">{bridge.error}</p>}
            </div>
            <button className="btn btn-sm" onClick={() => setTab("bridge")}>Xem hướng dẫn</button>
          </div>
        </Card>
      )}

      {!canViewAll && (
        <Card className="mb-3 p-3">
          <div className="flex items-start gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-info-soft text-info"><UserCheck size={15} /></span>
            <div>
              <p className="text-sm font-semibold text-ink">Bạn đang xem hội thoại của mình và kênh trong ca làm</p>
              <p className="mt-0.5 text-xs text-muted">
                Phân công và ca làm do Quản lý kênh thiết lập được đồng bộ từ máy chủ, nên mọi máy đăng nhập
                đều thấy giống nhau. Hội thoại đã giao cho nhân viên khác vẫn được ẩn.
              </p>
            </div>
          </div>
        </Card>
      )}

      {tab === "inbox" && (
        <div ref={appRef} className={cn("zw-app", selected && "zw-with-info", selected && !showInfo && "is-info-hidden")}>
          {/* danh sách hội thoại */}
          <div className={cn("zw-sidebar", selected && "is-collapsed")}>
            <div className="zw-side-head">
              <div className="zw-side-tools">
                <div className="zw-search">
                  <Search size={15} className="zw-search-icon" />
                  <input
                    placeholder="Tìm bạn bè, nhóm, tin nhắn…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select className="zw-account-select" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
                  <option value="all">Tất cả kênh ({state.zaloAccounts.length})</option>
                  {state.zaloAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.label || account.name}</option>
                  ))}
                </select>
              </div>
              <div className="zw-filters">
                {CONV_FILTER_TABS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn("zw-pill", convFilter === item.id && "is-active")}
                    onClick={() => setConvFilter(item.id)}
                  >
                    {item.label}
                    {item.id === "unread" && unreadTotal > 0 && <span className="zw-pill-badge">{unreadTotal}</span>}
                  </button>
                ))}
              </div>
            </div>

            <div className="zw-conv-list scroll-thin">
              {visibleConversations.length === 0 ? (
                <div className="zw-empty flex flex-col items-center justify-center">
                  <span className="zw-empty-icon"><Inbox size={22} /></span>
                  <p className="zw-empty-title">
                    {state.zaloAccounts.length === 0
                      ? "Chưa kết nối kênh Zalo"
                      : convFilter !== "all"
                        ? "Không có hội thoại phù hợp"
                        : "Chưa có hội thoại"}
                  </p>
                  <p className="zw-empty-desc">
                    {state.zaloAccounts.length === 0
                      ? "Kết nối tài khoản Zalo cá nhân bằng QR để bắt đầu nhận tin nhắn thật."
                      : convFilter !== "all"
                        ? "Chuyển bộ lọc về “Tất cả” để xem toàn bộ hội thoại."
                        : canViewAll
                          ? "Bấm “Làm mới” để nạp lại danh bạ, hoặc chờ tin nhắn mới."
                          : "Chưa có hội thoại trong phạm vi của bạn. Kiểm tra kênh/ca làm đã được Quản lý kênh cấu hình chưa."}
                  </p>
                  {state.zaloAccounts.length === 0 && canConnect && (
                    <button className="zw-btn is-primary" onClick={() => setQrOpen(true)}>
                      <QrCode size={13} /> Kết nối Zalo
                    </button>
                  )}
                </div>
              ) : visibleConversations.map((conversation) => {
                const account = state.zaloAccounts.find((a) => a.id === conversation.accountId);
                const assignment = state.zaloAssignments[conversation.id];
                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => { setSelectedId(conversation.id); setDraft(""); if (isMobile) setShowInfo(false); }}
                    className={cn("zw-conv", conversation.unread > 0 && "is-unread", selected?.id === conversation.id && "is-active")}
                  >
                    <ConversationAvatar conversation={conversation} size={44} />
                    <span className="zw-conv-main flex flex-col">
                      <span className="zw-conv-top flex items-center">
                        <span className="zw-conv-name">{conversation.name}</span>
                        {conversation.threadType === "group" && <span className="zw-conv-tag">{conversation.memberCount}</span>}
                        <span className="zw-conv-time">{lastSeen(conversation.lastMessageAt)}</span>
                      </span>
                      <span className="zw-conv-bottom flex items-center">
                        <span className="zw-conv-preview">{conversation.lastPreview || "Chưa có tin nhắn"}</span>
                        {conversation.unread > 0 && <span className="zw-unread">{conversation.unread}</span>}
                      </span>
                      <span className="zw-conv-meta flex items-center">
                        <Smartphone size={9} />
                        <span>{account?.label || account?.name || conversation.accountId}</span>
                        {assignment && <span className="zw-conv-assignee">· {assignment.staffName}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* khung chat */}
          <div className={cn("zw-chat", !selected && "is-collapsed")}>
            {!selected ? (
              <div className="zw-empty flex flex-col items-center justify-center">
                <span className="zw-empty-icon"><MessageCircleMore size={24} /></span>
                <p className="zw-empty-title">Chọn một hội thoại</p>
                <p className="zw-empty-desc">Tin nhắn hiển thị đúng nội dung, thời gian và tệp đính kèm như trên Zalo.</p>
              </div>
            ) : (
              <>
                <div className="zw-chat-head flex items-center">
                  <button
                    className="zw-icon-btn zw-back"
                    onClick={() => { setSelectedId(null); setShowInfo(false); }}
                    aria-label="Quay lại danh sách khách"
                    title="Quay lại danh sách khách"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <ConversationAvatar conversation={selected} size={40} />
                  <div className="zw-chat-id">
                    <p className="zw-chat-title">{selected.name}</p>
                    <p className="zw-chat-sub flex items-center">
                      <span>
                        {state.zaloAccounts.find((a) => a.id === selected.accountId)?.label
                          || state.zaloAccounts.find((a) => a.id === selected.accountId)?.name
                          || "Zalo"}
                      </span>
                      {selected.threadType === "group" && <span>· {selected.memberCount} thành viên</span>}
                    </p>
                  </div>
                  <div className="zw-chat-tools flex items-center">
                    <span className="zw-head-divider" aria-hidden />
                    <AssignmentPill
                      conversationId={selected.id}
                      assignment={state.zaloAssignments[selected.id]}
                      canAssign={canAssign}
                      onRemove={() => zaloUnassign(selected.id)}
                    />
                    {canReply && !onShift && (
                      <span className="zw-status-chip zw-offshift is-warn"><Clock size={10} /> Ngoài ca</span>
                    )}
                    {canReply && (
                      <TypingIndicator
                        typingUserIds={Array.from(typingUsers)}
                        userNames={userNamesMap}
                        currentUserId={currentUser.id}
                      />
                    )}
                    <div className="zw-head-group">
                      <button
                        className={cn("zw-icon-btn", convSearchOpen && "is-active")}
                        title="Tìm tin nhắn trong hội thoại"
                        onClick={() => {
                          setConvSearchOpen((open) => !open);
                          setConvSearch("");
                          setSearchHit(0);
                        }}
                      >
                        <Search size={16} />
                      </button>
                      <span className="zw-head-sep" aria-hidden />
                      <button
                        className="zw-icon-btn zw-call-btn"
                        title="Gọi thoại Zalo"
                        onClick={() => addToast({
                          title: "Gọi thoại trên Zalo",
                          body: "Zalo không mở API gọi điện cho bên thứ ba. Hãy gọi trực tiếp trong ứng dụng Zalo trên điện thoại.",
                          severity: "P3",
                          route: "/zalo-hub",
                        })}
                      >
                        <Phone size={16} />
                      </button>
                      <button
                        className="zw-icon-btn zw-call-btn"
                        title="Gọi video Zalo"
                        onClick={() => addToast({
                          title: "Gọi video trên Zalo",
                          body: "Tính năng gọi video cần ứng dụng Zalo chính thức, cầu nối không gọi được.",
                          severity: "P3",
                          route: "/zalo-hub",
                        })}
                      >
                        <Video size={16} />
                      </button>
                      <span className="zw-head-sep hidden sm:block" aria-hidden />
                      <button
                        className={cn("zw-icon-btn", showInfo && "is-active")}
                        title={showInfo ? "Ẩn thông tin hội thoại" : "Hiện thông tin hội thoại"}
                        onClick={() => setShowInfo((value) => !value)}
                      >
                        <Info size={16} />
                      </button>
                    </div>
                  </div>
                </div>

                {convSearchOpen && (
                  <div className="zw-chat-search flex items-center">
                    <Search size={14} className="zw-chat-search-icon" />
                    <input
                      autoFocus
                      placeholder="Tìm trong hội thoại…"
                      value={convSearch}
                      onChange={(event) => { setConvSearch(event.target.value); setSearchHit(0); }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          jumpToMatch(event.shiftKey ? -1 : 1);
                        }
                        if (event.key === "Escape") setConvSearchOpen(false);
                      }}
                    />
                    <span className="zw-chat-search-count">
                      {convSearch.trim() ? `${searchMatches.length ? searchHit + 1 : 0}/${searchMatches.length}` : ""}
                    </span>
                    <button className="zw-icon-btn" title="Kết quả trước (Shift+Enter)" onClick={() => jumpToMatch(-1)} disabled={searchMatches.length === 0}>
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      className="zw-icon-btn"
                      title="Kết quả sau (Enter)"
                      onClick={() => jumpToMatch(1)}
                      disabled={searchMatches.length === 0}
                      style={{ transform: "rotate(180deg)" }}
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button className="zw-icon-btn" title="Đóng tìm kiếm" onClick={() => setConvSearchOpen(false)}>
                      <X size={14} />
                    </button>
                  </div>
                )}

                {pinnedMessage && (
                  <div className="zw-pin-bar">
                    <span className="zw-pin-icon"><MapPin size={13} /></span>
                    <button className="zw-pin-main" onClick={() => scrollToMessage(pinnedMessage.id)} title="Xem tin nhắn đã ghim">
                      <span className="zw-pin-title">Tin nhắn đã ghim</span>
                      <span className="zw-pin-text">{pinnedMessage.senderName}: {pinnedMessage.text || "[đính kèm]"}</span>
                    </button>
                    <button className="zw-icon-btn" onClick={handleUnpinMessage} title="Bỏ ghim">
                      <X size={13} />
                    </button>
                  </div>
                )}

                <div ref={scrollRef} className="zw-thread scroll-thin">
                  {messages.length === 0 ? (
                    <div className="zw-empty flex flex-col items-center justify-center">
                      <span className="zw-empty-icon"><MessageCircleMore size={24} /></span>
                      <p className="zw-empty-title">Chưa có tin nhắn trong bộ đệm</p>
                      <p className="zw-empty-desc">
                        Tin mới sẽ xuất hiện ngay khi Zalo gửi tới. Để tải lịch sử cũ, mở tab Kênh &amp; tài khoản và chọn “Đồng bộ 90 ngày”
                        (cần xác nhận trên điện thoại).
                      </p>
                    </div>
                  ) : (
                    <div className="zw-thread-inner">
                      {messages.length > 0 && (
                        <div className="zw-load-older">
                          <button className="zw-btn" onClick={() => { void loadOlder(); }} disabled={olderBusy}>
                            {olderBusy ? <Loader2 size={12} className="animate-spin" /> : <History size={12} />}
                            {olderBusy ? "Đang tải từ Zalo…" : "Tải thêm tin cũ"}
                          </button>
                        </div>
                      )}
                      {messages.map((message, index) => {
                        const album = albums.byMessage.get(message.id);
                        // Các tin ảnh phía sau đã nằm trong cụm của tin đầu: không vẽ riêng.
                        if (album && album.leadId !== message.id) return null;
                        const previous = index > 0 ? messages[index - 1] : null;
                        const next = index < messages.length - 1 ? messages[index + 1] : null;
                        const showDay = !previous || dayKey(previous.ts) !== dayKey(message.ts);
                        const sameSender = previous && previous.senderId === message.senderId && message.ts - previous.ts < 5 * 60_000;
                        const nextInGroup = album
                          ? (() => {
                              const after = messages[index + album.messageCount];
                              return Boolean(after
                                && after.senderId === message.senderId
                                && after.ts - message.ts < 5 * 60_000
                                && dayKey(after.ts) === dayKey(message.ts));
                            })()
                          : Boolean(next && next.senderId === message.senderId
                              && next.ts - message.ts < 5 * 60_000
                              && dayKey(next.ts) === dayKey(message.ts));
                        const messageReactions = reactionsByMessage[message.id] ?? [];
                        const isSelf = message.isSelf;
                        const status = message.status ?? (isSelf ? "read" : undefined);
                        const viewers = seenBy[message.id] ?? [];
                        const hasSeen = isSelf && viewers.length > 0;
                        return (
                          <div
                            key={message.id}
                            data-msg-id={message.id}
                            className={cn(
                              "zw-msg-row",
                              convSearch.trim() && searchMatches.includes(message.id) && "is-hit",
                              convSearch.trim() && searchMatches[searchHit] === message.id && "is-hit-active",
                            )}
                            onContextMenu={(e) => openContextMenu(e, message)}
                            onTouchStart={(e) => longPressStart(e, message)}
                            onTouchEnd={longPressCancel}
                            onTouchMove={longPressCancel}
                            onTouchCancel={longPressCancel}
                          >
                            {showDay && (
                              <div className="zw-day"><span>{dayLabel(message.ts)}</span></div>
                            )}
                            <MessageBubble
                              message={message}
                              album={album}
                              compact={Boolean(sameSender && !showDay)}
                              groupEnd={!nextInGroup}
                              threadType={selected.threadType}
                              conversationName={selected.name}
                              onOpenImage={openImage}
                              actions={
                                <>
                                  <button className="zw-msg-action" title="Trả lời" onClick={() => handleReplyTo(message)}>
                                    <Reply size={13} />
                                  </button>
                                  <QuickReactions onPick={(emoji) => handleToggleReaction(message.id, emoji)} />
                                  {message.isSelf && (
                                    <button className="zw-msg-action" title="Thu hồi tin nhắn" onClick={() => { void handleRecallMessage(message); }}>
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                  <button className="zw-msg-action" title="Tuỳ chọn khác" onClick={(e) => openContextMenu(e, message)}>
                                    <MoreHorizontal size={14} />
                                  </button>
                                </>
                              }
                            />
                            {pinnedBy[selected.id] === message.id && (
                              <p className="zw-msg-pin"><MapPin size={9} /> Đã ghim</p>
                            )}
                            <div className="zw-msg-foot flex items-center justify-between">
                              {messageReactions.length > 0 && (
                                <MessageReactions
                                  messageId={message.id}
                                  reactions={messageReactions}
                                  currentUserId={currentUser.id}
                                  currentUserName={currentUser.name}
                                  onToggleReaction={(emoji) => handleToggleReaction(message.id, emoji)}
                                  selfCanReact={false}
                                />
                              )}
                              {isSelf && status === "read" && hasSeen && (
                                <span className="zw-seen">Đã xem</span>
                              )}
                              {isSelf && status === "sent" && !hasSeen && (
                                <span className="zw-seen" style={{ color: "var(--zw-muted)" }}>Đã gửi</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="zw-composer">
                  {!canReply && (
                    <p className="zw-note is-warn mb-1.5 flex items-center gap-1">
                      <ShieldAlert size={11} /> Bạn chỉ được xem; cần quyền “Trả lời hội thoại Zalo” để gửi tin.
                    </p>
                  )}
                  {canReply && !onShift && (
                    <p className="zw-note is-warn mb-1.5 flex items-center gap-1">
                      <Clock size={11} /> Ngoài ca làm: bạn chỉ gửi được tin trong khung giờ Quản lý kênh đã cấu hình.
                    </p>
                  )}
                  {replyTo && (
                    <div className="zw-reply-bar flex items-center">
                      <span className="zw-quote-name">Trả lời</span>
                      <span className="min-w-0 flex-1 truncate">
                        {replyTo.senderName}: {replyTo.text || "[đính kèm]"}
                      </span>
                      <button className="zw-icon-btn" style={{ width: 22, height: 22 }} onClick={handleCancelReply} title="Huỷ trả lời">
                        <X size={11} />
                      </button>
                    </div>
                  )}
                  <div className="zw-compose-box">
                    <textarea
                      ref={composerRef}
                      className="zw-input"
                      rows={1}
                      placeholder={!canReply ? "Thiếu quyền trả lời hội thoại" : !onShift ? "Ngoài ca làm — không thể gửi tin" : replyTo ? `Trả lời ${replyTo.senderName}…` : isMobile ? "Nhắn tin…" : `Nhắn cho ${selected.name}…`}
                      value={draft}
                      disabled={!canSendNow}
                      onChange={(e) => handleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                    />
                    <button
                      className="zw-send"
                      disabled={!canSendNow || (!draft.trim() && !replyTo) || sending}
                      onClick={() => void handleSend()}
                      title={onShift ? "Gửi (Enter)" : "Ngoài ca làm"}
                    >
                      {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                  </div>
                  <div className="zw-compose-tools">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        event.target.value = "";
                        if (files.length > 0) void sendAttachments(files);
                      }}
                    />
                    <ChatToolbar
                      disabled={!canSendNow}
                      onAddImage={handleAddImage}
                      onAddSticker={handleAddSticker}
                      onOpenEmoji={() => setEmojiPickerOpen(true)}
                      onOpenAttachment={() => fileInputRef.current?.click()}
                      emojiPickerOpen={emojiPickerOpen}
                      onCloseEmoji={() => setEmojiPickerOpen(false)}
                      onEmojiSelect={handleEmojiSelect}
                    />
                    <span className="zw-compose-hint">Enter để gửi · Shift+Enter xuống dòng</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* thông tin hội thoại */}
          {selected && (
            <div className={cn("zw-info", showInfo && "is-open")}>
              <div className="zw-info-head">
                <button
                  className="zw-icon-btn zw-back"
                  onClick={() => setShowInfo(false)}
                  aria-label="Quay lại hội thoại"
                  title="Quay lại hội thoại"
                >
                  <ArrowLeft size={18} />
                </button>
                <span>Thông tin hội thoại</span>
              </div>
              <div className="zw-info-body flex flex-col">
                <div className="zw-info-card flex flex-col items-center">
                  <ConversationAvatar conversation={selected} size={58} />
                  <p className="zw-info-name">{selected.name}</p>
                  <p className="zw-info-sub">{selected.threadType === "group" ? `Nhóm · ${selected.memberCount} thành viên` : "Hội thoại cá nhân"}</p>
                  <p className="zw-info-sub font-mono">{selected.threadId}</p>
                </div>

                <div>
                  <p className="zw-info-label">Ảnh &amp; tệp trong hội thoại</p>
                  <div className="zw-info-media grid grid-cols-3 gap-1">
                    {galleryItems.length === 0 ? (
                      <p className="zw-info-sub col-span-3">Chưa có ảnh nào trong bộ đệm.</p>
                    ) : galleryItems.slice(-9).map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        className="zw-info-thumb"
                        title={item.title || "Xem ảnh"}
                        onClick={() => setGalleryIndex(Math.max(0, galleryItems.length - Math.min(9, galleryItems.length) + index))}
                      >
                        <img src={item.thumb || item.url} alt="" referrerPolicy="no-referrer" loading="lazy" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="zw-info-label">Lịch sử hội thoại</p>
                  <div className="zw-info-box flex items-center">
                    <History size={13} className="text-brand" />
                    <span className="min-w-0 flex-1 truncate">{messages.length} tin trong bộ đệm cầu nối</span>
                  </div>
                  <button
                    className="zw-btn is-primary"
                    disabled={backfillBusy}
                    onClick={() => { void runBackfill(); }}
                  >
                    {backfillBusy ? <Loader2 size={12} className="animate-spin" /> : <History size={12} />}
                    {backfillBusy ? "Đang tải lịch sử…" : "Tải toàn bộ lịch sử"}
                  </button>
                  {backfillNote && <p className="zw-info-sub mt-1">{backfillNote}</p>}
                </div>

                <div>
                  <p className="zw-info-label">Kênh Zalo</p>
                  <div className="zw-info-box flex items-center">
                    <Smartphone size={13} className="text-brand" />
                    <span className="min-w-0 flex-1 truncate">
                      {state.zaloAccounts.find((a) => a.id === selected.accountId)?.label || state.zaloAccounts.find((a) => a.id === selected.accountId)?.name || selected.accountId}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="zw-info-label">Nhân viên phụ trách</p>
                  {canAssign ? (
                    <>
                      <select
                        value={state.zaloAssignments[selected.id]?.staffId ?? ""}
                        onChange={(e) => {
                          const staff = staffOptions.find((s) => s.id === e.target.value);
                          if (!staff) zaloUnassign(selected.id);
                          else zaloAssign(selected.id, { id: staff.id, name: staff.name });
                        }}
                      >
                        <option value="">— Chưa phân công —</option>
                        {staffOptions.map((staff) => (
                          <option key={staff.id} value={staff.id}>{staff.name} · {staff.role}</option>
                        ))}
                      </select>
                      <button
                        className="zw-btn"
                        disabled={state.zaloAssignments[selected.id]?.staffId === currentUser.id}
                        onClick={() => zaloAssign(selected.id, { id: currentUser.id, name: currentUser.name })}
                      >
                        <UserCheck size={12} /> Nhận hội thoại này
                      </button>
                    </>
                  ) : (
                    <p className="zw-info-sub">{state.zaloAssignments[selected.id]?.staffName || "Chưa phân công"}</p>
                  )}
                </div>

                {state.zaloAssignments[selected.id] && (
                  <div className="zw-info-card" style={{ alignItems: "flex-start", textAlign: "left" }}>
                    <p className="zw-info-sub">
                      Gán bởi <span style={{ color: "var(--zw-ink-2)", fontWeight: 600 }}>{state.zaloAssignments[selected.id].by}</span>
                    </p>
                    <p className="zw-info-sub">{new Date(state.zaloAssignments[selected.id].at).toLocaleString("vi-VN")}</p>
                  </div>
                )}

                <div>
                  <p className="zw-info-label">Ca làm đang trực</p>
                  {(() => {
                    const staffId = state.zaloAssignments[selected.id]?.staffId;
                    if (!staffId) return <p className="zw-info-sub">Chưa phân công nên chưa có ca trực.</p>;
                    const shift = shiftNowFor(zaloShifts, staffId, selected.accountId);
                    return shift
                      ? <div className="flex items-center gap-1.5 text-xs" style={{ color: "var(--zw-blue)" }}><CheckCircle2 size={12} /> {shift.start}–{shift.end} · đang trong ca</div>
                      : <div className="zw-info-sub flex items-center gap-1.5"><Clock size={12} /> Ngoài ca làm đã cấu hình</div>;
                  })()}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "channels" && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat label="Kênh đã kết nối" value={`${onlineAccounts}/${state.zaloAccounts.length}`} icon={Wifi} tone="ok" />
            <MiniStat label="Hội thoại" value={String(state.zaloConversations.length)} icon={MessageCircleMore} tone="brand" />
            <MiniStat label="Đã phân công" value={String(assignedCount)} icon={UserCheck} tone="info" />
            <MiniStat label="Tin chưa đọc" value={String(unreadTotal)} icon={Inbox} tone="violet" />
          </div>

          <Card>
            <CardHeader
              title="Tài khoản Zalo cá nhân"
              subtitle="Mỗi kênh là một tài khoản Zalo thật. Lịch sử được tự đồng bộ từ điện thoại khi kết nối (điện thoại cần mở Zalo để xác nhận)."
              icon={Smartphone}
              right={canConnect ? <button className="btn btn-primary btn-sm" onClick={() => setQrOpen(true)}><Plus size={13} /> Thêm kênh</button> : undefined}
            />
            <div className="space-y-2 px-4 pb-4">
              {state.zaloAccounts.length === 0 ? (
                <EmptyState
                  icon={QrCode}
                  title="Chưa có kênh Zalo nào"
                  desc="Bấm “Thêm kênh” để mở một hoặc nhiều mã QR; mỗi mã quét bằng điện thoại đang đăng nhập tài khoản Zalo tương ứng."
                  action={canConnect ? <button className="btn btn-primary btn-sm" onClick={() => setQrOpen(true)}><QrCode size={13} /> Quét QR</button> : undefined}
                />
              ) : state.zaloAccounts.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  sync={state.zaloSync[account.id]}
                  conversations={state.zaloConversations.filter((c) => c.accountId === account.id).length}
                  unread={state.zaloConversations.filter((c) => c.accountId === account.id).reduce((n, c) => n + Number(c.unread ?? 0), 0)}
                  canManage={canManageChannels}
                  canConnect={canConnect}
                  onLabel={(label) => updateLabel(account, label)}
                  onRefresh={() => { void refreshAccount(account.id); }}
                  onSync={() => setConfirm({ kind: "sync", accountId: account.id })}
                  onLogout={() => setConfirm({ kind: "logout", accountId: account.id })}
                  onProxy={() => setProxyAccount(account)}
                />
              ))}
            </div>
          </Card>

          <Card className="p-3">
            <div className="flex items-start gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-warn-soft text-warn"><ShieldAlert size={15} /></span>
              <p className="text-xs leading-relaxed text-muted">
                <span className="font-semibold text-ink-2">Lưu ý an toàn:</span> cầu nối dùng zca-js mô phỏng Zalo Web, không phải API chính thức của Zalo.
                Tài khoản có thể bị cảnh báo hoặc khoá nếu đăng nhập tự động quá nhiều nơi. Chỉ dùng tài khoản nội bộ đã được chủ tài khoản đồng ý,
                không chia sẻ thư mục <code className="rounded bg-surface-3 px-1">apps/zalo-bridge/.data</code> cho người khác.
              </p>
            </div>
          </Card>
        </div>
      )}

      {tab === "team" && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat label="Nhân viên chat Zalo" value={String(zaloChatStaff.length)} icon={Users} tone="info" />
            <MiniStat label="Ca đang bật" value={String(zaloShifts.filter((s) => s.active).length)} icon={CalendarClock} tone="ok" />
            <MiniStat label="Hội thoại đã gán" value={String(assignedCount)} icon={UserCheck} tone="brand" />
            <MiniStat label="Kênh đang quản lý" value={String(state.zaloAccounts.length)} icon={Smartphone} tone="violet" />
          </div>

          <Card>
            <CardHeader
              title="Ca làm của nhân viên chat"
              subtitle="Chỉ nhân viên có vai trò “Nhân viên chat Zalo” mới được xếp ca; các vai trò khác không có ca làm."
              icon={CalendarClock}
              right={canManageShifts ? (
                <button className="btn btn-primary btn-sm" onClick={() => openShiftEditor(null)}>
                  <Plus size={13} /> Thêm ca làm
                </button>
              ) : undefined}
            />
            <div className="px-4 pb-4">
              {zaloShifts.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="Chưa cấu hình ca làm"
                  desc={zaloChatStaff.length === 0
                    ? "Chưa có nhân viên chat Zalo. Vào M10 · IAM gán vai trò “Nhân viên chat Zalo” rồi quay lại xếp ca."
                    : "Xếp ca để nhân viên biết khung giờ trực và Quản lý kênh theo dõi người phụ trách từng kênh."}
                  action={canManageShifts && zaloChatStaff.length > 0
                    ? <button className="btn btn-primary btn-sm" onClick={() => openShiftEditor(null)}><Plus size={13} /> Thêm ca đầu tiên</button>
                    : undefined}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-base text-xs">
                    <thead>
                      <tr className="text-left text-[0.68rem] uppercase tracking-wide text-muted">
                        <th className="py-2 pr-3">Nhân viên</th>
                        <th className="py-2 pr-3">Kênh</th>
                        <th className="py-2 pr-3">Ngày</th>
                        <th className="py-2 pr-3">Giờ</th>
                        <th className="py-2 pr-3">Trạng thái</th>
                        <th className="py-2 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {zaloShifts.map((shift) => {
                        const accounts = shift.accountIds
                          .map((id) => state.zaloAccounts.find((a) => a.id === id))
                          .filter((a): a is ZaloAccount => Boolean(a));
                        return (
                          <tr key={shift.id} className="border-t border-line/70">
                            <td className="py-2.5 pr-3">
                              <p className="font-medium text-ink">{shift.staffName}</p>
                              <p className="text-[0.62rem] text-muted">{shift.note || "—"}</p>
                            </td>
                            <td className="py-2.5 pr-3">
                              <span className="text-[0.7rem] text-ink-2">
                                {accounts.length === 0 ? "Tất cả kênh" : accounts.map((a) => a.label || a.name).join(", ")}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-[0.7rem] text-ink-2">
                              {shift.weekdays.slice().sort((a, b) => a - b).map((d) => WEEKDAYS.find((w) => w.value === d)?.label ?? d).join(", ")}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[0.7rem] text-ink-2">{shift.start}–{shift.end}</td>
                            <td className="py-2.5 pr-3">
                              <ToneChip label={shift.active ? "Đang bật" : "Tạm dừng"} tone={shift.active ? "ok" : "slate"} dot />
                            </td>
                            <td className="py-2.5 text-right">
                              {canManageShifts ? (
                                <span className="inline-flex gap-1">
                                  <button className="btn btn-sm btn-ghost" onClick={() => openShiftEditor(shift)}><Pencil size={12} /></button>
                                  <button className="btn btn-sm btn-ghost text-danger" onClick={() => zaloDeleteShift(shift.id)}><Trash2 size={12} /></button>
                                </span>
                              ) : <span className="text-[0.62rem] text-muted">Chỉ xem</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Nhân viên & phân công" subtitle="Ai đang phụ trách bao nhiêu hội thoại, thuộc vai trò nào." icon={Users} />
            <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2 xl:grid-cols-3">
              {staffOptions.length === 0 ? (
                <div className="sm:col-span-2 xl:col-span-3">
                  <EmptyState icon={Users} title="Chưa có nhân viên" desc="Tạo tài khoản trong M10 · IAM rồi gán vai trò “Nhân viên chat Zalo” hoặc “Quản lý kênh Zalo”." />
                </div>
              ) : staffOptions.map((staff) => {
                const assigned = Object.values(state.zaloAssignments).filter((a) => a.staffId === staff.id).length;
                const shifts = zaloShifts.filter((s) => s.staffId === staff.id && s.active);
                const onShift = shifts.some((s) => {
                  const now = new Date();
                  const weekday = now.getDay() === 0 ? 7 : now.getDay();
                  const minutes = now.getHours() * 60 + now.getMinutes();
                  const [h1, m1] = s.start.split(":").map(Number);
                  const [h2, m2] = s.end.split(":").map(Number);
                  return s.weekdays.includes(weekday) && minutes >= h1 * 60 + m1 && minutes <= h2 * 60 + m2;
                });
                return (
                  <div key={staff.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-info-soft text-xs font-semibold text-info">{initials(staff.name)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{staff.name}</p>
                      <p className="truncate text-[0.62rem] text-muted">{staff.role}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[0.62rem] text-muted">
                        <MessageCircleMore size={9} /> {assigned} hội thoại
                        {shifts.length > 0 && <><span>·</span><Clock size={9} />{shifts.length} ca</>}
                        {onShift && <ToneChip label="Đang trực" tone="ok" dot />}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {tab === "bridge" && (
        <BridgePanel
          url={bridgeUrl}
          bridge={bridge}
          onSave={(url) => {
            if (!canManageChannels) {
              requirePermission("zalo.channels.manage", "Thay đổi địa chỉ cầu nối Zalo");
              return;
            }
            storeBridgeUrl(url);
            zaloSetBridgeUrl(url);
            addToast({ title: "Đã lưu địa chỉ cầu nối", body: url, severity: "P3", route: "/zalo-hub" });
          }}
          onReload={() => { void reload(); }}
          onOpenLogin={() => canConnect ? setQrOpen(true) : requirePermission("zalo.accounts.connect", "Kết nối tài khoản Zalo")}
        />
      )}

      <QrLoginModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        bridgeUrl={bridgeUrl}
        onConnected={() => { void reload(); }}
      />

      <ProxyModal
        open={Boolean(proxyAccount)}
        account={proxyAccount}
        bridgeUrl={bridgeUrl}
        onClose={() => setProxyAccount(null)}
        onSaved={() => {
          addToast({
            title: "Đã cập nhật proxy cho kênh",
            body: "Cấu hình được áp dụng khi cầu nối tạo mã QR, khôi phục phiên hoặc kết nối lại.",
            severity: "P3",
            route: "/zalo-hub",
          });
          void reload();
        }}
      />

      <ShiftModal
        open={shiftOpen}
        onClose={() => setShiftOpen(false)}
        accounts={state.zaloAccounts}
        staff={zaloChatStaff}
        initial={editingShift}
        onSave={(value) => {
          const saved = zaloSaveShift(value);
          if (saved) setShiftOpen(false);
          return saved;
        }}
        canSave={canManageShifts}
      />

      {/* Chọn biểu tượng cảm xúc (mở từ toolbar hoặc menu tin nhắn) */}
      {emojiPickerOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2" onClick={() => setEmojiPickerOpen(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setEmojiPickerOpen(false)} />
          <EmojiPicker open={emojiPickerOpen} onClose={() => setEmojiPickerOpen(false)} onSelect={handleEmojiSelect} />
        </div>
      )}

      {/* Menu chuột phải trên tin nhắn */}
      {contextMenu && (
        <div className="fixed z-[100]" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={closeContextMenu}>
          <div className="zw-ctx-menu">
            <div className="zw-ctx-react">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  title={`Thả ${emoji}`}
                  onClick={(e) => { e.stopPropagation(); handleToggleReaction(contextMenu.message.id, emoji); closeContextMenu(); }}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); handleReplyTo(contextMenu.message); closeContextMenu(); }}
              className="zw-ctx-item"
            >
              <Reply size={14} /> Trả lời
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setEmojiPickerOpen(true); closeContextMenu(); }}
              className="zw-ctx-item"
            >
              <Smile size={14} /> Thêm cảm xúc
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(contextMenu.message.text || "").then(() => {
                  addToast({ title: "Đã sao chép nội dung tin nhắn", severity: "P3", route: "/zalo-hub" });
                }).catch(() => {
                  addToast({ title: "Trình duyệt chặn sao chép", body: "Hãy bôi đen rồi Ctrl+C.", severity: "P3", route: "/zalo-hub" });
                });
                closeContextMenu();
              }}
              className="zw-ctx-item"
            >
              <Copy size={14} /> Sao chép
            </button>
            {contextMenu.message.attachments.some((a) => a.kind === "image" && (a.url || a.thumb)) && (
              <button
                onClick={(e) => { e.stopPropagation(); openImage(contextMenu.message.attachments.find((a) => a.kind === "image")?.url); closeContextMenu(); }}
                className="zw-ctx-item"
              >
                <ImageIcon size={14} /> Xem ảnh
              </button>
            )}
            {contextMenu.message.attachments.some((a) => a.url) && (
              <a
                onClick={(e) => { e.stopPropagation(); closeContextMenu(); }}
                href={contextMenu.message.attachments.find((a) => a.url)?.url}
                download={contextMenu.message.attachments.find((a) => a.url)?.title || "zalo-tep"}
                target="_blank"
                rel="noreferrer noopener"
                className="zw-ctx-item"
              >
                <Download size={14} /> Tải xuống
              </a>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); handlePinMessage(); }}
              className="zw-ctx-item"
            >
              <MapPin size={14} /> {pinnedBy[selected?.id ?? ""] === contextMenu.message.id ? "Bỏ ghim tin nhắn" : "Ghim tin nhắn"}
            </button>
            {contextMenu.message.isSelf && (
              <button
                onClick={(e) => { e.stopPropagation(); void handleRecallMessage(contextMenu.message); }}
                className="zw-ctx-item is-danger"
              >
                <Trash2 size={14} /> Thu hồi tin nhắn
              </button>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); handleDeleteOwnMessage(); }}
              className="zw-ctx-item is-danger"
            >
              <X size={14} /> Xoá khỏi máy
            </button>
          </div>
        </div>
      )}

      {/* Xem ảnh toàn màn hình như Zalo */}
      {galleryIndex !== null && galleryItems.length > 0 && (
        <ImageViewer
          items={galleryItems}
          index={Math.min(galleryIndex, galleryItems.length - 1)}
          onIndexChange={setGalleryIndex}
          onClose={() => setGalleryIndex(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => { void runConfirmed(); }}
        title={confirm?.kind === "logout" ? "Ngắt kết nối tài khoản Zalo?" : `Đồng bộ lịch sử ${syncDays} ngày?`}
        body={confirm?.kind === "logout"
          ? "Phiên đăng nhập và bộ đệm hội thoại của kênh này trên cầu nối sẽ bị xoá. Bạn có thể quét QR lại sau. Thao tác không ảnh hưởng ứng dụng Zalo trên điện thoại."
          : `Cầu nối sẽ xin Zalo đồng bộ tin nhắn ${syncDays} ngày gần nhất. Zalo có thể yêu cầu bạn xác nhận trên ứng dụng điện thoại. Thao tác có thể mất vài chục giây.`}
        extra={confirm?.kind === "sync" ? (
          <label className="mt-3 block text-xs">
            <span className="mb-1 block font-medium text-muted">Khoảng thời gian lấy từ điện thoại</span>
            <select
              className="input h-9"
              value={syncDays}
              onChange={(event) => setSyncDays(Number(event.target.value) || 30)}
            >
              <option value={7}>7 ngày</option>
              <option value={14}>14 ngày</option>
              <option value={30}>30 ngày</option>
              <option value={90}>90 ngày (khuyến nghị)</option>
              <option value={180}>180 ngày</option>
              <option value={365}>365 ngày</option>
            </select>
            <span className="mt-1 block text-[0.66rem] text-muted">
              Càng nhiều ngày càng lâu và tốn dung lượng; điện thoại phải đang mở Zalo.
            </span>
          </label>
        ) : undefined}
        confirmLabel={confirmBusy ? "Đang xử lý…" : confirm?.kind === "logout" ? "Ngắt kết nối" : "Đồng bộ"}
        tone={confirm?.kind === "logout" ? "danger" : "brand"}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Thành phần nhỏ                                                     */
/* ------------------------------------------------------------------ */

function MiniStat({ label, value, icon: Icon, tone }: {
  label: string; value: string; icon: React.ComponentType<{ size?: number | string; className?: string }>; tone: string;
}) {
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
        <Icon size={16} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[0.66rem] font-medium uppercase tracking-wide text-muted">{label}</p>
        <p className="font-display text-lg font-semibold leading-tight text-ink tabular">{value}</p>
      </div>
    </Card>
  );
}

function ConversationAvatar({ conversation, size = 38 }: { conversation: ZaloConversation; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (conversation.avatar && !broken) {
    return (
      <img
        src={conversation.avatar}
        alt={conversation.name}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold"
      style={{
        width: size, height: size,
        background: conversation.threadType === "group" ? "var(--violet-soft)" : "var(--zw-blue-soft, var(--info-soft))",
        color: conversation.threadType === "group" ? "var(--violet)" : "var(--zw-blue, var(--info))",
        fontSize: Math.max(10, size * 0.32),
      }}
    >
      {conversation.threadType === "group" ? <Users size={size * 0.45} /> : initials(conversation.name)}
    </span>
  );
}

/** Màn hình hẹp (< 1024px): dùng bố cục chat toàn màn hình giống Zalo trên điện thoại. */
function useIsMobile(maxWidth = 1023) {
  const query = `(max-width: ${maxWidth}px)`;
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(query);
    const onChange = () => setIsMobile(mql.matches);
    setIsMobile(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return isMobile;
}

function AssignmentPill({ conversationId, assignment, canAssign, onRemove }: {
  conversationId: string; assignment?: { staffName: string }; canAssign: boolean; onRemove: () => void;
}) {
  if (!assignment) {
    return <span className="hidden shrink-0 text-[0.66rem] text-muted sm:block" title={conversationId}>Chưa phân công</span>;
  }
  return (
    <span className="zw-assign-pill flex shrink-0 items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-[0.66rem] text-info" title={`Phụ trách: ${assignment.staffName}`}>
      <UserCheck size={10} />
      <span className="max-w-[90px] truncate">{assignment.staffName}</span>
      {canAssign && <button className="rounded-full p-0.5 hover:bg-info/15" onClick={onRemove} title="Bỏ phân công"><X size={9} /></button>}
    </span>
  );
}

const QUICK_REACTIONS = ["👍", "❤️", "😆", "😮", "😢", "😡"];

/** Thanh cảm xúc nhanh hiện khi rê chuột lên tin nhắn (giống Zalo Web). */
function QuickReactions({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button className="zw-msg-action" title="Thêm cảm xúc" onClick={() => setOpen((v) => !v)}>
        <Smile size={13} />
      </button>
      {open && (
        <span className="zw-quick-react">
          {QUICK_REACTIONS.map((emoji) => (
            <button key={emoji} onClick={() => { onPick(emoji); setOpen(false); }}>{emoji}</button>
          ))}
        </span>
      )}
    </span>
  );
}

function MessageBubble({ message, album, compact, groupEnd, threadType, conversationName, actions, onOpenImage }: {
  message: ZaloMessage; album?: ImageAlbum; compact: boolean; groupEnd: boolean; threadType: "user" | "group"; conversationName: string;
  actions?: React.ReactNode; onOpenImage?: (url?: string) => void;
}) {
  const self = message.isSelf;
  const mediaOnly = message.kind !== "system"
    && !message.text
    && message.attachments.length > 0
    && message.attachments.every((a) => a.kind === "image" || a.kind === "video" || a.kind === "sticker");
  const imageAttachments = message.attachments.filter((attachment) => attachment.kind === "image");
  // Một tin có nhiều ảnh (album từ Zalo) cũng hiển thị thành lưới gọn.
  const albumImages = album?.images ?? (imageAttachments.length > 1 && imageAttachments.length === message.attachments.length
    ? imageAttachments
    : null);
  const displayedAt = album ? new Date(album.time).toISOString() : message.at;
  return (
    <div className={cn("zw-msg", self ? "is-self justify-end" : "is-peer justify-start", compact && "is-compact", groupEnd && "is-group-end")}>
      {!self && (
        <span className={cn("zw-msg-avatar", !groupEnd && "is-hidden")}>
          {initials(message.senderName || "?")}
        </span>
      )}
      <div className="zw-msg-body flex flex-col">
        {!self && threadType === "group" && !compact && (
          <p className="zw-sender">{message.senderName && message.senderName !== "Bạn" ? message.senderName : conversationName}</p>
        )}
        <div className={cn("zw-bubble", mediaOnly && "is-media")}>
          {message.quote && (
            <div className="zw-quote">
              <p className="zw-quote-name"><Reply size={10} className="inline" /> {message.quote.senderName || "Trích dẫn"}</p>
              <p className="zw-quote-text">{message.quote.text}</p>
            </div>
          )}
          {message.kind === "system" ? (
            <p style={{ fontStyle: "italic", color: "var(--zw-muted)" }}>{message.text || "[Thông báo hệ thống]"}</p>
          ) : (
            <>
              {message.text && <p style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{message.text}</p>}
              {message.attachments.length > 0 && (
                <div className={cn("space-y-1.5", message.text && "mt-1.5")}>
                  {albumImages ? (
                    <AlbumGrid images={albumImages} onOpenImage={onOpenImage} />
                  ) : message.attachments.map((attachment, index) => (
                    <AttachmentView
                      key={`${message.id}-${index}`}
                      attachment={attachment}
                      self={self}
                      onOpenImage={() => onOpenImage?.(attachment.url || attachment.thumb)}
                    />
                  ))}
                </div>
              )}
              {!message.text && message.attachments.length === 0 && (
                <p style={{ fontSize: 12, fontStyle: "italic", color: "var(--zw-muted)" }}>
                  {message.rawType?.startsWith("sync:") ? "[Tin nhắn cũ không có nội dung]" : "[Tin nhắn chưa hỗ trợ hiển thị]"}
                </p>
              )}
            </>
          )}
          <p className="zw-bubble-time">{fmtTime(displayedAt)}</p>
        </div>
        {actions && (
          <div className={cn("zw-msg-actions items-center", self ? "is-self" : "is-peer")}>{actions}</div>
        )}
      </div>
    </div>
  );
}

/** Lưới ảnh gọn cho cụm 2 ảnh trở lên (giống album Zalo). */
function AlbumGrid({ images, onOpenImage }: { images: ZaloAttachment[]; onOpenImage?: (url?: string) => void }) {
  const shown = images.slice(0, 4);
  const extra = images.length - shown.length;
  return (
    <div className={cn("zw-album", shown.length === 3 && "is-3")}>
      {shown.map((attachment, index) => (
        <button
          key={`${attachment.url || attachment.thumb || "image"}-${index}`}
          type="button"
          className="zw-album-item"
          onClick={() => onOpenImage?.(attachment.url || attachment.thumb)}
          title={extra > 0 && index === shown.length - 1 ? `Xem thêm ${extra} ảnh` : "Xem ảnh lớn"}
        >
          <img
            src={attachment.thumb || attachment.url}
            alt={attachment.title || "Hình ảnh"}
            referrerPolicy="no-referrer"
            loading="lazy"
          />
          {extra > 0 && index === shown.length - 1 && <span className="zw-album-more">+{extra}</span>}
        </button>
      ))}
    </div>
  );
}

function AttachmentView({ attachment, self, onOpenImage }: {
  attachment: ZaloAttachment; self: boolean; onOpenImage?: () => void;
}) {
  const linkClass = cn("zw-attach", self && "is-self");

  switch (attachment.kind) {
    case "image":
      return (
        <button type="button" className="zw-attach-image" onClick={onOpenImage} title="Xem ảnh lớn">
          <img
            src={attachment.thumb || attachment.url}
            alt={attachment.title || "Hình ảnh"}
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        </button>
      );
    case "sticker":
      return attachment.thumb
        ? <img src={attachment.thumb} alt="Nhãn dán" referrerPolicy="no-referrer" className="h-24 w-24 object-contain" />
        : <span className="inline-flex items-center gap-1 text-xs text-muted"><Sticker size={12} /> Nhãn dán</span>;
    case "video":
      return attachment.thumb
        ? (
          <a href={attachment.url} target="_blank" rel="noreferrer noopener" className="relative block">
            <img src={attachment.thumb} alt={attachment.title || "Video"} referrerPolicy="no-referrer" className="max-h-64 rounded-lg object-cover" />
            <span className="absolute inset-0 grid place-items-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white"><Video size={18} /></span></span>
          </a>
        )
        : <a href={attachment.url} target="_blank" rel="noreferrer noopener" className={linkClass}><Video size={13} /> {attachment.title || "Video"}</a>;
    case "voice":
      return attachment.url
        ? <audio controls src={attachment.url} className="h-8 max-w-[220px]" />
        : <span className="inline-flex items-center gap-1 text-xs text-muted"><Mic size={12} /> Tin nhắn thoại</span>;
    case "file":
      return (
        <a href={attachment.url} target="_blank" rel="noreferrer noopener" className={linkClass} download>
          <FileText size={14} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{attachment.title || "Tệp đính kèm"}</span>
            <span className="zw-attach-sub">{formatBytes(attachment.size) || attachment.mime || "Tệp"}</span>
          </span>
          <Download size={12} />
        </a>
      );
    case "link":
      return (
        <a href={attachment.url} target="_blank" rel="noreferrer noopener" className={linkClass}>
          <Link2 size={14} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{attachment.title || attachment.url || "Liên kết"}</span>
            {attachment.description && <span className="zw-attach-sub">{attachment.description}</span>}
          </span>
          <ExternalLink size={11} />
        </a>
      );
    case "location":
      return (
        <a
          href={attachment.lat && attachment.lng ? `https://maps.google.com/?q=${attachment.lat},${attachment.lng}` : undefined}
          target="_blank"
          rel="noreferrer noopener"
          className={linkClass}
        >
          <MapPin size={14} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{attachment.title || "Vị trí"}</span>
            {attachment.description && <span className="zw-attach-sub">{attachment.description}</span>}
          </span>
        </a>
      );
    default:
      return (
        <span className={linkClass}>
          {attachment.kind === "doodle" ? <Pencil size={13} /> : <ImageIcon size={13} />}
          <span className="truncate">{attachment.title || "Tệp đính kèm"}</span>
        </span>
      );
  }
}

/* ------------------------------------------------------------------ */
/*  Hàng tài khoản                                                     */
/* ------------------------------------------------------------------ */

function AccountRow({
  account, sync, conversations, unread, canManage, canConnect, onLabel, onRefresh, onSync, onLogout, onProxy,
}: {
  account: ZaloAccount;
  sync?: ZaloSyncEvent;
  conversations: number;
  unread: number;
  canManage: boolean;
  canConnect: boolean;
  onLabel: (label: string) => void;
  onRefresh: () => void;
  onSync: () => void;
  onLogout: () => void;
  onProxy: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(account.label ?? "");
  const [broken, setBroken] = useState(false);
  const meta = ACCOUNT_STATUS[account.status] ?? ACCOUNT_STATUS.DISCONNECTED;

  const syncing = account.syncStatus === "running" || sync?.phase === "start" || sync?.phase === "progress";
  const progress = sync?.type === "messages" && sync.totalConversations
    ? Math.min(100, Math.round(((sync.conversations ?? 0) / sync.totalConversations) * 100))
    : null;
  const syncText =
    sync?.phase === "progress" && sync.type === "device_status"
      ? sync.label || "Đang chờ điện thoại…"
      : sync?.phase === "progress" && sync.type === "conversations"
        ? `Đang lấy danh sách hội thoại${sync.total ? ` (${sync.total})` : ""}…`
        : sync?.phase === "progress" && sync.type === "messages"
          ? `Đang tải tin ${sync.conversations ?? 0}/${sync.totalConversations ?? 0} hội thoại · ${sync.messages ?? 0} tin`
          : "Đang đồng bộ lịch sử từ điện thoại…";
  const doneText = sync?.phase === "done"
    ? `Đã đồng bộ ${sync.messages ?? 0} tin từ điện thoại · ${sync.at ? timeAgo(sync.at) : "vừa xong"}`
    : null;

  useEffect(() => { setLabel(account.label ?? ""); }, [account.label]);

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-3">
        {account.avatar && !broken ? (
          <img src={account.avatar} alt={account.name} width={42} height={42} referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-[42px] w-[42px] shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">{initials(account.name)}</span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {editing ? (
              <span className="flex items-center gap-1">
                <input
                  className="input h-7 w-44 text-xs"
                  value={label}
                  autoFocus
                  onChange={(e) => setLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { onLabel(label); setEditing(false); }
                    if (e.key === "Escape") { setLabel(account.label ?? ""); setEditing(false); }
                  }}
                  placeholder="Nhãn nội bộ, ví dụ Zalo CSKH 1"
                />
                <button className="btn btn-sm btn-primary" onClick={() => { onLabel(label); setEditing(false); }}>Lưu</button>
                <button className="btn btn-sm btn-ghost" onClick={() => { setLabel(account.label ?? ""); setEditing(false); }}>Huỷ</button>
              </span>
            ) : (
              <>
                <p className="text-sm font-semibold text-ink">{account.label || account.name}</p>
                {account.label && <span className="text-[0.66rem] text-muted">({account.name})</span>}
                {canManage && <button className="rounded p-0.5 text-muted hover:text-brand" onClick={() => setEditing(true)} title="Đổi nhãn kênh"><Pencil size={11} /></button>}
              </>
            )}
            <ToneChip label={meta.label} tone={meta.tone} dot />
            {unread > 0 && <ToneChip label={`${unread} chưa đọc`} tone="brand" />}
            {syncing && <ToneChip label="Đang đồng bộ" tone="info" dot />}
            {account.proxy?.enabled && (
              <ToneChip label={`Proxy ${account.proxy.host}:${account.proxy.port}`} tone="info" />
            )}
          </div>
          <p className="mt-0.5 truncate text-[0.68rem] text-muted">
            uid <span className="font-mono">{account.uid}</span>
            {account.phone ? ` · ${account.phone}` : ""} · {conversations} hội thoại
            {account.lastConnectedAt ? ` · kết nối ${timeAgo(account.lastConnectedAt)}` : ""}
          </p>
          {syncing ? (
            <div className="mt-1.5 max-w-sm space-y-1">
              <p className="flex items-center gap-1 text-[0.66rem] text-info"><Loader2 size={11} className="animate-spin" /> {syncText}</p>
              {progress !== null && (
                <div className="h-1 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-info transition-all" style={{ width: `${progress}%` }} />
                </div>
              )}
              <p className="text-[0.6rem] text-muted">Mở Zalo trên điện thoại và bấm xác nhận nếu ứng dụng hỏi.</p>
            </div>
          ) : (
            <p className="mt-0.5 text-[0.64rem]">
              {account.syncStatus === "error" ? (
                <span className="text-danger" title={account.syncError ?? ""}>Đồng bộ lỗi: {account.syncError || sync?.error || "không rõ nguyên nhân"}</span>
              ) : (
                <span className="text-muted">
                  {doneText ?? (account.lastSyncedAt
                    ? `Đồng bộ lần cuối ${timeAgo(account.lastSyncedAt)}${account.lastSyncCount ? ` · ${account.lastSyncCount} tin` : ""}`
                    : "Chưa đồng bộ lịch sử từ điện thoại")}
                </span>
              )}
            </p>
          )}
          {account.error && <p className="mt-0.5 text-[0.66rem] text-danger">{account.error}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button className="btn btn-sm" onClick={onRefresh} disabled={!canConnect && !canManage} title="Tải lại danh bạ từ Zalo">
            <RefreshCw size={12} /> Làm mới
          </button>
          <button className="btn btn-sm" onClick={onSync} disabled={!canManage && !canConnect} title="Đồng bộ lịch sử 30 ngày">
            <Download size={12} /> Đồng bộ
          </button>
          <button className="btn btn-sm" onClick={onProxy} disabled={!canManage} title="Cấu hình proxy tĩnh cho kênh này">
            <Network size={12} /> Proxy
          </button>
          <button className="btn btn-sm btn-danger" onClick={onLogout} disabled={!canManage} title="Ngắt phiên trên máy này">
            <LogOut size={12} /> Ngắt
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal quét QR                                                      */
/* ------------------------------------------------------------------ */

const LOGIN_STATUS: Record<string, { label: string; tone: string }> = {
  WAITING_QR: { label: "Đang chờ quét mã", tone: "warn" },
  SCANNED: { label: "Đã quét — chờ xác nhận", tone: "warn" },
  CONNECTING: { label: "Đang kết nối…", tone: "warn" },
  CONNECTED: { label: "Đã kết nối", tone: "ok" },
  EXPIRED: { label: "Mã QR đã hết hạn", tone: "danger" },
  DECLINED: { label: "Đã từ chối trên điện thoại", tone: "danger" },
  CANCELLED: { label: "Đã huỷ", tone: "slate" },
  ERROR: { label: "Lỗi kết nối", tone: "danger" },
};

function LoginQrCard({ login, index, busy, onCancel, onRetry }: {
  login: ZaloLoginState; index: number; busy: boolean;
  onCancel: () => void; onRetry: () => void;
}) {
  const meta = LOGIN_STATUS[login.status] ?? LOGIN_STATUS.ERROR;
  const active = !TERMINAL_LOGIN.has(login.status);
  const failed = TERMINAL_LOGIN.has(login.status) && login.status !== "CONNECTED";

  return (
    <div className="rounded-xl border border-line bg-surface-2/60 p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-xs font-semibold text-ink">{login.label || `Tài khoản ${index + 1}`}</p>
          <ToneChip label={meta.label} tone={meta.tone} dot />
        </div>
        {active && (
          <button className="btn btn-ghost btn-icon btn-sm shrink-0" onClick={onCancel} title="Huỷ mã QR này">
            <X size={14} />
          </button>
        )}
        {failed && (
          <button className="btn btn-sm shrink-0" onClick={onRetry} disabled={busy}>
            <RefreshCw size={12} /> Tạo lại
          </button>
        )}
      </div>

      <div className="grid place-items-center rounded-lg border border-line bg-white p-2">
        {login.qr ? (
          <img src={login.qr} alt={`Mã QR ${login.label || index + 1}`} className="h-[190px] w-[190px] object-contain" />
        ) : login.status === "CONNECTED" ? (
          <div className="grid h-[190px] w-[190px] place-items-center text-center">
            <div>
              <CheckCircle2 size={34} className="mx-auto mb-2 text-ok" />
              <p className="text-xs font-semibold text-ink">Đã kết nối</p>
              <p className="mt-1 text-[0.66rem] text-muted">{login.scannedName || "Kênh đã sẵn sàng trong hộp thư."}</p>
            </div>
          </div>
        ) : (
          <div className="grid h-[190px] w-[190px] place-items-center text-center text-[0.68rem] text-muted">
            <div>
              <QrCode size={30} className="mx-auto mb-2" />
              Chưa có mã QR
            </div>
          </div>
        )}
      </div>

      <p className="mt-2 text-[0.64rem] leading-relaxed text-muted">
        {login.status === "WAITING_QR" && "Quét bằng Zalo trên điện thoại đang đăng nhập tài khoản này."}
        {login.status === "SCANNED" && `${login.scannedName ? `${login.scannedName}: ` : ""}bấm “Đăng nhập” trên điện thoại để hoàn tất.`}
        {login.status === "CONNECTING" && "Zalo đang thiết lập phiên, chờ trong giây lát."}
        {login.status === "CONNECTED" && "Đang nghe tin và tự đồng bộ lịch sử 30 ngày gần nhất — mở Zalo trên điện thoại để xác nhận nếu được hỏi."}
        {failed && "Mã đã hết hiệu lực — bấm “Tạo lại” để lấy mã mới."}
      </p>
      {login.error && <p className="mt-1 text-[0.66rem] text-danger">{login.error}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Proxy tĩnh cho kênh Zalo                                           */
/* ------------------------------------------------------------------ */

type ProxyForm = {
  protocol: "http" | "https";
  host: string;
  port: string;
  username: string;
  password: string;
};

const EMPTY_PROXY_FORM: ProxyForm = { protocol: "http", host: "", port: "", username: "", password: "" };

/** Đổ cấu hình đang lưu vào form; mật khẩu luôn để trống (không trả về trình duyệt). */
function proxyFormFrom(summary?: ZaloProxySummary | null): ProxyForm {
  if (!summary?.enabled) return { ...EMPTY_PROXY_FORM };
  return {
    protocol: summary.protocol === "https" ? "https" : "http",
    host: summary.host,
    port: summary.port ? String(summary.port) : "",
    username: summary.username ?? "",
    password: "",
  };
}

/** Form → payload gửi cầu nối. `null` = không dùng proxy. */
function proxyInputFrom(form: ProxyForm, keepPassword = true): ZaloProxyInput | null {
  const host = form.host.trim();
  if (!host) return null;
  return {
    enabled: true,
    protocol: form.protocol,
    host,
    port: form.port.trim(),
    username: form.username.trim() || undefined,
    password: form.password || undefined,
    keepPassword: keepPassword && !form.password,
  };
}

function proxyFieldError(form: ProxyForm): string | null {
  if (!form.host.trim()) return null;
  if (!form.port.trim()) return "Chưa nhập cổng proxy (ví dụ 8080).";
  const port = Number(form.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return "Cổng proxy phải là số từ 1 đến 65535.";
  return null;
}

function ProxyFields({ form, onChange, disabled }: {
  form: ProxyForm;
  onChange: (next: ProxyForm) => void;
  disabled?: boolean;
}) {
  const set = (patch: Partial<ProxyForm>) => onChange({ ...form, ...patch });
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_6rem]">
        <label className="block">
          <span className="mb-1 block text-[0.66rem] font-medium text-muted">Giao thức</span>
          <select
            className="input"
            value={form.protocol}
            disabled={disabled}
            onChange={(e) => set({ protocol: e.target.value === "https" ? "https" : "http" })}
          >
            <option value="http">HTTP</option>
            <option value="https">HTTPS</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.66rem] font-medium text-muted">Host / IP proxy</span>
          <input
            className="input"
            value={form.host}
            disabled={disabled}
            autoComplete="off"
            placeholder="113.161.1.10 hoặc proxy.vn"
            onChange={(e) => set({ host: e.target.value })}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.66rem] font-medium text-muted">Cổng</span>
          <input
            className="input"
            value={form.port}
            disabled={disabled}
            inputMode="numeric"
            placeholder="8080"
            onChange={(e) => set({ port: e.target.value.replace(/[^\d]/g, "").slice(0, 5) })}
          />
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[0.66rem] font-medium text-muted">Tên đăng nhập (nếu có)</span>
          <input
            className="input"
            value={form.username}
            disabled={disabled}
            autoComplete="off"
            placeholder="Không bắt buộc"
            onChange={(e) => set({ username: e.target.value })}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.66rem] font-medium text-muted">Mật khẩu proxy (nếu có)</span>
          <input
            className="input"
            type="password"
            value={form.password}
            disabled={disabled}
            autoComplete="new-password"
            placeholder="Không bắt buộc"
            onChange={(e) => set({ password: e.target.value })}
          />
        </label>
      </div>
    </div>
  );
}

function ProxyTestLine({ result, testing }: { result: ZaloProxyTestResult | null; testing: boolean }) {
  if (testing) {
    return (
      <p className="flex items-center gap-1 text-[0.68rem] text-muted">
        <Loader2 size={11} className="animate-spin" /> Đang gọi thử qua proxy…
      </p>
    );
  }
  if (!result) return null;
  return result.ok ? (
    <p className="flex flex-wrap items-center gap-1 text-[0.68rem] text-ok">
      <CheckCircle2 size={11} /> Proxy hoạt động
      {result.ip ? <>· IP thoát <span className="font-semibold">{result.ip}</span></> : null}
      {result.latencyMs ? ` · ${result.latencyMs} ms` : ""}
    </p>
  ) : (
    <p className="flex items-start gap-1 text-[0.68rem] text-danger">
      <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {result.error || "Proxy không hoạt động."}
    </p>
  );
}

function QrLoginModal({ open, onClose, bridgeUrl, onConnected }: {
  open: boolean; onClose: () => void; bridgeUrl: string; onConnected: () => void;
}) {
  const [label, setLabel] = useState("");
  const [logins, setLogins] = useState<ZaloLoginState[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showProxy, setShowProxy] = useState(false);
  const [proxyForm, setProxyForm] = useState<ProxyForm>(EMPTY_PROXY_FORM);
  const [proxyTest, setProxyTest] = useState<ZaloProxyTestResult | null>(null);
  const [testing, setTesting] = useState(false);
  const completedRef = useRef<Set<string>>(new Set());

  const start = async (prefill?: string) => {
    const fieldError = proxyFieldError(proxyForm);
    if (fieldError) { setError(fieldError); return; }
    setBusy(true);
    setError(null);
    const finalLabel = (prefill ?? label).trim();
    try {
      const result = await bridgeStartLogin(finalLabel || undefined, proxyInputFrom(proxyForm, false), bridgeUrl);
      setLogins((prev) => [{
        id: result.loginId,
        label: finalLabel || `Tài khoản ${prev.length + 1}`,
        status: result.status,
        qr: result.qr,
        scannedName: "",
        scannedAvatar: "",
        error: null,
      }, ...prev]);
      setLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) {
      setLogins([]);
      setLabel("");
      setError(null);
      setBusy(false);
      setShowProxy(false);
      setProxyForm(EMPTY_PROXY_FORM);
      setProxyTest(null);
      setTesting(false);
      completedRef.current = new Set();
    }
  }, [open]);

  const testProxyConfig = async () => {
    if (!proxyForm.host.trim()) { setError("Nhập host proxy trước khi kiểm tra."); return; }
    const fieldError = proxyFieldError(proxyForm);
    if (fieldError) { setError(fieldError); return; }
    setError(null);
    setTesting(true);
    setProxyTest(null);
    try {
      const result = await bridgeTestProxy(proxyInputFrom(proxyForm, false), bridgeUrl);
      setProxyTest(result.test);
    } catch (err) {
      setProxyTest({ ok: false, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setTesting(false);
    }
  };

  // Theo dõi tất cả mã QR đang mở song song (dùng ref để không reset interval mỗi lần có tin).
  const loginsRef = useRef<ZaloLoginState[]>([]);
  useEffect(() => { loginsRef.current = logins; }, [logins]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      const pending = loginsRef.current.filter((l) => !TERMINAL_LOGIN.has(l.status));
      if (pending.length === 0) return;
      const results = await Promise.all(pending.map(async (l) => {
        try { return (await bridgeLoginState(l.id, bridgeUrl)).login; } catch { return null; }
      }));
      if (cancelled) return;
      setLogins((prev) => prev.map((l) => {
        const fresh = results.find((r) => r && r.id === l.id);
        if (!fresh) return l;
        return {
          ...l,
          status: fresh.status,
          qr: fresh.qr ?? l.qr,
          scannedName: fresh.scannedName || l.scannedName,
          scannedAvatar: fresh.scannedAvatar || l.scannedAvatar,
          error: fresh.error ?? null,
        };
      }));
    }, 2000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [open, bridgeUrl]);

  useEffect(() => {
    for (const login of logins) {
      if (login.status === "CONNECTED" && !completedRef.current.has(login.id)) {
        completedRef.current.add(login.id);
        onConnected();
      }
    }
  }, [logins, onConnected]);

  const cancelOne = async (id: string) => {
    await bridgeCancelLogin(id, bridgeUrl).catch(() => { /* bỏ qua */ });
    setLogins((prev) => prev.filter((l) => l.id !== id));
  };

  const closeAll = async () => {
    const pending = logins.filter((l) => !TERMINAL_LOGIN.has(l.status));
    await Promise.all(pending.map((l) => bridgeCancelLogin(l.id, bridgeUrl).catch(() => { /* bỏ qua */ })));
    onClose();
  };

  const connected = logins.filter((l) => l.status === "CONNECTED").length;
  const scanning = logins.filter((l) => !TERMINAL_LOGIN.has(l.status)).length;

  return (
    <Modal
      open={open}
      onClose={closeAll}
      wide
      title="Kết nối nhiều tài khoản Zalo"
      subtitle="Mỗi mã QR ứng với một tài khoản — mở nhiều mã để đăng nhập nhiều tài khoản cùng lúc"
      footer={<button className="btn" onClick={closeAll}>Đóng</button>}
    >
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-muted">Nhãn nội bộ cho mã tiếp theo (không bắt buộc)</label>
            <input
              className="input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void start(); } }}
              placeholder="Ví dụ: Zalo CSKH 1 · Zalo kho Hà Nội"
            />
          </div>
          <button className="btn btn-primary shrink-0" onClick={() => { void start(); }} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            {logins.length ? "Thêm mã QR" : "Tạo mã QR"}
          </button>
        </div>
        <p className="-mt-1 text-[0.66rem] text-muted">
          Nhãn chỉ lưu trên máy này để phân biệt các kênh. Mỗi tài khoản cần quét bằng điện thoại đang đăng nhập chính tài khoản đó.
        </p>

        <div className="rounded-xl border border-line bg-surface-2/50">
          <button
            type="button"
            className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left"
            onClick={() => setShowProxy((value) => !value)}
            aria-expanded={showProxy}
          >
            <Network size={14} className="text-brand" />
            <span className="text-xs font-semibold text-ink">Proxy tĩnh cho tài khoản</span>
            {proxyForm.host.trim() ? (
              <ToneChip label={`${proxyForm.host}:${proxyForm.port || "?"}`} tone="info" />
            ) : (
              <span className="text-[0.66rem] text-muted">Đang dùng IP của máy chạy cầu nối</span>
            )}
            <span className="ml-auto text-[0.66rem] text-muted">{showProxy ? "Thu gọn" : "Mở rộng"}</span>
          </button>
          {showProxy && (
            <div className="space-y-2 border-t border-line px-3 py-2.5">
              <p className="text-[0.66rem] leading-relaxed text-muted">
                Nên dùng <span className="font-semibold text-ink-2">proxy tĩnh IPv4 Việt Nam</span> (HTTP/HTTPS, không dùng proxy xoay)
                và <span className="font-semibold text-ink-2">mỗi tài khoản một proxy riêng</span>. Khi mở nhiều mã QR, đổi proxy trong ô
                trên trước mỗi lần bấm “Thêm mã QR”. Proxy giúp che IP máy chủ và giữ nguyên “vị trí” mỗi lần đăng nhập, nhưng không bảo
                đảm Zalo không quét vì zca-js là API không chính thức.
              </p>
              <ProxyFields
                form={proxyForm}
                disabled={busy}
                onChange={(next) => { setProxyForm(next); setProxyTest(null); }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-sm" onClick={() => { void testProxyConfig(); }} disabled={testing || busy}>
                  {testing ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />} Kiểm tra proxy
                </button>
                {proxyForm.host.trim() && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => { setProxyForm(EMPTY_PROXY_FORM); setProxyTest(null); }}
                    disabled={busy}
                  >
                    <X size={12} /> Không dùng proxy
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <ProxyTestLine result={proxyTest} testing={testing} />
                </div>
              </div>
              {proxyForm.host.trim() && (
                <p className="text-[0.64rem] text-muted">
                  Mã QR bên dưới sẽ được tạo <span className="font-semibold text-ink-2">qua proxy này</span>. Nếu proxy không kết nối được,
                  cầu nối báo lỗi và không tạo mã thay vì quay về IP máy chủ.
                </p>
              )}
            </div>
          )}
        </div>

        {logins.length === 0 ? (
          <>
            <div className="grid grid-cols-3 gap-2 text-center text-[0.68rem] text-muted">
              <div className="rounded-lg bg-surface-2 p-2"><Smartphone size={15} className="mx-auto mb-1 text-brand" />Mở Zalo trên điện thoại</div>
              <div className="rounded-lg bg-surface-2 p-2"><QrCode size={15} className="mx-auto mb-1 text-brand" />Quét mã QR</div>
              <div className="rounded-lg bg-surface-2 p-2"><CheckCircle2 size={15} className="mx-auto mb-1 text-brand" />Xác nhận đăng nhập</div>
            </div>
            <p className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-[0.68rem] leading-relaxed text-muted">
              Bấm <span className="font-semibold text-ink">Tạo mã QR</span> cho tài khoản thứ nhất, rồi bấm
              <span className="font-semibold text-ink"> Thêm mã QR</span> để mở tiếp mã cho tài khoản khác.
              Các phiên được đăng nhập và nghe tin <span className="font-semibold text-ink">đồng thời</span>, sau đó gộp chung vào hộp thư M32.
            </p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[0.68rem] text-muted">
              <ToneChip label={`${logins.length} mã đã tạo`} tone="brand" />
              {scanning > 0 && <ToneChip label={`${scanning} đang chờ quét`} tone="warn" dot />}
              {connected > 0 && <ToneChip label={`${connected} đã kết nối`} tone="ok" dot />}
              <span className="ml-auto">Mã hết hạn sau ~100 giây; bấm “Tạo lại” nếu quá giờ.</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {logins.map((login, index) => (
                <LoginQrCard
                  key={login.id}
                  login={login}
                  index={index}
                  busy={busy}
                  onCancel={() => { void cancelOne(login.id); }}
                  onRetry={() => {
                    setLogins((prev) => prev.filter((l) => l.id !== login.id));
                    void start(login.label);
                  }}
                />
              ))}
            </div>
          </>
        )}

        {error && <p className="text-[0.7rem] text-danger">{error}</p>}

        <div className="rounded-lg border border-warn/40 bg-warn-soft/60 px-2.5 py-2 text-[0.66rem] leading-relaxed text-warn">
          <span className="font-semibold">Cảnh báo:</span> cầu nối dùng zca-js, không phải API chính thức. Zalo có thể cảnh báo hoặc khoá tài khoản
          nếu phát hiện đăng nhập tự động. Chỉ kết nối tài khoản do bạn sở hữu hoặc được chủ tài khoản cho phép.
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal proxy tĩnh cho kênh                                          */
/* ------------------------------------------------------------------ */

function ProxyModal({ open, account, bridgeUrl, onClose, onSaved }: {
  open: boolean;
  account: ZaloAccount | null;
  bridgeUrl: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ProxyForm>(EMPTY_PROXY_FORM);
  const [test, setTest] = useState<ZaloProxyTestResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState<"save" | "reconnect" | "off" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(proxyFormFrom(account?.proxy));
    setTest(null);
    setError(null);
    setTesting(false);
    setSaving(null);
  }, [open, account]);

  const runTest = async () => {
    if (!form.host.trim()) { setError("Nhập host proxy trước khi kiểm tra."); return; }
    const fieldError = proxyFieldError(form);
    if (fieldError) { setError(fieldError); return; }
    setError(null);
    setTesting(true);
    setTest(null);
    try {
      const result = await bridgeTestProxy(proxyInputFrom(form, false), bridgeUrl);
      setTest(result.test);
    } catch (err) {
      setTest({ ok: false, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setTesting(false);
    }
  };

  const save = async (mode: "save" | "reconnect" | "off") => {
    if (!account) return;
    const fieldError = mode === "off" ? null : proxyFieldError(form);
    if (fieldError) { setError(fieldError); return; }
    setSaving(mode);
    setError(null);
    try {
      await bridgeSetProxy(
        account.id,
        mode === "off" ? { enabled: false } : proxyInputFrom(form, true),
        bridgeUrl,
      );
      // Đổi proxy giữa phiên đang chạy dễ bị Zalo gắn cờ nên mặc định chỉ lưu;
      // người dùng chọn “Lưu & kết nối lại” nếu muốn áp dụng ngay.
      if (mode === "reconnect") await bridgeReconnect(account.id, bridgeUrl);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(null);
    }
  };

  const busy = saving !== null;
  const hasProxy = Boolean(account?.proxy?.enabled);

  return (
    <Modal
      open={open}
      onClose={busy ? () => { /* đang lưu, không đóng */ } : onClose}
      title="Proxy tĩnh cho kênh Zalo"
      subtitle={account ? (account.label || account.name) : ""}
      footer={(
        <div className="flex flex-wrap items-center gap-2">
          {hasProxy && (
            <button className="btn btn-danger btn-sm" onClick={() => { void save("off"); }} disabled={busy}>
              <X size={12} /> Tắt proxy
            </button>
          )}
          <span className="flex-1" />
          <button className="btn btn-sm" onClick={onClose} disabled={busy}>Đóng</button>
          <button className="btn btn-sm" onClick={() => { void save("save"); }} disabled={busy}>
            {saving === "save" ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />} Lưu
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => { void save("reconnect"); }} disabled={busy}>
            {saving === "reconnect" ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Lưu &amp; kết nối lại
          </button>
        </div>
      )}
    >
      <div className="space-y-3">
        <div className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-[0.68rem] leading-relaxed text-muted">
          Proxy chỉ áp dụng cho tài khoản này: dùng khi tạo mã QR, khi khôi phục phiên sau khi khởi động lại và khi tự kết nối lại.
          Nếu proxy lỗi, kênh báo <span className="font-semibold text-ink-2">mất kết nối</span> thay vì lặng lẽ quay về IP máy chủ.
        </div>

        <ProxyFields form={form} onChange={(next) => { setForm(next); setTest(null); }} disabled={busy} />

        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => { void runTest(); }} disabled={testing || busy}>
            {testing ? <Loader2 size={12} className="animate-spin" /> : <Network size={12} />} Kiểm tra proxy
          </button>
          <div className="min-w-0 flex-1">
            <ProxyTestLine result={test} testing={testing} />
          </div>
        </div>

        <p className="text-[0.66rem] leading-relaxed text-muted">
          Nên dùng <span className="font-semibold text-ink-2">một IP tĩnh Việt Nam cho một tài khoản</span>, không đổi proxy sau khi đã đăng nhập.
          Đổi IP giữa phiên dễ bị Zalo coi là “đăng nhập từ vị trí lạ”. Nếu kênh đang chạy ổn, chỉ nên lưu cấu hình rồi áp dụng vào lần
          kết nối lại kế tiếp.
        </p>

        {error && <p className="text-[0.7rem] text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal ca làm                                                       */
/* ------------------------------------------------------------------ */

interface ShiftValue {
  id?: string;
  staffId: string;
  staffName: string;
  accountIds: string[];
  weekdays: number[];
  start: string;
  end: string;
  note?: string;
  active: boolean;
}

function ShiftModal({ open, onClose, accounts, staff, initial, onSave, canSave }: {
  open: boolean;
  onClose: () => void;
  accounts: ZaloAccount[];
  staff: StaffOption[];
  initial: ZaloShift | null;
  onSave: (value: ShiftValue) => boolean;
  canSave: boolean;
}) {
  const [value, setValue] = useState<ShiftValue>({
    staffId: "", staffName: "", accountIds: [], weekdays: [1, 2, 3, 4, 5, 6], start: "08:00", end: "17:00", note: "", active: true,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setValue({
        id: initial.id,
        staffId: initial.staffId,
        staffName: initial.staffName,
        accountIds: initial.accountIds,
        weekdays: initial.weekdays,
        start: initial.start,
        end: initial.end,
        note: initial.note ?? "",
        active: initial.active,
      });
    } else {
      setValue({
        staffId: "", staffName: "",
        accountIds: accounts.map((a) => a.id),
        weekdays: [1, 2, 3, 4, 5, 6],
        start: "08:00", end: "17:00", note: "", active: true,
      });
    }
  }, [open, initial, accounts]);

  const toggleWeekday = (day: number) => {
    setValue((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(day) ? prev.weekdays.filter((d) => d !== day) : [...prev.weekdays, day].sort((a, b) => a - b),
    }));
  };

  const toggleAccount = (id: string) => {
    setValue((prev) => ({
      ...prev,
      accountIds: prev.accountIds.includes(id) ? prev.accountIds.filter((a) => a !== id) : [...prev.accountIds, id],
    }));
  };

  const submit = () => {
    if (!value.staffId) return setError("Chọn nhân viên phụ trách ca.");
    if (value.weekdays.length === 0) return setError("Chọn ít nhất một ngày trong tuần.");
    if (value.start >= value.end) return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    if (!onSave({ ...value, staffName: staff.find((s) => s.id === value.staffId)?.name ?? value.staffName })) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? "Sửa ca làm" : "Thêm ca làm"}
      subtitle="Ca làm chỉ áp dụng cho nhân viên có vai trò “Nhân viên chat Zalo”."
      footer={
        <>
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary" onClick={submit} disabled={!canSave || staff.length === 0}><CheckCircle2 size={14} /> Lưu ca làm</button>
        </>
      }
    >
      <div className="space-y-3">
        {staff.length === 0 && (
          <div className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[0.72rem] leading-relaxed text-ink-2">
            Chưa có nhân viên chat Zalo. Vào <strong>M10 · IAM</strong> gán vai trò “Nhân viên chat Zalo” rồi mở lại.
            Các vai trò còn lại không được xếp ca.
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Nhân viên chat Zalo *</label>
          <select
            className="select"
            value={value.staffId}
            onChange={(e) => {
              const member = staff.find((s) => s.id === e.target.value);
              setValue((prev) => ({ ...prev, staffId: e.target.value, staffName: member?.name ?? "" }));
            }}
          >
            <option value="">— Chọn nhân viên —</option>
            {staff.map((member) => (
              <option key={member.id} value={member.id}>{member.name} · {member.role}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Kênh Zalo áp dụng</label>
          {accounts.length === 0 ? (
            <p className="text-xs text-muted">Chưa có kênh nào. Kết nối Zalo trước khi xếp ca.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {accounts.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => toggleAccount(account.id)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[0.7rem] transition-colors",
                      value.accountIds.includes(account.id)
                        ? "border-brand bg-brand-soft text-brand-deep"
                        : "border-line bg-surface text-muted hover:border-brand/40",
                    )}
                  >
                    {account.label || account.name}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[0.64rem] text-muted">Không chọn kênh nào = áp dụng cho tất cả kênh hiện có.</p>
            </>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Ngày làm việc *</label>
          <div className="flex flex-wrap gap-1">
            {WEEKDAYS.map((day) => (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleWeekday(day.value)}
                className={cn(
                  "h-8 w-10 rounded-lg border text-xs font-medium transition-colors",
                  value.weekdays.includes(day.value)
                    ? "border-brand bg-brand text-white"
                    : "border-line bg-surface text-muted hover:border-brand/40",
                )}
              >
                {day.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Bắt đầu</label>
            <input type="time" className="input" value={value.start} onChange={(e) => setValue((prev) => ({ ...prev, start: e.target.value }))} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Kết thúc</label>
            <input type="time" className="input" value={value.end} onChange={(e) => setValue((prev) => ({ ...prev, end: e.target.value }))} />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Ghi chú</label>
          <input className="input" value={value.note ?? ""} onChange={(e) => setValue((prev) => ({ ...prev, note: e.target.value }))} placeholder="Ví dụ: ca sáng, trực cùng bạn Hân" />
        </div>

        <div className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2">
          <div>
            <p className="text-xs font-medium text-ink">Đang áp dụng</p>
            <p className="text-[0.64rem] text-muted">Tắt để tạm dừng ca mà không xoá.</p>
          </div>
          <Toggle checked={value.active} onChange={(active) => setValue((prev) => ({ ...prev, active }))} />
        </div>

        {error && <p className="text-[0.7rem] text-danger">{error}</p>}
        {!canSave && <p className="text-[0.7rem] text-warn">Bạn không có quyền “Cấu hình ca làm Zalo”.</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab cầu nối                                                        */
/* ------------------------------------------------------------------ */

function BridgePanel({ url, bridge, onSave, onReload, onOpenLogin }: {
  url: string;
  bridge: { status: string; baseUrl: string; version?: number; accounts?: number; listening?: number; lastSeenAt?: string; error?: string };
  onSave: (url: string) => void;
  onReload: () => void;
  onOpenLogin: () => void;
}) {
  const [draft, setDraft] = useState(url);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setDraft(url); }, [url]);

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* bỏ qua */ }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <Card>
          <CardHeader title="Kết nối cầu nối Zalo" subtitle="Cầu nối chạy trên cùng máy với trình duyệt, chỉ mở cổng 127.0.0.1." icon={Radio} />
          <div className="space-y-3 px-4 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <ToneChip
                label={bridge.status === "online" ? "Trực tuyến" : bridge.status === "offline" ? "Chưa chạy" : bridge.status === "error" ? "Lỗi" : "Chưa kiểm tra"}
                tone={bridge.status === "online" ? "ok" : bridge.status === "offline" || bridge.status === "error" ? "danger" : "slate"}
                dot
              />
              {bridge.version && <ToneChip label={`phiên bản ${bridge.version}`} tone="slate" />}
              {typeof bridge.accounts === "number" && <ToneChip label={`${bridge.accounts} tài khoản`} tone="info" />}
              {typeof bridge.listening === "number" && <ToneChip label={`${bridge.listening} đang nghe`} tone="violet" />}
              {bridge.lastSeenAt && <span className="text-[0.64rem] text-muted">kiểm tra {timeAgo(bridge.lastSeenAt)}</span>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Địa chỉ cầu nối</label>
              <div className="flex flex-wrap gap-1.5">
                <input className="input min-w-[220px] flex-1" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="http://127.0.0.1:4321" />
                <button className="btn" onClick={() => onSave(draft.trim())}>Lưu</button>
                <button className="btn" onClick={onReload}><RefreshCw size={13} /> Kiểm tra</button>
              </div>
              <p className="mt-1 text-[0.66rem] text-muted">
                Mặc định <code className="rounded bg-surface-3 px-1">http://127.0.0.1:4321</code>. Chỉ đổi khi cầu nối chạy ở cổng khác trên cùng máy.
              </p>
              {bridge.error && <p className="mt-1 text-[0.68rem] text-danger">{bridge.error}</p>}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button className="btn btn-primary btn-sm" onClick={onOpenLogin}><QrCode size={13} /> Kết nối tài khoản Zalo</button>
              <button className="btn btn-sm" onClick={() => { void copy(url); }}><Copy size={13} /> {copied ? "Đã copy" : "Copy URL"}</button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Chạy cầu nối trên máy này" subtitle="Cần Node.js 20 trở lên. Phiên Zalo nằm trong apps/zalo-bridge/.data." icon={Smartphone} />
          <div className="space-y-2 px-4 pb-4 text-xs text-ink-2">
            <CodeLine index={1} code="cd apps/zalo-bridge" />
            <CodeLine index={2} code="npm install" />
            <CodeLine index={3} code="npm start" />
            <p className="pt-1 text-[0.7rem] leading-relaxed text-muted">
              Giữ cửa sổ terminal mở trong lúc dùng hộp thư. Có thể đổi cổng bằng biến môi trường{" "}
              <code className="rounded bg-surface-3 px-1">ZALO_BRIDGE_PORT</code>, đặt <code className="rounded bg-surface-3 px-1">ZALO_BRIDGE_TOKEN</code>{" "}
              nếu muốn khoá thêm. Không mở cầu nối ra Internet.
            </p>
            <p className="text-[0.7rem] leading-relaxed text-muted">
              Web mở bằng HTTPS nên lần đầu trình duyệt sẽ hỏi quyền truy cập thiết bị trong mạng nội bộ — chọn
              “Cho phép” để trang đọc được cầu nối ở <code className="rounded bg-surface-3 px-1">127.0.0.1</code>.
            </p>
          </div>
        </Card>
      </div>

      <div className="space-y-3">
        <Card className="p-4">
          <div className="flex items-start gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-warn-soft text-warn"><ShieldAlert size={15} /></span>
            <div>
              <p className="text-sm font-semibold text-ink">Trước khi kết nối</p>
              <ul className="mt-1.5 space-y-1.5 text-[0.7rem] leading-relaxed text-muted">
                <li>• Chỉ dùng tài khoản Zalo cá nhân do bạn sở hữu hoặc được chủ tài khoản cho phép.</li>
                <li>• zca-js không phải API chính thức; tài khoản có thể bị Zalo cảnh báo hoặc khoá.</li>
                <li>• Không đăng nhập cùng lúc quá nhiều thiết bị/tài khoản trên một máy.</li>
                <li>• Cookie/phiên nằm trong <code className="rounded bg-surface-3 px-1">.data</code> của cầu nối, không lưu trên web.</li>
                <li>• Mọi thao tác phân công/ca làm chỉ lưu trên trình duyệt này.</li>
              </ul>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <p className="text-sm font-semibold text-ink">Phân quyền đang áp dụng</p>
          <p className="mt-1 text-[0.7rem] leading-relaxed text-muted">
            Admin cấp quyền trong <strong>M10 · IAM</strong>: “Quản lý kênh Zalo” thêm kênh, phân công và ca làm;
            “Nhân viên chat Zalo” chỉ thấy hội thoại được giao và trả lời trong hộp thư.
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-sm font-semibold text-ink">Kiểm tra nhanh</p>
          <div className="mt-2 space-y-1.5 text-[0.7rem]">
            <a className="flex items-center gap-1 text-info hover:underline" href={`${url}/health`} target="_blank" rel="noreferrer noopener">
              <ExternalLink size={11} /> /health · trạng thái cầu nối
            </a>
            <a className="flex items-center gap-1 text-info hover:underline" href={url} target="_blank" rel="noreferrer noopener">
              <ExternalLink size={11} /> Trang chủ cầu nối
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}

function CodeLine({ index, code }: { index: number; code: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-surface-3 px-2.5 py-1.5 font-mono text-[0.7rem] text-ink-2">
      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-surface text-[0.6rem] text-muted">{index}</span>
      <span className="min-w-0 flex-1 truncate">{code}</span>
    </div>
  );
}
