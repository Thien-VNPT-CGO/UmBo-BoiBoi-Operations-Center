import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle, Archive, ArrowUpRight, CheckCircle2, Cloud, CloudUpload, Database, Download,
  FileCheck2, FolderOpen, HardDrive, History, Play, RefreshCw, RotateCcw, ShieldCheck,
  Timer, XCircle, Table2, SearchCheck, Lock, Layers, Activity, FileWarning, Clock3,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import {
  Card, CardHeader, ConfirmDialog, EmptyState, Modal, Progress, StatusBadge, Tabs, Timeline,
  ToneChip, Toggle,
} from "../components/ui";
import { useApp } from "../store/AppStore";
import { backups } from "../data/opsB";
import { dataChecks } from "../data/misc";
import { cn, fmtNum, fmtDateTime, timeAgo, minutesAgo, statusMeta } from "../lib/utils";
import type { BackupJob } from "../lib/types";

const jobTone = (s: BackupJob["status"]) =>
  s === "VERIFIED" ? "ok" : s === "FAILED" || s === "EXPIRED" ? "danger" : "info";

const kindLabel: Record<BackupJob["kind"], string> = {
  INCREMENTAL: "Tăng dần",
  FULL_SNAPSHOT: "Ảnh chụp toàn bộ",
  PG_BASEBACKUP: "Sao lưu gốc PG",
  RESTORE_DRILL: "Diễn tập khôi phục",
};

export default function DataCenter() {
  const { addToast, requirePermission } = useApp();
  const [tab, setTab] = useState<"backups" | "restore" | "quality" | "retention">("backups");
  const [selected, setSelected] = useState<BackupJob | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreStep, setRestoreStep] = useState(0);
  const [autoVerify, setAutoVerify] = useState(true);
  const [encrypt, setEncrypt] = useState(true);

  const verified = backups.filter((b) => b.status === "VERIFIED");
  const failed = backups.filter((b) => b.status === "FAILED" || b.status === "EXPIRED");
  const totalRecords = backups.reduce((s, b) => s + b.records, 0);
  const lastGood = useMemo(() => [...verified].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0], [verified]);
  const drivePct = 92;

  const startRestore = () => {
    if (!requirePermission("data.restore", "Diễn tập khôi phục")) return;
    setRestoreOpen(true);
    setRestoring(true);
    setRestoreStep(0);
    [1, 2, 3, 4, 5].forEach((n, i) => {
      window.setTimeout(() => {
        setRestoreStep(n);
        if (n === 5) {
          setRestoring(false);
          addToast({ title: "Diễn tập khôi phục hoàn tất", body: "Đã đọc lại mã kiểm tra, kiểm tra 27 bảng và đối chiếu số dòng. Không ghi đè môi trường thật.", severity: "P3", route: "/data" });
        }
      }, 800 * (i + 1));
    });
  };

  return (
    <div>
      <PageHeader
        code="M15"
        title="Trung tâm dữ liệu · Sao lưu"
        description="Sao lưu chỉ được coi là đã xác minh khi đã đọc lại và mã kiểm tra khớp. Diễn tập khôi phục chạy trên môi trường tách biệt, không ghi đè môi trường thật. Dữ liệu chất lượng thấp được gắn nhãn thay vì che giấu."
        badges={<><ToneChip label="Kiểm tra mã trước" tone="ok" dot /><ToneChip label="Drive · Hộp cát" tone="info" /></>}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => requirePermission("data.backup", "Sao lưu ngay") && addToast({ title: "Đã chạy backup", body: "Sao lưu tăng dần đã xếp hàng. Sẽ được xác minh sau khi đọc lại mã kiểm tra.", severity: "P3", route: "/data" })}>
              <CloudUpload size={13} /> Sao lưu ngay
            </button>
            <button className="btn btn-sm btn-primary" onClick={startRestore}><RotateCcw size={13} /> Diễn tập khôi phục</button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[
          { l: "Sao lưu đã xác minh", v: `${verified.length}/${backups.length}`, s: lastGood ? `gần nhất ${timeAgo(lastGood.at)}` : "chưa có", t: failed.length ? "warn" : "ok", i: ShieldCheck },
          { l: "Bản ghi được bảo vệ", v: fmtNum(totalRecords), s: "29 phân hệ · 1 danh mục", t: "brand", i: Database },
          { l: "Dung lượng Drive", v: `${drivePct}%`, s: "còn 1,4 GB trước ngưỡng", t: drivePct > 90 ? "danger" : "warn", i: Cloud },
          { l: "Diễn tập khôi phục", v: "18/11", s: "lần cuối đạt · RTO 22 phút", t: "info", i: History },
        ].map((k, i) => {
          const Icon = k.i;
          return (
            <motion.div key={k.l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card p-3.5">
              <div className="flex items-start justify-between">
                <p className="text-[0.68rem] uppercase tracking-wide text-muted">{k.l}</p>
                <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `var(--${k.t}-soft)`, color: `var(--${k.t})` }}><Icon size={12} /></span>
              </div>
              <p className="mt-1.5 font-display text-[1.4rem] font-semibold leading-none tabular text-ink">{k.v}</p>
              <p className="mt-1.5 text-[0.65rem]" style={{ color: `var(--${k.t})` }}>{k.s}</p>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-3">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: "backups", label: "Danh mục sao lưu", count: backups.length },
          { id: "restore", label: "Diễn tập khôi phục", count: 3 },
          { id: "quality", label: "Chất lượng dữ liệu", count: dataChecks.length },
          { id: "retention", label: "Thời gian lưu & Drive", count: 4 },
        ]} />
      </div>

      {tab === "backups" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.55fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Danh mục sao lưu" subtitle="Mỗi tác vụ có mã kiểm tra, số bản ghi, thư mục Drive và thời lượng" icon={Archive} right={<ToneChip label="29 phân hệ" tone="slate" />} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Tác vụ</th><th>Loại</th><th>Phân hệ</th><th>Bản ghi</th><th>Kích thước</th><th>Mã kiểm tra</th><th>Thời lượng</th><th>Trạng thái</th><th>Thời điểm</th></tr></thead>
                <tbody>
                  {backups.map((b) => (
                    <tr key={b.id} className="cursor-pointer" onClick={() => setSelected(b)}>
                      <td className="font-mono text-[0.62rem] text-muted">{b.id}</td>
                      <td className="text-[0.64rem] text-ink-2">{kindLabel[b.kind]}</td>
                      <td className="text-[0.64rem] text-muted">{b.module}</td>
                      <td className="tabular text-[0.66rem]">{fmtNum(b.records)}</td>
                      <td className="tabular text-[0.64rem] text-muted">{b.sizeMb} MB</td>
                      <td className="font-mono text-[0.58rem] text-muted">{b.checksum}</td>
                      <td className="tabular text-[0.62rem] text-muted">{b.durationSec}s</td>
                      <td><ToneChip label={statusMeta(b.status).label} tone={jobTone(b.status)} dot /></td>
                      <td className="text-[0.62rem] text-muted">{timeAgo(b.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line bg-surface-2 px-5 py-2.5 text-[0.62rem] text-muted">
              Chỉ tác vụ có mã kiểm tra đọc lại khớp mới được đánh dấu đã xác minh. Tác vụ lỗi vẫn hiển thị, không bị ẩn.
            </div>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader title="Sao lưu gần nhất" subtitle={lastGood ? fmtDateTime(lastGood.at) : "Chưa có bản sao lưu"} icon={FileCheck2} />
              {lastGood ? (
                <div className="space-y-2 px-4 pb-4">
                  {[
                    ["Tác vụ", lastGood.id],
                    ["Loại", kindLabel[lastGood.kind]],
                    ["Bản ghi", fmtNum(lastGood.records)],
                    ["Kích thước", `${lastGood.sizeMb} MB`],
                    ["Mã kiểm tra", lastGood.checksum],
                    ["Thư mục", lastGood.driveFolder],
                    ["Thời lượng", `${lastGood.durationSec}s`],
                  ].map(([l, v]) => (
                    <div key={l} className="flex items-center justify-between gap-2 border-b border-line pb-1.5 text-[0.66rem] last:border-0">
                      <span className="text-muted">{l}</span>
                      <span className="truncate font-mono text-[0.62rem] text-ink-2">{v}</span>
                    </div>
                  ))}
                  <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-ok/30 bg-ok-soft px-2.5 py-2 text-[0.62rem] text-ok">
                    <CheckCircle2 size={12} /> Đã đọc lại toàn bộ và mã kiểm tra khớp.
                  </div>
                </div>
              ) : (
                <EmptyState icon={CloudOffIcon} title="Chưa có bản sao lưu đã xác minh" desc="Chạy sao lưu và chờ xác minh mã kiểm tra." />
              )}
            </Card>

            <Card>
              <CardHeader title="Cấu hình sao lưu" subtitle="Tự động & có xác minh" icon={CloudUpload} />
              <div className="space-y-2.5 px-4 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[0.7rem] font-medium text-ink">Tự xác minh mã kiểm tra</p>
                    <p className="text-[0.6rem] text-muted">Đọc lại sau tải lên</p>
                  </div>
                  <Toggle checked={autoVerify} onChange={setAutoVerify} />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div>
                    <p className="text-[0.7rem] font-medium text-ink">Mã hoá trước khi tải lên</p>
                    <p className="text-[0.6rem] text-muted">AES-256 · khoá tách biệt</p>
                  </div>
                  <Toggle checked={encrypt} onChange={setEncrypt} tone="info" />
                </div>
                <div className="rounded-lg border border-warn/30 bg-warn-soft px-2.5 py-2 text-[0.62rem] leading-snug text-warn">
                  <AlertTriangle size={11} className="mr-1 inline" /> Drive đang ở 92%. Bản sao lưu mới có thể bị từ chối nếu vượt ngưỡng.
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "restore" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardHeader title="Diễn tập khôi phục" subtitle="Chạy trên môi trường tách biệt · không ghi đè môi trường thật" icon={RotateCcw} right={<button className="btn btn-sm btn-primary" onClick={startRestore}><Play size={12} /> Chạy diễn tập</button>} />
            <div className="px-4 pb-4">
              <div className="grid grid-cols-2 gap-2 text-[0.66rem] sm:grid-cols-4">
                {[
                  ["RTO mục tiêu", "30 phút"],
                  ["RTO thực tế", "22 phút"],
                  ["RPO", "15 phút"],
                  ["Lần cuối", "18/11"],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                    <p className="text-[0.54rem] uppercase tracking-wide text-muted">{l}</p>
                    <p className="text-[0.72rem] font-semibold text-ink">{v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-2">
                {[
                  { s: "Chọn ảnh chụp đã xác minh", d: "Chỉ chọn bản đã khớp mã kiểm tra" },
                  { s: "Khôi phục vào lược đồ tạm", d: "Không đụng lược đồ môi trường thật" },
                  { s: "Đối chiếu số dòng & khoá", d: "27 bảng · so với danh mục" },
                  { s: "Kiểm tra ứng dụng", d: "Đọc thử 12 truy vấn quan trọng" },
                  { s: "Kết luận & dọn môi trường", d: "Xoá lược đồ tạm sau khi đạt" },
                ].map((x, i) => (
                  <div key={x.s} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                    <span className={cn("grid h-5 w-5 place-items-center rounded-full text-[0.52rem] font-bold", restoring ? (restoreStep > i ? "bg-ok text-white" : restoreStep === i ? "bg-brand text-white" : "bg-surface-3 text-muted") : "bg-ok text-white")}>
                      {restoring ? (restoreStep > i ? "✓" : i + 1) : "✓"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.7rem] font-medium text-ink">{x.s}</p>
                      <p className="text-[0.58rem] text-muted">{x.d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader title="Lịch sử diễn tập" subtitle="Không tính là đạt nếu thiếu bước" icon={History} />
              <div className="space-y-2 px-4 pb-4">
                {[
                  { d: "18/11", r: "Đạt", t: "22 phút", note: "27/27 bảng khớp" },
                  { d: "04/11", r: "Đạt", t: "24 phút", note: "1 truy vấn chậm, đã ghi nhận" },
                  { d: "21/10", r: "Không đạt", t: "—", note: "Thiếu mã kiểm tra bản 20/10 · đã sửa quy trình" },
                ].map((x) => (
                  <div key={x.d} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                    <span className="text-[0.64rem] font-medium text-ink">{x.d}</span>
                    <ToneChip label={x.r} tone={x.r === "Đạt" ? "ok" : "danger"} dot />
                    <span className="text-[0.6rem] text-muted">{x.t}</span>
                    <span className="ml-auto hidden truncate text-[0.6rem] text-muted sm:block">{x.note}</span>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Nguyên tắc an toàn" subtitle="Khôi phục không bao giờ là thao tác một cú nhấp" icon={Lock} />
              <ul className="space-y-1.5 px-4 pb-4 text-[0.66rem] leading-relaxed text-muted">
                <li className="flex gap-1.5"><span className="text-brand">•</span> Không khôi phục đè môi trường thật khi chưa có phê duyệt L3.</li>
                <li className="flex gap-1.5"><span className="text-brand">•</span> Luôn khôi phục vào lược đồ tạm trước.</li>
                <li className="flex gap-1.5"><span className="text-brand">•</span> So sánh số dòng & khoá ngoại với danh mục.</li>
                <li className="flex gap-1.5"><span className="text-brand">•</span> Ghi nhật ký kiểm toán đầy đủ, kể cả diễn tập thất bại.</li>
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === "quality" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <Card className="overflow-hidden">
            <CardHeader title="Chất lượng dữ liệu" subtitle="Gắn nhãn thay vì che giấu · 8 kiểm tra" icon={SearchCheck} />
            <div className="divide-y divide-line">
              {dataChecks.map((d) => (
                <div key={d.id} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg", d.status === "OK" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn")}>
                    {d.status === "OK" ? <CheckCircle2 size={13} /> : <FileWarning size={13} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[0.72rem] font-medium text-ink">{d.name}</span>
                      <ToneChip label={statusMeta(d.status).label} tone={d.status === "OK" ? "ok" : "warn"} dot />
                      <span className="rounded bg-surface-3 px-1 py-px text-[0.56rem] text-muted">{d.owner}</span>
                    </div>
                    <p className="text-[0.62rem] text-muted">{d.detail}</p>
                  </div>
                  <span className={cn("shrink-0 text-[0.68rem] font-semibold tabular", d.status === "OK" ? "text-ok" : "text-warn")}>{d.value}</span>
                </div>
              ))}
            </div>
          </Card>
          <div className="space-y-3">
            <Card>
              <CardHeader title="Tổng quan chất lượng" subtitle="Không có PII trong nhật ký" icon={Activity} />
              <div className="space-y-2.5 px-4 pb-4">
                {[
                  { l: "Kiểm tra đạt", v: dataChecks.filter((d) => d.status === "OK").length, t: "ok" },
                  { l: "Cần xử lý", v: dataChecks.filter((d) => d.status !== "OK").length, t: "warn" },
                  { l: "Bảng có danh mục", v: 27, t: "brand" },
                  { l: "PII phát hiện trong nhật ký", v: 0, t: "ok" },
                ].map((x) => (
                  <div key={x.l} className="flex items-center justify-between rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[0.68rem]">
                    <span className="text-muted">{x.l}</span>
                    <span className="font-semibold tabular" style={{ color: `var(--${x.t})` }}>{x.v}</span>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Quy tắc xử lý" subtitle="Không tự sửa dữ liệu nghiệp vụ" icon={ShieldCheck} />
              <div className="px-4 pb-4 text-[0.64rem] leading-relaxed text-muted">
                Dữ liệu lỗi được gắn nhãn và giao cho người phụ trách phân hệ. Không tự động gộp khách trùng, không tự sửa sổ cái, không xoá nhật ký. Mọi chỉnh sửa phải qua M13.
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "retention" && (
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <Card>
            <CardHeader title="Chính sách lưu trữ" subtitle="Theo loại dữ liệu" icon={Timer} />
            <div className="space-y-1.5 px-4 pb-4 text-[0.66rem]">
              {[
                ["Đơn & thanh toán", "10 năm"],
                ["Nhật ký kiểm toán", "7 năm"],
                ["Sao lưu ngày", "35 ngày"],
                ["Sao lưu tuần", "12 tuần"],
                ["Sao lưu tháng", "24 tháng"],
                ["Nhật ký kỹ thuật", "90 ngày"],
              ].map(([l, v]) => (
                <div key={l} className="flex items-center justify-between border-b border-line pb-1.5 last:border-0">
                  <span className="text-muted">{l}</span>
                  <span className="font-medium text-ink">{v}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title="Google Drive" subtitle="Thư mục & hạn mức" icon={FolderOpen} />
            <div className="px-4 pb-4">
              <div className="flex items-center justify-between text-[0.7rem]"><span className="text-ink-2">Đã dùng</span><span className="tabular font-semibold text-ink">14,7 / 16 GB</span></div>
              <Progress value={drivePct} tone={drivePct > 90 ? "danger" : "warn"} className="mt-1.5" />
              <p className="mt-1 text-[0.6rem] text-warn">Còn 1,4 GB · cần dọn bản sao lưu cũ trước 30/11.</p>
              <div className="mt-2 space-y-1 text-[0.64rem]">
                {["/umbo/backups/daily", "/umbo/backups/weekly", "/umbo/restore-drills", "/umbo/exports"].map((f) => (
                  <div key={f} className="flex items-center gap-1.5 rounded-md bg-surface-2 px-2 py-1 font-mono text-[0.6rem] text-muted"><FolderOpen size={11} /> {f}</div>
                ))}
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Cảnh báo thời gian lưu" subtitle="Không xoá trước hạn" icon={AlertTriangle} />
            <div className="space-y-2 px-4 pb-4">
              <div className="rounded-lg border border-warn/30 bg-warn-soft px-2.5 py-2 text-[0.64rem] leading-snug text-warn">
                1 bản sao lưu quá hạn 35 ngày chưa xoá. Hệ thống đề xuất dọn nhưng không tự xoá.
              </div>
              <div className="rounded-lg border border-info/30 bg-info-soft px-2.5 py-2 text-[0.64rem] leading-snug text-info">
                Sao lưu tháng gần nhất đã xác minh. Giữ tối thiểu 24 tháng theo chính sách.
              </div>
              <button className="btn btn-sm w-full" onClick={() => addToast({ title: "Đã tạo đề xuất dọn backup", body: "Đề xuất dọn bản sao lưu quá hạn được gửi tới M13 để duyệt. Không xoá ngay.", severity: "P3", route: "/data" })}>
                <ArrowUpRight size={12} /> Tạo đề xuất dọn
              </button>
            </div>
          </Card>
        </div>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `Sao lưu ${selected.id}` : ""} subtitle={selected ? `${kindLabel[selected.kind]} · ${selected.module}` : undefined} wide
        footer={<><button className="btn" onClick={() => setSelected(null)}>Đóng</button><button className="btn btn-primary" onClick={() => { setSelected(null); startRestore(); }}><RotateCcw size={13} /> Diễn tập khôi phục từ bản này</button></>}>
        {selected && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <ToneChip label={statusMeta(selected.status).label} tone={jobTone(selected.status)} dot />
              <ToneChip label={kindLabel[selected.kind]} tone="info" />
              <ToneChip label={selected.module} tone="slate" />
            </div>
            <div className="grid grid-cols-2 gap-2 text-[0.66rem]">
              {[
                ["Thời điểm", fmtDateTime(selected.at)],
                ["Bản ghi", fmtNum(selected.records)],
                ["Kích thước", `${selected.sizeMb} MB`],
                ["Thời lượng", `${selected.durationSec}s`],
                ["Mã kiểm tra", selected.checksum],
                ["Thư mục Drive", selected.driveFolder],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                  <p className="text-[0.54rem] uppercase tracking-wide text-muted">{l}</p>
                  <p className="truncate font-mono text-[0.64rem] text-ink">{v}</p>
                </div>
              ))}
            </div>
            {selected.status !== "VERIFIED" && (
              <div className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[0.66rem] text-danger">
                <AlertTriangle size={12} className="mr-1 inline" /> Bản này chưa xác minh. Không dùng để khôi phục môi trường thật; chỉ dùng cho diễn tập có giám sát.
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={restoreOpen} onClose={() => setRestoreOpen(false)} title="Diễn tập khôi phục" subtitle="Lược đồ tạm · không ghi đè môi trường thật" wide
        footer={<button className="btn btn-primary" disabled={restoring} onClick={() => setRestoreOpen(false)}>Đóng</button>}>
        <div className="space-y-2">
          {[
            "Chọn ảnh chụp đã xác minh",
            "Khôi phục vào lược đồ tạm",
            "Đối chiếu số dòng & khoá",
            "Kiểm tra ứng dụng",
            "Kết luận & dọn môi trường",
          ].map((s, i) => (
            <div key={s} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
              <span className={cn("grid h-5 w-5 place-items-center rounded-full text-[0.52rem] font-bold", restoreStep > i ? "bg-ok text-white" : restoreStep === i ? "bg-brand text-white" : "bg-surface-3 text-muted")}>
                {restoreStep > i ? "✓" : i + 1}
              </span>
              <span className="text-[0.72rem] text-ink">{s}</span>
              {restoreStep > i && <span className="ml-auto text-[0.6rem] text-ok">hoàn tất</span>}
              {restoreStep === i && restoring && <RefreshCw size={12} className="ml-auto animate-spin text-brand" />}
            </div>
          ))}
          {!restoring && restoreStep >= 5 && (
            <div className="rounded-lg border border-ok/30 bg-ok-soft px-3 py-2 text-[0.68rem] text-ok">
              <CheckCircle2 size={13} className="mr-1 inline" /> Diễn tập đạt · 27/27 bảng khớp · RTO 22 phút · đã xoá lược đồ tạm.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

function CloudOffIcon({ size = 20, className }: { size?: number | string; className?: string }) {
  return <XCircle size={size} className={className} />;
}
