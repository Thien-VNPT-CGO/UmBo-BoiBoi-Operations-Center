import { useMemo, useState } from "react";
import type { ComponentType } from "react";
import {
  Activity, ArrowUpRight, BadgeCheck, Boxes, Check, CheckCircle2, CircleAlert, Clock3, Copy, Database, KeyRound,
  Link2, Plug, Radio, RefreshCw, ShieldCheck, ShoppingBag, Users, Webhook, Zap,
} from "lucide-react";
import { Card, CardHeader, ToneChip } from "./ui";
import { FeatureGate } from "./MaintenanceGate";
import { useApp } from "../store/AppStore";
import { cn, fmtNum, fmtVND, timeAgo } from "../lib/utils";
import type { HaravanState } from "../lib/haravan";

const STATUS: Record<HaravanState["status"], { label: string; tone: string; dot: string }> = {
  DISCONNECTED: { label: "Chưa cấu hình", tone: "slate", dot: "var(--muted)" },
  CHECKING: { label: "Đang kiểm tra", tone: "info", dot: "var(--info)" },
  SYNCING: { label: "Đang đồng bộ", tone: "warn", dot: "var(--warn)" },
  CONNECTED: { label: "Đã kết nối", tone: "ok", dot: "var(--ok)" },
  ERROR: { label: "Lỗi kết nối", tone: "danger", dot: "var(--danger)" },
};

const ENV_SNIPPET = `# apps/web/.env.local
# Ụm Bò Milk — token của private app trên store Ụm Bò
HARAVAN_UMBO_TOKEN=...
HARAVAN_UMBO_DOMAIN=ten-store-umbo.myharavan.com

# Bối Bối — token của private app trên store Bối Bối
HARAVAN_BOI_TOKEN=...
HARAVAN_BOI_DOMAIN=ten-store-boi.myharavan.com

HARAVAN_API_BASE=https://apis.haravan.com/com
HARAVAN_ALLOW_WRITE=0   # mặc định chỉ đọc`;

function Metric({ icon: Icon, label, value, sub, tone = "brand" }: {
  icon: ComponentType<{ size?: number | string; className?: string }>;
  label: string; value: string; sub?: string; tone?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center gap-1.5 text-[0.64rem] font-medium uppercase tracking-wide text-muted">
        <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
          <Icon size={13} />
        </span>
        {label}
      </div>
      <p className="mt-2 text-lg font-semibold leading-none text-ink">{value}</p>
      {sub && <p className="mt-1 text-[0.62rem] text-muted">{sub}</p>}
    </div>
  );
}

export function HaravanPanel() {
  const { state, haravan, syncHaravan } = useApp();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1600);
    });
  };
  const meta = STATUS[haravan.status];
  const busy = haravan.status === "SYNCING" || haravan.status === "CHECKING";
  const connected = haravan.status === "CONNECTED";
  const rt = haravan.realtime;
  const rtLive = rt.state === "live";
  const webhookStores = haravan.stores.filter((store) => store.webhookConfigured);
  const webhookConfirmed = haravan.stores.length > 0 && haravan.stores.every((store) => Boolean(store.lastWebhookAt));
  const fullyRealtime = rtLive && webhookConfirmed;
  const lastWebhookList = haravan.stores
    .map((store) => store.lastWebhookAt)
    .filter((value): value is string => Boolean(value))
    .sort();
  const lastWebhook = lastWebhookList.length > 0 ? lastWebhookList[lastWebhookList.length - 1] : undefined;
  const rtLabel = fullyRealtime
    ? "Realtime 100%"
    : rtLive
      ? (webhookStores.length === haravan.stores.length && haravan.stores.length > 0 ? "Chờ webhook đầu tiên" : "SSE · chờ webhook")
      : rt.state === "connecting" ? "Đang nối realtime" : rt.state === "polling" ? "Polling dự phòng" : "Realtime tắt";
  const rtTone = fullyRealtime ? "ok" : rtLive ? "info" : rt.state === "connecting" ? "info" : "warn";
  const topicLabel = (topic: string) => topic.endsWith("/create") ? "Tạo đơn"
    : topic.endsWith("/cancelled") ? "Huỷ đơn"
      : topic.endsWith("/paid") ? "Thanh toán"
        : topic.endsWith("/fulfilled") ? "Giao hàng"
          : "Cập nhật";

  const liveOrders = useMemo(
    () => (connected ? state.orders.slice(0, 5) : []),
    [connected, state.orders],
  );

  const revenue = useMemo(
    () => state.orders.reduce((sum, order) => sum + order.total, 0),
    [state.orders],
  );

  return (
    <Card className="mt-3 overflow-hidden">
      <CardHeader
        icon={Plug}
        title="Kết nối Haravan · dữ liệu thật"
        subtitle="Token nằm ở máy chủ proxy, trình duyệt chỉ đọc dữ liệu đã đồng bộ. Mặc định chỉ đọc, không ghi ngược lên Haravan."
        right={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="chip" style={{ background: `var(--${meta.tone}-soft)`, color: `var(--${meta.tone})` }}>
              <span className="dot" style={{ background: meta.dot }} />
              {meta.label}
            </span>
            <span className="chip" style={{ background: `var(--${rtTone}-soft)`, color: `var(--${rtTone})` }} title={`Kênh: ${rt.transport === "sse" ? "Server-Sent Events" : "polling"}`}>
              <span className={cn("dot", rtLive && "animate-pulse")} style={{ background: `var(--${rtTone})` }} />
              {rtLabel}
            </span>
            <FeatureGate module="M11" feature="haravan">
              <button
                className={cn("btn btn-sm", !connected && "btn-primary")}
                disabled={busy}
                onClick={() => void syncHaravan({ notify: true })}
              >
                <RefreshCw size={13} className={busy ? "animate-spin" : undefined} />
                {busy ? "Đang đồng bộ…" : connected ? "Đồng bộ ngay" : "Kiểm tra & đồng bộ"}
              </button>
            </FeatureGate>
          </div>
        }
      />

      <div className="px-5 pb-5">
        {!haravan.configured && (
          <div className="grid gap-4 lg:grid-cols-[1.05fr_1fr]">
            <div className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-warn-soft text-warn"><KeyRound size={15} /></span>
                <div>
                  <p className="text-[0.8rem] font-semibold text-ink">Chưa có token Haravan</p>
                  <p className="text-[0.64rem] text-muted">Ụm Bò Milk và Bối Bối là hai cửa hàng riêng: cần hai token. Khi chưa cấu hình, các phân hệ phụ thuộc Haravan sẽ tạm khóa và tự mở khi có dữ liệu thật.</p>
                </div>
              </div>
              <ol className="mt-3 space-y-2 text-[0.7rem] leading-relaxed text-ink-2">
                {[
                  "Mỗi thương hiệu là một cửa hàng Haravan riêng → tạo 2 private app, 2 token.",
                  "Vào Haravan Admin → Ứng dụng → Private apps → Tạo private app cho từng store.",
                  "Cấp quyền đọc: Đơn hàng (com.read_orders), Sản phẩm, Khách hàng.",
                  "Dán 2 token vào apps/web/.env.local theo mẫu bên cạnh, rồi khởi động lại `npm run dev`.",
                ].map((step, index) => (
                  <li key={step} className="flex gap-2">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.55rem] font-bold text-brand">{index + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-surface px-2.5 py-2 text-[0.62rem] text-muted">
                <ShieldCheck size={13} className="mt-0.5 shrink-0 text-ok" />
                Không dán token vào mã nguồn hay biến môi trường kiểu <code className="font-mono">VITE_*</code>: mọi biến tiền tố VITE đều bị nhúng vào bundle trình duyệt.
              </p>
              <p className="mt-2 text-[0.62rem] leading-relaxed text-muted">
                Nếu cả hai thương hiệu dùng <strong className="text-ink">chung một store Haravan</strong>, chỉ cần đặt <code className="font-mono">HARAVAN_ACCESS_TOKEN</code> + <code className="font-mono">HARAVAN_SHOP_DOMAIN</code>; thương hiệu sẽ được suy ra theo SKU/tên sản phẩm.
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[0.7rem] font-semibold text-ink"><Database size={13} /> Cấu hình mẫu</p>
              <pre className="overflow-x-auto rounded-lg bg-[#0f1720] p-3 font-mono text-[0.66rem] leading-relaxed text-[#d7e3ee]">{ENV_SNIPPET}</pre>
              <div className="mt-3 grid gap-1.5 text-[0.64rem] text-muted">
                <p className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-ok" /> Đơn hàng, khách hàng, sản phẩm được nạp vào ứng dụng.</p>
                <p className="flex items-center gap-1.5"><CheckCircle2 size={12} className="text-ok" /> Proxy chặn mọi lệnh ghi khi <code className="font-mono">HARAVAN_ALLOW_WRITE=0</code>.</p>
                <p className="flex items-center gap-1.5"><Radio size={12} className="text-info" /> Webhook + SSE đẩy đơn tức thời; poll dự phòng mỗi 5 giây khi chưa có webhook.</p>
              </div>
              <a
                className="mt-3 inline-flex items-center gap-1 text-[0.68rem] font-semibold text-brand hover:underline"
                href="https://docs.haravan.com/docs/tutorials/authentication/private-app-authentication/"
                target="_blank"
                rel="noreferrer"
              >
                Tài liệu xác thực private app <ArrowUpRight size={12} />
              </a>
            </div>
          </div>
        )}

        {haravan.configured && (
          <>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <Metric icon={ShoppingBag} label="Đơn đã nạp" value={fmtNum(haravan.orderCount)} sub={haravan.stores.length > 1 ? `Tổng hợp ${haravan.stores.length} cửa hàng Haravan` : haravan.remoteOrderCount ? `Haravan báo ${fmtNum(haravan.remoteOrderCount)} đơn` : "50 đơn mới nhất"} />
              <Metric icon={Users} label="Khách hàng" value={fmtNum(haravan.customerCount)} sub="ánh xạ sang M19" tone="violet" />
              <Metric icon={Boxes} label="Sản phẩm" value={fmtNum(haravan.productCount)} sub="đã nạp toàn bộ danh mục Haravan" tone="info" />
              <Metric icon={Zap} label="Độ trễ đồng bộ" value={haravan.latencyMs ? `${haravan.latencyMs} ms` : "—"} sub={haravan.lastSyncAt ? `Lúc ${timeAgo(haravan.lastSyncAt)}` : "chưa đồng bộ"} tone="ok" />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-[0.64rem] text-muted">
              <span className="flex items-center gap-1"><Link2 size={12} /> {haravan.shopDomain || "Chưa khai báo tên miền cửa hàng"}</span>
              <span className="flex items-center gap-1"><Database size={12} /> {haravan.apiBase}</span>
              {haravan.rateLimit && <span className="flex items-center gap-1"><Clock3 size={12} /> Hạn mức {haravan.rateLimit}</span>}
              {haravan.tokenFingerprint && <span className="flex items-center gap-1 font-mono"><KeyRound size={12} /> token …{haravan.tokenFingerprint.slice(-8)}</span>}
              <ToneChip label={haravan.writeEnabled ? "Cho phép ghi" : "Chỉ đọc"} tone={haravan.writeEnabled ? "warn" : "ok"} />
              {haravan.lastSyncAt && <span className="flex items-center gap-1"><BadgeCheck size={12} className="text-ok" /> Đồng bộ {timeAgo(haravan.lastSyncAt)}</span>}
            </div>

            {haravan.stores.length > 0 && (
              <div className="mt-3 grid gap-2.5 md:grid-cols-2">
                {haravan.stores.map((store) => {
                  const failed = store.status === "ERROR";
                  return (
                    <div
                      key={store.key}
                      className={cn(
                        "rounded-xl border p-3",
                        failed ? "border-danger/30 bg-danger-soft" : "border-line bg-surface",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[0.6rem] font-bold"
                            style={{
                              background: store.key === "boi" ? "var(--violet-soft)" : "var(--brand-soft)",
                              color: store.key === "boi" ? "var(--violet)" : "var(--brand)",
                            }}
                          >
                            {store.key === "boi" ? "BB" : store.key === "umbo" ? "UB" : "HV"}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[0.76rem] font-semibold text-ink">{store.label}</p>
                            <p className="truncate text-[0.6rem] text-muted">{store.domain || `token ${store.tokenFingerprint?.slice(-8) ?? "—"}`}</p>
                          </div>
                        </div>
                        <ToneChip
                          label={failed ? "Lỗi" : store.status === "PENDING" ? "Chờ đồng bộ" : "Đã kết nối"}
                          tone={failed ? "danger" : store.status === "PENDING" ? "slate" : "ok"}
                          dot
                        />
                      </div>

                      {failed ? (
                        <p className="mt-2 text-[0.64rem] leading-relaxed text-ink-2">
                          <span className="font-semibold text-danger">{store.error}</span>
                          {store.hint ? ` — ${store.hint}` : ""}
                        </p>
                      ) : (
                        <div className="mt-2 grid grid-cols-3 gap-2 text-[0.62rem] text-muted">
                          <span><strong className="block text-[0.8rem] font-semibold text-ink">{fmtNum(store.orderCount)}</strong>đơn đã nạp</span>
                          <span><strong className="block text-[0.8rem] font-semibold text-ink">{fmtNum(store.customerCount)}</strong>khách hàng</span>
                          <span><strong className="block text-[0.8rem] font-semibold text-ink">{store.remoteOrderCount ? fmtNum(store.remoteOrderCount) : "—"}</strong>tổng đơn Haravan</span>
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-[0.6rem] text-muted">
                        <span className="flex items-center gap-1">
                          <Webhook size={11} className={store.webhookConfigured ? "text-ok" : "text-warn"} />
                          {store.webhookConfigured ? `${fmtNum(store.webhookHits ?? 0)} sự kiện webhook` : "Chưa bật webhook"}
                        </span>
                        <span className="flex items-center gap-1"><Activity size={11} /> {fmtNum(store.pollHits ?? 0)} lần poll</span>
                        <span className="flex items-center gap-1"><Clock3 size={11} /> {store.lastWebhookAt ? `webhook ${timeAgo(store.lastWebhookAt)}` : "chưa nhận webhook"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3 grid gap-2.5 lg:grid-cols-[1fr_1.15fr]">
              <div className="rounded-xl border border-line bg-surface p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-ink"><Radio size={13} /> Đồng bộ thời gian thực</p>
                  <ToneChip label={rtLabel} tone={rtTone} dot />
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[0.64rem] text-muted">
                  <span>Kênh: <strong className="text-ink">{rt.transport === "sse" ? "SSE · server push" : "Polling"}</strong></span>
                  <span>Sự kiện: <strong className="text-ink">{fmtNum(rt.events)}</strong></span>
                  <span>Cập nhật cuối: <strong className="text-ink">{rt.lastEventAt ? timeAgo(rt.lastEventAt) : "—"}</strong></span>
                  <span>Nguồn cuối: <strong className="text-ink">{rt.source === "webhook" ? "Webhook" : rt.source === "poll" ? "Poll" : "—"}</strong></span>
                  <span>Nhịp poll: <strong className="text-ink">{rt.pollMs ? `${Math.round(rt.pollMs / 1000)}s` : "—"}</strong></span>
                  <span>Webhook: <strong className="text-ink">{webhookStores.length}/{haravan.stores.length || 0} cửa hàng</strong></span>
                  <span className="col-span-2">Webhook gần nhất: <strong className="text-ink">{lastWebhook ? timeAgo(lastWebhook) : "chưa nhận"}</strong></span>
                </div>

                {fullyRealtime ? (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-ok-soft px-2.5 py-2 text-[0.62rem] leading-relaxed text-ink-2">
                    <BadgeCheck size={13} className="mt-0.5 shrink-0 text-ok" />
                    <span><strong className="text-ink">Realtime 100% đang hoạt động.</strong> Cả {haravan.stores.length} cửa hàng đã có webhook, SSE đang mở; đơn mới/cập nhật xuất hiện ngay khi Haravan gọi vào. Poll 5 giây vẫn chạy như lưới an toàn.</span>
                  </div>
                ) : (
                  <div className="mt-2 rounded-lg bg-surface-2 px-2.5 py-2 text-[0.62rem] leading-relaxed text-muted">
                    <p className="flex items-center gap-1 font-semibold text-ink"><Webhook size={12} /> Để đạt realtime 100%</p>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                      <li>Mở Haravan Admin → Cài đặt → Thông báo → Webhooks → Add webhook cho <strong>từng</strong> cửa hàng.</li>
                      <li>
                        Dán URL webhook:
                        <span className="mt-1 block space-y-1">
                          {haravan.stores.map((store) => {
                            const url = store.webhookUrl || `${haravan.publicUrl ?? "https://<tên-miền-công-khai>"}/api/haravan/${store.key}/webhook`;
                            const key = `url-${store.key}`;
                            return (
                              <span key={store.key} className="flex items-center gap-1.5">
                                <span className="w-16 shrink-0 text-[0.6rem] font-semibold text-ink">{store.label}</span>
                                <code className="min-w-0 flex-1 break-all rounded bg-surface px-1.5 py-0.5 font-mono text-[0.6rem] text-ink">{url}</code>
                                <button
                                  type="button"
                                  onClick={() => copy(key, url)}
                                  className="shrink-0 rounded p-1 text-muted transition hover:bg-surface hover:text-ink"
                                  title="Sao chép URL webhook"
                                >
                                  {copied === key ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
                                </button>
                              </span>
                            );
                          })}
                        </span>
                      </li>
                      <li>Chọn các chủ đề đơn hàng: tạo, cập nhật, huỷ, thanh toán, giao hàng.</li>
                      <li>Khi tạo webhook, dán giá trị <code className="font-mono">HARAVAN_WEBHOOK_SECRET</code> trong <code className="font-mono">apps/web/.env.local</code> vào ô <strong>secret</strong> để chữ ký HMAC khớp.</li>
                      <li>Máy local cần tunnel HTTPS công khai (cloudflared/ngrok); Haravan không gọi <code className="font-mono">localhost</code>.</li>
                    </ol>
                    {!haravan.publicUrl && (
                      <p className="mt-1.5 text-[0.6rem] text-warn">Chưa đặt <code className="font-mono">HARAVAN_PUBLIC_URL</code> — chạy <code className="font-mono">npm run tunnel</code> để có URL HTTPS và điền tự động.</p>
                    )}
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-line">
                <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
                  <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-ink"><Activity size={13} /> Sự kiện gần nhất</p>
                  <span className="text-[0.62rem] text-muted">{fmtNum(rt.events)} tổng</span>
                </div>
                <div className="divide-y divide-line">
                  {haravan.recentEvents.length === 0 && (
                    <p className="px-3 py-6 text-center text-[0.68rem] leading-relaxed text-muted">Chưa có sự kiện. Tạo hoặc cập nhật một đơn trên Haravan để thấy đơn xuất hiện ngay tại đây.</p>
                  )}
                  {haravan.recentEvents.map((event, index) => (
                    <div key={`${event.at}-${event.orderId}-${index}`} className="flex items-center gap-2 px-3 py-2">
                      <span
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[0.55rem] font-bold"
                        style={{
                          background: event.store === "boi" ? "var(--violet-soft)" : "var(--brand-soft)",
                          color: event.store === "boi" ? "var(--violet)" : "var(--brand)",
                        }}
                      >
                        {event.store === "boi" ? "BB" : "UB"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.7rem] font-semibold text-ink">{event.orderId}</p>
                        <p className="truncate text-[0.6rem] text-muted">{event.storeLabel} · {topicLabel(event.topic)} · {event.source === "webhook" ? "webhook" : "poll"}</p>
                      </div>
                      <span className="shrink-0 text-[0.6rem] text-muted">{timeAgo(event.at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {(haravan.error || haravan.hint) && haravan.status === "ERROR" && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2.5">
                <CircleAlert size={14} className="mt-0.5 shrink-0 text-danger" />
                <div className="min-w-0 text-[0.68rem] leading-relaxed">
                  <p className="font-semibold text-danger">{haravan.error}</p>
                  {haravan.hint && <p className="mt-0.5 text-ink-2">{haravan.hint}</p>}
                </div>
              </div>
            )}

            {connected && (
              <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
                <div className="overflow-hidden rounded-xl border border-line">
                  <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
                    <p className="text-[0.7rem] font-semibold text-ink">Đơn mới nhất từ Haravan</p>
                    <span className="text-[0.62rem] text-muted">{fmtNum(state.orders.length)} đơn · tổng {fmtVND(revenue)}</span>
                  </div>
                  <div className="divide-y divide-line">
                    {liveOrders.length === 0 && (
                      <p className="px-3 py-6 text-center text-[0.68rem] text-muted">Cửa hàng Haravan chưa có đơn nào trong trang đầu tiên.</p>
                    )}
                    {liveOrders.map((order) => (
                      <div key={order.id} className="flex items-center gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.72rem] font-semibold text-ink">{order.id} <span className="font-normal text-muted">· {order.items.length} mặt hàng</span></p>
                          <p className="truncate text-[0.62rem] text-muted">{order.items.map((item) => `${item.qty}× ${item.name}`).join(" · ") || "Không có chi tiết"}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[0.72rem] font-semibold text-ink">{fmtVND(order.total)}</p>
                          <p className="text-[0.6rem] text-muted">{timeAgo(order.createdAt)} · {order.payment}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-line">
                  <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
                    <p className="text-[0.7rem] font-semibold text-ink">Danh mục Haravan</p>
                    <span className="text-[0.6rem] text-muted">{fmtNum(haravan.productSample.length)} sản phẩm đã nạp</span>
                  </div>
                  <div className="divide-y divide-line">
                    {haravan.productSample.length === 0 && (
                      <p className="px-3 py-6 text-center text-[0.68rem] text-muted">Chưa đọc được sản phẩm. Kiểm tra quyền đọc sản phẩm của token.</p>
                    )}
                    {haravan.productSample.slice(0, 6).map((product) => (
                      <div key={product.id} className="flex items-center gap-2 px-3 py-2">
                        <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-3 text-muted">
                          {product.imageUrl
                            ? <img src={product.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                            : <Boxes size={13} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.7rem] font-medium text-ink">{product.name}</p>
                          <p className="truncate text-[0.6rem] text-muted">
                            {product.sku} · {fmtNum(product.variantCount)} biến thể{product.vendor ? ` · ${product.vendor}` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[0.68rem] font-semibold text-ink">{fmtVND(product.price)}</p>
                          <p className="text-[0.58rem] text-muted">
                            {product.inventoryTracked ? `tồn ${fmtNum(product.inventory)}` : "chưa theo dõi tồn"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <p className="mt-3 text-[0.6rem] leading-relaxed text-muted">
          Luồng dữ liệu: Haravan → proxy máy chủ <code className="font-mono">/api/haravan/*</code> → chuẩn hóa sang hợp đồng nội bộ → M02 Đơn hàng, M19 Khách hàng, M11 Kết nối.
          Đơn mới/cập nhật được đẩy tức thời xuống trình duyệt qua SSE khi webhook hoạt động; nếu chưa có webhook, proxy tự poll mỗi {Math.round((haravan.realtime.pollMs ?? 8000) / 1000)} giây và vẫn đẩy ngay xuống giao diện.
          Bản đồng bộ ghi đè đơn hàng và khách hàng bằng dữ liệu Haravan thật; danh mục sản phẩm được nạp đầy đủ (chỉ đọc) để tra cứu, không ghi ngược lên Haravan.
        </p>
      </div>
    </Card>
  );
}
