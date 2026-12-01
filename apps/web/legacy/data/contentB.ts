import type { ModuleContent, Col } from "./contentA";
import { branches, orders, products, shipments, lots, topProducts, revenue30 } from "./base";
import { sensors, excursions, tickets, suppliers, purchaseOrders, campaigns, knowledgeDocs, violations, productionPlans, backups } from "./opsB";
import { crmSegments, adSeries, adAccounts, coldChainHistory, shiftRows, shiftChecklist, consentStats, websiteFunnel, dataChecks, roles, hrKpis } from "./misc";
import { incidents } from "./incidents";
import { minutesAgo, hoursAgo, daysAgo } from "../lib/utils";

const days = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export const contentB: Record<string, ModuleContent> = {
  M18: {
    code: "M18",
    kpis: [
      { label: "Cảm biến trực tuyến", value: "5 / 8", sub: "1 ngoại tuyến, 1 cũ" },
      { label: "Vượt ngưỡng đang mở", value: "1", sub: "P0 · SG01", delta: "P0", deltaTone: "danger" },
      { label: "Nhiệt độ trung bình", value: "3,4°C", sub: "ngưỡng 2–6°C" },
      { label: "Hiệu chuẩn quá hạn", value: "1", sub: "CT-02 · 6 ngày" },
    ],
    charts: [
      {
        title: "Nhiệt độ tủ trưng bày SG01", subtitle: "°C · 12 điểm gần nhất · ngưỡng 6°C", kind: "area", format: "num",
        series: [
          { label: "Nhiệt độ", tone: "danger", points: sensors[3].series.map((v, i) => ({ label: `T${i + 1}`, value: v })) },
          { label: "Ngưỡng", tone: "warn", points: sensors[3].series.map((_, i) => ({ label: `T${i + 1}`, value: 6 })) },
        ],
      },
      {
        title: "Trạng thái thiết bị", subtitle: "8 cảm biến · không suy diễn dữ liệu thiếu", kind: "donut", format: "num",
        series: [{ label: "Cảm biến", points: [
          { label: "Trực tuyến", value: 5, value2: 0 }, { label: "Ngoại tuyến", value: 1, value2: 0 },
          { label: "Dữ liệu cũ", value: 1, value2: 0 }, { label: "Hiệu chuẩn quá hạn", value: 1, value2: 0 },
        ] }],
        centerLabel: "Cảm biến", centerValue: "8",
      },
    ],
    tableTitle: "Thiết bị & telemetry",
    tableSubtitle: "Phân biệt telemetry đo được với dữ liệu nhập tay",
    columns: [
      { key: "id", label: "Thiết bị", subKey: "zone" },
      { key: "kind", label: "Loại" },
      { key: "temp", label: "Nhiệt độ", kind: "num", align: "right" },
      { key: "battery", label: "Pin", kind: "progress" },
      { key: "lastSeen", label: "Tín hiệu cuối", kind: "date" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: sensors.map((s) => ({ ...s, temp: `${s.temp}°C` })),
    searchKeys: ["id", "zone", "kind", "status"],
    filters: [{ key: "branchId", label: "Chi nhánh", options: ["HN01", "SG01", "DN01", "CT01"] }],
    insights: [
      { title: "SG01 vượt 9,8°C trong 24 phút", body: "Đã tự động khóa 2 lô và 1 vận đơn. QA đang đánh giá; cảm biến không tự mở khóa.", severity: "P0", route: "/cold-chain", action: "Xem vượt ngưỡng" },
      { title: "CT01 mất tín hiệu 2 giờ", body: "Không hiển thị là bình thường. Đã đo thủ công 4,3°C và ghi lỗ hổng giám sát; không suy diễn nhiệt độ.", severity: "P2" },
    ],
    tasks: [
      { name: "Đánh giá vượt ngưỡng SG01", agent: "Chất lượng", status: "RUNNING", detail: "Nhiệt độ · thời lượng · lô ảnh hưởng", cost: "18k" },
      { name: "Tổng hợp dòng thời gian nhiệt độ", agent: "Giám sát hệ thống", status: "SUCCEEDED", detail: "12 điểm · 1 ngưỡng" },
    ],
    configs: [
      { label: "Ngưỡng theo khu vực", value: "2–6°C kho lạnh", hint: "QA duyệt theo SKU/khu vực" },
      { label: "Trễ ngưỡng", value: "8 phút liên tục" },
      { label: "Mất tín hiệu", value: "Cảnh báo sau 15 phút" },
    ],
    reports: [
      { name: "Nhật ký nhiệt độ ngày", schedule: "06:00", format: "PDF", last: "Hôm nay 06:00", status: "OK" },
      { name: "Vượt ngưỡng & CAPA", schedule: "Hằng tuần", format: "Excel", last: "24/11", status: "WARN" },
    ],
    logs: [
      { time: minutesAgo(26), actor: "Bộ quy tắc", action: "coldchain.excursion", result: "P0" },
      { time: minutesAgo(24), actor: "Hệ thống", action: "lot.block", result: "OK" },
      { time: hoursAgo(2), actor: "CT01", action: "sensor.offline", result: "OPEN" },
    ],
    help: [
      { title: "Cảm biến ngoại tuyến", steps: ["Đánh dấu lỗ hổng giám sát", "Kiểm tra thủ công có ảnh", "Không coi khoảng trống là đạt", "Ghi nhập tay vào hồ sơ"] },
      { title: "Vượt ngưỡng", steps: ["Xác định lô theo khoảng thời gian", "Khóa lô theo quy tắc an toàn", "QA đánh giá", "Chỉ mở khi QA duyệt"] },
    ],
    extra: "coldchain",
  },
  M19: {
    code: "M19",
    kpis: [
      { label: "Khách hàng", value: "7.122", delta: "+48 tuần này", deltaTone: "ok" },
      { label: "Đồng ý tiếp thị", value: "82,9%", sub: "5.908 khách" },
      { label: "Yêu cầu đang mở", value: "3", sub: "1 P0 an toàn" },
      { label: "Khách VIP", value: "482", sub: "38,4% doanh thu" },
    ],
    charts: [
      {
        title: "Phân nhóm khách hàng", subtitle: "RFM theo quy tắc đã duyệt", kind: "donut", format: "num",
        series: [{ label: "Khách", points: crmSegments.map((s) => ({ label: s.name, value: s.customers })) }],
        centerLabel: "Tổng khách", centerValue: "7.122",
      },
      {
        title: "Doanh thu theo phân nhóm", subtitle: "Tỷ trọng · 30 ngày", kind: "bar", format: "money",
        series: [{ label: "Doanh thu", tone: "brand", points: crmSegments.map((s) => ({ label: s.name.split(" ")[0], value: s.revenue })) }],
      },
    ],
    tableTitle: "Yêu cầu & chăm sóc khách hàng",
    tableSubtitle: "Đồng ý và giới hạn tần suất kiểm tra trước mỗi lần gửi",
    columns: [
      { key: "id", label: "Yêu cầu", subKey: "channel" },
      { key: "customer", label: "Khách hàng" },
      { key: "subject", label: "Vấn đề" },
      { key: "priority", label: "Ưu tiên", kind: "severity" },
      { key: "owner", label: "Phụ trách" },
      { key: "createdAt", label: "Tạo lúc", kind: "date" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: tickets.map((t) => ({ ...t })),
    searchKeys: ["id", "customer", "subject", "owner"],
    filters: [{ key: "priority", label: "Ưu tiên", options: ["P0", "P1", "P2", "P3"] }],
    insights: [
      { title: "1 khiếu nại an toàn thực phẩm", body: "Yêu cầu TK-2611-037 chuyển ngay M17, không tự trả lời. Cần QA liên hệ khách theo quy trình.", severity: "P0", route: "/quality", action: "Mở hồ sơ" },
      { title: "12 cặp khách nghi trùng", body: "Chỉ đề xuất gộp, không tự gộp. Người có quyền xác nhận từng cặp bằng định danh đáng tin cậy.", severity: "P2" },
    ],
    tasks: [
      { name: "Phân loại yêu cầu", agent: "Chăm sóc khách hàng", status: "RUNNING", detail: "3 yêu cầu mở · 1 đã chuyển cấp", cost: "14k" },
      { name: "Gợi ý kéo khách quay lại có đồng ý", agent: "CRM", status: "SUCCEEDED", detail: "1.104 khách · loại từ chối nhận" },
    ],
    configs: [
      { label: "Giới hạn tần suất", value: "2 lần / 7 ngày / kênh" },
      { label: "Giờ yên tĩnh", value: "21:00 – 08:00" },
      { label: "Định nghĩa RFM", value: "POL-CRM-v1.2", hint: "Loại đơn hủy/hoàn khỏi doanh thu" },
    ],
    reports: [
      { name: "Chân dung khách hàng", schedule: "Thứ 2 hằng tuần", format: "PDF", last: "24/11", status: "OK" },
      { name: "Sổ đồng ý", schedule: "Hằng ngày", format: "CSV", last: "Hôm nay 06:00", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(14), actor: "Chăm sóc AI", action: "ticket.classify", result: "OK" },
      { time: minutesAgo(48), actor: "Phạm Ngọc Lan", action: "ticket.escalate", result: "QA" },
      { time: hoursAgo(3), actor: "Chiến dịch", action: "send.skip_optout", result: "SKIPPED" },
    ],
    help: [
      { title: "Khách yêu cầu xóa dữ liệu", steps: ["Xác minh danh tính", "Kiểm tra nghĩa vụ lưu trữ", "Ẩn/xóa theo policy", "Không xóa kiểm toán bắt buộc"] },
      { title: "Chiến dịch mới", steps: ["Kiểm tra đồng ý", "Giới hạn kênh/tần suất", "Duyệt nội dung", "Dừng khi từ chối nhận"] },
    ],
    extra: "crm",
  },
  M20: {
    code: "M20",
    kpis: [
      { label: "Chi nhánh hoạt động", value: "4", sub: "1 đang đóng ca" },
      { label: "Doanh thu hôm nay", value: "126,8tr", delta: "+8,4%", deltaTone: "ok" },
      { label: "Đạt chỉ tiêu tháng", value: "78,4%", sub: "còn 7 ngày" },
      { label: "Hao hụt bình quân", value: "2,1%", delta: "+0,3 điểm", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Doanh thu theo chi nhánh", subtitle: "Hôm nay · VND", kind: "bar", format: "money",
        series: [{ label: "Doanh thu", tone: "brand", points: branches.map((b) => ({ label: b.code, value: b.revenueToday })) }],
      },
      {
        title: "Tiến độ chỉ tiêu tháng", subtitle: "% chỉ tiêu · cập nhật 5 phút trước", kind: "bar", format: "pct",
        series: [{ label: "Đạt", tone: "ok", points: branches.map((b) => ({ label: b.code, value: Math.round((b.revenueMonth / b.targetMonth) * 100) })) }],
      },
    ],
    tableTitle: "Chi nhánh & ca trực",
    tableSubtitle: "Manager chỉ thấy chi nhánh được gán; chain CEO thấy toàn hệ thống",
    columns: [
      { key: "name", label: "Chi nhánh", subKey: "city" },
      { key: "manager", label: "Quản lý" },
      { key: "ordersToday", label: "Đơn", kind: "num", align: "right" },
      { key: "revenueToday", label: "Doanh thu", kind: "money", align: "right" },
      { key: "wasteRate", label: "Hao hụt", kind: "num", align: "right" },
      { key: "shift", label: "Ca", kind: "status" },
    ],
    rows: branches.map((b) => ({ ...b, wasteRate: `${b.wasteRate}%`, shift: b.shift === "CLOSING" ? "CONFIRMED" : "ACTIVE" })),
    searchKeys: ["name", "city", "manager", "code"],
    insights: [
      { title: "Cần Thơ có tỷ lệ hao hụt 2,9%", body: "Cao nhất hệ thống, tập trung ở sữa chua và sữa bắp. Đề xuất điều chuyển và giảm mẻ 10%.", severity: "P2", route: "/inventory", action: "Điều chuyển" },
      { title: "Chênh quỹ ca tối qua", body: "CT01 thiếu 240.000₫, đang giữ ca chờ xử lý. Không tự cân quỹ, chờ kiểm đếm lại.", severity: "P2" },
    ],
    tasks: [
      { name: "So sánh chi nhánh cùng kỳ", agent: "Báo cáo/BI", status: "SUCCEEDED", detail: "4 chi nhánh · cùng số giờ mở", cost: "16k" },
      { name: "Kiểm tra checklist ca", agent: "Giám sát hệ thống", status: "RUNNING", detail: "5/5 chi nhánh · 2 việc chưa xác nhận" },
    ],
    configs: [
      { label: "Giờ hoạt động", value: "Theo từng chi nhánh" },
      { label: "Chỉ tiêu tháng", value: "4,37 tỷ toàn hệ thống" },
      { label: "Chênh quỹ", value: "Mọi chênh lệch → M09/M13" },
    ],
    reports: [
      { name: "Báo cáo chi nhánh ngày", schedule: "07:00", format: "PDF", last: "Hôm nay 07:00", status: "OK" },
      { name: "Xếp hạng chi nhánh", schedule: "Thứ 2", format: "Excel", last: "24/11", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(30), actor: "CT01", action: "shift.closing", result: "PENDING" },
      { time: hoursAgo(2), actor: "SG01", action: "checklist.complete", result: "OK" },
      { time: hoursAgo(5), actor: "Hệ thống", action: "target.sync", result: "OK" },
    ],
    help: [
      { title: "Chênh quỹ ca", steps: ["Giữ ca ở bước đối soát", "Kiểm đếm lại có 2 người", "Ghi biên bản", "Chuyển M09 nếu vẫn lệch"] },
      { title: "Tạm dừng chi nhánh", steps: ["Ngừng nhận đơn mới", "Chuyển tồn/nhân sự hợp lệ", "Thông báo khách", "Giữ hồ sơ cũ"] },
    ],
    extra: "branches",
  },
  M21: {
    code: "M21",
    kpis: [
      { label: "Nhà cung cấp", value: "6", sub: "1 bị chặn" },
      { label: "PO đang mở", value: "4", sub: "2 chờ duyệt" },
      { label: "Công nợ phải trả", value: "321,5tr", sub: "30 ngày" },
      { label: "OTIF bình quân", value: "92,8%", delta: "-1,2 điểm", deltaTone: "danger" },
    ],
    charts: [
      {
        title: "Giá trị PO theo trạng thái", subtitle: "VND · 7 PO gần nhất", kind: "bar", format: "money",
        series: [{ label: "PO", tone: "warn", points: purchaseOrders.map((p) => ({ label: p.id.replace("PO-2611-", "#"), value: p.amount })) }],
      },
      {
        title: "Hiệu suất nhà cung cấp", subtitle: "OTIF % · 90 ngày", kind: "bar", format: "pct",
        series: [{ label: "OTIF", tone: "ok", points: suppliers.map((s) => ({ label: s.name.split(" ")[0], value: s.otif })) }],
      },
    ],
    tableTitle: "Đơn mua hàng & nhận hàng",
    tableSubtitle: "Chặn thanh toán tự động khi đối chiếu 3 chiều chưa khớp",
    columns: [
      { key: "id", label: "PO", subKey: "supplierName" },
      { key: "items", label: "Mặt hàng" },
      { key: "qty", label: "SL", kind: "num", align: "right" },
      { key: "amount", label: "Giá trị", kind: "money", align: "right" },
      { key: "eta", label: "ETA", kind: "date" },
      { key: "invoiceMatch", label: "3-way", kind: "status" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: purchaseOrders.map((p) => ({ ...p })),
    searchKeys: ["id", "supplierName", "items", "requester"],
    filters: [{ key: "invoiceMatch", label: "Đối chiếu", options: ["MATCHED", "VARIANCE", "PENDING"] }],
    insights: [
      { title: "PO-2611-022 nhận một phần", body: "GRN 200/240kg, hóa đơn 240kg. đối chiếu 3 chiều mở chênh lệch, chưa thanh toán phần thiếu.", severity: "P2", route: "/procurement", action: "Mở hồ sơ" },
      { title: "NCC Vận tải lạnh Bắc Nam bị chặn", body: "OTIF 86,5%, 2 chuyến trễ gây vượt ngưỡng. Cần phương án thay thế có duyệt.", severity: "P1" },
    ],
    tasks: [
      { name: "So sánh báo giá sữa tươi", agent: "Mua hàng", status: "SUCCEEDED", detail: "3 NCC · chênh 4,8%", cost: "20k" },
      { name: "Đối chiếu 3-way PO-022", agent: "Tài chính", status: "RUNNING", detail: "Thiếu 40kg · hóa đơn đủ", cost: "12k" },
    ],
    configs: [
      { label: "Ngưỡng duyệt PO", value: "> 50.000.000₫ → CEO" },
      { label: "Thời gian cung ứng mặc định", value: "3–7 ngày" },
      { label: "Thanh toán", value: "Không tự động khi lệch" },
    ],
    reports: [
      { name: "Bảng điểm nhà cung cấp", schedule: "Hằng tháng", format: "Excel", last: "01/11", status: "OK" },
      { name: "Công nợ & 3-way", schedule: "Hằng tuần", format: "PDF", last: "24/11", status: "WARN" },
    ],
    logs: [
      { time: hoursAgo(2), actor: "Lê Quốc Bảo", action: "grn.create", result: "PARTIAL" },
      { time: hoursAgo(3), actor: "Nguyễn Thu Hà", action: "po.request", result: "PENDING" },
      { time: daysAgo(2), actor: "Tài chính", action: "3way.variance", result: "OPEN" },
    ],
    help: [
      { title: "Giao một phần", steps: ["GRN đúng số thực nhận", "QA kiểm lô", "Hóa đơn chỉ thanh toán phần đạt", "Mở chênh lệch nếu lệch"] },
      { title: "Đổi tài khoản nhận tiền NCC", steps: ["Xác minh ngoài kênh", "Hai người duyệt", "Lưu bằng chứng", "Không dùng email làm nguồn duy nhất"] },
    ],
    extra: "procurement",
  },
  M22: {
    code: "M22",
    kpis: [
      { label: "Nhân sự theo dõi", value: "14", sub: "10 vai trò" },
      { label: "KPI bình quân", value: "91,9", delta: "+0,8", deltaTone: "ok" },
      { label: "Hồ sơ chờ xử lý", value: "3", sub: "1 chờ giải trình" },
      { label: "Bỏ sót hội thoại 7 ngày", value: "13", delta: "-4", deltaTone: "ok" },
    ],
    charts: [
      {
        title: "KPI theo nhân sự", subtitle: "Thang 100 · kỳ tháng 11", kind: "bar", format: "num",
        series: [{ label: "KPI", tone: "info", points: hrKpis.map((h) => ({ label: h.employee.split(" ").slice(-1)[0], value: h.kpi })) }],
      },
      {
        title: "Bỏ sót hội thoại theo ngày", subtitle: "Đã loại trừ lỗ hổng giám sát", kind: "area", format: "num",
        series: [{ label: "Bỏ sót", tone: "warn", points: days.map((d, i) => ({ label: d, value: [2, 1, 3, 2, 4, 1, 0][i] })) }],
      },
    ],
    tableTitle: "KPI & hiệu suất",
    tableSubtitle: "KPI chỉ có ý nghĩa khi mẫu số và độ phủ đầy đủ",
    columns: [
      { key: "employee", label: "Nhân viên", subKey: "role" },
      { key: "chats", label: "Hội thoại", kind: "num", align: "right" },
      { key: "firstResponse", label: "Phản hồi đầu (giây)", kind: "num", align: "right" },
      { key: "slaMiss", label: "Bỏ sót", kind: "num", align: "right" },
      { key: "conversion", label: "Chốt %", kind: "num", align: "right" },
      { key: "kpi", label: "KPI", kind: "progress" },
    ],
    rows: hrKpis.map((h) => ({ ...h, conversion: h.conversion })),
    searchKeys: ["employee", "role"],
    insights: [
      { title: "7 lượt bỏ sót hội thoại cần loại trừ 12 phút gián đoạn", body: "Hoàng Anh Tuấn có 7 lượt bỏ sót, nhưng 2 lượt nằm trong lỗ hổng giám sát mất API. Không kết luận vi phạm trước khi đối chiếu.", severity: "P2", route: "/hr", action: "Xem hồ sơ" },
      { title: "Chênh quỹ không phải vi phạm cá nhân", body: "Võ Thanh Trúc đã có biên bản kiểm đếm. Chuyển M09 đối soát, không tự trừ KPI.", severity: "P3" },
    ],
    tasks: [
      { name: "Tổng hợp 7 hội thoại bỏ sót", agent: "Giám sát nhân viên", status: "PAUSED", detail: "Tác nhân tạm dừng để rà chính sách", cost: "0" },
      { name: "Đối chiếu lỗ hổng giám sát", agent: "Giám sát hệ thống", status: "SUCCEEDED", detail: "12 phút API 24/11 14:20" },
    ],
    configs: [
      { label: "Quy chế KPI", value: "POL-KPI-v2.2", hint: "Cần HR duyệt trước môi trường thật" },
      { label: "Kỳ KPI", value: "Theo tháng, khóa ngày 5" },
      { label: "Cơ chế giải trình", value: "3 ngày làm việc" },
    ],
    reports: [
      { name: "KPI tháng", schedule: "Ngày 5 hằng tháng", format: "Excel", last: "05/11", status: "OK" },
      { name: "Phiếu vi phạm", schedule: "Hằng tuần", format: "PDF", last: "24/11", status: "WARN" },
    ],
    logs: [
      { time: minutesAgo(40), actor: "Nhân sự", action: "case.create", result: "PENDING" },
      { time: hoursAgo(6), actor: "Quản lý", action: "case.review", result: "OK" },
      { time: daysAgo(1), actor: "Hệ thống", action: "coverage.gap", result: "RECORDED" },
    ],
    help: [
      { title: "Không gán lỗi khi mất dữ liệu", steps: ["Đánh dấu lỗ hổng giám sát", "Loại khoảng thiếu khỏi mẫu số", "Không tự phạt", "Ghi lý do vào hồ sơ"] },
      { title: "Nhân viên giải trình", steps: ["Thông báo trong 24h", "Nhận bằng chứng", "HR + manager xem xét", "Duyệt/từ chối qua M13"] },
    ],
    extra: "hr",
  },
  M23: {
    code: "M23",
    kpis: [
      { label: "Spend hôm nay", value: "9,1tr", delta: "+4,2%", deltaTone: "danger" },
      { label: "Doanh thu quy thuộc", value: "30,1tr", sub: "ROAS 3,31x" },
      { label: "CAC", value: "86k", delta: "-6,4%", deltaTone: "ok" },
      { label: "Tỷ lệ ghi nhận nguồn", value: "87,4%", sub: "12,6% chưa gán nguồn" },
    ],
    charts: [
      {
        title: "Chi phí & doanh thu quảng cáo", subtitle: "14 ngày · VND", kind: "area", format: "money",
        series: [
          { label: "Doanh thu", tone: "brand", points: adSeries },
          { label: "Chi phí", tone: "warn", points: adSeries.map((d) => ({ label: d.label, value: d.value2 ?? 0 })) },
        ],
      },
      {
        title: "ROAS theo kênh", subtitle: "Nội bộ · tách khỏi số nền tảng", kind: "bar", format: "num",
        series: [{ label: "ROAS", tone: "violet", points: [
          { label: "Meta", value: 3.66 }, { label: "TikTok", value: 2.71 }, { label: "Zalo", value: 6.74 }, { label: "Google", value: 1.26 },
        ] }],
      },
    ],
    tableTitle: "Chiến dịch & ghi nhận nguồn",
    tableSubtitle: "Mọi thay ngân sách môi trường thật cần duyệt và bộ nối hỗ trợ",
    columns: [
      { key: "name", label: "Chiến dịch", subKey: "channel" },
      { key: "status", label: "Trạng thái", kind: "status" },
      { key: "spend", label: "Chi phí", kind: "money", align: "right" },
      { key: "revenue", label: "Doanh thu", kind: "money", align: "right" },
      { key: "roas", label: "ROAS", kind: "num", align: "right" },
      { key: "cac", label: "CAC", kind: "money", align: "right" },
      { key: "attribution", label: "Ghi nhận nguồn", kind: "tag" },
    ],
    rows: campaigns.map((c) => ({ ...c })),
    searchKeys: ["name", "channel", "owner"],
    filters: [{ key: "channel", label: "Kênh", options: ["Meta", "Google", "TikTok", "Zalo"] }],
    insights: [
      { title: "Google Ads ROAS 1,26x", body: "Chi 9,6tr chỉ thu 12,1tr, 43 chuyển đổi. Đề xuất giảm 30% ngân sách; cần duyệt trước khi ghi.", severity: "P2", route: "/marketing", action: "Tạo đề xuất" },
      { title: "12,6% đơn không gắn được chiến dịch", body: "Đưa vào nhóm chưa ghi nhận nguồn, không phân bổ ngẫu nhiên. Báo cáo hiển thị mẫu số và độ phủ.", severity: "P3" },
    ],
    tasks: [
      { name: "Phát hiện bất thường chi phí", agent: "Báo cáo/BI", status: "SUCCEEDED", detail: "Meta spend +22% / 3 ngày", cost: "18k" },
      { name: "Đối chiếu nguồn", agent: "Báo cáo/BI", status: "RUNNING", detail: "87,4% khớp · còn 12,6%", cost: "8k" },
    ],
    configs: [
      { label: "Cửa sổ ghi nhận nguồn", value: "7 ngày nhấp / 1 ngày xem" },
      { label: "ROAS", value: "Doanh thu nội bộ / spend" },
      { label: "Quyền ghi", value: "Chưa cấp — chỉ đọc" },
    ],
    reports: [
      { name: "Hiệu quả chiến dịch", schedule: "Hằng ngày 08:00", format: "PDF", last: "Hôm nay 08:00", status: "OK" },
      { name: "So sánh nguồn", schedule: "Thứ 2", format: "Excel", last: "24/11", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(22), actor: "Meta Ads", action: "sync.metrics", result: "OK" },
      { time: hoursAgo(4), actor: "Tác nhân BI", action: "recommendation.create", result: "REVIEW" },
      { time: hoursAgo(9), actor: "Chiến dịch", action: "budget.block", result: "NEED_APPROVAL" },
    ],
    help: [
      { title: "ROAS nền tảng khác nội bộ", steps: ["Hiển thị riêng", "Không trộn hai phương pháp", "Nêu cửa sổ ghi nhận nguồn", "Ghi rõ đơn hoàn/hủy"] },
      { title: "Tăng ngân sách", steps: ["Kiểm tra mẫu tối thiểu", "Đề xuất mức thay đổi", "Duyệt L3", "Theo dõi hậu kiểm"] },
    ],
    extra: "marketing",
  },
  M24: {
    code: "M24",
    kpis: [
      { label: "Tài liệu", value: "9", sub: "6 đã phát hành" },
      { label: "Chờ review", value: "1", sub: "SOP vận hành" },
      { label: "Tài liệu hết hạn", value: "1", sub: "SOP giá bản cũ" },
      { label: "Câu trả lời có citation", value: "96,4%", delta: "+1,2 điểm", deltaTone: "ok" },
    ],
    charts: [
      {
        title: "Lượt trích dẫn tài liệu", subtitle: "30 ngày · AI RAG", kind: "bar", format: "num",
        series: [{ label: "Trích dẫn", tone: "ok", points: knowledgeDocs.filter((d) => d.citations > 0).map((d) => ({ label: d.id, value: d.citations })) }],
      },
      {
        title: "Trạng thái tài liệu", subtitle: "Version hiệu lực là nguồn sự thật", kind: "donut", format: "num",
        series: [{ label: "Tài liệu", points: [
          { label: "Đã phát hành", value: 6, value2: 0 }, { label: "Chờ duyệt", value: 1, value2: 0 },
          { label: "Nháp", value: 1, value2: 0 }, { label: "Hết hạn", value: 1, value2: 0 },
        ] }],
        centerLabel: "Tổng", centerValue: "9",
      },
    ],
    tableTitle: "Thư viện tài liệu & SOP",
    tableSubtitle: "Tài liệu chưa duyệt chỉ dùng kiểm thử; tài liệu hết hạn không làm nguồn chính",
    columns: [
      { key: "title", label: "Tài liệu", subKey: "type" },
      { key: "module", label: "Phân hệ" },
      { key: "version", label: "Ver.", kind: "num", align: "right" },
      { key: "status", label: "Trạng thái", kind: "status" },
      { key: "owner", label: "Người phụ trách" },
      { key: "effective", label: "Hiệu lực", kind: "date" },
      { key: "reviewDue", label: "Chờ duyệt", kind: "date" },
      { key: "sensitive", label: "Nhạy cảm", kind: "tag" },
    ],
    rows: knowledgeDocs.map((d) => ({ ...d })),
    searchKeys: ["title", "type", "owner", "module"],
    filters: [{ key: "status", label: "Trạng thái", options: ["PUBLISHED", "IN_REVIEW", "DRAFT", "EXPIRED", "ARCHIVED"] }],
    insights: [
      { title: "SOP giá cũ đã hết hiệu lực", body: "AI đã tự chuyển sang bản 12. Cần lưu trữ bản cũ và xác nhận chủ nghiệp vụ để tránh trích dẫn sai.", severity: "P3", route: "/knowledge", action: "Lưu trữ" },
      { title: "AI không bịa khi thiếu nguồn", body: "3 câu hỏi không tìm thấy nguồn trong 24h đã được chuyển cho người phụ trách thay vì trả lời suy đoán.", severity: "P3" },
    ],
    tasks: [
      { name: "Phát hiện mâu thuẫn SOP", agent: "Chất lượng", status: "SUCCEEDED", detail: "1 mâu thuẫn giá bán sỉ" },
      { name: "Trả lời có citation", agent: "BI", status: "RUNNING", detail: "96,4% · 14 câu thiếu nguồn" },
    ],
    configs: [
      { label: "Phát hành", value: "Nguyên tử theo version" },
      { label: "Quyền truy cập", value: "ACL theo phân hệ" },
      { label: "Review định kỳ", value: "30 / 90 ngày theo loại" },
    ],
    reports: [
      { name: "Tài liệu hết hạn", schedule: "Hằng tuần", format: "CSV", last: "24/11", status: "WARN" },
      { name: "Chất lượng trả lời", schedule: "Hằng tháng", format: "PDF", last: "01/11", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(35), actor: "AI bán hàng", action: "rag.retrieve", result: "CITED" },
      { time: hoursAgo(2), actor: "Kiểm toán tri thức", action: "doc.expired", result: "WARN" },
      { time: daysAgo(1), actor: "Nguyễn Thu Hà", action: "doc.publish", result: "OK" },
    ],
    help: [
      { title: "AI trả lời không có nguồn", steps: ["Không phát hành", "Mở phản hồi cho người phụ trách", "Bổ sung tài liệu", "Kiểm thử lại trước khi bật"] },
      { title: "Hoàn tác phiên bản", steps: ["Chọn phiên bản trước", "So sánh thay đổi", "Phát hành bản hoàn tác", "Giữ kiểm toán và lý do"] },
    ],
    extra: "knowledge",
  },
  M26: {
    code: "M26",
    kpis: [
      { label: "Sự cố đang mở", value: "6", sub: "2 P0/P1" },
      { label: "Quá SLA", value: "1", sub: "INC-010", delta: "P1", deltaTone: "danger" },
      { label: "MTTR 7 ngày", value: "3h 12m", delta: "-18 phút", deltaTone: "ok" },
      { label: "Sự cố lặp lại", value: "1", sub: "GHN quá thời gian" },
    ],
    charts: [
      {
        title: "Sự cố theo mức độ", subtitle: "12 sự cố trong 7 ngày", kind: "donut", format: "num",
        series: [{ label: "Sự cố", points: [
          { label: "P0", value: 2, value2: 0 }, { label: "P1", value: 4, value2: 0 },
          { label: "P2", value: 4, value2: 0 }, { label: "P3", value: 2, value2: 0 },
        ] }],
        centerLabel: "7 ngày", centerValue: "12",
      },
      {
        title: "Sự cố theo phân hệ", subtitle: "Phân hệ nhiều sự cố · 7 ngày", kind: "bar", format: "num",
        series: [{ label: "Sự cố", tone: "danger", points: [
          { label: "Vận chuyển", value: 3 }, { label: "QA", value: 2 }, { label: "Chuỗi lạnh", value: 2 },
          { label: "Tài chính", value: 2 }, { label: "Hội thoại", value: 2 }, { label: "Hệ thống", value: 1 },
        ] }],
      },
    ],
    tableTitle: "Sự cố & rủi ro",
    tableSubtitle: "Một hồ sơ xuyên phân hệ cho mỗi vấn đề thực tế",
    columns: [
      { key: "code", label: "Mã", subKey: "title" },
      { key: "severity", label: "Mức", kind: "severity" },
      { key: "module", label: "Phân hệ" },
      { key: "owner", label: "Người phụ trách" },
      { key: "createdAt", label: "Mở lúc", kind: "date" },
      { key: "slaDueAt", label: "SLA", kind: "date" },
      { key: "status", label: "Trạng thái", kind: "status" },
    ],
    rows: incidents.map((i) => ({ ...i })),
    searchKeys: ["code", "title", "owner", "module"],
    filters: [{ key: "severity", label: "Mức độ", options: ["P0", "P1", "P2", "P3"] }],
    insights: [
      { title: "2 sự cố P0 cần xử lý trong 15 phút", body: "Vượt ngưỡng SG01 và lô vi sinh LOT-2611-112. Cả hai đã tự khoanh vùng theo quy tắc, chờ QA/người phụ trách xác nhận.", severity: "P0", route: "/incidents", action: "Mở bảng" },
      { title: "GHN quá thời gian lặp lại lần 3", body: "Sự cố INC-012 liên kết INC-009. Cần xem xét đổi đối tác chính hoặc tăng quá thời gian có kiểm soát.", severity: "P1" },
    ],
    tasks: [
      { name: "Tổng hợp dòng thời gian sự cố", agent: "Giám sát hệ thống", status: "RUNNING", detail: "12 sự cố · nguồn sự kiện", cost: "6k" },
      { name: "Đề xuất sổ tay vận hành", agent: "Giám sát hệ thống", status: "SUCCEEDED", detail: "3 sổ tay vận hành khớp loại sự cố" },
    ],
    configs: [
      { label: "Chính sách mức độ", value: "POL-INC-v2.1" },
      { label: "P0/P1", value: "Gửi ngay, không chờ tổng hợp" },
      { label: "Đóng P0/P1", value: "Người phụ trách xác nhận + bằng chứng" },
    ],
    reports: [
      { name: "MTTA/MTTR", schedule: "Hằng tuần", format: "PDF", last: "24/11", status: "OK" },
      { name: "Tổng kết sau sự cố P0/P1", schedule: "Sau sự cố", format: "Tài liệu", last: "18/11", status: "OK" },
    ],
    logs: [
      { time: minutesAgo(26), actor: "Bộ quy tắc", action: "incident.open", result: "P0" },
      { time: minutesAgo(12), actor: "Phạm Ngọc Lan", action: "incident.ack", result: "OK" },
      { time: hoursAgo(6), actor: "Trần Quốc Việt", action: "incident.resolve", result: "OK" },
    ],
    help: [
      { title: "Không đóng sự cố sớm", steps: ["Kiểm tra nhiệm vụ bắt buộc", "Xác minh từ nguồn chuẩn", "Người phụ trách xác nhận với P0/P1", "Lưu RCA/CAPA"] },
      { title: "Sự cố lặp lại", steps: ["Liên kết sự cố gốc", "Mở lại nếu tái diễn", "Kiểm tra CAPA hiệu quả", "Cập nhật sổ tay vận hành"] },
    ],
    extra: "incidents",
  },
};
