import { useMemo, useState } from "react";
import {
  AlertTriangle, ArrowRight, Boxes, Clock3, Copy, ExternalLink, Info, MapPinOff, Navigation,
  PackageCheck, Printer, RefreshCw, Route, Snowflake, ThermometerSnowflake, Truck, Zap,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { DataTable } from "../components/DataTable";
import { Card, CardHeader, Drawer, EmptyState, KpiCard, Progress, SeverityBadge, StatusBadge, Timeline, ToneChip, Toggle, EnvBadge } from "../components/ui";
import { useApp } from "../store/AppStore";
import { fmtNum, fmtVND, maskAddress, statusMeta, timeAgo, cn } from "../lib/utils";
import type { Shipment } from "../lib/types";
import { integrations } from "../data/opsA";

export default function Shipping() {
  const { state, addToast, requirePermission } = useApp();
  const [detail, setDetail] = useState<Shipment | null>(null);
  const [carrier, setCarrier] = useState("all");
  const [status, setStatus] = useState("all");
  const [coldOnly, setColdOnly] = useState(false);

  const rows = useMemo(() => state.shipments.map((s) => ({
    ...s,
    addressShort: maskAddress(s.address),
    late: new Date(s.eta).getTime() < Date.now() && s.status !== "DELIVERED",
    codLabel: s.cod > 0 ? fmtVND(s.cod) : "0₫",
  })), [state.shipments]);

  const filtered = useMemo(() => rows.filter((s) =>
    (carrier === "all" || s.carrier === carrier) &&
    (status === "all" || s.status === status) &&
    (!coldOnly || s.coldChain)
  ), [rows, carrier, status, coldOnly]);

  const late = rows.filter((s) => s.late);
  const delivering = rows.filter((s) => ["IN_TRANSIT", "DELIVERING", "PICKED_UP"].includes(s.status));
  const failed = rows.filter((s) => s.status === "FAILED_DELIVERY");
  const cold = rows.filter((s) => s.coldChain);

  const act = (title: string, body: string) => addToast({ title, body, severity: "P3", route: "/shipping" });

  return (
    <div>
      <PageHeader
        code="M06"
        title="Cổng vận chuyển"
        description="Một ý định vận đơn duy nhất cho mỗi đơn. Trước mọi lần thử lại, hệ thống tra cứu vận đơn hiện có để chống tạo trùng. GHN đang suy giảm và đã dự phòng."
        badges={<ToneChip label="Chống tạo vận đơn trùng" tone="ok" />}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => act("Đã đồng bộ mã vận đơn", "Đã tra cứu lại toàn bộ vận đơn đang mở từ bộ kết nối vận chuyển.")}><RefreshCw size={13} /> Đồng bộ tracking</button>
            <button className="btn btn-sm btn-primary" onClick={() => requirePermission("reports.export", "Gửi báo cáo vận chuyển") && act("Báo cáo 15 phút", "Báo cáo vận chuyển đã được gửi tới nhóm vận hành qua Telegram (hộp cát).")}><Zap size={13} /> Gửi báo cáo</button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Đang vận chuyển" value={String(delivering.length)} sub={`${fmtNum(state.shipments.length)} vận đơn trong phiên`} icon={Truck} tone="info" />
        <KpiCard index={1} label="Giao thất bại" value={String(failed.length)} sub="cần gọi khách / giao lại" delta="P1" deltaTone="danger" icon={AlertTriangle} tone="danger" />
        <KpiCard index={2} label="Trễ so với ETA" value={String(late.length)} sub="ETA chỉ là dự kiến" icon={Clock3} tone="warn" />
        <KpiCard index={3} label="Đơn giao lạnh" value={String(cold.length)} sub="cần thùng xốp + đá gel" icon={Snowflake} tone="violet" />
      </div>

      <div className="mt-3 grid gap-2.5 lg:grid-cols-4">
        {integrations.filter((i) => i.category === "Vận chuyển").map((i) => (
          <div key={i.id} className="card p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.78rem] font-semibold text-ink">{i.name}</span>
              <EnvBadge env={i.env} small />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <StatusBadge value={i.status} />
              <span className="text-[0.62rem] text-muted tabular">{i.latencyMs ? `${i.latencyMs}ms` : "—"}</span>
            </div>
            <p className="mt-1.5 line-clamp-2 text-[0.62rem] leading-snug text-muted">{i.note}</p>
            <div className="mt-1.5 rounded-md bg-surface-2 px-2 py-1 text-[0.6rem] text-ink-2">
              <span className="text-muted">Dự phòng: </span>{i.fallback}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3">
        <DataTable
          columns={[
            { key: "tracking", label: "Vận đơn", subKey: "orderId", width: "170px" },
            { key: "carrier", label: "Đối tác", kind: "tag" },
            { key: "customer", label: "Khách hàng" },
            { key: "addressShort", label: "Khu vực giao" },
            { key: "status", label: "Trạng thái", kind: "status" },
            { key: "codLabel", label: "COD", align: "right" },
            { key: "coldChain", label: "Lạnh", kind: "bool" },
            { key: "lastVerifiedAt", label: "Xác minh", kind: "ago" },
            { key: "attempts", label: "Lần giao", kind: "num", align: "right" },
          ]}
          rows={filtered as unknown as Record<string, unknown>[]}
          searchKeys={["tracking", "orderId", "customer", "carrier"]}
          filters={[
            { key: "carrier", label: "Đối tác", options: ["GHN", "GHTK", "Ahamove", "GrabExpress"], value: carrier, onChange: setCarrier },
            { key: "status", label: "Trạng thái", options: ["BOOKED", "PICKED_UP", "IN_TRANSIT", "DELIVERING", "DELIVERED", "FAILED_DELIVERY", "RETURNING", "RETURNED"], value: status, onChange: setStatus },
          ]}
          onRowClick={(r) => setDetail(state.shipments.find((s) => s.id === r.id) ?? null)}
          pageSize={9}
          exportName="umbo-shipments"
          toolbar={<Toggle checked={coldOnly} onChange={setColdOnly} label="Chỉ giao lạnh" tone="violet" />}
          footNote={`${fmtNum(filtered.length)} vận đơn · trạng thái hiển thị theo trạng thái gốc của đơn vị vận chuyển`}
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.1fr_1fr_1fr]">
        <Card>
          <CardHeader title="Vị trí & ETA" subtitle="Không có dữ liệu GPS thật trong bản mô phỏng" icon={MapPinOff} />
          <div className="px-4 pb-4">
            <div className="grid-lines relative grid h-[170px] place-items-center overflow-hidden rounded-xl border border-dashed border-line-strong bg-surface-2">
              <div className="absolute inset-0 opacity-40" />
              <div className="relative z-10 flex flex-col items-center gap-2 px-6 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-surface text-muted shadow-sm"><MapPinOff size={20} /></span>
                <p className="text-[0.75rem] font-semibold text-ink">Không có dữ liệu vị trí</p>
                <p className="max-w-[230px] text-[0.62rem] leading-snug text-muted">
                  Hệ thống không tạo bản đồ giả. Khi bộ nối có quyền vị trí đã xác minh, tọa độ sẽ xuất hiện kèm nguồn và thời điểm.
                </p>
              </div>
            </div>
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-[0.64rem] leading-snug text-warn">
              <Info size={13} className="mt-0.5 shrink-0" />
              ETA hiển thị theo đơn vị vận chuyển nhưng được đánh dấu “dự kiến”. Không dùng ETA để kết luận giao trễ nếu chưa có bằng chứng.
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Ngoại lệ giao hàng" subtitle="Phân tích lịch sử trước khi đề xuất" icon={AlertTriangle} />
          <div className="divide-y divide-line">
            {rows.filter((s) => s.status === "FAILED_DELIVERY" || s.late).slice(0, 4).map((s) => (
              <button key={s.id} onClick={() => setDetail(state.shipments.find((x) => x.id === s.id) ?? null)} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-surface-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-danger-soft text-danger"><Route size={13} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.73rem] font-medium text-ink">{s.tracking} · {s.customer}</p>
                  <p className="truncate text-[0.62rem] text-muted">{s.late ? "Quá ETA" : "Giao thất bại"} · {s.attempts} lần · {s.carrier}</p>
                </div>
                <StatusBadge value={s.status} />
              </button>
            ))}
            {!rows.some((s) => s.status === "FAILED_DELIVERY" || s.late) && <EmptyState icon={PackageCheck} title="Không có ngoại lệ" desc="Tất cả vận đơn trong bộ lọc đang đúng tiến độ." />}
          </div>
        </Card>

        <Card>
          <CardHeader title="Chuỗi lạnh khi giao" subtitle="Nhiệt độ phải được giữ từ kho tới khách" icon={ThermometerSnowflake} />
          <div className="px-4 pb-4">
            <div className="space-y-2">
              {[
                { l: "Đơn giao lạnh hôm nay", v: `${cold.length} / ${rows.length}` },
                { l: "Có thùng xốp + đá gel", v: "100% theo danh mục kiểm" },
                { l: "Quá 4 giờ ngoài kho", v: "0" },
                { l: "Cảm biến xe lạnh", v: "1 cũ · cần đo bù" },
              ].map((x) => (
                <div key={x.l} className="flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-[0.7rem]">
                  <span className="text-muted">{x.l}</span>
                  <span className="font-semibold text-ink">{x.v}</span>
                </div>
              ))}
            </div>
            <div className="mt-2.5 rounded-lg border border-info/30 bg-info-soft p-2.5 text-[0.62rem] leading-snug text-info">
              Nếu nhiệt độ vượt ngưỡng, vận đơn bị đánh dấu và QA quyết định thu hồi. Không tự mở khóa lô.
            </div>
          </div>
        </Card>
      </div>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Vận đơn ${detail.tracking}` : "Vận đơn"}
        subtitle={detail ? `${detail.orderId} · ${detail.carrier} · ${detail.service}` : undefined}
        width="540px"
        footer={
          <>
            <button className="btn" onClick={() => act("Đã tra cứu lại", "Đã tra cứu vận đơn hiện có trước khi cho phép retry.")}><RefreshCw size={13} /> Tra cứu</button>
            <button className="btn btn-primary" onClick={() => requirePermission("shipping.book", "Đề xuất giao lại") && act("Đề xuất giao lại", "Đã tạo đề xuất giao lại. Lịch sử giao và chi phí được đính kèm để duyệt.")}><Navigation size={13} /> Đề xuất giao lại</button>
          </>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge value={detail.status} />
              {detail.coldChain && <ToneChip label="Giao lạnh" tone="violet" dot />}
              <ToneChip label={`${detail.attempts} lần giao`} tone={detail.attempts > 1 ? "danger" : "slate"} />
              <ToneChip label={detail.carrier} tone="info" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { l: "Khách hàng", v: detail.customer },
                { l: "Chi nhánh", v: detail.branchId },
                { l: "COD", v: detail.cod ? fmtVND(detail.cod) : "0₫" },
                { l: "Phí giao", v: fmtVND(detail.fee) },
                { l: "ETA (dự kiến)", v: new Date(detail.eta).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) },
                { l: "Xác minh cuối", v: timeAgo(detail.lastVerifiedAt) },
              ].map((x) => (
                <div key={x.l} className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5">
                  <p className="text-[0.58rem] uppercase tracking-wide text-muted">{x.l}</p>
                  <p className="text-[0.72rem] font-medium text-ink">{x.v}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-line p-3">
              <p className="mb-1 text-[0.7rem] font-semibold text-ink">Địa chỉ giao (đã che)</p>
              <p className="text-[0.72rem] text-ink-2">{maskAddress(detail.address)}</p>
              <p className="mt-1 text-[0.6rem] text-muted">Chỉ hiển thị khu vực. Người có quyền mở chi tiết đầy đủ và được ghi nhật ký kiểm toán.</p>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><Route size={13} className="text-info" /> Hành trình</p>
              {detail.events.length ? (
                <Timeline items={detail.events.map((e) => ({
                  at: e.at,
                  title: `${statusMeta(e.status).label} · ${e.raw}`,
                  detail: `${e.note} · nguồn: ${e.source}`,
                  tone: e.status === "FAILED_DELIVERY" ? "danger" : e.status === "DELIVERED" ? "ok" : "info",
                }))} />
              ) : (
                <EmptyState icon={Truck} title="Chưa có sự kiện vận đơn" desc="Vận đơn chưa được đơn vị vận chuyển quét hoặc chưa tạo." />
              )}
            </div>

            <div className="rounded-lg border border-line bg-surface-2 p-3">
              <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-ink"><MapPinOff size={13} /> Vị trí hiện tại</p>
              <p className="mt-1 text-[0.66rem] leading-snug text-muted">
                Không có dữ liệu vị trí từ đơn vị vận chuyển. Hệ thống không suy đoán hoặc vẽ đường đi. Dùng trạng thái và sự kiện tracking làm nguồn chính.
              </p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
