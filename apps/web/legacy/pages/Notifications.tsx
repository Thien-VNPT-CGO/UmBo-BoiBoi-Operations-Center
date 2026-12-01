import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight, Bell, BellRing, CheckCheck, CircleAlert, Clock3, Eye, Filter, Inbox,
  Mail, MessageCircle, Radio, Send, Settings2, ShieldCheck, Smartphone, TriangleAlert, Zap,
  ListChecks, History, WifiOff, CheckCircle2, XCircle,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import {
  Card, CardHeader, EmptyState, Progress, SeverityBadge, StatusBadge, Tabs, Timeline,
  ToneChip, Toggle,
} from "../components/ui";
import { useApp } from "../store/AppStore";
import { routingRules, notifTemplates, deliveryLog } from "../data/misc";
import { cn, timeAgo, fmtDateTime, fmtNum, channelLabel, statusMeta } from "../lib/utils";

const channelIcon: Record<string, React.ElementType> = {
  Inbox: Inbox, Telegram: Send, Zalo: MessageCircle, Email: Mail, "Web push": Smartphone, "Zalo OA": MessageCircle,
};

const deliveryTone = (s: string) => (s === "DELIVERED" ? "ok" : s === "FAILED" ? "danger" : "warn");

export default function Notifications() {
  const { state, dispatch, unread, addToast, requirePermission } = useApp();
  const [tab, setTab] = useState<"inbox" | "routing" | "templates" | "delivery">("inbox");
  const [filter, setFilter] = useState<"all" | "unread" | "p0p1" | "approval">("all");
  const [selectedId, setSelectedId] = useState<string | null>(state.notifications[0]?.id ?? null);
  const [digest, setDigest] = useState(true);
  const [quietHours, setQuietHours] = useState(true);

  const list = useMemo(() => {
    const arr = [...state.notifications].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (filter === "unread") return arr.filter((n) => !n.read);
    if (filter === "p0p1") return arr.filter((n) => n.severity === "P0" || n.severity === "P1");
    if (filter === "approval") return arr.filter((n) => n.module === "M13");
    return arr;
  }, [state.notifications, filter]);

  const selected = state.notifications.find((n) => n.id === selectedId) ?? list[0] ?? null;
  const counts = {
    p0: state.notifications.filter((n) => n.severity === "P0").length,
    p1: state.notifications.filter((n) => n.severity === "P1").length,
    failed: deliveryLog.filter((d) => d.status !== "DELIVERED").length,
  };

  return (
    <div>
      <PageHeader
        code="M07"
        title="Trung tâm thông báo"
        description="Hộp thư trong hệ thống là bản chính; Telegram, Zalo, Thư điện tử chỉ là kênh dự phòng. Mọi thông báo giữ nguyên mức độ, người phụ trách và đường dẫn về hồ sơ gốc — không gửi trùng, không mất khi kênh ngoài lỗi."
        badges={<><ToneChip label="Hộp thư là bản chính" tone="ok" dot /><ToneChip label="Dự phòng đã kiểm thử" tone="info" /></>}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => { dispatch({ type: "NOTIF_READ_ALL" }); addToast({ title: "Đã đánh dấu đã đọc", body: "Toàn bộ hộp thư được đánh dấu đã đọc. Không xoá thông báo.", severity: "P3" }); }}>
              <CheckCheck size={13} /> Đọc tất cả
            </button>
            <button className="btn btn-sm btn-primary" onClick={() => requirePermission("notifications.manage", "Gửi thử kênh") && addToast({ title: "Đã gửi thử kênh", body: "Tin thử gửi tới Telegram hộp cát. Zalo OA đang suy giảm nên dùng hộp thư.", severity: "P3" })}>
              <Send size={13} /> Gửi thử
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[
          { l: "Chưa đọc", v: String(unread), s: `${state.notifications.length} tổng trong phiên`, t: "brand", i: BellRing },
          { l: "P0 / P1", v: `${counts.p0} / ${counts.p1}`, s: "routing ngay lập tức", t: counts.p0 ? "danger" : "warn", i: TriangleAlert },
          { l: "Gửi lỗi / suy giảm", v: String(counts.failed), s: "đã dự phòng về hộp thư", t: counts.failed ? "warn" : "ok", i: WifiOff },
          { l: "Tỷ lệ gửi thành công", v: "96,4%", s: "24h · 2 kênh suy giảm", t: "ok", i: CheckCircle2 },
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
          { id: "inbox", label: "Hộp thư", count: state.notifications.length },
          { id: "routing", label: "Quy tắc định tuyến", count: routingRules.length },
          { id: "templates", label: "Mẫu tin", count: notifTemplates.length },
          { id: "delivery", label: "Nhật ký gửi", count: deliveryLog.length },
        ]} />
      </div>

      {tab === "inbox" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[360px_1fr]">
          <Card className="flex max-h-[calc(100vh-220px)] min-h-[420px] flex-col overflow-hidden">
            <div className="flex items-center gap-1 border-b border-line px-2.5 py-2">
              {([["all", "Tất cả"], ["unread", "Chưa đọc"], ["p0p1", "P0/P1"], ["approval", "Duyệt"]] as const).map(([id, label]) => (
                <button key={id} onClick={() => setFilter(id)} className={cn("flex-1 rounded-md px-1.5 py-1 text-[0.64rem] font-medium", filter === id ? "bg-brand text-white" : "text-muted hover:text-ink")}>{label}</button>
              ))}
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto">
              <AnimatePresence initial={false}>
                {list.map((n) => (
                  <motion.button
                    key={n.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                    onClick={() => { setSelectedId(n.id); if (!n.read) dispatch({ type: "NOTIF_READ", id: n.id }); }}
                    className={cn("flex w-full gap-2.5 border-b border-line px-3 py-2.5 text-left transition-colors last:border-0", selected?.id === n.id ? "bg-brand-soft/50" : "hover:bg-surface-2", !n.read && selected?.id !== n.id && "bg-brand-soft/20")}
                  >
                    <span className="mt-0.5 shrink-0"><SeverityBadge value={n.severity} /></span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("line-clamp-2 text-[0.74rem] leading-snug", n.read ? "text-ink-2" : "font-semibold text-ink")}>{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[0.64rem] leading-snug text-muted">{n.body}</p>
                      <div className="mt-1 flex items-center gap-1.5 text-[0.56rem] text-muted">
                        <span className="rounded bg-surface-3 px-1 py-px">{n.module}</span>
                        <span className="truncate">{n.owner}</span>
                        <span className="ml-auto shrink-0">{timeAgo(n.createdAt)}</span>
                        {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />}
                      </div>
                    </div>
                  </motion.button>
                ))}
              </AnimatePresence>
              {list.length === 0 && <EmptyState icon={CheckCheck} title="Không còn thông báo" desc="Không có mục nào trong nhóm này. Thông báo mới sẽ xuất hiện khi có sự kiện." />}
            </div>
          </Card>

          <div className="space-y-3">
            {selected ? (
              <>
                <Card>
                  <div className="border-b border-line px-5 py-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SeverityBadge value={selected.severity} />
                      <ToneChip label={`${selected.module}`} tone="slate" />
                      <ToneChip label={selected.owner ?? "—"} tone="info" />
                      <span className="ml-auto text-[0.6rem] text-muted">{fmtDateTime(selected.createdAt)}</span>
                    </div>
                    <h2 className="mt-2 font-display text-[1.05rem] font-semibold leading-tight text-ink">{selected.title}</h2>
                    <p className="mt-1.5 text-[0.78rem] leading-relaxed text-ink-2">{selected.body}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 px-5 py-3">
                    <Link to={selected.route} className="btn btn-sm btn-primary"><ArrowUpRight size={13} /> Mở hồ sơ gốc</Link>
                    <button className="btn btn-sm" onClick={() => { dispatch({ type: "NOTIF_READ", id: selected.id }); addToast({ title: "Đã đánh dấu đã đọc", body: selected.title, severity: "P3" }); }}><Eye size={13} /> Đánh dấu đã đọc</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => addToast({ title: "Đã chuyển cho người khác", body: `${selected.title} được chuyển kèm ngữ cảnh và lịch sử.`, severity: "P3" })}><Send size={13} /> Chuyển tiếp</button>
                    <span className="ml-auto text-[0.62rem] text-muted">route: <span className="font-mono">{selected.route}</span></span>
                  </div>
                </Card>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Card>
                    <CardHeader title="Kênh đã gửi" subtitle="Hộp thư là bản chính" icon={Radio} />
                    <div className="space-y-1.5 px-4 pb-4">
                      {(selected.channels ?? ["Inbox"]).map((c) => {
                        const Icon = channelIcon[c] ?? Bell;
                        const failed = c === "Zalo";
                        return (
                          <div key={c} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                            <Icon size={13} className="text-muted" />
                            <span className="flex-1 text-[0.68rem] text-ink-2">{channelLabel(c)}</span>
                            {failed ? <ToneChip label="Lỗi → dự phòng" tone="warn" /> : <ToneChip label="Đã gửi" tone="ok" dot />}
                          </div>
                        );
                      })}
                      <p className="pt-1 text-[0.6rem] leading-snug text-muted">Nếu kênh ngoài lỗi, hộp thư vẫn giữ nguyên. Không gửi lại gây trùng.</p>
                    </div>
                  </Card>

                  <Card>
                    <CardHeader title="Hành động đề xuất" subtitle="Từ hồ sơ gốc, không phải từ thông báo" icon={Zap} />
                    <div className="space-y-2 px-4 pb-4">
                      {[
                        { l: selected.module === "M13" ? "Mở hồ sơ duyệt" : "Mở phân hệ liên quan", r: selected.route },
                        { l: "Xem dòng thời gian đầy đủ", r: selected.route },
                        { l: "Giao cho người phụ trách", r: "/incidents" },
                      ].map((a) => (
                        <Link key={a.l} to={a.r} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-[0.7rem] text-ink-2 hover:border-brand hover:text-brand">
                          <ArrowUpRight size={12} /> {a.l}
                        </Link>
                      ))}
                      <div className="rounded-lg border border-info/30 bg-info-soft px-2.5 py-2 text-[0.62rem] leading-snug text-info">
                        <ShieldCheck size={11} className="mr-1 inline" /> Nội dung đã che PII. Không chứa OTP, số thẻ hay mật khẩu.
                      </div>
                    </div>
                  </Card>
                </div>
              </>
            ) : (
              <Card><EmptyState icon={Bell} title="Chọn thông báo" desc="Bấm vào hộp thư bên trái để xem nội dung, kênh đã gửi và hồ sơ gốc." /></Card>
            )}
          </div>
        </div>
      )}

      {tab === "routing" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader title="Định tuyến theo mức độ" subtitle="Tăng cấp theo thời gian · chống gửi trùng" icon={ListChecks} />
            <div className="divide-y divide-line">
              {routingRules.map((r) => (
                <div key={r.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[0.58rem] text-muted">{r.id}</span>
                    <span className="text-[0.74rem] font-semibold text-ink">{r.when}</span>
                  </div>
                  <p className="mt-0.5 text-[0.66rem] text-ink-2">→ {r.to}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {r.channels.map((c) => <ToneChip key={c} label={channelLabel(c)} tone={c === "Inbox" ? "ok" : "info"} />)}
                    <span className="text-[0.6rem] text-muted">· {r.delay}</span>
                    <span className="text-[0.6rem] text-warn">· chuyển cấp: {r.escalate}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <div className="space-y-3">
            <Card>
              <CardHeader title="Giờ yên tĩnh & tổng hợp" subtitle="Không đánh thức người trực vô ích" icon={Clock3} />
              <div className="space-y-2.5 px-4 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[0.72rem] font-medium text-ink">Giờ yên tĩnh 21:00–07:00</p>
                    <p className="text-[0.6rem] text-muted">P0/P1 vẫn gửi ngay, P3 gộp tổng hợp</p>
                  </div>
                  <Toggle checked={quietHours} onChange={setQuietHours} />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div>
                    <p className="text-[0.72rem] font-medium text-ink">Tổng hợp 18:00</p>
                    <p className="text-[0.6rem] text-muted">Tổng hợp P3 theo phân hệ</p>
                  </div>
                  <Toggle checked={digest} onChange={setDigest} tone="info" />
                </div>
              </div>
            </Card>
            <Card>
              <CardHeader title="Sức khỏe kênh" subtitle="Dự phòng hoạt động, không mất tin" icon={Radio} />
              <div className="space-y-2 px-4 pb-4">
                {[
                  { c: "Inbox", s: "HEALTHY", lat: 12 },
                  { c: "Telegram", s: "HEALTHY", lat: 210 },
                  { c: "Zalo OA", s: "DEGRADED", lat: 8900 },
                  { c: "Email", s: "HEALTHY", lat: 1400 },
                ].map((x) => (
                  <div key={x.c} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                    <span className="flex-1 text-[0.68rem] text-ink-2">{channelLabel(x.c)}</span>
                    <span className="text-[0.58rem] tabular text-muted">{x.lat}ms</span>
                    <StatusBadge value={x.s} />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "templates" && (
        <Card className="mt-3 overflow-hidden">
          <CardHeader title="Mẫu thông báo" subtitle="Có phiên bản · thay đổi phải qua duyệt" icon={Settings2} />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Mẫu</th><th>Kích hoạt</th><th>Kênh</th><th>Phiên bản</th><th>Trạng thái</th><th></th></tr></thead>
              <tbody>
                {notifTemplates.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="text-[0.72rem] font-medium text-ink">{t.name}</div>
                      <div className="font-mono text-[0.58rem] text-muted">{t.id}</div>
                    </td>
                    <td className="font-mono text-[0.62rem] text-muted">{t.trigger}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">{t.channels.map((c) => <ToneChip key={c} label={channelLabel(c)} tone="slate" />)}</div>
                    </td>
                    <td className="tabular text-[0.68rem]">v{t.version}</td>
                    <td><StatusBadge value={t.status} /></td>
                    <td><button className="btn btn-sm btn-ghost" onClick={() => requirePermission("notifications.manage", `Sửa mẫu ${t.name}`) && addToast({ title: "Đã mở mẫu", body: `${t.name} · chỉnh sửa tạo phiên bản mới, cần duyệt trước khi dùng.`, severity: "P3" })}><ArrowUpRight size={11} /> Sửa</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "delivery" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Nhật ký gửi" subtitle="Một dòng cho mỗi lần gửi · giữ mã nhà cung cấp" icon={History} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Mã</th><th>Kênh</th><th>Người nhận</th><th>Nội dung</th><th>Độ trễ</th><th>Trạng thái</th><th>Thời điểm</th></tr></thead>
                <tbody>
                  {deliveryLog.map((d) => {
                    const Icon = channelIcon[d.channel] ?? Bell;
                    return (
                      <tr key={d.id}>
                        <td className="font-mono text-[0.62rem] text-muted">{d.id}</td>
                        <td><span className="flex items-center gap-1 text-[0.66rem] text-ink-2"><Icon size={11} /> {channelLabel(d.channel)}</span></td>
                        <td className="text-[0.66rem] text-ink-2">{d.to}</td>
                        <td className="max-w-[240px] truncate text-[0.66rem] text-muted">{d.title}</td>
                        <td className="tabular text-[0.62rem] text-muted">{d.latency ? `${fmtNum(d.latency)}ms` : "—"}</td>
                        <td><ToneChip label={statusMeta(d.status).label} tone={deliveryTone(d.status)} dot /></td>
                        <td className="text-[0.62rem] text-muted">{timeAgo(d.at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="space-y-3">
            <Card>
              <CardHeader title="Tỷ lệ gửi theo kênh" subtitle="24 giờ" icon={CheckCircle2} />
              <div className="space-y-2.5 px-4 pb-4">
                {[
                  { c: "Inbox", v: 100, tone: "ok" },
                  { c: "Telegram", v: 99.2, tone: "ok" },
                  { c: "Zalo OA", v: 91.4, tone: "warn" },
                  { c: "Email", v: 98.8, tone: "ok" },
                ].map((x) => (
                  <div key={x.c}>
                    <div className="flex justify-between text-[0.68rem]"><span className="text-ink-2">{channelLabel(x.c)}</span><span className="tabular text-muted">{x.v}%</span></div>
                    <Progress value={x.v} tone={x.tone} className="mt-1" height={5} />
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Sự kiện dự phòng" subtitle="Không mất thông báo" icon={WifiOff} />
              <div className="px-4 pb-4">
                <Timeline items={[
                  { at: new Date(Date.now() - 12 * 60000).toISOString(), title: "Zalo OA gửi thất bại", detail: "AP-2611-001 · quá thời gian 5s · đã dự phòng hộp thư", tone: "danger" },
                  { at: new Date(Date.now() - 14 * 60000).toISOString(), title: "Hộp thư nhận dự phòng", detail: "hộp thư-9910 · 12ms · đã gửi", tone: "ok" },
                  { at: new Date(Date.now() - 2 * 3600000).toISOString(), title: "Zalo suy giảm", detail: "Nhóm CSKH SG · độ trễ 8.9s · vẫn gửi được", tone: "warn" },
                ]} />
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
