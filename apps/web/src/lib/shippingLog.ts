/**
 * Nhật ký vận chuyển realtime.
 *
 * Nguồn sự kiện gồm hai lớp:
 * 1. Mốc lịch sử suy ra từ các trường ngày của fulfillment Haravan.
 * 2. Chuyển biến quan sát được trong phiên (localStorage): khi Haravan/hãng
 *    cập nhật trạng thái, phí, COD, mã vận đơn… sẽ ghi thêm một dòng có diff.
 *
 * Cách này không bịa dữ liệu: chỉ ghi nhận đúng thay đổi nhận được từ Haravan.
 */
import { useEffect, useMemo, useState } from "react";
import type { OrderFulfillment, ShipStatus } from "./types";
import {
  carrierProfile, fulfillmentShipStatus, fulfillmentTimeline,
  type FulfillmentMilestone, type ShipmentRow, type ShippingEventSource,
} from "./shipping";

export interface ShippingLogEvent extends FulfillmentMilestone {
  id: string;
  fulfillmentKey: string;
}

export interface ObservedShippingEvent extends ShippingLogEvent {
  source: ShippingEventSource;
}

const SNAPSHOTS_KEY = "umbo-shipping-snapshots-v1";
const EVENTS_KEY = "umbo-shipping-events-v1";
const MAX_EVENTS = 40;

const isBrowser = () => typeof window !== "undefined" && Boolean(window.localStorage);

function readStore<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown) {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Hết dung lượng: bỏ qua, không làm hỏng luồng realtime.
  }
}

const money = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

function hash(value: string): string {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(result).toString(36);
}

export function fulfillmentLogKey(row: Pick<ShipmentRow, "channelKey" | "fulfillment">): string {
  return `${row.channelKey}:${row.fulfillment.id}`;
}

interface FulfillmentSnapshot {
  status: string;
  statusCode: string;
  codStatus: string;
  codStatusCode: string;
  deliveredAt: string;
  failedAt: string;
  returnAt: string;
  cancelledAt: string;
  codPaidAt: string;
  codReceiptAt: string;
  shippingFee: number;
  codAmount: number;
  trackingNumber: string;
  location: string;
  updatedAt: string;
}

function snapshotOf(fulfillment: OrderFulfillment): FulfillmentSnapshot {
  return {
    status: fulfillment.status || "",
    statusCode: fulfillment.carrierStatusCode || "",
    codStatus: fulfillment.codStatus || "",
    codStatusCode: fulfillment.codStatusCode || "",
    deliveredAt: fulfillment.deliveredAt || "",
    failedAt: fulfillment.failedAt || "",
    returnAt: fulfillment.returnAt || "",
    cancelledAt: fulfillment.cancelledAt || "",
    codPaidAt: fulfillment.codPaidAt || "",
    codReceiptAt: fulfillment.codReceiptAt || "",
    shippingFee: fulfillment.shippingFee || 0,
    codAmount: fulfillment.codAmount || 0,
    trackingNumber: fulfillment.trackingNumber || "",
    location: fulfillment.location || "",
    updatedAt: fulfillment.updatedAt || "",
  };
}

const sameSnapshot = (a: FulfillmentSnapshot, b: FulfillmentSnapshot) => JSON.stringify(a) === JSON.stringify(b);

interface SnapshotDiff {
  changes: string[];
  source: ShippingEventSource;
}

function diffSnapshot(prev: FulfillmentSnapshot, next: FulfillmentSnapshot): SnapshotDiff | null {
  const changes: string[] = [];
  let hasCarrier = false;
  const add = (label: string, before: string, after: string, origin: ShippingEventSource) => {
    if (before === after) return;
    changes.push(`${label}: ${before || "—"} → ${after || "—"}`);
    if (origin === "carrier") hasCarrier = true;
  };

  add("Trạng thái hãng", prev.status || prev.statusCode, next.status || next.statusCode, "carrier");
  add("Mã trạng thái", prev.statusCode, next.statusCode, "carrier");
  add("Trạng thái COD", prev.codStatus || prev.codStatusCode, next.codStatus || next.codStatusCode, "carrier");
  add("Mã COD", prev.codStatusCode, next.codStatusCode, "carrier");
  add("Mã vận đơn", prev.trackingNumber, next.trackingNumber, "carrier");
  add("Kho xuất", prev.location, next.location, "carrier");
  add("Phí chính thức", prev.shippingFee ? `${money(prev.shippingFee)}₫` : "", next.shippingFee ? `${money(next.shippingFee)}₫` : "", "carrier");
  add("COD", prev.codAmount ? `${money(prev.codAmount)}₫` : "", next.codAmount ? `${money(next.codAmount)}₫` : "", "carrier");
  add("Giao lúc", prev.deliveredAt, next.deliveredAt, "carrier");
  add("Không gặp khách", prev.failedAt, next.failedAt, "carrier");
  add("Hoàn hàng", prev.returnAt, next.returnAt, "carrier");
  add("Huỷ vận đơn", prev.cancelledAt, next.cancelledAt, "carrier");
  add("Hãng thu COD", prev.codPaidAt, next.codPaidAt, "carrier");
  add("Nhận COD", prev.codReceiptAt, next.codReceiptAt, "haravan");

  return changes.length > 0 ? { changes, source: hasCarrier ? "carrier" : "haravan" } : null;
}

function toneForStatus(status: ShipStatus): string {
  if (status === "DELIVERED") return "ok";
  if (["CANCELLED", "FAILED_DELIVERY", "RETURNED", "RETURN_REQUESTED"].includes(status)) return "danger";
  if (["DELIVERING", "IN_TRANSIT", "PICKED_UP", "PICKUP_PENDING", "BOOKED"].includes(status)) return "brand";
  return "info";
}

function titleFor(next: FulfillmentSnapshot, diff: SnapshotDiff): string {
  const statusChanged = diff.changes.some((change) => change.startsWith("Trạng thái hãng") || change.startsWith("Mã trạng thái"));
  if (statusChanged) {
    const status = fulfillmentShipStatus({ status: next.status, carrierStatusCode: next.statusCode });
    switch (status) {
      case "DELIVERED": return "Giao hàng thành công";
      case "FAILED_DELIVERY": return "Giao không gặp khách";
      case "CANCELLED": return "Huỷ vận đơn";
      case "RETURNING":
      case "RETURNED":
      case "RETURN_REQUESTED": return "Hoàn hàng";
      case "DELIVERING": return "Đang giao hàng";
      case "PICKED_UP": return "Hãng đã lấy hàng";
      case "PICKUP_PENDING": return "Chờ hãng lấy hàng";
      case "IN_TRANSIT": return "Đang vận chuyển";
      default: return "Hãng cập nhật trạng thái";
    }
  }
  if (diff.changes.some((change) => change.startsWith("Phí chính thức") || change.startsWith("COD"))) return "Cập nhật phí/COD vận đơn";
  if (diff.changes.some((change) => change.startsWith("Mã vận đơn"))) return "Cập nhật mã vận đơn";
  if (diff.changes.some((change) => change.startsWith("Kho xuất"))) return "Cập nhật kho xuất";
  return "Haravan đồng bộ kiện giao";
}

function buildObservedEvent(
  row: ShipmentRow,
  prev: FulfillmentSnapshot,
  next: FulfillmentSnapshot,
  diff: SnapshotDiff,
): ObservedShippingEvent {
  const status = fulfillmentShipStatus({ status: next.status, carrierStatusCode: next.statusCode });
  const at = next.updatedAt && next.updatedAt !== prev.updatedAt ? next.updatedAt : new Date().toISOString();
  const carrier = row.carrier || "Hãng vận chuyển";
  const carrierLabel = carrierProfile(row.carrier, row.carrierCode).name || carrier;
  return {
    id: `obs-${row.channelKey}-${row.fulfillment.id}-${hash(`${diff.changes.join("|")}@${at}`)}`,
    fulfillmentKey: fulfillmentLogKey(row),
    at,
    source: diff.source,
    sourceLabel: diff.source === "haravan" ? "Haravan" : carrierLabel,
    title: titleFor(next, diff),
    detail: diff.changes.join(" · "),
    tone: toneForStatus(status),
    rawStatus: next.status || undefined,
    rawStatusCode: next.statusCode || undefined,
    location: next.location || undefined,
    trackingNumber: next.trackingNumber || undefined,
    codAmount: next.codAmount || undefined,
    shippingFee: next.shippingFee,
  };
}

/**
 * Theo dõi chuyển biến fulfillment giữa các lần đồng bộ và lưu lại nhật ký.
 * Trả về map `kênh:idKiện` → các sự kiện quan sát được (mới nhất trước).
 */
export function useShippingTransitionLog(rows: ShipmentRow[]): Record<string, ObservedShippingEvent[]> {
  const [events, setEvents] = useState<Record<string, ObservedShippingEvent[]>>(() => readStore<Record<string, ObservedShippingEvent[]>>(EVENTS_KEY, {}));
  const signature = useMemo(
    () => rows.map((row) => `${fulfillmentLogKey(row)}|${JSON.stringify(snapshotOf(row.fulfillment))}`).join("\n"),
    [rows],
  );

  useEffect(() => {
    if (!isBrowser()) return;
    const snapshots = readStore<Record<string, FulfillmentSnapshot>>(SNAPSHOTS_KEY, {});
    const log = readStore<Record<string, ObservedShippingEvent[]>>(EVENTS_KEY, {});
    let snapshotsChanged = false;
    let eventsChanged = false;

    for (const row of rows) {
      const key = fulfillmentLogKey(row);
      const next = snapshotOf(row.fulfillment);
      const prev = snapshots[key];
      if (!prev) {
        snapshots[key] = next;
        snapshotsChanged = true;
        continue;
      }
      if (sameSnapshot(prev, next)) continue;
      const diff = diffSnapshot(prev, next);
      snapshots[key] = next;
      snapshotsChanged = true;
      if (!diff) continue;
      const event = buildObservedEvent(row, prev, next, diff);
      const existing = log[key] ?? [];
      if (existing.some((item) => item.id === event.id)) continue;
      log[key] = [event, ...existing].slice(0, MAX_EVENTS);
      eventsChanged = true;
    }

    // Dọn ảnh chụp/nhật ký của kiện không còn trong tập đang đồng bộ để
    // localStorage không phình theo thời gian. Chỉ dọn khi có dữ liệu.
    if (rows.length > 0) {
      const alive = new Set(rows.map(fulfillmentLogKey));
      for (const key of Object.keys(snapshots)) {
        if (alive.has(key)) continue;
        delete snapshots[key];
        snapshotsChanged = true;
      }
      for (const key of Object.keys(log)) {
        if (alive.has(key)) continue;
        delete log[key];
        eventsChanged = true;
      }
    }

    if (snapshotsChanged) writeStore(SNAPSHOTS_KEY, snapshots);
    if (eventsChanged) {
      writeStore(EVENTS_KEY, log);
      setEvents(log);
    }
    // `signature` đã bao quát toàn bộ dữ liệu ảnh hưởng; tránh ghi lại khi render.
  }, [signature]);

  return events;
}

/** Gộp mốc lịch sử của Haravan với chuyển biến realtime, mới nhất trước. */
export function shippingEventsFor(
  fulfillment: OrderFulfillment,
  observed?: ObservedShippingEvent[],
): ShippingLogEvent[] {
  const derived: ShippingLogEvent[] = fulfillmentTimeline(fulfillment).map((event, index) => ({
    ...event,
    id: `derived-${fulfillment.id}-${index}-${event.at}`,
    fulfillmentKey: fulfillment.id,
  }));
  const seen = new Set(derived.map((event) => `${event.at}|${event.title}`));
  const extra = (observed ?? []).filter((event) => !seen.has(`${event.at}|${event.title}`));
  return [...derived, ...extra].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
