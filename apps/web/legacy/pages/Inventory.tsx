import { useMemo, useState } from "react";
import {
  AlertTriangle, ArrowLeftRight, Boxes, CalendarClock, ClipboardList, Download, Layers,
  Lock, PackageMinus, PackagePlus, ScanBarcode, Search, Snowflake, Warehouse,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { DataTable } from "../components/DataTable";
import { Card, CardHeader, KpiCard, Progress, StatusBadge, ToneChip, Timeline, Toggle, EmptyState } from "../components/ui";
import { useApp } from "../store/AppStore";
import { inventoryMovements, lots, products, warehouseZones, brandById, brands } from "../data/base";
import { fmtCompact, fmtDate, fmtNum, timeAgo, cn } from "../lib/utils";

export default function Inventory() {
  const { addToast, requirePermission } = useApp();
  const [branch, setBranch] = useState("all");
  const [brand, setBrand] = useState("all");
  const [status, setStatus] = useState("all");
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [tab, setTab] = useState<"lots" | "ledger">("lots");

  const act = (title: string, body: string, severity: "P3" | "P2" = "P3") => addToast({ title, body, severity, route: "/inventory" });

  const rows = useMemo(() => lots.map((l) => {
    const days = Math.ceil((new Date(l.exp).getTime() - Date.now()) / 86400000);
    const p = products.find((x) => x.sku === l.sku);
    const brandId = p?.brand ?? "UMBO";
    return {
      ...l, display: l.code, available: l.qty - l.reserved, daysLeft: Math.max(0, days), expLabel: fmtDate(l.exp),
      brand: brandId, brandLabel: brandById[brandId].name,
    };
  }), []);

  const filtered = rows.filter((l) =>
    (branch === "all" || l.branchId === branch) &&
    (brand === "all" || l.brandLabel === brand) &&
    (status === "all" || l.status === status) &&
    (!expiringOnly || l.daysLeft <= 30)
  );

  const expiring = rows.filter((l) => l.daysLeft <= 30 && l.status === "RELEASED");
  const onHold = rows.filter((l) => ["QA_HOLD", "QUARANTINED", "RECALL_BLOCKED"].includes(l.status));
  const totalUnits = rows.reduce((s, l) => s + l.qty, 0);
  const totalValue = rows.reduce((s, l) => {
    const p = products.find((x) => x.sku === l.sku);
    return s + l.qty * (p?.cost ?? 0);
  }, 0);

  return (
    <div>
      <PageHeader
        code="M08"
        title="Kho thông minh & FEFO"
        description="Tồn kho theo lô/HSD, giữ hàng có TTL, sổ cái bất biến và quy tắc FEFO. Không bao giờ bán quá tồn khả dụng; điều chỉnh phải qua duyệt."
        badges={<ToneChip label="FEFO bắt buộc" tone="ok" dot />}
        actions={
          <>
            <button className="btn btn-sm" onClick={() => act("Đã tạo phiếu kiểm kê", "Phiếu kiểm kê nháp đã tạo. Chênh lệch sẽ tạo đề xuất điều chỉnh, không tự sửa sổ cái.")}><ClipboardList size={13} /> Kiểm kê</button>
            <button className="btn btn-sm btn-primary" onClick={() => act("Đề xuất điều chuyển", "Hệ thống so khớp tồn theo chi nhánh và đề xuất điều chuyển tối ưu.", "P2")}><ArrowLeftRight size={13} /> Điều chuyển</button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Tồn khả dụng" value={fmtNum(totalUnits)} sub={`${rows.length} lô · ${totalUnits - rows.reduce((s, l) => s + l.reserved, 0)} sau giữ`} icon={Boxes} tone="ok" />
        <KpiCard index={1} label="Giá trị tồn (giá vốn)" value={fmtCompact(totalValue) + "₫"} sub="không dùng giá bán" icon={Warehouse} tone="brand" />
        <KpiCard index={2} label="Lô cận hạn ≤ 30 ngày" value={String(expiring.length)} sub="ưu tiên FEFO + khuyến mãi" delta="P2" deltaTone="danger" icon={CalendarClock} tone="warn" />
        <KpiCard index={3} label="Lô bị giữ / cách ly" value={String(onHold.length)} sub="QA quyết định cho lưu hành" icon={Lock} tone="violet" />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Tồn theo khu vực" subtitle="Sức chứa & nhiệt độ vận hành" icon={Layers} right={<ToneChip label="6 khu vực" tone="slate" />} />
          <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
            {warehouseZones.map((z) => (
              <div key={z.id} className="rounded-xl border border-line bg-surface-2 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[0.74rem] font-semibold text-ink">{z.name}</p>
                    <p className="text-[0.6rem] text-muted">{z.branch} · {z.lots} lô</p>
                  </div>
                  <span className={cn("flex items-center gap-1 text-[0.66rem] font-semibold tabular", z.temp > 6 ? "text-danger" : z.temp > 5 ? "text-warn" : "text-ok")}>
                    <Snowflake size={11} /> {z.temp}°C
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <Progress value={z.capacity} tone={z.capacity > 85 ? "danger" : z.capacity > 70 ? "warn" : "ok"} className="flex-1" />
                  <span className="text-[0.6rem] tabular text-muted">{z.capacity}%</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Cảnh báo FEFO" subtitle="Hành động đề xuất, không tự thay đổi tồn" icon={AlertTriangle} />
          <div className="space-y-2 px-4 pb-4">
            {expiring.slice(0, 4).map((l) => (
              <div key={l.id} className="rounded-lg border border-warn/30 bg-warn-soft/50 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.72rem] font-semibold text-ink">{l.code} · {l.product}</span>
                  <ToneChip label={`${l.daysLeft} ngày`} tone={l.daysLeft < 9 ? "danger" : "warn"} />
                </div>
                <p className="mt-0.5 text-[0.62rem] text-muted">{l.branchId} · còn {l.available} chai khả dụng · HSD {l.expLabel}</p>
                <div className="mt-1.5 flex gap-1.5">
                  <button className="btn btn-sm" onClick={() => act("Đã ưu tiên FEFO", `${l.code} được đẩy lên đầu hàng đợi soạn hàng.`, "P2")}>Ưu tiên bán</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => act("Đề xuất điều chuyển", `Đã tạo đề xuất chuyển ${l.code} tới chi nhánh có nhu cầu cao hơn.`, "P2")}>Điều chuyển</button>
                </div>
              </div>
            ))}
            {expiring.length === 0 && <EmptyState icon={CalendarClock} title="Không có lô cận hạn" desc="Tất cả lô đang trong ngưỡng an toàn 30 ngày." />}
          </div>
        </Card>
      </div>

      <div className="mt-3">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {([["lots", "Lô & HSD"], ["ledger", "Sổ cái biến động"]] as const).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={cn("rounded-lg px-3 py-1.5 text-[0.75rem] font-medium", tab === id ? "bg-brand text-white" : "bg-surface text-muted hover:text-ink")}>
              {label}
            </button>
          ))}
          {tab === "lots" && <div className="ml-auto"><Toggle checked={expiringOnly} onChange={setExpiringOnly} label="Chỉ lô ≤ 30 ngày" tone="warn" /></div>}
          {tab === "ledger" && <span className="ml-auto text-[0.65rem] text-muted">Ledger append-only · không sửa trực tiếp</span>}
        </div>

        {tab === "lots" ? (
          <DataTable
            columns={[
              { key: "code", label: "Mã lô", subKey: "sku" },
              { key: "product", label: "Sản phẩm" },
              { key: "brandLabel", label: "Thương hiệu", kind: "tag" },
              { key: "branchId", label: "Chi nhánh" },
              { key: "qty", label: "Tồn", kind: "num", align: "right" },
              { key: "reserved", label: "Đã giữ", kind: "num", align: "right" },
              { key: "available", label: "Khả dụng", kind: "num", align: "right" },
              { key: "expLabel", label: "HSD" },
              { key: "daysLeft", label: "Còn lại", kind: "progress" },
              { key: "status", label: "Trạng thái", kind: "status" },
            ]}
            rows={filtered as unknown as Record<string, unknown>[]}
            searchKeys={["code", "sku", "product", "batchId", "supplierLot", "brandLabel"]}
            filters={[
              { key: "brandLabel", label: "Thương hiệu", options: brands.map((b) => b.name), value: brand, onChange: setBrand },
              { key: "branchId", label: "Chi nhánh", options: ["HN01", "SG01", "DN01", "CT01"], value: branch, onChange: setBranch },
              { key: "status", label: "Trạng thái", options: ["RELEASED", "EXPIRING", "QA_HOLD", "QUARANTINED", "RECALL_BLOCKED", "DISPOSED"], value: status, onChange: setStatus },
            ]}
            pageSize={9}
            exportName="umbo-lots"
            footNote="Ngày còn lại tính theo HSD lô, không theo ngày nhập"
          />
        ) : (
          <DataTable
            columns={[
              { key: "id", label: "Mã biến động", subKey: "ref" },
              { key: "at", label: "Thời điểm", kind: "ago" },
              { key: "kind", label: "Loại", kind: "tag" },
              { key: "lot", label: "Lô", subKey: "sku" },
              { key: "qty", label: "Thay đổi", align: "right" },
              { key: "balanceAfter", label: "Số dư sau", kind: "num", align: "right" },
              { key: "actor", label: "Người thực hiện" },
            ]}
            rows={inventoryMovements as unknown as Record<string, unknown>[]}
            searchKeys={["id", "ref", "lot", "sku", "actor"]}
            pageSize={10}
            exportName="umbo-inventory-ledger"
            footNote="Mọi biến động đều bất biến; điều chỉnh tạo bút toán mới có tham chiếu"
          />
        )}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader title="Quy tắc giữ hàng" subtitle="Giữ hàng có TTL, chống bán quá tồn" icon={ScanBarcode} />
          <div className="space-y-2 px-4 pb-4 text-[0.7rem]">
            {[
              ["TTL giữ hàng", "45 phút"],
              ["Số lần gia hạn", "1 lần / đơn"],
              ["Ưu tiên lô", "HSD gần nhất (FEFO)"],
              ["Đơn vị nhỏ nhất", "1 chai"],
              ["Chống bán quá tồn", "Tính cả reserved"],
            ].map(([l, v]) => (
              <div key={l} className="flex items-center justify-between border-b border-line pb-1.5 last:border-0">
                <span className="text-muted">{l}</span>
                <span className="font-medium text-ink">{v}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Thao tác kho" subtitle="Chỉ người có quyền, có kiểm toán" icon={PackagePlus} />
          <div className="grid grid-cols-2 gap-2 px-4 pb-4">
            {[
              { l: "Nhập kho", i: PackagePlus, t: "ok" },
              { l: "Xuất kho", i: PackageMinus, t: "warn" },
              { l: "Điều chỉnh", i: ClipboardList, t: "danger" },
              { l: "Cách ly", i: Lock, t: "violet" },
            ].map((a) => {
              const Icon = a.i;
              return (
                <button key={a.l} onClick={() => {
                  if (a.l === "Điều chỉnh" && !requirePermission("inventory.adjust", "Điều chỉnh tồn kho")) return;
                  act(a.l, `${a.l} mở biểu mẫu có kiểm soát. Thao tác sẽ ghi nhật ký kiểm toán và cần quyền phù hợp.`, a.l === "Điều chỉnh" ? "P2" : "P3");
                }} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-left hover:border-brand">
                  <span className="grid h-7 w-7 place-items-center rounded-md" style={{ background: `var(--${a.t}-soft)`, color: `var(--${a.t})` }}><Icon size={13} /></span>
                  <span className="text-[0.72rem] font-medium text-ink">{a.l}</span>
                </button>
              );
            })}
          </div>
          <div className="mx-4 mb-4 rounded-lg border border-info/30 bg-info-soft px-2.5 py-2 text-[0.62rem] leading-snug text-info">
            Kho không trực tiếp sửa số dư. Điều chỉnh phải tạo đề xuất ở M13 với biên bản và ảnh chứng cứ.
          </div>
        </Card>
        <Card>
          <CardHeader title="Biến động gần nhất" subtitle="18 movement trong phiên" icon={Download} />
          <div className="px-4 pb-4">
            <Timeline items={inventoryMovements.slice(0, 5).map((m) => ({
              at: m.at,
              title: `${m.kind} · ${m.lot}`,
              detail: `${m.qty > 0 ? "+" : ""}${m.qty} · ${m.ref} · còn ${m.balanceAfter}`,
              tone: m.qty > 0 ? "ok" : "warn",
            }))} />
          </div>
        </Card>
      </div>
    </div>
  );
}
