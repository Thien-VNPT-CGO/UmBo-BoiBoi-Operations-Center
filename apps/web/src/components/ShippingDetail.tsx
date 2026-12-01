/**
 * Khối hiển thị vận chuyển dùng chung cho M02 (chi tiết đơn) và M06 (cổng vận chuyển).
 * Mọi số liệu lấy từ fulfillment Haravan, không suy diễn thêm.
 */
import type { ReactNode } from "react";
import { ExternalLink, MapPin, Phone, Truck, User } from "lucide-react";
import type { OrderFulfillment } from "../lib/types";
import { fulfillmentShipStatus, formatDimensions, formatWeight, carrierProfile, fulfillmentTrackingUrl } from "../lib/shipping";
import { cn, fmtDateTime, fmtNum, fmtVND } from "../lib/utils";
import { StatusBadge, ToneChip } from "./ui";

const rawLabel = (value?: string) => (value ? value.replaceAll("_", " ") : "—");

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[0.58rem] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 break-words text-[0.7rem] font-medium text-ink-2">{value || "—"}</p>
    </div>
  );
}

/** Đối soát phí ship: tạm tính (khách trả) và chính thức (hãng báo). */
export function ShippingFeeSummary({
  estimated,
  actual,
  cod,
  className,
}: {
  estimated?: number;
  actual?: number;
  cod?: number;
  className?: string;
}) {
  const gap = actual === undefined ? null : actual - (estimated ?? 0);
  return (
    <div className={cn("grid gap-2 sm:grid-cols-3", className)}>
      <div className="rounded-lg border border-line bg-surface-2 px-2.5 py-2">
        <p className="text-[0.58rem] font-medium uppercase tracking-wide text-muted">Phí ship tạm tính</p>
        <p className="mt-0.5 tabular text-[0.82rem] font-semibold text-ink">
          {estimated === undefined ? "—" : fmtVND(estimated)}
        </p>
        <p className="text-[0.6rem] leading-snug text-muted">shipping_lines · khách trả khi đặt</p>
      </div>
      <div className="rounded-lg border border-line bg-surface-2 px-2.5 py-2">
        <p className="text-[0.58rem] font-medium uppercase tracking-wide text-muted">Phí ship chính thức</p>
        <p className="mt-0.5 tabular text-[0.82rem] font-semibold text-ink">
          {actual === undefined ? "Chưa có" : fmtVND(actual)}
        </p>
        <p className="text-[0.6rem] leading-snug text-muted">real_shipping_fee · hãng vận chuyển báo</p>
      </div>
      <div className="rounded-lg border border-line bg-surface-2 px-2.5 py-2">
        <p className="text-[0.58rem] font-medium uppercase tracking-wide text-muted">Chênh lệch</p>
        <p className={cn("mt-0.5 tabular text-[0.82rem] font-semibold", gap === null ? "text-muted" : gap > 0 ? "text-warn" : gap < 0 ? "text-ok" : "text-ink")}>
          {gap === null ? "—" : gap === 0 ? "Khớp" : `${gap > 0 ? "+" : "−"}${fmtVND(Math.abs(gap))}`}
        </p>
        <p className="text-[0.6rem] leading-snug text-muted">
          {cod && cod > 0 ? `COD kiện: ${fmtVND(cod)}` : "Chính thức − tạm tính"}
        </p>
      </div>
    </div>
  );
}

/** Chi tiết một kiện giao Haravan: hãng, mã vận đơn, trạng thái, COD, phí và mốc thời gian. */
export function FulfillmentCard({
  fulfillment: f,
  index,
  className,
}: {
  fulfillment: OrderFulfillment;
  index: number;
  className?: string;
}) {
  const status = fulfillmentShipStatus(f);
  const dimensions = formatDimensions(f.packageLength, f.packageWidth, f.packageHeight);
  const recipient = [f.recipientName, f.recipientPhone].filter(Boolean).join(" · ");
  const address = [f.address, f.ward, f.district, f.province, f.country].filter(Boolean).join(", ");
  const profile = carrierProfile(f.carrier, f.carrierCode);
  const trackingLink = fulfillmentTrackingUrl(f);

  return (
    <div className={cn("rounded-lg border border-line bg-surface-2 p-2.5 text-[0.68rem]", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-ink">
          <Truck size={12} className="text-info" /> Kiện {index + 1}
          {f.service ? <span className="font-normal text-muted">· {f.service}</span> : null}
        </span>
        <span className="flex flex-wrap items-center gap-1">
          <StatusBadge value={status} />
          {f.carrierStatus ? <ToneChip label={f.carrierStatus} tone={status === "DELIVERED" ? "ok" : "info"} /> : null}
        </span>
      </div>

      <div className="mt-2 grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
        <Fact label="Đối tác" value={f.carrier ? (profile.website ? <a href={profile.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand underline">{f.carrier}<ExternalLink size={10} /></a> : `${f.carrier}${f.carrierCode ? ` · ${f.carrierCode}` : ""}`) : "—"} />
        <Fact
          label="Mã vận đơn"
          value={
            f.trackingNumber
              ? trackingLink
                ? <a href={trackingLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[0.64rem] text-brand underline">{f.trackingNumber}<ExternalLink size={10} /></a>
                : <span className="font-mono text-[0.64rem]">{f.trackingNumber}</span>
              : "Chưa có"
          }
        />
        <Fact label="Trạng thái hãng" value={`${f.carrierStatus || "—"}${f.carrierStatusCode ? ` (${rawLabel(f.carrierStatusCode)})` : ""}`} />
        <Fact label="Kho xuất" value={f.location || "—"} />
        <Fact label="Người nhận" value={recipient || "—"} />
        <Fact label="Khối lượng" value={formatWeight(f.weight)} />
        <Fact label="Kích thước" value={dimensions} />
        <Fact label="Số dòng / số món" value={`${fmtNum(f.itemCount)} dòng · ${fmtNum(f.itemQty)} món`} />
        <Fact label="Phí ship chính thức" value={fmtVND(f.shippingFee)} />
        <Fact label="COD" value={f.codAmount > 0 ? `${fmtVND(f.codAmount)}${f.codStatus ? ` · ${f.codStatus}` : ""}` : "Không thu hộ"} />
        <Fact label="Tạo kiện" value={f.createdAt ? fmtDateTime(f.createdAt) : "—"} />
        <Fact label="Giao thành công" value={f.deliveredAt ? fmtDateTime(f.deliveredAt) : "—"} />
        {f.readyToPickAt ? <Fact label="Sẵn sàng lấy" value={fmtDateTime(f.readyToPickAt)} /> : null}
        {f.pickedUpAt ? <Fact label="Đã lấy hàng" value={fmtDateTime(f.pickedUpAt)} /> : null}
        {f.deliveringAt ? <Fact label="Bắt đầu giao" value={fmtDateTime(f.deliveringAt)} /> : null}
        {f.failedAt ? <Fact label="Giao không gặp khách" value={fmtDateTime(f.failedAt)} /> : null}
        {f.returnAt ? <Fact label="Hoàn hàng" value={fmtDateTime(f.returnAt)} /> : null}
        {f.cancelledAt ? <Fact label="Huỷ vận đơn" value={fmtDateTime(f.cancelledAt)} /> : null}
        {f.codPaidAt ? <Fact label="COD đã thu" value={fmtDateTime(f.codPaidAt)} /> : null}
        {f.codReceiptAt ? <Fact label="Đã nhận COD" value={fmtDateTime(f.codReceiptAt)} /> : null}
        {f.sortCode ? <Fact label="Mã sắp xếp" value={f.sortCode} /> : null}
        {f.insurance ? <Fact label="Bảo hiểm" value={f.insurancePrice > 0 ? fmtVND(f.insurancePrice) : "Có"} /> : null}
        {f.openBox ? <Fact label="Cho xem hàng" value="Có" /> : null}
        {f.dropOff ? <Fact label="Gửi tại bưu cục" value="Có" /> : null}
      </div>

      {address ? (
        <p className="mt-2 flex items-start gap-1 text-muted">
          <MapPin size={11} className="mt-0.5 shrink-0" />
          <span className="text-ink-2">{address}</span>
        </p>
      ) : null}
      {f.recipientPhone ? (
        <p className="mt-0.5 flex items-center gap-1 text-muted">
          <Phone size={11} /> <span className="text-ink-2">{f.recipientPhone}</span>
          <User size={11} className="ml-2" /> <span className="text-ink-2">{f.recipientName || "—"}</span>
        </p>
      ) : null}
      {(f.note || f.shippingNotes) ? (
        <p className="mt-1.5 rounded-md border border-line bg-surface px-2 py-1 text-[0.64rem] leading-snug text-ink-2">
          {[f.note, f.shippingNotes].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {(trackingLink || profile.website) ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {trackingLink ? (
            <a href={trackingLink} target="_blank" rel="noreferrer" className="btn btn-sm h-6 gap-1 px-2 text-[0.62rem]">
              <ExternalLink size={10} /> Theo dõi trên {profile.name}
            </a>
          ) : null}
          {profile.website ? (
            <a href={profile.website} target="_blank" rel="noreferrer" className="btn btn-sm h-6 gap-1 px-2 text-[0.62rem]">
              Trang {profile.name}
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
