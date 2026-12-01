import { useMemo, useState } from "react";
import {
  ArrowUpRight, Banknote, Boxes, CircleAlert, ExternalLink, MapPin, PackageCheck, Phone, RefreshCw, Store, Truck, User,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { DataTable } from "../components/DataTable";
import { Card, CardHeader, Drawer, KpiCard, StatusBadge, ToneChip } from "../components/ui";
import { FulfillmentCard, ShippingFeeSummary } from "../components/ShippingDetail";
import { ShippingLog } from "../components/ShippingLog";
import { useApp } from "../store/AppStore";
import {
  buildShipmentRows, carrierProfile, formatWeight, type ShipmentRow,
} from "../lib/shipping";
import { useShippingTransitionLog } from "../lib/shippingLog";
import { cn, fmtDateTime, fmtNum, fmtVND, timeAgo } from "../lib/utils";

const brandName = (brand: string) => (brand === "UMBO" ? "Ụm Bò Milk" : "Bối Bối");

const MOVING_STATUSES = ["BOOKED", "PICKUP_PENDING", "PICKED_UP", "IN_TRANSIT", "DELIVERING"];
const ISSUE_STATUSES = ["FAILED_DELIVERY", "RETURN_REQUESTED", "RETURNING", "RETURNED", "CANCELLED"];

interface ChannelCarrier {
  name: string;
  website: string;
  trackingPage: string;
  packages: number;
  delivered: number;
  fee: number;
  cod: number;
}

interface ChannelSummary {
  key: string;
  label: string;
  domain?: string;
  status?: string;
  packages: number;
  orders: number;
  delivered: number;
  moving: number;
  issues: number;
  actual: number;
  estimated: number;
  gap: number;
  cod: number;
  carriers: ChannelCarrier[];
}

const storeDomainUrl = (domain?: string) => (domain ? `https://${domain.replace(/^https?:\/\//, "")}` : "");

export default function Shipping() {
  const { state, haravan, syncHaravan, addToast } = useApp();
  const [brandFilter, setBrandFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [carrierFilter, setCarrierFilter] = useState("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const allRows = useMemo(() => buildShipmentRows(state.orders), [state.orders]);
  const shippingLog = useShippingTransitionLog(allRows);
  const scopedRows = useMemo(
    () => allRows.filter((row) => state.brandScope === "ALL" || row.brand === state.brandScope),
    [allRows, state.brandScope],
  );

  const carriers = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of scopedRows) {
      const key = row.carrier || "Chưa có hãng";
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).map(([carrier]) => carrier);
  }, [scopedRows]);

  const statuses = useMemo(
    () => Array.from(new Set(scopedRows.map((row) => row.status))).sort(),
    [scopedRows],
  );

  const rows = useMemo(() => scopedRows
    .filter((row) => channelFilter === "all" || row.channelKey === channelFilter)
    .filter((row) => brandFilter === "all" || row.brand === brandFilter)
    .filter((row) => statusFilter === "all" || row.status === statusFilter)
    .filter((row) => carrierFilter === "all" || (row.carrier || "Chưa có hãng") === carrierFilter)
    .map((row) => ({
      ...row,
      carrierLabel: row.carrier || "Chưa có hãng",
      orderLabel: `${row.orderId} · ${row.customerName}`,
    })), [scopedRows, channelFilter, brandFilter, statusFilter, carrierFilter]);

  const stats = useMemo(() => {
    const delivered = rows.filter((row) => row.status === "DELIVERED").length;
    const moving = rows.filter((row) => MOVING_STATUSES.includes(row.status)).length;
    const issues = rows.filter((row) => ISSUE_STATUSES.includes(row.status)).length;
    const cod = rows.filter((row) => row.status !== "CANCELLED").reduce((sum, row) => sum + row.codAmount, 0);
    const actual = rows.reduce((sum, row) => sum + row.shippingFee, 0);
    const orderFees = new Map<string, number>();
    for (const row of rows) orderFees.set(row.orderId, row.estimatedFee);
    const estimated = Array.from(orderFees.values()).reduce((sum, value) => sum + value, 0);
    return {
      total: rows.length,
      orders: new Set(rows.map((row) => row.orderId)).size,
      delivered,
      moving,
      issues,
      cod,
      actual,
      estimated,
      gap: actual - estimated,
      deliveredRate: rows.length > 0 ? (delivered / rows.length) * 100 : 0,
    };
  }, [rows]);

  /** Chi tiết theo từng kênh Haravan: kiện, hãng vận chuyển, phí và COD tách riêng. */
  const channels = useMemo(() => {
    const map = new Map<string, ChannelSummary & { orderFees: Map<string, number>; carrierMap: Map<string, ChannelCarrier> }>();
    const ensure = (key: string, label: string, domain?: string, status?: string) => {
      let current = map.get(key);
      if (!current) {
        current = {
          key, label, domain, status,
          packages: 0, orders: 0, delivered: 0, moving: 0, issues: 0,
          actual: 0, estimated: 0, gap: 0, cod: 0,
          carriers: [],
          orderFees: new Map<string, number>(),
          carrierMap: new Map<string, ChannelCarrier>(),
        };
        map.set(key, current);
      }
      if (!current.domain && domain) current.domain = domain;
      if (!current.status && status) current.status = status;
      return current;
    };

    for (const store of haravan.stores) ensure(store.key, store.label, store.domain, store.status);

    for (const row of scopedRows) {
      const channel = ensure(row.channelKey, row.channelLabel);
      channel.packages += 1;
      channel.orderFees.set(row.orderId, row.estimatedFee);
      if (row.status === "DELIVERED") channel.delivered += 1;
      if (MOVING_STATUSES.includes(row.status)) channel.moving += 1;
      if (ISSUE_STATUSES.includes(row.status)) channel.issues += 1;
      channel.actual += row.shippingFee;
      channel.cod += row.codAmount;

      const carrierName = row.carrier || "Chưa có hãng";
      const profile = carrierProfile(row.carrier, row.carrierCode);
      const carrier = channel.carrierMap.get(carrierName) ?? {
        name: carrierName,
        website: profile.website,
        trackingPage: profile.trackingPage,
        packages: 0,
        delivered: 0,
        fee: 0,
        cod: 0,
      };
      carrier.packages += 1;
      if (row.status === "DELIVERED") carrier.delivered += 1;
      carrier.fee += row.shippingFee;
      carrier.cod += row.codAmount;
      channel.carrierMap.set(carrierName, carrier);
    }

    return Array.from(map.values())
      .map((channel) => {
        const estimated = Array.from(channel.orderFees.values()).reduce((sum, value) => sum + value, 0);
        return {
          key: channel.key,
          label: channel.label,
          domain: channel.domain,
          status: channel.status,
          packages: channel.packages,
          orders: channel.orderFees.size,
          delivered: channel.delivered,
          moving: channel.moving,
          issues: channel.issues,
          actual: channel.actual,
          estimated,
          gap: channel.actual - estimated,
          cod: channel.cod,
          carriers: Array.from(channel.carrierMap.values()).sort((a, b) => b.packages - a.packages),
        } satisfies ChannelSummary;
      })
      .sort((a, b) => b.packages - a.packages || a.label.localeCompare(b.label));
  }, [scopedRows, haravan.stores]);

  const carrierStats = useMemo(() => {
    const map = new Map<string, { carrier: string; packages: number; delivered: number; fee: number; cod: number }>();
    for (const row of rows) {
      const key = row.carrier || "Chưa có hãng";
      const current = map.get(key) ?? { carrier: key, packages: 0, delivered: 0, fee: 0, cod: 0 };
      current.packages += 1;
      if (row.status === "DELIVERED") current.delivered += 1;
      current.fee += row.shippingFee;
      current.cod += row.codAmount;
      map.set(key, current);
    }
    return Array.from(map.values()).sort((a, b) => b.packages - a.packages);
  }, [rows]);

  const detail: ShipmentRow | null = detailId ? rows.find((row) => row.id === detailId) ?? null : null;
  const detailProfile = detail ? carrierProfile(detail.carrier, detail.carrierCode) : null;
  const detailStore = detail ? haravan.stores.find((store) => store.key === detail.channelKey) : undefined;
  const detailHaravanUrl = detail && detailStore?.domain
    ? `${storeDomainUrl(detailStore.domain)}/admin/orders/${detail.haravanId.split(":")[1] ?? ""}`
    : "";

  const refresh = async () => {
    setSyncing(true);
    try {
      await syncHaravan();
      addToast({ title: "Đã đồng bộ Haravan", body: "Kiện giao và phí ship đã được cập nhật từ nguồn.", severity: "P3", route: "/shipping" });
    } catch {
      addToast({ title: "Đồng bộ thất bại", body: "Giữ dữ liệu gần nhất; xem Trung tâm kết nối để biết chi tiết.", severity: "P1", route: "/integrations" });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        code="M06"
        title="Cổng vận chuyển"
        description="Kiện giao, hãng vận chuyển, mã vận đơn, trạng thái, COD và phí ship lấy trực tiếp từ fulfillments Haravan. Tách riêng theo từng kênh Haravan, có liên kết theo dõi của hãng và nhật ký vận chuyển realtime ghi rõ nguồn Haravan hay hãng."
        badges={
          <>
            {haravan.status === "CONNECTED"
              ? <ToneChip label="Haravan · fulfillment thật" tone="ok" dot />
              : <ToneChip label="Chờ dữ liệu Haravan" tone="warn" dot />}
            {haravan.realtime.state === "live" ? (
              <ToneChip label="Nhật ký realtime · SSE" tone="ok" dot />
            ) : haravan.realtime.state === "polling" ? (
              <ToneChip label={`Nhật ký realtime · polling ${Math.round((haravan.realtime.pollMs ?? 0) / 1000)}s`} tone="warn" dot />
            ) : haravan.realtime.state === "connecting" ? (
              <ToneChip label="Đang nối nhật ký realtime" tone="warn" dot />
            ) : (
              <ToneChip label="Nhật ký theo lần đồng bộ" tone="slate" dot />
            )}
          </>
        }
        actions={
          <button className="btn btn-sm" onClick={refresh} disabled={syncing || !haravan.configured}>
            <RefreshCw size={13} className={cn(syncing && "animate-spin")} /> {syncing ? "Đang đồng bộ…" : "Đồng bộ ngay"}
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard index={0} label="Tổng kiện giao" value={fmtNum(stats.total)} sub={`${fmtNum(stats.orders)} đơn có kiện`} icon={Boxes} tone="info" />
        <KpiCard index={1} label="Đang vận chuyển" value={fmtNum(stats.moving)} sub="đã tạo → đang giao" icon={Truck} tone="brand" />
        <KpiCard index={2} label="Giao thành công" value={fmtNum(stats.delivered)} sub={`${stats.deliveredRate.toFixed(1)}% tổng kiện`} icon={PackageCheck} tone="ok" />
        <KpiCard index={3} label="Cần xử lý" value={fmtNum(stats.issues)} sub="thất bại · hoàn · huỷ" icon={CircleAlert} tone={stats.issues > 0 ? "danger" : "ok"} />
      </div>

      <Card className="p-4">
        <CardHeader
          title="Đối soát phí ship"
          subtitle="Tạm tính là phí khách trả khi đặt; chính thức là phí hãng vận chuyển báo trên các kiện."
          icon={Banknote}
          right={<ToneChip label={stats.gap === 0 ? "Khớp phí" : stats.gap > 0 ? "Hãng thu cao hơn" : "Hãng thu thấp hơn"} tone={stats.gap === 0 ? "ok" : "warn"} />}
        />
        <div className="px-5 pb-4">
          <ShippingFeeSummary estimated={stats.estimated} actual={stats.actual} cod={stats.cod} />
        </div>
      </Card>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[0.82rem] font-semibold text-ink">Chi tiết theo kênh Haravan</p>
            <p className="text-[0.66rem] text-muted">Mỗi kênh là một cửa hàng Haravan; kiện giao, hãng vận chuyển và phí ship được tách riêng.</p>
          </div>
          {channelFilter !== "all" && (
            <button className="btn btn-sm" onClick={() => setChannelFilter("all")}>
              Bỏ lọc kênh
            </button>
          )}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          {channels.map((channel) => {
            const active = channelFilter === channel.key;
            const domainUrl = storeDomainUrl(channel.domain);
            return (
              <Card key={channel.key} className={cn("p-4", active && "ring-1 ring-brand/40")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[0.84rem] font-semibold text-ink">
                      <Store size={13} className="text-brand" /> {channel.label}
                    </p>
                    <p className="mt-0.5 text-[0.62rem] text-muted">
                      {domainUrl
                        ? <a href={domainUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand underline">{channel.domain}<ExternalLink size={9} /></a>
                        : "Kênh Haravan"}
                      {" · "}{fmtNum(channel.packages)} kiện / {fmtNum(channel.orders)} đơn
                    </p>
                  </div>
                  <ToneChip
                    label={channel.status === "CONNECTED" ? "Đã kết nối" : channel.status === "ERROR" ? "Lỗi kết nối" : "Chờ dữ liệu"}
                    tone={channel.status === "CONNECTED" ? "ok" : channel.status === "ERROR" ? "danger" : "warn"}
                    dot
                  />
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg border border-line bg-surface-2 px-1.5 py-1">
                    <p className="text-[0.56rem] uppercase tracking-wide text-muted">Đã giao</p>
                    <p className="tabular text-[0.78rem] font-semibold text-ok">{fmtNum(channel.delivered)}</p>
                  </div>
                  <div className="rounded-lg border border-line bg-surface-2 px-1.5 py-1">
                    <p className="text-[0.56rem] uppercase tracking-wide text-muted">Đang đi</p>
                    <p className="tabular text-[0.78rem] font-semibold text-brand">{fmtNum(channel.moving)}</p>
                  </div>
                  <div className="rounded-lg border border-line bg-surface-2 px-1.5 py-1">
                    <p className="text-[0.56rem] uppercase tracking-wide text-muted">Cần xử lý</p>
                    <p className={cn("tabular text-[0.78rem] font-semibold", channel.issues > 0 ? "text-danger" : "text-ink-2")}>{fmtNum(channel.issues)}</p>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1.5 text-[0.62rem]">
                  <div className="rounded-lg border border-line px-2 py-1">
                    <p className="text-muted">Tạm tính</p>
                    <p className="tabular font-medium text-ink">{fmtVND(channel.estimated)}</p>
                  </div>
                  <div className="rounded-lg border border-line px-2 py-1">
                    <p className="text-muted">Chính thức</p>
                    <p className="tabular font-medium text-ink">{fmtVND(channel.actual)}</p>
                  </div>
                  <div className="rounded-lg border border-line px-2 py-1">
                    <p className="text-muted">Lệch phí</p>
                    <p className={cn("tabular font-medium", channel.gap > 0 ? "text-warn" : channel.gap < 0 ? "text-ok" : "text-ink-2")}>
                      {channel.gap === 0 ? "Khớp" : `${channel.gap > 0 ? "+" : "−"}${fmtVND(Math.abs(channel.gap))}`}
                    </p>
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  {channel.carriers.length === 0 && (
                    <p className="rounded-lg border border-dashed border-line px-2 py-2 text-[0.64rem] text-muted">Kênh chưa có kiện giao.</p>
                  )}
                  {channel.carriers.map((carrier) => {
                    const link = carrier.website || carrier.trackingPage;
                    return (
                      <div key={carrier.name} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-2 py-1.5">
                        <div className="min-w-0">
                          <p className="truncate text-[0.68rem] font-medium text-ink">
                            {link
                              ? <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand underline">{carrier.name}<ExternalLink size={9} /></a>
                              : carrier.name}
                          </p>
                          <p className="text-[0.58rem] text-muted">{fmtNum(carrier.packages)} kiện · {fmtNum(carrier.delivered)} đã giao · COD {fmtVND(carrier.cod)}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="tabular text-[0.64rem] font-medium text-ink-2">{fmtVND(carrier.fee)}</span>
                          <button
                            className="btn btn-sm h-6 px-2 text-[0.58rem]"
                            onClick={() => { setCarrierFilter(carrier.name); setChannelFilter(channel.key); }}
                          >
                            Lọc
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  className="btn btn-sm mt-2 w-full justify-center"
                  onClick={() => setChannelFilter(active ? "all" : channel.key)}
                >
                  {active ? "Bỏ lọc kênh này" : `Xem chi tiết ${channel.label}`}
                  <ArrowUpRight size={12} />
                </button>
              </Card>
            );
          })}
        </div>
      </div>

      <DataTable
        columns={[
          { key: "trackingNumber", label: "Mã vận đơn", subKey: "orderLabel", width: "220px" },
          { key: "status", label: "Trạng thái", kind: "status" },
          { key: "channelLabel", label: "Kênh" },
          { key: "carrierLabel", label: "Đối tác", subKey: "carrierStatus" },
          { key: "service", label: "Dịch vụ" },
          { key: "shippingFee", label: "Phí chính thức", kind: "money", align: "right" },
          { key: "estimatedFee", label: "Phí tạm tính (đơn)", kind: "money", align: "right" },
          { key: "codAmount", label: "COD", kind: "money", align: "right" },
          { key: "weight", label: "Khối lượng", align: "right" },
          { key: "createdAt", label: "Tạo kiện", kind: "date" },
        ]}
        rows={rows.map((row) => ({ ...row, weight: formatWeight(row.weight) })) as unknown as Record<string, unknown>[]}
        searchKeys={["trackingNumber", "orderId", "customerName", "carrier", "carrierStatus", "address", "service", "channelLabel"]}
        filters={[
          { key: "brand", label: "Thương hiệu", options: ["UMBO", "BOIBOI"], value: brandFilter, onChange: setBrandFilter },
          { key: "status", label: "Trạng thái", options: statuses, value: statusFilter, onChange: setStatusFilter },
          { key: "carrier", label: "Đối tác", options: carriers, value: carrierFilter, onChange: setCarrierFilter },
        ]}
        onRowClick={(row) => setDetailId(String(row.id))}
        pageSize={10}
        exportName="umbo-haravan-shipments"
        footNote={`${fmtNum(rows.length)} kiện · nguồn Haravan fulfillment · cập nhật ${haravan.lastSyncAt ? timeAgo(haravan.lastSyncAt) : "chưa có"}`}
        emptyTitle="Chưa có kiện giao từ Haravan"
        emptyDesc="Khi Haravan tạo fulfillment cho đơn, kiện giao và phí ship sẽ xuất hiện tại đây."
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Phân bổ theo hãng vận chuyển" subtitle="Số kiện, phí chính thức và COD theo từng hãng — bấm tên hãng để mở trang theo dõi" icon={Truck} />
          <div className="overflow-x-auto px-5 pb-4">
            <table className="table-base">
              <thead><tr><th>Hãng</th><th className="text-right">Kiện</th><th className="text-right">Đã giao</th><th className="text-right">Phí chính thức</th><th className="text-right">COD</th></tr></thead>
              <tbody>
                {carrierStats.map((item) => {
                  const profile = carrierProfile(item.carrier);
                  const link = profile.website || profile.trackingPage;
                  return (
                    <tr key={item.carrier}>
                      <td className="font-medium text-ink">
                        {link
                          ? <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand underline">{item.carrier}<ExternalLink size={10} /></a>
                          : item.carrier}
                      </td>
                      <td className="text-right tabular">{fmtNum(item.packages)}</td>
                      <td className="text-right tabular">{fmtNum(item.delivered)}</td>
                      <td className="text-right tabular">{fmtVND(item.fee)}</td>
                      <td className="text-right tabular">{fmtVND(item.cod)}</td>
                    </tr>
                  );
                })}
                {carrierStats.length === 0 && (
                  <tr><td colSpan={5} className="py-5 text-center text-[0.7rem] text-muted">Chưa có kiện giao phù hợp bộ lọc.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Cần xử lý vận chuyển" subtitle="Kiện giao thất bại, hoàn hàng hoặc đã huỷ" icon={CircleAlert} />
          <div className="space-y-2 px-5 pb-4">
            {rows.filter((row) => ISSUE_STATUSES.includes(row.status)).slice(0, 6).map((row) => (
              <div
                key={row.id}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2"
              >
                <button className="min-w-0 flex-1 text-left" onClick={() => setDetailId(row.id)}>
                  <p className="truncate text-[0.7rem] font-medium text-ink">{row.trackingNumber || "Chưa có mã vận đơn"}</p>
                  <p className="truncate text-[0.62rem] text-muted">{row.orderId} · {row.channelLabel} · {row.carrier || "Chưa có hãng"} · {row.carrierStatus || "—"}</p>
                </button>
                {row.trackingLink ? (
                  <a href={row.trackingLink} target="_blank" rel="noreferrer" className="btn btn-sm h-6 px-2 text-[0.58rem]" title="Mở trang theo dõi của hãng">
                    <ExternalLink size={10} /> Theo dõi
                  </a>
                ) : null}
                <StatusBadge value={row.status} />
              </div>
            ))}
            {rows.filter((row) => ISSUE_STATUSES.includes(row.status)).length === 0 && (
              <p className="rounded-lg border border-dashed border-line px-2.5 py-3 text-[0.68rem] text-muted">
                Không có kiện giao thất bại hoặc hoàn hàng trong phạm vi đang xem.
              </p>
            )}
          </div>
        </Card>
      </div>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetailId(null)}
        title={detail ? (detail.trackingNumber || "Kiện chưa có mã vận đơn") : "Chi tiết kiện giao"}
        subtitle={detail ? `${detail.orderId} · ${detail.channelLabel} · ${detail.storeLabel || "Haravan"}` : undefined}
        width="560px"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge value={detail.status} />
              <ToneChip label={brandName(detail.brand)} tone={detail.brand === "UMBO" ? "brand" : "violet"} />
              <ToneChip label={detail.channelLabel} tone="slate" />
              {detail.carrierStatus ? <ToneChip label={detail.carrierStatus} tone="info" /> : null}
              {detail.service ? <ToneChip label={detail.service} tone="slate" /> : null}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {detail.trackingLink && (
                <a href={detail.trackingLink} target="_blank" rel="noreferrer" className="btn btn-sm">
                  <ExternalLink size={12} /> Theo dõi trên {detailProfile?.name}
                </a>
              )}
              {detail.carrierWebsite && (
                <a href={detail.carrierWebsite} target="_blank" rel="noreferrer" className="btn btn-sm">
                  <Truck size={12} /> Trang {detailProfile?.name}
                </a>
              )}
              {detailHaravanUrl && (
                <a href={detailHaravanUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
                  <ArrowUpRight size={12} /> Mở trên Haravan
                </a>
              )}
            </div>

            <ShippingFeeSummary
              estimated={detail.estimatedFee}
              actual={detail.shippingFee}
              cod={detail.codAmount}
            />

            <div className="grid grid-cols-2 gap-2 text-[0.7rem]">
              <div className="rounded-lg border border-line bg-surface-2 px-2.5 py-2">
                <p className="text-[0.58rem] uppercase tracking-wide text-muted">Đơn hàng</p>
                <p className="mt-0.5 font-medium text-ink">{detail.orderId}</p>
                <p className="text-[0.62rem] text-muted">Tổng đơn {fmtVND(detail.orderTotal)}</p>
              </div>
              <div className="rounded-lg border border-line bg-surface-2 px-2.5 py-2">
                <p className="text-[0.58rem] uppercase tracking-wide text-muted">Tạo kiện</p>
                <p className="mt-0.5 font-medium text-ink">{detail.createdAt ? fmtDateTime(detail.createdAt) : "—"}</p>
                <p className="text-[0.62rem] text-muted">{detail.weight > 0 ? formatWeight(detail.weight) : "Chưa có khối lượng"}</p>
              </div>
            </div>

            <FulfillmentCard fulfillment={detail.fulfillment} index={0} />

            <div className="rounded-xl border border-line p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink"><MapPin size={13} className="text-info" /> Người nhận & địa chỉ</p>
              <div className="space-y-1 text-[0.7rem] text-ink-2">
                <p className="flex items-center gap-1.5"><User size={12} className="text-muted" /> {detail.customerName || "Khách lẻ"}</p>
                <p className="flex items-center gap-1.5"><Phone size={12} className="text-muted" /> {detail.phone || "Chưa có số điện thoại"}</p>
                <p className="flex items-start gap-1.5"><MapPin size={12} className="mt-0.5 shrink-0 text-muted" /> {detail.address || "Chưa có địa chỉ giao hàng"}</p>
              </div>
            </div>

            <ShippingLog
              fulfillment={detail.fulfillment}
              observed={shippingLog[`${detail.channelKey}:${detail.fulfillment.id}`]}
              realtime={haravan.realtime}
            />
          </div>
        )}
      </Drawer>
    </div>
  );
}
