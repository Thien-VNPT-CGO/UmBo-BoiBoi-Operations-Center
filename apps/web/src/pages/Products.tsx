import { useMemo, useState } from "react";
import {
  Boxes, CheckCircle2, Database, ExternalLink, ImageOff, Layers, Package, RefreshCw, Store, TrendingUp, Warehouse,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { FeatureGate, FeatureMaintenanceNotice } from "../components/MaintenanceGate";
import { DataTable } from "../components/DataTable";
import { BarChart, DonutChart } from "../components/charts";
import { Card, CardHeader, Drawer, EmptyState, KpiCard, Tabs, ToneChip } from "../components/ui";
import { useApp } from "../store/AppStore";
import { cn, fmtCompact, fmtDate, fmtDateTime, fmtNum, fmtVND, timeAgo } from "../lib/utils";
import type { HaravanProductSummary } from "../lib/haravan";

type Tab = "catalog" | "performance";

interface SoldAgg {
  qty: number;
  revenue: number;
  orderIds: Set<string>;
}

const toneFor = (index: number) => ["brand", "violet", "info", "ok"][index % 4];

const priceRangeOf = (product: HaravanProductSummary) => {
  if (product.price <= 0 && product.priceMax <= 0) return "—";
  if (product.price === product.priceMax) return fmtVND(product.price);
  return `${fmtVND(product.price)} – ${fmtVND(product.priceMax)}`;
};

/** Đơn Haravan tạo SKU dự phòng `HV-<variant_id>` khi biến thể chưa có SKU. */
const orderSkuOf = (variant: { id: string; sku: string }) =>
  variant.sku || (/^\d+$/.test(variant.id) ? `HV-${variant.id}` : "");

export default function Products() {
  const { state, haravan, syncHaravan } = useApp();
  const [tab, setTab] = useState<Tab>("catalog");
  const [detail, setDetail] = useState<HaravanProductSummary | null>(null);
  const [storeFilter, setStoreFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const products = haravan.productSample;

  /** Doanh số thật tính từ dòng hàng của đơn Haravan đã nạp, tách theo cửa hàng + SKU. */
  const soldBySku = useMemo(() => {
    const map = new Map<string, SoldAgg>();
    for (const order of state.orders) {
      const storeKey = order.haravanId?.split(":")[0] ?? "";
      const seen = new Set<string>();
      for (const item of order.items) {
        const key = `${storeKey}:${item.sku}`;
        const current = map.get(key) ?? { qty: 0, revenue: 0, orderIds: new Set<string>() };
        current.qty += item.qty;
        current.revenue += item.qty * item.price;
        if (!seen.has(key)) {
          current.orderIds.add(order.id);
          seen.add(key);
        }
        map.set(key, current);
      }
    }
    return map;
  }, [state.orders]);

  const catalog = useMemo(() => products.map((product, index) => {
    const orderIds = new Set<string>();
    const countedSkus = new Set<string>();
    let soldQty = 0;
    let soldRevenue = 0;
    for (const variant of product.variants) {
      const sku = orderSkuOf(variant);
      if (countedSkus.has(sku)) continue;
      countedSkus.add(sku);
      const sold = soldBySku.get(`${product.storeKey}:${sku}`);
      if (!sold) continue;
      soldQty += sold.qty;
      soldRevenue += sold.revenue;
      for (const orderId of sold.orderIds) orderIds.add(orderId);
    }
    return {
      ...product,
      tone: toneFor(index),
      variantTotal: product.variantCount,
      priceRange: priceRangeOf(product),
      inventoryLabel: product.inventoryTracked ? product.inventory : "—",
      soldQty,
      soldRevenue,
      soldOrders: orderIds.size,
    };
  }), [products, soldBySku]);

  const rows = useMemo(() => catalog.filter((product) => {
    if (storeFilter !== "all" && product.storeKey !== storeFilter) return false;
    if (!search.trim()) return true;
    const needle = search.trim().toLowerCase();
    return [
      product.name,
      product.sku,
      product.vendor,
      product.productType,
      product.tags.join(" "),
      ...product.variants.map((variant) => variant.sku),
    ].join(" ").toLowerCase().includes(needle);
  }), [catalog, storeFilter, search]);

  const stores = haravan.stores;
  const totalInventory = catalog.reduce((sum, product) => sum + product.inventory, 0);
  const totalVariants = catalog.reduce((sum, product) => sum + product.variantTotal, 0);
  const totalRevenue = catalog.reduce((sum, product) => sum + product.soldRevenue, 0);
  const outOfStock = catalog.filter((product) => product.inventoryTracked && product.inventory <= 0).length;

  const storeSeries = stores.map((store, index) => ({
    label: store.label,
    value: catalog.filter((product) => product.storeKey === store.key).length,
    tone: toneFor(index),
  })).filter((item) => item.value > 0);

  const topByRevenue = [...catalog]
    .filter((product) => product.soldRevenue > 0)
    .sort((a, b) => b.soldRevenue - a.soldRevenue)
    .slice(0, 8)
    .map((product) => ({ label: product.name, value: product.soldRevenue }));

  const topByQty = [...catalog]
    .filter((product) => product.soldQty > 0)
    .sort((a, b) => b.soldQty - a.soldQty)
    .slice(0, 8);

  const realtime = haravan.realtime.state === "live";
  const detailSold = detail ? catalog.find((product) => product.id === detail.id) : undefined;

  return (
    <div>
      <PageHeader
        code="M28"
        title="Danh mục sản phẩm"
        description="Danh mục đọc trực tiếp từ Haravan cho cả hai cửa hàng Ụm Bò Milk và Bối Bối: tên, mô tả, ảnh, nhãn hàng, loại, tag, toàn bộ biến thể, giá bán và tồn kho. Doanh số tính từ dòng hàng của đơn thật."
        badges={
          <>
            <ToneChip label={realtime ? "Haravan realtime" : "Haravan · polling"} tone={realtime ? "ok" : "warn"} dot />
            <ToneChip label={`${fmtNum(products.length)} sản phẩm thật`} tone="brand" />
            <ToneChip label={`${fmtNum(totalVariants)} biến thể`} tone="violet" />
            <ToneChip label={`${stores.filter((store) => store.status === "CONNECTED").length}/${stores.length} cửa hàng`} tone="info" />
          </>
        }
        actions={
          <>
            <FeatureGate module="M28" feature="sync">
              <button className="btn btn-sm" onClick={() => void syncHaravan({ notify: true })}>
                <RefreshCw size={13} /> Đồng bộ Haravan
              </button>
            </FeatureGate>
            {haravan.lastSyncAt && (
              <span className="hidden text-[0.64rem] text-muted sm:inline">Cập nhật {timeAgo(haravan.lastSyncAt)}</span>
            )}
          </>
        }
      />

      <FeatureMaintenanceNotice module="M28" />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Sản phẩm từ Haravan" value={fmtNum(products.length)} sub={`${fmtNum(totalVariants)} biến thể · ${stores.length} cửa hàng`} icon={Package} tone="brand" />
        <KpiCard index={1} label="Tổng tồn kho" value={fmtNum(totalInventory)} sub="cộng toàn bộ biến thể" icon={Warehouse} tone="violet" />
        <KpiCard index={2} label="Doanh số từ đơn" value={fmtCompact(totalRevenue) + "₫"} sub={`${fmtNum(state.orders.length)} đơn đã nạp`} icon={TrendingUp} tone="ok" />
        <KpiCard index={3} label="Sản phẩm hết hàng" value={String(outOfStock)} sub="chỉ tính sản phẩm có theo dõi tồn kho" icon={Boxes} tone={outOfStock > 0 ? "warn" : "info"} />
      </div>

      <div className="mt-3">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "catalog", label: "Danh mục", count: rows.length },
            { id: "performance", label: "Hiệu quả bán", count: topByRevenue.length },
          ]}
        />
      </div>

      {tab === "catalog" && (
        <div className="mt-3 space-y-3">
          <Card className="flex flex-wrap items-center gap-2 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Store size={13} className="text-muted" />
              <span className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted">Cửa hàng</span>
            </div>
            <div className="flex flex-wrap items-center rounded-lg border border-line bg-surface-2 p-0.5">
              <button
                onClick={() => setStoreFilter("all")}
                className={cn(
                  "rounded-md px-2 py-1 text-[0.64rem] font-semibold transition-colors",
                  storeFilter === "all" ? "bg-ink text-surface" : "text-muted hover:text-ink",
                )}
              >
                Tất cả
              </button>
              {stores.map((store) => (
                <button
                  key={store.key}
                  onClick={() => setStoreFilter(store.key)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[0.64rem] font-semibold transition-colors",
                    storeFilter === store.key ? "bg-ink text-surface" : "text-muted hover:text-ink",
                  )}
                >
                  {store.label}
                </button>
              ))}
            </div>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm tên, SKU, nhãn hàng, tag…"
              className="input ml-auto w-full max-w-[240px] text-[0.72rem]"
            />
          </Card>

          <DataTable
            columns={[
              { key: "name", label: "Sản phẩm", subKey: "sku", width: "260px" },
              { key: "vendor", label: "Nhãn hàng" },
              { key: "productType", label: "Loại", kind: "tag" },
              { key: "priceRange", label: "Giá bán", align: "right" },
              { key: "variantCount", label: "Biến thể", kind: "num", align: "right" },
              { key: "inventoryLabel", label: "Tồn kho", kind: "num", align: "right" },
              { key: "soldQty", label: "Đã bán", kind: "num", align: "right" },
              { key: "soldRevenue", label: "Doanh số", kind: "money", align: "right" },
              { key: "storeLabel", label: "Cửa hàng", kind: "tag" },
            ]}
            rows={rows as unknown as Record<string, unknown>[]}
            searchKeys={["name", "sku", "vendor", "productType", "storeLabel"]}
            onRowClick={(row) => setDetail(products.find((product) => product.id === row.id) ?? null)}
            pageSize={10}
            exportName="umbo-haravan-products"
            footNote={`${fmtNum(rows.length)} sản phẩm · nguồn Haravan thật · tồn kho và giá tại lần đồng bộ gần nhất`}
          />

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader title="Phân bổ sản phẩm theo cửa hàng" subtitle="Số sản phẩm đồng bộ từ mỗi cửa hàng Haravan" icon={Layers} />
              <div className="px-4 pb-4">
                {storeSeries.length > 0 ? (
                  <DonutChart
                    series={storeSeries}
                    centerLabel="Tổng sản phẩm"
                    centerValue={fmtNum(products.length)}
                    height={190}
                  />
                ) : (
                  <EmptyState icon={Database} title="Chưa có sản phẩm" desc="Bấm Đồng bộ Haravan để nạp danh mục thật." />
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Kiểm soát danh mục" subtitle="Chỉ tính trên dữ liệu Haravan đã nạp" icon={CheckCircle2} />
              <div className="space-y-2 px-4 pb-4">
                {[
                  { l: "Sản phẩm hết hàng", v: String(outOfStock), ok: outOfStock === 0 },
                  { l: "Sản phẩm chưa phát sinh đơn", v: String(catalog.filter((product) => product.soldOrders === 0).length), ok: true },
                  { l: "Cửa hàng đang lỗi kết nối", v: String(stores.filter((store) => store.status === "ERROR").length), ok: stores.every((store) => store.status !== "ERROR") },
                  { l: "Cửa hàng đã bật webhook", v: `${stores.filter((store) => store.webhookConfigured).length}/${stores.length}`, ok: stores.some((store) => store.webhookConfigured) },
                ].map((row) => (
                  <div key={row.l} className="flex items-start justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                    <p className="text-[0.72rem] text-ink-2">{row.l}</p>
                    <span className={cn("shrink-0 text-[0.75rem] font-semibold tabular", row.ok ? "text-ok" : "text-warn")}>{row.v}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "performance" && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader
              title="Doanh số theo sản phẩm"
              subtitle="Top 8 · tính từ dòng hàng của đơn Haravan đã nạp"
              icon={TrendingUp}
              right={<ToneChip label="Dữ liệu thật" tone="ok" />}
            />
            <div className="px-2 pb-3">
              {topByRevenue.length > 0 ? (
                <BarChart height={280} horizontal format="money" series={[{ label: "Doanh số", tone: "brand", points: topByRevenue }]} />
              ) : (
                <div className="px-3 pb-3">
                  <EmptyState icon={TrendingUp} title="Chưa có doanh số" desc="Doanh số chỉ xuất hiện khi đơn Haravan có dòng hàng khớp SKU." />
                </div>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Sản phẩm bán chạy" subtitle="Xếp theo số lượng bán từ đơn thật" icon={Package} />
            <div className="divide-y divide-line">
              {topByQty.map((product) => (
                <div key={product.id} className="flex items-center gap-2.5 px-4 py-2.5">
                  <span className="h-7 w-1.5 rounded-full" style={{ background: `var(--${product.tone})` }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.74rem] font-medium text-ink">{product.name}</p>
                    <p className="truncate text-[0.62rem] text-muted">{product.sku} · {product.variantCount} biến thể · {product.storeLabel}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[0.72rem] font-semibold tabular text-ink">{fmtNum(product.soldQty)}</p>
                    <p className="text-[0.6rem] text-muted">{fmtCompact(product.soldRevenue)}₫</p>
                  </div>
                </div>
              ))}
              {topByQty.length === 0 && (
                <EmptyState icon={Package} title="Chưa có sản phẩm bán ra" desc="Cần đơn Haravan có dòng hàng khớp với SKU trong danh mục." />
              )}
            </div>
          </Card>
        </div>
      )}

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.name ?? "Chi tiết sản phẩm"}
        subtitle={detail ? `${detail.sku} · ${detail.storeLabel}` : undefined}
        width="560px"
      >
        {detail && (
          <div className="space-y-3">
            {detail.imageUrl ? (
              <img
                src={detail.imageUrl}
                alt={detail.name}
                loading="lazy"
                className="h-48 w-full rounded-xl border border-line bg-surface-2 object-cover"
              />
            ) : (
              <div className="grid h-28 w-full place-items-center rounded-xl border border-dashed border-line bg-surface-2 text-muted">
                <div className="flex flex-col items-center gap-1 text-[0.66rem]">
                  <ImageOff size={20} />
                  Haravan chưa có ảnh cho sản phẩm này
                </div>
              </div>
            )}

            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted">Nguồn</p>
              <p className="mt-0.5 text-[0.78rem] font-medium text-ink">Haravan · {detail.storeLabel}</p>
              <p className="mt-0.5 font-mono text-[0.62rem] text-muted">{detail.id}</p>
              {detail.url && (
                <a
                  href={detail.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-[0.66rem] font-semibold text-brand hover:underline"
                >
                  <ExternalLink size={11} /> Mở trên website Haravan
                </a>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {detail.vendor && <ToneChip label={detail.vendor} tone="brand" />}
              {detail.productType && <ToneChip label={detail.productType} tone="info" />}
              {detail.tags.map((tag) => <ToneChip key={tag} label={tag} tone="slate" />)}
              {!detail.inventoryTracked && <ToneChip label="Không theo dõi tồn kho" tone="slate" />}
              {detail.publishedAt
                ? <ToneChip label="Đã phát hành" tone="ok" dot />
                : <ToneChip label="Chưa phát hành" tone="warn" dot />}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { l: "Giá bán", v: priceRangeOf(detail) },
                { l: "Giá so sánh", v: detail.compareAtPrice > 0 ? fmtVND(detail.compareAtPrice) : "—" },
                { l: "Tồn kho", v: detail.inventoryTracked ? fmtNum(detail.inventory) : "Không quản lý" },
                { l: "Biến thể", v: fmtNum(detail.variantCount) },
                { l: "Đã bán", v: fmtNum(detailSold?.soldQty ?? 0) },
                { l: "Doanh số", v: fmtVND(detailSold?.soldRevenue ?? 0) },
              ].map((item) => (
                <div key={item.l} className="rounded-lg border border-line p-2.5">
                  <p className="text-[0.58rem] uppercase tracking-wide text-muted">{item.l}</p>
                  <p className="mt-0.5 font-display text-[0.95rem] font-semibold tabular text-ink">{item.v}</p>
                </div>
              ))}
            </div>

            {detail.options.length > 0 && (
              <div className="rounded-xl border border-line p-3">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted">Thuộc tính sản phẩm</p>
                <div className="mt-1 space-y-1">
                  {detail.options.map((option) => (
                    <div key={option.name} className="flex flex-wrap items-baseline gap-1.5">
                      <span className="text-[0.7rem] font-semibold text-ink">{option.name || "Thuộc tính"}:</span>
                      <span className="text-[0.7rem] text-ink-2">{option.values.join(" · ") || "—"}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.description && (
              <div className="rounded-xl border border-line p-3">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted">Mô tả từ Haravan</p>
                <p className="mt-1 whitespace-pre-line text-[0.72rem] leading-relaxed text-ink-2">{detail.description}</p>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-line">
              <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
                <p className="text-[0.7rem] font-semibold text-ink">Biến thể ({fmtNum(detail.variants.length)})</p>
                <span className="text-[0.6rem] text-muted">giá · tồn · đã bán</span>
              </div>
              <div className="scroll-thin overflow-x-auto">
                <table className="table-base min-w-full">
                  <thead>
                    <tr>
                      <th>Biến thể</th>
                      <th>SKU</th>
                      <th style={{ textAlign: "right" }}>Giá</th>
                      <th style={{ textAlign: "right" }}>Tồn</th>
                      <th style={{ textAlign: "right" }}>Đã bán</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.variants.map((variant) => {
                      const sold = soldBySku.get(`${detail.storeKey}:${orderSkuOf(variant)}`);
                      return (
                        <tr key={variant.id}>
                          <td>
                            <div className="text-[0.7rem] font-medium text-ink">{variant.title}</div>
                            {variant.options.length > 0 && (
                              <div className="text-[0.6rem] text-muted">{variant.options.join(" · ")}</div>
                            )}
                            {variant.barcode && (
                              <div className="font-mono text-[0.58rem] text-muted">{variant.barcode}</div>
                            )}
                          </td>
                          <td className="font-mono text-[0.64rem] text-muted">{variant.sku || "—"}</td>
                          <td style={{ textAlign: "right" }}>
                            <div className="tabular text-[0.68rem] text-ink">{fmtVND(variant.price)}</div>
                            {variant.compareAtPrice > variant.price && (
                              <div className="text-[0.58rem] text-muted line-through">{fmtVND(variant.compareAtPrice)}</div>
                            )}
                          </td>
                          <td style={{ textAlign: "right" }} className="tabular text-[0.68rem] text-ink-2">
                            {variant.inventoryManagement ? fmtNum(variant.inventory) : "—"}
                          </td>
                          <td style={{ textAlign: "right" }} className="tabular text-[0.68rem] text-ink-2">{fmtNum(sold?.qty ?? 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { l: "Ngày tạo", v: detail.createdAt ? fmtDate(detail.createdAt) : "—" },
                { l: "Cập nhật", v: detail.updatedAt ? fmtDateTime(detail.updatedAt) : "—" },
                { l: "Phát hành", v: detail.publishedAt ? fmtDate(detail.publishedAt) : "Chưa phát hành" },
                { l: "Handle", v: detail.handle || "—" },
              ].map((item) => (
                <div key={item.l} className="rounded-lg border border-line px-2.5 py-2">
                  <p className="text-[0.58rem] uppercase tracking-wide text-muted">{item.l}</p>
                  <p className="mt-0.5 truncate text-[0.7rem] font-medium text-ink">{item.v}</p>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.66rem] leading-relaxed text-muted">
              Tên, mô tả, ảnh, nhãn hàng, loại, tag và toàn bộ biến thể được đọc trực tiếp từ Haravan. Giá vốn và lịch sử giá
              chưa có nguồn thật nên không hiển thị; mọi thay đổi giá cần được duyệt trước khi ghi ngược lên Haravan.
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
