import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle, ArrowRight, BadgeCheck, CheckCircle2, ChevronRight, CircleDollarSign, Clock3,
  FileCheck2, FileText, Fingerprint, Link2, MessageSquareWarning, RotateCcw, Scale, ShieldCheck,
  Sparkles, Timer, Users, XCircle, History, Layers, Inbox, Play, Ban, Info,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { FeatureGate, FeatureMaintenanceNotice } from "../components/MaintenanceGate";
import {
  Card, CardHeader, Avatar, Countdown, EmptyState, Modal, Progress, SeverityBadge, StatusBadge,
  Tabs, Timeline, ToneChip, Toggle,
} from "../components/ui";
import { useApp } from "../store/AppStore";
import { cn, fmtNum, fmtVND, statusMeta, timeAgo, fmtDateTime, countdown, actionLabel, resultLabel } from "../lib/utils";
import type { Approval } from "../lib/types";

const riskTone = (r: Approval["risk"]) =>
  r === "Nghiêm trọng" ? "danger" : r === "Cao" ? "danger" : r === "Trung bình" ? "warn" : "ok";

const levelTone = (l: Approval["level"]) => (l === "L3" ? "danger" : l === "L2" ? "warn" : "info");

type QueueTab = "mine" | "all" | "decided";

export default function Approvals() {
  const { state, dispatch, addToast, currentUser, canApprove, requirePermission } = useApp();
  const [tab, setTab] = useState<QueueTab>("mine");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [autoExecuting, setAutoExecuting] = useState<string[]>([]);
  const [onlyMine, setOnlyMine] = useState(false);
  const [showAudit, setShowAudit] = useState(true);

  const list = useMemo(() => {
    const sorted = [...state.approvals].sort((a, b) => {
      const rank = (s: Approval["status"]) => (s === "PENDING" ? 0 : s === "NEED_INFO" ? 1 : 2);
      return rank(a.status) - rank(b.status) || new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    });
    if (tab === "mine") return sorted.filter((a) => a.status === "PENDING");
    if (tab === "decided") return sorted.filter((a) => a.status !== "PENDING");
    return sorted;
  }, [state.approvals, tab]);

  const selected = state.approvals.find((a) => a.id === selectedId) ?? list[0] ?? null;

  useEffect(() => {
    if (!selectedId && list[0]) setSelectedId(list[0].id);
    if (selectedId && !state.approvals.some((a) => a.id === selectedId)) setSelectedId(list[0]?.id ?? null);
  }, [list, selectedId, state.approvals]);

  const pending = state.approvals.filter((a) => a.status === "PENDING");
  const overdue = pending.filter((a) => new Date(a.dueAt).getTime() < Date.now());
  const executed = state.approvals.filter((a) => a.executedAt);
  const highRisk = pending.filter((a) => a.risk === "Cao" || a.risk === "Nghiêm trọng");

  const decide = (decision: "APPROVED" | "REJECTED" | "NEED_INFO", text?: string) => {
    if (!selected) return;
    if (!requirePermission("approvals.decide", `Quyết định ${selected.code}`)) return;
    if (selected.requester === currentUser.name) {
      dispatch({ type: "PERMISSION_DENIED", permission: "approvals.decide", object: `Tự duyệt ${selected.code}` });
      addToast({
        title: "Không thể tự duyệt",
        body: `${selected.code} do chính bạn tạo. Cần người duyệt khác theo nguyên tắc người tạo – người duyệt.`,
        severity: "P2",
        route: "/approvals",
      });
      return;
    }
    if (!canApprove(selected.level)) {
      dispatch({ type: "PERMISSION_DENIED", permission: "approvals.decide", object: `Vượt cấp ${selected.level} · ${selected.code}` });
      addToast({
        title: "Vượt mức duyệt",
        body: `Vai trò “${currentUser.role}” không được duyệt hồ sơ ${selected.level}. Chuyển cấp cho người có thẩm quyền.`,
        severity: "P2",
        route: "/approvals",
      });
      return;
    }
    dispatch({ type: "DECIDE_APPROVAL", id: selected.id, decision, note: text, actor: currentUser.name });
    if (decision === "APPROVED") {
      setAutoExecuting((prev) => [...prev, selected.id]);
      const id = selected.id;
      window.setTimeout(() => {
        dispatch({ type: "EXECUTE_APPROVAL", id });
        setAutoExecuting((prev) => prev.filter((x) => x !== id));
      }, 1500);
    } else {
      addToast({
        title: decision === "REJECTED" ? `${selected.code} bị từ chối` : `${selected.code} cần bổ sung`,
        body: decision === "REJECTED" ? "Quy trình dừng, lý do được lưu trong kiểm toán." : "Quy trình chờ dữ liệu bổ sung từ người đề xuất.",
        severity: "P2",
        route: "/approvals",
      });
    }
    setNote("");
    setRejectOpen(false);
    setInfoOpen(false);
  };

  const mineApprovals = state.audits.filter((a) => a.action.startsWith("approval.")).slice(0, 12);

  return (
    <div>
      <PageHeader
        code="M13"
        title="Trung tâm xét duyệt"
        description="Duyệt là quyết định, không phải thực thi. Khi đã duyệt, quy trình tự chạy tiếp và chuyển sang đã thực thi — không có nút thực thi thứ hai. Mọi quyết định đều gắn bằng chứng, phiên bản chính sách và hash ảnh chụp."
        badges={<ToneChip label="Người tạo – người duyệt" tone="ok" dot />}
        actions={
          <>
            <FeatureGate module="M13" feature="export">
              <button className="btn btn-sm" onClick={() => requirePermission("approvals.export", "Xuất hàng chờ duyệt") && addToast({ title: "Đã xuất hàng chờ", body: "Tệp CSV hàng chờ duyệt đã tạo theo quyền hiện tại.", severity: "P3" })}>
                <FileText size={13} /> Xuất hàng chờ
              </button>
            </FeatureGate>
            <button className="btn btn-sm btn-primary" onClick={() => setTab("mine")}>
              <BadgeCheck size={13} /> {pending.length} chờ tôi duyệt
            </button>
          </>
        }
      />

      <FeatureMaintenanceNotice module="M13" />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[
          { l: "Chờ duyệt", v: String(pending.length), s: "trong quyền của bạn", t: "brand", i: Inbox },
          { l: "Quá SLA", v: String(overdue.length), s: "cần quyết định ngay", t: overdue.length ? "danger" : "ok", i: Timer },
          { l: "Rủi ro cao", v: String(highRisk.length), s: "cần bằng chứng đầy đủ", t: highRisk.length ? "warn" : "ok", i: AlertTriangle },
          { l: "Đã thực thi", v: String(executed.length), s: "quy trình tự chạy tiếp", t: "ok", i: Play },
        ].map((k, idx) => {
          const Icon = k.i;
          return (
            <motion.div key={k.l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.05 }} className="card p-3.5">
              <div className="flex items-start justify-between">
                <p className="text-[0.68rem] uppercase tracking-wide text-muted">{k.l}</p>
                <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `var(--${k.t}-soft)`, color: `var(--${k.t})` }}><Icon size={12} /></span>
              </div>
              <p className="mt-1.5 font-display text-[1.5rem] font-semibold leading-none tabular text-ink">{k.v}</p>
              <p className="mt-1.5 text-[0.65rem]" style={{ color: `var(--${k.t})` }}>{k.s}</p>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "mine", label: "Chờ tôi duyệt", count: pending.length },
            { id: "all", label: "Tất cả", count: state.approvals.length },
            { id: "decided", label: "Đã quyết định", count: state.approvals.length - pending.length },
          ]}
        />
        <div className="ml-auto flex items-center gap-3">
          <Toggle checked={onlyMine} onChange={setOnlyMine} label="Chỉ hồ sơ cấp tôi" />
          <Toggle checked={showAudit} onChange={setShowAudit} label="Hiện kiểm toán" tone="info" />
        </div>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[340px_1fr]">
        {/* queue */}
        <Card className="flex max-h-[calc(100vh-220px)] min-h-[420px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <div>
              <p className="text-[0.8rem] font-semibold text-ink">Hàng chờ</p>
              <p className="text-[0.62rem] text-muted">Sắp theo SLA · không tự thực thi khi chưa duyệt</p>
            </div>
            <ToneChip label={`${list.length}`} tone="slate" />
          </div>
          <div className="scroll-thin flex-1 overflow-y-auto">
            <AnimatePresence initial={false}>
              {list.map((a) => {
                const isActive = selected?.id === a.id;
                const isAuto = autoExecuting.includes(a.id);
                const cd = countdown(a.dueAt);
                return (
                  <motion.button
                    key={a.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                    onClick={() => { setSelectedId(a.id); setNote(""); }}
                    className={cn(
                      "group relative flex w-full flex-col gap-1 border-b border-line px-4 py-3 text-left transition-colors last:border-0",
                      isActive ? "bg-brand-soft/50" : "hover:bg-surface-2",
                    )}
                  >
                    {isActive && <span className="absolute inset-y-0 left-0 w-[3px] bg-brand" />}
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[0.6rem] text-muted">{a.code}</span>
                      <span className="chip !h-[1.05rem] !px-1.5 !text-[0.55rem]" style={{ background: `var(--${levelTone(a.level)}-soft)`, color: `var(--${levelTone(a.level)})` }}>{a.level}</span>
                      <span className="chip !h-[1.05rem] !px-1.5 !text-[0.55rem]" style={{ background: `var(--${riskTone(a.risk)}-soft)`, color: `var(--${riskTone(a.risk)})` }}>{a.risk}</span>
                      <span className="ml-auto text-[0.58rem] text-muted">{timeAgo(a.createdAt)}</span>
                    </div>
                    <p className="line-clamp-2 text-[0.76rem] font-semibold leading-snug text-ink group-hover:text-brand-deep">{a.action}</p>
                    <p className="line-clamp-2 text-[0.65rem] leading-snug text-muted">{a.summary}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="rounded bg-surface-3 px-1.5 py-px text-[0.57rem] text-muted">{a.moduleLabel}</span>
                      {a.amount ? <span className="text-[0.6rem] font-semibold tabular text-ink-2">{fmtVND(a.amount)}</span> : null}
                      <span className="ml-auto">
                        {a.executedAt ? (
                          <ToneChip label="Đã thực thi" tone="ok" dot />
                        ) : a.status === "APPROVED" ? (
                          <ToneChip label={isAuto ? "Đang thực thi…" : "Đã duyệt"} tone="info" dot />
                        ) : a.status === "PENDING" ? (
                          <span className={cn("text-[0.6rem] font-medium tabular", cd.overdue ? "text-danger" : "text-muted")}>{cd.text}</span>
                        ) : (
                          <StatusBadge value={a.status} dot={false} />
                        )}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </AnimatePresence>
            {list.length === 0 && (
              <EmptyState icon={BadgeCheck} title="Hàng chờ trống" desc="Không còn hồ sơ nào trong nhóm này. Hồ sơ mới sẽ xuất hiện khi quy trình cần quyết định." />
            )}
          </div>
        </Card>

        {/* detail */}
        <div className="min-w-0 space-y-3">
          {selected ? (
            <>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[0.68rem] text-muted">{selected.code}</span>
                      <StatusBadge value={selected.status} />
                      {selected.executedAt ? <ToneChip label="Đã thực thi" tone="ok" dot /> : selected.status === "APPROVED" ? <ToneChip label="Đã duyệt · đang chạy tiếp" tone="info" dot /> : null}
                      <ToneChip label={`${selected.moduleLabel} · ${selected.module}`} tone="slate" />
                    </div>
                    <h2 className="mt-1.5 font-display text-[1.15rem] font-semibold leading-tight text-ink">{selected.action}</h2>
                    <p className="mt-1 text-[0.78rem] leading-relaxed text-muted">{selected.summary}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="flex items-center justify-end gap-1"><SeverityBadge value={selected.risk === "Cao" || selected.risk === "Nghiêm trọng" ? "P1" : selected.risk === "Trung bình" ? "P2" : "P3"} /></div>
                    <div className="mt-1.5"><Countdown iso={selected.dueAt} prefix="SLA" /></div>
                    <p className="mt-1 text-[0.6rem] text-muted">{selected.slaMinutes} phút · {selected.policyVersion}</p>
                  </div>
                </div>

                <div className="grid gap-3 p-5 sm:grid-cols-2">
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-line bg-surface-2 p-3">
                      <p className="text-[0.6rem] uppercase tracking-wide text-muted">Người đề xuất</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <Avatar name={selected.requester} size={30} />
                        <div>
                          <p className="text-[0.76rem] font-semibold text-ink">{selected.requester}</p>
                          <p className="text-[0.62rem] text-muted">{selected.requesterRole}</p>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-line bg-surface-2 p-3">
                      <p className="text-[0.6rem] uppercase tracking-wide text-muted">Đối tượng</p>
                      <p className="mt-1 font-mono text-[0.76rem] font-semibold text-ink">{selected.objectRef}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[0.62rem] text-muted">
                        {selected.amount ? <span className="rounded bg-surface-3 px-1.5 py-px tabular">{fmtVND(selected.amount)}</span> : null}
                        {selected.qty ? <span className="rounded bg-surface-3 px-1.5 py-px tabular">{fmtNum(selected.qty)} đơn vị</span> : null}
                        <span className="rounded bg-surface-3 px-1.5 py-px">cấp {selected.level}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-line p-3">
                    <p className="flex items-center gap-1.5 text-[0.62rem] uppercase tracking-wide text-muted"><Scale size={12} /> Tác động nếu duyệt</p>
                    <p className="mt-1 text-[0.72rem] leading-relaxed text-ink-2">{selected.impact}</p>
                    <div className="mt-2 rounded-lg bg-warn-soft px-2 py-1.5 text-[0.62rem] leading-snug text-warn">
                      <Info size={11} className="mr-1 inline" /> Không có hành động nào được thực thi trước khi bạn duyệt.
                    </div>
                  </div>
                </div>

                <div className="border-t border-line px-5 py-3">
                  <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><FileCheck2 size={13} className="text-brand" /> Bằng chứng đính kèm</p>
                  <div className="grid gap-1.5 sm:grid-cols-3">
                    {selected.evidence.map((e) => (
                      <div key={e.label} className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2">
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-3 text-muted">
                          {e.kind === "doc" ? <FileText size={12} /> : e.kind === "data" ? <Layers size={12} /> : <Link2 size={12} />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[0.63rem] font-medium text-ink-2">{e.label}</p>
                          <p className="line-clamp-2 text-[0.62rem] text-muted">{e.value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 border-t border-line px-5 py-3 lg:grid-cols-[1fr_1fr]">
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><Users size={13} className="text-info" /> Chuỗi phê duyệt</p>
                    <div className="space-y-1.5">
                      {selected.steps.map((s, i) => (
                        <div key={`${s.role}-${i}`} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                          <span className={cn("grid h-5 w-5 place-items-center rounded-full text-[0.55rem] font-bold", s.status === "APPROVED" ? "bg-ok text-white" : s.status === "REJECTED" ? "bg-danger text-white" : "bg-surface-3 text-muted")}>
                            {s.status === "APPROVED" ? "✓" : s.status === "REJECTED" ? "✕" : i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[0.68rem] font-medium text-ink">{s.role} · {s.name}</p>
                            {s.note && <p className="truncate text-[0.58rem] text-muted">{s.note}</p>}
                          </div>
                          <StatusBadge value={s.status} dot={false} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><Fingerprint size={13} className="text-violet" /> Ràng buộc & toàn vẹn</p>
                    <div className="space-y-1 text-[0.64rem]">
                      {[
                        ["Phiên bản chính sách", selected.policyVersion],
                        ["Mã băm ảnh chụp", selected.snapshotHash],
                        ["Lần chạy quy trình", selected.workflowRunId ?? "—"],
                        ["Tạo lúc", fmtDateTime(selected.createdAt)],
                        ["Hạn quyết định", fmtDateTime(selected.dueAt)],
                      ].map(([l, v]) => (
                        <div key={l} className="flex items-center justify-between gap-2 border-b border-line pb-1 last:border-0">
                          <span className="text-muted">{l}</span>
                          <span className="truncate font-mono text-[0.6rem] text-ink-2">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-line bg-surface-2 px-5 py-3">
                  {selected.status === "PENDING" ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <p className="text-[0.66rem] text-muted sm:flex-1">
                        Duyệt sẽ <strong className="text-ink-2">tự động chạy tiếp</strong> quy trình. Bạn không cần bấm thực thi lần hai.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <FeatureGate module="M13" feature="decide">
                          <button className="btn btn-sm" onClick={() => setInfoOpen(true)}><MessageSquareWarning size={13} /> Cần bổ sung</button>
                        </FeatureGate>
                        <FeatureGate module="M13" feature="decide">
                          <button className="btn btn-sm btn-danger" onClick={() => setRejectOpen(true)}><Ban size={13} /> Từ chối</button>
                        </FeatureGate>
                        <FeatureGate module="M13" feature="decide">
                          <button className="btn btn-sm btn-primary" onClick={() => decide("APPROVED")}>
                            <BadgeCheck size={13} /> Duyệt & tự chạy tiếp
                          </button>
                        </FeatureGate>
                      </div>
                    </div>
                  ) : selected.executedAt ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ok/30 bg-ok-soft px-3 py-2 text-[0.68rem] text-ok">
                      <CheckCircle2 size={14} />
                      <span className="font-semibold">Đã thực thi</span>
                      <span>· {fmtDateTime(selected.executedAt)} · quy trình đã kiểm tra quyền, dữ liệu và thực thi ý định hành động.</span>
                    </div>
                  ) : selected.status === "APPROVED" ? (
                    <div className="flex items-center gap-2 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.68rem] text-info">
                      <RotateCcw size={14} className="animate-spin" />
                      <span><strong>Đã duyệt</strong> — quy trình đang tự chạy tiếp. Trạng thái đã thực thi sẽ xuất hiện khi xác minh xong.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[0.68rem] text-muted">
                      <XCircle size={14} />
                      <span>Quyết định: <strong className="text-ink-2">{statusMeta(selected.status).label}</strong>{selected.decidedBy ? ` bởi ${selected.decidedBy}` : ""}. Workflow không chạy tiếp.</span>
                    </div>
                  )}
                </div>
              </Card>

              <div className="grid gap-3 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Lý do & giải trình" subtitle="Bắt buộc lưu cùng quyết định" icon={FileText} />
                  <div className="px-5 pb-4 text-[0.72rem] leading-relaxed text-ink-2">
                    <p>{selected.rationale}</p>
                    {selected.decisionNote && (
                      <div className="mt-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-[0.66rem]">
                        <span className="font-semibold text-ink">Ghi chú quyết định: </span>{selected.decisionNote}
                      </div>
                    )}
                    <div className="mt-3 flex items-center gap-1.5 text-[0.62rem] text-muted">
                      <ShieldCheck size={12} /> Maker–checker: người đề xuất không thể tự duyệt hồ sơ của mình.
                    </div>
                  </div>
                </Card>

                <Card>
                  <CardHeader title="Quy trình liên kết" subtitle="Đã duyệt khác đã thực thi" icon={Sparkles} right={<Link to="/workflows" className="text-[0.68rem] font-semibold text-brand hover:underline">Mở trình dựng</Link>} />
                  <div className="px-5 pb-4">
                    {(() => {
                      const run = state.runs.find((r) => r.approvalId === selected.id || r.id === selected.workflowRunId);
                      if (!run) return <EmptyState icon={Layers} title="Không có lượt chạy liên kết" desc="Hồ sơ này không được tạo từ quy trình tự động." />;
                      return (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[0.75rem] font-medium text-ink">{run.workflowName}</span>
                            <StatusBadge value={run.state} />
                          </div>
                          <p className="text-[0.64rem] text-muted">{run.id} · {run.subject} · bước: {run.currentStep}</p>
                          <Progress value={run.state === "SUCCEEDED" ? 100 : run.state === "READY_TO_RESUME" ? 78 : 45} tone={run.state === "SUCCEEDED" ? "ok" : "brand"} />
                          <div className="flex flex-wrap gap-1">
                            <ToneChip label={`${run.retries} lần thử lại`} tone={run.retries ? "warn" : "slate"} />
                            <ToneChip label={`${run.cost.toFixed(2)} tín dụng`} tone="slate" />
                            <ToneChip label={run.actor} tone="info" />
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </Card>
              </div>

              {showAudit && (
                <Card>
                  <CardHeader title="Kiểm toán gần đây" subtitle="Bất biến · có người thực hiện, đối tượng, kết quả, IP" icon={History} />
                  <div className="overflow-x-auto px-5 pb-4">
                    <table className="table-base">
                      <thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>Kết quả</th></tr></thead>
                      <tbody>
                        {mineApprovals.slice(0, 6).map((a) => (
                          <tr key={a.id}>
                            <td className="text-[0.66rem] text-muted">{fmtDateTime(a.at)}</td>
                            <td className="text-[0.68rem]">{a.actor}</td>
                            <td className="text-ink-2">{actionLabel(a.action)}</td>
                            <td className="font-mono text-[0.64rem] text-muted">{a.object}</td>
                            <td><ToneChip label={resultLabel(a.result)} tone={a.result === "OK" ? "ok" : "warn"} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </>
          ) : (
            <Card>
              <EmptyState icon={BadgeCheck} title="Chọn một hồ sơ" desc="Bấm vào hàng chờ bên trái để xem bằng chứng, tác động, chuỗi phê duyệt và quyết định." />
            </Card>
          )}
        </div>
      </div>

      {/* reject modal */}
      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Từ chối hồ sơ"
        subtitle={selected ? `${selected.code} · ${selected.action}` : undefined}
        footer={
          <>
            <button className="btn" onClick={() => setRejectOpen(false)}>Hủy</button>
            <button className="btn btn-danger" disabled={note.trim().length < 5} onClick={() => decide("REJECTED", note)}>
              <Ban size={13} /> Xác nhận từ chối
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-2">
          Từ chối sẽ dừng quy trình và lưu lý do vào nhật ký kiểm toán. Người đề xuất nhận thông báo kèm lý do.
        </p>
        <label className="mt-3 mb-1 block text-xs font-medium text-muted">Lý do từ chối (bắt buộc, tối thiểu 5 ký tự)</label>
        <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: thiếu xác nhận của khách, bằng chứng chưa đủ…" />
      </Modal>

      {/* need info modal */}
      <Modal
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        title="Yêu cầu bổ sung"
        subtitle={selected ? `${selected.code} · ${selected.action}` : undefined}
        footer={
          <>
            <button className="btn" onClick={() => setInfoOpen(false)}>Hủy</button>
            <button className="btn btn-primary" disabled={note.trim().length < 5} onClick={() => decide("NEED_INFO", note)}>
              <MessageSquareWarning size={13} /> Gửi yêu cầu
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-2">
          Quy trình chuyển sang <strong>WAITING_DATA</strong>. Hồ sơ không bị từ chối và có thể quay lại hàng chờ sau khi bổ sung.
        </p>
        <label className="mt-3 mb-1 block text-xs font-medium text-muted">Cần bổ sung gì? (bắt buộc)</label>
        <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nêu rõ tài liệu hoặc dữ liệu cần bổ sung…" />
      </Modal>
    </div>
  );
}
