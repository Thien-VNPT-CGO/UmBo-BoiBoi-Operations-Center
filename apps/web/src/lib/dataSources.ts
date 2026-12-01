/**
 * Cổng dữ liệu thật cho từng phân hệ.
 *
 * Nguyên tắc: giao diện chỉ mở khi có nguồn dữ liệu thật tương ứng.
 * Không có nguồn thì phân hệ hiển thị trạng thái "đang khóa — chờ dữ liệu",
 * tuyệt đối không dựng số liệu mẫu để lấp chỗ trống.
 *
 * Trạng thái được tính lại mỗi lần dữ liệu trong kho thay đổi, nên khi bộ nối
 * thật trả về bản ghi đầu tiên, phân hệ tự mở khóa mà không cần thao tác tay.
 */

export type ModuleDataKind = "haravan" | "local" | "none";

export interface DataSnapshot {
  haravanConfigured: boolean;
  haravanStatus: string;
  orders: number;
  customers: number;
  products: number;
  approvals: number;
  incidents: number;
  runs: number;
  notifications: number;
  shipments: number;
  users: number;
}

export interface ModuleDataInfo {
  code: string;
  kind: ModuleDataKind;
  /** Tên nguồn dữ liệu thật. */
  source: string;
  /** Điều kiện còn thiếu để mở khóa. */
  requirement: string;
  /** Giải thích ngắn về dữ liệu phân hệ sẽ hiển thị. */
  detail: string;
  available: boolean;
}

interface Definition {
  kind: ModuleDataKind;
  source: string;
  requirement: string;
  detail: string;
  check: (snapshot: DataSnapshot) => boolean;
}

const haravanReady = (snapshot: DataSnapshot) => snapshot.haravanConfigured;

const DEFINITIONS: Record<string, Definition> = {
  M01: {
    kind: "haravan",
    source: "Haravan · Ụm Bò Milk + Bối Bối",
    requirement: "Token Haravan hợp lệ và đã nạp ít nhất một bản ghi thật (đơn hoặc sản phẩm).",
    detail: "Doanh thu, đơn hàng, khách hàng và sản phẩm lấy trực tiếp từ Haravan, không dùng số liệu mẫu.",
    check: (snapshot) => snapshot.haravanConfigured && (snapshot.orders > 0 || snapshot.products > 0),
  },
  M02: {
    kind: "haravan",
    source: "Haravan · đơn hàng",
    requirement: "Token Haravan hợp lệ (quyền đọc orders) và ít nhất một đơn đã nạp.",
    detail: "Danh sách đơn, ba trục trạng thái, dòng thời gian và bất thường tính trên đơn thật.",
    check: (snapshot) => snapshot.haravanConfigured && snapshot.orders > 0,
  },
  M03: {
    kind: "none",
    source: "Hộp thư hội thoại (HaraSocial · Zalo · Facebook)",
    requirement: "Kết nối API hội thoại và tài khoản AI bán hàng thật.",
    detail: "Chưa có bộ nối hội thoại nên phân hệ tạm khóa; không hiển thị hội thoại mẫu.",
    check: () => false,
  },
  M04: {
    kind: "none",
    source: "Giám sát hội thoại",
    requirement: "Cùng nguồn dữ liệu hội thoại thật của M03.",
    detail: "SLA và hiệu suất chỉ có nghĩa khi có hội thoại thật.",
    check: () => false,
  },
  M05: {
    kind: "none",
    source: "Website thương mại",
    requirement: "Kết nối analytics website và cổng thanh toán.",
    detail: "Phễu chuyển đổi và giỏ bỏ quên cần dữ liệu phiên thật.",
    check: () => false,
  },
  M06: {
    kind: "haravan",
    source: "Haravan · fulfillment & vận đơn",
    requirement: "Token Haravan hợp lệ và ít nhất một fulfillment (kiện giao) đã nạp.",
    detail: "Kiện giao, hãng vận chuyển, mã vận đơn, trạng thái, COD, phí ship tạm tính và phí chính thức lấy trực tiếp từ fulfillments Haravan.",
    check: (snapshot) => snapshot.haravanConfigured && snapshot.shipments > 0,
  },
  M07: {
    kind: "none",
    source: "Trung tâm thông báo",
    requirement: "Kênh gửi thật (email/Telegram/Zalo) và nhật ký gửi.",
    detail: "Hộp thư và định tuyến chỉ mở khi có thông báo thật được tạo và gửi.",
    check: (snapshot) => snapshot.notifications > 0,
  },
  M08: {
    kind: "none",
    source: "Hệ thống kho / ERP",
    requirement: "Kết nối tồn kho theo lô và hạn sử dụng.",
    detail: "Không dựng tồn kho, lô hay FEFO giả.",
    check: () => false,
  },
  M09: {
    kind: "haravan",
    source: "Haravan · doanh thu, thanh toán & COD",
    requirement: "Token Haravan hợp lệ và ít nhất một đơn đã nạp từ Ụm Bò Milk hoặc Bối Bối.",
    detail: "Doanh thu, tiền đã thu, công nợ, COD, chiết khấu, phí giao và thuế tính trực tiếp trên đơn thật; không hiển thị sổ cái mẫu.",
    check: (snapshot) => snapshot.haravanConfigured && snapshot.orders > 0,
  },
  M10: {
    kind: "local",
    source: "Tài khoản cấu hình trên hệ thống",
    requirement: "",
    detail: "Danh tính, vai trò và quyền đang cấu hình thực tế trên hệ thống này.",
    check: () => true,
  },
  M11: {
    kind: "local",
    source: "Haravan + cấu hình kết nối",
    requirement: "",
    detail: "Sức khỏe kết nối, webhook và realtime lấy từ proxy Haravan thật.",
    check: () => true,
  },
  M12: {
    kind: "none",
    source: "Trung tâm điều hành AI",
    requirement: "Kết nối runtime tác nhân AI thật.",
    detail: "Chưa có tác nhân chạy thật nên không hiển thị danh mục tác nhân mẫu.",
    check: () => false,
  },
  M13: {
    kind: "none",
    source: "Bộ máy xét duyệt",
    requirement: "Hồ sơ duyệt thật do quy trình hoặc tác nhân AI tạo ra.",
    detail: "Phân hệ tự mở khóa ngay khi có hồ sơ duyệt thật đầu tiên; hiện chưa có nguồn tạo hồ sơ.",
    check: (snapshot) => snapshot.approvals > 0,
  },
  M14: {
    kind: "local",
    source: "Trạng thái hệ thống",
    requirement: "",
    detail: "Tình trạng khóa/mở của từng phân hệ và sức khỏe kết nối, tính từ dữ liệu thật.",
    check: () => true,
  },
  M15: {
    kind: "none",
    source: "Sao lưu & khôi phục",
    requirement: "Kết nối kho sao lưu thật và lịch sử kiểm tra mã.",
    detail: "Không hiển thị bản sao lưu hay dung lượng Drive giả.",
    check: () => false,
  },
  M16: {
    kind: "none",
    source: "Hoạch định sản xuất",
    requirement: "Kết nối nhu cầu, BOM và công suất thật.",
    detail: "Không dựng kế hoạch sản xuất khi chưa có dữ liệu.",
    check: () => false,
  },
  M17: {
    kind: "none",
    source: "QA/QC",
    requirement: "Kết nối kết quả kiểm nghiệm và lô thật.",
    detail: "Không hiển thị CCP hay lô giữ mẫu.",
    check: () => false,
  },
  M18: {
    kind: "none",
    source: "Cảm biến chuỗi lạnh",
    requirement: "Kết nối cảm biến nhiệt độ thật.",
    detail: "Không tạo dữ liệu nhiệt độ hay vượt ngưỡng giả.",
    check: () => false,
  },
  M19: {
    kind: "none",
    source: "AI CRM",
    requirement: "Bộ nối CRM thật (RFM, đồng ý tiếp thị, chiến dịch).",
    detail: "Khách hàng Haravan hiển thị trong M02; hồ sơ 360° và chiến dịch chưa có nguồn.",
    check: () => false,
  },
  M20: {
    kind: "none",
    source: "Quản lý chi nhánh",
    requirement: "Kết nối P&L, ca trực và checklist chi nhánh.",
    detail: "Không hiển thị doanh thu hay chỉ tiêu chi nhánh mẫu.",
    check: () => false,
  },
  M21: {
    kind: "none",
    source: "Mua hàng & nhà cung cấp",
    requirement: "Kết nối PO, GRN và hóa đơn thật.",
    detail: "Không dựng công nợ hay báo giá mẫu.",
    check: () => false,
  },
  M22: {
    kind: "none",
    source: "Nhân sự & KPI",
    requirement: "Kết nối hệ thống nhân sự và bằng chứng KPI.",
    detail: "Không hiển thị nhân viên hay KPI mẫu.",
    check: () => false,
  },
  M23: {
    kind: "none",
    source: "Phân tích tiếp thị",
    requirement: "Kết nối chi phí quảng cáo và ghi nhận nguồn.",
    detail: "Không hiển thị ROAS hay chi phí mẫu.",
    check: () => false,
  },
  M24: {
    kind: "none",
    source: "Kho tri thức AI",
    requirement: "Bộ nối tài liệu đã duyệt và chỉ mục RAG thật.",
    detail: "Không hiển thị tài liệu mẫu.",
    check: () => false,
  },
  M25: {
    kind: "none",
    source: "Bộ máy quy trình",
    requirement: "Định nghĩa quy trình đã phát hành và lượt chạy thật.",
    detail: "Không hiển thị quy trình hay lượt chạy mẫu.",
    check: (snapshot) => snapshot.runs > 0,
  },
  M26: {
    kind: "none",
    source: "Trung tâm sự cố",
    requirement: "Sự cố thật do giám sát hoặc con người mở.",
    detail: "Không hiển thị sự cố mẫu.",
    check: (snapshot) => snapshot.incidents > 0,
  },
  M27: {
    kind: "none",
    source: "Trợ lý AI",
    requirement: "Kết nối mô hình và kho dữ liệu thật.",
    detail: "Chưa có runtime AI nên không hiển thị câu trả lời mẫu.",
    check: () => false,
  },
  M28: {
    kind: "haravan",
    source: "Haravan · danh mục sản phẩm",
    requirement: "Token Haravan hợp lệ (quyền đọc products) và ít nhất một SKU đã nạp.",
    detail: "SKU, giá và tồn hiển thị theo dữ liệu Haravan thật của từng cửa hàng.",
    check: (snapshot) => snapshot.haravanConfigured && snapshot.products > 0,
  },
  M29: {
    kind: "local",
    source: "Hồ sơ đề án",
    requirement: "",
    detail: "Tài liệu kiến trúc và lộ trình, không phải dữ liệu nghiệp vụ.",
    check: () => true,
  },
  M30: {
    kind: "local",
    source: "Bảng đặt hàng ngày + Haravan inventory",
    requirement: "",
    detail: "Bảng do người dùng tải lên, đối chiếu với danh mục và kho Haravan; chỉ tạo phiếu nháp, không tự xác nhận tồn kho.",
    check: () => true,
  },
  M31: {
    kind: "local",
    source: "Nhóm Zalo + danh mục Haravan",
    requirement: "",
    detail: "QR/link nhóm do người dùng liên kết, tin nhắn đến từ webhook Zalo Bot/OA hoặc dán tay; phiếu chỉ được tạo nháp và đối chiếu lại với Haravan.",
    check: () => true,
  },
  M32: {
    kind: "local",
    source: "Zalo Bridge cục bộ (zca-js)",
    requirement: "",
    detail: "Hội thoại và tin nhắn lấy từ cầu nối chạy trên máy người dùng; trang web không đăng nhập Zalo và không lưu cookie. Chưa bật cầu nối thì hộp thư để trống, không dựng dữ liệu mẫu.",
    check: () => true,
  },
};

export function buildModuleData(snapshot: DataSnapshot): Record<string, ModuleDataInfo> {
  const out: Record<string, ModuleDataInfo> = {};
  for (const [code, definition] of Object.entries(DEFINITIONS)) {
    out[code] = {
      code,
      kind: definition.kind,
      source: definition.source,
      requirement: definition.requirement,
      detail: definition.detail,
      available: definition.check(snapshot),
    };
  }
  return out;
}

export const lockedModuleCount = (data: Record<string, ModuleDataInfo>) =>
  Object.values(data).filter((item) => !item.available).length;
