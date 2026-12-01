/**
 * Nhật ký vận chuyển dùng chung cho M02 và M06.
 *
 * Hiển thị đầy đủ mốc lịch sử từ Haravan và các chuyển biến realtime, kèm
 * nguồn phát sinh (Haravan hay hãng vận chuyển), trạng thái gốc và dữ liệu
 * đối soát (phí, COD, kho xuất, mã vận đơn).
 */
import { Activity, ExternalLink } from "lucide-react";
import type { HaravanRealtimeState } from "../lib/haravan";
import type { OrderFulfillment } from "../lib/types";
import { carrierProfile, fulfillmentTrackingUrl } from "../lib/shipping";
import { shippingEventsFor, type ObservedShippingEvent } from "../lib/shippingLog";
import { cn, fmtDateTime, fmtVND, timeAgo } from "../lib/utils";
import { ToneChip } from "./ui";

type RealtimeInfo = Pick<HaravanRealtimeState, "state" | "transport" | "lastEventAt" | "pollMs">;

function realtimeLabel(realtime?: RealtimeInfo): { label: string; tone: "ok" | "warn" | "slate" } {
  if (!realtime) return { label: "Đồng bộ định kỳ", tone: "slate" };
  if (realtime.state === "live") return { label: "Realtime SSE", tone: "ok" };
  if (realtime.state === "polling") {
    const seconds = realtime.pollMs ? Math.round(realtime.pollMs / 1000) : 0;
    return { label: seconds > 0 ? `Polling ${seconds}s` : "Polling dự phòng", tone: "warn" };
  }
  if (realtime.state === "connecting") return { label: "Đang nối realtime", tone: "warn" };
  return { label: "Đồng bộ định kỳ", tone: "slate" };
}

export function ShippingLog({
  fulfillment,
  observed,
  realtime,
  className,
}: {
  fulfillment: OrderFulfillment;
  observed?: ObservedShippingEvent[];
  realtime?: RealtimeInfo;
  className?: string;
}) {
  const events = shippingEventsFor(fulfillment, observed);
  const profile = carrierProfile(fulfillment.carrier, fulfillment.carrierCode);
  const trackingLink = fulfillmentTrackingUrl(fulfillment);
  const live = realtimeLabel(realtime);

  return (
    <div className={cn("rounded-xl border border-line p-3", className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-ink">
          <Activity size={13} className="text-info" /> Nhật ký vận chuyển
          <span className="font-normal text-muted">· {fulfillment.carrier || "Hãng vận chuyển"}</span>
        </p>
        <span className="flex flex-wrap items-center gap-1.5">
          <ToneChip label={live.label} tone={live.tone} dot={live.tone === "ok"} />
          {realtime?.lastEventAt ? (
            <span className="text-[0.6rem] text-muted">sự kiện Haravan cuối {timeAgo(realtime.lastEventAt)}</span>
          ) : null}
        </span>
      </div>

      {events.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-2.5 py-2 text-[0.66rem] leading-snug text-muted">
          Chưa có mốc vận chuyển. Khi Haravan hoặc hãng báo trạng thái, nhật ký sẽ tự cập nhật.
        </p>
      ) : (
        <ol className="relative ml-2 border-l border-line pl-4">
          {events.map((event, index) => (
            <li key={event.id} className="relative pb-3 last:pb-0">
              <span
                className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-surface"
                style={{ background: `var(--${event.tone})` }}
              />
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <ToneChip label={event.sourceLabel} tone={event.source === "haravan" ? "brand" : "violet"} />
                  <p className="text-[0.72rem] font-medium text-ink">{event.title}</p>
                  {index === 0 ? <span className="text-[0.55rem] font-semibold uppercase tracking-wide text-ok">mới nhất</span> : null}
                </div>
                <span className="text-[0.64rem] text-muted">{fmtDateTime(event.at)}</span>
              </div>
              {event.detail ? <p className="mt-0.5 text-[0.68rem] leading-snug text-muted">{event.detail}</p> : null}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6rem] text-muted">
                {event.rawStatusCode ? <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono">{event.rawStatusCode}</span> : null}
                {event.rawStatus ? <span className="rounded bg-surface-3 px-1.5 py-0.5">{event.rawStatus}</span> : null}
                {event.location ? <span>Kho: <span className="text-ink-2">{event.location}</span></span> : null}
                {event.codAmount ? <span>COD: <span className="text-ink-2">{fmtVND(event.codAmount)}</span></span> : null}
                {event.shippingFee !== undefined ? <span>Phí: <span className="text-ink-2">{fmtVND(event.shippingFee)}</span></span> : null}
                {event.trackingNumber ? (
                  trackingLink ? (
                    <a href={trackingLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-brand underline">
                      {event.trackingNumber}<ExternalLink size={9} />
                    </a>
                  ) : (
                    <span className="font-mono">{event.trackingNumber}</span>
                  )
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}

      {trackingLink ? (
        <a
          href={trackingLink}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-[0.64rem] font-medium text-brand hover:underline"
        >
          Mở trang theo dõi của {profile.name}<ExternalLink size={10} />
        </a>
      ) : null}
    </div>
  );
}
