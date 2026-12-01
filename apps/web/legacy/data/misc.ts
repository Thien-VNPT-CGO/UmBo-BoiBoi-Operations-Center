import type { ChartPoint } from "../lib/types";
import { minutesAgo, hoursAgo, hoursAhead, daysAgo, daysAhead } from "../lib/utils";

export const websiteFunnel = [
  { label: "Lượt truy cập", value: 18_420, pct: 100, note: "so với hôm qua +6.2%" },
  { label: "Xem sản phẩm", value: 9_840, pct: 53.4, note: "trang sữa hạt dẫn đầu" },
  { label: "Thêm vào giỏ", value: 3_260, pct: 17.7, note: "tỷ lệ giỏ 33.1%" },
  { label: "Bắt đầu thanh toán", value: 1_482, pct: 8.0, note: "rời thanh toán 18%" },
  { label: "Đơn hoàn tất", value: 984, pct: 5.34, note: "AOV 486.000₫" },
];

export const websiteHealth = [
  { label: "API thanh toán", value: "200 OK", tone: "ok", detail: "p95 320ms · 10 phút gần nhất" },
  { label: "Tồn kho hiển thị", value: "Đồng bộ", tone: "ok", detail: "cập nhật 2 phút trước" },
  { label: "Tỷ lệ lỗi thanh toán", value: "1.2%", tone: "warn", detail: "3/248 giao dịch lỗi" },
  { label: "Giỏ bỏ quên", value: "412", tone: "info", detail: "24h · giá trị 96.4tr" },
];

export const abandonedCarts = [
  { id: "CART-8891", customer: "Nguyễn Phương Thảo", value: 486_000, at: minutesAgo(42), consent: true, status: "Đã nhắc 1 lần", source: "Meta" },
  { id: "CART-8890", customer: "Vũ Đức Anh", value: 214_000, at: hoursAgo(2), consent: true, status: "Chưa nhắc", source: "Google" },
  { id: "CART-8889", customer: "Lý Gia Bảo", value: 168_000, at: hoursAgo(4), consent: false, status: "Bỏ qua (từ chối nhận)", source: "Trực tiếp" },
  { id: "CART-8888", customer: "Đặng Thu Hương", value: 96_000, at: hoursAgo(5), consent: true, status: "Đã nhắc 2 lần", source: "Meta" },
  { id: "CART-8887", customer: "Trần Bảo Ngọc", value: 648_000, at: hoursAgo(7), consent: true, status: "Chưa nhắc", source: "Zalo" },
  { id: "CART-8886", customer: "Phan Thanh Tùng", value: 258_000, at: hoursAgo(9), consent: false, status: "Bỏ qua (từ chối nhận)", source: "Trực tiếp" },
];

export const adSeries: ChartPoint[] = [
  { label: "13/11", value: 6_200_000, value2: 18_400_000 },
  { label: "14/11", value: 6_800_000, value2: 21_100_000 },
  { label: "15/11", value: 7_100_000, value2: 22_600_000 },
  { label: "16/11", value: 6_400_000, value2: 19_800_000 },
  { label: "17/11", value: 5_900_000, value2: 17_200_000 },
  { label: "18/11", value: 7_800_000, value2: 26_400_000 },
  { label: "19/11", value: 8_200_000, value2: 28_900_000 },
  { label: "20/11", value: 7_600_000, value2: 24_100_000 },
  { label: "21/11", value: 8_900_000, value2: 29_600_000 },
  { label: "22/11", value: 9_400_000, value2: 31_800_000 },
  { label: "23/11", value: 8_100_000, value2: 25_200_000 },
  { label: "24/11", value: 7_300_000, value2: 22_000_000 },
  { label: "25/11", value: 8_600_000, value2: 27_400_000 },
  { label: "26/11", value: 9_100_000, value2: 30_100_000 },
];

export const crmSegments = [
  { name: "VIP / Trung thành", customers: 482, revenue: 1_842_000_000, share: 38.4, color: "var(--brand)", recency: "≤ 14 ngày", note: "RFM 555 · ưu tiên chăm sóc" },
  { name: "Trung thành", customers: 1_104, revenue: 1_268_000_000, share: 26.4, color: "var(--violet)", recency: "15–30 ngày", note: "Tần suất 2.4 đơn/tháng" },
  { name: "Tiềm năng", customers: 1_486, revenue: 892_000_000, share: 18.6, color: "var(--info)", recency: "31–60 ngày", note: "Có thể upsell combo" },
  { name: "Ngủ đông", customers: 2_210, revenue: 564_000_000, share: 11.8, color: "var(--warn)", recency: "61–120 ngày", note: "Cần kéo khách quay lại có đồng ý" },
  { name: "Rời bỏ", customers: 1_840, revenue: 231_000_000, share: 4.8, color: "var(--slate)", recency: "> 120 ngày", note: "Không gửi nếu từ chối nhận" },
];

export const consentStats = { total: 7_122, marketing: 5_908, optOut: 612, unknown: 602, updatedToday: 34 };

export const dataChecks = [
  { id: "DQ-01", name: "Đơn thiếu external ID", value: "3 / 424", status: "WARN", owner: "Đơn hàng", detail: "3 đơn nháp AI chưa tạo trên Haravan" },
  { id: "DQ-02", name: "Sổ cái tồn kho không cân", value: "0", status: "OK", owner: "Kho", detail: "Tổng biến động khớp số dư mô hình đọc" },
  { id: "DQ-03", name: "Khách trùng số điện thoại", value: "12 cặp", status: "WARN", owner: "CRM", detail: "Chờ người có quyền xác nhận gộp" },
  { id: "DQ-04", name: "Lô thiếu chứng từ QA", value: "2", status: "WARN", owner: "QA", detail: "LOT-2611-110, LOT-2611-114 đang giữ QA" },
  { id: "DQ-05", name: "Sao lưu chưa xác minh", value: "1", status: "WARN", owner: "Dữ liệu", detail: "BKP-261126-1245 mã kiểm tra lỗi" },
  { id: "DQ-06", name: "Quy trình kẹt > 24h", value: "0", status: "OK", owner: "Quy trình", detail: "4 lượt chạy đang chờ duyệt/nhiệm vụ thủ công" },
  { id: "DQ-07", name: "PII trong nhật ký", value: "0 phát hiện", status: "OK", owner: "Bảo mật", detail: "Quét 120k dòng nhật ký 24h" },
  { id: "DQ-08", name: "Đồng bộ tồn Haravan", value: "Lệch 2 SKU", status: "WARN", owner: "Kho", detail: "Chờ chuyển đổi chính sách trường inventory_available" },
];

export const routingRules = [
  { id: "RR-01", when: "P0 · mọi phân hệ", to: "Quản lý QA + Quản lý vận hành + Tổng giám đốc", channels: ["Inbox", "Telegram", "Zalo"], delay: "Ngay lập tức", escalate: "5 phút → gọi điện" },
  { id: "RR-02", when: "P1 · Vận chuyển", to: "Nhóm vận hành · quản lý chi nhánh", channels: ["Inbox", "Telegram"], delay: "Ngay", escalate: "10 phút → Quản lý vận hành" },
  { id: "RR-03", when: "P1 · SLA hội thoại", to: "Người phụ trách → nhóm CSKH → quản lý", channels: ["Inbox", "Zalo", "Telegram"], delay: "3 / 5 / 10 phút", escalate: "15 phút → phân công lại" },
  { id: "RR-04", when: "P2 · Tài chính", to: "Kế toán + Vận hành", channels: ["Inbox", "Email"], delay: "Gộp 15 phút", escalate: "2 giờ → CEO" },
  { id: "RR-05", when: "P2 · Sao lưu/Hệ thống", to: "Kỹ sư hệ thống trực", channels: ["Inbox", "Telegram"], delay: "Ngay", escalate: "30 phút → P1" },
  { id: "RR-06", when: "P3 · Tổng hợp", to: "Người phụ trách phân hệ", channels: ["Inbox"], delay: "Tổng hợp 18:00", escalate: "Không" },
];

export const notifTemplates = [
  { id: "TPL-01", name: "Chuyển cấp hội thoại bỏ sót", trigger: "chat.sla_breached", channels: ["Inbox", "Zalo", "Telegram"], version: 4, status: "PUBLISHED" },
  { id: "TPL-02", name: "Giao thất bại", trigger: "shipment.status_changed:FAILED", channels: ["Inbox", "Telegram"], version: 3, status: "PUBLISHED" },
  { id: "TPL-03", name: "Yêu cầu duyệt", trigger: "approval.requested", channels: ["Inbox", "Telegram", "Email"], version: 6, status: "PUBLISHED" },
  { id: "TPL-04", name: "Vượt ngưỡng chuỗi lạnh", trigger: "coldchain.excursion", channels: ["Inbox", "Telegram", "Zalo"], version: 2, status: "PUBLISHED" },
  { id: "TPL-05", name: "Sao lưu thất bại", trigger: "backup.failed", channels: ["Inbox", "Email"], version: 2, status: "PUBLISHED" },
];

export const deliveryLog = [
  { id: "MSG-9912", at: minutesAgo(3), channel: "Telegram", to: "Nhóm Vận hành HN", title: "Đơn ca đêm mới · KH-1301", status: "DELIVERED", providerId: "tg-88412", latency: 210 },
  { id: "MSG-9911", at: minutesAgo(12), channel: "Zalo OA", to: "Nguyễn Thu Hà", title: "Yêu cầu duyệt AP-2611-001", status: "FAILED", providerId: "—", latency: 0 },
  { id: "MSG-9910", at: minutesAgo(14), channel: "Inbox", to: "Nguyễn Thu Hà", title: "Yêu cầu duyệt AP-2611-001 (dự phòng)", status: "DELIVERED", providerId: "inbox-9910", latency: 12 },
  { id: "MSG-9909", at: minutesAgo(26), channel: "Telegram", to: "Nhóm QA + Vận hành", title: "P0 · Nhiệt độ SG01 vượt ngưỡng", status: "DELIVERED", providerId: "tg-88390", latency: 180 },
  { id: "MSG-9908", at: minutesAgo(58), channel: "Inbox", to: "Trần Quốc Việt", title: "GHN API suy giảm", status: "DELIVERED", providerId: "inbox-9908", latency: 8 },
  { id: "MSG-9907", at: hoursAgo(1), channel: "Email", to: "ops@umbomilk.vn", title: "Báo cáo vận chuyển 15 phút", status: "DELIVERED", providerId: "em-77120", latency: 1_400 },
  { id: "MSG-9906", at: hoursAgo(2), channel: "Zalo OA", to: "Nhóm CSKH SG", title: "7 hội thoại vượt SLA", status: "DEGRADED", providerId: "zl-44120", latency: 8_900 },
  { id: "MSG-9905", at: hoursAgo(3), channel: "Telegram", to: "Nhóm QA", title: "Lô LOT-2611-112 bị khóa", status: "DELIVERED", providerId: "tg-88210", latency: 190 },
  { id: "MSG-9904", at: hoursAgo(5), channel: "Inbox", to: "Đặng Thùy Dương", title: "Chênh lệch COD 12.4tr", status: "DELIVERED", providerId: "inbox-9904", latency: 6 },
  { id: "MSG-9903", at: hoursAgo(9), channel: "Email", to: "dev@umbomilk.vn", title: "Sao lưu mã kiểm tra lỗi", status: "DELIVERED", providerId: "em-77088", latency: 1_100 },
];

export const maintenanceSchedule = [
  { id: "MT-01", module: "M08 · Kho", window: "Tối nay 23:00–23:30", scope: "Chỉ đọc", reason: "Migration bảng reservations", approver: "Nguyễn Thu Hà", status: "SCHEDULED" },
  { id: "MT-02", module: "M11 · Kết nối", window: "Chủ nhật 02:00–02:45", scope: "Chỉ đọc", reason: "Xoay vòng khóa GHN + nâng bộ nối", approver: "Trần Quốc Việt", status: "SCHEDULED" },
  { id: "MT-03", module: "M15 · Dữ liệu", window: "Thứ 3 01:00–03:00", scope: "Bảo trì", reason: "Diễn tập khôi phục định kỳ", approver: "Lê Hoàng Nam", status: "PENDING" },
  { id: "MT-04", module: "M14 · Hệ thống", window: "Thứ 6 22:00–22:20", scope: "Chỉ đọc", reason: "Triển khai bản 1.0.3", approver: "Trần Quốc Việt", status: "DRAFT" },
];

export const moduleDependencies = [
  { from: "M02 · Đơn hàng", to: "M08 · Kho", impact: "Cao", note: "Không xác nhận tồn mới khi kho chỉ đọc" },
  { from: "M06 · Vận chuyển", to: "M02 · Đơn hàng", impact: "Cao", note: "Vận đơn cần đơn ở trạng thái sẵn sàng giao" },
  { from: "M09 · Tài chính", to: "M06 · Vận chuyển", impact: "Trung bình", note: "COD chỉ ghi nhận khi đơn vị vận chuyển xác nhận" },
  { from: "M17 · QA", to: "M08 · Kho", impact: "Cao", note: "Chỉ xuất lô lô qua QA" },
  { from: "M18 · Chuỗi lạnh", to: "M17 · QA", impact: "Cao", note: "Vượt ngưỡng mở giữ và chờ QA" },
  { from: "M16 · Sản xuất", to: "M21 · Mua hàng", impact: "Trung bình", note: "Thiếu nguyên liệu → đề xuất mua" },
  { from: "M07 · Thông báo", to: "M13 · Duyệt", impact: "Cao", note: "Dự phòng hộp thư nếu Zalo/Telegram lỗi" },
  { from: "M12 · AI", to: "M13 · Duyệt", impact: "Cao", note: "Hành động L3 bắt buộc duyệt" },
];

export const hrKpis = [
  { employee: "Trần Minh Anh", role: "Nhân viên hội thoại", chats: 48, firstResponse: 26, slaMiss: 3, conversion: 38.2, kpi: 92.1, delta: 1.4 },
  { employee: "Nguyễn Bảo Châu", role: "Nhân viên hội thoại", chats: 54, firstResponse: 22, slaMiss: 1, conversion: 41.6, kpi: 93.8, delta: 2.1 },
  { employee: "Hoàng Anh Tuấn", role: "Nhân viên hội thoại", chats: 61, firstResponse: 48, slaMiss: 7, conversion: 29.4, kpi: 85.3, delta: -3.2 },
  { employee: "Trịnh Khánh Linh", role: "Nhân viên hội thoại", chats: 43, firstResponse: 31, slaMiss: 2, conversion: 35.8, kpi: 90.6, delta: 0.4 },
  { employee: "Lê Quốc Bảo", role: "Nhân viên kho", chats: 0, firstResponse: 0, slaMiss: 1, conversion: 0, kpi: 88.7, delta: -1.1 },
  { employee: "Phạm Ngọc Lan", role: "QA/QC", chats: 0, firstResponse: 0, slaMiss: 0, conversion: 0, kpi: 97.8, delta: 0.8 },
];

export const shiftChecklist = [
  { label: "Vệ sinh khu soạn hàng & tủ mát", done: true, owner: "Lê Quốc Bảo", at: "06:12" },
  { label: "Kiểm tra nhiệt độ 4 tủ & 2 kho", done: true, owner: "Phạm Ngọc Lan", at: "06:20" },
  { label: "Đối chiếu tồn đầu ca 7 SKU", done: true, owner: "Lê Quốc Bảo", at: "06:35" },
  { label: "Kiểm quỹ tiền mặt 5.000.000₫", done: false, owner: "Nguyễn Thu Hà", at: "—" },
  { label: "Xác nhận danh sách đơn giao lạnh", done: false, owner: "Đỗ Minh Khoa", at: "—" },
];

export const roles = [
  { name: "Quản trị hệ thống", users: 1, perms: 42, scope: "Toàn hệ thống", sensitive: true, note: "Không dùng chung tài khoản; MFA bắt buộc" },
  { name: "Tổng giám đốc", users: 1, perms: 38, scope: "Toàn hệ thống", sensitive: true, note: "Xem tài chính, duyệt L3 theo hạn mức" },
  { name: "Quản lý vận hành", users: 2, perms: 31, scope: "Nhiều chi nhánh", sensitive: true, note: "Không tự duyệt hồ sơ do mình tạo" },
  { name: "Quản lý chi nhánh", users: 4, perms: 22, scope: "Chi nhánh được gán", sensitive: false, note: "Phạm vi dòng theo branch_id" },
  { name: "Kế toán", users: 3, perms: 18, scope: "Hai chi nhánh", sensitive: true, note: "Người tạo – người duyệt với hoàn tiền" },
  { name: "Nhân viên hội thoại", users: 8, perms: 9, scope: "Hội thoại được gán", sensitive: false, note: "Không xem tài chính/QA" },
  { name: "Nhân viên kho", users: 6, perms: 12, scope: "Kho được gán", sensitive: false, note: "Không sửa sổ cái trực tiếp" },
  { name: "QA/QC", users: 3, perms: 16, scope: "Lô & QA", sensitive: true, note: "Không tự xuất lô nếu thiếu kiểm thử" },
  { name: "Kỹ sư hệ thống", users: 2, perms: 14, scope: "Hệ thống (không PII)", sensitive: false, note: "Không đọc PII/tài chính mặc định" },
  { name: "Dịch vụ AI", users: 12, perms: 6, scope: "Danh sách công cụ hẹp", sensitive: false, note: "Luân chuyển + hạn mức theo tác nhân" },
];

export const permissionMatrix = [
  { resource: "Đơn hàng", view: "Bán hàng, Vận hành, Kế toán", create: "Bán hàng, Vận hành", update: "Bán hàng, Vận hành", approve: "Quản lý vận hành", export: "CEO, Kế toán" },
  { resource: "Tồn kho & lô", view: "Kho, QA, Vận hành", create: "Kho", update: "Kho (biến động)", approve: "Vận hành + QA", export: "Vận hành, QA" },
  { resource: "Hoàn tiền", view: "Kế toán, CEO", create: "Kế toán", update: "—", approve: "Tổng giám đốc/Vận hành (khác người tạo)", export: "Tổng giám đốc" },
  { resource: "Nhân sự/KPI", view: "Nhân sự, Quản lý", create: "Nhân sự", update: "Nhân sự", approve: "Nhân sự + Quản lý", export: "Nhân sự" },
  { resource: "Cấu hình hệ thống", view: "Kỹ sư hệ thống, Quản trị", create: "Kỹ sư hệ thống", update: "Kỹ sư hệ thống", approve: "Người phụ trách + Kỹ sư hệ thống", export: "Kỹ sư hệ thống" },
];

export const copilotQuestions = [
  "COD chưa nhận theo đối tác là bao nhiêu?",
  "Chi nhánh nào hao hụt cao theo tỷ lệ doanh thu?",
  "Mai nên sản xuất bao nhiêu chai từng vị?",
  "Vì sao doanh thu giảm so với cùng thứ tuần trước?",
  "Vị nào bán tốt nhưng biên gộp thấp?",
];

export const qualityNcrs = [
  { id: "NCR-2611-006", lot: "LOT-2611-112", issue: "Coliform vượt ngưỡng", severity: "P0", status: "INVESTIGATING", capa: "Truy nguyên liệu · tái kiểm", owner: "Phạm Ngọc Lan", due: hoursAhead(6) },
  { id: "NCR-2611-005", lot: "LOT-2611-111", issue: "Nắp chai lệch (2/240)", severity: "P2", status: "CAPA_PENDING", capa: "Hiệu chỉnh máy siết nắp", owner: "Lý Thanh Hùng", due: daysAhead(2) },
  { id: "NCR-2611-004", lot: "LOT-2611-104", issue: "Nhiệt độ CCP 82.4°C (<85°C)", severity: "P1", status: "VERIFICATION", capa: "Tái kiểm 100% lô", owner: "Phạm Ngọc Lan", due: hoursAhead(18) },
  { id: "NCR-2611-003", lot: "LOT-2611-098", issue: "Nhãn in sai HSD", severity: "P2", status: "CLOSED", capa: "Kiểm tra file in 2 lớp", owner: "Lê Quốc Bảo", due: daysAgo(2) },
];

export const productionForecast: ChartPoint[] = [
  { label: "20/11", value: 3_820, value2: 3_760 },
  { label: "21/11", value: 4_010, value2: 4_050 },
  { label: "22/11", value: 4_260, value2: 4_180 },
  { label: "23/11", value: 3_940, value2: 4_020 },
  { label: "24/11", value: 3_880, value2: 3_840 },
  { label: "25/11", value: 4_120, value2: 4_060 },
  { label: "26/11", value: 4_280, value2: 4_140 },
  { label: "27/11", value: 4_050, value2: 4_200 },
];

export const financeCashflow: ChartPoint[] = [
  { label: "T2", value: 118_000_000, value2: 92_000_000 },
  { label: "T3", value: 124_000_000, value2: 96_000_000 },
  { label: "T4", value: 131_000_000, value2: 101_000_000 },
  { label: "T5", value: 127_000_000, value2: 98_000_000 },
  { label: "T6", value: 142_000_000, value2: 108_000_000 },
  { label: "T7", value: 156_000_000, value2: 119_000_000 },
  { label: "CN", value: 149_000_000, value2: 112_000_000 },
];

export const adAccounts = [
  { platform: "Meta", account: "UMB-VN-01", status: "SANDBOX", currency: "VND", window: "7 ngày nhấp / 1 ngày xem" },
  { platform: "Google", account: "UMB-GG-01", status: "MOCK", currency: "VND", window: "30 ngày nhấp" },
  { platform: "TikTok", account: "UMB-TT-01", status: "UNVERIFIED", currency: "VND", window: "7 ngày nhấp" },
];

export const savedCopilot = [
  { q: "Doanh thu hôm nay vs cùng kỳ", at: hoursAgo(2) },
  { q: "COD chưa nhận theo đối tác", at: hoursAgo(5) },
  { q: "Tồn cận hạn 30 ngày", at: daysAgo(1) },
];

export const websiteCampaigns = [
  { name: "Combo 6 chai", type: "Khuyến mãi", status: "RUNNING", conversion: 6.8, note: "Tăng 1.4 điểm so với tuần trước" },
  { name: "Miễn phí giao 500k", type: "Vận chuyển", status: "RUNNING", conversion: 4.2, note: "AOV +18%" },
  { name: "Sữa hạt mới", type: "Ra mắt", status: "SCHEDULED", conversion: 0, note: "Bắt đầu 28/11" },
];

export const coldChainHistory = [
  { hour: "06:00", hn: 3.1, sg: 3.0, dn: 3.5, ct: 4.0 },
  { hour: "08:00", hn: 3.3, sg: 3.1, dn: 3.6, ct: 4.1 },
  { hour: "10:00", hn: 3.2, sg: 3.2, dn: 3.5, ct: 4.0 },
  { hour: "12:00", hn: 3.4, sg: 6.2, dn: 3.7, ct: 4.2 },
  { hour: "14:00", hn: 3.2, sg: 9.8, dn: 3.6, ct: 4.1 },
  { hour: "16:00", hn: 3.1, sg: 9.1, dn: 3.5, ct: 4.0 },
  { hour: "18:00", hn: 3.3, sg: 5.8, dn: 3.6, ct: 4.2 },
];

export const shiftRows = [
  { branch: "HN01", shift: "Ca sáng", status: "OPEN", openAt: "06:02", closeAt: "—", staff: 8, cash: 5_000_000, note: "Thiếu xác nhận kiểm quỹ" },
  { branch: "SG01", shift: "Ca sáng", status: "OPEN", openAt: "06:18", closeAt: "—", staff: 11, cash: 8_000_000, note: "Đủ checklist" },
  { branch: "DN01", shift: "Ca sáng", status: "OPEN", openAt: "06:30", closeAt: "—", staff: 6, cash: 4_000_000, note: "Đủ checklist" },
  { branch: "CT01", shift: "Ca tối", status: "CLOSING", openAt: "13:00", closeAt: "21:00", staff: 5, cash: 3_000_000, note: "Đang đối soát" },
];
