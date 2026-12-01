/**
 * Bộ xử lý "Nhập – điều chuyển sữa giữa các cửa hàng".
 *
 * Luồng: bảng (CSV/TSV/Excel/OCR) → ma trận ô → 3 chi nhánh → ánh xạ
 * sản phẩm Haravan → kiểm tra → dòng hàng → payload phiếu nháp.
 *
 * Nguyên tắc:
 *  - ORDER là số lượng nhập (đúng từng ô, không dùng dòng "Tổng").
 *  - Khớp alias chính xác trước; không dùng "chứa chuỗi" đơn thuần.
 *  - Mọi dòng có ORDER > 0 mà chưa ánh xạ được đều là lỗi chặn.
 */

import type { HaravanProductSummary } from "./haravan";
import { ALIASES, BRANCHES, branchByCode, type AliasDef } from "../data/transferCatalog";

/* ------------------------------------------------------------------ */
/*  Chuẩn hoá                                                          */
/* ------------------------------------------------------------------ */

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng, chuẩn hoá "ko" → "khong". */
export function normalizeText(input: unknown): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\bko\b/g, "khong")
    .replace(/\bk\b/g, "khong")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Đọc số lượng: chấp nhận 1.234 (nghìn), 39.0 (thập phân), ô trống = null. */
export function parseQty(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.round(raw) : null;
  const s = String(raw ?? "").trim();
  if (!s || s === "-" || s === "—" || s === "–") return null;
  const cleaned = s.replace(/[^\d.,-]/g, "");
  if (!cleaned || cleaned === "-") return null;
  const decimal = cleaned.match(/^(-?\d+)[.,](\d{1,2})$/);
  if (decimal) return Math.round(Number(`${decimal[1]}.${decimal[2]}`));
  const n = Number(cleaned.replace(/[.,]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : null;
}

/* ------------------------------------------------------------------ */
/*  Đọc bảng                                                           */
/* ------------------------------------------------------------------ */

export interface ParsedRow {
  id: string;
  rawName: string;
  sl: number | null;
  order: number | null;
  line: number;
}

export interface ParsedBranch {
  code: string;
  name: string;
  rows: ParsedRow[];
  displayedSl: number | null;
  displayedOrder: number | null;
}

export interface ParsedDocument {
  date: string | null;
  branches: ParsedBranch[];
  warnings: string[];
}

const isNameHeader = (value: string) =>
  value === "ten" || value === "san pham" || value.startsWith("ten san pham");

const isSlHeader = (value: string) =>
  value === "sl" || value === "so luong" || value.startsWith("so luong");

const isOrderHeader = (value: string) =>
  value === "order" || value.startsWith("order") || value === "don hang" || value.startsWith("don hang");

const BRANCH_RE = /(?:chi nhanh|cn)\s*[:#-]?\s*(\d{3})/;

interface BranchHeader {
  row: number;
  col: number;
  code: string;
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 8).join("\n");
  const counts: Record<string, number> = {
    "\t": (sample.match(/\t/g) ?? []).length,
    ";": (sample.match(/;/g) ?? []).length,
    ",": (sample.match(/,/g) ?? []).length,
  };
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : ",";
}

/** Tách CSV/TSV có hỗ trợ ô trong ngoặc kép và xuống dòng trong ô. */
export function parseDelimited(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(clean.split(/\r?\n/));
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  row.push(field);
  rows.push(row);
  return rows;
}

function cell(row: string[] | undefined, index: number | null): string {
  if (!row || index === null || index < 0) return "";
  return String(row[index] ?? "").trim();
}

function parseDate(matrix: string[][]): string | null {
  const preferred: string[] = [];
  const others: string[] = [];
  for (const row of matrix) {
    for (const raw of row) {
      const value = String(raw ?? "");
      if (!value) continue;
      const norm = normalizeText(value);
      if (norm.includes("ngay") || norm.includes("dat hang")) preferred.push(value);
      else others.push(value);
    }
  }
  for (const value of [...preferred, ...others]) {
    const m = value.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (!m) continue;
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (day < 1 || day > 31 || month < 1 || month > 12) continue;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

/**
 * Đọc ma trận ô thành 3 bảng chi nhánh.
 *
 * Hỗ trợ cả hai kiểu dán từ Excel:
 *  - 3 bảng xếp dọc (mỗi bảng có tiêu đề riêng);
 *  - 3 bảng nằm ngang, mỗi bảng một nhóm cột.
 */
export function parseMatrix(matrix: string[][], fallbackBranch?: string): ParsedDocument {
  const warnings: string[] = [];
  const branchHeaders: BranchHeader[] = [];

  matrix.forEach((row, rowIndex) => {
    row.forEach((raw, colIndex) => {
      const norm = normalizeText(raw);
      if (!norm) return;
      const match = norm.match(BRANCH_RE);
      if (match) {
        branchHeaders.push({ row: rowIndex, col: colIndex, code: match[1] });
        return;
      }
      if (/^(111|261|130)$/.test(norm)) {
        branchHeaders.push({ row: rowIndex, col: colIndex, code: norm });
      }
    });
  });

  const headerRows: number[] = [];
  matrix.forEach((row, rowIndex) => {
    const norms = row.map(normalizeText);
    if (norms.some(isNameHeader) && norms.some((value) => isSlHeader(value) || isOrderHeader(value))) {
      headerRows.push(rowIndex);
    }
  });

  if (headerRows.length === 0) {
    return {
      date: parseDate(matrix),
      branches: [],
      warnings: ["Không tìm thấy dòng tiêu đề Tên / SL / ORDER. Hãy dán đúng bảng hoặc tải tệp CSV."],
    };
  }

  const merged = new Map<string, ParsedBranch>();
  const date = parseDate(matrix);

  for (const headerRow of headerRows) {
    const header = matrix[headerRow] ?? [];
    const norms = header.map(normalizeText);
    const starts = norms
      .map((value, index) => (isNameHeader(value) ? index : -1))
      .filter((index) => index >= 0);

    starts.forEach((start, groupIndex) => {
      const end = groupIndex + 1 < starts.length ? starts[groupIndex + 1] : header.length;
      const slCol = norms.findIndex((value, index) => index >= start && index < end && isSlHeader(value));
      const orderCol = norms.findIndex((value, index) => index >= start && index < end && isOrderHeader(value));
      if (slCol < 0 && orderCol < 0) return;

      const above = branchHeaders.filter((item) => item.row < headerRow);
      const inRange = above.filter((item) => item.col >= start && item.col < end);
      let code: string | null = inRange.length ? inRange[inRange.length - 1].code : null;
      if (!code && above.length === 1) code = above[0].code;
      if (!code && above.length > 1) {
        const nearest = [...above].sort(
          (a, b) => Math.abs(a.col - start) - Math.abs(b.col - start),
        )[0];
        code = nearest.code;
      }
      if (!code && fallbackBranch) code = fallbackBranch;
      if (!code) {
        warnings.push(`Không xác định được chi nhánh cho nhóm cột bắt đầu ở cột ${start + 1}.`);
        return;
      }

      const branchDef = branchByCode(code);
      const rows: ParsedRow[] = [];
      let displayedSl: number | null = null;
      let displayedOrder: number | null = null;

      for (let r = headerRow + 1; r < matrix.length; r += 1) {
        const row = matrix[r] ?? [];
        const rowNorms = row.map(normalizeText);
        if (rowNorms.some((value) => BRANCH_RE.test(value))) break;
        if (rowNorms.some(isNameHeader) && rowNorms.some((value) => isSlHeader(value) || isOrderHeader(value))) break;

        const rawName = cell(row, start);
        if (!rawName) continue;
        const nameNorm = normalizeText(rawName);
        if (!nameNorm) continue;

        if (nameNorm === "tong" || nameNorm.startsWith("tong ")) {
          displayedSl = parseQty(cell(row, slCol));
          displayedOrder = parseQty(cell(row, orderCol));
          break;
        }

        rows.push({
          id: `${code}-${r}-${start}`,
          rawName,
          sl: parseQty(cell(row, slCol)),
          order: parseQty(cell(row, orderCol)),
          line: r + 1,
        });
      }

      const existing = merged.get(code);
      if (existing) {
        existing.rows.push(...rows);
        existing.displayedSl = existing.displayedSl ?? displayedSl;
        existing.displayedOrder = existing.displayedOrder ?? displayedOrder;
      } else {
        merged.set(code, {
          code,
          name: branchDef?.name ?? `Chi nhánh ${code}`,
          rows,
          displayedSl,
          displayedOrder,
        });
      }
    });
  }

  if (branchHeaders.length === 0 && !fallbackBranch) {
    warnings.push("Bảng không có tiêu đề “Chi nhánh …”. Hãy chọn chi nhánh áp dụng ở cột bên phải.");
  }

  const order = new Map(BRANCHES.map((branch, index) => [branch.code, index]));
  const branches = [...merged.values()].sort(
    (a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99),
  );

  for (const branch of branches) {
    if (branch.rows.length === 0) warnings.push(`Chi nhánh ${branch.code} không có dòng sản phẩm nào.`);
  }

  return { date, branches, warnings };
}

export function parseTableText(text: string, fallbackBranch?: string): ParsedDocument {
  return parseMatrix(parseDelimited(text), fallbackBranch);
}

/* ------------------------------------------------------------------ */
/*  Danh mục biến thể Haravan                                          */
/* ------------------------------------------------------------------ */

export interface VariantCandidate {
  storeKey: string;
  productId: string;
  productName: string;
  variantId: string;
  variantTitle: string;
  sku: string;
  haystack: string;
}

export function buildVariantCatalog(products: HaravanProductSummary[], storeKey?: string): VariantCandidate[] {
  const scoped = storeKey ? products.filter((product) => product.storeKey === storeKey) : products;
  const source = scoped.length > 0 ? scoped : products;
  const out: VariantCandidate[] = [];
  for (const product of source) {
    for (const variant of product.variants) {
      out.push({
        storeKey: product.storeKey,
        productId: product.id,
        productName: product.name,
        variantId: variant.id,
        variantTitle: variant.title,
        sku: variant.sku,
        haystack: normalizeText(
          [product.name, variant.title, ...variant.options, variant.sku].join(" "),
        ),
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Ánh xạ                                                             */
/* ------------------------------------------------------------------ */

export type MatchState = "manual" | "exact" | "suggested" | "ambiguous" | "unmapped" | "ignored";

export interface MappingOverride {
  productId: string;
  variantId: string;
}

export interface ResolvedRow extends ParsedRow {
  branchCode: string;
  alias: AliasDef | null;
  candidate: VariantCandidate | null;
  candidates: VariantCandidate[];
  state: MatchState;
  qty: number | null;
}

export interface ResolvedBranch extends ParsedBranch {
  rows: ResolvedRow[];
}

function uniqueCandidates(list: VariantCandidate[]): VariantCandidate[] {
  const seen = new Set<string>();
  const out: VariantCandidate[] = [];
  for (const item of list) {
    if (seen.has(item.variantId)) continue;
    seen.add(item.variantId);
    out.push(item);
  }
  return out;
}

export function findAlias(rawName: string): AliasDef | null {
  const norm = normalizeText(rawName);
  return ALIASES.find((alias) => alias.aliases.some((item) => normalizeText(item) === norm)) ?? null;
}

export function resolveName(
  rawName: string,
  catalog: VariantCandidate[],
  overrides: Record<string, MappingOverride> = {},
): { alias: AliasDef | null; candidate: VariantCandidate | null; candidates: VariantCandidate[]; state: MatchState } {
  const norm = normalizeText(rawName);
  const alias = findAlias(rawName);
  const override = overrides[alias?.key ?? norm];

  if (override) {
    const candidate = catalog.find(
      (item) => item.variantId === override.variantId && (!override.productId || item.productId === override.productId),
    );
    if (candidate) return { alias, candidate, candidates: [candidate], state: "manual" };
    return { alias, candidate: null, candidates: [], state: "unmapped" };
  }

  if (alias?.group === "ignore") {
    return { alias, candidate: null, candidates: [], state: "ignored" };
  }

  if (alias) {
    const keyMatched = catalog.filter(
      (item) =>
        alias.keys.length > 0 &&
        alias.keys.every((key) => item.haystack.includes(key)) &&
        !(alias.exclude ?? []).some((key) => item.haystack.includes(key)),
    );
    // Trong các biến thể khớp khoá, ưu tiên tên sản phẩm trùng khít tên đầy đủ.
    const targetName = normalizeText(alias.productName);
    const exactNames = keyMatched.filter((item) => normalizeText(item.productName) === targetName);
    const candidates = uniqueCandidates(exactNames.length > 0 ? exactNames : keyMatched);
    if (candidates.length === 1) return { alias, candidate: candidates[0], candidates, state: "exact" };
    if (candidates.length > 1) return { alias, candidate: null, candidates, state: "ambiguous" };
    return { alias, candidate: null, candidates: [], state: "unmapped" };
  }

  const tokens = norm.split(" ").filter((token) => token.length >= 2);
  if (tokens.length === 0) return { alias: null, candidate: null, candidates: [], state: "unmapped" };
  const candidates = uniqueCandidates(
    catalog.filter((item) => tokens.every((token) => item.haystack.includes(token))),
  );
  if (candidates.length === 1) return { alias: null, candidate: candidates[0], candidates, state: "suggested" };
  if (candidates.length > 1) return { alias: null, candidate: null, candidates, state: "ambiguous" };
  return { alias: null, candidate: null, candidates: [], state: "unmapped" };
}

export function resolveDocument(
  doc: ParsedDocument,
  catalog: VariantCandidate[],
  overrides: Record<string, MappingOverride> = {},
): ResolvedBranch[] {
  return doc.branches.map((branch) => ({
    ...branch,
    rows: branch.rows.map((row) => {
      const resolution = resolveName(row.rawName, catalog, overrides);
      return {
        ...row,
        branchCode: branch.code,
        ...resolution,
        qty: row.order !== null && row.order > 0 ? row.order : null,
      };
    }),
  }));
}

/* ------------------------------------------------------------------ */
/*  Kiểm tra                                                           */
/* ------------------------------------------------------------------ */

export type TransferMode = "transfer" | "adjust";

export interface TransferSettings {
  mode: TransferMode;
  sourceLocationId: string;
  branchLocationIds: Record<string, string>;
  maxQty: number;
  forWrite: boolean;
}

export interface Issue {
  id: string;
  level: "block" | "warn" | "info";
  code: string;
  message: string;
  branchCode?: string;
  rowId?: string;
  scope: "all" | "write";
}

export function validateDocument(
  doc: ParsedDocument,
  branches: ResolvedBranch[],
  settings: TransferSettings,
  today = new Date(),
): Issue[] {
  const issues: Issue[] = [];
  let sequence = 0;
  const push = (issue: Omit<Issue, "id">) => {
    sequence += 1;
    issues.push({ ...issue, id: `issue-${sequence}` });
  };

  if (branches.length === 0) {
    push({
      level: "block",
      code: "NO_TABLE",
      message: "Chưa đọc được bảng nào. Hãy dán bảng hoặc tải tệp CSV/Excel.",
      scope: "all",
    });
    return issues;
  }

  if (!doc.date) {
    push({
      level: "warn",
      code: "NO_DATE",
      message: "Không đọc được ngày đặt hàng trên bảng. Phiếu nháp sẽ dùng ngày hôm nay.",
      scope: "all",
    });
  } else {
    const parsed = new Date(`${doc.date}T00:00:00`);
    const diffDays = (parsed.getTime() - today.getTime()) / 86_400_000;
    if (diffDays > 1) {
      push({
        level: "warn",
        code: "FUTURE_DATE",
        message: `Ngày trên bảng (${doc.date}) ở tương lai. Kiểm tra lại trước khi ghi.`,
        scope: "all",
      });
    }
  }

  let totalImportRows = 0;

  for (const branch of branches) {
    const rows = branch.rows;
    const imported = rows.filter((row) => row.qty !== null && row.state !== "ignored");
    totalImportRows += imported.length;

    if (settings.forWrite) {
      if (!settings.branchLocationIds[branch.code]) {
        push({
          level: "block",
          code: "NO_BRANCH_LOCATION",
          branchCode: branch.code,
          message: `Chi nhánh ${branch.code} chưa được gán kho Haravan.`,
          scope: "write",
        });
      }
      if (settings.mode === "transfer" && !settings.sourceLocationId) {
        push({
          level: "block",
          code: "NO_SOURCE_LOCATION",
          message: "Chế độ điều chuyển cần chọn kho nguồn.",
          scope: "write",
        });
      }
      if (
        settings.mode === "transfer" &&
        settings.sourceLocationId &&
        settings.sourceLocationId === settings.branchLocationIds[branch.code]
      ) {
        push({
          level: "block",
          code: "SAME_LOCATION",
          branchCode: branch.code,
          message: `Kho nguồn trùng kho đích của chi nhánh ${branch.code}.`,
          scope: "write",
        });
      }
    }

    const sumOrder = rows.reduce((sum, row) => sum + (row.order ?? 0), 0);
    const sumSl = rows.reduce((sum, row) => sum + (row.sl ?? 0), 0);

    if (branch.displayedOrder !== null && branch.displayedOrder !== sumOrder) {
      push({
        level: "warn",
        code: "TOTAL_ORDER_MISMATCH",
        branchCode: branch.code,
        message: `Tổng ORDER trên bảng là ${branch.displayedOrder} nhưng cộng từng dòng được ${sumOrder}. Hệ thống dùng từng dòng, không dùng dòng tổng.`,
        scope: "all",
      });
    }
    if (branch.displayedSl !== null && branch.displayedSl !== sumSl) {
      push({
        level: "warn",
        code: "TOTAL_SL_MISMATCH",
        branchCode: branch.code,
        message: `Tổng SL trên bảng là ${branch.displayedSl} nhưng cộng từng dòng được ${sumSl}.`,
        scope: "all",
      });
    }

    const byVariant = new Map<string, number>();
    for (const row of rows) {
      if (row.state === "ignored") {
        if ((row.order ?? 0) > 0) {
          push({
            level: "warn",
            code: "IGNORED_WITH_ORDER",
            branchCode: branch.code,
            rowId: row.id,
            message: `“${row.rawName}” được cấu hình bỏ qua nhưng có ORDER ${row.order}.`,
            scope: "all",
          });
        }
        continue;
      }
      if (row.order === null) continue;
      if (row.order < 0) {
        push({
          level: "block",
          code: "NEGATIVE_QTY",
          branchCode: branch.code,
          rowId: row.id,
          message: `“${row.rawName}” có ORDER âm (${row.order}).`,
          scope: "all",
        });
        continue;
      }
      if (row.order === 0) continue;
      if (row.order > settings.maxQty) {
        push({
          level: "warn",
          code: "QTY_OVER_MAX",
          branchCode: branch.code,
          rowId: row.id,
          message: `“${row.rawName}” có ORDER ${row.order}, vượt ngưỡng ${settings.maxQty}.`,
          scope: "all",
        });
      }
      if (row.state === "ambiguous") {
        push({
          level: "block",
          code: "AMBIGUOUS",
          branchCode: branch.code,
          rowId: row.id,
          message: `“${row.rawName}” khớp ${row.candidates.length} biến thể. Chọn đúng biến thể trước khi ghi.`,
          scope: "all",
        });
      } else if (row.state === "unmapped" || !row.candidate) {
        push({
          level: "block",
          code: "UNMAPPED",
          branchCode: branch.code,
          rowId: row.id,
          message: `“${row.rawName}” chưa ánh xạ được sang sản phẩm Haravan.`,
          scope: "all",
        });
      }
      if (row.candidate) {
        const key = row.candidate.variantId;
        byVariant.set(key, (byVariant.get(key) ?? 0) + 1);
      }
    }

    for (const [variantId, count] of byVariant) {
      if (count <= 1) continue;
      const row = rows.find((item) => item.candidate?.variantId === variantId);
      push({
        level: "warn",
        code: "DUPLICATE_VARIANT",
        branchCode: branch.code,
        rowId: row?.id,
        message: `Biến thể ${variantId} xuất hiện ${count} lần trong chi nhánh ${branch.code}; hệ thống sẽ gộp số lượng.`,
        scope: "all",
      });
    }
  }

  if (totalImportRows === 0) {
    push({
      level: "block",
      code: "NO_IMPORT_LINES",
      message: "Không có dòng nào có ORDER > 0 để nhập.",
      scope: "all",
    });
  }

  return issues;
}

/* ------------------------------------------------------------------ */
/*  Dòng hàng & payload                                                */
/* ------------------------------------------------------------------ */

export interface TransferLine {
  branchCode: string;
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  variantTitle: string;
  unit: string;
  qty: number;
}

export function linesByBranch(branches: ResolvedBranch[]): Record<string, TransferLine[]> {
  const out: Record<string, TransferLine[]> = {};
  for (const branch of branches) {
    const map = new Map<string, TransferLine>();
    for (const row of branch.rows) {
      if (!row.candidate || row.qty === null || row.qty <= 0) continue;
      const existing = map.get(row.candidate.variantId);
      if (existing) {
        existing.qty += row.qty;
        continue;
      }
      map.set(row.candidate.variantId, {
        branchCode: branch.code,
        productId: row.candidate.productId,
        variantId: row.candidate.variantId,
        sku: row.candidate.sku,
        productName: row.candidate.productName,
        variantTitle: row.candidate.variantTitle,
        unit: row.alias?.unit ?? "",
        qty: row.qty,
      });
    }
    out[branch.code] = [...map.values()];
  }
  return out;
}

/** FNV-1a 32-bit, đủ để tạo khoá chống trùng ngắn gọn. */
export function shortHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, "0");
}

export function idempotencyKey(date: string | null, branchCode: string, lines: TransferLine[]): string {
  const body = [...lines]
    .sort((a, b) => a.variantId.localeCompare(b.variantId))
    .map((line) => `${line.variantId}:${line.qty}`)
    .join("|");
  return `UMBO-${date ?? "NO-DATE"}-${branchCode}-${shortHash(`${date}|${branchCode}|${body}`)}`;
}

export function draftNote(date: string | null, branchName: string, key: string): string {
  return `Nhập theo bảng đặt hàng ${date ?? "hôm nay"} · ${branchName} · ${key}`;
}

const numericId = (value: string): number | string => {
  const n = Number(value);
  return Number.isFinite(n) && String(n) === value ? n : value;
};

export interface TransferPayload {
  transfer: {
    from_loc_id: number | string;
    to_loc_id: number | string;
    note: string;
    reason: "newproduct";
    received_at: string;
    user_id?: number | string;
    line_items: { product_id: number | string; product_variant_id: number | string; quantity: number }[];
  };
}

export interface AdjustPayload {
  inventory: {
    location_id: number | string;
    type: "adjust";
    reason: "newproduct";
    note: string;
    line_items: { product_id: number | string; product_variant_id: number | string; quantity: number }[];
  };
}

export function buildPayload(
  mode: TransferMode,
  targetLocationId: string,
  sourceLocationId: string,
  note: string,
  date: string | null,
  lines: TransferLine[],
  userId?: string,
): TransferPayload | AdjustPayload {
  const lineItems = lines.map((line) => ({
    product_id: numericId(line.productId),
    product_variant_id: numericId(line.variantId),
    quantity: line.qty,
  }));
  const receivedAt = date ? `${date}T12:00:00+07:00` : new Date().toISOString();

  if (mode === "transfer") {
    return {
      transfer: {
        from_loc_id: numericId(sourceLocationId),
        to_loc_id: numericId(targetLocationId),
        note,
        reason: "newproduct",
        received_at: receivedAt,
        ...(userId ? { user_id: numericId(userId) } : {}),
        line_items: lineItems,
      },
    };
  }
  return {
    inventory: {
      location_id: numericId(targetLocationId),
      type: "adjust",
      reason: "newproduct",
      note,
      line_items: lineItems,
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Đối chiếu sau khi ghi                                              */
/* ------------------------------------------------------------------ */

export interface DraftLineLike {
  product_variant_id?: number | string;
  variant_id?: number | string;
  quantity?: number | string;
  qty?: number | string;
}

export function compareDraftLines(
  expected: TransferLine[],
  actual: DraftLineLike[],
): { ok: boolean; mismatches: string[] } {
  const actualMap = new Map<string, number>();
  for (const item of actual) {
    const id = String(item.product_variant_id ?? item.variant_id ?? "");
    if (!id) continue;
    actualMap.set(id, (actualMap.get(id) ?? 0) + Number(item.quantity ?? item.qty ?? 0));
  }
  const mismatches: string[] = [];
  for (const line of expected) {
    const got = actualMap.get(line.variantId);
    if (got === undefined) mismatches.push(`Thiếu ${line.productName} (${line.variantTitle})`);
    else if (got !== line.qty) mismatches.push(`${line.productName}: cần ${line.qty}, phiếu có ${got}`);
    actualMap.delete(line.variantId);
  }
  for (const [variantId, qty] of actualMap) {
    mismatches.push(`Phiếu có thêm biến thể ${variantId} với số lượng ${qty}`);
  }
  return { ok: mismatches.length === 0, mismatches };
}

/* ------------------------------------------------------------------ */
/*  CSV                                                                */
/* ------------------------------------------------------------------ */

export function draftCsv(branches: ResolvedBranch[]): string {
  const header = ["Chi nhánh", "Tên trên bảng", "Sản phẩm Haravan", "Biến thể", "SKU", "Đơn vị", "SL", "ORDER", "Trạng thái"];
  const rows: string[][] = [header];
  for (const branch of branches) {
    for (const row of branch.rows) {
      rows.push([
        `${branch.code} · ${branch.name}`,
        row.rawName,
        row.candidate?.productName ?? row.alias?.productName ?? "",
        row.candidate?.variantTitle ?? "",
        row.candidate?.sku ?? "",
        row.alias?.unit ?? "",
        row.sl === null ? "" : String(row.sl),
        row.order === null ? "" : String(row.order),
        row.state,
      ]);
    }
  }
  return rows
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
}
