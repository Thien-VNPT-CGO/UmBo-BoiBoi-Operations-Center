import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertTriangle, ArrowRight, ArrowUpRight, BadgeCheck, Boxes, CircleDollarSign, Clock3, Database,
  Lock, Plug, Radio, RefreshCw, ShoppingBag, TrendingUp, Users, Wallet,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { FeatureGate, FeatureMaintenanceNotice } from "../components/MaintenanceGate";
import { AreaChart, BarChart, DonutChart } from "../components/charts";
import { Card, CardHeader, EmptyState, KpiCard, Progress, StatusBadge, ToneChip, Timeline } from "../components/ui";
import { useApp } from "../store/AppStore";
import { moduleByCode } from "../data/modules";
import { fmtCompact, fmtNum, fmtVND, timeAgo, cn, greeting } from "../lib/utils";
import type { BrandScope } from "../lib/types";

const stagger = (i: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.05, duration: 0.4 } });
const DAY = 86_400_000;

const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();

export default function Dashboard() {
  const { state, haravan, moduleData, syncHaravan } = useApp();
  const nav = useNavigate();
  const [scope, setScope] = useState<BrandScope>(state.brandScope);

  const orders = useMemo(
    () => state.orders.filter((order) => scope === "ALL" || order.brand === scope),
    [state.orders, scope],
  );
  const customers = useMemo(
    () => state.customers.filter((customer) => scope === "ALL" || customer.segment.includes(scope === "UMBO" ? "Ụm Bò" : scope === "BOIBOI" ? "Bối Bối" : "")),
    [state.customers, scope],
  );

  const todayStart = startOfDay(new Date());
  const today = orders.filter((order) => Date.parse(order.createdAt) >= todayStart);
  const revenue = orders.reduce((sum, order) => sum + order.total, 0);
  const revenueToday = today.reduce((sum, order) => sum + order.total, 0);
  const paidRevenue = orders.filter((order) => order.payment === "PAID").reduce((sum, order) => sum + order.total, 0);
  const unpaid = orders.filter((order) => order.payment === "UNPAID" || order.payment === "PARTIAL");
  const highRisk = orders.filter((order) => order.risk === "HIGH");
  const failed = orders.filter((order) => order.shipping === "FAILED_DELIVERY");
  const processing = orders.filter((order) => ["CONFIRMED", "PROCESSING", "READY_TO_SHIP"].includes(order.status));
  const lockedModules = Object.values(moduleData).filter((item) => !item.available);
  const openModules = Object.values(moduleData).filter((item) => item.available);

  const attention = useMemo(() => {
    const items: { id: string; title: string; meta: string; route: string; tone: string; tag: string }[] = [];
    for (const order of highRisk.slice(0, 3)) {
      items.push({ id: order.id, title: `Đơn giá trị cao ${order.id}`, meta: `${fmtVND(order.total)} · ${order.branchId}`, route: "/orders", tone: "danger", tag: "Rủi ro cao" });
    }
    for (const order of unpaid.slice(0, 3)) {
      items.push({ id: order.id, title: `Chưa thu tiền ${order.id}`, meta: `${fmtVND(order.total)} · ${order.payment}`, route: "/orders", tone: "warn", tag: "Công nợ" });
    }
    for (const order of failed.slice(0, 3)) {
      items.push({ id: order.id, title: `Giao thất bại ${order.id}`, meta: `${order.branchId} · cần liên hệ lại`, route: "/orders", tone: "danger", tag: "Vận chuyển" });
    }
    return items.slice(0, 6);
  }, [highRisk, unpaid, failed]);

  const revenueSeries = useMemo(() => {
    const buckets = Array.from({ length: 14 }, (_, index) => {
      const day = new Date(todayStart - (13 - index) * DAY);
      return { key: startOfDay(day), label: `${day.getDate()}/${day.getMonth() + 1}`, value: 0, value2: 0 };
    });
    const index = new Map(buckets.map((bucket) => [bucket.key, bucket]));
    for (const order of orders) {
      const bucket = index.get(startOfDay(new Date(order.createdAt)));
      if (!bucket) continue;
      bucket.value += order.total;
      if (order.payment === "PAID") bucket.value2 += order.total;
    }
    return buckets;
  }, [orders, todayStart]);

  const hourly = useMemo(() => {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({ label: `${hour}h`, value: 0 }));
    for (const order of today) {
      const hour = new Date(order.createdAt).getHours();
      buckets[hour].value += 1;
    }
    return buckets.filter((_, hour) => hour % 2 === 0);
  }, [today]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const order of orders) {
      for (const item of order.items) {
        const current = map.get(item.sku) ?? { name: item.name, qty: 0, revenue: 0 };
        current.qty += item.qty;
        current.revenue += item.qty * item.price;
        map.set(item.sku, current);
      }
    }
    return [...map.entries()]
      .map(([sku, value]) => ({ sku, ...value }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [orders]);

  const brandSeries = useMemo(() => [
    { label: "Ụm Bò Milk", value: orders.filter((order) => order.brand === "UMBO").reduce((sum, order) => sum + order.total, 0), tone: "brand" },
    { label: "Bối Bối", value: orders.filter((order) => order.brand === "BOIBOI").reduce((sum, order) => sum + order.total, 0), tone: "violet" },
  ].filter((item) => item.value > 0), [orders]);

  const connectedStores = haravan.stores.filter((store) => store.status === "CONNECTED").length;
  const realtime = haravan.realtime.state === "live";
  const scopedLabel = scope === "ALL" ? "toàn hệ thống" : scope === "UMBO" ? "Ụm Bò Milk" : "Bối Bối";

  return (
    <div>
      <PageHeader
        code="M01"
        title="Tổng quan CEO"
        description={`${greeting()}. Bức tranh vận hành tính trực tiếp trên dữ liệu Haravan thật: doanh thu, đơn, khách hàng, dòng tiền và tình trạng phân hệ. Không dùng số liệu tự tạo.`}
        badges={
          <>
            <ToneChip label={realtime ? "Realtime Haravan" : "Haravan · polling"} tone={realtime ? "ok" : "warn"} dot />
            <ToneChip label={scopedLabel} tone={scope === "ALL" ? "slate" : scope === "UMBO" ? "brand" : "violet"} />
            <ToneChip label={`${orders.length} đơn đã nạp`} tone="info" />
          </>
        }
        actions={
          <>
            <FeatureGate module="M01" feature="sync">
              <button className="btn btn-sm" onClick={() => void syncHaravan({ notify: true })}>
                <RefreshCw size={13} /> Đồng bộ Haravan
              </button>
            </FeatureGate>
            {state.haravan.lastSyncAt && (
              <span className="hidden text-[0.64rem] text-muted sm:inline">Cập nhật {timeAgo(state.haravan.lastSyncAt)}</span>
            )}
          </>
        }
      />

      <FeatureMaintenanceNotice module="M01" />

      {/* phạm vi thương hiệu — chỉ có dữ liệu thật */}
      <Card className="mt-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2">
          <span className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted">Phạm vi</span>
          <div className="flex flex-wrap items-center rounded-lg border border-line bg-surface-2 p-0.5">
            {([
              ["ALL", "Toàn hệ thống"],
              ["UMBO", "Ụm Bò Milk"],
              ["BOIBOI", "Bối Bối"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setScope(id)}
                className={cn(
                  "rounded-md px-2 py-1 text-[0.64rem] font-semibold transition-colors",
                  scope === id ? "bg-ink text-surface" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="ml-auto text-[0.64rem] text-muted">
            Đang xem <span className="font-semibold text-ink">{scopedLabel}</span> · doanh thu{" "}
            <span className="font-semibold tabular text-ink">{fmtCompact(revenue)}₫</span> ·{" "}
            <span className="font-semibold tabular text-ink">{fmtNum(orders.length)}</span> đơn
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard index={0} label="Doanh thu đã nạp" value={fmtCompact(revenue) + "₫"} sub={`${fmtNum(orders.length)} đơn · Haravan`} icon={TrendingUp} tone="brand" />
        <KpiCard index={1} label="Đơn hôm nay" value={fmtNum(today.length)} sub={fmtCompact(revenueToday) + "₫ phát sinh hôm nay"} icon={Boxes} tone="violet" />
        <KpiCard index={2} label="Tiền đã thanh toán" value={fmtCompact(paidRevenue) + "₫"} sub={`${revenue ? Math.round((paidRevenue / revenue) * 100) : 0}% giá trị đơn`} icon={Wallet} tone="ok" />
        <KpiCard index={3} label="Chưa thu tiền" value={String(unpaid.length)} sub={`${fmtCompact(unpaid.reduce((sum, order) => sum + order.total, 0))}₫ COD / chuyển khoản`} icon={CircleDollarSign} tone="warn" />
        <KpiCard index={4} label="Phân hệ mở khóa" value={`${openModules.length}/${openModules.length + lockedModules.length}`} sub={`${lockedModules.length} đang chờ dữ liệu thật`} icon={Lock} tone="danger" />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <motion.div {...stagger(0)}>
          <Card>
            <CardHeader
              title="Doanh thu & tiền đã thanh toán"
              subtitle="14 ngày gần nhất · tính trên đơn Haravan đã nạp, không nội suy"
              icon={TrendingUp}
              right={<ToneChip label="Haravan" tone="ok" />}
            />
            <div className="px-2 pb-3">
              {orders.length > 0 ? (
                <AreaChart
                  format="money"
                  height={262}
                  compare
                  series={[
                    { label: "Doanh thu ghi nhận", tone: "brand", points: revenueSeries },
                    { label: "Tiền đã thanh toán", tone: "ok", points: revenueSeries.map((point) => ({ label: point.label, value: point.value2 })) },
                  ]}
                />
              ) : (
                <EmptyState icon={Database} title="Chưa có đơn Haravan" desc="Bấm Đồng bộ Haravan để nạp dữ liệu thật. Biểu đồ sẽ dựng từ đơn thật, không có điểm mẫu." />
              )}
            </div>
            <div className="grid grid-cols-3 divide-x divide-line border-t border-line">
              {[
                { l: "Doanh thu 14 ngày", v: fmtCompact(revenueSeries.reduce((sum, point) => sum + point.value, 0)) + "₫" },
                { l: "Tiền đã thanh toán", v: fmtCompact(revenueSeries.reduce((sum, point) => sum + point.value2, 0)) + "₫" },
                { l: "Tỷ lệ thu tiền", v: revenue ? `${Math.round((paidRevenue / revenue) * 100)}%` : "—" },
              ].map((item) => (
                <div key={item.l} className="px-4 py-2.5">
                  <p className="text-[0.62rem] uppercase tracking-wide text-muted">{item.l}</p>
                  <p className="mt-0.5 font-display text-[0.95rem] font-semibold tabular text-ink">{item.v}</p>
                </div>
              ))}
            </div>
          </Card>
        </motion.div>

        <motion.div {...stagger(1)}>
          <Card className="flex h-full flex-col">
            <CardHeader title="Đơn cần chú ý" subtitle="Rủi ro cao · chưa thu tiền · giao thất bại" icon={AlertTriangle} right={<Link to="/orders" className="text-[0.68rem] font-semibold text-brand hover:underline">Tất cả</Link>} />
            <div className="flex-1 divide-y divide-line">
              {attention.length > 0 ? attention.map((item) => (
                <button key={`${item.tag}-${item.id}`} onClick={() => nav(item.route)} className="group flex w-full items-start gap-2.5 px-4 py-2.5 text-left hover:bg-surface-2">
                  <span className={cn("mt-0.5 rounded px-1.5 py-0.5 text-[0.55rem] font-semibold", item.tone === "danger" ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn")}>{item.tag}</span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[0.76rem] font-medium leading-snug text-ink group-hover:text-brand-deep">{item.title}</p>
                    <p className="mt-0.5 truncate text-[0.64rem] text-muted">{item.meta}</p>
                  </div>
                  <ArrowUpRight size={13} className="mt-1 shrink-0 text-muted group-hover:text-brand" />
                </button>
              )) : (
                <EmptyState icon={BadgeCheck} title="Không có đơn bất thường" desc="Không có đơn rủi ro cao, chưa thu tiền hoặc giao thất bại trong dữ liệu đã nạp." />
              )}
            </div>
            <div className="border-t border-line bg-surface-2 px-4 py-2.5">
              <div className="flex items-center justify-between text-[0.68rem]">
                <span className="text-muted">Đơn đang xử lý</span>
                <span className="font-semibold text-ink">{processing.length}</span>
              </div>
              <Progress value={orders.length ? Math.round((processing.length / orders.length) * 100) : 0} tone="brand" className="mt-1.5" />
              <p className="mt-1 text-[0.6rem] text-muted">Tỷ lệ trên tổng đơn Haravan đã nạp.</p>
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <motion.div {...stagger(2)} className="lg:col-span-2">
          <Card>
            <CardHeader title="Kết nối & sức khỏe dữ liệu" subtitle="Haravan, webhook, realtime và số bản ghi thật đang có" icon={Plug} right={<Link to="/integrations" className="text-[0.68rem] font-semibold text-brand hover:underline">Chi tiết</Link>} />
            <div className="grid gap-2.5 p-4 pt-1 sm:grid-cols-2">
              {[
                { l: "Cửa hàng Haravan", v: `${connectedStores}/${haravan.stores.length}`, s: haravan.status === "ERROR" ? "có cửa hàng lỗi" : "đang kết nối", ok: connectedStores > 0 },
                { l: "Realtime", v: realtime ? "SSE" : "Polling", s: haravan.realtime.lastEventAt ? `sự kiện cuối ${timeAgo(haravan.realtime.lastEventAt)}` : "chưa có sự kiện", ok: realtime },
                { l: "Webhook", v: `${haravan.stores.filter((store) => store.webhookConfigured).length}/${haravan.stores.length}`, s: "cửa hàng đã bật", ok: haravan.stores.some((store) => store.webhookConfigured) },
                { l: "Bản ghi thật", v: `${fmtNum(orders.length)} đơn · ${fmtNum(state.customers.length)} khách`, s: `${fmtNum(haravan.productSample.length)} SKU đã nạp`, ok: orders.length > 0 },
              ].map((item) => (
                <div key={item.l} className="rounded-xl border border-line bg-surface-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.62rem] uppercase tracking-wide text-muted">{item.l}</p>
                    <span className={cn("dot", item.ok ? "bg-ok" : "bg-warn")} />
                  </div>
                  <p className="mt-0.5 font-display text-[1.05rem] font-semibold tabular text-ink">{item.v}</p>
                  <p className="text-[0.6rem] text-muted">{item.s}</p>
                </div>
              ))}
            </div>
            {haravan.error && (
              <div className="mx-4 mb-3 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[0.66rem] text-danger">{haravan.error}</div>
            )}
          </Card>
        </motion.div>

        <motion.div {...stagger(3)}>
          <Card className="h-full">
            <CardHeader title="Phân hệ chờ dữ liệu" subtitle="Tự mở khi nguồn thật trả bản ghi đầu tiên" icon={Lock} />
            <div className="divide-y divide-line">
              {lockedModules.slice(0, 6).map((item) => (
                <Link key={item.code} to={moduleByCode[item.code]?.route ?? "/maintenance"} className="flex items-start gap-2 px-4 py-2 hover:bg-surface-2">
                  <Lock size={12} className="mt-0.5 shrink-0 text-warn" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.7rem] font-medium text-ink">{item.code} · {item.source}</p>
                    <p className="line-clamp-1 text-[0.6rem] text-muted">{item.requirement || item.detail}</p>
                  </div>
                </Link>
              ))}
              <Link to="/maintenance" className="flex items-center justify-between px-4 py-2 text-[0.66rem] font-medium text-brand hover:underline">
                Xem tất cả {lockedModules.length} phân hệ khóa
                <ArrowRight size={12} />
              </Link>
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <motion.div {...stagger(4)}>
          <Card className="h-full">
            <CardHeader title="Đơn theo giờ" subtitle="Hôm nay · từ đơn Haravan thật" icon={Clock3} />
            <div className="pb-2 pr-2">
              {today.length > 0 ? (
                <BarChart height={190} series={[{ label: "Đơn", tone: "violet", points: hourly }]} />
              ) : (
                <div className="px-4 pb-4"><EmptyState icon={Clock3} title="Hôm nay chưa có đơn" desc="Biểu đồ giờ chỉ dựng khi có đơn thật trong ngày." /></div>
              )}
            </div>
          </Card>
        </motion.div>

        <motion.div {...stagger(5)}>
          <Card className="h-full">
            <CardHeader title="Top sản phẩm" subtitle="Theo giá trị đơn đã nạp" icon={ShoppingBag} />
            <div className="space-y-2 px-4 pb-4">
              {topProducts.length > 0 ? topProducts.map((product, index) => (
                <div key={product.sku} className="flex items-center gap-2">
                  <span className="w-3 text-[0.62rem] font-semibold text-muted tabular">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.72rem] font-medium text-ink">{product.name}</p>
                    <p className="text-[0.6rem] text-muted">{product.sku} · {fmtNum(product.qty)} sản phẩm</p>
                  </div>
                  <span className="shrink-0 text-[0.68rem] font-semibold tabular text-ink-2">{fmtCompact(product.revenue)}₫</span>
                </div>
              )) : (
                <EmptyState icon={ShoppingBag} title="Chưa có sản phẩm trong đơn" desc="Cần ít nhất một đơn Haravan có dòng hàng." />
              )}
            </div>
          </Card>
        </motion.div>

        <motion.div {...stagger(6)}>
          <Card className="h-full">
            <CardHeader title="Cơ cấu hai thương hiệu" subtitle="Giá trị đơn đã nạp theo thương hiệu" icon={CircleDollarSign} right={<Link to="/products" className="text-[0.68rem] font-semibold text-brand hover:underline">M28</Link>} />
            <div className="px-3 pb-2">
              {brandSeries.length > 0 ? (
                <DonutChart series={brandSeries} centerLabel="Tổng" centerValue={fmtCompact(revenue) + "₫"} format="money" height={168} />
              ) : (
                <div className="px-1 pb-2"><EmptyState icon={CircleDollarSign} title="Chưa có dữ liệu thương hiệu" desc="Đơn Haravan sẽ được gán thương hiệu theo cửa hàng." /></div>
              )}
            </div>
            <div className="mt-auto grid grid-cols-2 gap-2 border-t border-line px-4 py-3">
              {[
                { l: "Đơn đã nạp", v: fmtNum(orders.length), tone: "brand" },
                { l: "Khách hàng", v: fmtNum(customers.length), tone: "info" },
                { l: "Chưa thu tiền", v: fmtNum(unpaid.length), tone: "warn" },
                { l: "Rủi ro cao", v: fmtNum(highRisk.length), tone: "danger" },
              ].map((item) => (
                <div key={item.l} className="rounded-lg border border-line p-2">
                  <p className="text-[0.56rem] uppercase tracking-wide text-muted">{item.l}</p>
                  <p className="mt-0.5 font-display text-[0.88rem] font-semibold tabular" style={{ color: `var(--${item.tone})` }}>{item.v}</p>
                </div>
              ))}
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.35fr_1fr]">
        <motion.div {...stagger(7)}>
          <Card className="h-full">
            <CardHeader title="Đơn gần nhất" subtitle="Bản ghi gốc từ Haravan · bấm để mở M02" icon={Boxes} right={<Link to="/orders" className="text-[0.68rem] font-semibold text-brand hover:underline">Mở M02</Link>} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Mã đơn</th><th>Thương hiệu</th><th>Trạng thái</th><th>Thanh toán</th><th className="text-right">Giá trị</th><th>Tạo lúc</th></tr></thead>
                <tbody>
                  {orders.slice(0, 7).map((order) => (
                    <tr key={order.haravanId} className="cursor-pointer" onClick={() => nav("/orders")}>
                      <td className="font-mono text-[0.68rem] text-ink-2">{order.id}</td>
                      <td className="text-[0.68rem] text-ink-2">{order.brand === "UMBO" ? "Ụm Bò" : "Bối Bối"}</td>
                      <td><StatusBadge value={order.status} /></td>
                      <td><StatusBadge value={order.payment} /></td>
                      <td className="text-right tabular text-[0.7rem] font-semibold text-ink">{fmtVND(order.total)}</td>
                      <td className="whitespace-nowrap text-[0.64rem] text-muted">{timeAgo(order.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {orders.length === 0 && <EmptyState icon={Database} title="Chưa nạp đơn Haravan" desc="Đồng bộ để lấy đơn thật. Không có dòng mẫu." />}
            </div>
          </Card>
        </motion.div>

        <motion.div {...stagger(8)}>
          <Card className="flex h-full flex-col">
            <CardHeader title="Nhịp hoạt động" subtitle="Sự kiện thật trong phiên · webhook và đồng bộ" icon={Radio} />
            <div className="max-h-[300px] flex-1 overflow-y-auto scroll-thin px-4 pb-4">
              {state.activity.length > 0 ? (
                <Timeline items={state.activity.slice(0, 8).map((item) => ({
                  at: item.at, title: item.title, detail: `${item.detail} · ${timeAgo(item.at)}`, tone: item.tone,
                }))} />
              ) : (
                <EmptyState icon={Radio} title="Chưa có sự kiện" desc="Sự kiện xuất hiện khi Haravan gửi webhook hoặc khi đồng bộ đơn." />
              )}
            </div>
            <div className="border-t border-line bg-surface-2 px-4 py-2.5">
              <div className="flex items-center gap-2 text-[0.65rem] text-muted">
                <Users size={12} className="text-brand" />
                <span>{fmtNum(state.customers.length)} khách hàng Haravan · {fmtNum(orders.length)} đơn trong bộ nhớ</span>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
