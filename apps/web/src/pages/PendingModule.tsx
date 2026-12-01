import { Link } from "react-router-dom";
import { Database, Layers, Lock, Plug } from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, EmptyState, ToneChip } from "../components/ui";
import { useApp } from "../store/AppStore";
import { moduleByCode } from "../data/modules";

/**
 * Trang trung tính cho phân hệ chưa có màn hình nghiệp vụ thật.
 *
 * Không dựng bảng, biểu đồ hay số liệu mẫu. Nếu phân hệ đã được mở (nguồn thật
 * có bản ghi) thì chỉ hiển thị đúng số bản ghi thật đang có trong kho.
 */
export default function PendingModule({ code }: { code: string }) {
  const { state, moduleData } = useApp();
  const meta = moduleByCode[code];
  const info = moduleData[code];

  const realRows =
    code === "M13" ? state.approvals.length
      : code === "M25" ? state.runs.length
        : code === "M26" ? state.incidents.length
          : code === "M07" ? state.notifications.length
            : 0;

  return (
    <div>
      <PageHeader
        code={code}
        title={meta?.name ?? code}
        description={meta?.description ?? "Phân hệ chưa có nguồn dữ liệu thật."}
        badges={
          info?.available
            ? <ToneChip label={`Dữ liệu thật · ${realRows} bản ghi`} tone="ok" dot />
            : <ToneChip label="Chờ dữ liệu thật" tone="warn" dot />
        }
        actions={
          <Link to="/integrations" className="btn btn-sm">
            <Plug size={13} /> Trung tâm kết nối
          </Link>
        }
      />

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-3 text-muted">
            <Lock size={18} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[1rem] font-semibold text-ink">Chưa có màn hình nghiệp vụ cho dữ liệu này</h2>
            <p className="mt-1 text-[0.74rem] leading-relaxed text-muted">
              Phân hệ chỉ hiển thị dữ liệu thật. Hệ thống không dựng bảng, biểu đồ hay số liệu mẫu để lấp chỗ trống.
              Khi bộ nối thật được cấu hình, dữ liệu sẽ xuất hiện tại đây.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-muted">
              <Database size={11} /> Nguồn dữ liệu cần có
            </p>
            <p className="mt-0.5 text-[0.78rem] font-medium text-ink">{info?.source ?? "Chưa xác định"}</p>
            {info?.requirement && <p className="mt-0.5 text-[0.66rem] leading-snug text-muted">{info.requirement}</p>}
          </div>
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-muted">
              <Layers size={11} /> Bản ghi thật trong kho
            </p>
            <p className="mt-0.5 text-[0.78rem] font-medium text-ink">{realRows} bản ghi</p>
            <p className="mt-0.5 text-[0.66rem] leading-snug text-muted">Tính trực tiếp từ dữ liệu đang có trong phiên.</p>
          </div>
        </div>

        {realRows === 0 && (
          <div className="mt-4">
            <EmptyState
              icon={Database}
              title="Chưa có dữ liệu thật"
              desc="Phân hệ tự động kích hoạt ngay khi nguồn thật trả về bản ghi đầu tiên — không cần thao tác tay."
            />
          </div>
        )}
      </Card>
    </div>
  );
}
