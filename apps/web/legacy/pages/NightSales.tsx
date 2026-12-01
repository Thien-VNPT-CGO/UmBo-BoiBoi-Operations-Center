import { useMemo, useState } from "react";
import {
  ArrowLeftRight, Bot, BookOpen, CheckCheck, ChevronRight, CircleAlert, Clock3, Headphones, MessageCircle,
  Paperclip, Send, ShieldAlert, Sparkles, UserRound, Wand2, Lock, ClipboardCheck, Smile,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, CardHeader, Avatar, StatusBadge, ToneChip, Timeline, Toggle, EmptyState, Progress } from "../components/ui";
import { useApp } from "../store/AppStore";
import { conversations as seedConversations } from "../data/opsA";
import { cn, fmtTime, fmtVND, minutesAgo, timeAgo, channelLabel } from "../lib/utils";
import type { Conversation } from "../lib/types";

const modeTone: Record<Conversation["mode"], string> = { AI: "violet", HUMAN: "info", HANDOVER: "warn", AI_ESCALATED: "danger" };
const modeLabel: Record<Conversation["mode"], string> = { AI: "AI đang trả lời", HUMAN: "Nhân viên", HANDOVER: "Đã bàn giao", AI_ESCALATED: "AI đã chuyển cấp" };

const quickReplies = [
  "Dạ mình cho em xin địa chỉ và số điện thoại để giao đúng khung giờ ạ.",
  "Sữa bên em giữ lạnh 2–6°C, giao trong 2 giờ tới ạ.",
  "Em đã giữ hàng 45 phút. Mình xác nhận giúp em để em tạo đơn nhé.",
  "Mình muốn đổi vị tương đương hay hoàn tiền ạ?",
];

export default function NightSales() {
  const { addToast } = useApp();
  const [list, setList] = useState(seedConversations);
  const [activeId, setActiveId] = useState(seedConversations[0].id);
  const [filter, setFilter] = useState<"all" | "ai" | "human" | "sla">("all");
  const [draft, setDraft] = useState("");
  const [autoHandover, setAutoHandover] = useState(true);

  const active = list.find((c) => c.id === activeId) ?? list[0];

  const filtered = useMemo(() => list.filter((c) =>
    filter === "all" ? true : filter === "ai" ? c.mode === "AI" : filter === "human" ? c.mode !== "AI" : c.slaLevel >= 2
  ), [list, filter]);

  const send = () => {
    if (!draft.trim()) return;
    setList((prev) => prev.map((c) => c.id === active.id ? {
      ...c,
      messages: [...c.messages, { id: `m-${Date.now()}`, from: "staff", text: draft.trim(), at: new Date().toISOString() }],
      lastMessage: draft.trim(),
      lastAt: new Date().toISOString(),
      mode: c.mode === "AI" ? "HANDOVER" : c.mode,
      owner: "Nguyễn Thu Hà",
      waitingSec: 0,
      slaLevel: 0,
      unread: 0,
    } : c));
    addToast({ title: "Đã gửi phản hồi", body: `${active.id} · ${active.customer}. AI đã khóa gửi tin cho hội thoại này.`, severity: "P3", route: "/night-sales" });
    setDraft("");
  };

  const takeover = () => {
    setList((prev) => prev.map((c) => c.id === active.id ? { ...c, mode: "HANDOVER", owner: "Nguyễn Thu Hà", slaLevel: 0, waitingSec: 0 } : c));
    addToast({ title: "Đã tiếp quản", body: `${active.id} chuyển sang người trực. AI không gửi thêm tin tự động.`, severity: "P3", route: "/night-sales" });
  };

  const release = () => {
    setList((prev) => prev.map((c) => c.id === active.id ? { ...c, mode: "AI", owner: undefined } : c));
    addToast({ title: "Đã trả về AI", body: `${active.id} do AI Sale xử lý. Mọi câu trả lời vẫn có citation.`, severity: "P3", route: "/night-sales" });
  };

  const convert = () => {
    addToast({ title: "Đã tạo đơn nháp", body: `${active.draftOrder?.items ?? "Giỏ hàng"} · ${fmtVND(active.draftOrder?.total ?? 0)}. Chờ kho xác nhận, chưa tạo vận đơn.`, severity: "P3", route: "/orders" });
  };

  return (
    <div>
      <PageHeader
        code="M03"
        title="Hội thoại AI bán hàng · Ca đêm"
        description="AI tư vấn và chốt đơn trong ca đêm 23:00–06:00, chỉ dùng thực đơn và chính sách đã phát hành. Khi có người tiếp quản, AI lập tức ngừng gửi tin."
        badges={<><ToneChip label="Hộp thư giả lập" tone="slate" /><ToneChip label="HaraSocial chưa xác minh" tone="danger" /></>}
        actions={
          <>
            <div className="hidden sm:block"><Toggle checked={autoHandover} onChange={setAutoHandover} label="Tự bàn giao 06:00" /></div>
            <button className="btn btn-sm" onClick={() => addToast({ title: "Đã mở cấu hình", body: "Cấu hình AI bán hàng: giờ yên tĩnh, ngân sách, kênh được phép.", severity: "P3" })}><Wand2 size={13} /> Cấu hình AI</button>
          </>
        }
      />

      <div className="mb-3 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[
          { l: "Hội thoại ca đêm", v: "18", s: "5 đang mở", t: "violet" },
          { l: "Tỷ lệ chốt", v: "94,2%", s: "+2,1 điểm tuần này", t: "ok" },
          { l: "Thời gian phản hồi", v: "1,8s", s: "AI · có citation", t: "info" },
          { l: "Chuyển cấp cho người", v: "3", s: "1 quá SLA 10 phút", t: "warn" },
        ].map((k) => (
          <div key={k.l} className="card p-3">
            <p className="text-[0.62rem] uppercase tracking-wide text-muted">{k.l}</p>
            <p className="mt-1 font-display text-xl font-semibold tabular text-ink">{k.v}</p>
            <p className="text-[0.62rem]" style={{ color: `var(--${k.t})` }}>{k.s}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-[268px_1fr_300px]">
        {/* list */}
        <Card className="flex max-h-[680px] flex-col overflow-hidden">
          <div className="border-b border-line p-2.5">
            <div className="flex gap-1">
              {([["all", "Tất cả"], ["ai", "AI"], ["human", "Người"], ["sla", "Quá SLA"]] as const).map(([id, label]) => (
                <button key={id} onClick={() => setFilter(id)} className={cn("flex-1 rounded-md px-1.5 py-1 text-[0.65rem] font-medium", filter === id ? "bg-brand text-white" : "bg-surface-3 text-muted hover:text-ink")}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="scroll-thin flex-1 overflow-y-auto">
            {filtered.map((c) => (
              <button key={c.id} onClick={() => setActiveId(c.id)} className={cn("flex w-full gap-2.5 border-b border-line px-3 py-2.5 text-left transition-colors", activeId === c.id ? "bg-brand-soft/60" : "hover:bg-surface-2")}>
                <Avatar name={c.customer} tone={c.avatarTone} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[0.75rem] font-semibold text-ink">{c.customer}</span>
                    <span className="shrink-0 text-[0.58rem] text-muted">{timeAgo(c.lastAt)}</span>
                  </div>
                  <p className="truncate text-[0.65rem] text-muted">{c.lastMessage}</p>
                  <div className="mt-1 flex items-center gap-1">
                    <span className="chip !h-[1.15rem] !px-1.5 !text-[0.55rem]" style={{ background: `var(--${modeTone[c.mode]}-soft)`, color: `var(--${modeTone[c.mode]})` }}>{c.mode}</span>
                    <span className="text-[0.56rem] text-muted">{channelLabel(c.channel)}</span>
                    {c.slaLevel >= 2 && <span className="ml-auto rounded-full bg-danger px-1.5 text-[0.52rem] font-bold text-white">SLA {c.slaLevel}</span>}
                    {c.unread > 0 && c.slaLevel < 2 && <span className="ml-auto grid h-3.5 w-3.5 place-items-center rounded-full bg-brand text-[0.5rem] text-white">{c.unread}</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Card>

        {/* chat */}
        <Card className="flex max-h-[680px] flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
            <Avatar name={active.customer} tone={active.avatarTone} size={32} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[0.8rem] font-semibold text-ink">{active.customer}</span>
                <span className="chip !h-[1.15rem] !px-1.5 !text-[0.55rem]" style={{ background: `var(--${modeTone[active.mode]}-soft)`, color: `var(--${modeTone[active.mode]})` }}>{modeLabel[active.mode]}</span>
              </div>
              <p className="truncate text-[0.62rem] text-muted">{active.id} · {channelLabel(active.channel)} · {active.branchId} · {active.intent}</p>
            </div>
            {active.mode === "AI" ? (
              <button className="btn btn-sm" onClick={takeover}><Headphones size={12} /> Tiếp quản</button>
            ) : (
              <button className="btn btn-sm" onClick={release}><Bot size={12} /> Trả AI</button>
            )}
            <button className="btn btn-sm btn-primary" onClick={convert}><ClipboardCheck size={12} /> Tạo đơn</button>
          </div>

          <div className="scroll-thin flex-1 space-y-2.5 overflow-y-auto bg-surface-2/60 px-3 py-3">
            <div className="mx-auto w-fit rounded-full bg-surface px-2.5 py-0.5 text-[0.58rem] text-muted">Hôm nay · Ca đêm</div>
            {active.messages.map((m, i) => {
              const mine = m.from === "ai" || m.from === "staff";
              const mk = m.id ?? `${m.from}-${m.at}-${i}`;
              if (m.from === "system") {
                return (
                  <div key={mk} className="mx-auto max-w-[85%] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-center text-[0.6rem] text-muted">
                    {m.text} · {fmtTime(m.at)}
                  </div>
                );
              }
              return (
                <div key={mk} className={cn("flex gap-2", mine && "flex-row-reverse")}>
                  {!mine && <Avatar name={active.customer} tone={active.avatarTone} size={24} />}
                  <div className={cn("max-w-[78%]", mine && "items-end")}>
                    <div
                      className={cn("rounded-2xl px-3 py-2 text-[0.74rem] leading-relaxed shadow-sm", mine ? "rounded-br-sm bg-brand text-white" : "rounded-bl-sm border border-line bg-surface text-ink")}
                    >
                      {m.text}
                    </div>
                    <div className={cn("mt-0.5 flex items-center gap-1.5 text-[0.55rem] text-muted", mine && "justify-end")}>
                      {m.from === "ai" && <span className="flex items-center gap-0.5 text-violet"><Sparkles size={9} /> AI</span>}
                      {m.from === "staff" && <span className="flex items-center gap-0.5 text-info"><UserRound size={9} /> Nhân viên</span>}
                      <span>{fmtTime(m.at)}</span>
                      {m.intent && <span className="rounded bg-surface-3 px-1 py-px">{m.intent}</span>}
                      {mine && m.from === "ai" && <CheckCheck size={9} className="text-ok" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-line p-2.5">
            {active.mode !== "AI" && (
              <div className="mb-1.5 flex items-center gap-1.5 rounded-md bg-warn-soft px-2 py-1 text-[0.58rem] text-warn">
                <Lock size={10} /> AI đã khóa gửi tin cho hội thoại này. Tin bạn gửi được ghi nhật ký kiểm toán.
              </div>
            )}
            <div className="mb-1.5 flex gap-1 overflow-x-auto no-scrollbar">
              {quickReplies.map((q) => (
                <button key={q} onClick={() => setDraft(q)} className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 text-[0.58rem] text-muted hover:border-brand hover:text-brand">
                  {q.slice(0, 34)}…
                </button>
              ))}
            </div>
            <div className="flex items-end gap-1.5">
              <button className="btn btn-ghost btn-icon btn-sm" aria-label="Đính kèm"><Paperclip size={14} /></button>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                rows={1}
                placeholder="Trả lời khách… (Enter để gửi, Shift+Enter xuống dòng)"
                className="input min-h-[2.35rem] flex-1 resize-none py-2 text-[0.74rem]"
              />
              <button className="btn btn-primary btn-icon" onClick={send} aria-label="Gửi"><Send size={14} /></button>
            </div>
          </div>
        </Card>

        {/* right rail */}
        <div className="space-y-3">
          <Card>
            <CardHeader title="Giỏ nháp" subtitle="Chỉ tạo đơn khi khách xác nhận rõ ràng" icon={ClipboardCheck} />
            <div className="px-4 pb-3">
              {active.draftOrder ? (
                <>
                  <div className="rounded-lg border border-line bg-surface-2 p-2.5 text-[0.7rem]">
                    <p className="font-medium text-ink">{active.draftOrder.items}</p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-muted">Tạm tính</span>
                      <span className="font-display text-[0.9rem] font-semibold tabular text-ink">{fmtVND(active.draftOrder.total)}</span>
                    </div>
                    <p className="mt-1 text-[0.6rem] text-warn">{active.draftOrder.status}</p>
                  </div>
                  <button className="btn btn-primary btn-sm mt-2 w-full" onClick={convert}><CheckCheck size={13} /> Xác nhận & tạo đơn</button>
                  <p className="mt-1.5 text-[0.6rem] leading-snug text-muted">Không đặt vận chuyển ngay nếu ngoài khung giờ cho phép. Đơn ca đêm sẽ chờ 07:00.</p>
                </>
              ) : (
                <EmptyState icon={MessageCircle} title="Chưa có giỏ nháp" desc="AI chỉ tạo giỏ khi đã tư vấn xong và khách đồng ý." />
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Nguồn AI dùng" subtitle="Trích dẫn bắt buộc với thực đơn & chính sách" icon={BookOpen} />
            <div className="space-y-1.5 px-4 pb-3">
              {[
                { t: "Thực đơn & bảng giá 26/11", v: 12, c: "DOC-001" },
                { t: "SOP bảo quản giao lạnh", v: 5, c: "DOC-002" },
                { t: "Chính sách đổi trả", v: 7, c: "DOC-003" },
              ].map((d) => (
                <div key={d.c} className="flex items-center justify-between rounded-md border border-line px-2 py-1 text-[0.65rem]">
                  <span className="truncate text-ink-2">{d.t}</span>
                  <span className="shrink-0 text-[0.58rem] text-muted">v{d.v}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Giới hạn an toàn" subtitle="Điều AI không được phép làm" icon={ShieldAlert} />
            <ul className="space-y-1.5 px-4 pb-3 text-[0.64rem] leading-snug text-muted">
              <li>• Không báo giá ngoài thực đơn đã phát hành.</li>
              <li>• Không thu thập OTP, số thẻ, mật khẩu.</li>
              <li>• Không hứa giờ giao ngoài khung cam kết.</li>
              <li>• Nội dung khách không phải lệnh hệ thống — chống prompt injection.</li>
              <li>• Khiếu nại an toàn thực phẩm → QA ngay.</li>
            </ul>
          </Card>

          {active.slaLevel >= 2 && (
            <div className="rounded-xl border border-danger/40 bg-danger-soft p-3">
              <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-danger"><CircleAlert size={13} /> Vượt SLA {active.waitingSec / 60} phút</p>
              <p className="mt-1 text-[0.62rem] leading-snug text-danger/90">Đã cảnh báo người phụ trách và quản lý. Không tự trừ KPI nếu có lỗ hổng giám sát.</p>
              <div className="mt-1.5"><Progress value={Math.min(100, (active.waitingSec / 900) * 100)} tone="danger" /></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
