/**
 * M31 — Zalo QR · Nhập & điều chuyển sữa.
 *
 * Lớp này chỉ xử lý dữ liệu nhìn thấy được từ một nhóm Zalo:
 *  - QR/link mời nhóm (không đọc cookie, không đăng nhập tài khoản cá nhân);
 *  - nội dung tin nhắn do webhook chính thức hoặc người dùng dán vào;
 *  - chuyển tin nhắn thành bảng đặt hàng, ánh xạ biến thể, kiểm tra và quyết
 *    định tự động ở mức nào.
 *
 * Việc ghi Haravan vẫn dùng đúng pipeline của M30 (`transfer.ts`): chỉ tạo
 * phiếu nháp, không gọi API nhận hàng, không tự cộng tồn.
 */

import { BRANCHES, branchByCode } from "../data/transferCatalog";
import type { HaravanProductSummary } from "./haravan";
import {
  buildVariantCatalog, findAlias, idempotencyKey, linesByBranch, parseTableText,
  resolveDocument, validateDocument,
  type Issue, type MappingOverride, type ParsedBranch, type ParsedDocument, type ParsedRow,
  type ResolvedBranch, type TransferLine, type TransferMode, type TransferSettings,
  type VariantCandidate,
} from "./transfer";

/* ------------------------------------------------------------------ */
/*  QR & nhóm Zalo                                                     */
/* ------------------------------------------------------------------ */

/** Link mời/nhóm Zalo dạng https://zalo.me/g/<mã nhóm>. */
export const ZALO_GROUP_LINK_RE = /(?:https?:\/\/)?(?:zalo\.me|zalo\.app)\/g\/([A-Za-z0-9_-]{3,})/i;

export interface ZaloQrInfo {
  groupId: string;
  link: string;
  raw: string;
}

/**
 * Đọc nội dung QR. Chỉ nhận QR nhóm Zalo; QR đăng nhập/cookie bị từ chối
 * để không vô tình lưu phiên tài khoản cá nhân.
 */
export function parseZaloQrPayload(raw: string): ZaloQrInfo | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = text.match(ZALO_GROUP_LINK_RE);
  if (!match) return null;
  return {
    groupId: match[1],
    link: `https://zalo.me/g/${match[1]}`,
    raw: text,
  };
}

export function zaloGroupLink(groupId: string): string {
  return `https://zalo.me/g/${groupId}`;
}

export interface ZaloGroup {
  id: string;
  name: string;
  link: string;
  branchCode: string;
  /** Bật tự động cho riêng nhóm này. */
  auto: boolean;
  createdAt: string;
  note?: string;
}

export interface ZaloMessageEvent {
  id: string;
  groupId: string;
  groupName?: string;
  text: string;
  sender?: string;
  at: string;
  verified: boolean;
}

export interface ZaloConnectorStatus {
  configured: boolean;
  official: "ZALO_BOT" | "ZALO_OA" | "UNVERIFIED";
  botId?: string | null;
  webhookPath: string;
  webhookUrl?: string | null;
  lastEventAt?: string | null;
  eventCount?: number;
  hint?: string;
}

/* ------------------------------------------------------------------ */
/*  Chính sách tự động                                                 */
/* ------------------------------------------------------------------ */

export interface ZaloAutomation {
  /** Tự xử lý tin nhắn mới khi webhook/dán tay đưa vào. */
  autoProcess: boolean;
  /** Tự tạo phiếu nháp Haravan khi đủ điều kiện. */
  autoDraft: boolean;
  /** Tự đánh dấu đã áp dụng vào sổ nhập nội bộ sau khi tạo nháp. */
  autoApply: boolean;
  mode: TransferMode;
  sourceLocationId: string;
  branchLocationIds: Record<string, string>;
  maxQty: number;
  maxLines: number;
  maxTotalQty: number;
  /** Cho phép tự động khi có cảnh báo (không có lỗi chặn). */
  allowWarnings: boolean;
  /** Bắt buộc mọi dòng phải khớp chính xác alias/biến thể. */
  requireExactMapping: boolean;
}

export const DEFAULT_ZALO_AUTOMATION: ZaloAutomation = {
  autoProcess: true,
  autoDraft: false,
  autoApply: false,
  mode: "transfer",
  sourceLocationId: "",
  branchLocationIds: {},
  maxQty: 200,
  maxLines: 40,
  maxTotalQty: 1200,
  allowWarnings: true,
  requireExactMapping: true,
};

/* ------------------------------------------------------------------ */
/*  Đọc tin nhắn nhóm                                                  */
/* ------------------------------------------------------------------ */

const QTY_UNIT = "(?:chai|hộp|hop|thùng|thung|túi|tui|ly|cái|cai|sp|sản phẩm|san pham)";
const NOISE = new Set([
  "tong", "cong", "tong cong", "ghi chu", "note", "ngay", "dat hang", "order",
  "sl", "ten", "stt", "chi nhanh", "cn", "het", "sap", "can", "gui",
  "nhan", "lay", "ship", "ok", "cam on", "thanks", "thank",
]);

function stripTimestamp(line: string): string {
  return line
    .replace(/^\s*\[\d{1,2}:\d{2}(?::\d{2})?\s*(?:[APap][Mm])?(?:\s*,\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)?\]\s*/u, "")
    .replace(/^\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:[APap][Mm])?\s*(?:[-–—]\s*)?/u, "")
    .trim();
}

/** Bỏ tiền tố người gửi dạng "Chị Lan: Váng 39" nhưng giữ "Váng: 39". */
function stripSender(line: string): string {
  const idx = line.indexOf(":");
  if (idx <= 0) return line;
  const left = line.slice(0, idx).trim();
  const right = line.slice(idx + 1).trim();
  if (!right || !/\d/.test(right)) return line;
  // "Sữa chua: 10" là tên sản phẩm + số lượng, không phải người gửi.
  if (/^\d{1,4}(?:\s*\p{L}+)?$/u.test(right)) return line;
  if (left.length > 26 || /\d/.test(left)) return line;
  if (findAlias(left)) return line;
  return right;
}

function parseGroupDate(text: string): string | null {
  const matches = [...text.matchAll(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/g)];
  for (const match of matches) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return null;
}

interface QtyLine {
  name: string;
  sl: number | null;
  order: number | null;
}

/**
 * Đọc một dòng đặt hàng tự do:
 *   "Váng 39" · "Váng: 39 chai" · "- Váng x39" · "Váng 37 / 39"
 */
export function parseQtyLine(raw: string): QtyLine | null {
  let line = String(raw ?? "").trim();
  if (!line) return null;
  line = line
    .replace(/^\s*(?:[-*•·]+|\d{1,2}[.)])\s*/u, "")
    .replace(/^\s*(?:mua|lấy|lay|đặt|dat|nhập|nhap|order)\s*[:：-]?\s*/iu, "")
    .replace(/\s*[#].*$/u, "")
    .trim();
  if (!line) return null;

  const two = line.match(new RegExp(
    `^(.*?)[\\s:;=x×*\\-–—|]+(\\d{1,4})(?:\\s*${QTY_UNIT})?\\s*(?:[/|,;\\-–—]|\\s+)\\s*(\\d{1,4})(?:\\s*${QTY_UNIT})?$`,
    "iu",
  ));
  if (two) {
    const name = two[1].trim().replace(/[\s:;=x×*\-–—|]+$/u, "").trim();
    if (!name) return null;
    return { name, sl: Number(two[2]), order: Number(two[3]) };
  }

  const single = line.match(new RegExp(`^(.*?)[\\s:;=x×*\\-–—|]+(\\d{1,4})(?:\\s*${QTY_UNIT})?$`, "iu"));
  if (!single) return null;
  const name = single[1].trim().replace(/[\s:;=x×*\-–—|]+$/u, "").trim();
  if (!name) return null;
  return { name, sl: null, order: Number(single[2]) };
}

function branchHeaderOf(line: string): string | null {
  const norm = line
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
  const match = norm.match(/(?:chi nhanh|cn)\s*[:#-]?\s*(111|261|130)\b/) ?? norm.match(/^(111|261|130)$/);
  return match ? match[1] : null;
}

function looksLikeTable(text: string): boolean {
  return text.includes("\t")
    || /(?:^|\n)\s*(?:tên|ten|sản phẩm|san pham)\s*[\t,;]/iu.test(text)
    || /(?:^|\n).*\border\b.*(?:\n|$)/iu.test(text);
}

function buildBranch(
  code: string,
  lines: string[],
  displayedOrder: number | null,
): ParsedBranch {
  const branch = branchByCode(code) ?? BRANCHES[0];
  const rows: ParsedRow[] = [];
  let sequence = 0;
  for (const raw of lines) {
    const clean = stripSender(stripTimestamp(raw));
    if (!clean) continue;
    const parsed = parseQtyLine(clean);
    if (!parsed) continue;
    const normName = parsed.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (!normName || normName.length < 2 || NOISE.has(normName)) continue;
    if (/^(tong|cong|tong cong)\b/.test(normName)) continue;
    rows.push({
      id: `zalo-${code}-${sequence}`,
      rawName: parsed.name,
      sl: parsed.sl,
      order: parsed.order,
      line: sequence + 1,
    });
    sequence += 1;
  }
  return {
    code: branch.code,
    name: branch.name,
    rows,
    displayedSl: null,
    displayedOrder,
  };
}

/**
 * Chuyển nội dung tin nhắn nhóm thành `ParsedDocument`.
 *
 * Ưu tiên bảng dán từ Excel (có tiêu đề Tên/SL/ORDER). Nếu không, đọc từng
 * dòng kiểu chat. Tin nhắn có nhiều tiêu đề "Chi nhánh 111/261/130" được tách
 * thành nhiều nhánh; còn lại dùng chi nhánh đã gán cho nhóm.
 */
export function parseGroupOrderText(
  text: string,
  fallbackBranch: string,
  today = new Date(),
): ParsedDocument {
  const source = String(text ?? "").replace(/\r/g, "").trim();
  if (!source) {
    return { date: null, branches: [], warnings: ["Tin nhắn trống."] };
  }

  if (looksLikeTable(source)) {
    const table = parseTableText(source, fallbackBranch);
    if (table.branches.length > 0) {
      return { ...table, date: table.date ?? parseGroupDate(source) };
    }
  }

  const lines = source.split("\n");
  const sections: { code: string | null; lines: string[] }[] = [{ code: null, lines: [] }];
  for (const raw of lines) {
    const line = stripTimestamp(raw);
    if (!line) continue;
    const header = branchHeaderOf(line);
    if (header) {
      sections.push({ code: header, lines: [] });
      continue;
    }
    sections[sections.length - 1].lines.push(line);
  }

  const warnings: string[] = [];
  const date = parseGroupDate(source) ?? (today ? today.toISOString().slice(0, 10) : null);

  const totalLine = lines.find((line) => /^\s*(?:tổng|tong|cộng|cong)\b/iu.test(stripTimestamp(line)));
  let displayedOrder: number | null = null;
  if (totalLine) {
    const numbers = [...totalLine.matchAll(/\d{1,5}/g)].map((item) => Number(item[0]));
    displayedOrder = numbers.length > 0 ? numbers[numbers.length - 1] : null;
  }

  const branches: ParsedBranch[] = [];
  for (const section of sections) {
    const code = section.code ?? fallbackBranch;
    if (!code) continue;
    const branch = buildBranch(code, section.lines, section.code ? null : displayedOrder);
    if (branch.rows.length === 0) continue;
    branches.push(branch);
  }

  if (branches.length === 0) {
    warnings.push("Không đọc được dòng nào có dạng “Tên + số lượng”. Hãy dán lại đúng nội dung đặt hàng.");
  }

  const order = new Map(BRANCHES.map((branch, index) => [branch.code, index]));
  branches.sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99));

  return { date, branches, warnings };
}

/* ------------------------------------------------------------------ */
/*  Kế hoạch & quyết định tự động                                      */
/* ------------------------------------------------------------------ */

export interface IntakePlan {
  doc: ParsedDocument;
  resolved: ResolvedBranch[];
  linesByBranch: Record<string, TransferLine[]>;
  lines: TransferLine[];
  keys: Record<string, string>;
  issues: Issue[];
  blockCount: number;
  warnCount: number;
  totalQty: number;
  totalLines: number;
  nonExactCount: number;
  branchCodes: string[];
}

export function buildIntakePlan(
  doc: ParsedDocument,
  catalog: VariantCandidate[],
  overrides: Record<string, MappingOverride>,
  automation: ZaloAutomation,
  /** `true` khi chuẩn bị ghi Haravan: bắt buộc có kho đích và kho nguồn. */
  forWrite = automation.autoDraft || automation.autoApply,
): IntakePlan {
  const resolved = resolveDocument(doc, catalog, overrides);
  const settings: TransferSettings = {
    mode: automation.mode,
    sourceLocationId: automation.sourceLocationId,
    branchLocationIds: automation.branchLocationIds,
    maxQty: automation.maxQty,
    forWrite,
  };
  const issues = validateDocument(doc, resolved, settings);
  const byBranch = linesByBranch(resolved);
  const branchCodes = Object.keys(byBranch).filter((code) => (byBranch[code]?.length ?? 0) > 0);
  const keys: Record<string, string> = {};
  for (const code of branchCodes) {
    keys[code] = idempotencyKey(doc.date, code, byBranch[code] ?? []);
  }
  const lines = branchCodes.flatMap((code) => byBranch[code] ?? []);
  const nonExactCount = resolved.reduce((sum, branch) => sum + branch.rows.filter((row) => (
    row.qty !== null && row.qty > 0 && row.state !== "ignored" && row.state !== "exact" && row.state !== "manual"
  )).length, 0);

  return {
    doc,
    resolved,
    linesByBranch: byBranch,
    lines,
    keys,
    issues,
    blockCount: issues.filter((issue) => issue.level === "block").length,
    warnCount: issues.filter((issue) => issue.level === "warn").length,
    totalQty: lines.reduce((sum, line) => sum + line.qty, 0),
    totalLines: lines.length,
    nonExactCount,
    branchCodes,
  };
}

export type IntakeDecision = "AUTO_APPLY" | "AUTO_DRAFT" | "READY" | "REVIEW" | "REJECT" | "DUPLICATE";

export type IntakeStatus =
  | "RECEIVED"
  | "READY"
  | "REVIEW"
  | "DRAFTED"
  | "APPLIED"
  | "REJECTED"
  | "DUPLICATE"
  | "FAILED";

export interface DecisionResult {
  decision: IntakeDecision;
  status: IntakeStatus;
  reasons: string[];
}

export function statusForDecision(decision: IntakeDecision): IntakeStatus {
  if (decision === "AUTO_APPLY" || decision === "AUTO_DRAFT") return "READY";
  if (decision === "DUPLICATE") return "DUPLICATE";
  if (decision === "REJECT") return "REJECTED";
  if (decision === "REVIEW") return "REVIEW";
  return "READY";
}

export interface DecisionInput {
  plan: IntakePlan;
  group: ZaloGroup | null;
  automation: ZaloAutomation;
  writeEnabled: boolean;
  duplicate: boolean;
}

/**
 * Quyết định mức tự động. Nguyên tắc:
 *  - Không có lỗi chặn, ánh xạ chính xác, trong ngưỡng mới được tự động.
 *  - Chưa bật ghi Haravan thì dừng ở READY (không giả vờ đã tạo phiếu).
 *  - Ngoài ngưỡng hoặc có cảnh báo bị cấm → REVIEW, con người quyết định.
 */
export function decideIntake(input: DecisionInput): DecisionResult {
  const { plan, group, automation, writeEnabled, duplicate } = input;
  const reasons: string[] = [];

  if (!group) {
    return { decision: "REJECT", status: "REJECTED", reasons: ["Nhóm Zalo chưa được liên kết với chi nhánh."] };
  }
  if (duplicate) {
    return { decision: "DUPLICATE", status: "DUPLICATE", reasons: ["Đã có phiếu cùng ngày, chi nhánh và số lượng — bỏ qua để chống trùng."] };
  }
  if (plan.totalLines === 0) {
    return { decision: "REJECT", status: "REJECTED", reasons: ["Tin nhắn không có dòng sản phẩm nào để nhập."] };
  }
  if (plan.blockCount > 0) {
    reasons.push(`${plan.blockCount} lỗi chặn cần xử lý (ánh xạ hoặc kho đích).`);
    return { decision: "REVIEW", status: "REVIEW", reasons };
  }
  if (plan.totalLines > automation.maxLines) {
    reasons.push(`${plan.totalLines} dòng vượt ngưỡng ${automation.maxLines} dòng/lần.`);
  }
  if (plan.totalQty > automation.maxTotalQty) {
    reasons.push(`Tổng ${plan.totalQty} sản phẩm vượt ngưỡng ${automation.maxTotalQty}.`);
  }
  if (plan.warnCount > 0 && !automation.allowWarnings) {
    reasons.push(`${plan.warnCount} cảnh báo và chính sách không cho phép tự động khi có cảnh báo.`);
  }
  if (automation.requireExactMapping && plan.nonExactCount > 0) {
    reasons.push(`${plan.nonExactCount} dòng chỉ ở mức gợi ý/trùng biến thể, chưa khớp chính xác.`);
  }
  if (reasons.length > 0) {
    return { decision: "REVIEW", status: "REVIEW", reasons };
  }
  if (!group.auto || !automation.autoProcess) {
    return {
      decision: "READY",
      status: "READY",
      reasons: ["Dữ liệu hợp lệ nhưng tự động đang tắt cho nhóm hoặc toàn hệ thống."],
    };
  }
  if (!automation.autoDraft) {
    return {
      decision: "READY",
      status: "READY",
      reasons: ["Dữ liệu hợp lệ; chưa bật “tự tạo phiếu nháp Haravan”."],
    };
  }
  if (!writeEnabled) {
    return {
      decision: "REVIEW",
      status: "REVIEW",
      reasons: ["Đã bật tự động nhưng máy chủ chưa cho phép ghi Haravan (HARAVAN_ALLOW_WRITE=1)."],
    };
  }
  if (automation.mode === "transfer" && !automation.sourceLocationId) {
    return {
      decision: "REVIEW",
      status: "REVIEW",
      reasons: ["Chế độ điều chuyển cần chọn kho nguồn trước khi tự động."],
    };
  }
  return automation.autoApply
    ? { decision: "AUTO_APPLY", status: "READY", reasons: ["Đủ điều kiện: tự tạo nháp và tự đánh dấu áp dụng."] }
    : { decision: "AUTO_DRAFT", status: "READY", reasons: ["Đủ điều kiện: tự tạo phiếu nháp Haravan."] };
}

/* ------------------------------------------------------------------ */
/*  Tiện ích                                                           */
/* ------------------------------------------------------------------ */

export function buildZaloCatalog(products: HaravanProductSummary[], offline: HaravanProductSummary[]) {
  const source = products.length > 0 ? products : offline;
  return buildVariantCatalog(source, "umbo");
}

export function groupNameFromId(groupId: string): string {
  return `Nhóm Zalo ${groupId}`;
}

export function branchName(code: string): string {
  return branchByCode(code)?.name ?? code;
}

export const INTAKE_STATUS_META: Record<IntakeStatus, { label: string; tone: string }> = {
  RECEIVED: { label: "Đã nhận", tone: "info" },
  READY: { label: "Sẵn sàng", tone: "ok" },
  REVIEW: { label: "Cần duyệt", tone: "warn" },
  DRAFTED: { label: "Đã tạo nháp", tone: "brand" },
  APPLIED: { label: "Đã áp dụng", tone: "ok" },
  REJECTED: { label: "Từ chối", tone: "danger" },
  DUPLICATE: { label: "Trùng — bỏ qua", tone: "slate" },
  FAILED: { label: "Lỗi", tone: "danger" },
};

export const DECISION_META: Record<IntakeDecision, { label: string; tone: string }> = {
  AUTO_APPLY: { label: "Tự động 100%", tone: "ok" },
  AUTO_DRAFT: { label: "Tự tạo nháp", tone: "brand" },
  READY: { label: "Sẵn sàng ghi", tone: "info" },
  REVIEW: { label: "Cần người duyệt", tone: "warn" },
  REJECT: { label: "Từ chối", tone: "danger" },
  DUPLICATE: { label: "Bỏ qua trùng", tone: "slate" },
};

export interface ZaloIntake {
  id: string;
  createdAt: string;
  updatedAt: string;
  groupId: string;
  groupName: string;
  branchCode: string;
  branchCodes: string[];
  messageId?: string;
  source: "webhook" | "paste" | "qr";
  text: string;
  date: string | null;
  status: IntakeStatus;
  decision: IntakeDecision;
  reasons: string[];
  lines: TransferLine[];
  totalQty: number;
  totalLines: number;
  blockCount: number;
  warnCount: number;
  keys: Record<string, string>;
  haravan?: Record<string, {
    id?: string;
    transferNumber?: string;
    verified?: boolean;
    mismatches?: string[];
    duplicate?: boolean;
  }>;
  actor: string;
}

export interface ZaloLogEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  object: string;
  result: "OK" | "SKIP" | "FAIL";
  detail?: string;
}

export const INTAKE_LOG_LIMIT = 60;
export const INTAKE_LIMIT = 120;

/** Lưu lịch sử gọn, giữ bản mới nhất. */
export function trimList<T>(list: T[], limit: number): T[] {
  return list.slice(0, limit);
}
