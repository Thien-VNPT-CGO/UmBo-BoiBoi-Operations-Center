import { Link } from "react-router-dom";
import {
  Banknote, Bot, Boxes, Lock, MessageSquare, Plug, ShieldCheck, Truck, Webhook,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { HaravanPanel } from "../components/HaravanPanel";
import { FeatureMaintenanceNotice } from "../components/MaintenanceGate";
import { Card, CardHeader, ToneChip } from "../components/ui";
import { useApp } from "../store/AppStore";
import { modules } from "../data/modules";

/** Kết nối chưa có bộ nối thật — chỉ hiển thị yêu cầu, không giả lập trạng thái. */
const PENDING = [
  { name: "Hội thoại HaraSocial / Zalo / Facebook", what: "Hộp thư, SLA, chuyển người thật", module: "M03 · M04", icon: MessageSquare },
  { name: "Tạo vận đơn hãng (GHN / GHTK / SPX)", what: "Đẩy đơn sang hãng; kiện và phí đọc từ fulfillment Haravan", module: "M06", icon: Truck },
  { name: "Tồn kho & lô FEFO", what: "Tồn theo lô, hạn sử dụng", module: "M08", icon: Boxes },
  { name: "Kế toán & sao kê ngân hàng", what: "Đối soát COD, sổ cái", module: "M09", icon: Banknote },
  { name: "Runtime tác nhân AI", what: "Hàng đợi nhiệm vụ, chi phí, công cụ", module: "M12 · M27", icon: Bot },
];

export default function Integrations() {
  const { haravan } = useApp();
  const connected = haravan.stores.filter((store) => store.status === "CONNECTED").length;

  return (
    <div>
      <PageHeader
        code="M11"
        title="Trung tâm kết nối"
        description="Chỉ hiển thị kết nối đã xác minh bằng dữ liệu thật. Haravan là nguồn đang hoạt động; các bộ nối còn lại được liệt kê để biết điều kiện mở khóa, không tự tạo trạng thái."
        badges={
          <>
            <ToneChip label={`Haravan · ${connected}/${haravan.stores.length || 0} cửa hàng`} tone={connected > 0 ? "ok" : "warn"} dot />
            <ToneChip label="Chỉ đọc" tone="slate" />
            <ToneChip label="Không có dữ liệu tự tạo" tone="info" />
          </>
        }
      />

      <FeatureMaintenanceNotice module="M11" />

      <HaravanPanel />

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Bộ nối chưa kết nối"
            subtitle="Các phân hệ phụ thuộc đang tạm khóa cho tới khi có bộ nối thật"
            icon={Lock}
          />
          <div className="divide-y divide-line">
            {PENDING.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.name} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-3 text-muted">
                    <Icon size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.74rem] font-medium text-ink">{item.name}</p>
                    <p className="text-[0.62rem] text-muted">{item.what}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <ToneChip label="Chưa kết nối" tone="slate" />
                    <p className="mt-1 font-mono text-[0.56rem] text-muted">{item.module}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <CardHeader title="Nguyên tắc kết nối" subtitle="Không tuyên bố trước khi xác minh" icon={ShieldCheck} />
          <ul className="space-y-2 px-4 pb-4 text-[0.68rem] leading-relaxed text-muted">
            <li className="flex gap-1.5"><span className="text-ok">•</span> Token Haravan chỉ nằm ở proxy phía máy chủ; trình duyệt không bao giờ thấy token.</li>
            <li className="flex gap-1.5"><span className="text-ok">•</span> Webhook phải qua HTTPS công khai và được xác thực HMAC-SHA256.</li>
            <li className="flex gap-1.5"><span className="text-ok">•</span> Mặc định chỉ đọc. Chưa bật ghi vì chưa có luồng duyệt thật.</li>
            <li className="flex gap-1.5"><span className="text-ok">•</span> Khi một bộ nối trả dữ liệu thật, phân hệ tương ứng tự mở khóa.</li>
          </ul>
          <div className="border-t border-line bg-surface-2 px-4 py-2.5">
            <Link to="/maintenance" className="flex items-center justify-between text-[0.7rem] font-medium text-brand hover:underline">
              Xem trạng thái khóa/mở của {modules.length} phân hệ
              <Webhook size={13} />
            </Link>
          </div>
        </Card>
      </div>

      <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-line bg-surface-2 px-4 py-3">
        <Plug size={14} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-[0.68rem] leading-relaxed text-muted">
          Muốn mở một phân hệ đang khóa, hãy bổ sung bộ nối tương ứng trong proxy phía máy chủ. Không cần sửa giao diện:
          trạng thái mở khóa được tính từ dữ liệu trả về.
        </p>
      </div>
    </div>
  );
}
