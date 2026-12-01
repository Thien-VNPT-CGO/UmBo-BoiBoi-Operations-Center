import type { Severity } from "../lib/types";
import { branches, products, lots, revenueByBranch, revenue30, topProducts, shipments, orders } from "./base";
import { integrations, conversations } from "./opsA";
import { backups, productionPlans, productionBatches, users, suppliers, purchaseOrders, campaigns, knowledgeDocs, financeTxns, recoCases, sensors, excursions, tickets, violations } from "./opsB";
import { websiteFunnel, websiteHealth, abandonedCarts, adSeries, crmSegments, adAccounts, financeCashflow, productionForecast, websiteCampaigns, shiftRows, roles, qualityNcrs, hrKpis } from "./misc";
import { incidents as _inc } from "./incidents";
import { minutesAgo, hoursAgo, daysAgo } from "../lib/utils";

export interface Kpi {
  label: string; value: string; sub?: string; delta?: string; deltaTone?: "ok" | "danger" | "muted";
}
export interface Col {
  key: string; label: string;
  kind?: "text" | "money" | "num" | "date" | "status" | "severity" | "progress" | "tag" | "masked" | "bool";
  subKey?: string; width?: string; align?: "right" | "left";
}
export interface Series { label: string; tone?: string; points: { label: string; value: number; value2?: number }[] }
export interface ChartSpec {
  title: string; subtitle: string;
  kind: "area" | "bar" | "donut";
  series: Series[]; format?: "money" | "num" | "pct";
  centerLabel?: string; centerValue?: string;
}
export interface Insight { title: string; body: string; severity: Severity; route?: string; action?: string }
export interface Task { name: string; agent: string; status: string; detail: string; cost?: string }
export interface Report { name: string; schedule: string; format: string; last: string; status: string }
export interface LogRow { time: string; actor: string; action: string; result: string }
export interface HelpItem { title: string; steps: string[] }
export interface ModuleContent {
  code: string;
  kpis: Kpi[];
  charts: ChartSpec[];
  tableTitle: string;
  tableSubtitle: string;
  columns: Col[];
  rows: any[];
  searchKeys: string[];
  filters?: { key: string; label: string; options: string[] }[];
  insights: Insight[];
  tasks: Task[];
  configs: { label: string; value: string; hint?: string }[];
  reports: Report[];
  logs: LogRow[];
  help: HelpItem[];
  extra?: "website" | "finance" | "iam" | "integrations" | "production" | "quality" | "coldchain" | "crm" | "branches" | "procurement" | "hr" | "marketing" | "knowledge" | "incidents";
}

const days = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export const contentA: Record<string, ModuleContent> = {
  M05: {
    code: "M05",
    kpis: [
      { label: "Lượt truy cập 24h", value: "18.420", delta: "+6,2%", deltaTone: "ok" },
      { label: "Tỷ lệ chuyển đổi", value: "5,34%", delta: "+0,4 điểm", deltaTone: "ok" },
      { label: "Giỏ bỏ quên", value: "412", sub: "96,4tr giá trị", delta: "-3,1%", deltaTone: "ok" },
      { label: "Lỗi thanh toán", value: "1,2%", sub: "3/248 giao dịch", delta: "+0,3 điểm", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Phễu chuyển đổi website", subtitle: "24 giờ · nguồn website Haravan Storefront", kind: "bar", format: "num",
        series: [{ label: "Số lượt", tone: "brand", points: websiteFunnel.map((f) => ({ label: f.label, value: f.value })) }],
      },
      {
        title: "Nguồn đơn hàng", subtitle: "Tỷ trọng trong 424 đơn hôm nay", kind: "donut", format: "pct",
        series: [{ label: "Nguồn", points: [
          { label: "Haravan", value: 46, value2: 0 }, { label: "Website", value: 31, value2: 0 },
          { label: "Hội thoại AI", value: 15, value2: 0 }, { label: "Zalo", value: 8, value2: 0 },
        ] }],
        centerLabel: "Đơn hôm nay", centerValue: "424",
      },
    ],
    tableTitle: "Giỏ bỏ quên & thanh toán",
    tableSubtitle: "Chỉ liên hệ khi có đồng ý, trong khung giờ cho phép",
    columns: [
      { key: "id", label: "Giỏ / mã", subKey: "source" },
      { key: "customer", label: "Khách hàng" },
      { key: "value", label: "Giá trị", kind: "money", align: "right" },
      { key: "at", label: "Cập nhật", kind: "date" },
      { key: "consent", label: "Đồng ý", kind: "bool" },
      { key: "status", label: "Trạng thái", kind: "tag" },
    ],
    rows: abandonedCarts.map((c) => ({ ...c, consent: c.consent ? "Có" : "Không", value: c.value })),
    searchKeys: ["id", "customer", "source", "status"],
    filters: [{ key: "status", label: "Trạng thái", options: ["Chưa nhắc", "Đã nhắc 1 lần", "Đã nhắc 2 lần", "Bỏ qua (từ chối nhận)"] }],
    insights: [
      { title: "Tỷ lệ thanh toán giảm 18% ở bước thanh toán", body: "Tập trung ở phương thức chuyển khoản. Đề xuất A/B hiển thị VNPay trước, đo lại trong 7 ngày.", severity: "P2", route: "/website", action: "Tạo đề xuất" },
      { title: "412 giỏ bỏ quên · 5 từ chối nhận", body: "Hệ thống đã tự loại 5 khách không đồng ý khỏi danh sách nhắc. Không gửi ngoài quiet hours.", severity: "P3" },
    ],
    tasks: [
      { name: "Phân loại lý do bỏ giỏ", agent: "Chăm sóc khách hàng", status: "RUNNING", detail: "128 hội thoại/giỏ · cập nhật 2 phút trước", cost: "12k" },
      { name: "Gợi ý nhắc giỏ theo đồng ý", agent: "Báo cáo/BI", status: "SUCCEEDED", detail: "Đã tạo 3 tệp, loại từ chối nhận" },
    ],
    configs: [
      { label: "Thời gian nhắc giỏ", value: "90 phút", hint: "Cấu hình theo kênh, giờ yên tĩnh 21:00–07:00" },
      { label: "Tần suất tối đa", value: "2 lần / 7 ngày" },
      { label: "Nguồn đơn", value: "Haravan Storefront", hint: "Không tạo đơn lần hai nếu Haravan đã có" },
    ],
    reports: [
      { name: "Phễu chuyển đổi ngày", schedule: "07:00 hằng ngày", format: "PDF", last: "Hôm qua 07:00", status: "OK" },
      { name: "Giỏ bỏ quên & đồng ý", schedule: "Thứ 2 hằng tuần", format: "Excel", last: "24/11", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(2), actor: "Website", action: "cart.abandoned", result: "OK" },
      { time: minutesAgo(18), actor: "Hệ thống", action: "cart.skip_optout", result: "OK" },
      { time: hoursAgo(1), actor: "PSP", action: "payment.callback", result: "DEDUPED" },
    ],
    help: [
      { title: "Đơn website đã có trên Haravan", steps: ["Không tạo lại đơn", "Liên kết external ID", "Đồng bộ trạng thái thanh toán từ PSP", "Kiểm tra nguồn ghi nhận trước khi ghi nhận"] },
      { title: "Khách từ chối nhận", steps: ["Chặn ngay mọi gửi tiếp thị", "Ghi sổ đồng ý", "Không dùng danh sách cũ", "Báo tiếp thị loại khỏi tệp"] },
    ],
    extra: "website",
  },
  M09: {
    code: "M09",
    kpis: [
      { label: "Doanh thu thuần hôm nay", value: "126,8tr", delta: "+8,4%", deltaTone: "ok" },
      { label: "Tiền đã xác minh", value: "98,2tr", sub: "77,4% doanh thu" },
      { label: "COD chưa về", value: "214,6tr", sub: "1.842 vận đơn", delta: "+12,4tr", deltaTone: "danger" },
      { label: "Chênh lệch mở", value: "12,4tr", sub: "1 trường hợp", delta: "P1", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Dòng tiền 7 ngày", subtitle: "Doanh thu ghi nhận · tiền thực nhận", kind: "area", format: "money",
        series: [
          { label: "Doanh thu", tone: "brand", points: financeCashflow },
          { label: "Tiền thực nhận", tone: "ok", points: financeCashflow.map((d) => ({ label: d.label, value: d.value2 ?? 0 })) },
        ],
      },
      {
        title: "Phương thức thanh toán", subtitle: "Tỷ trọng giao dịch đã xác minh", kind: "donut", format: "pct",
        series: [{ label: "PTTT", points: [
          { label: "COD", value: 46, value2: 0 }, { label: "VNPay", value: 28, value2: 0 },
          { label: "MoMo", value: 17, value2: 0 }, { label: "Chuyển khoản", value: 9, value2: 0 },
        ] }],
        centerLabel: "Đã xác minh", centerValue: "98,2tr",
      },
    ],
    tableTitle: "Giao dịch & đối soát",
    tableSubtitle: "Tiền VND dùng số nguyên · không dùng số thực dấu phẩy động",
    columns: [
      { key: "id", label: "Mã giao dịch", subKey: "ref" },
      { key: "at", label: "Thời gian", kind: "date" },
      { key: "kind", label: "Loại", kind: "tag" },
      { key: "provider", label: "Nguồn" },
      { key: "orderId", label: "Đơn" },
      { key: "amount", label: "Số tiền", kind: "money", align: "right" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: financeTxns,
    searchKeys: ["id", "ref", "orderId", "provider"],
    filters: [{ key: "status", label: "Trạng thái", options: ["VERIFIED", "PENDING", "DISCREPANCY", "REFUNDED"] }],
    insights: [
      { title: "COD 12,4tr chưa khớp giữa GHN và sổ", body: "87% khớp chính xác; phần còn lại nghi gom nhiều vận đơn vào một lần quyết toán. Đã tạo REC-2611-004, không tự cân sổ.", severity: "P1", route: "/finance", action: "Mở hồ sơ" },
      { title: "Doanh thu ≠ tiền đã về", body: "214,6tr COD đang là khoản phải thu. Báo cáo tách rõ GMV, doanh thu ghi nhận và tiền thực nhận.", severity: "P2" },
    ],
    tasks: [
      { name: "Đối soát sao kê GHN", agent: "Tài chính", status: "RUNNING", detail: "Khớp chính xác 87% · khớp mờ chỉ đề xuất", cost: "38k" },
      { name: "Kiểm tra hoàn tiền lặp", agent: "Tài chính", status: "SUCCEEDED", detail: "1 giao dịch / 1 hoàn tiền · đã xác minh" },
    ],
    configs: [
      { label: "Chính sách ghi nhận doanh thu", value: "Khi giao thành công", hint: "Cần kế toán xác nhận trước môi trường thật" },
      { label: "Khóa kỳ", value: "Ngày 5 hằng tháng", hint: "Dữ liệu đến sau tạo bút toán điều chỉnh" },
      { label: "Ngưỡng duyệt hoàn tiền", value: "500.000₫ → L3" },
    ],
    reports: [
      { name: "Báo cáo doanh thu ngày", schedule: "07:00 ngày kế tiếp", format: "PDF", last: "Hôm qua 07:00", status: "OK" },
      { name: "Đối soát COD theo đối tác", schedule: "Hằng ngày 09:00", format: "Excel", last: "Hôm nay 09:00", status: "OK" },
      { name: "Khóa kỳ tháng 11", schedule: "05/12", format: "PDF", last: "—", status: "PENDING" },
    ],
    logs: [
      { time: minutesAgo(22), actor: "Bộ máy đối soát", action: "reconciliation.discrepancy", result: "OPEN" },
      { time: hoursAgo(4), actor: "Đặng Thùy Dương", action: "refund.request", result: "PENDING" },
      { time: hoursAgo(18), actor: "PSP", action: "payment.verified", result: "OK" },
    ],
    help: [
      { title: "Một giao dịch nhiều đơn / COD gộp", steps: ["Không tự động khớp mờ", "Tách phân bổ theo vận đơn", "Đề xuất cho kế toán duyệt", "Lưu bằng chứng file sao kê"] },
      { title: "Sửa dữ liệu sau khóa kỳ", steps: ["Không sửa trực tiếp", "Tạo bút toán điều chỉnh có dấu vết", "Ghi lý do & người duyệt", "Báo cáo tạm tính tách báo cáo đã khóa"] },
    ],
    extra: "finance",
  },
  M10: {
    code: "M10",
    kpis: [
      { label: "Tài khoản hoạt động", value: "8", sub: "1 lời mời" },
      { label: "Tỷ lệ MFA", value: "77,8%", delta: "+11,1 điểm", deltaTone: "ok" },
      { label: "Phiên đang mở", value: "24", sub: "2 thiết bị mới" },
      { label: "Quyền nhạy cảm", value: "5 vai trò", sub: "người tạo – người duyệt bật" },
    ],
    charts: [
      {
        title: "Người dùng theo vai trò", subtitle: "Phạm vi dòng theo chi nhánh", kind: "bar", format: "num",
        series: [{ label: "Người dùng", tone: "violet", points: roles.slice(0, 7).map((r) => ({ label: r.name, value: r.users })) }],
      },
      {
        title: "Trạng thái tài khoản", subtitle: "Không đếm tài khoản chia sẻ", kind: "donut", format: "num",
        series: [{ label: "Tài khoản", points: [
          { label: "Hoạt động", value: 7, value2: 0 }, { label: "Lời mời", value: 1, value2: 0 }, { label: "Tạm khóa", value: 1, value2: 0 },
        ] }],
        centerLabel: "Tổng", centerValue: "9",
      },
    ],
    tableTitle: "Tài khoản & phiên",
    tableSubtitle: "Mọi API và socket room đều kiểm tra quyền ở backend",
    columns: [
      { key: "name", label: "Nhân sự", subKey: "email" },
      { key: "role", label: "Vai trò" },
      { key: "branch", label: "Phạm vi" },
      { key: "mfa", label: "MFA", kind: "bool" },
      { key: "lastLogin", label: "Đăng nhập", kind: "date" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: users.map((u) => ({ ...u, mfa: u.mfa ? "Bật" : "Tắt" })),
    searchKeys: ["name", "email", "role", "branch"],
    filters: [{ key: "status", label: "Trạng thái", options: ["ACTIVE", "INVITED", "SUSPENDED"] }],
    insights: [
      { title: "1 tài khoản chưa bật MFA", body: "Nguyễn Mai Phương đang ở trạng thái lời mời. Yêu cầu bật MFA trước khi kích hoạt quyền Tiếp thị.", severity: "P2", route: "/iam", action: "Gửi nhắc" },
      { title: "DEV không mặc định đọc PII", body: "Phạm vi của Trần Quốc Việt giới hạn hệ thống, không có tài chính/PII. Thử truy cập trực tiếp sẽ bị máy chủ từ chối.", severity: "P3" },
    ],
    tasks: [
      { name: "Rà soát quyền dư thừa", agent: "Giám sát hệ thống", status: "SUCCEEDED", detail: "2 quyền gợi ý thu hồi · chờ quản trị" },
      { name: "Kiểm tra mã truy cập bị thu hồi", agent: "Giám sát hệ thống", status: "RUNNING", detail: "24 phiên · 0 bất thường" },
    ],
    configs: [
      { label: "MFA", value: "Bắt buộc với vai trò nhạy cảm" },
      { label: "Phiên tối đa", value: "8 giờ · nhàn rỗi 30 phút" },
      { label: "Nguyên tắc", value: "Quyền tối thiểu + phạm vi dòng", hint: "Cấm tự nâng quyền; tách người yêu cầu và người duyệt" },
      { label: "Phạm vi quyền", value: "Thương hiệu · chi nhánh · bộ phận · chức vụ", hint: "Phạm vi dòng kết hợp; không cấp quyền chéo thương hiệu mặc định" },
    ],
    reports: [
      { name: "Báo cáo truy cập & quyền", schedule: "Thứ 2 hằng tuần", format: "CSV", last: "24/11", status: "OK" },
      { name: "Kiểm toán bất thường", schedule: "Hằng ngày", format: "PDF", last: "Hôm nay 06:00", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(58), actor: "Hoàng Anh Tuấn", action: "chat.reply", result: "DENIED" },
      { time: hoursAgo(2), actor: "Nguyễn Bảo Châu", action: "chat.takeover", result: "OK" },
      { time: hoursAgo(3), actor: "Nguyễn Thu Hà", action: "approval.decide", result: "OK" },
    ],
    help: [
      { title: "Nhân viên nghỉ việc", steps: ["Thu hồi mã truy cập & phiên", "Vô hiệu hoá tài khoản", "Bỏ ánh xạ nhóm hội thoại", "Bàn giao nhiệm vụ", "Giữ kiểm toán, không xoá"] },
      { title: "Yêu cầu quyền nhạy cảm", steps: ["Kiểm tra vai trò tối thiểu", "Tách người tạo/người duyệt", "Giới hạn thời hạn", "Ghi kiểm toán và thông báo"] },
    ],
    extra: "iam",
  },
  M11: {
    code: "M11",
    kpis: [
      { label: "Kết nối quản lý", value: "17", sub: "6 cần xác minh" },
      { label: "Ổn định", value: "8", sub: "2 suy giảm" },
      { label: "Webhook 24h", value: "1.284", sub: "1 đã loại trùng" },
      { label: "Lỗi API 24h", value: "0,42%", sub: "GHN 504", delta: "+0,18 điểm", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Phân loại môi trường", subtitle: "Giả lập · Hộp cát · Trực tiếp · Chưa xác minh", kind: "donut", format: "num",
        series: [{ label: "Kết nối", points: [
          { label: "Trực tiếp", value: 5, value2: 0 }, { label: "Hộp cát", value: 4, value2: 0 },
          { label: "Giả lập", value: 4, value2: 0 }, { label: "Chưa xác minh", value: 4, value2: 0 },
        ] }],
        centerLabel: "Tổng", centerValue: "17",
      },
      {
        title: "Độ trễ p95 theo bộ nối", subtitle: "ms · 10 phút gần nhất", kind: "bar", format: "num",
        series: [{ label: "Độ trễ", tone: "info", points: [
          { label: "Haravan", value: 142 }, { label: "Website", value: 210 }, { label: "Telegram", value: 180 },
          { label: "GHTK", value: 320 }, { label: "GHN", value: 1480 }, { label: "Zalo", value: 890 }, { label: "Drive", value: 640 },
        ] }],
      },
    ],
    tableTitle: "Danh mục kết nối",
    tableSubtitle: "Bí mật chỉ hiển thị dấu vân tay, không hiển thị mã truy cập",
    columns: [
      { key: "name", label: "Kết nối", subKey: "category" },
      { key: "env", label: "Môi trường", kind: "tag" },
      { key: "status", label: "Sức khỏe", kind: "status" },
      { key: "latencyMs", label: "p95", kind: "num", align: "right" },
      { key: "lastSync", label: "Đồng bộ cuối", kind: "date" },
      { key: "fallback", label: "Dự phòng" },
    ],
    rows: integrations.map((i) => ({ ...i })),
    searchKeys: ["name", "category", "note", "fallback"],
    filters: [{ key: "env", label: "Môi trường", options: ["LIVE", "SANDBOX", "MOCK", "UNVERIFIED", "DEGRADED"] }],
    insights: [
      { title: "HaraSocial chưa xác nhận API", body: "Không có bằng chứng quyền đọc/gửi hội thoại cho tài khoản doanh nghiệp. Phân hệ M03 chỉ chạy giả lập, không tuyên bố trực tiếp.", severity: "P1", route: "/integrations", action: "Xem bản thử nghiệm" },
      { title: "GHN quá thời gian 504", body: "Cầu dao bảo vệ mở, 2 đơn đã dự phòng GHTK. Trước khi thử lại luôn tra cứu để tránh tạo vận đơn trùng.", severity: "P1" },
    ],
    tasks: [
      { name: "Kiểm tra sức khỏe 17 bộ kết nối", agent: "Giám sát hệ thống", status: "RUNNING", detail: "Chu kỳ 60 giây · 2 suy giảm", cost: "2k" },
      { name: "Kiểm tra webhook giả mạo", agent: "Giám sát hệ thống", status: "SUCCEEDED", detail: "12 yêu cầu bị từ chối chữ ký" },
    ],
    configs: [
      { label: "Giới hạn tần suất", value: "Theo bộ nối · giãn cách + nhiễu" },
      { label: "Cầu dao bảo vệ", value: "5 lỗi / 60 giây" },
      { label: "Kho bí mật", value: "Dấu vân tay + xoay vòng 90 ngày" },
    ],
    reports: [
      { name: "Sức khỏe tích hợp", schedule: "Mỗi giờ", format: "JSON", last: "5 phút trước", status: "OK" },
      { name: "Mã truy cập sắp hết hạn", schedule: "Hằng ngày", format: "Thư điện tử", last: "Hôm nay 06:00", status: "WARN" },
    ],
    logs: [
      { time: minutesAgo(1), actor: "GHN", action: "webhook.received", result: "OK" },
      { time: minutesAgo(18), actor: "Trần Quốc Việt", action: "circuit_break.open", result: "OK" },
      { time: minutesAgo(58), actor: "Tiến trình nền", action: "sync.retry", result: "BACKOFF" },
    ],
    help: [
      { title: "Tích hợp chưa được xác nhận", steps: ["Đánh dấu chưa xác minh", "Chỉ dùng giả lập/hộp cát", "Không tuyên bố trực tiếp", "Có dự phòng thủ công"] },
      { title: "Mã truy cập hết hạn", steps: ["Thử làm mới nếu chính sách cho phép", "Không thì yêu cầu reconnect", "Bật dự phòng", "Mở sự cố nếu ảnh hưởng"] },
    ],
    extra: "integrations",
  },
  M16: {
    code: "M16",
    kpis: [
      { label: "Dự báo ngày mai", value: "4.050 chai", delta: "+1,8%", deltaTone: "ok" },
      { label: "Công suất sử dụng", value: "87,5%", sub: "ngưỡng 95%" },
      { label: "Hiệu suất bình quân", value: "96,2%", delta: "+0,6 điểm", deltaTone: "ok" },
      { label: "Thiếu nguyên liệu", value: "1", sub: "12kg đường", delta: "P2", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Dự báo & kế hoạch sản xuất", subtitle: "Chai/ngày · 8 ngày gần nhất", kind: "area", format: "num",
        series: [
          { label: "Dự báo nhu cầu", tone: "brand", points: productionForecast },
          { label: "Kế hoạch", tone: "violet", points: productionForecast.map((d) => ({ label: d.label, value: d.value2 ?? 0 })) },
        ],
      },
      {
        title: "Sản lượng theo vị (ngày mai)", subtitle: "Đề xuất từ nhu cầu ròng", kind: "bar", format: "num",
        series: [{ label: "Chai", tone: "warn", points: productionPlans.filter((p) => p.status !== "REJECTED").map((p) => ({ label: p.sku.replace("UMB-", ""), value: p.suggested })) }],
      },
    ],
    tableTitle: "Kế hoạch sản xuất 27/11",
    tableSubtitle: "Chờ quản lý xưởng duyệt trước 17:00",
    columns: [
      { key: "product", label: "Sản phẩm", subKey: "sku" },
      { key: "demand", label: "Nhu cầu", kind: "num", align: "right" },
      { key: "committed", label: "Đơn cam kết", kind: "num", align: "right" },
      { key: "available", label: "Tồn khả dụng", kind: "num", align: "right" },
      { key: "suggested", label: "Đề xuất", kind: "num", align: "right" },
      { key: "capacityUsed", label: "Công suất", kind: "progress" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: productionPlans.map((p) => ({ ...p })),
    searchKeys: ["product", "sku", "line", "shift"],
    filters: [{ key: "status", label: "Trạng thái", options: ["PENDING_APPROVAL", "IN_PRODUCTION", "QA_PENDING", "RELEASED", "REJECTED"] }],
    insights: [
      { title: "Thiếu 12kg đường trước 05:00", body: "BOM hiện tại cần 12kg vượt tồn. Đã gửi đề xuất mua khẩn tới M21, không tự thay nguyên liệu.", severity: "P2", route: "/procurement", action: "Xem đề xuất mua" },
      { title: "Sữa dâu cận hạn cần ưu tiên FEFO", body: "2 lô còn dưới 9 ngày. Kế hoạch mai giảm 120 chai để tránh hủy hàng.", severity: "P2" },
    ],
    tasks: [
      { name: "Dự báo nhu cầu theo vị", agent: "Sản xuất", status: "SUCCEEDED", detail: "WAPE 11,4% · 14 ngày", cost: "64k" },
      { name: "Cân đối BOM & công suất", agent: "Sản xuất", status: "RUNNING", detail: "4.050 chai · 87,5% công suất", cost: "28k" },
    ],
    configs: [
      { label: "Lịch lập kế hoạch", value: "17:00 hằng ngày", hint: "Cho ngày kế tiếp" },
      { label: "Cỡ lô", value: "Theo SKU & máy" },
      { label: "Ngưỡng duyệt", value: "Mọi kế hoạch > 1.000 chai" },
    ],
    reports: [
      { name: "Kế hoạch sản xuất ngày", schedule: "17:00", format: "PDF", last: "Hôm qua 17:00", status: "OK" },
      { name: "Yield & hao hụt", schedule: "Hằng tuần", format: "Excel", last: "24/11", status: "OK" },
    ],
    logs: [
      { time: hoursAgo(4), actor: "Lý Thanh Hùng", action: "plan.propose", result: "PENDING" },
      { time: hoursAgo(8), actor: "QA", action: "batch.release", result: "OK" },
      { time: daysAgo(1), actor: "Tiến trình nền", action: "material.check", result: "SHORTAGE" },
    ],
    help: [
      { title: "Thiếu nguyên liệu", steps: ["Không tự thay thế", "Đề xuất mua khẩn", "Điều chỉnh kế hoạch", "Thông báo đơn bị ảnh hưởng"] },
      { title: "Lô QA fail", steps: ["Khóa phân phối", "Mở NCR", "Đánh giá tái chế/hủy", "Cập nhật kế hoạch"] },
    ],
    extra: "production",
  },
  M17: {
    code: "M17",
    kpis: [
      { label: "Lô đang giữ", value: "2", sub: "QA_HOLD / RECALL" },
      { label: "NCR đang mở", value: "2", sub: "1 P0, 1 P1" },
      { label: "Cho lưu hành hôm nay", value: "3 lô", sub: "1.140 chai" },
      { label: "CCP đạt", value: "98,6%", delta: "-0,4 điểm", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Trạng thái lô", subtitle: "16 lô đang quản lý", kind: "donut", format: "num",
        series: [{ label: "Lô", points: [
          { label: "Đã xuất lô", value: 9, value2: 0 }, { label: "Cận hạn", value: 2, value2: 0 },
          { label: "Giữ QA", value: 2, value2: 0 }, { label: "Cách ly", value: 1, value2: 0 },
          { label: "Khóa thu hồi", value: 1, value2: 0 }, { label: "Tiêu hủy", value: 1, value2: 0 },
        ] }],
        centerLabel: "Tổng", centerValue: "16",
      },
      {
        title: "Kiểm nghiệm theo ngày", subtitle: "Số mẫu kiểm nghiệm · 7 ngày", kind: "bar", format: "num",
        series: [{ label: "Mẫu", tone: "ok", points: days.map((d, i) => ({ label: d, value: 8 + i })) }],
      },
    ],
    tableTitle: "Lô & kết quả kiểm nghiệm",
    tableSubtitle: "Không xuất lô khi thiếu kết quả hoặc thiết bị chưa hiệu chuẩn",
    columns: [
      { key: "code", label: "Mã lô", subKey: "product" },
      { key: "sku", label: "SKU" },
      { key: "qty", label: "SL", kind: "num", align: "right" },
      { key: "exp", label: "HSD", kind: "date" },
      { key: "temp", label: "Nhiệt độ", kind: "num", align: "right" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: lots.map((l) => ({ ...l, temp: `${l.temp}°C` })),
    searchKeys: ["code", "sku", "product", "batchId"],
    filters: [{ key: "status", label: "Trạng thái", options: ["RELEASED", "QA_HOLD", "QUARANTINED", "EXPIRING", "RECALL_BLOCKED"] }],
    insights: [
      { title: "Coliform vượt ngưỡng lô LOT-2611-112", body: "Lô đã bị khóa toàn hệ thống, chưa có đơn bán ra. Cần quyết định tái kiểm hoặc hủy theo SOP.", severity: "P0", route: "/quality", action: "Mở NCR" },
      { title: "CCP thanh trùng 82,4°C", body: "Mẻ BATCH-2611-34 dưới ngưỡng 85°C. Toàn bộ lô đang giữ, không nhập kho bán được.", severity: "P1" },
    ],
    tasks: [
      { name: "Tổng hợp bằng chứng cho lưu hành", agent: "Chất lượng", status: "RUNNING", detail: "5 chỉ tiêu · CCP · mẫu lưu", cost: "22k" },
      { name: "Truy xuất lô nguyên liệu", agent: "Chất lượng", status: "SUCCEEDED", detail: "1 lô NL ảnh hưởng 3 thành phẩm" },
    ],
    configs: [
      { label: "SOP hiệu lực", value: "SOP-QA-04 v3", hint: "Chỉ dùng phiên bản đã duyệt" },
      { label: "Ngưỡng CCP", value: "≥ 85°C / 15s" },
      { label: "Phát hành", value: "Bắt buộc duyệt kép Quản lý QA" },
    ],
    reports: [
      { name: "Hồ sơ lô & CCP", schedule: "Theo mẻ", format: "PDF", last: "Hôm nay 08:20", status: "OK" },
      { name: "NCR/CAPA", schedule: "Thứ 6 hằng tuần", format: "Excel", last: "21/11", status: "WARN" },
    ],
    logs: [
      { time: hoursAgo(3), actor: "Lab nội bộ", action: "test.result", result: "FAIL" },
      { time: hoursAgo(2), actor: "Hệ thống", action: "lot.block", result: "OK" },
      { time: minutesAgo(70), actor: "Phạm Ngọc Lan", action: "approval.request", result: "PENDING" },
    ],
    help: [
      { title: "Kết quả kiểm thử thiếu", steps: ["Giữ lô ở QA_HOLD", "Không dùng dữ liệu cảm biến chưa hiệu chuẩn", "Lấy mẫu bổ sung", "QA quyết định"] },
      { title: "Nghi ngờ an toàn thực phẩm", steps: ["Chuyển cấp ngay P0", "Khóa lô theo quy tắc", "Truy xuất 1 bước trước/sau", "QA/ban điều hành duyệt thông điệp"] },
    ],
    extra: "quality",
  },
};
