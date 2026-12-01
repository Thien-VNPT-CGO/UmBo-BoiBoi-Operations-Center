import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import {
  AlertTriangle, ArrowLeftRight, Bot, Camera, CheckCircle2, ClipboardPaste, Download,
  Eye, FileSpreadsheet, ImageUp, Info, Link2, Loader2, MapPin, MessageSquare, PackageCheck,
  QrCode, RefreshCw, ScanLine, ShieldCheck, Sparkles, Trash2, Users, Wand2, XCircle, Zap,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, CardHeader, ConfirmDialog, EmptyState, KpiCard, Modal, Tabs, ToneChip, Toggle } from "../components/ui";
import { useApp } from "../store/AppStore";
import { cn, fmtDateTime, fmtNum, timeAgo } from "../lib/utils";
import {
  HaravanError, fetchHaravanLocations, fetchHaravanTransfer, fetchHaravanUsers, findHaravanTransfers,
  haravanPost, type HaravanLocation, type HaravanTransfer, type HaravanUser,
} from "../lib/haravan";
import { BRANCHES, branchByCode, buildOfflineProducts } from "../data/transferCatalog";
import {
  buildPayload, buildVariantCatalog, compareDraftLines, draftNote, normalizeText,
  type MappingOverride, type TransferLine, type TransferMode,
} from "../lib/transfer";
import {
  DECISION_META, DEFAULT_ZALO_AUTOMATION, INTAKE_LIMIT, INTAKE_LOG_LIMIT, INTAKE_STATUS_META,
  buildIntakePlan, decideIntake, groupNameFromId, parseGroupOrderText, parseZaloQrPayload,
  trimList, zaloGroupLink,
  type DecisionResult, type IntakeDecision, type ZaloAutomation, type ZaloConnectorStatus,
  type ZaloGroup, type ZaloIntake, type ZaloLogEntry, type ZaloMessageEvent, type ZaloQrInfo,
} from "../lib/zalo";

/* ------------------------------------------------------------------ */
/*  Lưu cục bộ                                                         */
/* ------------------------------------------------------------------ */

const LS = {
  groups: "umbo-zalo-groups-v1",
  automation: "umbo-zalo-automation-v1",
  intakes: "umbo-zalo-intakes-v1",
  logs: "umbo-zalo-logs-v1",
  overrides: "umbo-zalo-overrides-v1",
  user: "umbo-zalo-user-v1",
  processed: "umbo-zalo-processed-v1",
  cursor: "umbo-zalo-cursor-v1",
};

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

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ------------------------------------------------------------------ */
/*  Trạng thái giao diện                                               */
/* ------------------------------------------------------------------ */

const DECISION_TONE: Record<IntakeDecision, string> = {
  AUTO_APPLY: "ok",
  AUTO_DRAFT: "brand",
  READY: "info",
  REVIEW: "warn",
  REJECT: "danger",
  DUPLICATE: "slate",
};

function DecisionChip({ decision }: { decision: IntakeDecision }) {
  const meta = DECISION_META[decision];
  return <ToneChip label={meta.label} tone={DECISION_TONE[decision]} dot />;
}

function StatusChip({ status }: { status: ZaloIntake["status"] }) {
  const meta = INTAKE_STATUS_META[status];
  return <ToneChip label={meta.label} tone={meta.tone} dot />;
}

/* ------------------------------------------------------------------ */
/*  QR nhóm                                                            */
/* ------------------------------------------------------------------ */

function GroupQrModal({ group, onClose }: { group: ZaloGroup | null; onClose: () => void }) {
  const [src, setSrc] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!group) return;
    setSrc("");
    setError(null);
    void QRCode.toDataURL(group.link, { margin: 1, width: 280, color: { dark: "#111111", light: "#ffffff" } })
      .then(setSrc)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Không tạo được QR"));
  }, [group]);
  return (
    <Modal
      open={Boolean(group)}
      onClose={onClose}
      title={group ? `QR nhóm · ${group.name}` : "QR nhóm"}
      subtitle="Mở Zalo → Quét mã để vào đúng nhóm. Không dùng QR đăng nhập tài khoản cá nhân."
      footer={<button className="btn btn-primary" onClick={onClose}>Đóng</button>}
    >
      {error ? (
        <div className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[0.74rem] text-ink-2">{error}</div>
      ) : src ? (
        <div className="flex flex-col items-center gap-2">
          <img src={src} alt={`QR nhóm ${group?.name ?? ""}`} className="h-[280px] w-[280px] rounded-xl border border-line bg-white p-2" />
          <p className="max-w-full break-all text-center font-mono text-[0.62rem] text-muted">{group?.link}</p>
        </div>
      ) : (
        <div className="flex h-[280px] items-center justify-center"><Loader2 size={22} className="animate-spin text-brand" /></div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Trang                                                              */
/* ------------------------------------------------------------------ */

export default function ZaloTransfer() {
  const {
    haravan, syncHaravan, addToast, currentUser, requirePermission, can,
  } = useApp();

  /* ---------------- dữ liệu cấu hình ---------------- */
  const [groups, setGroups] = useState<ZaloGroup[]>(() => loadJson(LS.groups, []));
  const [automation, setAutomation] = useState<ZaloAutomation>(() => ({
    ...DEFAULT_ZALO_AUTOMATION,
    ...loadJson<Partial<ZaloAutomation>>(LS.automation, {}),
  }));
  const [intakes, setIntakes] = useState<ZaloIntake[]>(() => loadJson(LS.intakes, []));
  const [logs, setLogs] = useState<ZaloLogEntry[]>(() => loadJson(LS.logs, []));
  const [overrides, setOverrides] = useState<Record<string, MappingOverride>>(() => loadJson(LS.overrides, {}));
  const [haravanUserId, setHaravanUserId] = useState(() => loadJson<string>(LS.user, ""));

  /* ---------------- kết nối & sự kiện ---------------- */
  const [connector, setConnector] = useState<ZaloConnectorStatus | null>(null);
  const [connectorError, setConnectorError] = useState<string | null>(null);
  const [events, setEvents] = useState<ZaloMessageEvent[]>([]);
  const [cursor, setCursor] = useState<number>(() => loadJson<number>(LS.cursor, 0));

  /* ---------------- quét QR ---------------- */
  const [qrTab, setQrTab] = useState<"camera" | "upload" | "link">("link");
  const [linkInput, setLinkInput] = useState("");
  const [pending, setPending] = useState<ZaloQrInfo | null>(null);
  const [pendingName, setPendingName] = useState("");
  const [pendingBranch, setPendingBranch] = useState("111");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimer = useRef<number | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  /* ---------------- vận hành ---------------- */
  const [activeTab, setActiveTab] = useState<"messages" | "intakes" | "logs">("messages");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteGroup, setPasteGroup] = useState("");
  const [detail, setDetail] = useState<ZaloIntake | null>(null);
  const [qrGroup, setQrGroup] = useState<ZaloGroup | null>(null);
  const [confirmIntake, setConfirmIntake] = useState<ZaloIntake | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [locations, setLocations] = useState<HaravanLocation[]>([]);
  const [users, setUsers] = useState<HaravanUser[]>([]);
  const [locationsError, setLocationsError] = useState<string | null>(null);
  const processed = useRef<Set<string>>(new Set(loadJson<string[]>(LS.processed, [])));

  /* ---------------- lưu ---------------- */
  useEffect(() => saveJson(LS.groups, groups), [groups]);
  useEffect(() => saveJson(LS.automation, automation), [automation]);
  useEffect(() => saveJson(LS.intakes, intakes), [intakes]);
  useEffect(() => saveJson(LS.logs, logs), [logs]);
  useEffect(() => saveJson(LS.overrides, overrides), [overrides]);
  useEffect(() => saveJson(LS.user, haravanUserId), [haravanUserId]);
  useEffect(() => saveJson(LS.cursor, cursor), [cursor]);

  const log = useCallback((action: string, object: string, result: ZaloLogEntry["result"], detail?: string) => {
    const entry: ZaloLogEntry = {
      id: uid("ZL"),
      at: new Date().toISOString(),
      actor: currentUser.name,
      action,
      object,
      result,
      detail,
    };
    setLogs((prev) => trimList([entry, ...prev], INTAKE_LOG_LIMIT));
  }, [currentUser.name]);

  /* ---------------- danh mục ---------------- */
  const offlineCatalog = useMemo(() => buildVariantCatalog(buildOfflineProducts(), "umbo"), []);
  const catalog = useMemo(
    () => (haravan.productSample.length > 0 ? buildVariantCatalog(haravan.productSample, "umbo") : offlineCatalog),
    [haravan.productSample, offlineCatalog],
  );

  /* ---------------- tải kho & người dùng Haravan ---------------- */
  const loadLocations = useCallback(async () => {
    if (!haravan.configured) {
      setLocationsError("Chưa cấu hình Haravan nên chưa đọc được danh sách kho.");
      return;
    }
    setLocationsError(null);
    try {
      const list = await fetchHaravanLocations("umbo");
      setLocations(list);
      if (list.length === 0) setLocationsError("Haravan không trả về kho nào cho cửa hàng Ụm Bò.");
      const next: Record<string, string> = {};
      for (const branch of BRANCHES) {
        const matches = list.filter((location) => {
          const haystack = normalizeText(`${location.name} ${location.address1 ?? ""} ${location.city ?? ""} ${location.province ?? ""}`);
          return branch.keywords.some((keyword) => haystack.includes(keyword));
        });
        if (matches.length === 1) next[branch.code] = String(matches[0].id);
      }
      setAutomation((prev) => (
        Object.keys(prev.branchLocationIds).length > 0 ? prev : { ...prev, branchLocationIds: next }
      ));
    } catch (error) {
      setLocationsError(error instanceof HaravanError ? error.message : "Không đọc được danh sách kho Haravan.");
    }
  }, [haravan.configured]);

  useEffect(() => {
    if (!haravan.configured) return;
    let cancelled = false;
    void fetchHaravanUsers("umbo").then((list) => {
      if (cancelled) return;
      setUsers(list);
      setHaravanUserId((prev) => prev || (list[0]?.id ? String(list[0].id) : ""));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [haravan.configured]);

  useEffect(() => {
    if (!haravan.configured || locations.length > 0) return;
    void loadLocations();
  }, [haravan.configured, locations.length, loadLocations]);

  /* ---------------- connector ---------------- */
  const loadConnector = useCallback(async () => {
    try {
      const response = await fetch("/api/zalo/status", { headers: { Accept: "application/json" } });
      if (!response.ok) {
        setConnectorError(`Máy chủ Zalo trả HTTP ${response.status}`);
        return;
      }
      const body = await response.json() as ZaloConnectorStatus;
      setConnector(body);
      setConnectorError(body.configured ? null : body.hint ?? "Chưa cấu hình Zalo Bot.");
    } catch (error) {
      setConnectorError(`Không gọi được /api/zalo/status trong chế độ này. ${error instanceof Error ? error.message : ""}`.trim());
    }
  }, []);

  useEffect(() => { void loadConnector(); }, [loadConnector]);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(`/api/zalo/events?after=${cursor}`, { headers: { Accept: "application/json" } });
        if (!response.ok) return;
        const body = await response.json() as { events?: ZaloMessageEvent[] };
        if (cancelled || !Array.isArray(body.events) || body.events.length === 0) return;
        setEvents((prev) => {
          const map = new Map(prev.map((event) => [event.id, event]));
          for (const event of body.events ?? []) map.set(event.id, event);
          return [...map.values()].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 80);
        });
        const newest = body.events.reduce((max, event) => Math.max(max, new Date(event.at).getTime()), 0);
        if (newest > 0) setCursor(newest);
      } catch {
        /* máy chủ chưa sẵn sàng — giữ chế độ dán tay */
      }
    };
    void poll();
    const timer = window.setInterval(poll, 5_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [cursor]);

  /* ---------------- dựng kế hoạch ---------------- */
  const rebuildPlan = useCallback((intake: ZaloIntake, nextOverrides = overrides, forWrite = false) => {
    const doc = parseGroupOrderText(intake.text, intake.branchCode);
    return buildIntakePlan(doc, catalog, nextOverrides, automation, forWrite);
  }, [automation, catalog, overrides]);

  const applyPlanToIntake = useCallback((
    intake: ZaloIntake,
    plan: ReturnType<typeof buildIntakePlan>,
    decision: DecisionResult,
  ): ZaloIntake => ({
    ...intake,
    updatedAt: new Date().toISOString(),
    date: plan.doc.date,
    branchCodes: plan.branchCodes,
    lines: plan.lines,
    totalQty: plan.totalQty,
    totalLines: plan.totalLines,
    blockCount: plan.blockCount,
    warnCount: plan.warnCount,
    keys: plan.keys,
    decision: decision.decision,
    status: decision.status,
    reasons: decision.reasons,
  }), []);

  const isDuplicate = useCallback((plan: ReturnType<typeof buildIntakePlan>, ignoreId?: string) => {
    const keys = new Set(Object.values(plan.keys));
    if (keys.size === 0) return false;
    return intakes.some((intake) => intake.id !== ignoreId
      && ["READY", "DRAFTED", "APPLIED"].includes(intake.status)
      && Object.values(intake.keys).some((key) => keys.has(key)));
  }, [intakes]);

  /* ---------------- ghi phiếu nháp ---------------- */
  const writeDraft = useCallback(async (intake: ZaloIntake) => {
    if (!requirePermission("inventory.transfer", "Tạo phiếu nháp từ nhóm Zalo")) return;
    if (!haravan.writeEnabled) {
      addToast({
        title: "Chưa bật ghi Haravan",
        body: "Đặt HARAVAN_ALLOW_WRITE=1 trong apps/web/.env.local rồi khởi động lại máy chủ.",
        severity: "P2",
      });
      log("Ghi nháp", `${intake.groupName} · ${intake.date ?? "hôm nay"}`, "FAIL", "HARAVAN_ALLOW_WRITE chưa bật");
      return;
    }
    const plan = rebuildPlan(intake, overrides, true);
    if (plan.blockCount > 0) {
      const first = plan.issues.find((issue) => issue.level === "block");
      addToast({
        title: "Còn lỗi chặn",
        body: first
          ? `${first.branchCode ? `CN ${first.branchCode}: ` : ""}${first.message}`
          : "Xử lý ánh xạ/kho đích trong chi tiết phiếu trước khi ghi.",
        severity: "P2",
      });
      return;
    }
    setBusy("Đang tạo phiếu nháp trên Haravan…");
    const haravanResults: NonNullable<ZaloIntake["haravan"]> = {};
    try {
      for (const branchCode of plan.branchCodes) {
        const branchLines = plan.linesByBranch[branchCode] ?? [];
        if (branchLines.length === 0) continue;
        const target = automation.branchLocationIds[branchCode];
        if (!target) continue;
        const key = plan.keys[branchCode];

        let duplicate: HaravanTransfer | undefined;
        try {
          const existing = await findHaravanTransfers("umbo", target);
          duplicate = existing.find((item) => String(item.note ?? "").includes(key));
        } catch {
          /* đọc lỗi không chặn tạo nháp; sẽ đối chiếu lại sau */
        }
        if (duplicate) {
          haravanResults[branchCode] = {
            id: String(duplicate.id ?? ""),
            transferNumber: duplicate.transfer_number,
            verified: true,
            duplicate: true,
          };
          continue;
        }

        const payload = buildPayload(
          automation.mode,
          target,
          automation.sourceLocationId,
          draftNote(plan.doc.date, branchByCode(branchCode)?.name ?? branchCode, key),
          plan.doc.date,
          branchLines,
          haravanUserId || undefined,
        );
        const response = await haravanPost<Record<string, unknown>>(
          automation.mode === "transfer" ? "/inventories/transfer.json" : "/inventories/adjustorset.json",
          payload,
          "umbo",
        );
        const record = (response.transfer ?? response.inventory ?? response) as HaravanTransfer;
        const haravanId = String(record.id ?? "");
        let verified: boolean | undefined;
        let mismatches: string[] | undefined;
        if (automation.mode === "transfer" && haravanId) {
          try {
            const readBack = await fetchHaravanTransfer("umbo", haravanId);
            if (readBack) {
              const comparison = compareDraftLines(branchLines, readBack.line_items ?? []);
              verified = comparison.ok;
              mismatches = comparison.ok ? undefined : comparison.mismatches;
            }
          } catch {
            /* phiếu đã tạo; người dùng đối chiếu lại sau */
          }
        }
        haravanResults[branchCode] = {
          id: haravanId,
          transferNumber: record.transfer_number,
          verified,
          mismatches,
        };
      }

      const successCount = Object.keys(haravanResults).length;
      const nextStatus = automation.autoApply && intake.decision === "AUTO_APPLY" ? "APPLIED" : "DRAFTED";
      setIntakes((prev) => prev.map((item) => (
        item.id === intake.id
          ? { ...item, status: nextStatus, haravan: haravanResults, updatedAt: new Date().toISOString() }
          : item
      )));
      const detail = Object.entries(haravanResults)
        .map(([code, result]) => `CN ${code}: ${result.transferNumber ?? result.id ?? "?"}`)
        .join(" · ");
      log(
        nextStatus === "APPLIED" ? "Tự động áp dụng" : "Tạo phiếu nháp",
        `${intake.groupName} · ${intake.date ?? "hôm nay"}`,
        successCount > 0 ? "OK" : "SKIP",
        detail || "Không có chi nhánh nào đủ điều kiện ghi.",
      );
      addToast({
        title: nextStatus === "APPLIED" ? "Đã áp dụng phiếu" : "Đã tạo phiếu nháp",
        body: `${successCount} phiếu · chưa gọi API nhận hàng, tồn Haravan chưa đổi. ${detail}`,
        severity: successCount > 0 ? "P3" : "P2",
      });
    } catch (error) {
      log("Ghi nháp", `${intake.groupName} · ${intake.date ?? "hôm nay"}`, "FAIL", error instanceof Error ? error.message : "Lỗi không xác định");
      addToast({
        title: "Ghi nháp thất bại",
        body: error instanceof HaravanError
          ? `${error.message}${error.hint ? ` — ${error.hint}` : ""}`
          : error instanceof Error ? error.message : "Lỗi không xác định",
        severity: "P0",
      });
    } finally {
      setBusy(null);
      setConfirmIntake(null);
    }
  }, [
    addToast, automation, haravan.writeEnabled, haravanUserId, log, overrides, rebuildPlan,
    requirePermission,
  ]);

  /* ---------------- xử lý tin nhắn ---------------- */
  const processMessage = useCallback(async (input: {
    text: string;
    group: ZaloGroup;
    source: ZaloIntake["source"];
    messageId?: string;
  }) => {
    const doc = parseGroupOrderText(input.text, input.group.branchCode);
    const plan = buildIntakePlan(doc, catalog, overrides, automation);
    const duplicate = isDuplicate(plan);
    const decision = decideIntake({
      plan,
      group: input.group,
      automation,
      writeEnabled: haravan.writeEnabled,
      duplicate,
    });

    const base: ZaloIntake = {
      id: uid("ZI"),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      groupId: input.group.id,
      groupName: input.group.name,
      branchCode: input.group.branchCode,
      branchCodes: plan.branchCodes,
      messageId: input.messageId,
      source: input.source,
      text: input.text,
      date: plan.doc.date,
      status: "RECEIVED",
      decision: "READY",
      reasons: [],
      lines: [],
      totalQty: 0,
      totalLines: 0,
      blockCount: 0,
      warnCount: 0,
      keys: {},
      actor: currentUser.name,
    };
    const intake = applyPlanToIntake(base, plan, decision);
    setIntakes((prev) => trimList([intake, ...prev], INTAKE_LIMIT));

    log(
      "Nhận tin nhắn",
      `${input.group.name} · ${plan.totalLines} dòng`,
      decision.decision === "REJECT" ? "FAIL" : decision.decision === "DUPLICATE" ? "SKIP" : "OK",
      decision.reasons.join(" · ") || undefined,
    );

    if (decision.decision === "AUTO_DRAFT" || decision.decision === "AUTO_APPLY") {
      await writeDraft(intake);
    } else {
      addToast({
        title: decision.decision === "DUPLICATE" ? "Bỏ qua tin trùng" : "Đã tạo phiếu chờ xử lý",
        body: decision.reasons[0] ?? `${intake.totalLines} dòng · ${intake.totalQty} sản phẩm.`,
        severity: decision.decision === "REVIEW" || decision.decision === "REJECT" ? "P2" : "P3",
      });
    }
  }, [
    addToast, applyPlanToIntake, automation, catalog, currentUser.name, haravan.writeEnabled,
    isDuplicate, log, overrides, writeDraft,
  ]);

  /* ---------------- tự động xử lý sự kiện webhook ---------------- */
  useEffect(() => {
    if (!automation.autoProcess) return;
    for (const event of events) {
      if (processed.current.has(event.id)) continue;
      const group = groups.find((item) => item.id === event.groupId);
      if (!group || !group.auto) continue;
      processed.current.add(event.id);
      saveJson(LS.processed, [...processed.current].slice(-400));
      void processMessage({ text: event.text, group, source: "webhook", messageId: event.id });
    }
  }, [events, groups, automation.autoProcess, processMessage]);

  /* ---------------- QR ---------------- */
  const stopCamera = useCallback(() => {
    if (scanTimer.current !== null) {
      window.clearTimeout(scanTimer.current);
      scanTimer.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const applyQrPayload = useCallback((raw: string) => {
    const info = parseZaloQrPayload(raw);
    if (!info) {
      setScanError("QR này không phải link nhóm Zalo (zalo.me/g/…). Hệ thống không nhận QR đăng nhập tài khoản.");
      addToast({
        title: "QR không hợp lệ",
        body: "Chỉ nhận QR/link nhóm Zalo. Không quét QR đăng nhập cá nhân.",
        severity: "P2",
      });
      return;
    }
    setScanError(null);
    setPending(info);
    setPendingName((prev) => {
      const existing = groups.find((group) => group.id === info.groupId);
      return prev || existing?.name || groupNameFromId(info.groupId);
    });
    const existing = groups.find((group) => group.id === info.groupId);
    if (existing) setPendingBranch(existing.branchCode);
  }, [addToast, groups]);

  const startCamera = useCallback(async () => {
    type Detector = { detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>> };
    const DetectorCtor = (window as unknown as {
      BarcodeDetector?: new (options?: { formats?: string[] }) => Detector;
    }).BarcodeDetector;
    if (!DetectorCtor) {
      setScanError("Trình duyệt này không hỗ trợ quét QR trực tiếp. Hãy tải ảnh QR hoặc dán link nhóm.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError("Không truy cập được camera. Hãy tải ảnh QR hoặc dán link nhóm.");
      return;
    }
    setScanError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);
      const detector = new DetectorCtor({ formats: ["qr_code"] });
      const loop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes[0]?.rawValue;
          if (raw) {
            stopCamera();
            applyQrPayload(raw);
            return;
          }
        } catch {
          /* bỏ qua frame lỗi */
        }
        scanTimer.current = window.setTimeout(loop, 350);
      };
      void loop();
    } catch (error) {
      stopCamera();
      setScanError(error instanceof Error ? `Không mở được camera: ${error.message}` : "Không mở được camera.");
    }
  }, [applyQrPayload, stopCamera]);

  const handleQrImage = useCallback(async (file: File) => {
    setScanError(null);
    try {
      const dataUrl = await readAsDataUrl(file);
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const max = 1200;
      const ratio = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Trình duyệt không hỗ trợ canvas.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
      if (!result?.data) {
        setScanError("Không đọc được QR trong ảnh. Chụp lại rõ hơn hoặc dán link nhóm.");
        return;
      }
      applyQrPayload(result.data);
    } catch (error) {
      setScanError(error instanceof Error ? error.message : "Không đọc được ảnh QR.");
    }
  }, [applyQrPayload]);

  const linkGroup = () => {
    if (!pending) return;
    const name = pendingName.trim() || groupNameFromId(pending.groupId);
    const existing = groups.find((group) => group.id === pending.groupId);
    if (existing) {
      setGroups((prev) => prev.map((group) => (
        group.id === pending.groupId
          ? { ...group, name, branchCode: pendingBranch, auto: true, link: pending.link }
          : group
      )));
      addToast({ title: "Đã cập nhật nhóm", body: `${name} → CN ${pendingBranch}.`, severity: "P3" });
      log("Liên kết nhóm", `${name} → CN ${pendingBranch}`, "OK");
    } else {
      const group: ZaloGroup = {
        id: pending.groupId,
        name,
        link: pending.link,
        branchCode: pendingBranch,
        auto: true,
        createdAt: new Date().toISOString(),
      };
      setGroups((prev) => [group, ...prev]);
      addToast({ title: "Đã liên kết nhóm Zalo", body: `${name} → CN ${pendingBranch} · tự động bật.`, severity: "P3" });
      log("Liên kết nhóm", `${name} → CN ${pendingBranch}`, "OK");
    }
    setPending(null);
    setPendingName("");
    setLinkInput("");
  };

  const removeGroup = (group: ZaloGroup) => {
    setGroups((prev) => prev.filter((item) => item.id !== group.id));
    log("Bỏ liên kết nhóm", group.name, "OK");
  };

  const toggleGroupAuto = (group: ZaloGroup) => {
    setGroups((prev) => prev.map((item) => (item.id === group.id ? { ...item, auto: !item.auto } : item)));
  };

  const changeGroupBranch = (group: ZaloGroup, branchCode: string) => {
    setGroups((prev) => prev.map((item) => (item.id === group.id ? { ...item, branchCode } : item)));
  };

  /* ---------------- xử lý thủ công ---------------- */
  const submitPaste = async () => {
    const group = groups.find((item) => item.id === pasteGroup);
    if (!group) {
      addToast({ title: "Chưa chọn nhóm", body: "Liên kết nhóm Zalo trước hoặc chọn nhóm ở ô trên.", severity: "P2" });
      return;
    }
    if (!pasteText.trim()) {
      addToast({ title: "Chưa có nội dung", body: "Dán nội dung đặt hàng từ nhóm Zalo.", severity: "P2" });
      return;
    }
    const text = pasteText;
    setPasteOpen(false);
    setPasteText("");
    await processMessage({ text, group, source: "paste" });
  };

  const rerunIntake = async (intake: ZaloIntake) => {
    const group = groups.find((item) => item.id === intake.groupId);
    if (!group) return;
    setIntakes((prev) => prev.filter((item) => item.id !== intake.id));
    await processMessage({ text: intake.text, group, source: intake.source, messageId: intake.messageId });
  };

  const remapIntake = (intake: ZaloIntake, key: string, variantId: string) => {
    const candidate = catalog.find((item) => item.variantId === variantId);
    const nextOverrides = { ...overrides };
    if (!candidate) delete nextOverrides[key];
    else nextOverrides[key] = { productId: candidate.productId, variantId: candidate.variantId };
    setOverrides(nextOverrides);

    const plan = buildIntakePlan(
      parseGroupOrderText(intake.text, intake.branchCode),
      catalog,
      nextOverrides,
      automation,
    );
    const group = groups.find((item) => item.id === intake.groupId) ?? null;
    const decision = decideIntake({
      plan,
      group,
      automation,
      writeEnabled: haravan.writeEnabled,
      duplicate: isDuplicate(plan, intake.id),
    });
    const updated = applyPlanToIntake(intake, plan, decision);
    setIntakes((prev) => prev.map((item) => (item.id === intake.id ? updated : item)));
    setDetail(updated);
    addToast({ title: "Đã cập nhật ánh xạ", body: `${updated.totalLines} dòng · ${DECISION_META[updated.decision].label}.`, severity: "P3" });
  };

  const exportIntakes = () => {
    const rows = [["Thời gian", "Nhóm", "Chi nhánh", "Ngày", "Dòng", "Tổng SL", "Quyết định", "Trạng thái", "Khoá"]];
    for (const intake of intakes) {
      rows.push([
        intake.createdAt,
        intake.groupName,
        intake.branchCodes.join("+"),
        intake.date ?? "",
        String(intake.totalLines),
        String(intake.totalQty),
        DECISION_META[intake.decision].label,
        INTAKE_STATUS_META[intake.status].label,
        Object.values(intake.keys).join(" | "),
      ]);
    }
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadText(`phieu-zalo-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  /* ---------------- số liệu ---------------- */
  const today = new Date().toISOString().slice(0, 10);
  const todayEvents = events.filter((event) => event.at.slice(0, 10) === today);
  const reviewCount = intakes.filter((intake) => intake.status === "REVIEW").length;
  const writtenCount = intakes.filter((intake) => intake.status === "DRAFTED" || intake.status === "APPLIED").length;
  const autoCount = intakes.filter((intake) => intake.decision === "AUTO_APPLY" || intake.decision === "AUTO_DRAFT").length;
  const autoRate = intakes.length > 0 ? Math.round((autoCount / intakes.length) * 100) : 0;
  const activeGroup = groups.find((group) => group.id === pasteGroup) ?? groups[0] ?? null;

  useEffect(() => {
    if (!pasteGroup && groups.length > 0) setPasteGroup(groups[0].id);
  }, [groups, pasteGroup]);

  const detailPlan = useMemo(() => {
    if (!detail) return null;
    return buildIntakePlan(
      parseGroupOrderText(detail.text, detail.branchCode),
      catalog,
      overrides,
      automation,
    );
  }, [detail, catalog, overrides, automation]);

  const catalogByProduct = useMemo(() => {
    const map = new Map<string, { productName: string; variants: typeof catalog }>();
    for (const item of catalog) {
      const group = map.get(item.productId) ?? { productName: item.productName, variants: [] };
      group.variants.push(item);
      map.set(item.productId, group);
    }
    return [...map.entries()].map(([productId, group]) => ({ productId, ...group }));
  }, [catalog]);

  /* ---------------- render ---------------- */
  return (
    <div>
      <PageHeader
        code="M31"
        title="Zalo QR · Nhập & điều chuyển tự động"
        description="Quét QR nhóm Zalo để gán nhóm với chi nhánh. Tin nhắn đặt hàng trong nhóm được đọc, ánh xạ Haravan, kiểm tra và tự tạo phiếu nhập/điều chuyển nháp khi đạt đủ điều kiện."
        badges={
          <>
            <ToneChip
              label={connector?.configured ? "Zalo Bot · webhook" : "Zalo · chưa cấu hình"}
              tone={connector?.configured ? "ok" : "warn"}
              dot
            />
            <ToneChip label={`${groups.length} nhóm đã liên kết`} tone={groups.length > 0 ? "brand" : "slate"} />
            <ToneChip label={automation.autoDraft ? "Tự tạo nháp" : "Chỉ tạo khi bấm"} tone={automation.autoDraft ? "ok" : "slate"} />
          </>
        }
        actions={
          <>
            <button className="btn btn-sm" onClick={exportIntakes} disabled={intakes.length === 0}>
              <Download size={13} /> Xuất phiếu
            </button>
            <button
              className="btn btn-sm"
              onClick={() => { void loadConnector(); void syncHaravan({ notify: true, limit: 100 }); }}
              disabled={!haravan.configured}
            >
              <RefreshCw size={13} /> Đồng bộ danh mục
            </button>
          </>
        }
      />

      {!connector?.configured && (
        <Card className="mb-3 border-warn/30 bg-warn-soft p-3">
          <div className="flex items-start gap-2 text-[0.76rem] text-ink-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warn" />
            <div className="min-w-0">
              <p className="font-medium text-ink">Chưa có webhook Zalo chính thức — vẫn quét QR và dán tin nhắn được.</p>
              <p className="mt-0.5 text-[0.7rem] text-muted">
                Để tự động 100% khi có tin mới trong nhóm, thêm <code className="rounded bg-surface-3 px-1">ZALO_BOT_TOKEN</code>,{" "}
                <code className="rounded bg-surface-3 px-1">ZALO_WEBHOOK_SECRET</code> vào{" "}
                <code className="rounded bg-surface-3 px-1">apps/web/.env.local</code> rồi khởi động lại. Trạng thái kết nối:{" "}
                <strong>UNVERIFIED</strong> cho tới khi Zalo gọi webhook thành công lần đầu.
                {connectorError ? ` ${connectorError}` : ""}
              </p>
            </div>
          </div>
        </Card>
      )}

      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Nhóm đã liên kết" value={groups.length} sub={groups.filter((group) => group.auto).length + " nhóm bật tự động"} icon={Users} tone="brand" />
        <KpiCard label="Tin nhắn hôm nay" value={todayEvents.length} sub={connector?.configured ? "nhận từ webhook" : "chế độ dán tay"} icon={MessageSquare} tone="info" />
        <KpiCard label="Phiếu đã ghi" value={writtenCount} sub={`${autoCount} phiếu do tự động`} icon={PackageCheck} tone="ok" />
        <KpiCard label="Tỷ lệ tự động" value={`${autoRate}%`} sub={reviewCount > 0 ? `${reviewCount} phiếu cần duyệt` : "không có phiếu chờ"} icon={Zap} tone={reviewCount > 0 ? "warn" : "ok"} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-3">
          {/* Bước 1 — QR & nhóm */}
          <Card>
            <CardHeader
              title="1 · Quét QR nhóm Zalo"
              subtitle="QR nhóm chỉ dùng để lấy link/mã nhóm. Hệ thống không đăng nhập tài khoản Zalo cá nhân."
              icon={QrCode}
              right={<ToneChip label={`${groups.length} nhóm`} tone={groups.length > 0 ? "ok" : "slate"} />}
            />
            <div className="px-5 pb-5">
              <Tabs
                tabs={[
                  { id: "link", label: "Dán link nhóm" },
                  { id: "camera", label: "Quét camera" },
                  { id: "upload", label: "Tải ảnh QR" },
                ]}
                value={qrTab}
                onChange={(value) => setQrTab(value)}
              />

              <div className="mt-3">
                {qrTab === "link" && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      className="input h-9 min-w-0 flex-1 text-xs"
                      placeholder="https://zalo.me/g/xxxxxxxxx"
                      value={linkInput}
                      onChange={(event) => setLinkInput(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Enter") applyQrPayload(linkInput); }}
                    />
                    <button className="btn btn-primary btn-sm" onClick={() => applyQrPayload(linkInput)}>
                      <Link2 size={13} /> Đọc link
                    </button>
                  </div>
                )}

                {qrTab === "camera" && (
                  <div>
                    <div className="relative overflow-hidden rounded-xl border border-line bg-black">
                      <video ref={videoRef} className={cn("h-52 w-full object-cover", !scanning && "opacity-40")} muted playsInline />
                      {!scanning && (
                        <div className="absolute inset-0 grid place-items-center">
                          <button className="btn btn-primary btn-sm" onClick={() => void startCamera()}>
                            <Camera size={13} /> Mở camera quét QR
                          </button>
                        </div>
                      )}
                      {scanning && (
                        <div className="pointer-events-none absolute inset-0">
                          <div className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-white/80" />
                          <div className="absolute inset-x-4 bottom-3 rounded bg-black/55 px-2 py-1 text-center text-[0.66rem] text-white">
                            Đưa QR nhóm vào khung · <button className="underline" onClick={stopCamera}>dừng</button>
                          </div>
                        </div>
                      )}
                    </div>
                    <p className="mt-1.5 text-[0.66rem] text-muted">
                      Chrome/Edge trên điện thoại hoặc máy có camera hỗ trợ BarcodeDetector. Nếu không quét được, tải ảnh QR.
                    </p>
                  </div>
                )}

                {qrTab === "upload" && (
                  <div>
                    <input
                      ref={uploadRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleQrImage(file);
                        event.target.value = "";
                      }}
                    />
                    <button
                      className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2 px-4 py-8 text-center hover:border-brand"
                      onClick={() => uploadRef.current?.click()}
                    >
                      <ImageUp size={22} className="text-brand" />
                      <span className="text-[0.8rem] font-medium text-ink">Chọn ảnh QR nhóm Zalo</span>
                      <span className="text-[0.68rem] text-muted">PNG/JPG · đọc offline bằng jsQR</span>
                    </button>
                  </div>
                )}
              </div>

              {scanError && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[0.72rem] text-ink-2">
                  <XCircle size={13} className="mt-0.5 shrink-0 text-danger" />
                  <span>{scanError}</span>
                </div>
              )}

              {pending && (
                <div className="mt-3 rounded-xl border border-brand/30 bg-brand-soft/40 p-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-ok" />
                    <p className="text-[0.75rem] font-semibold text-ink">Đã đọc QR nhóm</p>
                    <span className="ml-auto font-mono text-[0.62rem] text-muted">{pending.groupId}</span>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1.2fr_1fr]">
                    <div>
                      <label className="mb-1 block text-[0.66rem] font-medium text-muted">Tên nhóm</label>
                      <input className="input h-8 text-xs" value={pendingName} onChange={(event) => setPendingName(event.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[0.66rem] font-medium text-muted">Gán với chi nhánh</label>
                      <select className="select h-8 text-xs" value={pendingBranch} onChange={(event) => setPendingBranch(event.target.value)}>
                        {BRANCHES.map((branch) => <option key={branch.code} value={branch.code}>{branch.code} · {branch.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button className="btn btn-primary btn-sm" onClick={linkGroup}>
                      <Link2 size={13} /> Liên kết nhóm
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setPending(null); setScanError(null); }}>
                      Hủy
                    </button>
                    <span className="text-[0.62rem] text-muted">Link: {pending.link}</span>
                  </div>
                </div>
              )}

              {/* Danh sách nhóm */}
              <div className="mt-4 overflow-x-auto rounded-xl border border-line">
                <table className="table-base text-[0.72rem]">
                  <thead>
                    <tr>
                      <th>Nhóm Zalo</th>
                      <th className="w-40">Chi nhánh</th>
                      <th className="w-20 text-center">Tự động</th>
                      <th className="w-24 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.length === 0 ? (
                      <tr>
                        <td colSpan={4}>
                          <EmptyState
                            icon={Users}
                            title="Chưa liên kết nhóm nào"
                            desc="Quét QR nhóm hoặc dán link https://zalo.me/g/... để bắt đầu."
                          />
                        </td>
                      </tr>
                    ) : groups.map((group) => (
                      <tr key={group.id}>
                        <td>
                          <div className="font-medium text-ink">{group.name}</div>
                          <a href={group.link} target="_blank" rel="noreferrer" className="font-mono text-[0.6rem] text-brand hover:underline">
                            {group.link}
                          </a>
                        </td>
                        <td>
                          <select
                            className="select h-7 w-full text-[0.68rem]"
                            value={group.branchCode}
                            onChange={(event) => changeGroupBranch(group, event.target.value)}
                          >
                            {BRANCHES.map((branch) => <option key={branch.code} value={branch.code}>{branch.code} · {branch.name}</option>)}
                          </select>
                        </td>
                        <td className="text-center">
                          <Toggle checked={group.auto} onChange={() => toggleGroupAuto(group)} />
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button className="btn btn-ghost btn-sm h-6 px-1.5" title="Xem QR nhóm" onClick={() => setQrGroup(group)}>
                              <QrCode size={12} />
                            </button>
                            <button className="btn btn-ghost btn-sm h-6 px-1.5 text-danger" title="Bỏ liên kết" onClick={() => removeGroup(group)}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          {/* Bước 2 — Hộp thư & phiếu */}
          <Card>
            <CardHeader
              title="2 · Tin nhắn & phiếu"
              subtitle="Mỗi tin nhắn đi qua đọc bảng → ánh xạ → kiểm tra → quyết định tự động."
              icon={MessageSquare}
              right={<ToneChip label={`${intakes.length} phiếu`} tone={intakes.length > 0 ? "ok" : "slate"} />}
            />
            <div className="px-5 pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <Tabs
                  tabs={[
                    { id: "messages", label: "Tin nhắn", count: events.length },
                    { id: "intakes", label: "Phiếu", count: intakes.length },
                    { id: "logs", label: "Nhật ký", count: logs.length },
                  ]}
                  value={activeTab}
                  onChange={(value) => setActiveTab(value)}
                />
                <button className="btn btn-primary btn-sm ml-auto" onClick={() => setPasteOpen(true)} disabled={groups.length === 0}>
                  <ClipboardPaste size={13} /> Dán tin nhắn
                </button>
              </div>

              {activeTab === "messages" && (
                <div className="mt-3">
                  {events.length === 0 ? (
                    <EmptyState
                      icon={MessageSquare}
                      title="Chưa có tin nhắn từ webhook"
                      desc="Khi Zalo gọi /api/zalo/webhook, tin nhắn sẽ xuất hiện ở đây. Chưa cấu hình thì dùng nút “Dán tin nhắn”."
                      action={
                        <button className="btn btn-sm" onClick={() => setPasteOpen(true)} disabled={groups.length === 0}>
                          <ClipboardPaste size={13} /> Dán tin nhắn từ nhóm
                        </button>
                      }
                    />
                  ) : (
                    <ul className="space-y-2">
                      {events.map((event) => {
                        const group = groups.find((item) => item.id === event.groupId);
                        const linked = Boolean(group);
                        return (
                          <li key={event.id} className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[0.74rem] font-semibold text-ink">{group?.name ?? event.groupName ?? groupNameFromId(event.groupId)}</span>
                              {linked
                                ? <ToneChip label={`CN ${group?.branchCode}`} tone="brand" />
                                : <ToneChip label="Chưa liên kết" tone="warn" dot />}
                              {event.sender && <span className="text-[0.62rem] text-muted">· {event.sender}</span>}
                              <span className="ml-auto text-[0.62rem] text-muted">{timeAgo(event.at)}</span>
                            </div>
                            <pre className="mt-1.5 max-h-28 overflow-auto whitespace-pre-wrap break-words font-sans text-[0.72rem] leading-snug text-ink-2">{event.text}</pre>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              {linked ? (
                                <button
                                  className="btn btn-ghost btn-sm h-6 px-1.5 text-[0.62rem]"
                                  onClick={() => group && void processMessage({ text: event.text, group, source: "webhook", messageId: event.id })}
                                >
                                  <Wand2 size={11} /> Xử lý lại
                                </button>
                              ) : (
                                <button
                                  className="btn btn-ghost btn-sm h-6 px-1.5 text-[0.62rem]"
                                  onClick={() => {
                                    setQrTab("link");
                                    setLinkInput(zaloGroupLink(event.groupId));
                                    applyQrPayload(zaloGroupLink(event.groupId));
                                  }}
                                >
                                  <Link2 size={11} /> Liên kết nhóm này
                                </button>
                              )}
                              <span className="font-mono text-[0.58rem] text-muted">{event.id}</span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === "intakes" && (
                <div className="mt-3">
                  {intakes.length === 0 ? (
                    <EmptyState icon={PackageCheck} title="Chưa có phiếu" desc="Tin nhắn hợp lệ sẽ tạo phiếu ở đây — tự động hoặc chờ duyệt theo chính sách." />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-line">
                      <table className="table-base text-[0.72rem]">
                        <thead>
                          <tr>
                            <th>Thời gian</th>
                            <th>Nhóm / Chi nhánh</th>
                            <th className="text-right">Dòng</th>
                            <th className="text-right">Tổng</th>
                            <th>Quyết định</th>
                            <th>Trạng thái</th>
                            <th className="w-32 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {intakes.map((intake) => (
                            <tr key={intake.id}>
                              <td className="whitespace-nowrap text-[0.66rem] text-muted">{fmtDateTime(intake.createdAt)}</td>
                              <td>
                                <div className="text-[0.72rem] font-medium text-ink">{intake.groupName}</div>
                                <div className="text-[0.62rem] text-muted">{intake.branchCodes.join(" · ") || "—"} · {intake.date ?? "không rõ ngày"}</div>
                              </td>
                              <td className="text-right tabular">{intake.totalLines}</td>
                              <td className="text-right font-semibold tabular">{fmtNum(intake.totalQty)}</td>
                              <td><DecisionChip decision={intake.decision} /></td>
                              <td><StatusChip status={intake.status} /></td>
                              <td className="text-right">
                                <div className="flex justify-end gap-1">
                                  <button className="btn btn-ghost btn-sm h-6 px-1.5" onClick={() => setDetail(intake)} title="Xem chi tiết">
                                    <Eye size={12} />
                                  </button>
                                  {["READY", "REVIEW"].includes(intake.status) && (
                                    <button
                                      className="btn btn-ghost btn-sm h-6 px-1.5 text-brand"
                                      onClick={() => setConfirmIntake(intake)}
                                      title="Tạo phiếu nháp"
                                      disabled={!can("inventory.transfer")}
                                    >
                                      <ArrowLeftRight size={12} />
                                    </button>
                                  )}
                                  <button className="btn btn-ghost btn-sm h-6 px-1.5" onClick={() => void rerunIntake(intake)} title="Đọc lại tin nhắn">
                                    <RefreshCw size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "logs" && (
                <div className="mt-3">
                  {logs.length === 0 ? (
                    <EmptyState icon={FileSpreadsheet} title="Chưa có nhật ký" desc="Mọi thao tác quét QR, đọc tin và ghi phiếu được ghi lại ở đây." />
                  ) : (
                    <ul className="space-y-1.5">
                      {logs.map((entry) => (
                        <li key={entry.id} className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.7rem]">
                          <span
                            className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full"
                            style={{
                              background: `var(--${entry.result === "OK" ? "ok" : entry.result === "SKIP" ? "slate" : "danger"}-soft)`,
                              color: `var(--${entry.result === "OK" ? "ok" : entry.result === "SKIP" ? "slate" : "danger"})`,
                            }}
                          >
                            {entry.result === "OK" ? <CheckCircle2 size={11} /> : entry.result === "SKIP" ? <Info size={11} /> : <XCircle size={11} />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-ink">{entry.action} · {entry.object}</p>
                            {entry.detail && <p className="mt-0.5 text-[0.64rem] text-muted">{entry.detail}</p>}
                            <p className="mt-0.5 text-[0.6rem] text-muted">{entry.actor} · {fmtDateTime(entry.at)}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Cột phải */}
        <div className="space-y-3">
          <Card>
            <CardHeader
              title="Chính sách tự động 100%"
              subtitle="Chỉ tự động khi không có lỗi chặn và mọi dòng khớp chính xác."
              icon={Sparkles}
              right={<ToneChip label={automation.autoDraft ? "Đang bật" : "Đang tắt"} tone={automation.autoDraft ? "ok" : "slate"} dot />}
            />
            <div className="space-y-3 px-5 pb-5">
              {[
                { key: "autoProcess", label: "Đọc tin nhắn mới tự động", desc: "Webhook/paste → đọc bảng → ánh xạ", tone: "brand" },
                { key: "autoDraft", label: "Tự tạo phiếu nháp Haravan", desc: "Cần HARAVAN_ALLOW_WRITE=1", tone: "ok" },
                { key: "autoApply", label: "Tự đánh dấu đã áp dụng", desc: "Chỉ đổi trạng thái sổ nội bộ, không nhận hàng", tone: "violet" },
                { key: "requireExactMapping", label: "Bắt buộc khớp chính xác", desc: "Chặn “gợi ý/trùng biến thể”", tone: "info" },
                { key: "allowWarnings", label: "Cho phép tự động khi có cảnh báo", desc: "Ví dụ tổng bảng lệch từng dòng", tone: "warn" },
              ].map((item) => (
                <div key={item.key} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[0.72rem] font-medium text-ink">{item.label}</p>
                    <p className="text-[0.62rem] text-muted">{item.desc}</p>
                  </div>
                  <Toggle
                    checked={Boolean(automation[item.key as keyof ZaloAutomation])}
                    tone={item.tone}
                    onChange={(value) => setAutomation((prev) => ({ ...prev, [item.key]: value }))}
                  />
                </div>
              ))}

              <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                <div>
                  <label className="mb-1 block text-[0.66rem] font-medium text-muted">Dòng tối đa / lần</label>
                  <input
                    type="number" min={1} className="input h-8 text-xs tabular"
                    value={automation.maxLines}
                    onChange={(event) => setAutomation((prev) => ({ ...prev, maxLines: Math.max(1, Number(event.target.value) || 1) }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[0.66rem] font-medium text-muted">Tổng SL tối đa</label>
                  <input
                    type="number" min={1} className="input h-8 text-xs tabular"
                    value={automation.maxTotalQty}
                    onChange={(event) => setAutomation((prev) => ({ ...prev, maxTotalQty: Math.max(1, Number(event.target.value) || 1) }))}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-info/25 bg-info-soft px-3 py-2 text-[0.66rem] leading-snug text-ink-2">
                <Info size={12} className="mr-1 inline text-info" />
                Tự động chỉ ghi <strong>phiếu nháp</strong>; không gọi API nhận hàng và không tự cộng tồn Haravan.
                Tin nhắn có lỗi chặn, vượt ngưỡng hoặc chỉ khớp gợi ý sẽ dừng ở <strong>Cần duyệt</strong>.
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Kho & chế độ ghi" subtitle="Áp dụng cho mọi nhóm ở trang này." icon={MapPin} />
            <div className="space-y-3 px-5 pb-5">
              <div>
                <label className="mb-1 block text-[0.68rem] font-medium text-muted">Chế độ ghi</label>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1">
                  {[
                    { id: "transfer" as TransferMode, label: "Điều chuyển" },
                    { id: "adjust" as TransferMode, label: "Điều chỉnh tăng" },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      className={cn("h-8 rounded-lg text-[0.72rem] font-medium", automation.mode === mode.id ? "bg-brand text-white" : "text-muted hover:text-ink")}
                      onClick={() => setAutomation((prev) => ({ ...prev, mode: mode.id }))}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {automation.mode === "transfer" && (
                <div>
                  <label className="mb-1 block text-[0.68rem] font-medium text-muted">Kho nguồn</label>
                  <select
                    className="select h-8 text-xs"
                    value={automation.sourceLocationId}
                    onChange={(event) => setAutomation((prev) => ({ ...prev, sourceLocationId: event.target.value }))}
                  >
                    <option value="">— chọn kho nguồn —</option>
                    {locations.map((location) => <option key={String(location.id)} value={String(location.id)}>{location.name}</option>)}
                  </select>
                </div>
              )}

              {BRANCHES.map((branch) => (
                <div key={branch.code}>
                  <label className="mb-1 block text-[0.68rem] font-medium text-muted">{branch.code} · {branch.name}</label>
                  <select
                    className="select h-8 text-xs"
                    value={automation.branchLocationIds[branch.code] ?? ""}
                    onChange={(event) => setAutomation((prev) => ({
                      ...prev,
                      branchLocationIds: { ...prev.branchLocationIds, [branch.code]: event.target.value },
                    }))}
                  >
                    <option value="">— chọn kho đích —</option>
                    {locations.map((location) => <option key={String(location.id)} value={String(location.id)}>{location.name}</option>)}
                  </select>
                </div>
              ))}

              <div>
                <label className="mb-1 block text-[0.68rem] font-medium text-muted">Người tạo phiếu trên Haravan</label>
                <select className="select h-8 text-xs" value={haravanUserId} onChange={(event) => setHaravanUserId(event.target.value)}>
                  <option value="">— không gửi user_id —</option>
                  {users.map((user) => (
                    <option key={String(user.id)} value={String(user.id)}>
                      {[user.last_name, user.first_name].filter(Boolean).join(" ") || user.email || `User ${user.id}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[0.64rem] text-muted">
                  {locations.length > 0
                    ? `${locations.length} kho Haravan`
                    : locationsError ?? (haravan.configured ? "Chưa tải kho" : "Chưa cấu hình Haravan")}
                </span>
                <button className="btn btn-sm" onClick={() => void loadLocations()} disabled={!haravan.configured}>
                  <RefreshCw size={12} /> Tải kho
                </button>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Kết nối Zalo" subtitle="Webhook chính thức, không dùng phiên cá nhân." icon={Bot} />
            <div className="space-y-2 px-5 pb-5 text-[0.68rem] leading-relaxed text-ink-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Trạng thái</span>
                <ToneChip
                  label={connector?.configured ? "Đã cấu hình token" : "UNVERIFIED"}
                  tone={connector?.configured ? "ok" : "warn"}
                  dot
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Webhook</span>
                <span className="font-mono text-[0.62rem] text-ink">{connector?.webhookPath ?? "/api/zalo/webhook"}</span>
              </div>
              {connector?.webhookUrl && (
                <p className="break-all rounded bg-surface-3 px-2 py-1 font-mono text-[0.6rem] text-muted">{connector.webhookUrl}</p>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Sự kiện gần nhất</span>
                <span className="text-[0.66rem] text-ink">{connector?.lastEventAt ? timeAgo(connector.lastEventAt) : "chưa có"}</span>
              </div>
              <button className="btn btn-sm w-full" onClick={() => void loadConnector()}>
                <RefreshCw size={12} /> Kiểm tra kết nối
              </button>
              {!connector?.configured && (
                <p className="rounded-lg border border-warn/25 bg-warn-soft px-2.5 py-2 text-[0.64rem] text-ink-2">
                  Chưa cấu hình token nên chỉ nhận tin bằng dán tay. Để tự động 100%, cấu hình Zalo Bot/OA và trỏ webhook về đúng URL trên.
                </p>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={14} className="text-ok" />
              <h3 className="text-[0.82rem] font-semibold text-ink">Ranh giới an toàn</h3>
            </div>
            <ul className="mt-2 space-y-1.5 text-[0.68rem] leading-snug text-muted">
              <li className="flex gap-1.5"><span className="text-ok">•</span> Chỉ nhận QR/link nhóm Zalo, không quét QR đăng nhập cá nhân.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Không lưu cookie/session Zalo, không tự động hoá tài khoản cá nhân.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Mọi tin nhắn đi qua đúng bộ đọc bảng của M30, không dùng “tổng” thay từng dòng.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Chống trùng bằng khoá ngày + chi nhánh + biến thể + số lượng.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Chỉ tạo phiếu nháp; không gọi API nhận hàng, không tự cộng tồn.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Lỗi chặn hoặc vượt ngưỡng → dừng ở “Cần duyệt”, không tự đoán.</li>
            </ul>
          </Card>
        </div>
      </div>

      {/* Modal dán tin nhắn */}
      <Modal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Dán tin nhắn đặt hàng từ nhóm Zalo"
        subtitle="Nội dung có thể là bảng Excel hoặc từng dòng “Váng 39 · Váng ko 20”."
        wide
        footer={
          <>
            <button className="btn" onClick={() => setPasteOpen(false)}>Hủy</button>
            <button className="btn btn-primary" onClick={() => void submitPaste()} disabled={groups.length === 0}>
              <Wand2 size={13} /> Đọc & tạo phiếu
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[0.7rem] font-medium text-muted">Nhóm nhận tin</label>
            <select className="select h-9 text-xs" value={pasteGroup} onChange={(event) => setPasteGroup(event.target.value)}>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name} · CN {group.branchCode}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[0.7rem] font-medium text-muted">Nội dung tin nhắn</label>
            <textarea
              className="input font-mono text-[0.72rem]"
              rows={10}
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              placeholder={"Đặt hàng 28/11\nVáng 39\nVáng ko 20\nMatcha 10\nChoco 5\nTổng 74"}
            />
          </div>
          {activeGroup && (
            <p className="text-[0.66rem] text-muted">
              Tin sẽ được gán chi nhánh <strong>{activeGroup.branchCode} · {branchByCode(activeGroup.branchCode)?.name}</strong>.
              Nếu trong tin có tiêu đề “Chi nhánh 111/261/130”, hệ thống tự tách theo từng chi nhánh.
            </p>
          )}
        </div>
      </Modal>

      {/* Modal chi tiết phiếu */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Phiếu · ${detail.groupName}` : "Chi tiết phiếu"}
        subtitle={detail ? `${detail.totalLines} dòng · ${fmtNum(detail.totalQty)} sản phẩm · ${detail.date ?? "không rõ ngày"}` : undefined}
        wide
        footer={
          <>
            <button className="btn" onClick={() => setDetail(null)}>Đóng</button>
            {detail && ["READY", "REVIEW"].includes(detail.status) && (
              <button
                className="btn btn-primary"
                disabled={!can("inventory.transfer") || (detailPlan?.blockCount ?? 0) > 0}
                onClick={() => { setConfirmIntake(detail); setDetail(null); }}
              >
                <ArrowLeftRight size={13} /> Tạo phiếu nháp
              </button>
            )}
          </>
        }
      >
        {!detail || !detailPlan ? (
          <EmptyState icon={PackageCheck} title="Không có dữ liệu" />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <DecisionChip decision={detail.decision} />
              <StatusChip status={detail.status} />
              <ToneChip label={`${detailPlan.branchCodes.join(" · ") || "—"}`} tone="brand" />
              {detail.blockCount > 0 && <ToneChip label={`${detail.blockCount} lỗi chặn`} tone="danger" dot />}
              {detail.warnCount > 0 && <ToneChip label={`${detail.warnCount} cảnh báo`} tone="warn" />}
            </div>

            {detail.reasons.length > 0 && (
              <ul className="space-y-1">
                {detail.reasons.map((reason, index) => (
                  <li key={index} className="flex items-start gap-2 rounded-lg border border-warn/25 bg-warn-soft px-3 py-2 text-[0.7rem] text-ink-2">
                    <Info size={12} className="mt-0.5 shrink-0 text-warn" /> {reason}
                  </li>
                ))}
              </ul>
            )}

            <div className="max-h-64 overflow-auto rounded-xl border border-line">
              <table className="table-base text-[0.7rem]">
                <thead>
                  <tr>
                    <th>Tên trong tin</th>
                    <th className="min-w-[210px]">Biến thể</th>
                    <th className="text-right">SL</th>
                    <th className="text-right">Nhập</th>
                    <th className="w-20">Khớp</th>
                  </tr>
                </thead>
                <tbody>
                  {detailPlan.resolved.flatMap((branch) => branch.rows.map((row) => {
                    const key = row.alias?.key ?? normalizeText(row.rawName);
                    return (
                      <tr key={`${branch.code}-${row.id}`}>
                        <td>
                          <div className="font-medium text-ink">{row.rawName}</div>
                          <div className="text-[0.6rem] text-muted">CN {branch.code}</div>
                        </td>
                        <td>
                          {row.state === "ignored" ? (
                            <span className="text-[0.66rem] text-muted">Bỏ qua theo cấu hình</span>
                          ) : (
                            <select
                              className="select h-7 w-full text-[0.66rem]"
                              value={row.candidate?.variantId ?? ""}
                              onChange={(event) => remapIntake(detail, key, event.target.value)}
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
                        </td>
                        <td className="text-right tabular text-ink-2">{row.sl === null ? "—" : fmtNum(row.sl)}</td>
                        <td className="text-right font-semibold tabular">{row.qty === null ? "—" : fmtNum(row.qty)}</td>
                        <td>
                          <ToneChip
                            label={row.state === "exact" || row.state === "manual" ? "Khớp" : row.state === "ignored" ? "Bỏ qua" : "Chưa khớp"}
                            tone={row.state === "exact" || row.state === "manual" ? "ok" : row.state === "ignored" ? "slate" : "warn"}
                          />
                        </td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>

            {detailPlan.issues.length > 0 && (
              <div>
                <p className="mb-1 text-[0.68rem] font-medium text-muted">Kiểm tra</p>
                <ul className="space-y-1">
                  {detailPlan.issues.filter((issue) => issue.level !== "info").map((issue) => (
                    <li key={issue.id} className="flex items-start gap-1.5 text-[0.66rem] text-ink-2">
                      {issue.level === "block" ? <XCircle size={11} className="mt-0.5 shrink-0 text-danger" /> : <AlertTriangle size={11} className="mt-0.5 shrink-0 text-warn" />}
                      <span>{issue.branchCode ? `CN ${issue.branchCode}: ` : ""}{issue.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {detail.haravan && Object.keys(detail.haravan).length > 0 && (
              <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                <p className="text-[0.68rem] font-medium text-ink">Phiếu Haravan</p>
                {Object.entries(detail.haravan).map(([code, result]) => (
                  <p key={code} className="mt-0.5 text-[0.64rem] text-muted">
                    CN {code}: {result.transferNumber ?? result.id ?? "?"}
                    {result.duplicate ? " · đã có từ trước" : ""}
                    {result.verified === false ? ` · lệch: ${(result.mismatches ?? []).join(", ")}` : result.verified ? " · đã khớp" : ""}
                  </p>
                ))}
              </div>
            )}

            <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
              <summary className="cursor-pointer text-[0.68rem] font-medium text-muted">Nội dung gốc</summary>
              <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[0.64rem] text-ink-2">{detail.text}</pre>
            </details>
          </div>
        )}
      </Modal>

      <GroupQrModal group={qrGroup} onClose={() => setQrGroup(null)} />

      <ConfirmDialog
        open={Boolean(confirmIntake)}
        onClose={() => setConfirmIntake(null)}
        onConfirm={() => { if (confirmIntake) void writeDraft(confirmIntake); }}
        title="Tạo phiếu nháp từ nhóm Zalo?"
        body={confirmIntake
          ? `Sẽ tạo ${confirmIntake.branchCodes.length} phiếu ${automation.mode === "transfer" ? "điều chuyển" : "điều chỉnh tăng"} (${confirmIntake.totalLines} dòng · ${confirmIntake.totalQty} sản phẩm) trên Haravan. Phiếu chỉ ở trạng thái nháp, chưa nhận hàng và chưa đổi tồn. Người thực hiện: ${currentUser.name}.`
          : ""}
        confirmLabel="Tạo phiếu nháp"
        tone="brand"
      />
    </div>
  );
}
