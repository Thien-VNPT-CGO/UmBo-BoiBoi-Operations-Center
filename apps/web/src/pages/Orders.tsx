import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  ArrowRight, Banknote, Boxes, CalendarClock, CircleAlert, Clock3, Copy, CreditCard,
  Hash, Mail, MapPin, PackageCheck, Phone, Printer, ReceiptText, RefreshCw, RotateCcw, SearchCheck,
  ShieldCheck, ShoppingBag, Store, StickyNote, Tag, Truck, User,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { DataTable } from "../components/DataTable";
import { Card, CardHeader, Drawer, KpiCard, StatusBadge, ToneChip, Timeline, EmptyState } from "../components/ui";
import { FeatureGate, FeatureMaintenanceNotice } from "../components/MaintenanceGate";
import { useApp } from "../store/AppStore";
import { fmtDateTime, fmtNum, fmtVND, maskAddress, maskEmail, maskPhone, timeAgo, cn, channelLabel } from "../lib/utils";
import { buildShipmentRows, channelKeyOf, formatWeight } from "../lib/shipping";
import { useShippingTransitionLog } from "../lib/shippingLog";
import { FulfillmentCard, ShippingFeeSummary } from "../components/ShippingDetail";
import { ShippingLog } from "../components/ShippingLog";
import type { Order } from "../lib/types";

const BRAND_OPTIONS = [
  { id: "UMBO", name: "Ụm Bò Milk" },
  { id: "BOIBOI", name: "Bối Bối" },
] as const;

const brandName = (brand: Order["brand"]) => (brand === "UMBO" ? "Ụm Bò Milk" : "Bối Bối");

/** Đơn Haravan do hệ thống ghi nhận; chỉ dùng khi nguồn không trả người tạo đơn. */
function orderOwner(o: Order) {
  if (o.channel === "AI Chat") return "AI bán hàng · chờ người duyệt";
  if (o.channel === "Haravan") return "Chưa ghi nhận người tạo";
  return "Chưa phân công";
}

/** Hiển thị trạng thái gốc của nguồn, giữ nguyên để đối soát. */
const rawStatusLabel = (value?: string) => (value ? value.replaceAll("_", " ") : "—");

function OrderFact({
  label, value, icon: Icon, mono,
}: { label: string; value: ReactNode; icon?: ComponentType<{ size?: number | string; className?: string }>; mono?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface-2 px-2.5 py-2">
      <p className="flex items-center gap-1 text-[0.58rem] font-medium uppercase tracking-wide text-muted">
        {Icon && <Icon size={11} />} {label}
      </p>
      <p className={cn("mt-0.5 break-words text-[0.72rem] font-medium text-ink", mono && "font-mono text-[0.66rem]")}>{value || "—"}</p>
    </div>
  );
}

export default function Orders() {
  const { state, addToast, requirePermission, haravan, syncHaravan, can } = useApp();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailFallback, setDetailFallback] = useState<Order | null>(null);
  const [hideContact, setHideContact] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [payFilter, setPayFilter] = useState<string>("all");
  const [shipFilter, setShipFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [brandFilter, setBrandFilter] = useState<string>("all");
  const scope = state.brandScope;
  const customers = state.customers;
  const live = haravan.status === "CONNECTED" || (haravan.status === "ERROR" && haravan.orderCount > 0);

  const enriched = useMemo(() => state.orders.map((o) => {
    const c = customers.find((x) => x.id === o.customerId);
    return {
      ...o,
      brandLabel: brandName(o.brand),
      customerName: c?.name ?? "Khách lẻ",
      customerCode: c?.code ?? "—",
      phone: c?.phone ?? "",
      owner: orderOwner(o),
      ownerName: o.ownerName ?? orderOwner(o),
      branchName: o.branchName ?? o.branchId,
      channelName: o.channelName ?? channelLabel(o.channel),
      itemCount: o.items.reduce((s, i) => s + i.qty, 0),
      itemSummary: o.items.map((i) => `${i.qty}× ${i.name}`).join(" · "),
      axes: `${o.status} / ${o.payment} / ${o.shipping}`,
    } as unknown as Order & Record<string, unknown>;
  }), [state.orders, customers]);

  /** Dòng kiện giao dùng cho nhật ký vận chuyển realtime (M02). */
  const shipmentRows = useMemo(() => buildShipmentRows(state.orders), [state.orders]);
  const shippingLog = useShippingTransitionLog(shipmentRows);

  const rows = useMemo(() => enriched.filter((o) =>
    (scope === "ALL" || o.brand === scope) &&
    (brandFilter === "all" || o.brand === brandFilter) &&
    (statusFilter === "all" || o.status === statusFilter) &&
    (payFilter === "all" || o.payment === payFilter) &&
    (shipFilter === "all" || o.shipping === shipFilter) &&
    (channelFilter === "all" || o.channelName === channelFilter)
  ), [enriched, scope, brandFilter, statusFilter, payFilter, shipFilter, channelFilter]);

  /** Kênh lấy đúng nhãn Haravan đang trả về (POS, Website, Harasocial, Zalo…). */
  const channelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const o of enriched) {
      if (scope !== "ALL" && o.brand !== scope) continue;
      if (brandFilter !== "all" && o.brand !== brandFilter) continue;
      const name = o.channelName ?? channelLabel(o.channel);
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [enriched, scope, brandFilter]);

  const anomalies = useMemo(() => {
    const out: { order: Order; kind: string; reason: string; tone: string; owner: string }[] = [];
    const seen = new Map<string, string>();
    for (const o of state.orders) {
      if (scope !== "ALL" && o.brand !== scope) continue;
      const ageH = (Date.now() - +new Date(o.createdAt)) / 3_600_000;
      if (["CONFIRMED", "PROCESSING", "READY_TO_SHIP"].includes(o.status) && ageH > 3) {
        out.push({ order: o, kind: "Quá hạn xử lý", reason: `Đã ${Math.floor(ageH)} giờ chưa chuyển bước`, tone: "warn", owner: `Kho ${o.branchName ?? o.branchId}` });
      }
      if (o.status === "AWAITING_CUSTOMER" && ageH > 1.5) {
        out.push({ order: o, kind: "Bỏ sót xác nhận", reason: "Khách chưa được xác nhận lại", tone: "danger", owner: "Nhân viên hội thoại phụ trách" });
      }
      const key = `${o.customerId}-${o.total}`;
      if (seen.has(key)) {
        out.push({ order: o, kind: "Nghi trùng đơn", reason: `Cùng giá trị với ${seen.get(key)}`, tone: "danger", owner: "Vận hành" });
      } else {
        seen.set(key, o.id);
      }
    }
    return out.slice(0, 6);
  }, [state.orders, scope]);

  const counts = useMemo(() => ({
    processing: state.orders.filter((o) => ["CONFIRMED", "PROCESSING", "READY_TO_SHIP"].includes(o.status)).length,
    unpaid: state.orders.filter((o) => ["UNPAID", "PARTIAL"].includes(o.payment)).length,
    failed: state.orders.filter((o) => o.shipping === "FAILED_DELIVERY").length,
    risk: state.orders.filter((o) => o.risk === "HIGH").length,
  }), [state.orders]);

  const detail = detailId
    ? state.orders.find((o) => o.id === detailId) ?? (detailFallback?.id === detailId ? detailFallback : null)
    : null;
  const openDetail = (order: Order | null) => {
    setDetailId(order?.id ?? null);
    setDetailFallback(order);
  };
  const selectedCustomer = detail ? customers.find((c) => c.id === detail.customerId) : null;
  const selectedShipment = detail ? state.shipments.find((s) => s.orderId === detail.id) : null;

  /** Quyền xem dữ liệu liên hệ đầy đủ: chỉ vai trò có thao tác trên đơn mới thấy PII. */
  const canViewContact = can("orders.update") || can("orders.export") || can("orders.refund");
  const showFullContact = canViewContact && !hideContact;

  const itemsTotal = detail ? detail.items.reduce((sum, item) => sum + item.price * item.qty, 0) : 0;
  const totalQty = detail ? detail.items.reduce((sum, item) => sum + item.qty, 0) : 0;
  const hasSourceTotals = detail ? detail.subtotal !== undefined : false;
  const estimatedFee = detail ? detail.shippingFeeEstimated ?? detail.shippingFee ?? selectedShipment?.fee ?? 0 : 0;
  const actualFee = detail?.shippingFeeActual;
  const feeGap = actualFee === undefined ? null : actualFee - estimatedFee;
  const grandTotal = detail ? (hasSourceTotals ? detail.total : detail.total + estimatedFee) : 0;
  const contactPhone = selectedCustomer?.phone || detail?.address?.phone || "";
  const contactEmail = selectedCustomer?.email || detail?.email || "";
  const contactAddress = detail?.address?.full || selectedShipment?.address || selectedCustomer?.city || "";
  const relatedIncidents = detail
    ? state.incidents.filter((inc) => inc.related.includes(detail.id) || inc.related.includes(detail.haravanId))
    : [];

  useEffect(() => {
    setHideContact(false);
  }, [detailId]);

  const act = (label: string, body: string) => addToast({ title: label, body, severity: "P3", route: "/orders" });

  return (
    <div>
      <PageHeader
        code="M02"
        title="Haravan & Đơn hàng"
        description="Mỗi đơn có 3 trục trạng thái độc lập: đơn hàng, thanh toán và vận chuyển. Không gộp thành một enum để tránh mất thông tin vận hành."
        badges={
          <>
            <ToneChip label="Webhook 6 chủ đề" tone="info" />
            <ToneChip
              label={live
                ? haravan.status === "ERROR"
                  ? "Haravan · lỗi"
                  : haravan.realtime.state === "live"
                    ? "Haravan · realtime"
                    : "Haravan LIVE"
                : "Chưa kết nối"}
              tone={live ? (haravan.status === "ERROR" ? "warn" : "ok") : "slate"}
              dot
            />
            <ToneChip label={scope === "ALL" ? "2 thương hiệu" : scope === "UMBO" ? "Ụm Bò Milk" : "Bối Bối"} tone={scope === "ALL" ? "slate" : scope === "UMBO" ? "brand" : "violet"} />
          </>
        }
        actions={
          <>
            <FeatureGate module="M02" feature="sync">
              <button
                className="btn btn-sm"
                disabled={haravan.status === "SYNCING"}
                onClick={() => void syncHaravan({ notify: true })}
                title={live ? `Đồng bộ lần cuối ${haravan.lastSyncAt ? new Date(haravan.lastSyncAt).toLocaleTimeString("vi-VN") : ""}` : "Kết nối Haravan để lấy dữ liệu thật"}
              >
                <RefreshCw size={13} className={haravan.status === "SYNCING" ? "animate-spin" : undefined} /> Haravan
              </button>
            </FeatureGate>
            <FeatureGate module="M02" feature="export">
              <button className="btn btn-sm" onClick={() => requirePermission("reports.export", "Xuất đối soát đơn hàng") && act("Đã tạo file đối soát", "Bản xuất đơn hôm nay đã được tạo theo bộ lọc hiện tại.")}><ReceiptText size={13} /> Đối soát</button>
            </FeatureGate>
            <FeatureGate module="M02" feature="create">
              <button className="btn btn-sm btn-primary" onClick={() => requirePermission("orders.update", "Tạo đơn thủ công") && act("Tạo đơn thủ công", "Form tạo đơn chỉ tạo nháp; cần xác nhận khách trước khi gửi Haravan.")}><ShoppingBag size={13} /> Tạo đơn</button>
            </FeatureGate>
          </>
        }
      />

      <FeatureMaintenanceNotice module="M02" />

      {haravan.status === "ERROR" && haravan.error && (
        <div className="mt-2 flex items-start gap-2 rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-[0.68rem]">
          <CircleAlert size={14} className="mt-0.5 shrink-0 text-warn" />
          <p className="text-ink-2"><span className="font-semibold text-warn">Đồng bộ Haravan:</span> {haravan.error}{haravan.hint ? ` — ${haravan.hint}` : ""}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Đơn từ Haravan" value={fmtNum(state.orders.length)} sub={haravan.realtime.state === "live" ? `Realtime · cập nhật ${haravan.realtime.lastEventAt ? timeAgo(haravan.realtime.lastEventAt) : "vừa xong"}` : haravan.lastSyncAt ? `Đồng bộ ${new Date(haravan.lastSyncAt).toLocaleTimeString("vi-VN")}` : "đang chờ đồng bộ"} delta={haravan.realtime.state === "live" ? "REALTIME" : "LIVE"} deltaTone="ok" icon={ShoppingBag} tone="brand" />
        <KpiCard index={1} label="Đang xử lý" value={String(counts.processing)} sub="cần soạn & đặt vận chuyển" icon={Boxes} tone="violet" />
        <KpiCard index={2} label="Chưa thu tiền" value={String(counts.unpaid)} sub="COD / chuyển khoản" delta="P1" deltaTone="danger" icon={Banknote} tone="warn" />
        <KpiCard index={3} label="Giao thất bại" value={String(counts.failed)} sub="cần liên hệ lại" icon={RotateCcw} tone="danger" />
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {[
          { title: "Trục đơn hàng", desc: "Nháp → Chờ khách xác nhận → Đã xác nhận → Đang xử lý → Sẵn sàng giao → Hoàn tất", tone: "brand", icon: ShoppingBag },
          { title: "Trục thanh toán", desc: "Chưa thanh toán → Thanh toán một phần → Đã thanh toán → Chờ hoàn tiền → Đã hoàn tiền (độc lập với giao hàng)", tone: "ok", icon: Banknote },
          { title: "Trục vận chuyển", desc: "Chưa tạo vận đơn → Đã tạo vận đơn → Đã lấy hàng → Đang vận chuyển → Giao thành công / Giao thất bại", tone: "info", icon: Truck },
        ].map((x) => {
          const Icon = x.icon;
          return (
            <div key={x.title} className="flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `var(--${x.tone}-soft)`, color: `var(--${x.tone})` }}><Icon size={15} /></span>
              <div className="min-w-0">
                <p className="text-[0.74rem] font-semibold text-ink">{x.title}</p>
                <p className="mt-0.5 text-[0.62rem] leading-snug text-muted">{x.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3">
        <DataTable
          columns={[
            { key: "id", label: "Mã đơn", subKey: "haravanId", width: "170px" },
            { key: "brandLabel", label: "Thương hiệu", kind: "tag" },
            { key: "customerName", label: "Khách hàng", subKey: "customerCode" },
            { key: "branchName", label: "Chi nhánh" },
            { key: "channelName", label: "Kênh", kind: "tag" },
            { key: "ownerName", label: "Phụ trách" },
            { key: "status", label: "Đơn hàng", kind: "status" },
            { key: "payment", label: "Thanh toán", kind: "status" },
            { key: "shipping", label: "Vận chuyển", kind: "status" },
            { key: "shippingFeeEstimated", label: "Phí tạm tính", kind: "money", align: "right" },
            { key: "shippingFeeActual", label: "Phí chính thức", kind: "money", align: "right" },
            { key: "total", label: "Giá trị", kind: "money", align: "right" },
            { key: "createdAt", label: "Tạo lúc", kind: "ago" },
          ]}
          rows={rows as unknown as Record<string, unknown>[]}
          searchKeys={["id", "haravanId", "customerName", "customerCode", "branchName", "channelName", "ownerName", "brandLabel"]}
          filters={[
            { key: "brand", label: "Thương hiệu", options: BRAND_OPTIONS.map((b) => b.name), value: brandFilter, onChange: setBrandFilter },
            { key: "status", label: "Đơn", options: ["DRAFT", "AWAITING_CUSTOMER", "CONFIRMED", "PROCESSING", "READY_TO_SHIP", "FULFILLED", "CANCELLED"], value: statusFilter, onChange: setStatusFilter },
            { key: "payment", label: "Thanh toán", options: ["UNPAID", "PARTIAL", "PAID", "REFUND_PENDING", "REFUNDED"], value: payFilter, onChange: setPayFilter },
            { key: "shipping", label: "Vận chuyển", options: ["NOT_BOOKED", "BOOKED", "PICKUP_PENDING", "PICKED_UP", "IN_TRANSIT", "DELIVERING", "DELIVERED", "FAILED_DELIVERY", "RETURN_REQUESTED", "RETURNING", "RETURNED", "CANCELLED"], value: shipFilter, onChange: setShipFilter },
            { key: "channel", label: "Kênh", options: channelOptions, value: channelFilter, onChange: setChannelFilter },
          ]}
          onRowClick={(r) => openDetail(state.orders.find((o) => o.id === r.id) ?? null)}
          pageSize={10}
          exportName="umbo-orders"
          footNote={`${fmtNum(rows.length)} đơn · PII được che trong danh sách`}
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Bất thường đơn hàng" subtitle="Bỏ sót xác nhận · quá hạn xử lý · nghi trùng — luôn có người chịu trách nhiệm" icon={CircleAlert} right={<ToneChip label={`${anomalies.length} cần xử lý`} tone={anomalies.length ? "danger" : "ok"} />} />
          <div className="divide-y divide-line">
            {anomalies.map((a, i) => {
              const c = customers.find((x) => x.id === a.order.customerId);
              return (
                <button key={`${a.order.id}-${i}`} onClick={() => openDetail(a.order)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `var(--${a.tone}-soft)`, color: `var(--${a.tone})` }}>
                    <CircleAlert size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.76rem] font-medium text-ink">{a.order.id} · {c?.name}</p>
                    <p className="truncate text-[0.64rem] text-muted">{a.kind} — {a.reason} · {fmtVND(a.order.total)}</p>
                    <p className="truncate text-[0.58rem] text-muted">Phụ trách: {a.owner}</p>
                  </div>
                  <ToneChip label={a.kind} tone={a.tone} />
                  <ArrowRight size={13} className="shrink-0 text-muted" />
                </button>
              );
            })}
            {anomalies.length === 0 && <EmptyState icon={SearchCheck} title="Không có bất thường" desc="Tất cả đơn trong phạm vi đang xử lý đúng hạn và không trùng." />}
          </div>
        </Card>
        <Card>
          <CardHeader title="Kiểm soát chất lượng dữ liệu" subtitle="Không để đơn thiếu external ID hoặc ghi trùng" icon={SearchCheck} />
          <div className="space-y-2 px-4 pb-4">
            {[
              { l: "Đơn trong phiên hôm nay", v: state.orders.length, ok: true },
              { l: "Thiếu Haravan ID", v: state.orders.filter((o) => !o.haravanId).length, ok: true },
              { l: "Webhook trùng đã loại bỏ", v: 6, ok: true },
              { l: "Đơn không gắn được ghi nhận nguồn", v: 12, ok: false, note: "Vẫn hiển thị nhưng gắn nhãn chưa gán nguồn" },
            ].map((r) => (
              <div key={r.l} className="flex items-start justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[0.72rem] text-ink-2">{r.l}</p>
                  {r.note && <p className="text-[0.58rem] text-muted">{r.note}</p>}
                </div>
                <span className={cn("shrink-0 text-[0.75rem] font-semibold tabular", r.ok ? "text-ok" : "text-warn")}>{r.v}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* order detail drawer */}
      <Drawer
        open={!!detail}
        onClose={() => openDetail(null)}
        title={detail ? `Đơn ${detail.id}` : "Chi tiết đơn"}
        subtitle={detail ? `${detail.channelName ?? channelLabel(detail.channel)} · ${detail.branchName ?? detail.storeLabel ?? detail.branchId} · Tạo ${fmtDateTime(detail.createdAt)}` : undefined}
        width="720px"
        footer={
          <>
            <button
              className="btn"
              onClick={() => {
                if (!detail) return;
                void navigator.clipboard?.writeText(detail.id).catch(() => {});
                act("Đã sao chép mã đơn", `Mã ${detail.id} đã được sao chép vào clipboard.`);
              }}
            >
              <Copy size={13} /> Sao chép mã
            </button>
            <FeatureGate module="M02" feature="update">
              <button className="btn" onClick={() => act("Đã in phiếu", "Phiếu soạn hàng được tạo ở chế độ xem trước.")}><Printer size={13} /> In phiếu</button>
            </FeatureGate>
            <FeatureGate module="M02" feature="update">
              <button className="btn btn-primary" onClick={() => requirePermission("orders.update", "Chuyển đơn sang xử lý") && act("Đã chuyển xử lý", "Hệ thống giữ hàng FEFO và thông báo cho kho. Không tạo vận đơn trước 07:00.")}>
                <PackageCheck size={13} /> Xác nhận & giữ hàng
              </button>
            </FeatureGate>
          </>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge value={detail.status} />
              <StatusBadge value={detail.payment} />
              <StatusBadge value={detail.shipping} />
              <ToneChip label={brandName(detail.brand)} tone={detail.brand === "UMBO" ? "brand" : "violet"} />
              {detail.risk && <ToneChip label={`Rủi ro ${detail.risk}`} tone={detail.risk === "HIGH" ? "danger" : "warn"} />}
              <ToneChip label={detail.channelName ?? channelLabel(detail.channel)} tone="info" />
              {detail.storeLabel && <ToneChip label={detail.storeLabel} tone="slate" />}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <OrderFact label="Chi nhánh" value={detail.branchName ?? detail.branchId} icon={Store} />
              <OrderFact label="Cửa hàng" value={detail.storeLabel ?? "—"} icon={ShoppingBag} />
              <OrderFact label="Ngày tạo" value={fmtDateTime(detail.createdAt)} icon={CalendarClock} />
              <OrderFact label="Hạn xử lý (SLA)" value={detail.slaDueAt ? fmtDateTime(detail.slaDueAt) : "—"} icon={Clock3} />
            </div>

            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[0.8rem] font-semibold text-ink">{selectedCustomer?.name ?? detail.address?.name ?? "Khách lẻ"}</p>
                  <p className="text-[0.68rem] text-muted">
                    {selectedCustomer?.code ?? "—"} · {selectedCustomer?.tier ?? "—"} · {fmtNum(selectedCustomer?.orders ?? 0)} đơn · chi tiêu {fmtVND(selectedCustomer?.spend ?? 0)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  {canViewContact ? (
                    <button className="btn btn-sm" onClick={() => setHideContact((v) => !v)}>
                      {hideContact ? "Hiện liên hệ" : "Ẩn liên hệ"}
                    </button>
                  ) : (
                    <ToneChip label="PII che theo quyền" tone="slate" />
                  )}
                  <button className="btn btn-sm" onClick={() => act("Đã mở hồ sơ khách", "Hồ sơ CRM mở trong chế độ xem chi tiết.")}><User size={12} /> CRM</button>
                </div>
              </div>
              <div className="mt-2 grid gap-1.5 text-[0.7rem] text-ink-2 sm:grid-cols-2">
                <span className="flex items-center gap-1.5">
                  <Phone size={12} className="text-muted" />
                  {contactPhone ? (showFullContact ? contactPhone : maskPhone(contactPhone)) : "Chưa có số điện thoại"}
                  {contactPhone && !showFullContact && <span className="text-[0.6rem] text-muted">(đã che)</span>}
                </span>
                <span className="flex items-center gap-1.5">
                  <Mail size={12} className="text-muted" />
                  {contactEmail ? (showFullContact ? contactEmail : maskEmail(contactEmail)) : "Chưa có email"}
                </span>
                <span className="flex items-start gap-1.5 sm:col-span-2">
                  <MapPin size={12} className="mt-0.5 shrink-0 text-muted" />
                  {contactAddress ? (showFullContact ? contactAddress : maskAddress(contactAddress)) : "Chưa có địa chỉ giao hàng"}
                </span>
                <span className="flex items-center gap-1.5">
                  <User size={12} className="text-muted" /> Người nhận: <span className="font-medium text-ink">{detail.address?.name || selectedCustomer?.name || "—"}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <User size={12} className="text-muted" /> Phụ trách: <span className="font-medium text-ink">{detail.ownerName ?? orderOwner(detail)}</span>
                </span>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[0.72rem] font-semibold text-ink">Sản phẩm · {detail.items.length} dòng · {fmtNum(totalQty)} món</p>
                {detail.items.some((item) => item.lot) && <ToneChip label="Có lô FEFO" tone="info" />}
              </div>
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="table-base">
                  <thead><tr><th>Sản phẩm</th><th className="text-right">SL</th><th className="text-right">Đơn giá</th><th className="text-right">Thành tiền</th></tr></thead>
                  <tbody>
                    {detail.items.map((it) => (
                      <tr key={`${it.sku}-${it.lot ?? ""}`}>
                        <td>
                          <div className="flex items-center gap-2">
                            {it.image ? (
                              <img src={it.image} alt={it.name} className="h-9 w-9 shrink-0 rounded-md border border-line object-cover" loading="lazy" />
                            ) : (
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-surface-3 text-muted"><ShoppingBag size={14} /></span>
                            )}
                            <div className="min-w-0">
                              <div className="font-medium text-ink">{it.name}</div>
                              <div className="text-[0.62rem] text-muted">
                                {it.sku}
                                {it.variant ? ` · ${it.variant}` : ""}
                                {it.lot ? ` · lô ${it.lot}` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="text-right tabular">{it.qty}</td>
                        <td className="text-right tabular">{fmtVND(it.price)}</td>
                        <td className="text-right tabular font-medium text-ink">{fmtVND(it.price * it.qty)}</td>
                      </tr>
                    ))}
                    {detail.items.length === 0 && (
                      <tr><td colSpan={4} className="py-6 text-center text-[0.7rem] text-muted">Đơn chưa có dòng hàng từ nguồn.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-2 space-y-1 rounded-xl border border-line bg-surface-2 px-3 py-2 text-[0.72rem]">
                <div className="flex justify-between text-muted"><span>Tiền hàng (theo dòng)</span><span className="tabular">{fmtVND(itemsTotal)}</span></div>
                {(detail.discount ?? 0) > 0 && (
                  <div className="flex justify-between text-muted"><span>Giảm giá</span><span className="tabular text-ok">−{fmtVND(detail.discount ?? 0)}</span></div>
                )}
                {(detail.tax ?? 0) > 0 && (
                  <div className="flex justify-between text-muted"><span>Thuế</span><span className="tabular">{fmtVND(detail.tax ?? 0)}</span></div>
                )}
                <div className="flex justify-between text-muted"><span>Phí ship tạm tính</span><span className="tabular">{fmtVND(estimatedFee)}</span></div>
                <div className="flex justify-between text-muted">
                  <span>Phí ship chính thức</span>
                  <span className={cn("tabular", actualFee === undefined ? "text-muted" : "text-ink-2")}>
                    {actualFee === undefined ? "Chưa có từ hãng" : fmtVND(actualFee)}
                  </span>
                </div>
                {feeGap !== null && feeGap !== 0 && (
                  <div className="flex justify-between text-[0.68rem]">
                    <span className="text-muted">Chênh lệch phí ship</span>
                    <span className={cn("tabular font-medium", feeGap > 0 ? "text-warn" : "text-ok")}>
                      {feeGap > 0 ? "+" : "−"}{fmtVND(Math.abs(feeGap))}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-1 font-semibold text-ink">
                  <span>{hasSourceTotals ? "Tổng đơn (Haravan)" : "Tổng thu"}</span>
                  <span className="tabular">{fmtVND(grandTotal)}</span>
                </div>
                {detail.cod > 0 && <div className="flex justify-between text-[0.68rem] text-warn"><span>COD cần thu</span><span className="tabular">{fmtVND(detail.cod)}</span></div>}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><CreditCard size={13} className="text-ok" /> Thanh toán</p>
                <div className="space-y-1.5 text-[0.7rem]">
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Trạng thái</span><StatusBadge value={detail.payment} /></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Phương thức</span><span className="font-medium text-ink">{detail.paymentMethod || "Chưa ghi nhận"}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Trạng thái gốc</span><span className="font-mono text-[0.66rem] text-ink-2">{rawStatusLabel(detail.financialStatus)}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">COD</span><span className={cn("tabular", detail.cod > 0 ? "font-medium text-warn" : "text-ink-2")}>{detail.cod > 0 ? fmtVND(detail.cod) : "Không thu hộ"}</span></div>
                </div>
              </div>

              <div className="rounded-xl border border-line p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><Truck size={13} className="text-info" /> Vận chuyển</p>
                <div className="space-y-1.5 text-[0.7rem]">
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Trạng thái</span><StatusBadge value={detail.shipping} /></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Trạng thái gốc</span><span className="font-mono text-[0.66rem] text-ink-2">{rawStatusLabel(detail.fulfillmentStatus)}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-muted">Fulfillment</span><span className="font-medium text-ink">{fmtNum(detail.fulfillmentCount ?? 0)} kiện</span></div>
                  {detail.shippingMethod && (
                    <div className="flex items-center justify-between gap-2"><span className="text-muted">Hình thức giao</span><span className="font-medium text-ink">{detail.shippingMethod}{detail.shippingMethodCode && detail.shippingMethodCode !== detail.shippingMethod ? ` · ${detail.shippingMethodCode}` : ""}</span></div>
                  )}
                  {(detail.shippingWeight ?? 0) > 0 && (
                    <div className="flex items-center justify-between gap-2"><span className="text-muted">Tổng khối lượng</span><span className="font-medium text-ink">{formatWeight(detail.shippingWeight ?? 0)}</span></div>
                  )}
                  {(detail.codActual ?? 0) > 0 && (
                    <div className="flex items-center justify-between gap-2"><span className="text-muted">COD theo kiện</span><span className="tabular font-medium text-warn">{fmtVND(detail.codActual ?? 0)}</span></div>
                  )}
                  {selectedShipment && (
                    <>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">Đối tác</span><span className="font-medium text-ink">{selectedShipment.carrier} · {selectedShipment.service}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">Mã vận đơn</span><span className="font-mono text-[0.66rem] text-ink-2">{selectedShipment.tracking}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">Phí giao</span><span className="tabular font-medium text-ink">{fmtVND(selectedShipment.fee)}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">Số lần giao</span><span className="font-medium text-ink">{selectedShipment.attempts}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">Chuỗi lạnh</span><ToneChip label={selectedShipment.coldChain ? "Bắt buộc" : "Không"} tone={selectedShipment.coldChain ? "info" : "slate"} /></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">ETA</span><span className="font-medium text-ink">{fmtDateTime(selectedShipment.eta)}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-muted">Xác minh cuối</span><span className="text-ink-2">{timeAgo(selectedShipment.lastVerifiedAt)}</span></div>
                    </>
                  )}
                </div>

                <ShippingFeeSummary
                  estimated={estimatedFee}
                  actual={actualFee}
                  cod={detail.codActual ?? detail.cod}
                  className="mt-3"
                />

                {selectedShipment && (
                  <div className="mt-3 border-t border-line pt-3">
                    <p className="mb-1.5 text-[0.64rem] font-semibold uppercase tracking-wide text-muted">Nhật ký vận đơn nội bộ</p>
                    <Timeline items={selectedShipment.events.slice(-6).map((e) => ({ at: e.at, title: `${rawStatusLabel(e.status)} · ${e.raw}`, detail: `${e.note} · ${e.source}`, tone: "info" }))} />
                  </div>
                )}

                {(detail.fulfillments?.length ?? 0) > 0 ? (
                  <div className="mt-3 space-y-2 border-t border-line pt-3">
                    <p className="text-[0.64rem] font-semibold uppercase tracking-wide text-muted">Chi tiết kiện từ Haravan</p>
                    {detail.fulfillments?.map((f, index) => (
                      <div key={f.id} className="space-y-2">
                        <FulfillmentCard fulfillment={f} index={index} />
                        <ShippingLog
                          fulfillment={f}
                          observed={shippingLog[`${channelKeyOf(detail)}:${f.id}`]}
                          realtime={haravan.realtime}
                        />
                      </div>
                    ))}
                  </div>
                ) : !selectedShipment ? (
                  <p className="mt-3 rounded-lg border border-dashed border-line px-2.5 py-2 text-[0.64rem] leading-snug text-muted">
                    Đơn chưa có kiện giao trên Haravan. Khi Haravan tạo fulfillment, hãng vận chuyển, mã vận đơn, COD và phí ship chính thức sẽ xuất hiện tại đây.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><StickyNote size={13} className="text-warn" /> Ghi chú</p>
                <p className="text-[0.7rem] leading-relaxed text-ink-2">{detail.note?.trim() || "Không có ghi chú trên đơn."}</p>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><Tag size={13} className="text-violet" /> Thẻ & nguồn</p>
                <div className="flex flex-wrap gap-1">
                  {detail.tags.length > 0
                    ? detail.tags.map((tag) => <ToneChip key={tag} label={tag} tone="slate" />)
                    : <span className="text-[0.68rem] text-muted">Không có thẻ</span>}
                </div>
                <p className="mt-2 text-[0.62rem] text-muted">Nguồn: {detail.channelName ?? detail.source ?? channelLabel(detail.channel)}</p>
              </div>
            </div>

            {relatedIncidents.length > 0 && (
              <div className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2">
                <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-danger"><CircleAlert size={13} /> Sự cố liên quan</p>
                <ul className="mt-1 space-y-1 text-[0.68rem] text-ink-2">
                  {relatedIncidents.map((inc) => (
                    <li key={inc.id}>• <span className="font-medium text-ink">{inc.code}</span> · {inc.title} · {inc.status}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <p className="mb-1.5 text-[0.72rem] font-semibold text-ink">Nhật ký xử lý</p>
              <Timeline items={[
                { at: detail.createdAt, title: `Tạo đơn qua ${detail.channelName ?? channelLabel(detail.channel)}`, detail: `Mã tương quan ${detail.correlationId}`, tone: "brand" },
                ...(detail.confirmedAt ? [{ at: detail.confirmedAt, title: "Haravan xác nhận đơn", detail: "Mốc xác nhận lấy trực tiếp từ nguồn", tone: "info" }] : []),
                ...(detail.payment === "PAID" ? [{ at: detail.updatedAt ?? detail.createdAt, title: "Thanh toán đã xác minh", detail: "Theo trạng thái tài chính từ Haravan", tone: "ok" }] : []),
                ...(detail.fulfillments ?? []).length > 0
                  ? [{ at: detail.fulfillments![0].createdAt ?? detail.createdAt, title: "Haravan tạo kiện giao", detail: `${detail.fulfillments!.length} kiện · xem nhật ký vận chuyển bên trên`, tone: "ok" }]
                  : [],
                ...((detail.fulfillmentCount ?? 0) > 0 && !(detail.fulfillments?.length)
                  ? [{ at: detail.updatedAt ?? detail.createdAt, title: "Đã tạo fulfillment", detail: `${detail.fulfillmentCount} kiện · ${rawStatusLabel(detail.fulfillmentStatus)}`, tone: "ok" }]
                  : []),
                ...(detail.cancelledAt ? [{ at: detail.cancelledAt, title: "Đơn đã hủy trên Haravan", detail: "Giữ nguyên đơn gốc để đối soát", tone: "danger" }] : []),
                ...(detail.updatedAt ? [{ at: detail.updatedAt, title: "Cập nhật gần nhất từ nguồn", detail: "Đồng bộ Haravan", tone: "slate" }] : []),
              ]} />
            </div>

            <div>
              <p className="mb-1.5 text-[0.72rem] font-semibold text-ink">Nguồn & đối soát</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <OrderFact label="Mã Haravan" value={detail.haravanId} icon={Hash} mono />
                <OrderFact label="Mã tương quan" value={detail.correlationId} mono />
                <OrderFact label="TT tài chính gốc" value={rawStatusLabel(detail.financialStatus)} mono />
                <OrderFact label="TT fulfillment gốc" value={rawStatusLabel(detail.fulfillmentStatus)} mono />
                <OrderFact label="Cập nhật gần nhất" value={detail.updatedAt ? fmtDateTime(detail.updatedAt) : "—"} icon={Clock3} />
                <OrderFact label={detail.cancelledAt ? "Hủy lúc" : "Xác nhận lúc"} value={detail.cancelledAt || detail.confirmedAt ? fmtDateTime(detail.cancelledAt ?? detail.confirmedAt ?? "") : "—"} icon={CalendarClock} />
              </div>
            </div>

            <div className="rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.66rem] leading-snug text-info">
              <ShieldCheck size={12} className="mr-1 inline" />
              {showFullContact
                ? "Liên hệ hiển thị đầy đủ theo quyền của tài khoản; mỗi lần mở chi tiết đơn đều được ghi nhật ký kiểm toán."
                : canViewContact
                  ? "Liên hệ đang được ẩn để tránh lộ PII khi mở chi tiết. Bấm “Hiện liên hệ” để xem đầy đủ."
                  : "Tài khoản hiện tại không có quyền xem đầy đủ liên hệ; dữ liệu được che theo phạm vi phân quyền."}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
