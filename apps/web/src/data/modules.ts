import type { Group } from "../lib/types";

export interface ModuleMeta {
  code: string;
  route: string;
  name: string;
  short: string;
  group: Group;
  tagline: string;
  description: string;
  tone: string;
}

export const groups: { id: Group; label: string; desc: string }[] = [
  { id: "exec", label: "Điều hành", desc: "Quyết định, duyệt, AI điều phối" },
  { id: "commerce", label: "Thương mại", desc: "Bán hàng, hội thoại, khách hàng" },
  { id: "ops", label: "Vận hành", desc: "Kho, giao hàng, sản xuất, chất lượng" },
  { id: "admin", label: "Quản trị", desc: "Tài chính, nhân sự, tri thức, quy trình" },
  { id: "system", label: "Hệ thống", desc: "Kết nối, bảo mật, dữ liệu, sự cố" },
];

export const modules: ModuleMeta[] = [
  {
    code: "M01", route: "/dashboard", name: "Tổng quan CEO", short: "Tổng quan", group: "exec",
    tagline: "Phát hiện vấn đề, xem chi tiết tới hồ sơ gốc", description: "Doanh thu, đơn, lợi nhuận, COD, SLA, tự động hóa và sức khỏe hệ thống trên một màn hình.",
    tone: "brand",
  },
  {
    code: "M02", route: "/orders", name: "Haravan & Đơn hàng", short: "Đơn hàng", group: "commerce",
    tagline: "Một đơn — nhiều trục trạng thái", description: "Đồng bộ Haravan, tạo đơn không trùng lặp, dòng thời gian, đối soát và xử lý ngoại lệ đơn hàng.",
    tone: "brand",
  },
  {
    code: "M03", route: "/night-sales", name: "AI bán hàng hội thoại · Ca đêm", short: "Hội thoại bán hàng AI", group: "commerce",
    tagline: "AI chốt đơn 23:00–06:00, bàn giao 06:00", description: "Hộp thư ca đêm, tra cứu tri thức, giỏ nháp, xác nhận đơn, tiếp quản và chuyển cấp.",
    tone: "violet",
  },
  {
    code: "M04", route: "/sales-monitor", name: "Giám sát hội thoại bán hàng", short: "Giám sát hội thoại", group: "commerce",
    tagline: "SLA 3 / 5 / 10 / 15 phút, không phạt oan", description: "Giám sát hộp thư trực tiếp, ca trực, đồng hồ SLA, bỏ sót hội thoại, hiệu suất và bằng chứng.",
    tone: "violet",
  },
  {
    code: "M05", route: "/website", name: "Thương mại website", short: "Website", group: "commerce",
    tagline: "Phễu, giỏ bỏ quên, sức khỏe thanh toán", description: "Đơn web, giỏ bỏ quên có đồng ý, thanh toán lỗi và sức khỏe thanh toán.",
    tone: "info",
  },
  {
    code: "M06", route: "/shipping", name: "Cổng vận chuyển", short: "Vận chuyển", group: "ops",
    tagline: "Tạo vận đơn một lần, theo dõi 15 phút", description: "Báo giá, điều phối chuỗi lạnh, theo dõi, giao lại, hoàn hàng và báo cáo Telegram.",
    tone: "info",
  },
  {
    code: "M07", route: "/notifications", name: "Trung tâm thông báo", short: "Thông báo", group: "system",
    tagline: "Hộp thư là bản chính, kênh ngoài là dự phòng", description: "Định tuyến theo mức độ, mẫu tin, ánh xạ nhân viên, nhật ký gửi và sức khỏe kênh.",
    tone: "warn",
  },
  {
    code: "M08", route: "/inventory", name: "Kho thông minh & FEFO", short: "Kho", group: "ops",
    tagline: "Sổ cái bất biến, FEFO, không bán quá tồn", description: "Tồn theo lô/HSD, giữ hàng, soạn hàng, kiểm kê, cách ly và dự báo.",
    tone: "ok",
  },
  {
    code: "M09", route: "/finance", name: "Tài chính & Đối soát", short: "Tài chính", group: "admin",
    tagline: "Doanh thu ≠ tiền đã về", description: "Doanh thu thật từ hai kênh Haravan: tách thương hiệu, thanh toán, COD, công nợ, phiếu thu – phiếu chi, gợi ý cột thông minh và xuất báo cáo có logo công ty.",
    tone: "ok",
  },
  {
    code: "M10", route: "/iam", name: "Quản trị danh tính · Tài khoản", short: "Tài khoản", group: "system",
    tagline: "Quyền tối thiểu, MFA, phạm vi dòng", description: "Tài khoản, vai trò, quyền theo chi nhánh, tài khoản dịch vụ, phiên và nhật ký.",
    tone: "slate",
  },
  {
    code: "M11", route: "/integrations", name: "Trung tâm kết nối", short: "Kết nối", group: "system",
    tagline: "Kết nối thật, webhook, SSE và sức khỏe dữ liệu", description: "Bộ nối, mã truy cập, phạm vi, webhook, đồng bộ, giới hạn tần suất, sức khỏe và phát lại.",
    tone: "slate",
  },
  {
    code: "M12", route: "/ai", name: "Trung tâm điều hành AI", short: "Trung tâm AI", group: "exec",
    tagline: "Danh mục tác nhân, ngân sách, công tắc dừng", description: "Hàng đợi nhiệm vụ, danh sách công cụ được phép, phiên bản lời nhắc, chi phí, đánh giá và dừng khẩn cấp.",
    tone: "violet",
  },
  {
    code: "M13", route: "/approvals", name: "Trung tâm xét duyệt", short: "Xét duyệt", group: "exec",
    tagline: "Duyệt xong tự chạy tiếp, không nút thứ hai", description: "Hàng chờ theo quyền, bằng chứng, nhiều cấp, SLA, dòng thời gian và nhật ký.",
    tone: "brand",
  },
  {
    code: "M14", route: "/maintenance", name: "Bảo trì & Giám sát", short: "Bảo trì", group: "system",
    tagline: "Bảo trì từng phân hệ, không mất đơn", description: "Danh mục phân hệ, sơ đồ phụ thuộc, xả hàng đợi, chỉ đọc, sức khỏe, phát hành và hàng đợi.",
    tone: "warn",
  },
  {
    code: "M15", route: "/data", name: "Trung tâm dữ liệu · Sao lưu", short: "Dữ liệu", group: "system",
    tagline: "Chỉ xác minh khi đã đọc lại mã kiểm tra", description: "Danh mục sao lưu, Google Drive, diễn tập khôi phục, thời gian lưu và chất lượng dữ liệu.",
    tone: "info",
  },
  {
    code: "M16", route: "/production", name: "Hoạch định sản xuất AI", short: "Sản xuất", group: "ops",
    tagline: "Dự báo → nhu cầu ròng → BOM → lệnh", description: "Kế hoạch theo vị/chi nhánh, công suất, nguyên liệu, mẻ, hiệu suất và QA.",
    tone: "warn",
  },
  {
    code: "M17", route: "/quality", name: "Trung tâm kiểm soát chất lượng", short: "QA/QC", group: "ops",
    tagline: "Không kiểm tra = giữ lại, QA không tự cho lưu hành", description: "CCP, kiểm nghiệm, lô, NCR/CAPA, truy xuất, thu hồi và hồ sơ.",
    tone: "ok",
  },
  {
    code: "M18", route: "/cold-chain", name: "Giám sát chuỗi lạnh", short: "Chuỗi lạnh", group: "ops",
    tagline: "Phân biệt mất tín hiệu và vượt ngưỡng", description: "Cảm biến, khu vực, dữ liệu đo, vượt ngưỡng, khóa lô, hiệu chuẩn và báo cáo.",
    tone: "info",
  },
  {
    code: "M19", route: "/crm", name: "AI CRM & Hiểu biết khách hàng", short: "CRM", group: "commerce",
    tagline: "Đồng ý trước, cá nhân hóa sau", description: "Hồ sơ 360°, RFM, yêu cầu, sổ đồng ý, chiến dịch chăm sóc.",
    tone: "brand",
  },
  {
    code: "M20", route: "/branches", name: "Quản lý chi nhánh", short: "Chi nhánh", group: "ops",
    tagline: "Mỗi chi nhánh một P&L, một ca trực", description: "Hồ sơ chi nhánh, ca, checklist, chỉ tiêu, đối soát và xếp hạng.",
    tone: "violet",
  },
  {
    code: "M21", route: "/procurement", name: "Nhà cung cấp & Mua hàng", short: "Mua hàng", group: "ops",
    tagline: "PO–GRN–hóa đơn, không tự thanh toán", description: "Nhà cung cấp, báo giá, PR/PO, nhận hàng, QA, đối chiếu 3 chiều và công nợ.",
    tone: "warn",
  },
  {
    code: "M22", route: "/hr", name: "Nhân sự & Tích hợp KPI", short: "Nhân sự", group: "admin",
    tagline: "Bằng chứng trước, kết luận sau", description: "Ánh xạ nhân viên, ca, KPI, phiếu vi phạm, giải trình và tích hợp nhân sự.",
    tone: "info",
  },
  {
    code: "M23", route: "/marketing", name: "Phân tích tiếp thị", short: "Tiếp thị", group: "admin",
    tagline: "ROAS nền tảng ≠ ROAS nội bộ", description: "Chi phí, ghi nhận nguồn, CAC, nội dung sáng tạo, đề xuất ngân sách và chỉ đọc trước.",
    tone: "brand",
  },
  {
    code: "M24", route: "/knowledge", name: "Kho tri thức AI", short: "Tri thức", group: "admin",
    tagline: "Chỉ phiên bản hiệu lực mới được AI dùng", description: "Thực đơn, SOP, FAQ, phiên bản, duyệt, RAG, trích dẫn và phản hồi.",
    tone: "ok",
  },
  {
    code: "M25", route: "/workflows", name: "Trình dựng quy trình", short: "Quy trình", group: "admin",
    tagline: "Không cần mã trong danh sách cho phép, có phiên bản & chạy thử", description: "Bảng vẽ trực quan, kích hoạt, nút, phát hành, giám sát và hoàn tác.",
    tone: "violet",
  },
  {
    code: "M26", route: "/incidents", name: "Trung tâm rủi ro & sự cố", short: "Sự cố", group: "system",
    tagline: "Một sự cố, một người phụ trách, một dòng thời gian", description: "Hộp thư sự cố, mức độ, SLA, sổ tay xử lý, CAPA, tổng kết và báo cáo.",
    tone: "danger",
  },
  {
    code: "M27", route: "/copilot", name: "Trí tuệ kinh doanh AI", short: "Trợ lý AI", group: "exec",
    tagline: "Hỏi bằng tiếng Việt, trả lời có nguồn", description: "Truy vấn ngôn ngữ tự nhiên, biểu đồ, so sánh kỳ, dự báo và đề xuất hành động.",
    tone: "violet",
  },
  {
    code: "M28", route: "/products", name: "Quản lý sản phẩm", short: "Sản phẩm", group: "commerce",
    tagline: "Hai thương hiệu, một danh mục chuẩn", description: "SKU, phiên bản, giá bán/giá vốn, khuyến mãi, trạng thái kinh doanh, hiệu quả và lịch sử đổi giá.",
    tone: "brand",
  },
  {
    code: "M29", route: "/de-an", name: "Đề án Trung tâm điều hành", short: "Đề án", group: "exec",
    tagline: "12 phân hệ · kiến trúc · kiểm soát rủi ro", description: "Bản đề án 1.0: mục tiêu, 12 phân hệ nghiệp vụ, kiến trúc tích hợp, lộ trình 5 giai đoạn và ma trận kiểm soát trước triển khai.",
    tone: "slate",
  },
  {
    code: "M30", route: "/stock-transfer", name: "Nhập & điều chuyển tự động", short: "Nhập – điều chuyển", group: "ops",
    tagline: "Đọc bảng → ánh xạ → kiểm tra → lưu nháp", description: "Nhập bảng đặt hàng ngày, tự ánh xạ sản phẩm theo chi nhánh, đối chiếu số lượng và tạo phiếu nháp Haravan — không tự xác nhận tồn kho.",
    tone: "ok",
  },
  {
    code: "M31", route: "/zalo-transfer", name: "Zalo QR · Nhập & điều chuyển", short: "Zalo QR", group: "ops",
    tagline: "Quét QR nhóm → đọc tin → tự tạo phiếu nháp", description: "Liên kết nhóm Zalo với chi nhánh bằng QR, đọc tin nhắn đặt hàng, tự ánh xạ Haravan, kiểm tra và tạo phiếu nhập/điều chuyển nháp khi đạt đủ điều kiện.",
    tone: "violet",
  },
  {
    code: "M32", route: "/zalo-hub", name: "Quản lý Tổng hợp Zalo", short: "Zalo tổng hợp", group: "commerce",
    tagline: "Một hộp thư cho mọi tài khoản Zalo cá nhân", description: "Gộp toàn bộ tài khoản Zalo cá nhân vào một hộp thư duy nhất, phân quyền Admin → Quản lý kênh → Nhân viên chat, phân công hội thoại và xếp ca làm; khung chat giữ đúng bố cục Zalo.",
    tone: "info",
  },
];

export const moduleByCode = Object.fromEntries(modules.map((m) => [m.code, m])) as Record<string, ModuleMeta>;
export const moduleByRoute = Object.fromEntries(modules.map((m) => [m.route, m])) as Record<string, ModuleMeta>;
