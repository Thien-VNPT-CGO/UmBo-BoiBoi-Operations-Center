import type { Agent, Conversation, Integration, Notif } from "../lib/types";
import { minutesAgo, hoursAgo, daysAgo } from "../lib/utils";

export const notifications: Notif[] = [
  {
    id: "NT-2611-101", title: "Nhiệt độ kho lạnh SG01 vượt ngưỡng", module: "M18", route: "/cold-chain",
    body: "Cảm biến Z3-S2 ghi 9.8°C trong 24 phút. Đã tự khóa 2 lô và mở sự cố P0.", severity: "P0",
    createdAt: minutesAgo(26), read: false, channels: ["Inbox", "Telegram", "Web push"], owner: "Phạm Ngọc Lan", actionLabel: "Mở sự cố",
  },
  {
    id: "NT-2611-100", title: "7 hội thoại vượt SLA tại SG01", module: "M04", route: "/sales-monitor",
    body: "Mốc 10 phút đã kích hoạt cho 3 hội thoại. Quản lý chi nhánh đã được báo.", severity: "P1",
    createdAt: minutesAgo(75), read: false, channels: ["Inbox", "Zalo", "Telegram"], owner: "Đỗ Minh Khoa", actionLabel: "Xem hội thoại",
  },
  {
    id: "NT-2611-099", title: "Yêu cầu duyệt hoàn tiền 1.250.000₫", module: "M13", route: "/approvals",
    body: "AP-2611-001 đang chờ bạn duyệt, còn 52 phút SLA.", severity: "P2",
    createdAt: minutesAgo(38), read: false, channels: ["Inbox", "Telegram"], owner: "Nguyễn Thu Hà", actionLabel: "Duyệt ngay",
  },
  {
    id: "NT-2611-098", title: "Đơn ca đêm mới · KH-1301", module: "M03", route: "/night-sales",
    body: "AI đã tạo giỏ nháp 96.000₫, khách vừa xác nhận. Đang giữ hàng 45 phút.", severity: "P3",
    createdAt: minutesAgo(9), read: false, channels: ["Inbox"], owner: "AI bán hàng", actionLabel: "Xem hội thoại",
  },
  {
    id: "NT-2611-097", title: "GHN API suy giảm · đã bật dự phòng", module: "M11", route: "/integrations",
    body: "Tỷ lệ lỗi 42% trong 10 phút. Cầu dao bảo vệ đã mở, 2 đơn chuyển GHTK.", severity: "P1",
    createdAt: minutesAgo(58), read: true, channels: ["Inbox", "Telegram"], owner: "Trần Quốc Việt",
  },
  {
    id: "NT-2611-096", title: "Sao lưu 12:45 mã kiểm tra lỗi", module: "M15", route: "/data",
    body: "Bản sao lưu tăng dần không đạt xác minh, đã giữ bản cuối tốt và lên lịch chạy lại.", severity: "P2",
    createdAt: hoursAgo(2), read: true, channels: ["Inbox", "Email"], owner: "Trần Quốc Việt", actionLabel: "Chạy lại",
  },
  {
    id: "NT-2611-095", title: "Drive còn 8% dung lượng", module: "M15", route: "/data",
    body: "Thời gian lưu dự kiến giải phóng 14GB. Cần rà soát trước 18:00.", severity: "P2",
    createdAt: hoursAgo(9), read: false, channels: ["Inbox", "Email"], owner: "Trần Quốc Việt",
  },
  {
    id: "NT-2611-094", title: "Lô LOT-2611-112 bị khóa do vi sinh", module: "M17", route: "/quality",
    body: "Kết quả Coliform vượt ngưỡng. Đã mở INC-013, chưa có đơn bán ra.", severity: "P0",
    createdAt: hoursAgo(3), read: true, channels: ["Inbox", "Telegram", "Web push"], owner: "Phạm Ngọc Lan",
  },
  {
    id: "NT-2611-093", title: "Chênh lệch COD 12.4tr", module: "M09", route: "/finance",
    body: "Đối soát GHN tạo hồ sơ REC-2611-004. Cần đối chiếu nhiều vận đơn/giao dịch.", severity: "P1",
    createdAt: hoursAgo(5), read: true, channels: ["Inbox", "Email"], owner: "Đặng Thùy Dương",
  },
  {
    id: "NT-2611-092", title: "Zalo OA mã truy cập hết hạn sau 3 ngày", module: "M07", route: "/integrations",
    body: "Đã chuyển dự phòng Telegram + hộp thư. Cần quản trị viên OA cấp lại quyền.", severity: "P2",
    createdAt: hoursAgo(11), read: false, channels: ["Inbox", "Email"], owner: "Nguyễn Thu Hà",
  },
  {
    id: "NT-2611-091", title: "Tài liệu SOP giá hết hiệu lực", module: "M24", route: "/knowledge",
    body: "AI đã chuyển sang phiên bản mới. Bản cũ sẽ được lưu trữ sau khi người phụ trách xác nhận.", severity: "P3",
    createdAt: daysAgo(2), read: true, channels: ["Inbox"], owner: "Nguyễn Thu Hà",
  },
  {
    id: "NT-2611-090", title: "Kế hoạch sản xuất 27/11 chờ duyệt", module: "M16", route: "/production",
    body: "4.200 chai · 6 SKU · công suất 87.5%. Thiếu 12kg đường trước 05:00.", severity: "P2",
    createdAt: hoursAgo(4), read: false, channels: ["Inbox"], owner: "Lý Thanh Hùng", actionLabel: "Xem kế hoạch",
  },
  {
    id: "NT-2611-089", title: "Đã xác minh sao lưu 13:00", module: "M15", route: "/data",
    body: "29 phân hệ · 1.204.882 bản ghi · mã kiểm tra đạt · Google Drive hộp cát.", severity: "P3",
    createdAt: hoursAgo(1), read: true, channels: ["Inbox"], owner: "Hệ thống",
  },
  {
    id: "NT-2611-088", title: "Hội thoại CHAT-8847 đã được tiếp quản", module: "M03", route: "/night-sales",
    body: "Trần Minh Anh đã tiếp quản lúc 05:58, AI đã khóa gửi tin cho hội thoại này.", severity: "P3",
    createdAt: hoursAgo(2), read: true, channels: ["Inbox"], owner: "Trần Minh Anh",
  },
];

export const agents: Agent[] = [
  { id: "AG-SALE", name: "bán hàng · Ca đêm", role: "Tư vấn, chốt giỏ, bàn giao", model: "Claude Sonnet 4", status: "ACTIVE", tasksToday: 148, successRate: 96.2, avgLatency: 1.8, costToday: 184_000, budget: 450_000, tools: ["chat.reply", "cart.draft", "inventory.read", "order.propose"], lastAction: "Tạo giỏ nháp CHAT-8848 · 2 phút trước", guardrail: "Không báo giá ngoài thực đơn đã phát hành; không thu thập OTP" },
  { id: "AG-ORDER", name: "Tác nhân đơn hàng", role: "Chuẩn hóa đơn, phát hiện trùng", model: "GPT-4.1 mini", status: "ACTIVE", tasksToday: 312, successRate: 99.1, avgLatency: 0.9, costToday: 96_000, budget: 300_000, tools: ["order.read", "haravan.lookup", "order.draft"], lastAction: "Phát hiện webhook trùng PAY-88120", guardrail: "Không tự tạo đơn khi chưa có xác nhận khách" },
  { id: "AG-SHIP", name: "Tác nhân vận chuyển", role: "Chọn đối tác, xử lý ngoại lệ", model: "GPT-4.1 mini", status: "ACTIVE", tasksToday: 96, successRate: 94.8, avgLatency: 1.2, costToday: 72_000, budget: 240_000, tools: ["carrier.quote", "shipment.book", "shipment.track"], lastAction: "Đề xuất giao lại SHP-26118", guardrail: "Không tạo vận đơn trùng; tra cứu trước khi thử lại" },
  { id: "AG-INV", name: "Tác nhân tồn kho", role: "FEFO, cận hạn, dự báo", model: "Gemini 2.5 Flash", status: "ACTIVE", tasksToday: 204, successRate: 97.5, avgLatency: 0.7, costToday: 51_000, budget: 200_000, tools: ["lot.read", "reservation.read", "transfer.propose"], lastAction: "Cảnh báo 2 lô cận hạn tại CT01", guardrail: "Không tự điều chỉnh tồn hoặc xuất lô lô" },
  { id: "AG-FIN", name: "Tác nhân tài chính", role: "Đối soát, phát hiện chênh lệch", model: "Claude Sonnet 4", status: "ACTIVE", tasksToday: 64, successRate: 92.4, avgLatency: 2.4, costToday: 142_000, budget: 350_000, tools: ["ledger.read", "reco.read", "refund.propose"], lastAction: "Tạo hồ sơ COD 12.4tr", guardrail: "Không tự chi tiền; khớp mơ hồ chỉ đề xuất" },
  { id: "AG-CARE", name: "Chăm sóc khách hàng", role: "Yêu cầu, phân loại khiếu nại", model: "GPT-4.1 mini", status: "ACTIVE", tasksToday: 87, successRate: 95.6, avgLatency: 1.1, costToday: 58_000, budget: 200_000, tools: ["ticket.read", "order.read", "reply.propose"], lastAction: "Phân loại yêu cầu an toàn thực phẩm → QA", guardrail: "Khiếu nại an toàn chuyển QA ngay, không tự trả lời" },
  { id: "AG-HR", name: "Giám sát nhân viên", role: "SLA, bằng chứng, giải trình", model: "Gemini 2.5 Flash", status: "PAUSED", tasksToday: 0, successRate: 91.2, avgLatency: 0.8, costToday: 0, budget: 150_000, tools: ["sla.read", "employee.read", "case.propose"], lastAction: "Tạm dừng để rà soát chính sách KPI", guardrail: "Không kết luận vi phạm khi thiếu độ phủ" },
  { id: "AG-PROD", name: "Tác nhân sản xuất", role: "Dự báo, cân đối năng lực", model: "GPT-4.1", status: "ACTIVE", tasksToday: 42, successRate: 93.3, avgLatency: 3.1, costToday: 118_000, budget: 300_000, tools: ["forecast.read", "bom.read", "plan.propose"], lastAction: "Đề xuất kế hoạch 27/11 · 4.200 chai", guardrail: "Không đổi BOM/công thức; không tự release" },
  { id: "AG-QA", name: "Tác nhân chất lượng", role: "Tổng hợp CCP, hồ sơ lô", model: "Claude Sonnet 4", status: "ACTIVE", tasksToday: 58, successRate: 98.1, avgLatency: 2.0, costToday: 88_000, budget: 250_000, tools: ["lot.read", "test.read", "hold.propose"], lastAction: "Tổng hợp bằng chứng xuất lô LOT-2611-110", guardrail: "Không quyết định cho lưu hành; thiếu kiểm nghiệm = giữ lại" },
  { id: "AG-PROC", name: "Tác nhân mua hàng", role: "Nhu cầu mua, so sánh NCC", model: "GPT-4.1 mini", status: "ACTIVE", tasksToday: 21, successRate: 95.0, avgLatency: 1.6, costToday: 34_000, budget: 180_000, tools: ["supplier.read", "po.propose", "quote.read"], lastAction: "So sánh 3 báo giá sữa tươi", guardrail: "Không bịa giá; không tự thanh toán" },
  { id: "AG-SYS", name: "Giám sát hệ thống", role: "Sức khỏe, hàng đợi, sao lưu", model: "Gemini 2.5 Flash", status: "ACTIVE", tasksToday: 1_284, successRate: 99.8, avgLatency: 0.3, costToday: 12_000, budget: 100_000, tools: ["metrics.read", "incident.propose", "maintenance.propose"], lastAction: "Cảnh báo hàng đợi trễ 4,2 phút", guardrail: "Chỉ đọc, không tự sửa hạ tầng" },
  { id: "AG-BI", name: "Báo cáo / BI", role: "Hỏi đáp dữ liệu, báo cáo", model: "GPT-4.1", status: "ACTIVE", tasksToday: 37, successRate: 97.2, avgLatency: 2.6, costToday: 76_000, budget: 250_000, tools: ["metrics.read", "report.read", "chart.generate"], lastAction: "Trả lời câu hỏi COD theo đối tác", guardrail: "Chỉ đọc; phạm vi dòng theo chi nhánh" },
];

export const conversations: Conversation[] = [
  {
    id: "CHAT-8848", code: "CHAT-8848", customer: "Phạm Hoàng Nam", avatarTone: "brand", channel: "HaraSocial",
    mode: "AI", intent: "Đặt hàng · sữa hạt + sữa bắp", lastMessage: "Chốt 2 chai sữa hạt và 2 sữa bắp giúp mình nhé", lastAt: minutesAgo(2),
    unread: 2, waitingSec: 18, slaLevel: 0, branchId: "HN01", cartValue: 214_000, sentiment: "positive",
    messages: [
      { from: "customer", text: "Chào shop, sữa hạt óc chó còn hàng không ạ?", at: minutesAgo(12) },
      { from: "ai", text: "Dạ còn ạ. Ụm Bò còn 42 chai sữa hạt óc chó 1L tại chi nhánh Hà Nội, hạn dùng mới. Mình cần mấy chai ạ?", at: minutesAgo(11), intent: "Tư vấn tồn" },
      { from: "customer", text: "Mình lấy 2 hạt óc chó, thêm 2 sữa bắp nữa. Giao Times City trước 18h được không?", at: minutesAgo(6) },
      { from: "ai", text: "Dạ được ạ. Tổng dự kiến 214.000₫, giao trong 2 giờ tới, có thùng xốp giữ lạnh. Mình xác nhận giúp em nhé?", at: minutesAgo(4), intent: "Báo giá & xác nhận" },
      { from: "customer", text: "Chốt 2 chai sữa hạt và 2 sữa bắp giúp mình nhé", at: minutesAgo(2) },
    ],
    draftOrder: { items: "2× Sữa hạt óc chó 1L · 2× Sữa bắp 1L", total: 214_000, status: "Sẵn sàng chốt" },
  },
  {
    id: "CHAT-8847", code: "CHAT-8847", customer: "Nguyễn Phương Thảo", avatarTone: "violet", channel: "Zalo",
    mode: "HANDOVER", intent: "Đổi vị do hết hàng", lastMessage: "Mình đổi sang sữa dâu nhé, giữ đơn cũ giúp mình", lastAt: minutesAgo(5),
    unread: 1, waitingSec: 300, slaLevel: 1, owner: "Trần Minh Anh", branchId: "HN01", cartValue: 356_000, sentiment: "neutral",
    messages: [
      { from: "customer", text: "Đơn tối qua của mình còn sữa hạt không shop?", at: minutesAgo(40) },
      { from: "ai", text: "Dạ lô hạt óc chó tối qua đã hết, em xin lỗi mình. Mình có thể đổi sang sữa yến mạch hoặc sữa dâu cùng giá hoặc bù tiền ạ.", at: minutesAgo(38), intent: "Hết hàng · đề xuất đổi" },
      { from: "system", text: "05:58 · Bàn giao sang người trực ca sáng. AI đã khóa gửi tin.", at: minutesAgo(32) },
      { from: "customer", text: "Mình đổi sang sữa dâu nhé, giữ đơn cũ giúp mình", at: minutesAgo(5) },
    ],
    draftOrder: { items: "6× Sữa dâu 1L", total: 288_000, status: "Chờ nhân viên xác nhận" },
  },
  {
    id: "CHAT-8846", code: "CHAT-8846", customer: "Trần Quốc Cường", avatarTone: "info", channel: "Facebook",
    mode: "AI_ESCALATED", intent: "Khiếu nại giao trễ", lastMessage: "Đơn giao trễ 2 ngày rồi, mình muốn hoàn tiền", lastAt: minutesAgo(11),
    unread: 3, waitingSec: 660, slaLevel: 3, owner: "Hoàng Anh Tuấn", branchId: "SG01", cartValue: 0, sentiment: "negative",
    messages: [
      { from: "customer", text: "Đơn HV2688042 giao trễ 2 ngày, giờ mình không nhận nữa.", at: minutesAgo(60) },
      { from: "ai", text: "Em rất xin lỗi vì sự chậm trễ. Em đã ghi nhận và chuyển bộ phận CSKH kiểm tra, sẽ phản hồi mình trong 15 phút ạ.", at: minutesAgo(58), intent: "Khiếu nại · chuyển cấp" },
      { from: "system", text: "AI chuyển hội thoại cho người phụ trách. SLA 10 phút đã vượt.", at: minutesAgo(25) },
      { from: "customer", text: "Đơn giao trễ 2 ngày rồi, mình muốn hoàn tiền", at: minutesAgo(11) },
    ],
    draftOrder: { items: "Hoàn tiền 1.250.000₫", total: 1_250_000, status: "Chờ duyệt L3" },
  },
  {
    id: "CHAT-8845", code: "CHAT-8845", customer: "Đỗ Thanh Huyền", avatarTone: "ok", channel: "HaraSocial",
    mode: "HUMAN", intent: "Mua sỉ 60 chai", lastMessage: "Mình cần báo giá sỉ 60 chai, xuất hóa đơn công ty", lastAt: minutesAgo(3),
    unread: 0, waitingSec: 45, slaLevel: 0, owner: "Nguyễn Bảo Châu", branchId: "SG01", cartValue: 2_580_000, sentiment: "positive",
    messages: [
      { from: "customer", text: "Shop báo giá sỉ 60 chai sữa tươi giúp mình.", at: minutesAgo(9) },
      { from: "staff", text: "Dạ em gửi bảng giá sỉ và chiết khấu 8%, có xuất hóa đơn VAT ạ.", at: minutesAgo(6) },
      { from: "customer", text: "Mình cần báo giá sỉ 60 chai, xuất hóa đơn công ty", at: minutesAgo(3) },
    ],
  },
  {
    id: "CHAT-8844", code: "CHAT-8844", customer: "Lê Thị Mỹ Duyên", avatarTone: "warn", channel: "Zalo",
    mode: "HUMAN", intent: "Tra cứu đơn", lastMessage: "Đơn của mình đang ở đâu rồi shop?", lastAt: minutesAgo(8),
    unread: 1, waitingSec: 480, slaLevel: 2, owner: "Hoàng Anh Tuấn", branchId: "DN01", cartValue: 0, sentiment: "neutral",
    messages: [
      { from: "customer", text: "Đơn UMB-2611-1016 đang ở đâu rồi shop?", at: minutesAgo(8) },
    ],
  },
  {
    id: "CHAT-8843", code: "CHAT-8843", customer: "Vũ Đức Anh", avatarTone: "violet", channel: "Website",
    mode: "HUMAN", intent: "Hỏi thành phần", lastMessage: "Bé 2 tuổi uống được sữa bắp không ạ?", lastAt: minutesAgo(14),
    unread: 0, waitingSec: 840, slaLevel: 3, owner: "Trần Minh Anh", branchId: "HN01", cartValue: 0, sentiment: "neutral",
    messages: [
      { from: "customer", text: "Bé 2 tuổi uống được sữa bắp không ạ?", at: minutesAgo(14) },
    ],
  },
  {
    id: "CHAT-8842", code: "CHAT-8842", customer: "Nguyễn Quốc Khánh", avatarTone: "info", channel: "HaraSocial",
    mode: "AI", intent: "Hỏi khuyến mãi", lastMessage: "Có mã giảm giá cho đơn đầu không shop?", lastAt: minutesAgo(1),
    unread: 1, waitingSec: 12, slaLevel: 0, branchId: "SG01", cartValue: 0, sentiment: "positive",
    messages: [
      { from: "customer", text: "Có mã giảm giá cho đơn đầu không shop?", at: minutesAgo(1) },
    ],
  },
  {
    id: "CHAT-8841", code: "CHAT-8841", customer: "Nguyễn Phương Thảo", avatarTone: "brand", channel: "Website",
    mode: "HUMAN", intent: "Đơn hàng · cần gọi lại", lastMessage: "Mình muốn đổi địa chỉ giao hàng", lastAt: minutesAgo(19),
    unread: 0, waitingSec: 60, slaLevel: 1, owner: "Nguyễn Bảo Châu", branchId: "HN01", cartValue: 168_000, sentiment: "neutral",
    messages: [
      { from: "customer", text: "Mình muốn đổi địa chỉ giao hàng", at: minutesAgo(19) },
      { from: "staff", text: "Dạ mình gửi địa chỉ mới giúp em ạ, em kiểm tra lại trước khi giao.", at: minutesAgo(16) },
    ],
  },
  {
    id: "CHAT-8840", code: "CHAT-8840", customer: "Bùi Minh Trí", avatarTone: "warn", channel: "Facebook",
    mode: "AI", intent: "Hỏi tồn · Cần Thơ", lastMessage: "Đà Nẵng còn sữa chua uống không?", lastAt: minutesAgo(4),
    unread: 0, waitingSec: 240, slaLevel: 1, branchId: "CT01", cartValue: 0, sentiment: "neutral",
    messages: [
      { from: "customer", text: "Đà Nẵng còn sữa chua uống không?", at: minutesAgo(4) },
    ],
  },
];

export const integrations: Integration[] = [
  { id: "INT-HARAVAN", name: "Quản trị Haravan", category: "Thương mại", env: "LIVE", status: "HEALTHY", latencyMs: 142, lastSync: minutesAgo(2), scopes: ["orders.read", "orders.write", "products.read", "inventory.read"], fallback: "Bản chiếu nội bộ + hàng đợi chờ", note: "Đã xác minh webhook 6 chủ đề. Giới hạn tần suất theo tài khoản.", webhooks: 6 },
  { id: "INT-HARASOCIAL", name: "HaraSocial", category: "Hội thoại", env: "UNVERIFIED", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["conversations.read (đề xuất)"], fallback: "Giả lập hộp thư + người trực", note: "Chưa có quyền API cho tài khoản doanh nghiệp. Không tuyên bố AI bán hàng trực tiếp.", webhooks: 0 },
  { id: "INT-WEBSITE", name: "Website Haravan Storefront", category: "Thương mại", env: "LIVE", status: "HEALTHY", latencyMs: 210, lastSync: minutesAgo(4), scopes: ["checkout.read", "cart.read", "payment.webhook"], fallback: "Nhập đơn Haravan", note: "Storefront Haravan, đơn website tạo trực tiếp trên Haravan.", webhooks: 3 },
  { id: "INT-GHN", name: "GHN", category: "Vận chuyển", env: "LIVE", status: "DEGRADED", latencyMs: 1_480, lastSync: minutesAgo(1), scopes: ["order.create", "order.track", "webhook"], fallback: "GHTK + tra cứu trước khi thử lại", note: "3 quá thời gian 504 gần nhất. Cầu dao bảo vệ đang mở.", webhooks: 4 },
  { id: "INT-GHTK", name: "GHTK", category: "Vận chuyển", env: "SANDBOX", status: "HEALTHY", latencyMs: 320, lastSync: minutesAgo(3), scopes: ["order.create (hộp cát)", "track"], fallback: "Đơn chờ tạo vận đơn thủ công", note: "Sandbox chưa xác nhận dịch vụ thực phẩm/chuỗi lạnh.", webhooks: 2 },
  { id: "INT-AHAMOVE", name: "Ahamove", category: "Vận chuyển", env: "MOCK", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["quote (giả lập)"], fallback: "Bộ nối giả lập", note: "Chưa có hợp đồng, chỉ dùng để kiểm thử luồng nội bộ.", webhooks: 0 },
  { id: "INT-GRAB", name: "GrabExpress", category: "Vận chuyển", env: "UNVERIFIED", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["quote (đề xuất)"], fallback: "Ẩn khỏi lựa chọn trực tiếp", note: "Cần xác minh quyền sử dụng dữ liệu vị trí/ETA.", webhooks: 0 },
  { id: "INT-ZALO-OA", name: "Zalo OA / GMF", category: "Thông báo", env: "DEGRADED", status: "DEGRADED", latencyMs: 890, lastSync: hoursAgo(2), scopes: ["message.send", "group.read"], fallback: "Telegram + hộp thư", note: "Mã truy cập sắp hết hạn, quyền nhắc tên nhóm chưa xác minh đủ.", webhooks: 1 },
  { id: "INT-ZALO-QR", name: "Zalo cá nhân QR", category: "Thông báo", env: "UNVERIFIED", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["—"], fallback: "OA/GMF hoặc Telegram", note: "Chưa xác nhận luồng chính thức. Không lưu cookie cá nhân.", webhooks: 0 },
  { id: "INT-TELEGRAM", name: "Telegram Bot", category: "Thông báo", env: "LIVE", status: "HEALTHY", latencyMs: 180, lastSync: minutesAgo(1), scopes: ["sendMessage", "groups"], fallback: "Hộp thư nội bộ", note: "Đã xác thực 4 ID hội thoại. Báo cáo vận chuyển mỗi 15 phút.", webhooks: 0 },
  { id: "INT-DRIVE", name: "Sao lưu Google Drive", category: "Dữ liệu", env: "SANDBOX", status: "DEGRADED", latencyMs: 640, lastSync: hoursAgo(1), scopes: ["drive.file"], fallback: "Kho sao lưu nội bộ", note: "Hạn mức 92%. Chưa dùng tài khoản môi trường thật.", webhooks: 0 },
  { id: "INT-PSP", name: "Cổng thanh toán / Ngân hàng", category: "Tài chính", env: "MOCK", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["payment.read (giả lập)", "refund.request (giả lập)"], fallback: "Nhập sao kê + nhiệm vụ thủ công", note: "Chưa có nhà cung cấp chính thức. Không chi tiền thật.", webhooks: 0 },
  { id: "INT-HR", name: "Cổng nhân sự", category: "Nhân sự", env: "UNVERIFIED", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["employee.read (đề xuất)"], fallback: "Export/import có xác thực", note: "Cần API, mã nhân viên và nguồn KPI trước khi đồng bộ.", webhooks: 0 },
  { id: "INT-META", name: "Meta Ads", category: "Tiếp thị", env: "SANDBOX", status: "HEALTHY", latencyMs: 410, lastSync: minutesAgo(22), scopes: ["ads_read"], fallback: "CSV được phép, chỉ đọc", note: "Chỉ đọc. Chưa cấp quyền ghi ngân sách.", webhooks: 0 },
  { id: "INT-GOOGLE-ADS", name: "Google Ads", category: "Tiếp thị", env: "MOCK", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["ads_read (giả lập)"], fallback: "CSV thủ công", note: "Chưa cấp tài khoản; số liệu mô phỏng.", webhooks: 0 },
  { id: "INT-TIKTOK", name: "TikTok Ads", category: "Tiếp thị", env: "UNVERIFIED", status: "NOT_CONNECTED", latencyMs: 0, lastSync: "—", scopes: ["ads_read (đề xuất)"], fallback: "CSV thủ công", note: "Chưa xác minh cửa sổ ghi nhận nguồn.", webhooks: 0 },
  { id: "INT-IOT", name: "IoT chuỗi lạnh", category: "IoT", env: "MOCK", status: "DEGRADED", latencyMs: 760, lastSync: minutesAgo(6), scopes: ["telemetry.ingest"], fallback: "Đo thủ công có chứng cứ", note: "2 thiết bị mất tín hiệu, 1 thiết bị quá hạn hiệu chuẩn.", webhooks: 2 },
];
