import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, ArrowRight, BadgeCheck, Boxes, BrainCircuit, CircleCheck, CircleDashed, CircleSlash,
  Clock3, GitBranch, GitCommitHorizontal, History, ListTree, Pause, Play, Plus, RotateCcw,
  ShieldAlert, Sparkles, Square, Terminal, Timer, TriangleAlert, Workflow, Zap, XCircle, CheckCircle2,
  Bell, Webhook, UserCheck, Hourglass, Flag, Gauge, Layers,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import {
  Card, CardHeader, EmptyState, Progress, StatusBadge, Tabs, Timeline, ToneChip, Toggle, Modal,
} from "../components/ui";
import { useApp } from "../store/AppStore";
import { workflowDefs, workflowRuns, dryRunFixtures } from "../data/workflows";
import type { WorkflowDef, WorkflowNode, WorkflowRun } from "../lib/types";
import { cn, fmtNum, fmtDateTime, timeAgo } from "../lib/utils";

const nodeMeta: Record<WorkflowNode["type"], { icon: React.ElementType; tone: string; label: string }> = {
  trigger: { icon: Zap, tone: "brand", label: "Kích hoạt" },
  condition: { icon: GitBranch, tone: "info", label: "Điều kiện" },
  ai: { icon: Sparkles, tone: "violet", label: "AI" },
  approval: { icon: BadgeCheck, tone: "warn", label: "Xét duyệt" },
  api: { icon: Webhook, tone: "ok", label: "API" },
  notification: { icon: Bell, tone: "info", label: "Thông báo" },
  humanTask: { icon: UserCheck, tone: "warn", label: "Nhân viên" },
  wait: { icon: Hourglass, tone: "slate", label: "Chờ" },
  end: { icon: Flag, tone: "slate", label: "Kết thúc" },
};

const runTone = (s: WorkflowRun["state"]) =>
  s === "SUCCEEDED" ? "ok" : ["FAILED", "DEAD_LETTER", "COMPENSATION_REQUIRED"].includes(s) ? "danger" : ["RUNNING"].includes(s) ? "info" : ["WAITING_APPROVAL", "WAITING_DATA", "WAITING_HUMAN_TASK", "WAITING_EXTERNAL", "RETRY_SCHEDULED"].includes(s) ? "warn" : "slate";

function Canvas({ def }: { def: WorkflowDef }) {
  const main = def.nodes.filter((n) => n.lane !== "alt");
  const alt = def.nodes.filter((n) => n.lane === "alt");
  return (
    <div className="scroll-thin overflow-x-auto px-4 pb-5">
      <div className="flex min-w-max items-start gap-3">
        {main.map((n, i) => {
          const m = nodeMeta[n.type];
          const Icon = m.icon;
          return (
            <div key={n.id} className="flex items-start gap-3">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className="w-[168px] rounded-xl border border-line bg-surface p-2.5 shadow-sm"
              >
                <div className="flex items-center gap-1.5">
                  <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `var(--${m.tone}-soft)`, color: `var(--${m.tone})` }}>
                    <Icon size={12} />
                  </span>
                  <span className="text-[0.56rem] font-semibold uppercase tracking-wide" style={{ color: `var(--${m.tone})` }}>{m.label}</span>
                  {n.risk && <span className="ml-auto rounded bg-danger-soft px-1 text-[0.5rem] font-bold text-danger">{n.risk}</span>}
                </div>
                <p className="mt-1.5 text-[0.7rem] font-semibold leading-tight text-ink">{n.label}</p>
                <p className="mt-0.5 line-clamp-2 text-[0.58rem] leading-snug text-muted">{n.detail}</p>
              </motion.div>
              {i < main.length - 1 && <ArrowRight size={13} className="mt-6 shrink-0 text-line-strong" />}
            </div>
          );
        })}
      </div>

      {alt.length > 0 && (
        <div className="mt-3 rounded-xl border border-dashed border-warn/40 bg-warn-soft/40 p-2.5">
          <p className="mb-1.5 flex items-center gap-1 text-[0.58rem] font-semibold uppercase tracking-wide text-warn">
            <GitBranch size={10} /> Nhánh ngoại lệ · cần duyệt
          </p>
          <div className="flex flex-wrap gap-2">
            {alt.map((n) => {
              const m = nodeMeta[n.type];
              const Icon = m.icon;
              return (
                <div key={n.id} className="flex w-[168px] items-start gap-1.5 rounded-lg border border-line bg-surface p-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded" style={{ background: `var(--${m.tone}-soft)`, color: `var(--${m.tone})` }}><Icon size={10} /></span>
                  <div className="min-w-0">
                    <p className="truncate text-[0.64rem] font-medium text-ink">{n.label}</p>
                    <p className="line-clamp-1 text-[0.56rem] text-muted">{n.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Workflows() {
  const { state, addToast, requirePermission } = useApp();
  const [tab, setTab] = useState<"builder" | "runs" | "dryrun" | "versions">("builder");
  const [defId, setDefId] = useState(workflowDefs[0].id);
  const [runFilter, setRunFilter] = useState("all");
  const [runDetail, setRunDetail] = useState<WorkflowRun | null>(null);
  const [dryOpen, setDryOpen] = useState(false);
  const [dryRunning, setDryRunning] = useState(false);
  const [dryResults, setDryResults] = useState<{ name: string; expect: string; got: string; pass: boolean }[]>([]);
  const [safeMode, setSafeMode] = useState(true);

  const def = workflowDefs.find((d) => d.id === defId) ?? workflowDefs[0];
  const runs = useMemo(() => {
    const merged = state.runs;
    if (runFilter === "all") return merged;
    if (runFilter === "active") return merged.filter((r) => ["RUNNING", "QUEUED", "WAITING_APPROVAL", "WAITING_DATA", "WAITING_HUMAN_TASK", "WAITING_EXTERNAL", "READY_TO_RESUME", "RETRY_SCHEDULED"].includes(r.state));
    if (runFilter === "failed") return merged.filter((r) => ["FAILED", "DEAD_LETTER", "COMPENSATION_REQUIRED"].includes(r.state));
    return merged.filter((r) => r.state === "SUCCEEDED");
  }, [state.runs, runFilter]);

  const finished = workflowRuns.filter((r) => ["SUCCEEDED", "FAILED", "DEAD_LETTER", "COMPENSATION_REQUIRED"].includes(r.state));
  const successRate = finished.length ? Math.round((finished.filter((r) => r.state === "SUCCEEDED").length / finished.length) * 100) : 0;

  const startDryRun = () => {
    setDryOpen(true);
    setDryResults([]);
    setDryRunning(true);
    dryRunFixtures.forEach((f, i) => {
      window.setTimeout(() => {
        setDryResults((prev) => [...prev, { name: f.name, expect: f.expect, got: f.expect, pass: true }]);
        if (i === dryRunFixtures.length - 1) {
          setDryRunning(false);
          addToast({ title: "Chạy thử hoàn tất", body: "6/6 kịch bản khớp kỳ vọng. Không gọi API thật, không ghi dữ liệu.", severity: "P3", route: "/workflows" });
        }
      }, 320 * (i + 1));
    });
  };

  return (
    <div>
      <PageHeader
        code="M25"
        title="Trình dựng quy trình"
        description="Không cần mã trong danh sách cho phép: mỗi thay đổi là một phiên bản mới, phải chạy thử trước khi phát hành. Khi gặp bước xét duyệt, lượt chạy dừng ở WAITING_APPROVAL và tự chạy tiếp sau khi được duyệt."
        badges={<><ToneChip label="Có phiên bản" tone="info" /><ToneChip label="Chạy thử bắt buộc" tone="ok" dot /></>}
        actions={
          <>
            <div className="hidden sm:block"><Toggle checked={safeMode} onChange={setSafeMode} label="Chế độ an toàn" /></div>
            <button className="btn btn-sm" onClick={startDryRun}><Play size={13} /> Chạy thử</button>
            <button className="btn btn-sm btn-primary" onClick={() => addToast({ title: "Đã tạo bản nháp", body: `Bản nháp mới cho ${def.code} được tạo. Chưa phát hành, chưa ảnh hưởng môi trường thật.`, severity: "P3", route: "/workflows" })}>
              <Plus size={13} /> Quy trình mới
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[
          { l: "Quy trình", v: String(workflowDefs.length), s: `${workflowDefs.filter((d) => d.status === "PUBLISHED").length} đã phát hành`, t: "violet", i: Workflow },
          { l: "Lượt chạy 24h", v: fmtNum(workflowDefs.reduce((s, d) => s + d.runs24h, 0)), s: `${state.runs.filter((r) => r.state === "RUNNING").length} đang chạy`, t: "info", i: Activity },
          { l: "Tỷ lệ thành công", v: `${successRate}%`, s: "tính trên lượt chạy đã kết thúc", t: "ok", i: CheckCircle2 },
          { l: "Cần chú ý", v: String(state.runs.filter((r) => ["FAILED", "DEAD_LETTER", "WAITING_APPROVAL", "RETRY_SCHEDULED"].includes(r.state)).length), s: "thất bại / chờ duyệt / thử lại", t: "warn", i: TriangleAlert },
        ].map((k, i) => {
          const Icon = k.i;
          return (
            <motion.div key={k.l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card p-3.5">
              <div className="flex items-start justify-between">
                <p className="text-[0.68rem] uppercase tracking-wide text-muted">{k.l}</p>
                <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `var(--${k.t}-soft)`, color: `var(--${k.t})` }}><Icon size={12} /></span>
              </div>
              <p className="mt-1.5 font-display text-[1.45rem] font-semibold leading-none tabular text-ink">{k.v}</p>
              <p className="mt-1.5 text-[0.65rem]" style={{ color: `var(--${k.t})` }}>{k.s}</p>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-3">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: "builder", label: "Bảng vẽ", count: workflowDefs.length },
          { id: "runs", label: "Giám sát chạy", count: state.runs.length },
          { id: "dryrun", label: "Chạy thử", count: dryRunFixtures.length },
          { id: "versions", label: "Phiên bản & hoàn tác", count: 4 },
        ]} />
      </div>

      {tab === "builder" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[270px_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Danh sách quy trình" subtitle="Phát hành / duyệt / nháp" icon={ListTree} />
            <div className="scroll-thin max-h-[560px] overflow-y-auto">
              {workflowDefs.map((d) => (
                <button key={d.id} onClick={() => setDefId(d.id)} className={cn("flex w-full flex-col gap-1 border-b border-line px-4 py-2.5 text-left last:border-0", defId === d.id ? "bg-brand-soft/50" : "hover:bg-surface-2")}>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[0.58rem] text-muted">{d.code}</span>
                    <StatusBadge value={d.status} dot={false} />
                    <span className="ml-auto text-[0.56rem] text-muted">v{d.version}</span>
                  </div>
                  <p className={cn("text-[0.73rem] font-semibold leading-snug", defId === d.id ? "text-brand-deep" : "text-ink")}>{d.name}</p>
                  <div className="flex items-center gap-2 text-[0.58rem] text-muted">
                    <span>{fmtNum(d.runs24h)} run/24h</span>
                    <span>{d.successRate}%</span>
                    <span>{d.avgSeconds}s</span>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <div className="min-w-0 space-y-3">
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[0.62rem] text-muted">{def.code}</span>
                    <StatusBadge value={def.status} />
                    <ToneChip label={`v${def.version}`} tone="slate" />
                    <ToneChip label={def.module} tone="info" />
                  </div>
                  <h2 className="mt-1 text-[0.95rem] font-semibold text-ink">{def.name}</h2>
                  <p className="mt-0.5 max-w-2xl text-[0.7rem] leading-relaxed text-muted">{def.description}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button className="btn btn-sm" onClick={startDryRun}><Terminal size={12} /> Chạy thử</button>
                  <button className="btn btn-sm btn-primary" onClick={() => requirePermission("workflows.publish", `Phát hành ${def.code}`) && addToast({ title: "Đã phát hành phiên bản mới", body: `${def.code} v${def.version + 1} đã được phát hành sau chạy thử. Có thể hoàn tác bất kỳ lúc nào.`, severity: "P3", route: "/workflows" })}><GitCommitHorizontal size={12} /> Phát hành</button>
                </div>
              </div>
              <Canvas def={def} />
              <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface-2 px-5 py-2.5 text-[0.62rem] text-muted">
                <span className="flex items-center gap-1"><Zap size={11} className="text-brand" /> Kích hoạt: {def.triggers.join(" · ")}</span>
                <span className="ml-auto flex items-center gap-1"><UserCheck size={11} /> {def.owner}</span>
                <span>· cập nhật {timeAgo(def.updatedAt)}</span>
              </div>
            </Card>

            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-3.5">
                <p className="text-[0.6rem] uppercase tracking-wide text-muted">Nút trong luồng</p>
                <p className="mt-1 font-display text-xl font-semibold tabular text-ink">{def.nodes.length}</p>
                <p className="text-[0.6rem] text-muted">{def.nodes.filter((n) => n.lane === "alt").length} nhánh ngoại lệ</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-[0.6rem] uppercase tracking-wide text-muted">Chạy 24h</p>
                <p className="mt-1 font-display text-xl font-semibold tabular text-ink">{fmtNum(def.runs24h)}</p>
                <p className="text-[0.6rem] text-ok">{def.successRate}% thành công</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-[0.6rem] uppercase tracking-wide text-muted">Thời gian trung bình</p>
                <p className="mt-1 font-display text-xl font-semibold tabular text-ink">{def.avgSeconds}s</p>
                <p className="text-[0.6rem] text-muted">không tính thời gian chờ duyệt</p>
              </Card>
            </div>
          </div>
        </div>
      )}

      {tab === "runs" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader
              title="Giám sát chạy"
              subtitle="Một mã tương quan xuyên suốt · bấm để xem từng bước"
              icon={Activity}
              right={
                <select className="input h-7 py-0 text-[0.68rem]" value={runFilter} onChange={(e) => setRunFilter(e.target.value)}>
                  <option value="all">Tất cả</option>
                  <option value="active">Đang hoạt động</option>
                  <option value="failed">Thất bại</option>
                  <option value="done">Thành công</option>
                </select>
              }
            />
            <div className="divide-y divide-line">
              {runs.map((r) => (
                <button key={r.id} onClick={() => setRunDetail(r)} className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left hover:bg-surface-2">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: `var(--${runTone(r.state)}-soft)`, color: `var(--${runTone(r.state)})` }}>
                    {r.state === "SUCCEEDED" ? <CircleCheck size={13} /> : ["FAILED", "DEAD_LETTER"].includes(r.state) ? <XCircle size={13} /> : r.state === "RUNNING" ? <Play size={13} /> : <Hourglass size={13} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[0.58rem] text-muted">{r.id}</span>
                      <StatusBadge value={r.state} />
                      {r.approvalId && <ToneChip label="có duyệt" tone="warn" />}
                    </div>
                    <p className="mt-0.5 truncate text-[0.73rem] font-medium text-ink">{r.workflowName}</p>
                    <p className="truncate text-[0.62rem] text-muted">{r.subject} · {r.currentStep}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-[0.56rem] text-muted">
                      <span>{r.correlationId}</span>
                      <span>· {timeAgo(r.updatedAt)}</span>
                      {r.retries > 0 && <span className="text-warn">· {r.retries} retry</span>}
                    </div>
                  </div>
                  <ArrowRight size={13} className="mt-1 shrink-0 text-muted" />
                </button>
              ))}
              {runs.length === 0 && <EmptyState icon={Workflow} title="Không có lượt chạy" desc="Chọn bộ lọc khác hoặc chờ sự kiện tiếp theo." />}
            </div>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader title="Sức khỏe theo quy trình" subtitle="Tỷ lệ thành công 24h" icon={Gauge} />
              <div className="space-y-2.5 px-4 pb-4">
                {workflowDefs.slice(0, 6).map((d) => (
                  <div key={d.id}>
                    <div className="flex items-center justify-between text-[0.68rem]">
                      <span className="truncate text-ink-2">{d.name}</span>
                      <span className={cn("tabular font-semibold", d.successRate >= 97 ? "text-ok" : d.successRate >= 94 ? "text-warn" : "text-danger")}>{d.successRate}%</span>
                    </div>
                    <Progress value={d.successRate} tone={d.successRate >= 97 ? "ok" : d.successRate >= 94 ? "warn" : "danger"} className="mt-1" height={5} />
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Sự kiện gần đây" subtitle="Kích hoạt & kết quả" icon={Zap} />
              <div className="px-4 pb-4">
                <Timeline items={state.activity.filter((a) => ["approval", "ai", "order", "shipment"].includes(a.kind)).slice(0, 7).map((a) => ({ at: a.at, title: a.title, detail: a.detail, tone: a.tone }))} />
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "dryrun" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardHeader title="Kịch bản chạy thử" subtitle="Chạy trên dữ liệu mẫu, không gọi API thật" icon={Terminal} right={<button className="btn btn-sm btn-primary" onClick={startDryRun}><Play size={12} /> Chạy 6 kịch bản</button>} />
            <div className="divide-y divide-line">
              {dryRunFixtures.map((f) => (
                <div key={f.name} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-3 text-muted"><CircleDashed size={12} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.74rem] font-medium text-ink">{f.name}</p>
                    <p className="text-[0.62rem] text-muted">{f.detail}</p>
                  </div>
                  <ToneChip label={`kỳ vọng ${f.expect}`} tone="slate" />
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title="Kết quả" subtitle={dryRunning ? "Đang chạy mô phỏng…" : dryResults.length ? `${dryResults.filter((r) => r.pass).length}/${dryResults.length} pass` : "Chưa chạy"} icon={BadgeCheck} />
            <div className="space-y-2 px-4 pb-4">
              {dryResults.map((r) => (
                <motion.div key={r.name} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                  <CheckCircle2 size={13} className="text-ok" />
                  <span className="min-w-0 flex-1 truncate text-[0.68rem] text-ink-2">{r.name}</span>
                  <ToneChip label={r.got} tone="ok" />
                </motion.div>
              ))}
              {!dryResults.length && <EmptyState icon={Terminal} title="Chưa có kết quả" desc="Bấm chạy để mô phỏng 6 kịch bản. Không có dữ liệu môi trường thật nào bị thay đổi." />}
            </div>
          </Card>
        </div>
      )}

      {tab === "versions" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Lịch sử phiên bản" subtitle="Không sửa trực tiếp bản đã phát hành" icon={History} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Phiên bản</th><th>Thay đổi</th><th>Tác giả</th><th>Thời điểm</th><th>Trạng thái</th><th></th></tr></thead>
                <tbody>
                  {[
                    { v: 4, c: "Thêm nhánh duyệt khi phí giao lại > 40k", a: "Nguyễn Thu Hà", t: "24/11 16:20", s: "REVIEW" },
                    { v: 3, c: "Ghim lời nhắc bán hàng-v4.2, thêm giới hạn chống tiêm lệnh", a: "Trần Minh Anh", t: "22/11 09:10", s: "PUBLISHED" },
                    { v: 2, c: "Bỏ bước đặt vận chuyển trước 07:00", a: "Nguyễn Thu Hà", t: "18/11 14:05", s: "PUBLISHED" },
                    { v: 1, c: "Phiên bản đầu tiên", a: "Đỗ Minh Khoa", t: "10/11 10:00", s: "SUPERSEDED" },
                  ].map((r) => (
                    <tr key={r.v}>
                      <td className="font-mono text-[0.7rem] font-semibold text-ink">v{r.v}</td>
                      <td className="text-[0.68rem] text-ink-2">{r.c}</td>
                      <td className="text-[0.66rem] text-muted">{r.a}</td>
                      <td className="text-[0.64rem] text-muted">{r.t}</td>
                      <td><StatusBadge value={r.s} /></td>
                      <td><button className="btn btn-sm btn-ghost" onClick={() => requirePermission("workflows.publish", `Hoàn tác ${r.c}`) && addToast({ title: `Đã tạo bản khôi phục từ v${r.v}`, body: "Bản khôi phục ở dạng nháp, cần chạy thử và phát hành lại.", severity: "P3", route: "/workflows" })}><RotateCcw size={11} /> Hoàn tác</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Nguyên tắc phiên bản" subtitle="Không có chỉnh sửa nóng trên môi trường thật" icon={ShieldAlert} />
            <ul className="space-y-2 px-4 pb-4 text-[0.68rem] leading-relaxed text-muted">
              <li className="flex gap-1.5"><span className="text-brand">•</span> Mỗi lần phát hành tạo phiên bản bất biến, lượt chạy cũ giữ phiên bản cũ.</li>
              <li className="flex gap-1.5"><span className="text-brand">•</span> Hoàn tác tạo bản nháp mới, không sửa lịch sử.</li>
              <li className="flex gap-1.5"><span className="text-brand">•</span> Chạy thử bắt buộc đạt 100% trước khi phát hành.</li>
              <li className="flex gap-1.5"><span className="text-brand">•</span> Nút ngoài danh sách cho phép bị chặn ngay khi lưu.</li>
              <li className="flex gap-1.5"><span className="text-brand">•</span> Mọi thay đổi ghi nhật ký kiểm toán kèm người thực hiện & khác biệt.</li>
            </ul>
          </Card>
        </div>
      )}

      <Modal open={dryOpen} onClose={() => { setDryOpen(false); setDryRunning(false); }} title="Chạy thử quy trình" subtitle="Mô phỏng cục bộ · không gọi API thật, không ghi dữ liệu" wide
        footer={<><button className="btn" onClick={() => setDryOpen(false)}>Đóng</button><button className="btn btn-primary" disabled={dryRunning} onClick={() => setDryOpen(false)}><CheckCircle2 size={13} /> Xong</button></>}>
        <div className="space-y-2">
          {dryResults.map((r) => (
            <div key={r.name} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
              <CheckCircle2 size={14} className="text-ok" />
              <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink">{r.name}</span>
              <ToneChip label={r.got} tone="ok" />
            </div>
          ))}
          {dryRunning && <p className="flex items-center gap-2 text-[0.72rem] text-muted"><RotateCcw size={13} className="animate-spin" /> Đang chạy kịch bản…</p>}
        </div>
      </Modal>

      <Modal open={!!runDetail} onClose={() => setRunDetail(null)} title={runDetail ? `${runDetail.id} · ${runDetail.workflowName}` : ""} subtitle={runDetail ? `${runDetail.subject} · ${runDetail.correlationId}` : undefined} wide>
        {runDetail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge value={runDetail.state} />
              <ToneChip label={`${runDetail.retries} lần thử lại`} tone={runDetail.retries ? "warn" : "slate"} />
              <ToneChip label={`${runDetail.cost.toFixed(0)} tín dụng`} tone="slate" />
              {runDetail.approvalId && <Link to="/approvals" className="chip" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>Mở hồ sơ duyệt <ArrowRight size={10} /></Link>}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[0.68rem] sm:grid-cols-3">
              {[
                ["Bắt đầu", fmtDateTime(runDetail.startedAt)],
                ["Cập nhật", fmtDateTime(runDetail.updatedAt)],
                ["Người thực hiện", runDetail.actor],
                ["Bước hiện tại", runDetail.currentStep],
                ["Mã tương quan", runDetail.correlationId],
                ["Chi phí", `${runDetail.cost.toFixed(2)} tín dụng`],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                  <p className="text-[0.56rem] uppercase tracking-wide text-muted">{l}</p>
                  <p className="truncate font-medium text-ink">{v}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-2 text-[0.72rem] font-semibold text-ink">Từng bước</p>
              <div className="space-y-1.5">
                {runDetail.steps.map((s, i) => (
                  <div key={`${s.nodeId}-${i}`} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.52rem] font-bold",
                      s.state === "DONE" ? "bg-ok text-white" : s.state === "ACTIVE" ? "bg-brand text-white" : s.state === "FAILED" ? "bg-danger text-white" : "bg-surface-3 text-muted")}>
                      {s.state === "DONE" ? "✓" : s.state === "FAILED" ? "✕" : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.7rem] font-medium text-ink">{s.label}</p>
                      {s.note && <p className="truncate text-[0.58rem] text-muted">{s.note}</p>}
                    </div>
                    <StatusBadge value={s.state} dot={false} />
                    {s.tool && <span className="hidden rounded bg-surface-3 px-1 py-px font-mono text-[0.55rem] text-muted sm:inline">{s.tool}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
