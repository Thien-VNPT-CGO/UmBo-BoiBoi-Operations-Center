import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRight, BadgeCheck, BarChart3, BookOpen, Bot, ChevronRight, CircleDollarSign, CornerDownLeft,
  Database, FileText, Lightbulb, LineChart, Loader2, MessageSquare, Plus, Send, Sparkles,
  Table2, TrendingDown, TrendingUp, Wand2, ShieldCheck, RefreshCw, Layers, X, Copy,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { AreaChart, BarChart, DonutChart } from "../components/charts";
import { Card, CardHeader, EmptyState, ToneChip, Avatar } from "../components/ui";
import { useApp } from "../store/AppStore";
import { copilotQuestions } from "../data/misc";
import { revenue30, branches, topProducts, orders } from "../data/base";
import { cn, fmtCompact, fmtNum, fmtVND, timeAgo } from "../lib/utils";

interface Answer {
  intro: string;
  bullets: string[];
  chart?: "area" | "bar" | "donut";
  sources: { label: string; kind: string; ref: string }[];
  action?: { label: string; body: string };
  followUps: string[];
}

const ANSWERS: Record<string, Answer> = {
  "COD chưa nhận theo đối tác là bao nhiêu?": {
    intro: "COD chưa về tập trung ở GHN và GHTK. Đây là tiền đơn vị vận chuyển đang giữ, chưa phải tiền đã về — không dùng để tính lợi nhuận.",
    bullets: [
      "GHN: 118,4tr₫ · 1.042 vận đơn · 14 đơn quá 7 ngày cần đối soát",
      "GHTK: 62,8tr₫ · 486 vận đơn · 3 vận đơn giao thất bại đang hoàn",
      "Ahamove: 21,2tr₫ · 214 vận đơn · nội thành, chu kỳ 1–2 ngày",
      "GrabExpress: 12,2tr₫ · 100 vận đơn · chủ yếu giao lạnh",
    ],
    chart: "bar",
    sources: [
      { label: "Sổ COD theo đơn vị vận chuyển", kind: "finance", ref: "M09 · sổ cái" },
      { label: "Vận đơn đang mở", kind: "shipping", ref: "M06 · 1.842 vận đơn" },
      { label: "Đối soát 7 ngày", kind: "data", ref: "REC-2611-004" },
    ],
    action: { label: "Tạo đề xuất đối soát GHN", body: "Mở hồ sơ đối soát 14 vận đơn GHN quá 7 ngày, kèm danh sách và bằng chứng." },
    followUps: ["Đơn vị vận chuyển nào có tỷ lệ đối soát lệch cao nhất?", "Bao nhiêu COD đã quá 7 ngày?", "Tạo báo cáo COD cho kế toán"],
  },
  "Chi nhánh nào hao hụt cao theo tỷ lệ doanh thu?": {
    intro: "ĐN01 có tỷ lệ hao hụt cao nhất so với doanh thu, chủ yếu ở nhóm sữa chua và sữa hạt cận hạn.",
    bullets: [
      "ĐN01: hao hụt 1,84% doanh thu · 6,2tr₫ trong 30 ngày",
      "CT01: 1,21% · 4,1tr₫ · chủ yếu do giao lạnh kéo dài",
      "HN01: 0,94% · 5,8tr₫ · kiểm soát FEFO tốt",
      "SG01: 0,88% · 7,4tr₫ · doanh thu lớn nên tỷ lệ thấp",
    ],
    chart: "bar",
    sources: [
      { label: "Hao hụt theo lô", kind: "inventory", ref: "M08 · 30 ngày" },
      { label: "Doanh thu chi nhánh", kind: "finance", ref: "M20 · P&L" },
      { label: "Lô cận hạn", kind: "inventory", ref: "LOT-2611-101…" },
    ],
    action: { label: "Đề xuất điều chuyển lô cận hạn", body: "Chuyển 2 lô sữa chua từ ĐN01 sang SG01 trước khi cận hạn 9 ngày." },
    followUps: ["Vì sao ĐN01 hao hụt cao?", "Lô nào sắp cận hạn nhất?", "So sánh hao hụt 3 tháng"],
  },
  "Mai nên sản xuất bao nhiêu chai từng vị?": {
    intro: "Dự báo ngày mai cần 4.050 chai, cộng tồn an toàn 8% thành 4.374 chai. Năng lực xưởng 4.800 chai/ngày nên khả thi.",
    bullets: [
      "Sữa hạt óc chó: 1.240 chai · biên gộp 36,2% · bán chạy nhất",
      "Sữa hạt hạnh nhân: 980 chai · biên 34,8%",
      "Sữa chua uống: 860 chai · biên 31,4% · cận hạn nhanh",
      "Sữa hạt điều: 720 chai · biên 33,1%",
      "Sữa hạt mắc ca: 574 chai · biên 38,0% · tồn còn cao",
    ],
    chart: "bar",
    sources: [
      { label: "Dự báo nhu cầu 14 ngày", kind: "forecast", ref: "WAPE 11,4%" },
      { label: "Tồn & giữ hàng", kind: "inventory", ref: "M08 · FEFO" },
      { label: "Công suất xưởng", kind: "production", ref: "PLAN-2711" },
    ],
    action: { label: "Mở kế hoạch sản xuất 27/11", body: "Tạo bản nháp kế hoạch 4.374 chai, giữ nguyên liệu và chờ duyệt L3." },
    followUps: ["Nguyên liệu nào còn thiếu?", "Nếu trời mưa thì nên giảm bao nhiêu?", "So sánh với kế hoạch tuần trước"],
  },
  "Vì sao doanh thu giảm so với cùng thứ tuần trước?": {
    intro: "Doanh thu giảm 6,2% chủ yếu do kênh website và một phần do thiếu hàng ở 2 SKU bán chạy trong khung 14:00–16:00.",
    bullets: [
      "Website giảm 18% · tỷ lệ lỗi thanh toán tăng từ 0,9% lên 1,2%",
      "Sữa hạt óc chó hết tồn tại SG01 trong 2 giờ cao điểm",
      "Kênh hội thoại AI tăng 9% · bù lại một phần",
      "Không phải do giá: giá bán trung bình không đổi",
    ],
    chart: "area",
    sources: [
      { label: "Doanh thu 30 ngày", kind: "finance", ref: "M01 · GMV" },
      { label: "Sức khỏe thanh toán", kind: "website", ref: "M05" },
      { label: "Tồn theo giờ", kind: "inventory", ref: "M08" },
    ],
    action: { label: "Đề xuất kiểm tra thanh toán", body: "Mở điều tra lỗi thanh toán website và thử bật VNPay trước trong 7 ngày." },
    followUps: ["Lỗi thanh toán nào tăng nhiều nhất?", "SKU nào hết hàng?", "Doanh thu hôm nay so với hôm qua"],
  },
  "Vị nào bán tốt nhưng biên gộp thấp?": {
    intro: "Sữa chua uống bán rất tốt nhưng biên gộp thấp nhất trong nhóm, do giá nguyên liệu và tỷ lệ hao hụt cao.",
    bullets: [
      "Sữa chua uống: 1.860 chai · biên 31,4% · hao hụt 2,1%",
      "Sữa hạt hạnh nhân: 1.420 chai · biên 34,8%",
      "Sữa hạt óc chó: 1.240 chai · biên 36,2% · nên đẩy mạnh",
      "Sữa hạt mắc ca: 620 chai · biên 38,0% · biên tốt nhất",
    ],
    chart: "donut",
    sources: [
      { label: "Top sản phẩm 30 ngày", kind: "sales", ref: "M01 · đầu" },
      { label: "Giá vốn & biên", kind: "finance", ref: "M09 · COGS" },
      { label: "Hao hụt theo SKU", kind: "inventory", ref: "M08" },
    ],
    action: { label: "Đề xuất điều chỉnh giá & mix", body: "Tạo đề xuất tăng nhẹ giá sữa chua uống hoặc đổi combo để cải thiện biên." },
    followUps: ["Nếu tăng giá 5% thì sao?", "SKU nào nên khuyến mãi?", "Biên gộp theo chi nhánh"],
  },
};

const FALLBACK: Answer = {
  intro: "Mình đã tra cứu dữ liệu trong phạm vi bạn có quyền. Đây là tóm tắt có nguồn; không có dữ liệu nào được suy đoán ngoài nguồn.",
  bullets: [
    "Doanh thu hôm nay 126,8tr₫ · +8,4% so với hôm qua",
    "11 hồ sơ chờ duyệt · 1 hồ sơ sắp quá SLA",
    "6 sự cố mở · 1 P0 chuỗi lạnh đang được xử lý",
  ],
  chart: "area",
  sources: [
    { label: "Tổng quan vận hành", kind: "dashboard", ref: "M01" },
    { label: "Hàng chờ duyệt", kind: "approval", ref: "M13" },
    { label: "Sự cố", kind: "incident", ref: "M26" },
  ],
  followUps: ["COD chưa nhận theo đối tác là bao nhiêu?", "Chi nhánh nào hao hụt cao?", "Mai nên sản xuất bao nhiêu?"],
};

interface Msg {
  id: string;
  role: "user" | "assistant";
  text?: string;
  answer?: Answer;
  at: string;
}

export default function Copilot() {
  const { addToast, currentUser } = useApp();
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: "m0", role: "assistant", at: new Date(Date.now() - 120000).toISOString(),
      text: `Chào ${currentUser.name.split(" ").slice(-1)[0]}. Mình là AI Copilot vận hành Ụm Bò Milk. Hỏi bằng tiếng Việt, mình trả lời kèm nguồn và đề xuất hành động — nhưng không tự thực thi.`,
    },
  ]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [showSources, setShowSources] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, thinking]);

  const ask = (q: string) => {
    if (!q.trim() || thinking) return;
    const userMsg: Msg = { id: `u-${Date.now()}`, role: "user", text: q.trim(), at: new Date().toISOString() };
    setMessages((m) => [...m, userMsg]);
    setDraft("");
    setThinking(true);
    window.setTimeout(() => {
      const ans = ANSWERS[q.trim()] ?? FALLBACK;
      setMessages((m) => [...m, { id: `a-${Date.now()}`, role: "assistant", answer: ans, at: new Date().toISOString() }]);
      setThinking(false);
    }, 1100);
  };

  const chartFor = (a: Answer) => {
    if (a.chart === "bar") return <BarChart height={190} series={[{ label: "Giá trị", tone: "brand", points: [
      { label: "GHN", value: 118 }, { label: "GHTK", value: 63 }, { label: "Ahamove", value: 21 }, { label: "Grab", value: 12 },
    ] }]} />;
    if (a.chart === "donut") return <DonutChart height={190} centerLabel="Biên TB" centerValue="34,7%" series={[
      { label: "Sữa chua", value: 31.4, tone: "warn" }, { label: "Hạnh nhân", value: 34.8, tone: "info" },
      { label: "Óc chó", value: 36.2, tone: "brand" }, { label: "Mắc ca", value: 38.0, tone: "ok" },
    ]} />;
    return <AreaChart height={190} format="money" series={[{ label: "Doanh thu", tone: "brand", points: revenue30.slice(-14) }]} />;
  };

  return (
    <div>
      <PageHeader
        code="M27"
        title="Trí tuệ kinh doanh AI"
        description="Hỏi bằng tiếng Việt, nhận câu trả lời có nguồn và biểu đồ. Copilot chỉ đọc dữ liệu trong quyền của bạn; mọi đề xuất hành động đều mở hồ sơ ở phân hệ gốc, không tự thực thi."
        badges={<><ToneChip label="Chỉ đọc" tone="ok" dot /><ToneChip label="Bắt buộc trích nguồn" tone="info" /></>}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => setMessages(messages.slice(0, 1))}><RefreshCw size={13} /> Cuộc trò chuyện mới</button>
            <button className="btn btn-sm btn-primary" onClick={() => addToast({ title: "Đã lưu cuộc trò chuyện", body: "Hội thoại được lưu cục bộ trong phiên. Không chứa PII chưa che.", severity: "P3" })}>
              <FileText size={13} /> Lưu
            </button>
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[1fr_300px]">
        <Card className="flex min-h-[calc(100vh-230px)] flex-col overflow-hidden">
          <div className="scroll-thin flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.map((m) => {
              if (m.role === "user") {
                return (
                  <div key={m.id} className="flex justify-end gap-2">
                    <div className="max-w-[82%]">
                      <div className="rounded-2xl rounded-br-sm bg-brand px-3.5 py-2.5 text-[0.8rem] leading-relaxed text-white shadow-sm">{m.text}</div>
                      <p className="mt-0.5 text-right text-[0.55rem] text-muted">{timeAgo(m.at)}</p>
                    </div>
                    <Avatar name={currentUser.name} size={28} />
                  </div>
                );
              }
              return (
                <div key={m.id} className="flex gap-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-soft text-violet"><Sparkles size={14} /></span>
                  <div className="min-w-0 max-w-[90%] space-y-2">
                    {m.text && <div className="rounded-2xl rounded-bl-sm border border-line bg-surface px-3.5 py-2.5 text-[0.8rem] leading-relaxed text-ink shadow-sm">{m.text}</div>}
                    {m.answer && (
                      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl rounded-bl-sm border border-line bg-surface p-3.5 shadow-sm">
                        <p className="text-[0.8rem] leading-relaxed text-ink">{m.answer.intro}</p>
                        <ul className="mt-2 space-y-1">
                          {m.answer.bullets.map((b, i) => (
                            <li key={i} className="flex gap-1.5 text-[0.74rem] leading-relaxed text-ink-2">
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" /> {b}
                            </li>
                          ))}
                        </ul>
                        {m.answer.chart && <div className="mt-2.5 rounded-xl border border-line bg-surface-2 p-2">{chartFor(m.answer)}</div>}
                        {showSources && (
                          <div className="mt-2.5">
                            <p className="mb-1 flex items-center gap-1 text-[0.6rem] font-semibold uppercase tracking-wide text-muted"><BookOpen size={10} /> Nguồn</p>
                            <div className="flex flex-wrap gap-1.5">
                              {m.answer.sources.map((s) => (
                                <span key={s.ref} className="flex items-center gap-1 rounded-md border border-line bg-surface-2 px-1.5 py-1 text-[0.6rem] text-ink-2">
                                  {s.kind === "finance" ? <CircleDollarSign size={10} /> : s.kind === "inventory" ? <Layers size={10} /> : <Database size={10} />}
                                  {s.label} <span className="font-mono text-muted">· {s.ref}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {m.answer.action && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-warn/30 bg-warn-soft px-2.5 py-2">
                            <Lightbulb size={13} className="text-warn" />
                            <span className="min-w-0 flex-1 text-[0.66rem] leading-snug text-warn">{m.answer.action.body}</span>
                            <button className="btn btn-sm" onClick={() => addToast({ title: "Đã mở đề xuất", body: m.answer?.action?.body, severity: "P3", route: "/approvals" })}>
                              <ArrowUpRight size={11} /> {m.answer.action.label}
                            </button>
                          </div>
                        )}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.answer.followUps.map((f) => (
                            <button key={f} onClick={() => ask(f)} className="rounded-full border border-line bg-surface-2 px-2 py-1 text-[0.62rem] text-muted hover:border-brand hover:text-brand">{f}</button>
                          ))}
                        </div>
                        <div className="mt-2 flex items-center gap-2 border-t border-line pt-1.5 text-[0.56rem] text-muted">
                          <ShieldCheck size={10} /> Dữ liệu giả lập · không phải số liệu môi trường thật
                          <button className="ml-auto flex items-center gap-0.5 hover:text-ink" onClick={() => { navigator.clipboard?.writeText(`${m.answer?.intro}\n${m.answer?.bullets.join("\n")}`); addToast({ title: "Đã sao chép câu trả lời", severity: "P3" }); }}><Copy size={10} /> Sao chép</button>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>
              );
            })}
            <AnimatePresence>
              {thinking && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 pl-9 text-[0.7rem] text-muted">
                  <Loader2 size={13} className="animate-spin text-violet" /> Đang truy vấn dữ liệu & kiểm tra nguồn…
                </motion.div>
              )}
            </AnimatePresence>
            <div ref={endRef} />
          </div>

          <div className="border-t border-line p-2.5">
            <div className="mb-1.5 flex gap-1 overflow-x-auto no-scrollbar">
              {copilotQuestions.map((q) => (
                <button key={q} onClick={() => ask(q)} className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[0.62rem] text-muted hover:border-brand hover:text-brand">
                  {q}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-1.5">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(draft); } }}
                rows={1}
                placeholder="Hỏi về doanh thu, tồn kho, COD, sản xuất… (Enter để gửi)"
                className="input min-h-[2.4rem] flex-1 resize-none py-2 text-[0.78rem]"
              />
              <button className="btn btn-primary btn-icon" onClick={() => ask(draft)} disabled={thinking} aria-label="Gửi"><Send size={14} /></button>
            </div>
            <p className="mt-1 text-[0.58rem] text-muted">Trợ lý AI không thực thi hành động. Đề xuất sẽ mở hồ sơ ở phân hệ gốc và cần duyệt nếu nhạy cảm.</p>
          </div>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader title="Gợi ý câu hỏi" subtitle="Dựa trên dữ liệu đang có" icon={Wand2} />
            <div className="space-y-1.5 px-4 pb-4">
              {copilotQuestions.map((q) => (
                <button key={q} onClick={() => ask(q)} className="flex w-full items-start gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-[0.68rem] leading-snug text-ink-2 hover:border-brand hover:text-brand">
                  <MessageSquare size={12} className="mt-0.5 shrink-0" /> {q}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Phạm vi dữ liệu" subtitle="Theo quyền hiện tại" icon={Database} />
            <div className="space-y-1.5 px-4 pb-4 text-[0.64rem]">
              {[
                ["Đơn hàng", "Đọc · 46 bản ghi"],
                ["Kho & lô", "Đọc · 24 lô"],
                ["Tài chính", "Đọc tổng hợp"],
                ["Nhân sự", "Chỉ KPI tổng hợp"],
                ["PII khách", "Đã che"],
              ].map(([l, v]) => (
                <div key={l} className="flex items-center justify-between border-b border-line pb-1.5 last:border-0">
                  <span className="text-muted">{l}</span>
                  <span className="text-[0.6rem] text-ink-2">{v}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Cách hoạt động" subtitle="Không bịa số" icon={ShieldCheck} />
            <ul className="space-y-1.5 px-4 pb-4 text-[0.62rem] leading-relaxed text-muted">
              <li className="flex gap-1.5"><span className="text-ok">•</span> Chỉ truy vấn dữ liệu trong quyền row-scope.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Mọi câu trả lời định lượng phải có nguồn.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Không suy đoán khi thiếu dữ liệu; nói rõ “chưa đủ”.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Không tự tạo đơn, hoàn tiền hay điều chỉnh tồn.</li>
            </ul>
          </Card>

          <Card className="p-3">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-soft text-violet"><Bot size={15} /></span>
              <div>
                <p className="text-[0.72rem] font-semibold text-ink">Trợ lý AI v3.8</p>
                <p className="text-[0.58rem] text-muted">ghim mô hình · đánh giá 96,4%</p>
              </div>
            </div>
            <p className="mt-1.5 text-[0.6rem] leading-snug text-muted">Trả lời trung bình 2,1 giây. Chi phí phiên này 0,42 tín dụng.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
