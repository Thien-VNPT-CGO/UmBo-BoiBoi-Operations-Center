import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, BarChart3, BookOpen, Bot, CalendarClock,
  CheckCircle2, ChevronDown, CircleDollarSign, ClipboardList, Cog, Database, Download, FileText,
  Gauge, HelpCircle, History, Info, Layers, ListChecks, Play, Plus, Radio, RefreshCw, Search,
  Settings2, ShieldCheck, Sparkles, Table2, Target, Timer, TrendingUp, Users, Workflow, Zap,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { AreaChart, BarChart, DonutChart } from "../components/charts";
import { DataTable } from "../components/DataTable";
import {
  Card, CardHeader, EmptyState, KpiCard, Progress, SeverityBadge, StatusBadge, Tabs,
  Timeline, ToneChip, Avatar, Toggle,
} from "../components/ui";
import { moduleByCode, modules } from "../data/modules";
import { moduleContents } from "../data/moduleContent";
import { HaravanPanel } from "../components/HaravanPanel";
import { useApp } from "../store/AppStore";
import { cn, timeAgo, fmtNum, envLabel, actionLabel, resultLabel } from "../lib/utils";

const extraNote: Record<string, { title: string; body: string; tone: string }> = {
  website: { title: "Thanh toán & đồng ý", body: "Không tạo đơn lần hai nếu Haravan đã có. Chỉ nhắc giỏ khi khách đã đồng ý và trong khung giờ cho phép.", tone: "info" },
  finance: { title: "Doanh thu ≠ tiền đã về", body: "Báo cáo tách 3 lớp: GMV → doanh thu ghi nhận → tiền đã xác minh. COD chỉ ghi nhận khi đơn vị vận chuyển đối soát.", tone: "warn" },
  iam: { title: "Quyền tối thiểu", body: "Mọi tài khoản bật MFA. Quyền theo chi nhánh (phạm vi dòng) và thời hạn. Không chia sẻ tài khoản dùng chung.", tone: "ok" },
  integrations: { title: "Nhãn môi trường", body: "Mỗi kết nối gắn Trực tiếp / Hộp cát / Giả lập / Suy giảm / Mất kết nối / Chưa xác minh. Không tuyên bố môi trường thật khi chưa xác minh quyền.", tone: "info" },
  production: { title: "Dự báo → nhu cầu ròng", body: "Kế hoạch dựa trên dự báo có WAPE, tồn an toàn và công suất thực. Thiếu nguyên liệu thì đề xuất mua, không tự hứa giao.", tone: "warn" },
  quality: { title: "Không kiểm nghiệm = giữ lại", body: "QA không tự động cho lưu hành lô. Chỉ người có quyền và đủ hồ sơ CCP mới được cho lưu hành.", tone: "danger" },
  coldchain: { title: "Mất tín hiệu ≠ vượt ngưỡng", body: "Cảm biến ngoại tuyến được đánh dấu cũ, không suy đoán nhiệt độ. Vượt ngưỡng thật mới mở trạng thái giữ lô.", tone: "warn" },
  crm: { title: "Đồng ý trước", body: "Không dùng dữ liệu khách cho tiếp thị khi chưa có sự đồng ý. Từ chối nhận có hiệu lực ngay.", tone: "ok" },
  branches: { title: "Mỗi chi nhánh một P&L", body: "Doanh thu, hao hụt, ca trực và checklist tách theo chi nhánh. Không so sánh tuyệt đối khi quy mô khác nhau.", tone: "info" },
  procurement: { title: "PO–GRN–hóa đơn", body: "Không tự thanh toán. đối chiếu 3 chiều phải khớp trước khi ghi công nợ; chênh lệch mở hồ sơ.", tone: "warn" },
  hr: { title: "Bằng chứng trước, kết luận sau", body: "Cảnh báo SLA không phải kết luận vi phạm. Cần loại trừ lỗ hổng giám sát và ghi nhận giải trình.", tone: "info" },
  marketing: { title: "ROAS nền tảng ≠ nội bộ", body: "Ghi nhận nguồn nội bộ là nguồn chính. Số nền tảng chỉ tham khảo, có thể trùng và thổi phồng.", tone: "warn" },
  knowledge: { title: "Chỉ phiên bản hiệu lực", body: "AI chỉ dùng tài liệu đã phát hành còn hiệu lực. Tài liệu hết hạn bị loại khỏi RAG tự động.", tone: "ok" },
  incidents: { title: "Một sự cố, một người phụ trách", body: "Không tạo sự cố trùng. Mọi cập nhật vào cùng dòng thời gian, có SLA và tổng kết sau sự cố khi đóng.", tone: "danger" },
};

export default function ModulePage({ code }: { code: string }) {
  const { addToast } = useApp();
  const meta = moduleByCode[code] ?? modules[0];
  const content = moduleContents[code];
  const [tab, setTab] = useState<"overview" | "data" | "automation" | "reports" | "help">("overview");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [live, setLive] = useState(true);

  const rows = useMemo(() => content?.rows ?? [], [content]);
  const filteredRows = useMemo(() => {
    if (!content) return [];
    return rows.filter((r) => Object.entries(filters).every(([k, v]) => v === "all" || !v || String(r[k]) === v));
  }, [rows, filters, content]);

  if (!content) {
    return (
      <div>
        <PageHeader code={code} title={meta.name} description={meta.description} />
        <Card><EmptyState icon={Layers} title="Phân hệ đang được hoàn thiện" desc="Trang này chưa có cấu hình nội dung. Các phân hệ khác vẫn hoạt động bình thường." /></Card>
      </div>
    );
  }

  const note = content.extra ? extraNote[content.extra] : undefined;

  return (
    <div>
      <PageHeader
        code={code}
        title={meta.name}
        description={meta.description}
        badges={<><ToneChip label={meta.tagline} tone={meta.tone} /></>}
        actions={
          <>
            <div className="hidden sm:block"><Toggle checked={live} onChange={setLive} label="Dữ liệu trực tiếp" tone="ok" /></div>
            <button className="btn btn-sm" onClick={() => addToast({ title: "Đã làm mới", body: `${meta.name} được đồng bộ lại từ read model.`, severity: "P3" })}><RefreshCw size={13} /> Làm mới</button>
            <button className="btn btn-sm btn-primary" onClick={() => addToast({ title: "Đã mở biểu mẫu", body: `Biểu mẫu tạo mới cho ${meta.short} đã mở. Hành động nhạy cảm sẽ cần duyệt.`, severity: "P3" })}><Plus size={13} /> Tạo mới</button>
          </>
        }
      />

      {code === "M11" && <HaravanPanel />}

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {content.kpis.map((k, i) => (
          <KpiCard key={k.label} index={i} label={k.label} value={k.value} sub={k.sub} delta={k.delta} deltaTone={k.deltaTone} tone={["brand", "violet", "ok", "info"][i % 4]} icon={[TrendingUp, Layers, Gauge, Timer][i % 4]} />
        ))}
      </div>

      <div className="mt-3">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: "overview", label: "Tổng quan" },
          { id: "data", label: "Dữ liệu", count: filteredRows.length },
          { id: "automation", label: "Tự động hóa", count: content.tasks.length },
          { id: "reports", label: "Báo cáo", count: content.reports.length },
          { id: "help", label: "Trợ giúp", count: content.help.length },
        ]} />
      </div>

      {tab === "overview" && (
        <>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {content.charts.map((c) => (
              <Card key={c.title} className="overflow-hidden">
                <CardHeader title={c.title} subtitle={c.subtitle} icon={c.kind === "donut" ? CircleDollarSign : c.kind === "bar" ? BarChart3 : TrendingUp} right={<ToneChip label={envLabel[meta.env]} tone="slate" />} />
                <div className="px-2 pb-3">
                  {c.kind === "area" && <AreaChart height={220} format={c.format} series={c.series} />}
                  {c.kind === "bar" && <BarChart height={220} format={c.format} series={c.series} />}
                  {c.kind === "donut" && <DonutChart height={220} series={(c.series[0]?.points ?? []).map((p) => ({ label: p.label, value: p.value, tone: c.series[0]?.tone }))} centerLabel={c.centerLabel} centerValue={c.centerValue} />}
                </div>
              </Card>
            ))}
          </div>

          {note && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border px-4 py-3" style={{ borderColor: `color-mix(in srgb, var(--${note.tone}) 30%, transparent)`, background: `var(--${note.tone}-soft)` }}>
              <ShieldCheck size={15} className="mt-0.5 shrink-0" style={{ color: `var(--${note.tone})` }} />
              <div>
                <p className="text-[0.74rem] font-semibold" style={{ color: `var(--${note.tone})` }}>{note.title}</p>
                <p className="mt-0.5 text-[0.68rem] leading-relaxed text-ink-2">{note.body}</p>
              </div>
            </div>
          )}

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader title="Insight & đề xuất" subtitle="Từ dữ liệu hiện có, không phải văn bản trang trí" icon={Sparkles} />
              <div className="divide-y divide-line">
                {content.insights.map((ins, i) => (
                  <div key={i} className="flex items-start gap-2.5 px-4 py-3">
                    <SeverityBadge value={ins.severity} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.74rem] font-medium leading-snug text-ink">{ins.title}</p>
                      <p className="mt-0.5 text-[0.66rem] leading-relaxed text-muted">{ins.body}</p>
                      {ins.action && (
                        <button className="btn btn-sm mt-1.5" onClick={() => addToast({ title: ins.action ?? "Đã tạo đề xuất", body: ins.body, severity: ins.severity, route: meta.route })}>
                          <Zap size={11} /> {ins.action}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Cấu hình hiện hành" subtitle="Thay đổi quan trọng cần duyệt" icon={Settings2} right={<button className="btn btn-sm btn-ghost" onClick={() => addToast({ title: "Đã mở cấu hình", body: `${meta.short}: thay đổi sẽ tạo bản nháp và cần duyệt nếu ảnh hưởng vận hành.`, severity: "P3" })}><Cog size={11} /> Sửa</button>} />
              <div className="space-y-1.5 px-4 pb-4">
                {content.configs.map((c) => (
                  <div key={c.label} className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.68rem] text-muted">{c.label}</span>
                      <span className="text-[0.72rem] font-semibold text-ink">{c.value}</span>
                    </div>
                    {c.hint && <p className="mt-0.5 text-[0.6rem] text-muted">{c.hint}</p>}
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="mt-3">
            <DataTable
              columns={content.columns.map((c) => ({ key: c.key, label: c.label, kind: c.kind, subKey: c.subKey, width: c.width, align: c.align }))}
              rows={rows as unknown as Record<string, unknown>[]}
              searchKeys={content.searchKeys}
              filters={content.filters?.map((f) => ({ ...f, value: filters[f.key] ?? "all", onChange: (v) => setFilters((s) => ({ ...s, [f.key]: v })) }))}
              pageSize={6}
              exportName={`umbo-${code.toLowerCase()}`}
              footNote={`${fmtNum(rows.length)} dòng · dữ liệu ${envLabel[meta.env]}`}
            />
          </div>
        </>
      )}

      {tab === "data" && (
        <div className="mt-3">
          <DataTable
            columns={content.columns.map((c) => ({ key: c.key, label: c.label, kind: c.kind, subKey: c.subKey, width: c.width, align: c.align }))}
            rows={filteredRows as unknown as Record<string, unknown>[]}
            searchKeys={content.searchKeys}
            filters={content.filters?.map((f) => ({ ...f, value: filters[f.key] ?? "all", onChange: (v) => setFilters((s) => ({ ...s, [f.key]: v })) }))}
            pageSize={10}
            exportName={`umbo-${code.toLowerCase()}-data`}
            footNote={`${fmtNum(filteredRows.length)} / ${fmtNum(rows.length)} dòng · ${content.tableSubtitle}`}
          />
        </div>
      )}

      {tab === "automation" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Tác vụ tự động" subtitle="Tác nhân & quy trình đang chạy cho phân hệ này" icon={Bot} right={<ToneChip label={`${content.tasks.length} nhiệm vụ`} tone="slate" />} />
            <div className="divide-y divide-line">
              {content.tasks.map((t) => (
                <div key={t.name} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-soft text-violet"><Bot size={13} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[0.74rem] font-medium text-ink">{t.name}</span>
                      <StatusBadge value={t.status} />
                    </div>
                    <p className="mt-0.5 text-[0.64rem] text-muted">{t.agent} · {t.detail}</p>
                  </div>
                  {t.cost && <ToneChip label={`${t.cost} tín dụng`} tone="slate" />}
                </div>
              ))}
              {content.tasks.length === 0 && <EmptyState icon={Bot} title="Chưa có tác vụ tự động" desc="Phân hệ này chưa bật quy trình tự động." />}
            </div>
          </Card>
          <div className="space-y-3">
            <Card>
              <CardHeader title="Nguyên tắc tự động" subtitle="Không vượt quyền" icon={ShieldCheck} />
              <ul className="space-y-1.5 px-4 pb-4 text-[0.66rem] leading-relaxed text-muted">
                <li className="flex gap-1.5"><span className="text-brand">•</span> Hành động tài chính & tồn kho phải qua M13.</li>
                <li className="flex gap-1.5"><span className="text-brand">•</span> Không gọi công cụ ngoài danh sách cho phép.</li>
                <li className="flex gap-1.5"><span className="text-brand">•</span> Mọi nhiệm vụ có mã tương quan và chi phí.</li>
                <li className="flex gap-1.5"><span className="text-brand">•</span> Công tắc dừng ở M12 ngừng nhận nhiệm vụ mới.</li>
              </ul>
            </Card>
            <Card>
              <CardHeader title="Nhật ký hoạt động" subtitle="Gần nhất trong phân hệ" icon={History} />
              <div className="px-4 pb-4">
                <Timeline items={content.logs.map((l) => ({ at: l.time, title: `${l.actor} · ${actionLabel(l.action)}`, detail: `Kết quả: ${resultLabel(l.result)}`, tone: l.result === "OK" ? "ok" : l.result === "DEDUPED" ? "info" : "warn" }))} />
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Báo cáo định kỳ" subtitle="Xuất theo lịch, không gửi ngoài phạm vi" icon={FileText} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Báo cáo</th><th>Lịch</th><th>Định dạng</th><th>Lần cuối</th><th>Trạng thái</th><th></th></tr></thead>
                <tbody>
                  {content.reports.map((r) => (
                    <tr key={r.name}>
                      <td className="text-[0.72rem] font-medium text-ink">{r.name}</td>
                      <td className="text-[0.64rem] text-muted">{r.schedule}</td>
                      <td><ToneChip label={r.format} tone="info" /></td>
                      <td className="text-[0.64rem] text-muted">{r.last}</td>
                      <td><StatusBadge value={r.status} /></td>
                      <td><button className="btn btn-sm btn-ghost" onClick={() => addToast({ title: "Đã tạo báo cáo", body: `${r.name} được tạo ở chế độ xem trước, chưa gửi đi.`, severity: "P3" })}><Download size={11} /> Tạo</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Gửi & lưu trữ" subtitle="Hộp thư là bản chính, có kiểm toán" icon={Radio} />
            <div className="space-y-2 px-4 pb-4">
              {[
                ["Kênh mặc định", "Hộp thư + Thư điện tử nội bộ"],
                ["Người nhận", "Theo vai trò, không gửi ngoài"],
                ["Lưu trữ", "7 năm · mã hoá"],
                ["PII", "Đã che trong báo cáo tổng hợp"],
              ].map(([l, v]) => (
                <div key={l} className="flex items-center justify-between border-b border-line pb-1.5 text-[0.66rem] last:border-0">
                  <span className="text-muted">{l}</span>
                  <span className="text-ink-2">{v}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "help" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {content.help.map((h) => (
            <Card key={h.title}>
              <CardHeader title={h.title} subtitle="Quy trình chuẩn" icon={HelpCircle} />
              <ol className="space-y-1.5 px-4 pb-4">
                {h.steps.map((s, i) => (
                  <li key={s} className="flex items-start gap-2 text-[0.7rem] leading-relaxed text-ink-2">
                    <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-surface-3 text-[0.52rem] font-bold text-muted">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </Card>
          ))}
          <Card className="lg:col-span-2">
            <CardHeader title="Ranh giới phân hệ" subtitle="Điều hệ thống không làm" icon={AlertTriangle} />
            <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
              {[
                "Không tuyên bố kết nối môi trường thật khi chưa xác minh quyền.",
                "Không tạo dữ liệu GPS hoặc số liệu không có nguồn.",
                "Không tự thực thi hành động tài chính hoặc điều chỉnh tồn.",
                "Không hiển thị PII đầy đủ cho người không có quyền.",
                "Không gửi thông báo ngoài giờ yên tĩnh trừ P0/P1.",
                "Không sửa lịch sử kiểm toán hoặc sổ cái.",
              ].map((x) => (
                <div key={x} className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-[0.66rem] leading-snug text-ink-2">
                  <ShieldCheck size={12} className="mt-0.5 shrink-0 text-ok" /> {x}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
