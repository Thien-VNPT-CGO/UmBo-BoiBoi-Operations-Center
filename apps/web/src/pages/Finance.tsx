import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle, ArrowUpRight, Banknote, CalendarRange, CheckCircle2, CircleAlert,
  CircleDollarSign, CreditCard, Database, Download, FileSpreadsheet, FileText, Filter, HandCoins, Info, Landmark,
  PackageCheck, Printer, ReceiptText, RefreshCw, Scale, ShieldCheck, SlidersHorizontal, Sparkles, Store,
  TrendingDown, TrendingUp, Truck, Users, Wallet,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { FeatureGate, FeatureMaintenanceNotice } from "../components/MaintenanceGate";
import { DataTable, type Column as TableColumn } from "../components/DataTable";
import { AreaChart, BarChart, DonutChart } from "../components/charts";
import { Card, CardHeader, EmptyState, KpiCard, Progress, Tabs, ToneChip, Toggle } from "../components/ui";
import { useApp } from "../store/AppStore";
import {
  buildRevenueReport, columnByKey, columnTotal, defaultColumnKeys, defaultRevenueFilters, formatColumnValue,
  PRESET_LABEL, REVENUE_COLUMNS, smartAnalysis,
  type RevenueColumn, type RevenueFilters, type RevenuePreset, type RevenueReport, type RevenueSummary,
} from "../lib/revenue";
import {
  buildBrandedCsv, buildReportHtml, buildVoucherBatchHtml, buildVoucherHtml, copyrightLine, downloadTextFile,
  LOGO_PATH, openReportForPrint, reportBrandLabel, safeFileName,
  type ReportBrand, type ReportColumn, type ReportKpi, type ReportTable,
} from "../lib/reportExport";
import {
  buildVouchers, voucherSummary,
  type Voucher, type VoucherKind,
} from "../lib/vouchers";
import { cn, fmtCompact, fmtDate, fmtNum, fmtVND, statusMeta, timeAgo } from "../lib/utils";

type Tab = "revenue" | "reconcile" | "vouchers" | "report";

const PRESETS: RevenuePreset[] = ["today", "7d", "30d", "90d", "month", "quarter", "year", "all", "custom"];

const toneBg = (tone: string) => ({ background: `var(--${tone}-soft)`, color: `var(--${tone})` });

function SectionCard({
  title, subtitle, icon: Icon, right, children, className,
}: {
  title: string; subtitle?: string; icon?: React.ComponentType<{ size?: number | string; className?: string }>;
  right?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader title={title} subtitle={subtitle} icon={Icon} right={right} />
      <div className="px-5 pb-5">{children}</div>
    </Card>
  );
}

function MiniStat({ label, value, sub, tone = "brand", icon: Icon }: {
  label: string; value: string; sub?: string; tone?: string;
  icon?: React.ComponentType<{ size?: number | string; className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted">{label}</p>
        {Icon && <span className="grid h-6 w-6 place-items-center rounded-md" style={toneBg(tone)}><Icon size={12} /></span>}
      </div>
      <p className="mt-1 font-display text-[1.02rem] font-semibold tabular text-ink">{value}</p>
      {sub && <p className="mt-0.5 text-[0.65rem] text-muted">{sub}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Kỳ xuất báo cáo: ngày / tháng / năm / cột mốc                      */
/* ------------------------------------------------------------------ */

type ExportMode = "day" | "month" | "year" | "range" | "all";

const EXPORT_MODES: { id: ExportMode; label: string }[] = [
  { id: "day", label: "Theo ngày" },
  { id: "month", label: "Theo tháng" },
  { id: "year", label: "Theo năm" },
  { id: "range", label: "Cột mốc" },
  { id: "all", label: "Toàn bộ" },
];

const pad2 = (value: number) => String(value).padStart(2, "0");
const isoDay = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

function monthBounds(value: string): { from: string; to: string } {
  const [yearRaw, monthRaw] = value.split("-").map(Number);
  const now = new Date();
  const year = yearRaw || now.getFullYear();
  const month = monthRaw || now.getMonth() + 1;
  return { from: `${year}-${pad2(month)}-01`, to: isoDay(new Date(year, month, 0)) };
}

function yearBounds(value: string): { from: string; to: string } {
  const year = Number(value) || new Date().getFullYear();
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

function buildReportKpis(summary: RevenueSummary, debtCount: number): ReportKpi[] {
  return [
    { label: "Doanh thu gộp", value: fmtVND(summary.gross), sub: `${fmtNum(summary.orders)} đơn hàng`, tone: "brand" },
    { label: "Đã thu", value: fmtVND(summary.collected), sub: `${summary.collectRate.toFixed(1)}% doanh thu`, tone: "ok" },
    { label: "Còn phải thu", value: fmtVND(summary.outstanding), sub: `${fmtNum(debtCount)} khách còn nợ`, tone: "warn" },
    { label: "COD chờ đối soát", value: fmtVND(summary.codPending), sub: `${summary.codShare.toFixed(1)}% doanh thu`, tone: "info" },
    { label: "Giảm giá", value: fmtVND(summary.discount), sub: `${summary.discountRate.toFixed(1)}% giá trị hàng`, tone: "violet" },
    { label: "Phí ship tạm tính", value: fmtVND(summary.shippingFee), sub: "shipping_lines · khách trả", tone: "slate" },
    ...(summary.shippingFeeActual > 0
      ? [{ label: "Phí ship chính thức", value: fmtVND(summary.shippingFeeActual), sub: "real_shipping_fee · hãng báo", tone: "info" as const }]
      : []),
    { label: "Thuế", value: fmtVND(summary.tax), sub: "Theo Haravan", tone: "slate" },
    { label: "Hoàn tiền", value: fmtVND(summary.refunded), sub: "Cần chứng từ đối chiếu", tone: "danger" },
    { label: "Doanh thu sau hoàn tiền", value: fmtVND(summary.netRevenue), sub: "Doanh thu gộp trừ hoàn tiền", tone: "violet" },
  ];
}

function buildReportTables(
  report: RevenueReport,
  selectedColumns: RevenueColumn[],
  options: { includeProducts: boolean; includeCustomers: boolean; includeDetail: boolean },
): ReportTable[] {
  const summary = report.summary;
  const debtRows = report.customers.filter((customer) => customer.outstanding > 0);
  const sortedRows = [...report.rows].sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO));
  const { includeProducts, includeCustomers, includeDetail } = options;
  const tables: ReportTable[] = [];

  tables.push({
    title: "Tổng hợp theo thương hiệu",
    columns: [
      { key: "brand", label: "Thương hiệu" },
      { key: "orders", label: "Số đơn", align: "right" },
      { key: "gross", label: "Doanh thu", align: "right" },
      { key: "collected", label: "Đã thu", align: "right" },
      { key: "outstanding", label: "Còn phải thu", align: "right" },
    ],
    rows: report.brands.map((brand) => ({
      brand: brand.label,
      orders: fmtNum(brand.orders),
      gross: fmtVND(brand.gross),
      collected: fmtVND(brand.collected),
      outstanding: fmtVND(brand.outstanding),
    })),
    totals: {
      brand: "Tổng cộng",
      orders: fmtNum(summary.orders),
      gross: fmtVND(summary.gross),
      collected: fmtVND(summary.collected),
      outstanding: fmtVND(summary.outstanding),
    },
  });

  tables.push({
    title: "Cơ cấu thanh toán",
    columns: [
      { key: "method", label: "Phương thức" },
      { key: "orders", label: "Số đơn", align: "right" },
      { key: "gross", label: "Doanh thu", align: "right" },
      { key: "collected", label: "Đã thu", align: "right" },
      { key: "outstanding", label: "Còn phải thu", align: "right" },
    ],
    rows: report.methods.map((method) => ({
      method: method.label,
      orders: fmtNum(method.orders),
      gross: fmtVND(method.gross),
      collected: fmtVND(method.collected),
      outstanding: fmtVND(method.outstanding),
    })),
    totals: {
      method: "Tổng cộng",
      orders: fmtNum(summary.orders),
      gross: fmtVND(summary.gross),
      collected: fmtVND(summary.collected),
      outstanding: fmtVND(summary.outstanding),
    },
  });

  tables.push({
    title: "Tuổi công nợ",
    columns: [
      { key: "bucket", label: "Nhóm tuổi" },
      { key: "orders", label: "Số đơn", align: "right" },
      { key: "amount", label: "Giá trị còn phải thu", align: "right" },
    ],
    rows: report.aging.map((bucket) => ({ bucket: bucket.label, orders: fmtNum(bucket.orders), amount: fmtVND(bucket.amount) })),
    totals: { bucket: "Tổng cộng", orders: fmtNum(report.aging.reduce((sum, bucket) => sum + bucket.orders, 0)), amount: fmtVND(summary.outstanding) },
  });

  if (includeProducts && report.products.length > 0) {
    tables.push({
      title: "Top sản phẩm theo doanh thu hàng hoá",
      note: "Doanh thu dòng hàng đã phân bổ chiết khấu, phí giao và thuế theo tỷ lệ từng đơn.",
      columns: [
        { key: "sku", label: "SKU" },
        { key: "name", label: "Sản phẩm" },
        { key: "qty", label: "SL", align: "right" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "revenue", label: "Doanh thu", align: "right" },
      ],
      rows: report.products.slice(0, 25).map((product) => ({
        sku: product.sku,
        name: product.name,
        qty: fmtNum(product.qty),
        orders: fmtNum(product.orders),
        revenue: fmtVND(product.revenue),
      })),
    });
  }

  if (includeCustomers && debtRows.length > 0) {
    tables.push({
      title: "Công nợ theo khách hàng",
      columns: [
        { key: "code", label: "Mã khách" },
        { key: "name", label: "Khách hàng" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "revenue", label: "Doanh thu", align: "right" },
        { key: "collected", label: "Đã thu", align: "right" },
        { key: "outstanding", label: "Còn phải thu", align: "right" },
      ],
      rows: debtRows.slice(0, 40).map((customer) => ({
        code: customer.code,
        name: customer.name,
        orders: fmtNum(customer.orders),
        revenue: fmtVND(customer.revenue),
        collected: fmtVND(customer.collected),
        outstanding: fmtVND(customer.outstanding),
      })),
      totals: {
        code: "Tổng cộng",
        name: `${fmtNum(debtRows.length)} khách`,
        orders: "",
        revenue: fmtVND(debtRows.reduce((sum, customer) => sum + customer.revenue, 0)),
        collected: fmtVND(debtRows.reduce((sum, customer) => sum + customer.collected, 0)),
        outstanding: fmtVND(debtRows.reduce((sum, customer) => sum + customer.outstanding, 0)),
      },
    });
  }

  if (report.daily.length > 0) {
    tables.push({
      title: "Diễn biến doanh thu theo thời gian",
      note: report.daily.length > 62 ? "Tổng hợp theo tháng do kỳ báo cáo dài." : "Tổng hợp theo ngày.",
      columns: [
        { key: "label", label: "Kỳ" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "gross", label: "Doanh thu", align: "right" },
        { key: "collected", label: "Đã thu", align: "right" },
        { key: "outstanding", label: "Còn phải thu", align: "right" },
      ],
      rows: report.daily.map((point) => ({
        label: point.label,
        orders: fmtNum(point.orders),
        gross: fmtVND(point.gross),
        collected: fmtVND(point.collected),
        outstanding: fmtVND(point.outstanding),
      })),
      totals: {
        label: "Tổng cộng",
        orders: fmtNum(summary.orders),
        gross: fmtVND(summary.gross),
        collected: fmtVND(summary.collected),
        outstanding: fmtVND(summary.outstanding),
      },
      compact: true,
    });
  }

  tables.push({
    title: "Cơ cấu trạng thái đơn",
    note: "Chỉ tính đơn không huỷ; đơn huỷ được nêu ở phần ngoại lệ và ghi chú.",
    columns: [
      { key: "status", label: "Trạng thái" },
      { key: "orders", label: "Số đơn", align: "right" },
      { key: "gross", label: "Giá trị đơn", align: "right" },
      { key: "collected", label: "Đã thu", align: "right" },
      { key: "outstanding", label: "Còn phải thu", align: "right" },
    ],
    rows: report.statuses.map((status) => ({
      status: status.label,
      orders: fmtNum(status.orders),
      gross: fmtVND(status.gross),
      collected: fmtVND(status.collected),
      outstanding: fmtVND(status.outstanding),
    })),
    totals: {
      status: "Tổng cộng",
      orders: fmtNum(summary.orders),
      gross: fmtVND(summary.gross),
      collected: fmtVND(summary.collected),
      outstanding: fmtVND(summary.outstanding),
    },
    compact: true,
  });

  if (report.anomalies.length > 0) {
    tables.push({
      title: "Ngoại lệ cần kế toán xử lý",
      note: "Sinh tự động từ đơn thật: giao rồi chưa thu, COD quá hạn, thanh toán một phần, hoàn tiền, chiết khấu cao…",
      columns: [
        { key: "orderId", label: "Đơn" },
        { key: "kind", label: "Loại ngoại lệ" },
        { key: "reason", label: "Lý do" },
        { key: "amount", label: "Giá trị", align: "right" },
      ],
      rows: report.anomalies.slice(0, 60).map((anomaly) => ({
        orderId: anomaly.orderId,
        kind: anomaly.kind,
        reason: anomaly.reason,
        amount: fmtVND(anomaly.amount),
      })),
      compact: true,
    });
  }

  if (includeDetail && selectedColumns.length > 0) {
    const detailColumns: ReportColumn[] = selectedColumns.map((column) => ({
      key: column.key,
      label: column.label,
      align: column.align,
    }));
    const detailRows = sortedRows.map((row) => {
      const record: Record<string, string | number> = {};
      for (const column of selectedColumns) record[column.key] = formatColumnValue(column, row);
      return record;
    });
    const totals: Record<string, string | number> = {};
    selectedColumns.forEach((column, index) => {
      const total = columnTotal(column, report);
      totals[column.key] = total === null ? (index === 0 ? "TỔNG CỘNG" : "") : column.kind === "money" ? fmtVND(total) : fmtNum(total);
    });
    tables.push({
      title: "Chi tiết đơn hàng",
      note: `${fmtNum(sortedRows.length)} đơn trong phạm vi đã chọn. Đơn huỷ vẫn hiển thị để đối chiếu nhưng không cộng vào doanh thu.`,
      columns: detailColumns,
      rows: detailRows,
      totals,
      compact: true,
    });
  }

  return tables;
}

export default function Finance() {
  const { state, addToast, requirePermission, can, currentUser, haravan, syncHaravan } = useApp();
  const [tab, setTab] = useState<Tab>("revenue");
  const [filters, setFilters] = useState<RevenueFilters>(() => ({ ...defaultRevenueFilters(), brand: "ALL" }));
  const [columnKeys, setColumnKeys] = useState<string[] | null>(null);
  const [exportTitle, setExportTitle] = useState("Báo cáo doanh thu");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("landscape");
  const [exportMode, setExportMode] = useState<ExportMode>("all");
  const [includeDetail, setIncludeDetail] = useState(true);
  const [includeProducts, setIncludeProducts] = useState(true);
  const [includeCustomers, setIncludeCustomers] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(true);
  const [includeInsights, setIncludeInsights] = useState(true);
  const [includeVouchers, setIncludeVouchers] = useState(true);
  const [voucherKind, setVoucherKind] = useState<"ALL" | VoucherKind>("ALL");

  /** Phạm vi thương hiệu toàn cục được ưu tiên; chỉ khi chọn "Tổng" mới dùng bộ lọc riêng. */
  const effectiveFilters = useMemo<RevenueFilters>(() => ({
    ...filters,
    brand: state.brandScope !== "ALL" ? state.brandScope : filters.brand,
  }), [filters, state.brandScope]);

  const report = useMemo(
    () => buildRevenueReport(state.orders, state.customers, effectiveFilters),
    [state.orders, state.customers, effectiveFilters],
  );

  const coverage = useMemo(() => ({
    loaded: state.orders.length,
    remote: haravan.remoteOrderCount,
    lastSync: haravan.lastSyncAt,
  }), [state.orders.length, haravan.remoteOrderCount, haravan.lastSyncAt]);

  /** Phiếu thu/chi sinh từ đơn thật trong kỳ đang xem. */
  const vouchers = useMemo(() => buildVouchers(report), [report]);
  const voucherStats = useMemo(() => voucherSummary(vouchers), [vouchers]);
  const visibleVouchers = useMemo(
    () => (voucherKind === "ALL" ? vouchers : vouchers.filter((voucher) => voucher.kind === voucherKind)),
    [vouchers, voucherKind],
  );
  const voucherRows = useMemo(() => visibleVouchers.map((voucher) => ({
    id: voucher.id,
    number: voucher.number,
    kind: voucher.kindLabel,
    date: voucher.dateISO,
    brand: voucher.brandLabel,
    party: voucher.partyName,
    reason: voucher.reason,
    method: voucher.methodLabel,
    amount: voucher.amount,
    order: voucher.orderCode,
  })), [visibleVouchers]);

  const smart = useMemo(() => smartAnalysis(report, coverage), [report, coverage]);
  const summary = report.summary;
  const exportBrand: ReportBrand = effectiveFilters.brand;

  /** Ngày bắt đầu / kết thúc kỳ đang xem, theo giờ máy để hiển thị đúng trên input. */
  const rangeFrom = isoDay(new Date(report.range.fromISO));
  const rangeTo = isoDay(new Date(report.range.toISO));

  /** Các năm có đơn thật để chọn nhanh khi xuất theo năm. */
  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (const order of state.orders) {
      const year = new Date(order.createdAt).getFullYear();
      if (Number.isFinite(year)) years.add(year);
    }
    years.add(new Date().getFullYear());
    return [...years].sort((a, b) => b - a);
  }, [state.orders]);

  /** Danh mục phương thức không phụ thuộc bộ lọc phương thức hiện tại, để còn chuyển qua lại được. */
  const methodOptions = useMemo(
    () => buildRevenueReport(state.orders, state.customers, { ...effectiveFilters, method: "ALL" }).methods,
    [state.orders, state.customers, effectiveFilters],
  );

  /** Mức độ phủ của các trường doanh thu Haravan trên dữ liệu đã nạp. */
  const haravanCoverage = useMemo(() => {
    const live = report.rows.filter((row) => !row.isCancelled);
    const total = live.length || 1;
    const pct = (count: number) => Math.round((count / total) * 100);
    return [
      { label: "Tổng đơn & doanh thu", value: pct(live.filter((row) => row.total > 0).length), detail: "total_price" },
      { label: "Trạng thái thanh toán", value: pct(live.filter((row) => row.order.financialStatus).length), detail: "financial_status" },
      { label: "Phương thức thanh toán", value: pct(live.filter((row) => row.method).length), detail: "gateway / gateway_code" },
      { label: "Giảm giá", value: pct(live.filter((row) => row.discount > 0).length), detail: "total_discounts" },
      { label: "Mã giảm giá", value: pct(live.filter((row) => row.discountCode).length), detail: "discount_codes" },
      { label: "Phí giao hàng", value: pct(live.filter((row) => row.shippingFee > 0).length), detail: "shipping_lines" },
      { label: "Thuế", value: pct(live.filter((row) => row.tax > 0).length), detail: "total_tax" },
      { label: "COD", value: pct(live.filter((row) => row.cod > 0).length), detail: "COD gateway" },
      { label: "Fulfillment", value: pct(live.filter((row) => row.order.fulfillmentStatus).length), detail: "fulfillment_status" },
      { label: "Mã vận đơn", value: pct(live.filter((row) => row.tracking).length), detail: "tracking_number" },
      { label: "Ngày giao", value: pct(live.filter((row) => row.deliveredAt).length), detail: "delivered_date" },
      { label: "Nguồn đơn", value: pct(live.filter((row) => row.source).length), detail: "source_name" },
    ];
  }, [report.rows]);

  const availableColumns = useMemo(
    () => REVENUE_COLUMNS.filter((column) => column.available(report)),
    [report],
  );

  const selectedKeys = useMemo(() => {
    const base = columnKeys ?? defaultColumnKeys(report);
    const valid = base.filter((key) => availableColumns.some((column) => column.key === key));
    return valid.length > 0 ? valid : defaultColumnKeys(report);
  }, [columnKeys, report, availableColumns]);

  const selectedColumns = useMemo(
    () => selectedKeys.map((key) => columnByKey.get(key)).filter((column): column is RevenueColumn => Boolean(column)),
    [selectedKeys],
  );

  const sortedRows = useMemo(
    () => [...report.rows].sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO)),
    [report.rows],
  );

  const toggleColumn = (key: string) => {
    setColumnKeys((previous) => {
      const base = previous ?? defaultColumnKeys(report);
      if (base.includes(key)) {
        if (base.length === 1) return base;
        return base.filter((item) => item !== key);
      }
      return [...base, key];
    });
  };

  const tableColumns = useMemo<TableColumn[]>(() => selectedColumns.map((column) => ({
    key: column.key,
    label: column.label,
    align: column.align,
    kind: column.kind === "money" ? "money" : column.kind === "num" ? "num" : column.kind === "status" ? "status" : "text",
  })), [selectedColumns]);

  const tableRows = useMemo(() => sortedRows.map((row, index) => {
    const record: Record<string, unknown> = { id: `${row.order.id}-${index}` };
    for (const column of selectedColumns) {
      const raw = column.raw(row);
      record[column.key] = column.kind === "date" ? (raw && String(raw) !== "—" ? fmtDate(String(raw)) : "—") : raw;
    }
    return record;
  }), [sortedRows, selectedColumns]);

  const dailySeries = useMemo(() => ([
    { label: "Doanh thu", tone: "brand", points: report.daily.map((point) => ({ label: point.label, value: point.gross })) },
    { label: "Đã thu", tone: "ok", points: report.daily.map((point) => ({ label: point.label, value: point.collected })) },
  ]), [report.daily]);

  const paymentSeries = useMemo(() => ([{
    label: "Doanh thu",
    tone: "info",
    points: report.payments.map((payment) => ({ label: statusMeta(payment.key).label, value: payment.gross })),
  }]), [report.payments]);

  const productSeries = useMemo(() => ([{
    label: "Doanh thu",
    tone: "violet",
    points: report.products.slice(0, 6).map((product) => ({
      label: product.name.length > 22 ? `${product.name.slice(0, 21)}…` : product.name,
      value: product.revenue,
    })),
  }]), [report.products]);

  const kpis = useMemo(() => {
    const cards: {
      label: string; value: string; sub?: string; delta?: string; deltaTone?: "ok" | "danger";
      icon: React.ComponentType<{ size?: number | string; className?: string }>; tone: string; spark?: number[];
    }[] = [
      { label: "Doanh thu gộp", value: fmtVND(summary.gross), sub: `${fmtNum(summary.orders)} đơn · AOV ${fmtVND(summary.aov)}`, delta: summary.previousGross > 0 ? `${summary.grossDelta >= 0 ? "+" : ""}${summary.grossDelta.toFixed(1)}%` : undefined, deltaTone: summary.grossDelta >= 0 ? "ok" as const : "danger" as const, icon: CircleDollarSign, tone: "brand", spark: report.daily.map((point) => point.gross) },
      { label: "Đã thu", value: fmtVND(summary.collected), sub: `${summary.collectRate.toFixed(1)}% doanh thu`, icon: Banknote, tone: "ok", spark: report.daily.map((point) => point.collected) },
      { label: "Còn phải thu", value: fmtVND(summary.outstanding), sub: `${fmtNum(report.aging[2].orders + report.aging[3].orders)} đơn trên 30 ngày`, icon: HandCoins, tone: summary.outstanding > 0 ? "warn" : "ok" },
      { label: "COD chờ đối soát", value: fmtVND(summary.codPending), sub: `${summary.codShare.toFixed(1)}% doanh thu`, icon: Truck, tone: summary.codPending > 0 ? "info" : "ok" },
      { label: "Giảm giá", value: fmtVND(summary.discount), sub: `${summary.discountRate.toFixed(1)}% giá trị hàng`, icon: ReceiptText, tone: "violet" },
      { label: "Phí ship tạm tính", value: fmtVND(summary.shippingFee), sub: "shipping_lines · khách trả", icon: PackageCheck, tone: "info" },
      { label: "Phí ship chính thức", value: fmtVND(summary.shippingFeeActual), sub: "real_shipping_fee · hãng báo", icon: Truck, tone: summary.shippingFeeActual > 0 ? "info" : "slate" },
      { label: "Thuế", value: fmtVND(summary.tax), sub: "Theo dữ liệu Haravan", icon: Landmark, tone: "slate" },
      { label: "Doanh thu hàng hoá", value: fmtVND(summary.goods), sub: `Sau khi trừ phí giao và thuế`, icon: Scale, tone: "ok" },
      { label: "Doanh thu sau hoàn tiền", value: fmtVND(summary.netRevenue), sub: `Đã trừ ${fmtVND(summary.refunded)} hoàn tiền`, icon: Banknote, tone: summary.netRevenue < summary.gross ? "violet" : "ok" },
    ];
    if (summary.refunded > 0) {
      cards.push({ label: "Hoàn tiền", value: fmtVND(summary.refunded), sub: "Cần đối chiếu chứng từ", icon: CreditCard, tone: "danger" });
    }
    return cards;
  }, [summary, report.daily, report.aging]);

  const anomalyRows = useMemo(() => report.anomalies.map((anomaly, index) => ({
    id: `${anomaly.id}-${index}`,
    orderId: anomaly.orderId,
    kind: anomaly.kind,
    reason: anomaly.reason,
    amount: anomaly.amount,
  })), [report.anomalies]);

  const debtRows = useMemo(() => report.customers
    .filter((customer) => customer.outstanding > 0)
    .map((customer) => ({
      id: customer.id,
      name: customer.name,
      code: customer.code,
      orders: customer.orders,
      revenue: customer.revenue,
      collected: customer.collected,
      outstanding: customer.outstanding,
    })), [report.customers]);

  const carrierRows = useMemo(() => {
    const map = new Map<string, { id: string; carrier: string; orders: number; cod: number; collected: number; outstanding: number }>();
    for (const row of report.rows) {
      if (row.isCancelled) continue;
      const key = row.carrier || "Chưa có đơn vị giao";
      const current = map.get(key) ?? { id: key, carrier: key, orders: 0, cod: 0, collected: 0, outstanding: 0 };
      current.orders += 1;
      current.cod += row.cod;
      current.collected += row.collected;
      current.outstanding += row.outstanding;
      map.set(key, current);
    }
    return Array.from(map.values()).sort((a, b) => b.cod - a.cod);
  }, [report.rows]);

  const reportKpis = useMemo<ReportKpi[]>(() => [
    { label: "Doanh thu gộp", value: fmtVND(summary.gross), sub: `${fmtNum(summary.orders)} đơn hàng`, tone: "brand" },
    { label: "Đã thu", value: fmtVND(summary.collected), sub: `${summary.collectRate.toFixed(1)}% doanh thu`, tone: "ok" },
    { label: "Còn phải thu", value: fmtVND(summary.outstanding), sub: `${fmtNum(debtRows.length)} khách còn nợ`, tone: "warn" },
    { label: "COD chờ đối soát", value: fmtVND(summary.codPending), sub: `${summary.codShare.toFixed(1)}% doanh thu`, tone: "info" },
    { label: "Giảm giá", value: fmtVND(summary.discount), sub: `${summary.discountRate.toFixed(1)}% giá trị hàng`, tone: "violet" },
    { label: "Phí ship tạm tính", value: fmtVND(summary.shippingFee), sub: "shipping_lines · khách trả", tone: "slate" },
    ...(summary.shippingFeeActual > 0
      ? [{ label: "Phí ship chính thức", value: fmtVND(summary.shippingFeeActual), sub: "real_shipping_fee · hãng báo", tone: "info" as const }]
      : []),
    { label: "Thuế", value: fmtVND(summary.tax), sub: "Theo Haravan", tone: "slate" },
    { label: "Hoàn tiền", value: fmtVND(summary.refunded), sub: "Cần chứng từ đối chiếu", tone: "danger" },
    { label: "Doanh thu sau hoàn tiền", value: fmtVND(summary.netRevenue), sub: "Doanh thu gộp trừ hoàn tiền", tone: "violet" },
  ], [summary, debtRows.length]);

  const reportTables = useMemo<ReportTable[]>(() => {
    const tables: ReportTable[] = [];

    tables.push({
      title: "Tổng hợp theo thương hiệu",
      columns: [
        { key: "brand", label: "Thương hiệu" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "gross", label: "Doanh thu", align: "right" },
        { key: "collected", label: "Đã thu", align: "right" },
        { key: "outstanding", label: "Còn phải thu", align: "right" },
      ],
      rows: report.brands.map((brand) => ({
        brand: brand.label,
        orders: fmtNum(brand.orders),
        gross: fmtVND(brand.gross),
        collected: fmtVND(brand.collected),
        outstanding: fmtVND(brand.outstanding),
      })),
      totals: {
        brand: "Tổng cộng",
        orders: fmtNum(summary.orders),
        gross: fmtVND(summary.gross),
        collected: fmtVND(summary.collected),
        outstanding: fmtVND(summary.outstanding),
      },
    });

    tables.push({
      title: "Cơ cấu thanh toán",
      columns: [
        { key: "method", label: "Phương thức" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "gross", label: "Doanh thu", align: "right" },
        { key: "collected", label: "Đã thu", align: "right" },
        { key: "outstanding", label: "Còn phải thu", align: "right" },
      ],
      rows: report.methods.map((method) => ({
        method: method.label,
        orders: fmtNum(method.orders),
        gross: fmtVND(method.gross),
        collected: fmtVND(method.collected),
        outstanding: fmtVND(method.outstanding),
      })),
      totals: {
        method: "Tổng cộng",
        orders: fmtNum(summary.orders),
        gross: fmtVND(summary.gross),
        collected: fmtVND(summary.collected),
        outstanding: fmtVND(summary.outstanding),
      },
    });

    tables.push({
      title: "Tuổi công nợ",
      columns: [
        { key: "bucket", label: "Nhóm tuổi" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "amount", label: "Giá trị còn phải thu", align: "right" },
      ],
      rows: report.aging.map((bucket) => ({ bucket: bucket.label, orders: fmtNum(bucket.orders), amount: fmtVND(bucket.amount) })),
      totals: { bucket: "Tổng cộng", orders: fmtNum(report.aging.reduce((sum, bucket) => sum + bucket.orders, 0)), amount: fmtVND(summary.outstanding) },
    });

    if (includeProducts && report.products.length > 0) {
      tables.push({
        title: "Top sản phẩm theo doanh thu hàng hoá",
        note: "Doanh thu dòng hàng đã phân bổ chiết khấu, phí giao và thuế theo tỷ lệ từng đơn.",
        columns: [
          { key: "sku", label: "SKU" },
          { key: "name", label: "Sản phẩm" },
          { key: "qty", label: "SL", align: "right" },
          { key: "orders", label: "Số đơn", align: "right" },
          { key: "revenue", label: "Doanh thu", align: "right" },
        ],
        rows: report.products.slice(0, 25).map((product) => ({
          sku: product.sku,
          name: product.name,
          qty: fmtNum(product.qty),
          orders: fmtNum(product.orders),
          revenue: fmtVND(product.revenue),
        })),
      });
    }

    if (includeCustomers && debtRows.length > 0) {
      tables.push({
        title: "Công nợ theo khách hàng",
        columns: [
          { key: "code", label: "Mã khách" },
          { key: "name", label: "Khách hàng" },
          { key: "orders", label: "Số đơn", align: "right" },
          { key: "revenue", label: "Doanh thu", align: "right" },
          { key: "collected", label: "Đã thu", align: "right" },
          { key: "outstanding", label: "Còn phải thu", align: "right" },
        ],
        rows: debtRows.slice(0, 40).map((customer) => ({
          code: customer.code,
          name: customer.name,
          orders: fmtNum(customer.orders),
          revenue: fmtVND(customer.revenue),
          collected: fmtVND(customer.collected),
          outstanding: fmtVND(customer.outstanding),
        })),
        totals: {
          code: "Tổng cộng",
          name: `${fmtNum(debtRows.length)} khách`,
          orders: "",
          revenue: fmtVND(debtRows.reduce((sum, customer) => sum + customer.revenue, 0)),
          collected: fmtVND(debtRows.reduce((sum, customer) => sum + customer.collected, 0)),
          outstanding: fmtVND(debtRows.reduce((sum, customer) => sum + customer.outstanding, 0)),
        },
      });
    }

    if (report.daily.length > 0) {
      tables.push({
        title: "Diễn biến doanh thu theo thời gian",
        note: report.daily.length > 62 ? "Tổng hợp theo tháng do kỳ báo cáo dài." : "Tổng hợp theo ngày.",
        columns: [
          { key: "label", label: "Kỳ" },
          { key: "orders", label: "Số đơn", align: "right" },
          { key: "gross", label: "Doanh thu", align: "right" },
          { key: "collected", label: "Đã thu", align: "right" },
          { key: "outstanding", label: "Còn phải thu", align: "right" },
        ],
        rows: report.daily.map((point) => ({
          label: point.label,
          orders: fmtNum(point.orders),
          gross: fmtVND(point.gross),
          collected: fmtVND(point.collected),
          outstanding: fmtVND(point.outstanding),
        })),
        totals: {
          label: "Tổng cộng",
          orders: fmtNum(summary.orders),
          gross: fmtVND(summary.gross),
          collected: fmtVND(summary.collected),
          outstanding: fmtVND(summary.outstanding),
        },
        compact: true,
      });
    }

    tables.push({
      title: "Cơ cấu trạng thái đơn",
      note: "Chỉ tính đơn không huỷ; đơn huỷ được nêu ở phần ngoại lệ và ghi chú.",
      columns: [
        { key: "status", label: "Trạng thái" },
        { key: "orders", label: "Số đơn", align: "right" },
        { key: "gross", label: "Giá trị đơn", align: "right" },
        { key: "collected", label: "Đã thu", align: "right" },
        { key: "outstanding", label: "Còn phải thu", align: "right" },
      ],
      rows: report.statuses.map((status) => ({
        status: status.label,
        orders: fmtNum(status.orders),
        gross: fmtVND(status.gross),
        collected: fmtVND(status.collected),
        outstanding: fmtVND(status.outstanding),
      })),
      totals: {
        status: "Tổng cộng",
        orders: fmtNum(summary.orders),
        gross: fmtVND(summary.gross),
        collected: fmtVND(summary.collected),
        outstanding: fmtVND(summary.outstanding),
      },
      compact: true,
    });

    if (report.anomalies.length > 0) {
      tables.push({
        title: "Ngoại lệ cần kế toán xử lý",
        note: "Sinh tự động từ đơn thật: giao rồi chưa thu, COD quá hạn, thanh toán một phần, hoàn tiền, chiết khấu cao…",
        columns: [
          { key: "orderId", label: "Đơn" },
          { key: "kind", label: "Loại ngoại lệ" },
          { key: "reason", label: "Lý do" },
          { key: "amount", label: "Giá trị", align: "right" },
        ],
        rows: report.anomalies.slice(0, 60).map((anomaly) => ({
          orderId: anomaly.orderId,
          kind: anomaly.kind,
          reason: anomaly.reason,
          amount: fmtVND(anomaly.amount),
        })),
        compact: true,
      });
    }

    if (includeVouchers && vouchers.length > 0) {
      const stats = voucherSummary(vouchers);
      tables.push({
        title: "Tổng hợp phiếu thu – phiếu chi",
        note: "Sinh tự động từ đơn thật: phiếu thu theo số tiền khách đã trả, phiếu chi theo hoàn tiền Haravan.",
        columns: [
          { key: "kind", label: "Loại phiếu" },
          { key: "count", label: "Số phiếu", align: "right" },
          { key: "amount", label: "Số tiền", align: "right" },
        ],
        rows: [
          { kind: "Phiếu thu", count: fmtNum(stats.receiptCount), amount: fmtVND(stats.receipts) },
          { kind: "Phiếu chi (hoàn tiền)", count: fmtNum(stats.paymentCount), amount: fmtVND(stats.payments) },
        ],
        totals: { kind: "Chênh lệch thu – chi", count: fmtNum(stats.totalCount), amount: fmtVND(stats.net) },
      });

      tables.push({
        title: "Danh sách phiếu thu – phiếu chi",
        note: `${fmtNum(stats.totalCount)} phiếu · ${fmtNum(stats.orders)} đơn có phát sinh. Bấm từng phiếu trong phần mềm để in theo mẫu 01-TT / 02-TT.`,
        columns: [
          { key: "number", label: "Số phiếu" },
          { key: "kind", label: "Loại" },
          { key: "date", label: "Ngày" },
          { key: "party", label: "Đối tượng" },
          { key: "reason", label: "Lý do" },
          { key: "method", label: "Phương thức" },
          { key: "amount", label: "Số tiền", align: "right" },
        ],
        rows: vouchers.slice(0, 80).map((voucher) => ({
          number: voucher.number,
          kind: voucher.kindLabel,
          date: fmtDate(voucher.dateISO),
          party: voucher.partyName,
          reason: voucher.reason,
          method: voucher.methodLabel,
          amount: fmtVND(voucher.amount),
        })),
        compact: true,
      });
    }

    if (includeDetail && selectedColumns.length > 0) {
      const detailColumns: ReportColumn[] = selectedColumns.map((column) => ({
        key: column.key,
        label: column.label,
        align: column.align,
      }));
      const detailRows = sortedRows.map((row) => {
        const record: Record<string, string | number> = {};
        for (const column of selectedColumns) record[column.key] = formatColumnValue(column, row);
        return record;
      });
      const totals: Record<string, string | number> = {};
      selectedColumns.forEach((column, index) => {
        const total = columnTotal(column, report);
        totals[column.key] = total === null ? (index === 0 ? "TỔNG CỘNG" : "") : column.kind === "money" ? fmtVND(total) : fmtNum(total);
      });
      tables.push({
        title: "Chi tiết đơn hàng",
        note: `${fmtNum(sortedRows.length)} đơn trong phạm vi đã chọn. Đơn huỷ vẫn hiển thị để đối chiếu nhưng không cộng vào doanh thu.`,
        columns: detailColumns,
        rows: detailRows,
        totals,
        compact: true,
      });
    }

    return tables;
  }, [report, summary, report.brands, report.methods, report.aging, report.products, includeProducts, includeCustomers, debtRows, includeDetail, selectedColumns, sortedRows, includeVouchers, vouchers]);

  const notes = useMemo(() => [
    "Doanh thu gộp = tổng giá trị đơn sau chiết khấu, bao gồm phí giao hàng và thuế.",
    "Doanh thu hàng hoá = doanh thu gộp − phí giao hàng − thuế.",
    "Hoàn tiền lấy từ danh sách refunds của Haravan; doanh thu sau hoàn tiền = doanh thu gộp − hoàn tiền.",
    "Đã thu chỉ tính các đơn Haravan báo đã thanh toán đủ và đã trừ hoàn tiền; đơn thanh toán một phần không tự suy ra số còn lại.",
    "Phiếu thu/chi sinh từ đơn thật: phiếu thu theo số tiền khách đã trả, phiếu chi theo hoàn tiền Haravan. Cần ký và đính kèm chứng từ gốc trước khi hạch toán.",
    "Đơn huỷ không được ghi vào doanh thu nhưng vẫn hiển thị trong chi tiết để kiểm tra.",
    "Số liệu dựa trên các đơn đã đồng bộ từ Haravan; đối chiếu sao kê ngân hàng và COD là bước kế tiếp.",
    "Báo cáo phục vụ kiểm soát vận hành, không thay thế sổ cái kế toán đã khoá kỳ.",
  ], []);

  const brandTone = exportBrand === "BOIBOI" ? "violet" : "brand";
  const canExport = can("finance.export") || can("reports.export");

  const buildPrintHtml = () => buildReportHtml({
    brand: exportBrand,
    title: exportTitle.trim() || "Báo cáo doanh thu",
    subtitle: smart.headline,
    period: report.range.label,
    scope: `Phạm vi: ${reportBrandLabel(exportBrand)} · ${summary.orders} đơn · ${fmtNum(state.orders.length)} đơn đã nạp từ Haravan`,
    preparedBy: currentUser.name,
    generatedAt: new Date().toISOString(),
    kpis: reportKpis,
    insights: includeInsights ? smart.insights.map((insight) => ({ title: insight.title, detail: insight.detail, tone: insight.tone })) : [],
    tables: reportTables,
    notes,
    orientation,
    signatures: includeSignatures,
  });

  const exportPdf = () => {
    if (!requirePermission(can("finance.export") ? "finance.export" : "reports.export", "Xuất báo cáo doanh thu")) return;
    try {
      openReportForPrint(buildPrintHtml());
      addToast({ title: "Đã mở báo cáo để in", body: "Chọn “Lưu thành PDF” trong hộp thoại in để lưu tệp có logo và tên công ty.", severity: "P3", route: "/finance" });
    } catch (error) {
      addToast({ title: "Không mở được báo cáo", body: error instanceof Error ? error.message : "Lỗi không xác định", severity: "P1", route: "/finance" });
    }
  };

  const exportCsv = () => {
    if (!requirePermission(can("finance.export") ? "finance.export" : "reports.export", "Xuất CSV doanh thu")) return;
    const csvColumns = selectedColumns.map((column) => ({
      key: column.key,
      label: column.label,
      numeric: column.kind === "money" || column.kind === "num",
    }));
    const csvRows = sortedRows.map((row) => {
      const record: Record<string, string | number> = {};
      for (const column of selectedColumns) {
        const raw = column.raw(row);
        record[column.key] = column.kind === "money" || column.kind === "num"
          ? Number(raw) || 0
          : column.kind === "date"
            ? (raw && String(raw) !== "—" ? fmtDate(String(raw)) : "")
            : column.kind === "status"
              ? statusMeta(String(raw)).label
              : raw;
      }
      return record;
    });
    const totals: Record<string, string | number> = {};
    selectedColumns.forEach((column, index) => {
      const total = columnTotal(column, report);
      totals[column.key] = total === null ? (index === 0 ? "TỔNG CỘNG" : "") : total;
    });
    const csv = buildBrandedCsv({
      brand: exportBrand,
      title: exportTitle.trim() || "Báo cáo doanh thu",
      period: report.range.label,
      scope: `Phạm vi: ${reportBrandLabel(exportBrand)} · ${summary.orders} đơn`,
      preparedBy: currentUser.name,
      generatedAt: new Date().toISOString(),
      columns: csvColumns,
      rows: csvRows,
      totals,
      notes,
    });
    const filename = `${safeFileName(`bao-cao-doanh-thu-${reportBrandLabel(exportBrand)}-${rangeFrom}-${rangeTo}`)}.csv`;
    downloadTextFile(csv, filename);
    addToast({ title: "Đã xuất CSV", body: `${fmtNum(csvRows.length)} dòng · có tiêu đề công ty và dòng bản quyền.`, severity: "P3", route: "/finance" });
  };

  const printVoucher = (number: string) => {
    if (!requirePermission(can("finance.export") ? "finance.export" : "reports.export", "In phiếu thu – chi")) return;
    const voucher = vouchers.find((item) => item.number === number);
    if (!voucher) return;
    try {
      openReportForPrint(buildVoucherHtml(voucher, { preparedBy: currentUser.name }));
    } catch (error) {
      addToast({ title: "Không mở được phiếu", body: error instanceof Error ? error.message : "Lỗi không xác định", severity: "P1", route: "/finance" });
    }
  };

  const printAllVouchers = () => {
    if (!requirePermission(can("finance.export") ? "finance.export" : "reports.export", "In phiếu thu – chi")) return;
    if (visibleVouchers.length === 0) {
      addToast({ title: "Chưa có phiếu để in", body: "Kỳ đang chọn không phát sinh phiếu thu hoặc phiếu chi.", severity: "P2", route: "/finance" });
      return;
    }
    try {
      openReportForPrint(buildVoucherBatchHtml(visibleVouchers, { preparedBy: currentUser.name }));
      addToast({ title: "Đã mở bộ phiếu để in", body: `${fmtNum(visibleVouchers.length)} phiếu · mỗi phiếu một trang A4 có logo và tên công ty.`, severity: "P3", route: "/finance" });
    } catch (error) {
      addToast({ title: "Không mở được phiếu", body: error instanceof Error ? error.message : "Lỗi không xác định", severity: "P1", route: "/finance" });
    }
  };

  const exportVoucherCsv = () => {
    if (!requirePermission(can("finance.export") ? "finance.export" : "reports.export", "Xuất sổ phiếu thu – chi")) return;
    if (visibleVouchers.length === 0) {
      addToast({ title: "Chưa có phiếu để xuất", body: "Kỳ đang chọn không phát sinh phiếu thu hoặc phiếu chi.", severity: "P2", route: "/finance" });
      return;
    }
    const csv = buildBrandedCsv({
      brand: exportBrand,
      title: "Sổ phiếu thu – phiếu chi",
      period: report.range.label,
      scope: `Phạm vi: ${reportBrandLabel(exportBrand)} · ${fmtNum(visibleVouchers.length)} phiếu`,
      preparedBy: currentUser.name,
      generatedAt: new Date().toISOString(),
      columns: [
        { key: "number", label: "Số phiếu" },
        { key: "kind", label: "Loại" },
        { key: "date", label: "Ngày" },
        { key: "brand", label: "Thương hiệu" },
        { key: "party", label: "Đối tượng" },
        { key: "reason", label: "Lý do" },
        { key: "method", label: "Phương thức" },
        { key: "amount", label: "Số tiền", numeric: true },
        { key: "order", label: "Đơn hàng" },
      ],
      rows: visibleVouchers.map((voucher) => ({
        number: voucher.number,
        kind: voucher.kindLabel,
        date: fmtDate(voucher.dateISO),
        brand: voucher.brandLabel,
        party: voucher.partyName,
        reason: voucher.reason,
        method: voucher.methodLabel,
        amount: voucher.amount,
        order: voucher.orderCode,
      })),
      notes: [
        `Tổng thu: ${fmtVND(voucherStats.receipts)} (${fmtNum(voucherStats.receiptCount)} phiếu).`,
        `Tổng chi: ${fmtVND(voucherStats.payments)} (${fmtNum(voucherStats.paymentCount)} phiếu).`,
        `Chênh lệch thu – chi: ${fmtVND(voucherStats.net)}.`,
        "Phiếu sinh tự động từ đơn Haravan thật; cần ký và đính kèm chứng từ gốc trước khi hạch toán.",
      ],
    });
    downloadTextFile(csv, `${safeFileName(`so-phieu-thu-chi-${reportBrandLabel(exportBrand)}-${rangeFrom}-${rangeTo}`)}.csv`);
    addToast({ title: "Đã xuất sổ phiếu thu – chi", body: `${fmtNum(visibleVouchers.length)} phiếu · có tiêu đề công ty và bản quyền.`, severity: "P3", route: "/finance" });
  };

  const applySmartColumns = () => {
    setColumnKeys(smart.recommended.filter((key) => availableColumns.some((column) => column.key === key)));
    addToast({ title: "Đã áp dụng gợi ý", body: `${smart.recommended.length} cột được chọn theo đặc điểm dữ liệu kỳ này.`, severity: "P3", route: "/finance" });
  };

  const syncNow = () => {
    void syncHaravan({ notify: true, limit: 200 });
  };

  const setPreset = (preset: RevenuePreset) => {
    setFilters((current) => ({ ...current, preset }));
    const modeByPreset: Record<RevenuePreset, ExportMode> = {
      today: "day",
      month: "month",
      year: "year",
      all: "all",
      "7d": "range",
      "30d": "range",
      "90d": "range",
      quarter: "range",
      custom: "range",
    };
    setExportMode(modeByPreset[preset]);
  };

  /** Đổi kỳ xuất báo cáo: ngày / tháng / năm / cột mốc / toàn bộ. */
  const applyExportPeriod = (mode: ExportMode) => {
    setExportMode(mode);
    const now = new Date();
    if (mode === "all") {
      setFilters((current) => ({ ...current, preset: "all", from: "", to: "" }));
      return;
    }
    if (mode === "day") {
      const day = filters.preset === "custom" && filters.from && filters.from === filters.to ? filters.from : isoDay(now);
      setFilters((current) => ({ ...current, preset: "custom", from: day, to: day }));
      return;
    }
    if (mode === "month") {
      const source = filters.preset === "custom" && filters.from ? filters.from.slice(0, 7) : `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
      setFilters((current) => ({ ...current, preset: "custom", ...monthBounds(source) }));
      return;
    }
    if (mode === "year") {
      const source = filters.preset === "custom" && filters.from ? filters.from.slice(0, 4) : String(now.getFullYear());
      setFilters((current) => ({ ...current, preset: "custom", ...yearBounds(source) }));
      return;
    }
    const fallback = { from: isoDay(new Date(now.getTime() - 29 * 86_400_000)), to: isoDay(now) };
    setFilters((current) => ({
      ...current,
      preset: "custom",
      from: current.preset === "custom" && current.from ? current.from : fallback.from,
      to: current.preset === "custom" && current.to ? current.to : fallback.to,
    }));
  };

  return (
    <div>
      <PageHeader
        code="M09"
        title="Doanh thu & Đối soát"
        description="Doanh thu thật từ hai cửa hàng Haravan, tách theo thương hiệu, trạng thái thanh toán, COD và tuổi công nợ. Trí tuệ thông minh đề xuất cột và nhận định cho kế toán trước khi xuất báo cáo có logo công ty."
        badges={
          <>
            <ToneChip label={reportBrandLabel(exportBrand)} tone={brandTone} dot />
            <ToneChip label={`${fmtNum(state.orders.length)} đơn đã nạp`} tone="info" />
            {haravan.lastSyncAt && <ToneChip label={`Đồng bộ ${timeAgo(haravan.lastSyncAt)}`} tone="slate" />}
            {haravan.remoteOrderCount && haravan.remoteOrderCount > state.orders.length && (
              <ToneChip label={`Haravan có ${fmtNum(haravan.remoteOrderCount)} đơn`} tone="warn" />
            )}
          </>
        }
        actions={
          <>
            <FeatureGate module="M09" feature="sync">
              <button className="btn btn-sm" onClick={syncNow} disabled={haravan.status === "SYNCING"} title="Nạp sâu tới 200 đơn mỗi cửa hàng để báo cáo đầy đủ hơn">
                <RefreshCw size={13} className={cn(haravan.status === "SYNCING" && "animate-spin")} />
                {haravan.status === "SYNCING" ? "Đang đồng bộ…" : "Đồng bộ Haravan"}
              </button>
            </FeatureGate>
            <FeatureGate module="M09" feature="close-period">
              <button className="btn btn-primary btn-sm" onClick={() => setTab("report")}>
                <FileText size={13} /> Xuất báo cáo
              </button>
            </FeatureGate>
          </>
        }
        tabs={
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "revenue", label: "Doanh thu", count: summary.orders },
              { id: "reconcile", label: "Đối soát & công nợ", count: report.anomalies.length },
              { id: "vouchers", label: "Phiếu thu – chi", count: vouchers.length },
              { id: "report", label: "Báo cáo & xuất file" },
            ]}
          />
        }
      />

      <FeatureMaintenanceNotice module="M09" />

      {/* Bộ lọc dùng chung cho cả ba tab */}
      <Card className="mb-3 p-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface-2 p-0.5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                onClick={() => setPreset(preset)}
                className={cn(
                  "rounded-md px-2 py-1 text-[0.66rem] font-semibold transition-colors",
                  filters.preset === preset ? "bg-brand text-white" : "text-muted hover:text-ink",
                )}
              >
                {PRESET_LABEL[preset]}
              </button>
            ))}
          </div>
          {filters.preset === "custom" && (
            <div className="flex items-center gap-1.5">
              <CalendarRange size={13} className="text-muted" />
              <input type="date" value={filters.from} onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value }))} className="input h-8 w-auto text-xs" aria-label="Từ ngày" />
              <span className="text-muted">→</span>
              <input type="date" value={filters.to} onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))} className="input h-8 w-auto text-xs" aria-label="Đến ngày" />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1.5 text-[0.68rem] text-muted">
              <Store size={12} /> Thương hiệu
              <select
                value={state.brandScope !== "ALL" ? state.brandScope : filters.brand}
                onChange={(event) => setFilters((current) => ({ ...current, brand: event.target.value as RevenueFilters["brand"] }))}
                className="select h-8 w-auto min-w-[104px] text-[0.7rem]"
                disabled={state.brandScope !== "ALL"}
                title={state.brandScope !== "ALL" ? "Đang khóa theo phạm vi thương hiệu toàn cục" : undefined}
              >
                <option value="ALL">Tất cả</option>
                <option value="UMBO">Ụm Bò Milk</option>
                <option value="BOIBOI">Bối Bối</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[0.68rem] text-muted">
              <Wallet size={12} /> Thanh toán
              <select
                value={filters.payment}
                onChange={(event) => setFilters((current) => ({ ...current, payment: event.target.value as RevenueFilters["payment"] }))}
                className="select h-8 w-auto min-w-[108px] text-[0.7rem]"
              >
                <option value="ALL">Tất cả</option>
                <option value="PAID">Đã thanh toán</option>
                <option value="UNPAID">Chưa thanh toán</option>
                <option value="PARTIAL">Một phần</option>
                <option value="REFUNDED">Đã hoàn tiền</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[0.68rem] text-muted">
              <Filter size={12} /> Đơn
              <select
                value={filters.status}
                onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as RevenueFilters["status"] }))}
                className="select h-8 w-auto min-w-[106px] text-[0.7rem]"
              >
                <option value="ALL">Tất cả</option>
                <option value="FULFILLED">Hoàn tất</option>
                <option value="PROCESSING">Đang soạn</option>
                <option value="CONFIRMED">Đã xác nhận</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[0.68rem] text-muted">
              <CreditCard size={12} /> Phương thức
              <select
                value={filters.method}
                onChange={(event) => setFilters((current) => ({ ...current, method: event.target.value }))}
                className="select h-8 w-auto min-w-[104px] text-[0.7rem]"
              >
                <option value="ALL">Tất cả</option>
                {methodOptions.map((method) => <option key={method.key} value={method.key}>{method.label}</option>)}
              </select>
            </label>
            <input
              value={filters.search}
              onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
              placeholder="Tìm mã đơn, khách, SKU…"
              className="input h-8 w-[190px] text-xs"
              aria-label="Tìm trong doanh thu"
            />
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-[0.66rem] text-muted">
            <SlidersHorizontal size={12} />
            {report.range.label}
          </div>
        </div>
      </Card>

      {state.orders.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title="Chưa có đơn Haravan để tính doanh thu"
            desc="Phân hệ chỉ hiển thị số liệu thật. Hãy kiểm tra kết nối Haravan và bấm Đồng bộ để nạp đơn."
          />
        </Card>
      ) : tab === "revenue" ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi, index) => (
              <KpiCard
                key={kpi.label}
                index={index}
                label={kpi.label}
                value={kpi.value}
                sub={kpi.sub}
                delta={kpi.delta}
                deltaTone={kpi.deltaTone}
                icon={kpi.icon}
                tone={kpi.tone}
                spark={kpi.spark}
              />
            ))}
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[1.55fr_1fr]">
            <SectionCard
              title="Doanh thu theo thời gian"
              subtitle={`${report.range.label} · so sánh doanh thu gộp và tiền đã thu`}
              icon={TrendingUp}
              right={<ToneChip label={report.daily.length > 62 ? "Theo tháng" : "Theo ngày"} tone="info" />}
            >
              <AreaChart series={dailySeries} format="money" height={252} compare />
            </SectionCard>

            <SectionCard title="Cơ cấu thương hiệu" subtitle="Doanh thu gộp theo từng cửa hàng" icon={Store}>
              {report.brands.length > 0 ? (
                <DonutChart
                  series={report.brands.map((brand) => ({ label: brand.label, value: brand.gross, tone: brand.tone }))}
                  centerLabel="Doanh thu"
                  centerValue={fmtCompact(summary.gross)}
                  format="money"
                  height={196}
                />
              ) : <EmptyState icon={Store} title="Chưa có doanh thu" />}
            </SectionCard>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1fr]">
            <SectionCard title="Trạng thái thanh toán" subtitle="Giá trị đơn theo trạng thái Haravan" icon={Wallet}>
              {paymentSeries[0].points.length > 0 ? (
                <BarChart series={paymentSeries} format="money" height={228} horizontal />
              ) : <EmptyState icon={Wallet} title="Chưa có dữ liệu thanh toán" />}
            </SectionCard>
            <SectionCard title="Top sản phẩm" subtitle="Doanh thu hàng hoá đã phân bổ giảm giá, phí giao, thuế" icon={PackageCheck}>
              {productSeries[0].points.length > 0 ? (
                <BarChart series={productSeries} format="money" height={228} horizontal />
              ) : <EmptyState icon={PackageCheck} title="Chưa có dòng sản phẩm" />}
            </SectionCard>
          </div>

          <SectionCard
            className="mt-3"
            title="Trí tuệ thông minh cho kế toán"
            subtitle="Tự đọc đặc điểm dữ liệu kỳ này để đề xuất cột xuất và nhận định rủi ro"
            icon={Sparkles}
            right={
              <div className="flex flex-wrap items-center gap-1.5">
                <button className="btn btn-sm" onClick={applySmartColumns}>
                  <Sparkles size={13} /> Áp dụng {smart.recommended.length} cột gợi ý
                </button>
                <button className="btn btn-sm" onClick={() => setTab("report")}>
                  <FileText size={13} /> Xem báo cáo
                </button>
              </div>
            }
          >
            <div className="mb-3 rounded-xl border border-brand/25 bg-gradient-to-br from-brand-soft via-surface to-violet-soft/50 p-3.5">
              <p className="flex items-center gap-1.5 text-[0.62rem] font-bold uppercase tracking-wide text-brand">
                <Sparkles size={12} /> Nhận định tự động
              </p>
              <p className="mt-1 text-[0.82rem] font-semibold text-ink">{smart.headline}</p>
              <p className="mt-0.5 text-[0.7rem] leading-relaxed text-ink-2">
                Hệ thống chọn cột theo dữ liệu thực tế: khoản nào đang phát sinh (COD, công nợ, giảm giá, thuế, hoàn tiền) thì cột đó được ưu tiên.
              </p>
            </div>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {smart.insights.map((insight) => (
                <div key={insight.id} className="rounded-xl border border-line bg-surface-2 p-3" style={{ borderLeft: `3px solid var(--${insight.tone})` }}>
                  <p className="text-[0.74rem] font-semibold leading-snug text-ink">{insight.title}</p>
                  <p className="mt-1 text-[0.66rem] leading-relaxed text-muted">{insight.detail}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {smart.suggestions.slice(0, 10).map((suggestion) => (
                <button
                  key={suggestion.key}
                  onClick={() => { setColumnKeys((current) => {
                    const base = current ?? defaultColumnKeys(report);
                    return base.includes(suggestion.key) ? base : [...base, suggestion.key];
                  }); setTab("report"); }}
                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-[0.66rem] font-medium text-ink-2 hover:border-brand hover:text-brand"
                  title={suggestion.reason}
                >
                  + {suggestion.label}
                </button>
              ))}
            </div>
          </SectionCard>

          <div className="mt-3">
            <SectionCard
              title="Chi tiết doanh thu theo đơn"
              subtitle={`${fmtNum(sortedRows.length)} đơn · ${selectedColumns.length} cột đang chọn`}
              icon={ReceiptText}
              right={<ToneChip label="Đơn huỷ không cộng doanh thu" tone="warn" />}
            >
              <DataTable
                columns={tableColumns}
                rows={tableRows}
                searchKeys={["code", "customer", "customerCode", "tracking", "method"]}
                pageSize={10}
                dense
                exportName="umbo-doanh-thu"
                onExport={exportPdf}
                exportLabel="Xuất PDF có logo"
              />
            </SectionCard>
          </div>
        </motion.div>
      ) : tab === "reconcile" ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat label="COD chờ thu" value={fmtVND(summary.codPending)} sub={`${fmtNum(report.rows.filter((row) => !row.isCancelled && row.cod > 0 && row.order.payment !== "PAID" && row.order.payment !== "REFUNDED").length)} đơn cần đối soát`} tone="info" icon={Truck} />
            <MiniStat label="Công nợ quá 7 ngày" value={fmtVND(report.aging[1].amount + report.aging[2].amount + report.aging[3].amount)} sub={`${fmtNum(report.aging[1].orders + report.aging[2].orders + report.aging[3].orders)} đơn`} tone="warn" icon={HandCoins} />
            <MiniStat label="Đã hoàn tiền" value={fmtVND(summary.refunded)} sub={`${fmtNum(report.rows.filter((row) => !row.isCancelled && row.refunded > 0).length)} đơn cần chứng từ`} tone="danger" icon={CreditCard} />
            <MiniStat label="Đơn thiếu phương thức" value={fmtNum(report.rows.filter((row) => !row.isCancelled && !row.method && row.total > 0).length)} sub="Haravan không trả phương thức thanh toán" tone="violet" icon={CircleAlert} />
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.25fr]">
            <SectionCard title="Tuổi công nợ" subtitle="Phân nhóm số tiền còn phải thu theo số ngày từ lúc tạo đơn" icon={Scale}>
              <div className="space-y-3">
                {report.aging.map((bucket, index) => {
                  const percent = summary.outstanding > 0 ? (bucket.amount / summary.outstanding) * 100 : 0;
                  const tone = ["ok", "info", "warn", "danger"][index];
                  return (
                    <div key={bucket.key}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[0.72rem]">
                        <span className="font-medium text-ink-2">{bucket.label}</span>
                        <span className="tabular text-muted">{fmtNum(bucket.orders)} đơn · <b className="text-ink">{fmtVND(bucket.amount)}</b></span>
                      </div>
                      <Progress value={percent} tone={tone} />
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 rounded-lg border border-warn/30 bg-warn-soft/70 px-3 py-2.5 text-[0.68rem] leading-relaxed text-ink-2">
                <span className="font-semibold text-warn">Lưu ý đối soát:</span> hệ thống đang dùng trạng thái thanh toán Haravan. Chưa kết nối sao kê ngân hàng nên không tự kết luận chênh lệch; mọi khoản COD cần đối chiếu với bảng kê của đơn vị vận chuyển.
              </div>
            </SectionCard>

            <SectionCard
              title="Ngoại lệ cần kế toán xử lý"
              subtitle="Sinh tự động từ đơn thật: giao rồi chưa thu, COD quá hạn, hoàn tiền, chiết khấu cao…"
              icon={AlertTriangle}
              right={<ToneChip label={`${report.anomalies.length} ngoại lệ`} tone={report.anomalies.length > 0 ? "warn" : "ok"} />}
            >
              <DataTable
                columns={[
                  { key: "orderId", label: "Đơn" },
                  { key: "kind", label: "Loại", kind: "tag" },
                  { key: "reason", label: "Lý do" },
                  { key: "amount", label: "Giá trị", kind: "money", align: "right" },
                ]}
                rows={anomalyRows}
                pageSize={7}
                dense
                hideSearch
                exportName="umbo-ngoai-le-doi-soat"
              />
            </SectionCard>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <SectionCard title="Công nợ theo khách hàng" subtitle="Chỉ hiển thị khách còn số dư phải thu" icon={Users}>
              <DataTable
                columns={[
                  { key: "code", label: "Mã khách" },
                  { key: "name", label: "Khách hàng" },
                  { key: "orders", label: "Đơn", kind: "num", align: "right" },
                  { key: "collected", label: "Đã thu", kind: "money", align: "right" },
                  { key: "outstanding", label: "Còn nợ", kind: "money", align: "right" },
                ]}
                rows={debtRows}
                pageSize={7}
                dense
                hideSearch
                emptyTitle="Không có công nợ"
                emptyDesc="Mọi đơn trong phạm vi đã được thanh toán đủ."
                exportName="umbo-cong-no-khach"
              />
            </SectionCard>

            <SectionCard title="COD theo đơn vị giao" subtitle="Tổng hợp tiền thu hộ và số tiền đã thu theo carrier" icon={Truck}>
              <DataTable
                columns={[
                  { key: "carrier", label: "Đơn vị giao" },
                  { key: "orders", label: "Đơn", kind: "num", align: "right" },
                  { key: "cod", label: "COD", kind: "money", align: "right" },
                  { key: "collected", label: "Đã thu", kind: "money", align: "right" },
                  { key: "outstanding", label: "Còn lại", kind: "money", align: "right" },
                ]}
                rows={carrierRows}
                pageSize={7}
                dense
                hideSearch
                emptyTitle="Chưa có fulfillment"
                emptyDesc="Haravan chưa trả đơn vị vận chuyển cho các đơn trong phạm vi."
                exportName="umbo-cod-carrier"
              />
            </SectionCard>
          </div>
        </motion.div>
      ) : tab === "vouchers" ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat label="Tổng thu" value={fmtVND(voucherStats.receipts)} sub={`${fmtNum(voucherStats.receiptCount)} phiếu thu`} tone="ok" icon={Banknote} />
            <MiniStat label="Tổng chi (hoàn tiền)" value={fmtVND(voucherStats.payments)} sub={`${fmtNum(voucherStats.paymentCount)} phiếu chi`} tone="danger" icon={HandCoins} />
            <MiniStat label="Chênh lệch thu – chi" value={fmtVND(voucherStats.net)} sub="Tiền thực thu sau hoàn tiền" tone={voucherStats.net >= 0 ? "info" : "warn"} icon={Scale} />
            <MiniStat label="Đơn có phát sinh" value={fmtNum(voucherStats.orders)} sub={`${fmtNum(voucherStats.totalCount)} phiếu trong kỳ`} tone="violet" icon={ReceiptText} />
          </div>

          <SectionCard
            className="mt-3"
            title="Phiếu thu – phiếu chi"
            subtitle="Sinh tự động từ đơn Haravan thật. Bấm vào một dòng để in phiếu theo mẫu 01-TT / 02-TT."
            icon={ReceiptText}
            right={
              <div className="flex flex-wrap items-center gap-1.5">
                <FeatureGate module="M09" feature="close-period">
                  <button className="btn btn-sm" onClick={printAllVouchers} disabled={visibleVouchers.length === 0}>
                    <Printer size={13} /> In tất cả
                  </button>
                </FeatureGate>
                <FeatureGate module="M09" feature="close-period">
                  <button className="btn btn-sm btn-primary" onClick={exportVoucherCsv} disabled={visibleVouchers.length === 0}>
                    <FileSpreadsheet size={13} /> Xuất CSV
                  </button>
                </FeatureGate>
              </div>
            }
          >
            <div className="mb-3 flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface-2 p-0.5">
              {([["ALL", "Tất cả"], ["PT", "Phiếu thu"], ["PC", "Phiếu chi"]] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setVoucherKind(id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[0.66rem] font-semibold transition-colors",
                    voucherKind === id ? "bg-brand text-white" : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto pr-1 text-[0.62rem] text-muted">{fmtNum(visibleVouchers.length)} phiếu · bấm dòng để in</span>
            </div>

            <DataTable
              columns={[
                { key: "number", label: "Số phiếu" },
                { key: "kind", label: "Loại", kind: "tag" },
                { key: "date", label: "Ngày", kind: "date" },
                { key: "party", label: "Đối tượng" },
                { key: "reason", label: "Lý do" },
                { key: "method", label: "Phương thức" },
                { key: "amount", label: "Số tiền", kind: "money", align: "right" },
                { key: "order", label: "Đơn" },
              ]}
              rows={voucherRows}
              searchKeys={["number", "party", "reason", "order", "method"]}
              pageSize={10}
              dense
              onRowClick={(row) => printVoucher(String(row.number))}
              emptyTitle="Chưa có phiếu thu – chi"
              emptyDesc="Kỳ này chưa có đơn đã thanh toán hoặc hoàn tiền để lập phiếu."
              exportName="umbo-phieu-thu-chi"
              onExport={exportVoucherCsv}
              exportLabel="CSV phiếu"
            />
          </SectionCard>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <SectionCard title="Nguyên tắc lập phiếu" subtitle="Để sổ quỹ khớp với doanh thu và hoàn tiền" icon={ShieldCheck}>
              <ul className="space-y-2 text-[0.7rem] leading-relaxed text-ink-2">
                {[
                  "Phiếu thu lập cho đơn Haravan báo đã thanh toán; số tiền là tổng đơn trước hoàn tiền.",
                  "Phiếu chi lập cho mỗi khoản hoàn tiền Haravan ghi nhận trên đơn.",
                  "Đơn COD dùng ngày giao thực tế; đơn trả trước dùng ngày tạo đơn.",
                  "Đơn huỷ vẫn có phiếu nếu thực tế đã thu/chi, tránh lệch sổ quỹ.",
                  "Mỗi phiếu cần ký và đính kèm chứng từ gốc trước khi hạch toán.",
                ].map((note) => (
                  <li key={note} className="flex gap-2">
                    <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-ok" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </SectionCard>

            <SectionCard title="Mẫu in & chứng từ" subtitle="Đúng mẫu kế toán Việt Nam, có nhận diện công ty" icon={FileText}>
              <ul className="space-y-2 text-[0.7rem] leading-relaxed text-ink-2">
                <li className="flex gap-2"><Printer size={13} className="mt-0.5 shrink-0 text-brand" /><span>Phiếu thu theo <b>Mẫu số 01-TT</b>, phiếu chi theo <b>Mẫu số 02-TT</b> (Thông tư 200/2014/TT-BTC).</span></li>
                <li className="flex gap-2"><ShieldCheck size={13} className="mt-0.5 shrink-0 text-ok" /><span>Có logo, tên công ty, số tiền bằng chữ, 5 chữ ký và dòng bản quyền ở chân trang.</span></li>
                <li className="flex gap-2"><FileSpreadsheet size={13} className="mt-0.5 shrink-0 text-info" /><span>In từng phiếu hoặc in cả bộ: mỗi phiếu một trang A4, không cần chỉnh tay.</span></li>
              </ul>
              <div className="mt-3 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.66rem] leading-relaxed text-ink-2">
                <b className="text-info">Lưu ý:</b> phiếu trong phần mềm là bản ghi nội bộ sinh từ dữ liệu Haravan, không thay thế chứng từ giấy đã ký và sổ cái đã khoá kỳ.
              </div>
            </SectionCard>
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="grid gap-3 xl:grid-cols-[1.15fr_1fr]">
          <div className="space-y-3">
            <SectionCard title="Cấu hình báo cáo" subtitle="Chọn kỳ xuất theo ngày, tháng, năm hoặc cột mốc; báo cáo có logo, tên công ty, chữ ký và dòng bản quyền" icon={FileText}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-[0.68rem] font-medium text-muted">Tiêu đề báo cáo</span>
                  <input value={exportTitle} onChange={(event) => setExportTitle(event.target.value)} className="input h-9 text-sm" placeholder="Báo cáo doanh thu" />
                </label>

                <div className="rounded-xl border border-line bg-surface-2 p-2.5 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[0.68rem] font-semibold text-ink">
                      <CalendarRange size={12} className="text-brand" /> Kỳ xuất báo cáo
                    </span>
                    <span className="text-[0.62rem] text-muted">{report.range.label} · {fmtNum(summary.orders)} đơn</span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface p-0.5">
                    {EXPORT_MODES.map((mode) => (
                      <button
                        key={mode.id}
                        onClick={() => applyExportPeriod(mode.id)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[0.66rem] font-semibold transition-colors",
                          exportMode === mode.id ? "bg-brand text-white" : "text-muted hover:text-ink",
                        )}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {exportMode === "day" && (
                      <input
                        type="date"
                        value={rangeFrom}
                        onChange={(event) => {
                          const day = event.target.value;
                          if (!day) return;
                          setFilters((current) => ({ ...current, preset: "custom", from: day, to: day }));
                        }}
                        className="input h-8 w-auto text-xs"
                        aria-label="Chọn ngày xuất báo cáo"
                      />
                    )}
                    {exportMode === "month" && (
                      <input
                        type="month"
                        value={rangeFrom.slice(0, 7)}
                        onChange={(event) => {
                          if (!event.target.value) return;
                          setFilters((current) => ({ ...current, preset: "custom", ...monthBounds(event.target.value) }));
                        }}
                        className="input h-8 w-auto text-xs"
                        aria-label="Chọn tháng xuất báo cáo"
                      />
                    )}
                    {exportMode === "year" && (
                      <select
                        value={rangeFrom.slice(0, 4)}
                        onChange={(event) => setFilters((current) => ({ ...current, preset: "custom", ...yearBounds(event.target.value) }))}
                        className="select h-8 w-auto text-xs"
                        aria-label="Chọn năm xuất báo cáo"
                      >
                        {yearOptions.map((year) => <option key={year} value={year}>Năm {year}</option>)}
                      </select>
                    )}
                    {exportMode === "range" && (
                      <>
                        <input
                          type="date"
                          value={rangeFrom}
                          onChange={(event) => setFilters((current) => ({ ...current, preset: "custom", from: event.target.value }))}
                          className="input h-8 w-auto text-xs"
                          aria-label="Từ ngày"
                        />
                        <span className="text-muted">→</span>
                        <input
                          type="date"
                          value={rangeTo}
                          onChange={(event) => setFilters((current) => ({ ...current, preset: "custom", to: event.target.value }))}
                          className="input h-8 w-auto text-xs"
                          aria-label="Đến ngày"
                        />
                      </>
                    )}
                    {exportMode === "all" && (
                      <span className="text-[0.66rem] text-muted">Toàn bộ đơn đã đồng bộ từ Haravan.</span>
                    )}
                    <span className="ml-auto text-[0.6rem] text-muted">Áp dụng cho cả trang xem và tệp xuất</span>
                  </div>
                </div>

                <label>
                  <span className="mb-1 block text-[0.68rem] font-medium text-muted">Khổ giấy</span>
                  <select value={orientation} onChange={(event) => setOrientation(event.target.value as "portrait" | "landscape")} className="select h-9 w-full text-sm">
                    <option value="landscape">A4 ngang (nhiều cột)</option>
                    <option value="portrait">A4 dọc (ít cột)</option>
                  </select>
                </label>
                <div>
                  <span className="mb-1 block text-[0.68rem] font-medium text-muted">Phạm vi</span>
                  <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.72rem]">
                    <p className="font-semibold text-ink">{reportBrandLabel(exportBrand)}</p>
                    <p className="text-muted">{fmtNum(summary.orders)} đơn trong kỳ · {fmtNum(state.orders.length)} đơn đã nạp</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {[
                  { label: "Nhận định thông minh", desc: "Chèn các nhận định tự động vào đầu báo cáo", value: includeInsights, set: setIncludeInsights },
                  { label: "Chi tiết đơn hàng", desc: "Bảng chi tiết theo các cột đang chọn", value: includeDetail, set: setIncludeDetail },
                  { label: "Top sản phẩm", desc: "Doanh thu hàng hoá theo SKU", value: includeProducts, set: setIncludeProducts },
                  { label: "Công nợ khách hàng", desc: "Danh sách khách còn phải thu", value: includeCustomers, set: setIncludeCustomers },
                  { label: "Phiếu thu – phiếu chi", desc: "Tổng hợp và danh sách phiếu trong báo cáo", value: includeVouchers, set: setIncludeVouchers },
                  { label: "Chữ ký", desc: "Người lập · Kế toán trưởng · Giám đốc", value: includeSignatures, set: setIncludeSignatures },
                ].map((item) => (
                  <div key={item.label} className="flex items-start justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[0.72rem] font-semibold text-ink">{item.label}</p>
                      <p className="text-[0.62rem] text-muted">{item.desc}</p>
                    </div>
                    <Toggle checked={item.value} onChange={item.set} />
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <FeatureGate module="M09" feature="close-period">
                  <button className="btn btn-primary" onClick={exportPdf} disabled={!canExport}>
                    <Printer size={14} /> Xuất PDF có logo
                  </button>
                </FeatureGate>
                <FeatureGate module="M09" feature="close-period">
                  <button className="btn" onClick={exportCsv} disabled={!canExport}>
                    <FileSpreadsheet size={14} /> Xuất CSV
                  </button>
                </FeatureGate>
                <span className="text-[0.64rem] text-muted">
                  {canExport ? "Tệp có tên công ty, logo và bản quyền." : "Tài khoản chưa có quyền xuất tài chính."}
                </span>
              </div>
            </SectionCard>

            <SectionCard
              title="Cột xuất báo cáo"
              subtitle={`${selectedColumns.length}/${availableColumns.length} cột khả dụng · gợi ý thông minh dựa trên dữ liệu kỳ này`}
              icon={SlidersHorizontal}
              right={
                <div className="flex items-center gap-1.5">
                  <button className="btn btn-sm" onClick={() => setColumnKeys(defaultColumnKeys(report))}>Mặc định</button>
                  <button className="btn btn-sm btn-primary" onClick={applySmartColumns}><Sparkles size={12} /> Gợi ý</button>
                </div>
              }
            >
              <div className="space-y-3">
                {(["Đơn hàng", "Doanh thu", "Thanh toán", "Giao hàng", "Khách hàng"] as const).map((group) => {
                  const columns = availableColumns.filter((column) => column.group === group);
                  if (columns.length === 0) return null;
                  return (
                    <div key={group}>
                      <p className="mb-1.5 text-[0.6rem] font-bold uppercase tracking-wide text-muted">{group}</p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {columns.map((column) => {
                          const selected = selectedKeys.includes(column.key);
                          const suggested = smart.suggestions.find((suggestion) => suggestion.key === column.key);
                          return (
                            <label
                              key={column.key}
                              className={cn(
                                "flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 transition-colors",
                                selected ? "border-brand bg-brand-soft/40" : "border-line bg-surface-2 hover:border-line-strong",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleColumn(column.key)}
                                className="mt-0.5 h-3.5 w-3.5"
                                style={{ accentColor: "var(--brand)" }}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5">
                                  <span className="text-[0.72rem] font-semibold text-ink">{column.label}</span>
                                  {suggested && suggested.score >= 78 && <span className="rounded-full bg-brand-soft px-1.5 py-px text-[0.55rem] font-bold text-brand">Gợi ý</span>}
                                </span>
                                <span className="mt-0.5 block text-[0.62rem] leading-snug text-muted">{suggested?.reason ?? column.desc}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          </div>

          <div className="space-y-3">
            <SectionCard title="Xem trước nhận diện" subtitle="Bản in dùng đúng bố cục này, tự căn cột và lặp tiêu đề bảng qua các trang" icon={ShieldCheck}>
              <div className="overflow-hidden rounded-xl border border-line bg-white text-[#241a1f] shadow-sm">
                <div className="flex items-start justify-between gap-3 border-b-[3px] px-4 pb-3 pt-4" style={{ borderColor: `var(--${brandTone})` }}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img src={LOGO_PATH} alt="Logo công ty" className="h-14 w-14 shrink-0 rounded-lg border border-[#efe1e7] bg-white object-contain" />
                    <div className="min-w-0">
                      <p className="text-[0.74rem] font-extrabold leading-tight">CÔNG TY TNHH UNIQUE&NICHE GROUP</p>
                      <p className="text-[0.58rem] font-semibold text-[#56454e]">ỤM BÒ MILK SOFTWARE · Trung tâm điều hành AI</p>
                      <p className="text-[0.56rem] text-[#8d7881]">Ụm Bò Milk · Bối Bối · {reportBrandLabel(exportBrand)}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-block rounded-full px-2 py-0.5 text-[0.52rem] font-extrabold tracking-wider" style={{ background: `var(--${brandTone}-soft)`, color: `var(--${brandTone})` }}>BÁO CÁO DOANH THU</span>
                    <p className="mt-1 max-w-[180px] text-[0.8rem] font-extrabold leading-tight">{exportTitle.trim() || "Báo cáo doanh thu"}</p>
                    <p className="text-[0.58rem] font-semibold text-[#56454e]">{report.range.label}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 border-b border-[#efe1e7] bg-[#fdf9fb] px-4 py-2.5 sm:grid-cols-4">
                  {reportKpis.slice(0, 4).map((kpi) => (
                    <div key={kpi.label}>
                      <p className="text-[0.48rem] font-bold uppercase tracking-wide text-[#8d7881]">{kpi.label}</p>
                      <p className="text-[0.68rem] font-extrabold" style={{ color: `var(--${kpi.tone ?? "brand"})` }}>{kpi.value}</p>
                    </div>
                  ))}
                </div>
                <div className="px-4 py-3">
                  <p className="mb-1.5 text-[0.58rem] font-extrabold uppercase tracking-wide text-[#56454e]">Tổng hợp theo thương hiệu</p>
                  <table className="w-full border-collapse text-[0.58rem]">
                    <thead>
                      <tr style={{ background: `var(--${brandTone})`, color: "#fff" }}>
                        <th className="px-1.5 py-1 text-left font-bold">Thương hiệu</th>
                        <th className="px-1.5 py-1 text-right font-bold">Đơn</th>
                        <th className="px-1.5 py-1 text-right font-bold">Doanh thu</th>
                        <th className="px-1.5 py-1 text-right font-bold">Đã thu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.brands.slice(0, 3).map((brand) => (
                        <tr key={brand.key} className="border-b border-[#efe1e7]">
                          <td className="px-1.5 py-1">{brand.label}</td>
                          <td className="px-1.5 py-1 text-right tabular">{fmtNum(brand.orders)}</td>
                          <td className="px-1.5 py-1 text-right tabular">{fmtVND(brand.gross)}</td>
                          <td className="px-1.5 py-1 text-right tabular">{fmtVND(brand.collected)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#efe1e7] bg-[#fdf9fb] px-4 py-2 text-[0.5rem] text-[#8d7881]">
                  <span className="font-bold text-[#56454e]">{copyrightLine().split("·")[0].trim()}</span>
                  <span>Xuất tự động từ Haravan · không phát hành ngoài</span>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Độ phủ dữ liệu Haravan" subtitle="Tỷ lệ đơn thật có từng trường doanh thu, để biết báo cáo đủ chi tiết hay còn thiếu" icon={Database}>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {haravanCoverage.map((item) => (
                  <div key={item.label} className="rounded-lg border border-line bg-surface-2 px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[0.68rem] font-semibold text-ink">{item.label}</span>
                      <span className={cn("tabular text-[0.68rem] font-bold", item.value >= 80 ? "text-ok" : item.value >= 40 ? "text-warn" : "text-danger")}>{item.value}%</span>
                    </div>
                    <div className="mt-1"><Progress value={item.value} tone={item.value >= 80 ? "ok" : item.value >= 40 ? "warn" : "danger"} /></div>
                    <p className="mt-1 font-mono text-[0.56rem] text-muted">{item.detail}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2.5 text-[0.62rem] leading-snug text-muted">
                Trường có tỷ lệ thấp nghĩa là Haravan không trả dữ liệu cho các đơn đó, không phải phần mềm tự bịa số. Cột tương ứng vẫn có thể chọn nhưng sẽ hiển thị “—” cho đơn thiếu. Nút <b className="font-semibold text-ink-2">Đồng bộ Haravan</b> nạp sâu tới 200 đơn mỗi cửa hàng; đồng bộ nền tự động vẫn giữ 50 đơn gần nhất.
              </p>
            </SectionCard>

            <SectionCard title="Trước khi xuất" subtitle="Kiểm tra nhanh để báo cáo khớp với kỳ kế toán" icon={Info}>
              <ul className="space-y-2 text-[0.7rem] leading-relaxed text-ink-2">
                {notes.slice(0, 4).map((note) => (
                  <li key={note} className="flex gap-2">
                    <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-ok" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.66rem] leading-relaxed text-ink-2">
                <b className="text-info">Mẹo:</b> nếu báo cáo có nhiều cột, chọn A4 ngang để cột tiền không bị xuống dòng. Bản in sẽ tự lặp tiêu đề bảng và giữ chân trang có logo, tên công ty, bản quyền.
              </div>
            </SectionCard>

            <SectionCard title="Danh mục xuất nhanh" subtitle="Các tệp phổ biến cho kế toán" icon={Download}>
              <div className="space-y-1.5">
                {[
                  { label: "Báo cáo doanh thu đầy đủ", desc: "KPI, thương hiệu, thanh toán, công nợ, phiếu thu – chi, chi tiết đơn", action: exportPdf, icon: Printer },
                  { label: "Sổ doanh thu theo đơn (CSV)", desc: "Số liệu thô để mở bằng Excel", action: exportCsv, icon: FileSpreadsheet },
                  { label: "In bộ phiếu thu – phiếu chi", desc: "Mỗi phiếu một trang A4 theo mẫu 01-TT / 02-TT", action: printAllVouchers, icon: ReceiptText },
                  { label: "Sổ phiếu thu – chi (CSV)", desc: "Danh sách phiếu kèm tổng thu, tổng chi", action: exportVoucherCsv, icon: Download },
                  { label: "Áp dụng cột gợi ý thông minh", desc: "Chọn nhanh bộ cột phù hợp dữ liệu kỳ này", action: applySmartColumns, icon: Sparkles },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.label} onClick={item.action} className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-3 py-2 text-left hover:border-brand">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-brand-soft text-brand"><Icon size={13} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.72rem] font-semibold text-ink">{item.label}</span>
                        <span className="block text-[0.62rem] text-muted">{item.desc}</span>
                      </span>
                      <ArrowUpRight size={13} className="shrink-0 text-muted" />
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[0.62rem] leading-snug text-muted">
                <ShieldCheck size={12} className="mt-0.5 shrink-0 text-ok" />
                Xuất tệp được ghi nhật ký theo quyền <b className="font-semibold text-ink-2">finance.export</b>. Tệp luôn kèm tên công ty và dòng bản quyền.
              </p>
            </SectionCard>
          </div>
        </motion.div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-[0.62rem] text-muted">
        <span className="flex items-center gap-1.5"><ShieldCheck size={12} className="text-brand" /> Chỉ hiển thị đơn thật đã đồng bộ từ Haravan · không dùng số liệu mẫu.</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex items-center gap-1"><TrendingUp size={11} className="text-ok" /> {fmtNum(summary.orders)} đơn trong kỳ</span>
          <span className="flex items-center gap-1"><TrendingDown size={11} className="text-warn" /> {fmtNum(summary.cancelledOrders)} đơn huỷ</span>
          <span className="flex items-center gap-1"><Users size={11} className="text-info" /> {fmtNum(summary.customers)} khách</span>
          <span className="tabular">{fmtDate(new Date().toISOString())}</span>
        </span>
      </div>
    </div>
  );
}
