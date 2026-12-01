import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Database, Lock, Plug, Radio, ShieldCheck, Sparkles,
} from "lucide-react";
import { PageHeader } from "./layout";
import { Card, ToneChip } from "./ui";
import { useApp } from "../store/AppStore";
import { moduleByCode } from "../data/modules";
import type { ModuleDataInfo } from "../lib/dataSources";
import { ModuleMaintenance, UpcomingMaintenanceNotice } from "./MaintenanceGate";

/**
 * Chặn phân hệ chưa có dữ liệu thật.
 *
 * Trạng thái lấy từ `moduleData` trong kho: khi nguồn thật trả bản ghi đầu tiên,
 * `available` chuyển sang true và giao diện tự mở — không cần bấm kích hoạt.
 *
 * Trước khi kiểm tra dữ liệu, cổng này ưu tiên cửa sổ cập nhật do IT mở:
 * - đang bảo trì toàn phân hệ → hiển thị màn hình "IT đang cập nhật";
 * - đã lên lịch → hiển thị cảnh báo nhưng vẫn cho dùng phân hệ.
 *
 * Riêng M14 (trung tâm bảo trì) không bao giờ tự khóa: nếu chính M14 đang trong
 * cửa sổ cập nhật, IT vẫn phải vào được để kết thúc/huỷ cửa sổ đó.
 */
export function DataGate({ code, children }: { code: string; children: ReactNode }) {
  const { moduleData, activeWholeModuleMaintenance, upcomingWholeModuleMaintenance } = useApp();
  const maintenance = activeWholeModuleMaintenance(code);
  if (maintenance && code !== "M14") return <ModuleMaintenance code={code} window={maintenance} />;

  const upcoming = upcomingWholeModuleMaintenance(code);
  const info = moduleData[code];
  if (!info || info.available) {
    return (
      <>
        {upcoming && <UpcomingMaintenanceNotice window={upcoming} />}
        {children}
      </>
    );
  }
  return (
    <>
      {upcoming && <UpcomingMaintenanceNotice window={upcoming} />}
      <LockedModule code={code} info={info} />
    </>
  );
}

function LockedModule({ code, info }: { code: string; info: ModuleDataInfo }) {
  const { state, haravan } = useApp();
  const meta = moduleByCode[code];
  const isHaravan = info.kind === "haravan";

  const haravanLabel = haravan.configured
    ? haravan.status === "CONNECTED"
      ? `Đã kết nối ${haravan.stores.filter((store) => store.status === "CONNECTED").length}/${haravan.stores.length} cửa hàng`
      : "Đã cấu hình token, đang chờ đồng bộ"
    : "Chưa cấu hình token Haravan";

  return (
    <div>
      <PageHeader
        code={code}
        title={meta?.name ?? code}
        description={meta?.description ?? "Phân hệ chưa có nguồn dữ liệu thật."}
        badges={
          <>
            <ToneChip label="Đang khóa · chờ dữ liệu thật" tone="danger" dot />
            <ToneChip label={info.source} tone="slate" />
          </>
        }
        actions={
          <Link to="/integrations" className="btn btn-sm">
            <Plug size={13} /> Mở trung tâm kết nối
          </Link>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-warn/10 blur-2xl" />
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn">
              <Lock size={20} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[1.05rem] font-semibold text-ink">
                Phân hệ tạm khóa vì chưa có dữ liệu thật
              </h2>
              <p className="mt-1 text-[0.76rem] leading-relaxed text-muted">
                Hệ thống đã bỏ toàn bộ dữ liệu tự tạo. Phân hệ này chỉ mở khi nguồn thật trả về bản ghi đầu tiên.
                Không có số liệu mẫu nào được dựng để lấp chỗ trống.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="rounded-lg border border-line bg-surface-2 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-muted">
                <Database size={11} /> Nguồn dữ liệu cần có
              </p>
              <p className="mt-0.5 text-[0.78rem] font-medium text-ink">{info.source}</p>
              <p className="mt-0.5 text-[0.66rem] leading-snug text-muted">{info.detail}</p>
            </div>

            {info.requirement && (
              <div className="rounded-lg border border-warn/25 bg-warn-soft px-3 py-2.5">
                <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-warn">Điều kiện mở khóa</p>
                <p className="mt-0.5 text-[0.72rem] leading-snug text-ink-2">{info.requirement}</p>
              </div>
            )}

            <div className="rounded-lg border border-info/25 bg-info-soft px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-info">
                <Sparkles size={11} /> Tự động kích hoạt
              </p>
              <p className="mt-0.5 text-[0.72rem] leading-snug text-ink-2">
                Trạng thái được tính lại theo thời gian thực. Ngay khi nguồn thật có dữ liệu, phân hệ tự mở khóa và
                hiển thị dữ liệu đó — không cần thao tác tay hay khởi động lại.
              </p>
            </div>
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <Radio size={14} className="text-brand" />
              <h3 className="text-[0.82rem] font-semibold text-ink">Tình trạng nguồn dữ liệu</h3>
            </div>
            <div className="mt-2 space-y-1.5 text-[0.7rem]">
              <Row label="Haravan" value={haravanLabel} ok={haravan.configured} />
              <Row label="Đơn đã nạp" value={`${state.orders.length} đơn`} ok={state.orders.length > 0} />
              <Row label="Khách hàng" value={`${state.customers.length} hồ sơ`} ok={state.customers.length > 0} />
              <Row label="Sản phẩm" value={`${haravan.productSample.length} SKU đã nạp`} ok={haravan.productSample.length > 0} />
              <Row label="Hồ sơ duyệt" value={`${state.approvals.length} hồ sơ`} ok={state.approvals.length > 0} />
              <Row label="Sự cố" value={`${state.incidents.length} sự cố`} ok={state.incidents.length > 0} />
            </div>
            {isHaravan && (
              <Link to="/integrations" className="mt-3 flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.7rem] font-medium text-brand hover:bg-surface-3">
                Kiểm tra kết nối Haravan
                <ArrowRight size={13} />
              </Link>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={14} className="text-ok" />
              <h3 className="text-[0.82rem] font-semibold text-ink">Ranh giới dữ liệu</h3>
            </div>
            <ul className="mt-2 space-y-1.5 text-[0.68rem] leading-snug text-muted">
              <li className="flex gap-1.5"><span className="text-ok">•</span> Không hiển thị số liệu giả, kể cả khi bảng trống.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Dữ liệu Haravan là nguồn thật duy nhất đang kết nối.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Phân hệ khóa vẫn giữ cấu hình, chỉ ẩn phần dữ liệu.</li>
              <li className="flex gap-1.5"><span className="text-ok">•</span> Không tuyên bố “đã kết nối” khi chưa xác minh quyền đọc.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5 last:border-0 last:pb-0">
      <span className="text-muted">{label}</span>
      <span className={ok ? "font-medium text-ok" : "font-medium text-warn"}>{value}</span>
    </div>
  );
}
