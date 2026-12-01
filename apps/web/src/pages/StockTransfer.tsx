import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeftRight, CheckCircle2, ClipboardPaste, Download, FileSpreadsheet,
  Image as ImageIcon, Info, Link2, Loader2, MapPin, Package, RefreshCw, Save, ScanLine,
  ShieldCheck, Trash2, Upload, XCircle,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { AgentTransferPanel } from "../components/AgentTransferPanel";
import { Card, CardHeader, ConfirmDialog, EmptyState, KpiCard, Modal, Tabs, ToneChip } from "../components/ui";
import { useApp } from "../store/AppStore";
import { cn, fmtDateTime, fmtNum, timeAgo } from "../lib/utils";
import {
  HaravanError, fetchHaravanLocations, fetchHaravanTransfer, fetchHaravanUsers, findHaravanTransfers,
  haravanPost, type HaravanLocation, type HaravanTransfer, type HaravanUser,
} from "../lib/haravan";
import { BRANCHES, branchByCode, buildOfflineProducts } from "../data/transferCatalog";
import type { AgentPlan, AgentRun } from "../lib/agent";
import {
  buildPayload, buildVariantCatalog, compareDraftLines, draftCsv, draftNote, idempotencyKey,
  linesByBranch, normalizeText, parseMatrix, parseQty, parseTableText, resolveDocument,
  validateDocument, type Issue, type MappingOverride, type MatchState, type ParsedDocument,
  type ResolvedBranch, type ResolvedRow, type TransferLine, type TransferMode, type TransferSettings,
} from "../lib/transfer";

/* ------------------------------------------------------------------ */
/*  Lưu cục bộ                                                         */
/* ------------------------------------------------------------------ */

const LS = {
  overrides: "umbo-transfer-overrides-v1",
  locations: "umbo-transfer-locations-v1",
  drafts: "umbo-transfer-drafts-v1",
  user: "umbo-transfer-user-v1",
  names: "umbo-transfer-location-names-v1",
};

/** Tên kho nhập tay — dùng khi không có API để đọc danh sách kho Haravan. */
interface ManualNames {
  source: string;
  branches: Record<string, string>;
}

const EMPTY_NAMES: ManualNames = { source: "", branches: {} };

interface LocalDraft {
  id: string;
  key: string;
  createdAt: string;
  date: string | null;
  branchCode: string;
  branchName: string;
  mode: TransferMode;
  lines: TransferLine[];
  status: "local" | "haravan";
  haravanId?: string;
  transferNumber?: string;
  verified?: boolean;
  mismatches?: string[];
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* trình duyệt chặn lưu trữ */ }
}

function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF", text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, "utf-8");
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/* ------------------------------------------------------------------ */
/*  Nhãn trạng thái ánh xạ                                             */
/* ------------------------------------------------------------------ */

const STATE_META: Record<MatchState, { label: string; tone: string }> = {
  exact: { label: "Đã khớp", tone: "ok" },
  manual: { label: "Chọn tay", tone: "info" },
  suggested: { label: "Gợi ý", tone: "warn" },
  ambiguous: { label: "Trùng biến thể", tone: "danger" },
  unmapped: { label: "Chưa ánh xạ", tone: "danger" },
  ignored: { label: "Bỏ qua", tone: "slate" },
};

/** Ưu tiên tài khoản quản trị của cửa hàng khi chọn người tạo phiếu mặc định. */
function userRank(user: HaravanUser): number {
  const name = normalizeText(`${user.last_name ?? ""} ${user.first_name ?? ""}`).trim();
  const email = normalizeText(user.email ?? "");
  if (name === "admin") return 0;
  if (name.startsWith("admin") && email.includes("umbomilk")) return 1;
  if (name.startsWith("admin")) return 2;
  if (name.includes("quan tri")) return 3;
  return 4;
}

function StateChip({ state }: { state: MatchState }) {
  const meta = STATE_META[state];
  return <ToneChip label={meta.label} tone={meta.tone} dot />;
}

function IssueList({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-ok/25 bg-ok-soft px-3 py-2 text-[0.74rem] text-ink-2">
        <CheckCircle2 size={14} className="text-ok" /> Không có lỗi chặn nào.
      </div>
    );
  }
  return (
    <ul className="space-y-1.5">
      {issues.map((issue) => {
        const tone = issue.level === "block" ? "danger" : issue.level === "warn" ? "warn" : "info";
        const Icon = issue.level === "block" ? XCircle : issue.level === "warn" ? AlertTriangle : Info;
        return (
          <li
            key={issue.id}
            className="flex items-start gap-2 rounded-lg border px-3 py-2 text-[0.72rem] leading-snug"
            style={{ borderColor: `color-mix(in srgb, var(--${tone}) 28%, transparent)`, background: `var(--${tone}-soft)` }}
          >
            <Icon size={13} className="mt-0.5 shrink-0" style={{ color: `var(--${tone})` }} />
            <span className="text-ink-2">
              {issue.branchCode && <span className="mr-1 font-semibold text-ink">CN {issue.branchCode}</span>}
              {issue.message}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/*  Trang                                                              */
/* ------------------------------------------------------------------ */

export default function StockTransfer() {
  const { haravan, syncHaravan, addToast, currentUser, requirePermission } = useApp();

  const [rawText, setRawText] = useState("");
  const [doc, setDoc] = useState<ParsedDocument | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [inputTab, setInputTab] = useState<"paste" | "file" | "image">("paste");
  const [fallbackBranch, setFallbackBranch] = useState("111");
  const [activeBranch, setActiveBranch] = useState("111");
  const [qtyEdits, setQtyEdits] = useState<Record<string, number | null>>({});
  const [overrides, setOverrides] = useState<Record<string, MappingOverride>>(() => loadJson(LS.overrides, {}));
  const [branchLocations, setBranchLocations] = useState<Record<string, string>>(() => loadJson(LS.locations, {}));
  const [manualNames, setManualNames] = useState<ManualNames>(() => loadJson(LS.names, EMPTY_NAMES));
  const [sourceLocationId, setSourceLocationId] = useState(() => loadJson<string>(`${LS.locations}-source`, ""));
  const [mode, setMode] = useState<TransferMode>("transfer");
  const [maxQty, setMaxQty] = useState(200);
  const [locations, setLocations] = useState<HaravanLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState<string | null>(null);
  const [users, setUsers] = useState<HaravanUser[]>([]);
  const [haravanUserId, setHaravanUserId] = useState(() => loadJson<string>(LS.user, ""));
  const [drafts, setDrafts] = useState<LocalDraft[]>(() => loadJson(LS.drafts, []));
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [results, setResults] = useState<LocalDraft[]>([]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const autoMapped = useRef(false);

  useEffect(() => saveJson(LS.overrides, overrides), [overrides]);
  useEffect(() => saveJson(LS.locations, branchLocations), [branchLocations]);
  useEffect(() => saveJson(LS.names, manualNames), [manualNames]);
  useEffect(() => saveJson(`${LS.locations}-source`, sourceLocationId), [sourceLocationId]);
  useEffect(() => saveJson(LS.user, haravanUserId), [haravanUserId]);
  useEffect(() => saveJson(LS.drafts, drafts), [drafts]);

  const loadLocations = async () => {
    if (!haravan.configured) {
      setLocationsError("Chưa cấu hình Haravan nên chưa đọc được danh sách kho.");
      return;
    }
    setLocationsLoading(true);
    setLocationsError(null);
    try {
      const list = await fetchHaravanLocations("umbo");
      setLocations(list);
      if (list.length === 0) setLocationsError("Haravan không trả về kho nào cho cửa hàng Ụm Bò.");
    } catch (error) {
      setLocationsError(error instanceof HaravanError ? error.message : "Không đọc được danh sách kho Haravan.");
    } finally {
      setLocationsLoading(false);
    }
  };

  useEffect(() => {
    if (!haravan.configured || locations.length > 0 || locationsLoading) return;
    void loadLocations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haravan.configured]);

  useEffect(() => {
    if (!haravan.configured || users.length > 0) return;
    let cancelled = false;
    void fetchHaravanUsers("umbo").then((list) => {
      if (cancelled) return;
      setUsers(list);
      const preferred = [...list].sort((a, b) => userRank(a) - userRank(b))[0];
      setHaravanUserId((prev) => prev || (preferred?.id ? String(preferred.id) : ""));
    });
    return () => { cancelled = true; };
  }, [haravan.configured, users.length]);

  const sortedUsers = useMemo(
    () => [...users].sort((a, b) => userRank(a) - userRank(b)),
    [users],
  );

  useEffect(() => {
    if (autoMapped.current || locations.length === 0) return;
    autoMapped.current = true;
    setBranchLocations((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const next: Record<string, string> = {};
      for (const branch of BRANCHES) {
        const matches = locations.filter((location) => {
          const haystack = normalizeText(
            `${location.name} ${location.address1 ?? ""} ${location.city ?? ""} ${location.province ?? ""}`,
          );
          return branch.keywords.some((keyword) => haystack.includes(keyword));
        });
        if (matches.length === 1) next[branch.code] = String(matches[0].id);
      }
      return next;
    });
  }, [locations]);

  const offlineCatalog = useMemo(() => buildVariantCatalog(buildOfflineProducts(), "umbo"), []);

  const catalog = useMemo(
    () => (haravan.productSample.length > 0 ? buildVariantCatalog(haravan.productSample, "umbo") : offlineCatalog),
    [haravan.productSample, offlineCatalog],
  );
  const catalogOffline = haravan.productSample.length === 0;

  const editedDoc = useMemo<ParsedDocument | null>(() => {
    if (!doc) return null;
    if (Object.keys(qtyEdits).length === 0) return doc;
    return {
      ...doc,
      branches: doc.branches.map((branch) => ({
        ...branch,
        rows: branch.rows.map((row) => (
          Object.prototype.hasOwnProperty.call(qtyEdits, row.id) ? { ...row, order: qtyEdits[row.id] } : row
        )),
      })),
    };
  }, [doc, qtyEdits]);

  const resolved = useMemo<ResolvedBranch[]>(
    () => (editedDoc ? resolveDocument(editedDoc, catalog, overrides) : []),
    [editedDoc, catalog, overrides],
  );

  const settings: TransferSettings = useMemo(() => ({
    mode,
    sourceLocationId,
    branchLocationIds: branchLocations,
    maxQty,
    forWrite: false,
  }), [mode, sourceLocationId, branchLocations, maxQty]);

  const writeSettings: TransferSettings = useMemo(() => ({ ...settings, forWrite: true }), [settings]);

  const issues = useMemo(
    () => (editedDoc ? validateDocument(editedDoc, resolved, settings) : []),
    [editedDoc, resolved, settings],
  );

  const writeIssues = useMemo(
    () => (editedDoc ? validateDocument(editedDoc, resolved, writeSettings) : []),
    [editedDoc, resolved, writeSettings],
  );

  const lines = useMemo(() => linesByBranch(resolved), [resolved]);
  const blockCount = issues.filter((issue) => issue.level === "block").length;
  const writeBlockCount = writeIssues.filter((issue) => issue.level === "block").length;

  /* ---------------- kế hoạch cho agent Playwright ---------------- */

  const sourceLocationName = useMemo(
    () => locations.find((location) => String(location.id) === sourceLocationId)?.name ?? manualNames.source.trim(),
    [locations, sourceLocationId, manualNames.source],
  );

  const agentPlan = useMemo<AgentPlan>(() => ({
    date: editedDoc?.date ?? null,
    branches: resolved
      .map((branch) => ({
        branchCode: branch.code,
        branchName: branch.name,
        sourceLocationName,
        targetLocationName: locations.find((location) => String(location.id) === branchLocations[branch.code])?.name
          ?? (manualNames.branches[branch.code] ?? "").trim(),
        lines: (lines[branch.code] ?? []).map((line) => ({
          sku: line.sku,
          productName: line.productName,
          variantTitle: line.variantTitle,
          qty: line.qty,
        })),
      }))
      .filter((branch) => branch.lines.length > 0),
  }), [editedDoc?.date, resolved, lines, locations, branchLocations, sourceLocationName, manualNames.branches]);

  const agentBlockedReason = useMemo(() => {
    if (mode !== "transfer") return "Agent hiện chỉ điền form điều chuyển. Chuyển chế độ ghi sang “Điều chuyển”.";
    if (agentPlan.branches.length === 0) return "Chưa có dòng ORDER > 0 nào đã ánh xạ.";
    if (writeBlockCount > 0) return `Còn ${writeBlockCount} lỗi chặn cần xử lý trước khi chạy agent.`;
    if (!sourceLocationName) return "Chưa chọn kho nguồn.";
    const missing = agentPlan.branches.filter((branch) => !branch.targetLocationName).map((branch) => branch.branchCode);
    if (missing.length > 0) return `Chưa gán kho đích cho chi nhánh ${missing.join(", ")}.`;
    return undefined;
  }, [mode, agentPlan, writeBlockCount, sourceLocationName]);

  const warnCount = issues.filter((issue) => issue.level === "warn").length;
  const totalImportRows = resolved.reduce(
    (sum, branch) => sum + branch.rows.filter((row) => row.qty !== null && row.state !== "ignored").length,
    0,
  );
  const totalQty = resolved.reduce(
    (sum, branch) => sum + branch.rows.reduce((inner, row) => inner + (row.qty ?? 0), 0),
    0,
  );

  const active = resolved.find((branch) => branch.code === activeBranch) ?? resolved[0] ?? null;
  const activeIssues = issues.filter((issue) => !issue.branchCode || issue.branchCode === active?.code);

  const catalogByProduct = useMemo(() => {
    const map = new Map<string, { productName: string; variants: typeof catalog }>();
    for (const item of catalog) {
      const group = map.get(item.productId) ?? { productName: item.productName, variants: [] };
      group.variants.push(item);
      map.set(item.productId, group);
    }
    return [...map.entries()].map(([productId, group]) => ({ productId, ...group }));
  }, [catalog]);

  /* ---------------- nhập bảng ---------------- */

  const applyDocument = (parsed: ParsedDocument, sourceLabel: string) => {
    if (parsed.branches.length === 0) {
      setDoc(parsed);
      setParseError(parsed.warnings[0] ?? "Không đọc được bảng nào.");
      addToast({ title: "Chưa đọc được bảng", body: parsed.warnings[0] ?? "Kiểm tra lại tiêu đề Tên / SL / ORDER.", severity: "P2" });
      return;
    }
    setDoc(parsed);
    setQtyEdits({});
    setParseError(null);
    setActiveBranch(parsed.branches[0].code);
    const rows = parsed.branches.reduce((sum, branch) => sum + branch.rows.length, 0);
    addToast({
      title: "Đã đọc bảng",
      body: `${sourceLabel}: ${parsed.branches.length} chi nhánh, ${rows} dòng sản phẩm.`,
      severity: "P3",
    });
  };

  const handlePaste = () => {
    if (!rawText.trim()) {
      addToast({ title: "Chưa có dữ liệu", body: "Dán bảng từ Excel vào ô bên trên trước.", severity: "P2" });
      return;
    }
    applyDocument(parseTableText(rawText, fallbackBranch), "Bảng dán");
  };

  const handleFile = async (file: File) => {
    setBusy("Đang đọc tệp…");
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const XLSX = await import("xlsx");
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "" });
        const matrix = rows.map((row) => (Array.isArray(row) ? row.map((value) => String(value ?? "")) : []));
        applyDocument(parseMatrix(matrix, fallbackBranch), file.name);
      } else {
        const text = await readAsText(file);
        applyDocument(parseTableText(text, fallbackBranch), file.name);
      }
    } catch (error) {
      addToast({ title: "Không đọc được tệp", body: error instanceof Error ? error.message : "Tệp không hợp lệ.", severity: "P2" });
    } finally {
      setBusy(null);
    }
  };

  const handleImage = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      addToast({ title: "Tệp không phải ảnh", body: "Chọn ảnh PNG/JPG hoặc dùng tab dán bảng.", severity: "P2" });
      return;
    }
    setBusy("Đang gửi ảnh cho bộ OCR…");
    try {
      const dataUrl = await readAsDataUrl(file);
      setImagePreview(dataUrl);
      const response = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl, mimeType: file.type }),
      });
      const body = await response.json() as { text?: string; rows?: string[][]; error?: string; hint?: string };
      if (!response.ok) {
        addToast({
          title: body.error ?? "Bộ OCR chưa sẵn sàng",
          body: body.hint ?? "Dán bảng từ Excel hoặc tải CSV/Excel để chạy ngay.",
          severity: "P2",
        });
        return;
      }
      if (Array.isArray(body.rows) && body.rows.length > 0) {
        applyDocument(parseMatrix(body.rows, fallbackBranch), "Ảnh OCR");
      } else if (body.text) {
        applyDocument(parseTableText(body.text, fallbackBranch), "Ảnh OCR");
      } else {
        addToast({ title: "OCR không trả nội dung", body: "Thử ảnh rõ hơn hoặc dán bảng trực tiếp.", severity: "P2" });
      }
    } catch (error) {
      addToast({ title: "Lỗi OCR", body: error instanceof Error ? error.message : "Không gọi được bộ OCR.", severity: "P2" });
    } finally {
      setBusy(null);
    }
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith("image/")) void handleImage(file);
    else void handleFile(file);
  };

  /* ---------------- ánh xạ ---------------- */

  const setOverride = (row: ResolvedRow, variantId: string) => {
    const key = row.alias?.key ?? normalizeText(row.rawName);
    if (!variantId) {
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    const candidate = catalog.find((item) => item.variantId === variantId);
    if (!candidate) return;
    setOverrides((prev) => ({ ...prev, [key]: { productId: candidate.productId, variantId: candidate.variantId } }));
  };

  const currentVariantId = (row: ResolvedRow) => row.candidate?.variantId ?? "";

  /* ---------------- tạo nháp ---------------- */

  const saveLocalDraft = () => {
    if (!editedDoc || resolved.length === 0) return;
    const created: LocalDraft[] = [];
    for (const branch of resolved) {
      const branchLines = lines[branch.code] ?? [];
      if (branchLines.length === 0) continue;
      const key = idempotencyKey(editedDoc.date, branch.code, branchLines);
      const draft: LocalDraft = {
        id: `draft-${Date.now()}-${branch.code}`,
        key,
        createdAt: new Date().toISOString(),
        date: editedDoc.date,
        branchCode: branch.code,
        branchName: branch.name,
        mode,
        lines: branchLines,
        status: "local",
      };
      created.push(draft);
    }
    if (created.length === 0) {
      addToast({ title: "Không có dòng để lưu", body: "Chưa có sản phẩm nào có ORDER > 0 và đã ánh xạ.", severity: "P2" });
      return;
    }
    setDrafts((prev) => [...created, ...prev].slice(0, 50));
    addToast({ title: "Đã lưu nháp nội bộ", body: `${created.length} phiếu · ${created.reduce((sum, item) => sum + item.lines.length, 0)} dòng.`, severity: "P3" });
  };

  /* ---------------- agent Playwright ---------------- */

  const recordAgentRun = (run: AgentRun) => {
    if (!editedDoc || !run.results || run.results.length === 0) return;
    const created: LocalDraft[] = [];
    for (const result of run.results) {
      if (result.dryRun) continue;
      const branch = resolved.find((item) => item.code === result.branchCode);
      if (!branch) continue;
      const branchLines = lines[branch.code] ?? [];
      if (branchLines.length === 0) continue;
      created.push({
        id: `draft-${Date.now()}-${result.branchCode}`,
        key: idempotencyKey(editedDoc.date, branch.code, branchLines),
        createdAt: new Date().toISOString(),
        date: editedDoc.date,
        branchCode: branch.code,
        branchName: branch.name,
        mode,
        lines: branchLines,
        status: "haravan",
        transferNumber: result.transferNumber ?? undefined,
        verified: undefined,
      });
    }
    if (created.length === 0) return;
    setDrafts((prev) => [...created, ...prev].slice(0, 50));
    addToast({
      title: "Agent đã lưu nháp",
      body: `${created.length} phiếu · chưa nhận hàng. Mở Haravan để kiểm tra trước khi xác nhận.`,
      severity: "P3",
    });
  };

  const runHaravanDraft = async (note: string) => {
    if (!editedDoc) return;
    if (!requirePermission("inventory.transfer", "Ghi nháp Haravan")) return;
    if (!haravan.writeEnabled) {
      addToast({ title: "Chưa bật ghi Haravan", body: "Đặt HARAVAN_ALLOW_WRITE=1 trong apps/web/.env.local rồi khởi động lại.", severity: "P2" });
      return;
    }
    setBusy("Đang tạo phiếu nháp trên Haravan…");
    const created: LocalDraft[] = [];
    try {
      for (const branch of resolved) {
        const branchLines = lines[branch.code] ?? [];
        if (branchLines.length === 0) continue;
        const target = branchLocations[branch.code];
        if (!target) continue;
        const key = idempotencyKey(editedDoc.date, branch.code, branchLines);

        let duplicate: HaravanTransfer | undefined;
        try {
          const existing = await findHaravanTransfers("umbo", target);
          duplicate = existing.find((item) => String(item.note ?? "").includes(key));
        } catch {
          addToast({
            title: `Không đọc được phiếu cũ CN ${branch.code}`,
            body: "Vẫn tiếp tục tạo nháp. Hãy kiểm tra trùng trên Haravan sau khi xong.",
            severity: "P2",
          });
        }
        if (duplicate) {
          const draft: LocalDraft = {
            id: `draft-${Date.now()}-${branch.code}`,
            key,
            createdAt: new Date().toISOString(),
            date: editedDoc.date,
            branchCode: branch.code,
            branchName: branch.name,
            mode,
            lines: branchLines,
            status: "haravan",
            haravanId: String(duplicate.id ?? ""),
            transferNumber: duplicate.transfer_number,
            verified: true,
          };
          created.push(draft);
          addToast({ title: `CN ${branch.code} đã có nháp`, body: `Mở phiếu ${duplicate.transfer_number ?? duplicate.id}, không tạo trùng.`, severity: "P3" });
          continue;
        }

        const payload = buildPayload(mode, target, sourceLocationId, draftNote(editedDoc.date, branch.name, key), editedDoc.date, branchLines, haravanUserId);
        const response = await haravanPost<Record<string, unknown>>(
          mode === "transfer" ? "/inventories/transfer.json" : "/inventories/adjustorset.json",
          payload,
          "umbo",
        );
        const record = (response.transfer ?? response.inventory ?? response) as HaravanTransfer;
        const haravanId = String(record.id ?? "");
        const transferNumber = record.transfer_number;

        let verified: boolean | undefined;
        let mismatches: string[] | undefined;
        if (mode === "transfer" && haravanId) {
          try {
            const readBack = await fetchHaravanTransfer("umbo", haravanId);
            if (readBack) {
              const comparison = compareDraftLines(branchLines, readBack.line_items ?? []);
              verified = comparison.ok;
              mismatches = comparison.ok ? undefined : comparison.mismatches;
            }
          } catch {
            addToast({
              title: `Chưa đối chiếu được phiếu CN ${branch.code}`,
              body: "Phiếu đã tạo. Mở Haravan để kiểm tra số lượng trước khi nhận hàng.",
              severity: "P2",
            });
          }
        }

        const draft: LocalDraft = {
          id: `draft-${Date.now()}-${branch.code}`,
          key,
          createdAt: new Date().toISOString(),
          date: editedDoc.date,
          branchCode: branch.code,
          branchName: branch.name,
          mode,
          lines: branchLines,
          status: "haravan",
          haravanId,
          transferNumber,
          verified,
          mismatches,
        };
        created.push(draft);
        addToast({
          title: `Đã lưu nháp CN ${branch.code}`,
          body: `${branchLines.length} dòng · ${transferNumber ?? (haravanId || "chưa có mã")}${verified === false ? " · đối chiếu lệch" : ""}`,
          severity: verified === false ? "P2" : "P3",
        });
      }
      setDrafts((prev) => [...created, ...prev].slice(0, 50));
      setResults(created);
      setResultOpen(true);
      if (created.length > 0) {
        addToast({ title: "Hoàn tất ghi nháp", body: `${created.length} phiếu nháp đã được tạo. Chưa xác nhận tồn kho.`, severity: "P3" });
      }
    } catch (error) {
      const message = error instanceof HaravanError
        ? `${error.message}${error.hint ? ` — ${error.hint}` : ""}`
        : error instanceof Error ? error.message : "Lỗi không xác định";
      addToast({ title: "Ghi nháp thất bại", body: message, severity: "P0" });
    } finally {
      setBusy(null);
      setConfirmOpen(false);
    }
  };

  const verifyDraft = async (draft: LocalDraft) => {
    if (!draft.haravanId) return;
    setBusy(`Đang đối chiếu phiếu ${draft.transferNumber ?? draft.haravanId}…`);
    try {
      const readBack = await fetchHaravanTransfer("umbo", draft.haravanId);
      if (!readBack) {
        addToast({
          title: "Chưa đọc được chi tiết phiếu",
          body: "Haravan không trả chi tiết phiếu này. Mở Haravan để kiểm tra trực tiếp.",
          severity: "P2",
        });
        return;
      }
      const comparison = compareDraftLines(draft.lines, readBack.line_items ?? []);
      setDrafts((prev) => prev.map((item) => (
        item.id === draft.id
          ? { ...item, verified: comparison.ok, mismatches: comparison.ok ? undefined : comparison.mismatches }
          : item
      )));
      addToast({
        title: comparison.ok ? "Đối chiếu khớp" : "Đối chiếu lệch",
        body: comparison.ok ? "Số lượng và biến thể trên phiếu khớp bảng gốc." : comparison.mismatches.join(" · "),
        severity: comparison.ok ? "P3" : "P1",
      });
    } catch (error) {
      addToast({ title: "Không đọc lại được phiếu", body: error instanceof Error ? error.message : "Lỗi không xác định", severity: "P2" });
    } finally {
      setBusy(null);
    }
  };

  const downloadTemplate = () => {
    const rows: string[] = [];
    for (const branch of BRANCHES) {
      rows.push(`Chi nhánh ${branch.code}`);
      rows.push("Tên,SL,ORDER");
      for (const alias of ["Váng", "Váng ko", "Matcha", "Cacao", "Choco", "Dẻ", "Café", "Olong", "Chuối", "Mint", "Larva", "VSC PHÔ MAI", "VSC LÁ DỨA", "CHOCO BÒ NOLA", "Hộp Đựng Sữa Chua", "Túi Giữ Nhiệt Ụm Bò", "Thùng Xốp Vừa", "Thùng xốp lớn", "Thùng xốp Nhỏ"]) {
        rows.push(`"${alias}",,`);
      }
      rows.push("");
    }
    downloadText("mau-nhap-dieu-chuyen.csv", rows.join("\r\n"));
  };

  const exportResult = () => {
    if (!editedDoc) return;
    downloadText(`nhap-dieu-chuyen-${editedDoc.date ?? "hom-nay"}.csv`, draftCsv(resolved));
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((item) => item.id !== id));
  };

  /* ---------------- render ---------------- */

  return (
    <div>
      <PageHeader
        code="M30"
        title="Nhập & điều chuyển sữa giữa các cửa hàng"
        description="Đọc bảng đặt hàng ngày, ánh xạ đúng sản phẩm theo từng chi nhánh, kiểm tra số lượng rồi tạo phiếu nháp. Hệ thống không tự xác nhận tồn kho."
        badges={
          <>
            <ToneChip label="Chỉ tạo nháp" tone="ok" dot />
            <ToneChip label={haravan.writeEnabled ? "Đã bật ghi Haravan" : "Chưa bật ghi Haravan"} tone={haravan.writeEnabled ? "ok" : "warn"} />
            {catalog.length > 0 && <ToneChip label={`${catalog.length} biến thể đã nạp`} tone="slate" />}
          </>
        }
        actions={
          <>
            <button className="btn btn-sm" onClick={downloadTemplate}>
              <Download size={13} /> Tải mẫu CSV
            </button>
            <button
              className="btn btn-sm"
              onClick={() => void syncHaravan({ notify: true, limit: 100 })}
              disabled={!haravan.configured}
            >
              <RefreshCw size={13} /> Đồng bộ danh mục
            </button>
          </>
        }
      />

      {!haravan.configured && (
        <Card className="mb-3 border-warn/30 bg-warn-soft p-3">
          <div className="flex items-start gap-2 text-[0.76rem] text-ink-2">
            <AlertTriangle size={15} className="mt-0.5 text-warn" />
            <span>
              Chưa cấu hình Haravan. Bạn vẫn đọc và kiểm tra bảng được, nhưng chưa thể tự ánh xạ biến thể hoặc ghi nháp.
              Điền token trong <code className="rounded bg-surface-3 px-1">apps/web/.env.local</code> rồi tải lại trang.
            </span>
          </div>
        </Card>
      )}

      {haravan.configured && catalog.length === 0 && (
        <Card className="mb-3 border-info/30 bg-info-soft p-3">
          <div className="flex items-start gap-2 text-[0.76rem] text-ink-2">
            <Info size={15} className="mt-0.5 text-info" />
            <span>
              Chưa nạp danh mục sản phẩm. Bấm <strong>Đồng bộ danh mục</strong> để tải biến thể Haravan trước khi ánh xạ.
            </span>
          </div>
        </Card>
      )}

      {catalogOffline && (
        <Card className="mb-3 border-warn/30 bg-warn-soft p-3">
          <div className="flex items-start gap-2 text-[0.76rem] text-ink-2">
            <Info size={15} className="mt-0.5 text-warn" />
            <span>
              Không có API Haravan — đang dùng <strong>danh mục rút gọn 19 sản phẩm</strong> từ cấu hình alias.
              Agent Playwright sẽ tìm sản phẩm <strong>theo tên</strong> trên giao diện Haravan. Nút “Ghi nháp Haravan”
              qua API bị tắt; dùng <strong>Agent Haravan</strong> ở cột bên phải.
            </span>
          </div>
        </Card>
      )}

      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Chi nhánh đọc được" value={resolved.length} sub={resolved.map((branch) => branch.code).join(" · ") || "chưa có bảng"} icon={MapPin} tone="info" />
        <KpiCard label="Dòng cần nhập" value={totalImportRows} sub={`${totalQty} sản phẩm theo ORDER`} icon={Package} tone="ok" />
        <KpiCard label="Lỗi chặn" value={blockCount} sub="phải xử lý trước khi ghi" icon={XCircle} tone={blockCount > 0 ? "danger" : "ok"} />
        <KpiCard label="Cảnh báo" value={warnCount} sub="nên kiểm tra lại" icon={AlertTriangle} tone="warn" />
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-3">
          {/* Bước 1 */}
          <Card>
            <CardHeader
              title="1 · Nhận bảng đặt hàng"
              subtitle="Dán từ Excel, tải CSV/Excel hoặc gửi ảnh qua bộ OCR."
              icon={ClipboardPaste}
              right={<ToneChip label={doc ? `${doc.branches.length} chi nhánh` : "chưa có dữ liệu"} tone={doc ? "ok" : "slate"} />}
            />

            <div className="px-5 pb-5">
              <Tabs
                tabs={[
                  { id: "paste", label: "Dán bảng" },
                  { id: "file", label: "Tệp Excel / CSV" },
                  { id: "image", label: "Ảnh (OCR)" },
                ]}
                value={inputTab}
                onChange={(value) => setInputTab(value)}
              />

              <div className="mt-3">
                {inputTab === "paste" && (
                  <div>
                    <textarea
                      className="input font-mono text-[0.72rem]"
                      rows={7}
                      value={rawText}
                      onChange={(event) => setRawText(event.target.value)}
                      placeholder={"Chi nhánh 111\tTên\tSL\tORDER\nVáng\t37\t39\nVáng ko\t15\t20\n...\n\nChi nhánh 261\n..."}
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[0.68rem] text-muted">
                        Mẹo: chọn đúng vùng bảng trong Excel rồi Ctrl+C — cột Tên / SL / ORDER được giữ nguyên.
                      </p>
                      <button className="btn btn-primary btn-sm" onClick={handlePaste}>
                        <ClipboardPaste size={13} /> Đọc bảng
                      </button>
                    </div>
                  </div>
                )}

                {inputTab === "file" && (
                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".csv,.tsv,.txt,.xlsx,.xls"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleFile(file);
                        event.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={onDrop}
                      className={cn(
                        "flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors",
                        dragging ? "border-brand bg-brand-soft" : "border-line-strong bg-surface-2 hover:border-brand",
                      )}
                    >
                      <FileSpreadsheet size={22} className="text-brand" />
                      <span className="text-[0.8rem] font-medium text-ink">Chọn hoặc kéo tệp vào đây</span>
                      <span className="text-[0.68rem] text-muted">CSV, TSV, XLSX, XLS · tối đa 10 MB</span>
                    </button>
                  </div>
                )}

                {inputTab === "image" && (
                  <div>
                    <input
                      ref={imageRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleImage(file);
                        event.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => imageRef.current?.click()}
                      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={onDrop}
                      className={cn(
                        "flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors",
                        dragging ? "border-brand bg-brand-soft" : "border-line-strong bg-surface-2 hover:border-brand",
                      )}
                    >
                      <ScanLine size={22} className="text-brand" />
                      <span className="text-[0.8rem] font-medium text-ink">Gửi ảnh bảng đặt hàng</span>
                      <span className="text-[0.68rem] text-muted">PNG/JPG · OCR cần cấu hình OCR_ENDPOINT</span>
                    </button>
                    {imagePreview && (
                      <div className="mt-3 overflow-hidden rounded-lg border border-line">
                        <img src={imagePreview} alt="Ảnh bảng đã tải" className="max-h-64 w-full object-contain bg-surface-2" />
                      </div>
                    )}
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-info/25 bg-info-soft px-3 py-2 text-[0.68rem] text-ink-2">
                      <Info size={13} className="mt-0.5 shrink-0 text-info" />
                      <span>
                        OCR là lớp hỗ trợ. Nếu chưa cấu hình, hãy dán bảng hoặc tải CSV/Excel — kết quả luôn được đưa vào bảng xem trước để bạn sửa trước khi ghi.
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="text-[0.7rem] font-medium text-muted">Chi nhánh áp dụng khi bảng không có tiêu đề:</span>
                <select className="select h-8 w-44 text-xs" value={fallbackBranch} onChange={(event) => setFallbackBranch(event.target.value)}>
                  {BRANCHES.map((branch) => <option key={branch.code} value={branch.code}>{branch.code} · {branch.name}</option>)}
                </select>
                {doc && (
                  <button className="btn btn-ghost btn-sm ml-auto" onClick={() => { setDoc(null); setQtyEdits({}); setParseError(null); }}>
                    <Trash2 size={13} /> Xóa bảng
                  </button>
                )}
              </div>

              {parseError && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[0.74rem] text-ink-2">
                  <XCircle size={14} className="mt-0.5 shrink-0 text-danger" />
                  <span>{parseError}</span>
                </div>
              )}
              {doc && doc.warnings.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {doc.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start gap-2 text-[0.7rem] text-warn">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {warning}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          {/* Bước 2 */}
          <Card>
            <CardHeader
              title="2 · Ánh xạ & kiểm tra"
              subtitle="Mỗi dòng có ORDER > 0 phải ánh xạ đúng một biến thể tại đúng chi nhánh."
              icon={Link2}
              right={doc && <ToneChip label={`${blockCount} lỗi chặn`} tone={blockCount > 0 ? "danger" : "ok"} dot />}
            />
            <div className="px-5 pb-5">
              {!doc || !active ? (
                <EmptyState icon={Package} title="Chưa có bảng để kiểm tra" desc="Dán bảng hoặc tải tệp ở bước 1. Hệ thống sẽ tự tách 3 chi nhánh và ánh xạ sản phẩm." />
              ) : (
                <>
                  <Tabs
                    tabs={resolved.map((branch) => ({
                      id: branch.code,
                      label: `${branch.code} · ${branch.name}`,
                      count: branch.rows.filter((row) => row.qty !== null && row.state !== "ignored").length,
                    }))}
                    value={active.code}
                    onChange={(value) => setActiveBranch(value)}
                  />

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ToneChip label={`${active.rows.length} dòng`} tone="slate" />
                    <ToneChip label={`SL ${fmtNum(active.rows.reduce((sum, row) => sum + (row.sl ?? 0), 0))}`} tone="info" />
                    <ToneChip label={`ORDER ${fmtNum(active.rows.reduce((sum, row) => sum + (row.order ?? 0), 0))}`} tone="ok" />
                    {active.displayedOrder !== null && (
                      <ToneChip label={`Bảng ghi tổng ${active.displayedOrder}`} tone={active.displayedOrder === active.rows.reduce((sum, row) => sum + (row.order ?? 0), 0) ? "ok" : "warn"} />
                    )}
                    <button className="btn btn-ghost btn-sm ml-auto" onClick={exportResult}>
                      <Download size={13} /> Xuất CSV kết quả
                    </button>
                  </div>

                  <div className="mt-3 overflow-x-auto rounded-xl border border-line">
                    <table className="table-base text-[0.72rem]">
                      <thead>
                        <tr>
                          <th className="w-10">Dòng</th>
                          <th className="min-w-[120px]">Tên trên bảng</th>
                          <th className="min-w-[230px]">Ánh xạ Haravan</th>
                          <th className="w-16 text-right">SL</th>
                          <th className="w-24 text-right">ORDER</th>
                          <th className="w-20 text-right">Nhập</th>
                          <th className="w-28">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {active.rows.map((row) => {
                          const rowIssues = issues.filter((issue) => issue.rowId === row.id);
                          const blocked = rowIssues.some((issue) => issue.level === "block");
                          const warned = rowIssues.some((issue) => issue.level === "warn");
                          return (
                            <tr key={row.id} className={cn(blocked && "bg-danger-soft/40", !blocked && warned && "bg-warn-soft/30")}>
                              <td className="text-muted tabular">{row.line}</td>
                              <td>
                                <div className="font-medium text-ink">{row.rawName}</div>
                                {row.alias && <div className="text-[0.62rem] text-muted">{row.alias.productName}</div>}
                              </td>
                              <td>
                                {row.state === "ignored" ? (
                                  <span className="text-[0.68rem] text-muted">Bỏ qua theo cấu hình</span>
                                ) : (
                                  <select
                                    className="select h-7 w-full text-[0.68rem]"
                                    value={currentVariantId(row)}
                                    onChange={(event) => setOverride(row, event.target.value)}
                                  >
                                    <option value="">— chọn biến thể —</option>
                                    {catalogByProduct.map((group) => (
                                      <optgroup key={group.productId} label={group.productName}>
                                        {group.variants.map((variant) => (
                                          <option key={variant.variantId} value={variant.variantId}>
                                            {variant.variantTitle}{variant.sku ? ` · ${variant.sku}` : ""}
                                          </option>
                                        ))}
                                      </optgroup>
                                    ))}
                                  </select>
                                )}
                                {row.candidate && (
                                  <div className="mt-0.5 truncate text-[0.6rem] text-muted">
                                    {row.candidate.variantTitle}{row.candidate.sku ? ` · ${row.candidate.sku}` : ""}
                                  </div>
                                )}
                                {row.state === "ambiguous" && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {row.candidates.slice(0, 4).map((candidate) => (
                                      <button
                                        key={candidate.variantId}
                                        className="btn btn-sm h-6 px-1.5 text-[0.6rem]"
                                        onClick={() => setOverride(row, candidate.variantId)}
                                      >
                                        {candidate.variantTitle || candidate.sku}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="text-right tabular text-ink-2">{row.sl === null ? "—" : fmtNum(row.sl)}</td>
                              <td className="text-right">
                                <input
                                  type="number"
                                  min={0}
                                  className="input h-7 w-20 text-right text-[0.7rem] tabular"
                                  value={row.order ?? ""}
                                  placeholder="—"
                                  onChange={(event) => {
                                    const value = event.target.value;
                                    setQtyEdits((prev) => ({
                                      ...prev,
                                      [row.id]: value.trim() === "" ? null : parseQty(value),
                                    }));
                                  }}
                                />
                              </td>
                              <td className="text-right font-semibold tabular" style={{ color: row.qty ? "var(--ok)" : "var(--muted)" }}>
                                {row.qty === null ? "—" : fmtNum(row.qty)}
                              </td>
                              <td><StateChip state={row.state} /></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-3">
                    <IssueList issues={activeIssues} />
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* Bước 3 */}
          <Card>
            <CardHeader
              title="3 · Tạo phiếu nháp"
              subtitle="Chỉ tạo phiếu nháp. Không gọi API nhận hàng, không tự xác nhận tồn kho."
              icon={ShieldCheck}
              right={<ToneChip label={writeBlockCount > 0 ? `${writeBlockCount} lỗi cần xử lý` : "sẵn sàng"} tone={writeBlockCount > 0 ? "warn" : "ok"} dot />}
            />
            <div className="px-5 pb-5">
              {!doc ? (
                <EmptyState icon={Save} title="Chưa có gì để lưu" desc="Hoàn tất bước 1 và 2 trước khi tạo phiếu nháp." />
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="table-base text-[0.72rem]">
                      <thead>
                        <tr>
                          <th>Chi nhánh</th>
                          <th className="text-right">Số dòng</th>
                          <th className="text-right">Tổng ORDER</th>
                          <th>Kho đích</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resolved.map((branch) => {
                          const branchLines = lines[branch.code] ?? [];
                          const branchBlocks = writeIssues.filter((issue) => issue.branchCode === branch.code && issue.level === "block");
                          return (
                            <tr key={branch.code}>
                              <td>
                                <div className="font-medium text-ink">{branch.code} · {branch.name}</div>
                                <div className="text-[0.62rem] text-muted">{branch.rows.length} dòng đọc được</div>
                              </td>
                              <td className="text-right tabular">{branchLines.length}</td>
                              <td className="text-right font-semibold tabular">{fmtNum(branchLines.reduce((sum, line) => sum + line.qty, 0))}</td>
                              <td className="text-[0.66rem]">
                                {branchLocations[branch.code]
                                  ? locations.find((item) => String(item.id) === branchLocations[branch.code])?.name ?? branchLocations[branch.code]
                                  : <span className="text-danger">chưa gán</span>}
                              </td>
                              <td>
                                {branchLines.length === 0
                                  ? <ToneChip label="Không có dòng" tone="slate" />
                                  : branchBlocks.length > 0
                                    ? <ToneChip label={`${branchBlocks.length} lỗi`} tone="danger" dot />
                                    : <ToneChip label="Sẵn sàng" tone="ok" dot />}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {writeIssues.filter((issue) => issue.level === "block").length > 0 && (
                    <div className="mt-3">
                      <IssueList issues={writeIssues.filter((issue) => issue.level === "block")} />
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button className="btn btn-sm" onClick={saveLocalDraft}>
                      <Save size={13} /> Lưu nháp nội bộ
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={writeBlockCount > 0 || !haravan.writeEnabled || busy !== null}
                      onClick={() => setConfirmOpen(true)}
                    >
                      {busy ? <Loader2 size={13} className="animate-spin" /> : <ArrowLeftRight size={13} />}
                      Ghi nháp Haravan
                    </button>
                    <span className="text-[0.66rem] text-muted">
                      {haravan.writeEnabled
                        ? "Phiếu được tạo nhưng chưa nhận hàng — đúng trạng thái nháp."
                        : "Không có API? Dùng Agent Haravan ở cột bên phải — cùng kết quả, không cần token."}
                    </span>
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>

        {/* Cột phải */}
        <div className="space-y-3">
          <Card>
            <CardHeader title="Cấu hình kho & chế độ" subtitle="Lưu trên máy này, không gửi lên máy chủ." icon={MapPin} />
            <div className="space-y-3 px-5 pb-5">
              <div>
                <label className="mb-1 block text-[0.68rem] font-medium text-muted">Chế độ ghi</label>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1">
                  <button
                    className={cn("h-8 rounded-lg text-[0.72rem] font-medium", mode === "transfer" ? "bg-brand text-white" : "text-muted hover:text-ink")}
                    onClick={() => setMode("transfer")}
                  >
                    Điều chuyển
                  </button>
                  <button
                    className={cn("h-8 rounded-lg text-[0.72rem] font-medium", mode === "adjust" ? "bg-brand text-white" : "text-muted hover:text-ink")}
                    onClick={() => setMode("adjust")}
                  >
                    Điều chỉnh tăng
                  </button>
                </div>
              </div>

              {mode === "transfer" && (
                <div>
                  <label className="mb-1 block text-[0.68rem] font-medium text-muted">Kho nguồn</label>
                  {locations.length > 0 ? (
                    <select className="select h-8 text-xs" value={sourceLocationId} onChange={(event) => setSourceLocationId(event.target.value)}>
                      <option value="">— chọn kho nguồn —</option>
                      {locations.map((location) => <option key={String(location.id)} value={String(location.id)}>{location.name}</option>)}
                    </select>
                  ) : (
                    <input
                      className="input h-8 text-xs"
                      placeholder="VD: Kho trung gian"
                      value={manualNames.source}
                      onChange={(event) => setManualNames((prev) => ({ ...prev, source: event.target.value }))}
                    />
                  )}
                </div>
              )}

              {BRANCHES.map((branch) => (
                <div key={branch.code}>
                  <label className="mb-1 block text-[0.68rem] font-medium text-muted">{branch.code} · {branch.name}</label>
                  {locations.length > 0 ? (
                    <select
                      className="select h-8 text-xs"
                      value={branchLocations[branch.code] ?? ""}
                      onChange={(event) => setBranchLocations((prev) => ({ ...prev, [branch.code]: event.target.value }))}
                    >
                      <option value="">— chọn kho đích —</option>
                      {locations.map((location) => <option key={String(location.id)} value={String(location.id)}>{location.name}</option>)}
                    </select>
                  ) : (
                    <input
                      className="input h-8 text-xs"
                      placeholder={`VD: ${branch.name}`}
                      value={manualNames.branches[branch.code] ?? ""}
                      onChange={(event) => setManualNames((prev) => ({
                        ...prev,
                        branches: { ...prev.branches, [branch.code]: event.target.value },
                      }))}
                    />
                  )}
                </div>
              ))}

              {mode === "transfer" && (
                <div>
                  <label className="mb-1 block text-[0.68rem] font-medium text-muted">Người tạo phiếu trên Haravan</label>
                  <select
                    className="select h-8 text-xs"
                    value={haravanUserId}
                    onChange={(event) => setHaravanUserId(event.target.value)}
                  >
                    <option value="">— không gửi user_id —</option>
                    {sortedUsers.map((user) => (
                      <option key={String(user.id)} value={String(user.id)}>
                        {[user.last_name, user.first_name].filter(Boolean).join(" ") || user.email || `User ${user.id}`}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[0.62rem] text-muted">
                    Ghi vào trường <code className="rounded bg-surface-3 px-1">user_id</code> của phiếu điều chuyển để lưu vết.
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[0.68rem] font-medium text-muted">Ngưỡng cảnh báo số lượng / dòng</label>
                <input
                  type="number"
                  min={1}
                  className="input h-8 text-xs"
                  value={maxQty}
                  onChange={(event) => setMaxQty(Math.max(1, Number(event.target.value) || 1))}
                />
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[0.66rem] text-muted">
                  {locations.length > 0
                    ? `${locations.length} kho Haravan`
                    : haravan.configured
                      ? locationsError ?? "Chưa nạp kho"
                      : "Không có API — nhập tay tên kho ở trên."}
                </span>
                <button className="btn btn-sm" onClick={() => void loadLocations()} disabled={locationsLoading || !haravan.configured}>
                  {locationsLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  Tải kho
                </button>
              </div>
            </div>
          </Card>

          <AgentTransferPanel
            plan={agentPlan}
            ready={!agentBlockedReason}
            blockedReason={agentBlockedReason}
            onSaved={recordAgentRun}
          />

          <Card>
            <CardHeader title="Nhật ký nháp" subtitle={`${drafts.length} phiếu gần nhất trên máy này`} icon={Save} />
            <div className="px-5 pb-5">
              {drafts.length === 0 ? (
                <EmptyState icon={Save} title="Chưa có phiếu nháp" desc="Phiếu lưu nội bộ hoặc phiếu đã tạo trên Haravan sẽ xuất hiện ở đây." />
              ) : (
                <ul className="space-y-2">
                  {drafts.map((draft) => (
                    <li key={draft.id} className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[0.74rem] font-semibold text-ink">
                            CN {draft.branchCode} · {draft.date ?? "hôm nay"}
                          </p>
                          <p className="text-[0.62rem] text-muted">
                            {draft.lines.length} dòng · {fmtNum(draft.lines.reduce((sum, line) => sum + line.qty, 0))} sản phẩm · {timeAgo(draft.createdAt)}
                          </p>
                        </div>
                        <ToneChip
                          label={draft.status === "local" ? "Nội bộ" : draft.verified === false ? "Lệch" : draft.verified ? "Đã khớp" : "Haravan"}
                          tone={draft.status === "local" ? "slate" : draft.verified === false ? "danger" : draft.verified ? "ok" : "info"}
                          dot
                        />
                      </div>
                      <p className="mt-1 truncate font-mono text-[0.6rem] text-muted">{draft.transferNumber ?? draft.key}</p>
                      {draft.mismatches && draft.mismatches.length > 0 && (
                        <p className="mt-1 text-[0.62rem] text-danger">{draft.mismatches.join(" · ")}</p>
                      )}
                      <div className="mt-1.5 flex items-center gap-1">
                        {draft.haravanId && (
                          <button className="btn btn-ghost btn-sm h-6 px-1.5 text-[0.62rem]" onClick={() => void verifyDraft(draft)}>
                            <RefreshCw size={11} /> Đối chiếu
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm h-6 px-1.5 text-[0.62rem]"
                          onClick={() => downloadText(`phieu-${draft.branchCode}-${draft.date ?? "hom-nay"}.csv`, draftCsv([{
                            code: draft.branchCode,
                            name: draft.branchName,
                            rows: draft.lines.map((line) => ({
                              id: line.variantId,
                              rawName: line.productName,
                              sl: null,
                              order: line.qty,
                              line: 0,
                              branchCode: draft.branchCode,
                              alias: null,
                              candidate: {
                                storeKey: "umbo",
                                productId: line.productId,
                                productName: line.productName,
                                variantId: line.variantId,
                                variantTitle: line.variantTitle,
                                sku: line.sku,
                                haystack: "",
                              },
                              candidates: [],
                              state: "manual" as const,
                              qty: line.qty,
                            })),
                            displayedSl: null,
                            displayedOrder: null,
                          }]))}
                        >
                          <Download size={11} /> CSV
                        </button>
                        <button className="btn btn-ghost btn-sm ml-auto h-6 px-1.5 text-[0.62rem] text-danger" onClick={() => removeDraft(draft.id)}>
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={14} className="text-ok" />
              <h3 className="text-[0.82rem] font-semibold text-ink">Ranh giới an toàn</h3>
            </div>
            <ul className="mt-2 space-y-1.5 text-[0.68rem] leading-snug text-muted">
              <li className="flex gap-1.5"><span className="text-ok">•</span> ORDER lấy đúng từng ô; không dùng dòng “Tổng”.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> “Váng” và “Váng ko” khớp alias chính xác, không dò chuỗi con.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Chỉ ghi khi mọi dòng có ORDER &gt; 0 đã ánh xạ.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Chống trùng bằng khoá chi nhánh + ngày + biến thể + số lượng.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Sau khi ghi, đọc lại phiếu để đối chiếu từng dòng.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Không gọi API nhận hàng, không tự xác nhận tồn kho.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Haravan không nhận điều chỉnh API cho combo, lô/ngày hoặc số lượng thập phân.</li>
            </ul>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={(note) => { void runHaravanDraft(note); }}
        title="Ghi nháp lên Haravan?"
        body={`Hệ thống sẽ tạo ${resolved.filter((branch) => (lines[branch.code] ?? []).length > 0).length} phiếu nháp (${mode === "transfer" ? "điều chuyển" : "điều chỉnh tăng"}) trên Haravan. Phiếu chưa được nhận hàng và chưa thay đổi tồn kho. Người thực hiện: ${currentUser.name}.`}
        confirmLabel="Tạo phiếu nháp"
        tone="brand"
        requireNote
      />

      <Modal
        open={resultOpen}
        onClose={() => setResultOpen(false)}
        title="Kết quả ghi nháp"
        subtitle="Đã đọc lại phiếu để đối chiếu số lượng và biến thể."
        wide
        footer={<button className="btn btn-primary" onClick={() => setResultOpen(false)}>Đóng</button>}
      >
        {results.length === 0 ? (
          <EmptyState icon={Save} title="Không có phiếu nào" />
        ) : (
          <ul className="space-y-2">
            {results.map((draft) => (
              <li key={draft.id} className="rounded-lg border border-line px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.78rem] font-semibold text-ink">CN {draft.branchCode} · {draft.branchName}</span>
                  <ToneChip
                    label={draft.verified === false ? "Đối chiếu lệch" : draft.verified ? "Đã khớp" : "Đã tạo"}
                    tone={draft.verified === false ? "danger" : draft.verified ? "ok" : "info"}
                    dot
                  />
                </div>
                <p className="mt-1 text-[0.68rem] text-muted">
                  {draft.lines.length} dòng · {fmtNum(draft.lines.reduce((sum, line) => sum + line.qty, 0))} sản phẩm · mã {draft.transferNumber ?? draft.haravanId ?? "—"}
                </p>
                {draft.mismatches && draft.mismatches.length > 0 && (
                  <p className="mt-1 text-[0.66rem] text-danger">{draft.mismatches.join(" · ")}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {busy && (
        <div className="fixed bottom-4 right-4 z-[70] flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[0.72rem] font-medium text-ink shadow-lg">
          <Loader2 size={14} className="animate-spin text-brand" /> {busy}
        </div>
      )}
    </div>
  );
}
