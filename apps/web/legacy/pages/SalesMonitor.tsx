import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, ArrowUpRight, BellRing, CheckCircle2, CircleAlert, Clock3, Eye, Headphones, Megaphone,
  MessageSquareWarning, ShieldCheck, Sparkles, Timer, UserCheck, Users, Zap, Activity,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, CardHeader, KpiCard, Progress, StatusBadge, ToneChip, Avatar, EmptyState, SeverityBadge, Tabs, Countdown, Timeline } from "../components/ui";
import { useApp } from "../store/AppStore";
import { conversations } from "../data/opsA";
import { employees } from "../data/base";
import { cn, minutesAgo, timeAgo, channelLabel } from "../lib/utils";

const slaTone = (lvl: number) => lvl >= 3 ? "danger" : lvl >= 2 ? "warn" : lvl >= 1 ? "info" : "ok";
const slaLabel = (lvl: number) => lvl === 0 ? "Đúng SLA" : lvl === 1 ? "> 3 phút" : lvl === 2 ? "> 5 phút" : lvl === 3 ? "> 10 phút" : "> 15 phút";

type AlertStatus = "UNACK" | "ACK" | "DONE";
interface SocialAlert {
  id: string; conv: string; customer: string; brand: "UMBO" | "BOIBOI"; kind: string;
  detail: string; waitMin: number; severity: "P1" | "P2" | "P3"; owner: string;
  status: AlertStatus; zalo: boolean; missedSale: boolean; at: string; suggest: string;
}

const seedAlerts: SocialAlert[] = [
  { id: "ALT-2611-01", conv: "CHAT-8845", customer: "Phạm Hoàng Nam", brand: "UMBO", kind: "Chưa phản hồi", detail: "Khách hỏi giá sữa bắp 1L, chưa ai trả lời", waitMin: 17, severity: "P1", owner: "Trần Minh Anh", status: "UNACK", zalo: true, missedSale: true, at: minutesAgo(17), suggest: "Gán ngay cho Trần Minh Anh, gửi bảng giá sữa bắp và xác nhận số lượng trước khi hết ca." },
  { id: "ALT-2611-02", conv: "CHAT-8840", customer: "Nguyễn Phương Thảo", brand: "UMBO", kind: "Bỏ dở tư vấn", detail: "Đã tư vấn combo, khách dừng phản hồi 11 phút", waitMin: 11, severity: "P2", owner: "Trịnh Khánh Linh", status: "ACK", zalo: true, missedSale: true, at: minutesAgo(11), suggest: "Nhắc lại combo kèm ưu đãi và hỏi khách còn vướng giá hay thời gian giao." },
  { id: "ALT-2611-03", conv: "CHAT-8838", customer: "Vũ Đức Anh", brand: "BOIBOI", kind: "Nhu cầu chưa lên đơn", detail: "Khách xác nhận mua 3 croissant, chưa tạo đơn", waitMin: 9, severity: "P2", owner: "Hoàng Anh Tuấn", status: "UNACK", zalo: false, missedSale: true, at: minutesAgo(9), suggest: "Tạo đơn nháp BOI, kiểm tra tồn croissant và xác nhận giờ giao trước 22:00." },
  { id: "ALT-2611-04", conv: "CHAT-8833", customer: "Đặng Thu Hương", brand: "BOIBOI", kind: "Phản hồi tiêu cực", detail: "Khiếu nại bánh giao bị móp, cần xử lý trong 30 phút", waitMin: 6, severity: "P1", owner: "Nguyễn Bảo Châu", status: "ACK", zalo: true, missedSale: false, at: minutesAgo(6), suggest: "Xin lỗi, đề xuất đổi mới hoặc hoàn phần bị móp; mở yêu cầu CSKH và ghi nhận bằng chứng ảnh." },
  { id: "ALT-2611-05", conv: "CHAT-8829", customer: "Lê Thị Mỹ Duyên", brand: "UMBO", kind: "Thông tin sai lệch", detail: "AI trả lời sai hạn dùng sữa chua, cần đính chính", waitMin: 3, severity: "P2", owner: "AI bán hàng", status: "UNACK", zalo: false, missedSale: false, at: minutesAgo(3), suggest: "Gửi đính chính kèm hạn dùng đúng, cập nhật kho tri thức và rà soát lời nhắc AI." },
  { id: "ALT-2611-06", conv: "CHAT-8824", customer: "Bùi Minh Trí", brand: "UMBO", kind: "Đã xử lý", detail: "Đã phản hồi và tạo đơn UMB-2611-1042", waitMin: 22, severity: "P3", owner: "Trần Minh Anh", status: "DONE", zalo: true, missedSale: true, at: minutesAgo(22), suggest: "Đã hoàn tất — lưu bằng chứng để đối chiếu KPI cuối ngày." },
];

export default function SalesMonitor() {
  const { addToast } = useApp();
  const [tab, setTab] = useState<"live" | "alerts" | "team" | "evidence">("live");
  const [selected, setSelected] = useState<string | null>(conversations.find((c) => c.slaLevel >= 3)?.id ?? null);
  const [alerts, setAlerts] = useState<SocialAlert[]>(seedAlerts);
  const [brandFilter, setBrandFilter] = useState<"ALL" | "UMBO" | "BOIBOI">("ALL");

  const agentsOnShift = employees.filter((e) => e.role === "Nhân viên hội thoại" || e.role === "Quản lý chi nhánh").slice(0, 6);
  const breaches = conversations.filter((c) => c.slaLevel >= 2);
  const selectedConv = conversations.find((c) => c.id === selected);
  const scopedAlerts = alerts.filter((a) => brandFilter === "ALL" || a.brand === brandFilter);
  const missed = scopedAlerts.filter((a) => a.missedSale);

  const setAlertStatus = (id: string, status: AlertStatus) => {
    setAlerts((list) => list.map((a) => a.id === id ? { ...a, status } : a));
    const a = alerts.find((x) => x.id === id);
    addToast({
      title: status === "ACK" ? `Đã nhận xử lý ${id}` : status === "DONE" ? `Đã xử lý ${id}` : id,
      body: status === "ACK"
        ? `${a?.customer ?? "Hội thoại"} được gán cho người trực. Hệ thống dừng leo thang trong 10 phút.`
        : "Ghi nhận thời gian xử lý và bằng chứng hội thoại để phục vụ KPI.",
      severity: status === "DONE" ? "P3" : "P2",
      route: "/sales-monitor",
    });
  };

  const metrics = useMemo(() => ({
    waiting: conversations.filter((c) => c.mode !== "HUMAN").length,
    level1: conversations.filter((c) => c.slaLevel === 1).length,
    level2: conversations.filter((c) => c.slaLevel === 2).length,
    level3: conversations.filter((c) => c.slaLevel >= 3).length,
  }), []);

  const act = (t: string, b: string) => addToast({ title: t, body: b, severity: "P2", route: "/sales-monitor" });

  return (
    <div>
      <PageHeader
        code="M04"
        title="Giám sát hội thoại bán hàng"
        description="Giám sát hội thoại HaraSocial của cả hai thương hiệu theo mốc 5 / 10 / 15 phút, phát hiện bỏ sót – bỏ dở – nhu cầu chưa lên đơn. Cảnh báo tăng cấp nhưng không tự kết luận vi phạm khi thiếu dữ liệu hoặc có khoảng trống phục vụ."
        badges={<><ToneChip label="Bộ máy SLA" tone="info" dot /><ToneChip label="HaraSocial · 2 thương hiệu" tone="violet" /></>}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => act("Đã gửi nhắc nhóm", "Tin nhắc được gửi tới nhóm CSKH qua Inbox + Zalo (dự phòng Telegram nếu lỗi).")}><BellRing size={13} /> Nhắc nhóm CSKH</button>
            <button className="btn btn-sm btn-primary" onClick={() => act("Đã phân công lại", "Hệ thống đề xuất phân công theo tải hiện tại, chờ quản lý xác nhận.")}><ArrowUpRight size={13} /> Phân công lại</button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Đang chờ phản hồi" value={String(metrics.waiting)} sub="cần người trả lời" icon={Clock3} tone="info" />
        <KpiCard index={1} label="> 3 phút" value={String(metrics.level1)} sub="nhắc người phụ trách" icon={Timer} tone="warn" />
        <KpiCard index={2} label="> 5 phút" value={String(metrics.level2)} sub="cảnh báo nhóm" delta="P1" deltaTone="danger" icon={AlertTriangle} tone="danger" />
        <KpiCard index={3} label="> 10 phút" value={String(metrics.level3)} sub="báo quản lý chi nhánh" icon={CircleAlert} tone="danger" />
      </div>

      <div className="mt-3">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "live", label: "Giám sát trực tiếp", count: conversations.length },
            { id: "alerts", label: "Cảnh báo & leo thang", count: scopedAlerts.filter((a) => a.status !== "DONE").length },
            { id: "team", label: "Ca trực & hiệu suất", count: agentsOnShift.length },
            { id: "evidence", label: "Bằng chứng & giải trình", count: 3 },
          ]}
        />
      </div>

      {tab === "live" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader title="Hàng chờ hội thoại" subtitle="Cập nhật mỗi 5 giây · thời gian chờ thực tế" icon={Activity} right={<ToneChip label="MÔ PHỎNG TRỰC TIẾP" tone="ok" dot />} />
            <div className="divide-y divide-line">
              {conversations.map((c) => {
                const tone = slaTone(c.slaLevel);
                return (
                  <button key={c.id} onClick={() => setSelected(c.id)} className={cn("flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-surface-2", selected === c.id && "bg-brand-soft/40")}>
                    <Avatar name={c.customer} tone={c.avatarTone} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[0.76rem] font-semibold text-ink">{c.customer}</span>
                        <span className="text-[0.57rem] text-muted">{c.id} · {channelLabel(c.channel)}</span>
                      </div>
                      <p className="truncate text-[0.65rem] text-muted">{c.lastMessage}</p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[0.56rem]">
                        <span className="rounded bg-surface-3 px-1 py-px text-muted">{c.mode}</span>
                        <span className="text-muted">{c.owner ?? "Chưa gán"}</span>
                        {c.unread > 0 && <span className="font-semibold text-brand">{c.unread} chưa đọc</span>}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="flex items-center justify-end gap-1" style={{ color: `var(--${tone})` }}>
                        <span className={cn("dot", c.slaLevel >= 2 && "pulse-dot")} style={{ background: `var(--${tone})` }} />
                        <span className="text-[0.66rem] font-semibold tabular">{Math.floor(c.waitingSec / 60)}m {c.waitingSec % 60}s</span>
                      </div>
                      <span className="text-[0.56rem]" style={{ color: `var(--${tone})` }}>{slaLabel(c.slaLevel)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader title={selectedConv ? selectedConv.customer : "Chọn hội thoại"} subtitle={selectedConv ? `${selectedConv.id} · ${selectedConv.intent}` : "Chọn một hội thoại để xem chi tiết"} icon={MessageSquareWarning} />
              {selectedConv ? (
                <div className="px-4 pb-3">
                  <div className="flex flex-wrap gap-1.5">
                    <ToneChip label={slaLabel(selectedConv.slaLevel)} tone={slaTone(selectedConv.slaLevel)} dot />
                    <ToneChip label={selectedConv.mode} tone="violet" />
                    <ToneChip label={selectedConv.branchId} tone="info" />
                  </div>
                  <div className="mt-2 space-y-2">
                    <div className="rounded-lg border border-line bg-surface-2 p-2.5">
                      <p className="text-[0.62rem] uppercase tracking-wide text-muted">Tin nhắn cuối</p>
                      <p className="mt-0.5 text-[0.74rem] text-ink">“{selectedConv.lastMessage}”</p>
                      <p className="mt-0.5 text-[0.58rem] text-muted">{timeAgo(selectedConv.lastAt)}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[0.66rem]">
                      <div className="rounded-md border border-line px-2 py-1.5">
                        <p className="text-[0.56rem] text-muted">Thời gian chờ</p>
                        <p className="font-semibold text-ink tabular">{Math.floor(selectedConv.waitingSec / 60)} phút {selectedConv.waitingSec % 60} giây</p>
                      </div>
                      <div className="rounded-md border border-line px-2 py-1.5">
                        <p className="text-[0.56rem] text-muted">Phụ trách</p>
                        <p className="font-semibold text-ink">{selectedConv.owner ?? "Chưa gán"}</p>
                      </div>
                    </div>
                    <div className="rounded-lg border border-warn/30 bg-warn-soft px-2.5 py-2 text-[0.62rem] leading-snug text-warn">
                      <ShieldCheck size={11} className="mr-1 inline" />
                      Đây là cảnh báo vận hành, không phải kết luận vi phạm. Cần loại trừ khoảng trống phục vụ và ghi nhận giải trình trước khi điều chỉnh KPI.
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button className="btn btn-sm btn-primary" onClick={() => act("Đã tiếp quản", `${selectedConv.id} được chuyển cho người trực. AI ngừng gửi tin.`)}><Headphones size={12} /> Tiếp quản</button>
                      <Link to="/sales-monitor" className="btn btn-sm"><Eye size={12} /> Mở hội thoại</Link>
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyState icon={MessageSquareWarning} title="Chưa chọn hội thoại" desc="Bấm vào một dòng trong hàng chờ để xem thời gian, người phụ trách và bằng chứng." />
              )}
            </Card>

            <Card>
              <CardHeader title="Ngưỡng cảnh báo" subtitle="Tăng cấp theo mốc, chống gửi trùng" icon={Zap} />
              <div className="space-y-1.5 px-4 pb-4">
                {[
                  { m: "3 phút", a: "Nhắc người phụ trách", c: "info" },
                  { m: "5 phút", a: "Cảnh báo nhóm CSKH", c: "warn" },
                  { m: "10 phút", a: "Báo quản lý + đề xuất phân công lại", c: "danger" },
                  { m: "15 phút", a: "Chuyển cấp Quản lý vận hành, mở sự cố P1", c: "danger" },
                ].map((s) => (
                  <div key={s.m} className="flex items-center gap-2 rounded-md border border-line px-2 py-1.5">
                    <span className="w-14 shrink-0 text-[0.65rem] font-semibold tabular" style={{ color: `var(--${s.c})` }}>{s.m}</span>
                    <span className="text-[0.65rem] text-ink-2">{s.a}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "alerts" && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {([["ALL", "Cả hai thương hiệu"], ["UMBO", "Ụm Bò Milk"], ["BOIBOI", "Bối Bối"]] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setBrandFilter(id)}
                className={cn("rounded-lg border px-2.5 py-1 text-[0.68rem] font-medium transition-colors", brandFilter === id ? "border-brand bg-brand-soft text-brand-deep" : "border-line bg-surface text-muted hover:text-ink")}
              >
                {label}
              </button>
            ))}
            <span className="ml-auto text-[0.64rem] text-muted">{scopedAlerts.filter((a) => a.status !== "DONE").length} cảnh báo đang mở · {missed.length} cơ hội bán bị bỏ lỡ</span>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1.55fr_1fr]">
            <Card>
              <CardHeader
                title="Cảnh báo HaraSocial"
                subtitle="Phát hiện bỏ sót, bỏ dở, nhu cầu chưa lên đơn, khiếu nại và thông tin sai lệch"
                icon={Megaphone}
                right={<ToneChip label="2 thương hiệu" tone="brand" dot />}
              />
              <div className="divide-y divide-line">
                {scopedAlerts.map((a) => {
                  const tone = a.status === "DONE" ? "ok" : a.status === "ACK" ? "info" : a.severity === "P1" ? "danger" : "warn";
                  const statusLabel = a.status === "DONE" ? "Đã xử lý" : a.status === "ACK" ? "Đang xử lý" : "Chưa xử lý";
                  return (
                    <div key={a.id} className="flex items-start gap-2.5 px-4 py-2.5">
                      <Avatar name={a.customer} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[0.75rem] font-semibold text-ink">{a.customer}</span>
                          <span className="font-mono text-[0.56rem] text-muted">{a.conv}</span>
                          <ToneChip label={a.brand === "UMBO" ? "Ụm Bò" : "Bối Bối"} tone={a.brand === "UMBO" ? "brand" : "violet"} />
                          <SeverityBadge value={a.severity} />
                          {a.missedSale && <ToneChip label="Bỏ lỡ bán" tone="warn" />}
                        </div>
                        <p className="mt-0.5 text-[0.66rem] font-medium text-ink-2">{a.kind} · chờ {a.waitMin} phút</p>
                        <p className="truncate text-[0.62rem] text-muted">{a.detail}</p>
                        <p className="mt-0.5 flex items-start gap-1 text-[0.6rem] leading-snug text-info">
                          <Sparkles size={10} className="mt-0.5 shrink-0" /> <span>{a.suggest}</span>
                        </p>
                        <p className="mt-0.5 text-[0.58rem] text-muted">
                          Phụ trách: {a.owner} · {timeAgo(a.at)}{a.zalo ? " · đã gắn thẻ Zalo" : " · chỉ Hộp thư"}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[0.58rem] font-semibold")} style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>{statusLabel}</span>
                        {a.status === "UNACK" && <button className="btn btn-sm" onClick={() => setAlertStatus(a.id, "ACK")}><UserCheck size={11} /> Nhận xử lý</button>}
                        {a.status === "ACK" && <button className="btn btn-sm" onClick={() => setAlertStatus(a.id, "DONE")}><CheckCircle2 size={11} /> Đã xử lý</button>}
                        {a.status === "DONE" && <span className="text-[0.56rem] text-ok">Đã ghi bằng chứng</span>}
                      </div>
                    </div>
                  );
                })}
                {scopedAlerts.length === 0 && <EmptyState icon={CheckCircle2} title="Không có cảnh báo" desc="Thương hiệu này đang trong ngưỡng an toàn." />}
              </div>
              <div className="border-t border-line bg-surface-2 px-4 py-2 text-[0.6rem] leading-snug text-muted">
                Cảnh báo chỉ là tín hiệu vận hành. Trước khi dùng để đánh giá KPI, quản lý phải kiểm tra bằng chứng hội thoại và loại trừ khoảng trống phục vụ.
              </div>
            </Card>

            <div className="space-y-3">
              <Card>
                <CardHeader title="Thang leo thang" subtitle="Không gửi trùng · tự chuyển cấp khi quá hạn" icon={Timer} />
                <div className="space-y-1.5 px-4 pb-4">
                  {[
                    { m: "5 phút", a: "Cảnh báo lần 1 tới người phụ trách", c: "info", to: "Nhân viên" },
                    { m: "10 phút", a: "Cảnh báo nhóm Zalo, tag tên người phụ trách", c: "warn", to: "Nhóm CSKH" },
                    { m: "15 phút", a: "Chuyển quản lý chi nhánh, mở sự cố P1", c: "danger", to: "Quản lý" },
                  ].map((s) => (
                    <div key={s.m} className="rounded-lg border border-line px-2.5 py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-14 shrink-0 text-[0.68rem] font-semibold tabular" style={{ color: `var(--${s.c})` }}>{s.m}</span>
                        <span className="min-w-0 flex-1 text-[0.66rem] text-ink-2">{s.a}</span>
                        <ToneChip label={s.to} tone={s.c} />
                      </div>
                    </div>
                  ))}
                  <p className="pt-1 text-[0.6rem] leading-snug text-muted">
                    Mốc thời gian là cấu hình mẫu. Việc tag Zalo cần xác minh quyền tích hợp trước khi cam kết.
                  </p>
                </div>
              </Card>

              <Card>
                <CardHeader title="AI phát hiện" subtitle="Tín hiệu từ hội thoại, không phải kết luận" icon={Sparkles} />
                <div className="space-y-2 px-4 pb-4">
                  {[
                    { l: "Cơ hội bán bị bỏ lỡ", v: `${missed.length} hội thoại`, tone: "warn" },
                    { l: "Khách có nhu cầu chưa lên đơn", v: "2", tone: "danger" },
                    { l: "Khiếu nại / phản hồi tiêu cực", v: "1", tone: "danger" },
                    { l: "Tư vấn có dấu hiệu sai lệch", v: "1", tone: "warn" },
                    { l: "Đã xử lý trong ca", v: `${scopedAlerts.filter((a) => a.status === "DONE").length}`, tone: "ok" },
                  ].map((x) => (
                    <div key={x.l} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                      <span className="text-[0.68rem] text-ink-2">{x.l}</span>
                      <span className="text-[0.7rem] font-semibold tabular" style={{ color: `var(--${x.tone})` }}>{x.v}</span>
                    </div>
                  ))}
                  <div className="rounded-lg border border-info/30 bg-info-soft px-2.5 py-2 text-[0.6rem] leading-snug text-info">
                    AI nhận diện ý định mua và cơ hội bị bỏ lỡ, nhưng mọi điều chỉnh KPI cần con người xác nhận.
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {tab === "team" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Ca trực hôm nay" subtitle="Trạng thái & tải hội thoại" icon={Users} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Nhân viên</th><th>Vai trò</th><th>Ca</th><th>Hội thoại</th><th>Vượt SLA</th><th>KPI</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {agentsOnShift.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <Avatar name={e.name} size={26} tone={e.status === "ONLINE" ? "ok" : "slate"} />
                          <div>
                            <div className="text-[0.75rem] font-medium text-ink">{e.name}</div>
                            <div className="text-[0.6rem] text-muted">{e.code} · {e.branchId}</div>
                          </div>
                        </div>
                      </td>
                      <td className="text-[0.7rem]">{e.role}</td>
                      <td className="text-[0.66rem] text-muted">{e.shift}</td>
                      <td className="tabular text-[0.7rem]">{e.chats}</td>
                      <td>
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[0.62rem] font-semibold tabular", e.slaMiss >= 5 ? "bg-danger-soft text-danger" : e.slaMiss >= 2 ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok")}>
                          {e.slaMiss}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <Progress value={e.kpi} tone={e.kpi >= 92 ? "ok" : e.kpi >= 88 ? "brand" : "warn"} className="w-12" />
                          <span className="text-[0.65rem] tabular text-muted">{e.kpi}</span>
                        </div>
                      </td>
                      <td><span className="chip" style={{ background: e.status === "ONLINE" ? "var(--ok-soft)" : "var(--surface-3)", color: e.status === "ONLINE" ? "var(--ok)" : "var(--muted)" }}>{e.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Phân bổ SLA" subtitle="Không có hội thoại nào quá 15 phút" icon={Timer} />
            <div className="space-y-2.5 px-4 pb-4">
              {[["Đúng SLA", conversations.filter((c) => c.slaLevel === 0).length, "ok"], ["> 3 phút", metrics.level1, "info"], ["> 5 phút", metrics.level2, "warn"], ["> 10 phút", metrics.level3, "danger"]].map(([l, v, t]) => (
                <div key={String(l)}>
                  <div className="flex justify-between text-[0.68rem]"><span className="text-ink-2">{l}</span><span className="font-semibold tabular text-ink">{v}</span></div>
                  <Progress value={(Number(v) / conversations.length) * 100} tone={String(t)} className="mt-1" />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "evidence" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader title="Sự cố SLA đang mở" subtitle="INC-011 · 7 hội thoại vượt SLA tại SG01" icon={AlertTriangle} right={<SeverityBadge value="P1" />} />
            <div className="px-4 pb-4">
              <Timeline items={[
                { at: new Date(Date.now() - 75 * 60000).toISOString(), title: "Bộ máy SLA phát hiện 7 hội thoại chờ > 5 phút", detail: "Đỉnh tải 14:00–15:00", tone: "danger" },
                { at: new Date(Date.now() - 67 * 60000).toISOString(), title: "Cảnh báo nhóm CSKH", detail: "Qua Zalo OA + dự phòng Telegram", tone: "warn" },
                { at: new Date(Date.now() - 55 * 60000).toISOString(), title: "Đỗ Minh Khoa tiếp nhận", detail: "Điều phối hỗ trợ từ HN01", tone: "info" },
                { at: new Date(Date.now() - 40 * 60000).toISOString(), title: "Phân công lại 4 hội thoại", detail: "2 nhân viên nghỉ đột xuất", tone: "ok" },
              ]} />
              <div className="mt-2 rounded-lg border border-warn/30 bg-warn-soft p-2.5 text-[0.64rem] leading-snug text-warn">
                Có 12 phút khoảng trống phục vụ do mất API ngày 24/11 14:20. Các hội thoại nằm trong khoảng này được loại trừ khỏi mẫu số KPI.
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Hồ sơ vi phạm tiềm năng" subtitle="Cần bằng chứng & giải trình trước khi duyệt" icon={ShieldCheck} />
            <div className="divide-y divide-line">
              {[
                { who: "Hoàng Anh Tuấn", issue: "7 lượt bỏ sót hội thoại · 4–13 phút", status: "PENDING_REVIEW", note: "Đã có giải trình, chờ đối chiếu gián đoạn", tone: "warn" },
                { who: "Nguyễn Bảo Châu", issue: "2 hội thoại chờ 6 phút", status: "CLOSED", note: "Đã giải trình, loại trừ do sự cố API", tone: "ok" },
                { who: "Trần Minh Anh", issue: "Bù công khoảng trống phục vụ", status: "APPROVED", note: "Mất API 12 phút 24/11", tone: "info" },
              ].map((v) => (
                <div key={v.who} className="flex items-start gap-2.5 px-4 py-2.5">
                  <Avatar name={v.who} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.74rem] font-medium text-ink">{v.who}</p>
                    <p className="text-[0.64rem] text-muted">{v.issue}</p>
                    <p className="mt-0.5 text-[0.6rem]" style={{ color: `var(--${v.tone})` }}>{v.note}</p>
                  </div>
                  <StatusBadge value={v.status} />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
