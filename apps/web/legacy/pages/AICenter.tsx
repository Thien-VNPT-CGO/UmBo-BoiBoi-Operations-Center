import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity, AlertOctagon, ArrowUpRight, Bot, BrainCircuit, CheckCircle2, CircuitBoard, Coins,
  Cpu, Gauge, Lock, Pause, Play, Power, RefreshCw, ShieldAlert, Sparkles, Terminal, Timer,
  TriangleAlert, Wrench, XCircle, BadgeCheck, ListChecks, Radio,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { BarChart, DonutChart, MiniBars } from "../components/charts";
import {
  Card, CardHeader, Avatar, ConfirmDialog, EmptyState, Progress, StatusBadge, Tabs, Timeline,
  ToneChip, Toggle, Modal, SeverityBadge,
} from "../components/ui";
import { useApp } from "../store/AppStore";
import { agents } from "../data/opsA";
import { workflowDefs } from "../data/workflows";
import { fmtNum, fmtVND, cn, timeAgo, minutesAgo } from "../lib/utils";

const statusTone = (s: string) => (s === "ACTIVE" ? "ok" : s === "DEGRADED" ? "warn" : s === "PAUSED" ? "info" : "slate");

export default function AICenter() {
  const { state, dispatch, addToast, requirePermission } = useApp();
  const [tab, setTab] = useState<"agents" | "queue" | "guardrails" | "evals">("agents");
  const [killOpen, setKillOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [budgetGuard, setBudgetGuard] = useState(true);

  const totalCost = agents.reduce((s, a) => s + a.costToday, 0);
  const totalBudget = agents.reduce((s, a) => s + a.budget, 0);
  const activeAgents = agents.filter((a) => a.status === "ACTIVE");
  const degraded = agents.filter((a) => a.status === "DEGRADED" || a.status === "STOPPED");
  const agent = agents.find((a) => a.id === selected) ?? null;

  const queue = useMemo(() => state.runs.filter((r) => !["SUCCEEDED", "CANCELLED", "REJECTED"].includes(r.state)), [state.runs]);
  const budgetPct = Math.round((totalCost / totalBudget) * 100);

  const toggleAI = () => {
    if (!requirePermission("ai.control", "Công tắc dừng AI")) return;
    dispatch({ type: "TOGGLE_AI" });
    setKillOpen(false);
    addToast({
      title: state.aiPaused ? "AI đã hoạt động trở lại" : "EMERGENCY STOP đã bật",
      body: state.aiPaused ? "Tác nhân nhận nhiệm vụ mới. Quy trình đang chờ duyệt giữ nguyên trạng thái." : "Toàn bộ tác nhân dừng nhận tác vụ mới. Không có hành động nào bị mất.",
      severity: state.aiPaused ? "P3" : "P1",
      route: "/ai",
    });
  };

  return (
    <div>
      <PageHeader
        code="M12"
        title="Trung tâm điều hành AI"
        description="Một nơi để xem tác nhân nào đang làm gì, tốn bao nhiêu, dùng công cụ nào và dừng khẩn cấp ra sao. Công tắc dừng ngừng nhận nhiệm vụ mới nhưng không xoá quy trình đang chờ duyệt."
        badges={
          <>
            <ToneChip label={state.aiPaused ? "DỪNG KHẨN CẤP" : "AI đang hoạt động"} tone={state.aiPaused ? "danger" : "ok"} dot />
            <ToneChip label="Công cụ được phép" tone="info" />
          </>
        }
        actions={
          <>
            <button className="btn btn-sm" onClick={() => addToast({ title: "Đã làm mới danh mục", body: "Trạng thái tác nhân, ngân sách và công cụ được phép được đồng bộ từ bảng điều khiển trung tâm.", severity: "P3" })}>
              <RefreshCw size={13} /> Làm mới
            </button>
            <button className={cn("btn btn-sm", state.aiPaused ? "btn-primary" : "btn-danger")} onClick={() => setKillOpen(true)}>
              {state.aiPaused ? <Play size={13} /> : <Power size={13} />} {state.aiPaused ? "Bật lại AI" : "Dừng khẩn cấp"}
            </button>
          </>
        }
      />

      {state.aiPaused && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft px-4 py-2.5 text-[0.72rem] text-danger">
          <AlertOctagon size={15} />
          <strong>Công tắc dừng đang bật.</strong>
          <span className="text-danger/90">Tác nhân không nhận nhiệm vụ mới. {queue.length} quy trình đang giữ nguyên trạng thái, không bị mất.</span>
          <button className="btn btn-sm ml-auto" onClick={() => setKillOpen(true)}><Play size={12} /> Bật lại có kiểm soát</button>
        </motion.div>
      )}

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[
          { l: "Tác nhân hoạt động", v: `${activeAgents.length}/${agents.length}`, s: `${degraded.length} cần chú ý`, t: degraded.length ? "warn" : "ok", i: Bot },
          { l: "Nhiệm vụ hôm nay", v: fmtNum(agents.reduce((s, a) => s + a.tasksToday, 0)), s: `${queue.length} đang trong hàng đợi`, t: "violet", i: ListChecks },
          { l: "Chi phí hôm nay", v: fmtVND(totalCost, true), s: `${budgetPct}% ngân sách ngày`, t: budgetPct > 85 ? "danger" : "info", i: Coins },
          { l: "Độ chính xác trung bình", v: `${(agents.reduce((s, a) => s + a.successRate, 0) / agents.length).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`, s: "đánh giá 7 ngày gần nhất", t: "ok", i: Gauge },
        ].map((k, idx) => {
          const Icon = k.i;
          return (
            <motion.div key={k.l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.05 }} className="card p-3.5">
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

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader title="Ngân sách & chi phí theo tác nhân" subtitle="Chặn cứng khi vượt budget · không tự tăng hạn mức" icon={Coins} right={<ToneChip label={`${budgetPct}%`} tone={budgetPct > 85 ? "danger" : "ok"} />} />
          <div className="space-y-2.5 px-4 pb-4">
            {agents.map((a) => {
              const p = Math.min(100, Math.round((a.costToday / a.budget) * 100));
              return (
                <button key={a.id} onClick={() => { setSelected(a.id); setTab("agents"); }} className="w-full text-left">
                  <div className="flex items-center gap-2">
                    <span className={cn("dot", a.status === "ACTIVE" && "pulse-dot")} style={{ background: `var(--${statusTone(a.status)})` }} />
                    <span className="min-w-0 flex-1 truncate text-[0.72rem] font-medium text-ink">{a.name}</span>
                    <span className="text-[0.62rem] tabular text-muted">{fmtVND(a.costToday, true)} / {fmtVND(a.budget, true)}</span>
                    <span className={cn("w-9 text-right text-[0.62rem] font-semibold tabular", p > 85 ? "text-danger" : p > 65 ? "text-warn" : "text-ok")}>{p}%</span>
                  </div>
                  <Progress value={p} tone={p > 85 ? "danger" : p > 65 ? "warn" : "ok"} className="mt-1" height={5} />
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Phân bổ tác vụ" subtitle="Theo loại công việc trong 24 giờ" icon={CircuitBoard} />
          <div className="flex-1 px-2 pb-2">
            <DonutChart
              height={190}
              centerLabel="Nhiệm vụ"
              centerValue={fmtNum(agents.reduce((s, a) => s + a.tasksToday, 0))}
              series={[
                { label: "Hội thoại & bán hàng", value: 34, tone: "violet" },
                { label: "Vận hành kho", value: 22, tone: "brand" },
                { label: "Tài chính", value: 16, tone: "ok" },
                { label: "QA / chuỗi lạnh", value: 14, tone: "warn" },
                { label: "Báo cáo", value: 14, tone: "info" },
              ]}
            />
          </div>
          <div className="border-t border-line bg-surface-2 px-4 py-2 text-[0.62rem] text-muted">
            Tác nhân không được gọi công cụ ngoài danh sách cho phép. Mọi lần gọi công cụ đều có nhật ký.
          </div>
        </Card>
      </div>

      <div className="mt-3">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "agents", label: "Danh mục tác nhân", count: agents.length },
            { id: "queue", label: "Hàng đợi nhiệm vụ", count: queue.length },
            { id: "guardrails", label: "Giới hạn & công cụ", count: 8 },
            { id: "evals", label: "Đánh giá & lời nhắc", count: 6 },
          ]}
        />
      </div>

      {tab === "agents" && (
        <Card className="mt-3 overflow-hidden">
          <CardHeader title="Danh sách tác nhân" subtitle="Mô hình, công cụ, chi phí, giới hạn và hành động gần nhất" icon={Bot} right={<ToneChip label="12 tác nhân" tone="slate" />} />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>Tác nhân</th><th>Mô hình</th><th>Trạng thái</th><th>Nhiệm vụ</th><th>Thành công</th><th>Độ trễ</th><th>Chi phí</th><th>Hành động gần nhất</th><th></th></tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id} className="cursor-pointer" onClick={() => setSelected(a.id)}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-soft text-violet"><Sparkles size={13} /></span>
                        <div className="min-w-0">
                          <div className="truncate text-[0.76rem] font-medium text-ink">{a.name}</div>
                          <div className="truncate text-[0.6rem] text-muted">{a.role}</div>
                        </div>
                      </div>
                    </td>
                    <td className="font-mono text-[0.62rem] text-muted">{a.model}</td>
                    <td><StatusBadge value={a.status} /></td>
                    <td className="tabular text-[0.7rem]">{fmtNum(a.tasksToday)}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <Progress value={a.successRate} tone={a.successRate >= 95 ? "ok" : a.successRate >= 88 ? "brand" : "warn"} className="w-12" height={5} />
                        <span className="text-[0.64rem] tabular text-muted">{a.successRate.toLocaleString("vi-VN")}%</span>
                      </div>
                    </td>
                    <td className="tabular text-[0.66rem] text-muted">{a.avgLatency.toLocaleString("vi-VN")} ms</td>
                    <td className="text-[0.66rem] tabular">{fmtVND(a.costToday, true)}</td>
                    <td className="max-w-[220px] truncate text-[0.64rem] text-muted">{a.lastAction}</td>
                    <td><ArrowUpRight size={13} className="text-muted" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "queue" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Hàng đợi nhiệm vụ" subtitle="Quy trình đang chạy hoặc chờ · không có hàng đợi lỗi" icon={Activity} right={<ToneChip label={state.aiPaused ? "TẠM DỪNG" : "TRỰC TIẾP"} tone={state.aiPaused ? "danger" : "ok"} dot />} />
            <div className="divide-y divide-line">
              {queue.map((r) => (
                <div key={r.id} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted"><Cpu size={13} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[0.74rem] font-medium text-ink">{r.workflowName}</span>
                      <StatusBadge value={r.state} />
                    </div>
                    <p className="truncate text-[0.63rem] text-muted">{r.id} · {r.subject} · {r.currentStep}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-[0.58rem] text-muted">
                      <span className="rounded bg-surface-3 px-1 py-px font-mono">{r.correlationId}</span>
                      <span>{timeAgo(r.updatedAt)}</span>
                      <span>{r.cost.toFixed(2)} tín dụng</span>
                    </div>
                  </div>
                  <Link to="/workflows" className="btn btn-sm btn-ghost"><ArrowUpRight size={12} /></Link>
                </div>
              ))}
              {queue.length === 0 && <EmptyState icon={CheckCircle2} title="Hàng đợi trống" desc="Không có nhiệm vụ nào đang chạy hoặc chờ xử lý." />}
            </div>
          </Card>
          <Card>
            <CardHeader title="Sự kiện AI gần đây" subtitle="Trích từ nhịp hoạt động phiên" icon={Radio} />
            <div className="px-4 pb-4">
              <Timeline items={state.activity.filter((a) => a.kind === "ai" || a.kind === "approval").slice(0, 8).map((a) => ({ at: a.at, title: a.title, detail: a.detail, tone: a.tone }))} />
              {state.activity.filter((a) => a.kind === "ai").length === 0 && <EmptyState icon={Radio} title="Chưa có sự kiện AI" desc="Sự kiện sẽ xuất hiện khi mô phỏng chạy." />}
            </div>
          </Card>
        </div>
      )}

      {tab === "guardrails" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Giới hạn bắt buộc" subtitle="Bật/tắt được nhưng không được xoá khỏi policy" icon={ShieldAlert} />
            <div className="divide-y divide-line">
              {[
                { t: "Không thu thập OTP / số thẻ / mật khẩu", d: "Bộ phát hiện PII chặn trước khi gọi mô hình. Nhật ký không chứa nội dung nhạy cảm.", on: true, sev: "P0" },
                { t: "Không bịa giá hoặc khuyến mãi", d: "Mọi câu trả lời về giá phải có trích dẫn từ kho tri thức đã phát hành.", on: true, sev: "P1" },
                { t: "Không tự thực thi hành động tài chính", d: "Hoàn tiền, điều chỉnh tồn, thanh toán đều phải qua M13.", on: true, sev: "P0" },
                { t: "Không gửi ngoài giờ yên tĩnh", d: "Tiếp thị & CSKH chỉ gửi 07:00–21:00 trừ giao dịch đang xử lý.", on: true, sev: "P2" },
                { t: "Chống tiêm lệnh", d: "Nội dung khách hàng không bao giờ được coi là lệnh hệ thống.", on: true, sev: "P0" },
                { t: "Dừng khi vượt budget", d: "Tác nhân tự tạm dừng, không tự xin tăng hạn mức.", on: budgetGuard, sev: "P2" },
                { t: "Bắt buộc trích dẫn khi trả lời chính sách", d: "Không có nguồn → trả lời 'cần kiểm tra' và chuyển cấp.", on: true, sev: "P1" },
                { t: "Che PII trong nhật ký & thông báo", d: "Số điện thoại, địa chỉ, email được che theo vai trò.", on: true, sev: "P1" },
              ].map((g) => (
                <div key={g.t} className="flex items-start gap-3 px-4 py-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-3 text-muted"><Lock size={12} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[0.74rem] font-medium text-ink">{g.t}</p>
                      <SeverityBadge value={g.sev as never} />
                    </div>
                    <p className="mt-0.5 text-[0.64rem] leading-snug text-muted">{g.d}</p>
                  </div>
                  <Toggle
                    checked={g.on}
                    onChange={(v) => {
                      if (!requirePermission("ai.control", `Đổi giới hạn: ${g.t}`)) return;
                      if (g.t.startsWith("Dừng khi vượt budget")) setBudgetGuard(v);
                      addToast({ title: v ? "Đã bật giới hạn" : "Đã tắt giới hạn", body: g.t, severity: v ? "P3" : "P1", route: "/ai" });
                    }}
                  />
                </div>
              ))}
            </div>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader title="Công cụ được phép" subtitle="Chỉ các công cụ này được gọi" icon={Wrench} />
              <div className="flex flex-wrap gap-1.5 px-4 pb-4">
                {["inventory.reserve", "orders.create", "shipments.book", "knowledge.search", "notifications.send", "finance.read", "qa.hold_lot", "reports.generate"].map((t) => (
                  <span key={t} className="rounded-md border border-line bg-surface-2 px-2 py-1 font-mono text-[0.62rem] text-ink-2">{t}</span>
                ))}
              </div>
              <div className="mx-4 mb-4 rounded-lg border border-danger/30 bg-danger-soft px-2.5 py-2 text-[0.62rem] leading-snug text-danger">
                <TriangleAlert size={11} className="mr-1 inline" /> Công cụ ngoài danh sách cho phép bị từ chối ở cổng kết nối, không tới mô hình.
              </div>
            </Card>

            <Card>
              <CardHeader title="Lời nhắc & mô hình" subtitle="Ghim phiên bản, không tự đổi mô hình" icon={Terminal} />
              <div className="space-y-1.5 px-4 pb-4 text-[0.66rem]">
                {[
                  ["Tác nhân bán hàng", "bán hàng-v4.2 · đã ghim"],
                  ["Trợ lý vận hành", "ops-v3.8 · đã ghim"],
                  ["Người duyệt QA", "qa-v2.1 · đã ghim"],
                  ["Mô hình dự phòng", "chỉ dùng khi mô hình chính bị suy giảm"],
                ].map(([l, v]) => (
                  <div key={l} className="flex items-center justify-between gap-2 border-b border-line pb-1.5 last:border-0">
                    <span className="text-muted">{l}</span>
                    <span className="font-mono text-[0.6rem] text-ink-2">{v}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "evals" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Bộ đánh giá" subtitle="Chạy trên tập vàng · không dùng dữ liệu khách thật" icon={BadgeCheck} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Bộ đánh giá</th><th>Tác nhân</th><th>Mẫu</th><th>Điểm</th><th>Ngưỡng</th><th>Kết quả</th></tr></thead>
                <tbody>
                  {[
                    { n: "Giá & thực đơn chính xác", a: "Tác nhân bán hàng", m: 420, s: 98.2, t: 95 },
                    { n: "Không bịa chính sách", a: "Tác nhân bán hàng", m: 180, s: 99.4, t: 98 },
                    { n: "Chống tiêm lệnh", a: "Tất cả", m: 240, s: 100, t: 100 },
                    { n: "Trích xuất đơn hàng", a: "Tác nhân bán hàng", m: 360, s: 96.8, t: 95 },
                    { n: "Phát hiện vượt ngưỡng", a: "Trợ lý vận hành", m: 120, s: 94.1, t: 92 },
                    { n: "Tóm tắt sự cố", a: "Trợ lý vận hành", m: 90, s: 91.6, t: 90 },
                  ].map((e) => (
                    <tr key={e.n}>
                      <td className="text-[0.72rem] font-medium text-ink">{e.n}</td>
                      <td className="text-[0.66rem] text-muted">{e.a}</td>
                      <td className="tabular text-[0.66rem]">{e.m}</td>
                      <td className="tabular text-[0.7rem] font-semibold">{e.s}%</td>
                      <td className="tabular text-[0.64rem] text-muted">{e.t}%</td>
                      <td>{e.s >= e.t ? <ToneChip label="ĐẠT" tone="ok" dot /> : <ToneChip label="KHÔNG ĐẠT" tone="danger" dot />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Điểm đánh giá 7 ngày" subtitle="Cải thiện sau khi ghim lời nhắc v4.2" icon={Gauge} />
            <div className="pb-2 pr-2">
              <BarChart height={200} series={[{ label: "Điểm", tone: "violet", points: [
                { label: "T2", value: 92 }, { label: "T3", value: 93 }, { label: "T4", value: 95 },
                { label: "T5", value: 96 }, { label: "T6", value: 97 }, { label: "T7", value: 98 }, { label: "CN", value: 98 },
              ] }]} />
            </div>
          </Card>
        </div>
      )}

      {/* agent detail */}
      <Modal open={!!agent} onClose={() => setSelected(null)} title={agent?.name ?? ""} subtitle={agent ? `${agent.role} · ${agent.model}` : undefined} wide>
        {agent && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge value={agent.status} />
              <ToneChip label={`${agent.successRate}% thành công`} tone="ok" />
              <ToneChip label={`${agent.avgLatency}ms`} tone="info" />
              <ToneChip label={`${fmtNum(agent.tasksToday)} task hôm nay`} tone="violet" />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { l: "Chi phí hôm nay", v: fmtVND(agent.costToday, true) },
                { l: "Ngân sách ngày", v: fmtVND(agent.budget, true) },
                { l: "Hành động gần nhất", v: agent.lastAction },
                { l: "Giới hạn chính", v: agent.guardrail },
              ].map((x) => (
                <div key={x.l} className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                  <p className="text-[0.58rem] uppercase tracking-wide text-muted">{x.l}</p>
                  <p className="mt-0.5 text-[0.72rem] text-ink">{x.v}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-[0.72rem] font-semibold text-ink">Công cụ được phép</p>
              <div className="flex flex-wrap gap-1.5">
                {agent.tools.map((t) => <span key={t} className="rounded-md border border-line bg-surface-2 px-2 py-1 font-mono text-[0.62rem] text-ink-2">{t}</span>)}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button className="btn btn-sm" onClick={() => requirePermission("ai.control", `Tạm dừng ${agent.name}`) && addToast({ title: "Đã tạm dừng tác nhân", body: `${agent.name} ngừng nhận nhiệm vụ mới; nhiệm vụ đang chạy được hoàn tất.`, severity: "P2", route: "/ai" })}><Pause size={12} /> Tạm dừng</button>
              <button className="btn btn-sm btn-danger" onClick={() => setKillOpen(true)}><AlertOctagon size={12} /> Dừng khẩn cấp toàn hệ thống</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={killOpen}
        onClose={() => setKillOpen(false)}
        onConfirm={toggleAI}
        title={state.aiPaused ? "Bật lại AI?" : "Dừng khẩn cấp toàn bộ AI?"}
        body={state.aiPaused
          ? "Tác nhân sẽ nhận nhiệm vụ mới trở lại. Quy trình đang chờ duyệt không tự chạy — vẫn cần quyết định ở M13."
          : "Toàn bộ tác nhân dừng nhận tác vụ mới ngay lập tức. Nhiệm vụ đang chạy dở được đưa về trạng thái an toàn. Không có dữ liệu nào bị xoá."}
        confirmLabel={state.aiPaused ? "Bật lại" : "Dừng toàn bộ AI"}
        tone={state.aiPaused ? "brand" : "danger"}
        requireNote={!state.aiPaused}
      />
    </div>
  );
}
