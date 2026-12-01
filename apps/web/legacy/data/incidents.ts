import type { Incident } from "../lib/types";
import { minutesAgo, hoursAgo, daysAgo } from "../lib/utils";

const inMin = (m: number) => new Date(Date.now() + m * 60000).toISOString();

export const incidents: Incident[] = [
  {
    id: "INC-2611-014", code: "INC-014", title: "Nhiệt độ kho lạnh SG01 vượt ngưỡng 9.8°C", module: "M18", severity: "P0",
    status: "INVESTIGATING", owner: "Phạm Ngọc Lan", branchId: "SG01",
    createdAt: minutesAgo(26), slaDueAt: inMin(14), related: ["LOT-2611-103", "LOT-2611-107", "SHP-26112"],
    summary: "Cảm biến Z3-S2 ghi 9.8°C trong 24 phút (ngưỡng 2–6°C). Đã tạm khóa 2 lô và 1 vận đơn liên quan.",
    timeline: [
      { at: minutesAgo(26), who: "Bộ quy tắc", what: "Phát hiện vượt ngưỡng · vượt 6°C liên tục 8 phút" },
      { at: minutesAgo(24), who: "Hệ thống", what: "Tự động chặn LOT-2611-103, LOT-2611-107" },
      { at: minutesAgo(21), who: "M07", what: "Gửi Telegram + hộp thư tới QA và quản lý chi nhánh" },
      { at: minutesAgo(12), who: "Phạm Ngọc Lan", what: "Đã tiếp nhận, kiểm tra cửa tủ và nguồn điện" },
    ],
    tasks: [
      { label: "Kiểm tra cửa tủ & gioăng", done: true, owner: "Đỗ Minh Khoa" },
      { label: "Đo lại nhiệt độ bằng thiết bị cầm tay", done: false, owner: "Phạm Ngọc Lan" },
      { label: "Đánh giá QA & quyết định xử lý lô", done: false, owner: "Phạm Ngọc Lan" },
    ],
    source: "coldchain.telemetry",
  },
  {
    id: "INC-2611-013", code: "INC-013", title: "Kết quả kiểm nghiệm vi sinh lô LOT-2611-112 vượt ngưỡng", module: "M17", severity: "P0",
    status: "CONTAINED", owner: "Phạm Ngọc Lan", branchId: "HN01",
    createdAt: hoursAgo(3), slaDueAt: inMin(45), related: ["LOT-2611-112", "BATCH-2611-37"],
    summary: "Chỉ tiêu Coliform vượt giới hạn. Lô đã bị khóa toàn hệ thống, chưa có đơn bán ra.",
    timeline: [
      { at: hoursAgo(3), who: "Lab nội bộ", what: "Nhập kết quả · Coliform 14 CFU/g (giới hạn 10)" },
      { at: hoursAgo(3), who: "Hệ thống", what: "Tự động RECALL_BLOCKED, chặn bán" },
      { at: hoursAgo(2), who: "Phạm Ngọc Lan", what: "Khoanh vùng, mở NCR-2611-006" },
    ],
    tasks: [
      { label: "Khóa lô & thông báo kho", done: true, owner: "Phạm Ngọc Lan" },
      { label: "Truy xuất nguyên liệu đầu vào", done: true, owner: "Lê Quốc Bảo" },
      { label: "Quyết định hủy/tái kiểm", done: false, owner: "Phạm Ngọc Lan" },
    ],
    source: "quality.test_result",
  },
  {
    id: "INC-2611-012", code: "INC-012", title: "GHN API quá thời gian khi book vận đơn", module: "M11", severity: "P1",
    status: "CONTAINED", owner: "Trần Quốc Việt", branchId: "HN01",
    createdAt: minutesAgo(58), slaDueAt: inMin(62), related: ["SHP-26118", "SHP-26119"],
    summary: "3 lần quá thời gian liên tiếp 504. Đã bật cầu dao bảo vệ và chuyển GHTK cho 2 đơn đủ điều kiện.",
    timeline: [
      { at: minutesAgo(58), who: "Tích hợp", what: "Tỷ lệ lỗi GHN 42% trong 10 phút" },
      { at: minutesAgo(50), who: "Tiến trình nền", what: "Thử lại có giãn cách, tra cứu trước khi tạo lại" },
      { at: minutesAgo(44), who: "Hệ thống", what: "Cầu dao bảo vệ MỞ · dự phòng GHTK" },
    ],
    tasks: [
      { label: "Xác minh không có book trùng", done: true, owner: "Trần Quốc Việt" },
      { label: "Theo dõi hồi phục GHN", done: false, owner: "Trần Quốc Việt" },
    ],
    source: "integration.health",
  },
  {
    id: "INC-2611-011", code: "INC-011", title: "7 hội thoại vượt SLA tại chi nhánh SG01", module: "M04", severity: "P1",
    status: "ACKNOWLEDGED", owner: "Đỗ Minh Khoa", branchId: "SG01",
    createdAt: minutesAgo(75), slaDueAt: inMin(25), related: ["CHAT-8841", "CHAT-8844", "CHAT-8850"],
    summary: "Đỉnh tải 14:00–15:00, 2 nhân viên nghỉ đột xuất. Đã điều phối Trần Minh Anh hỗ trợ.",
    timeline: [
      { at: minutesAgo(75), who: "Bộ máy SLA", what: "Phát hiện 7 hội thoại chờ > 5 phút" },
      { at: minutesAgo(67), who: "M07", what: "Cảnh báo nhóm CSKH + quản lý" },
      { at: minutesAgo(55), who: "Đỗ Minh Khoa", what: "Tiếp nhận, điều phối hỗ trợ" },
    ],
    tasks: [
      { label: "Phân công lại hội thoại", done: true, owner: "Đỗ Minh Khoa" },
      { label: "Xác nhận lỗ hổng giám sát 12 phút", done: false, owner: "Trần Minh Anh" },
      { label: "Cập nhật KPI loại trừ gián đoạn", done: false, owner: "Nguyễn Thu Hà" },
    ],
    source: "chat.sla_breached",
  },
  {
    id: "INC-2611-010", code: "INC-010", title: "Chênh lệch COD 12.4tr khi đối soát GHN", module: "M09", severity: "P1",
    status: "INVESTIGATING", owner: "Đặng Thùy Dương", branchId: "HN01",
    createdAt: hoursAgo(5), slaDueAt: inMin(120), related: ["SHIP-GHN-2611", "PAY-COD-8821"],
    summary: "File đối soát GHN thiếu 12.4tr so với sổ COD. Nghi ngờ gom nhiều vận đơn một giao dịch.",
    timeline: [
      { at: hoursAgo(5), who: "Đối soát tự động", what: "Tạo hồ sơ REC-2611-004 · khớp chính xác 87%" },
      { at: hoursAgo(4), who: "Đặng Thùy Dương", what: "Đang đối chiếu sao kê ngân hàng" },
    ],
    tasks: [
      { label: "Đối chiếu nhiều vận đơn/giao dịch", done: false, owner: "Đặng Thùy Dương" },
      { label: "Liên hệ GHN xác nhận", done: false, owner: "Lê Quốc Bảo" },
    ],
    source: "finance.reconciliation_discrepancy",
  },
  {
    id: "INC-2611-009", code: "INC-009", title: "Webhook thanh toán gửi trùng 6 lần", module: "M11", severity: "P2",
    status: "RESOLVED", owner: "Trần Quốc Việt", branchId: "HN01",
    createdAt: hoursAgo(7), slaDueAt: hoursAgo(4), related: ["PAY-88120"],
    summary: "PSP thử lại do quá thời gian phản hồi. Khóa chống trùng chặn 5/6, chỉ ghi 1 giao dịch.",
    timeline: [
      { at: hoursAgo(7), who: "Hộp thư webhook", what: "Nhận 6 sự kiện cùng khóa chống trùng" },
      { at: hoursAgo(7), who: "Tiến trình nền", what: "Loại bỏ 5 sự kiện, xử lý 1" },
      { at: hoursAgo(6), who: "Trần Quốc Việt", what: "Xác minh số dư, đóng sự cố" },
    ],
    tasks: [{ label: "Xác minh không ghi trùng", done: true, owner: "Trần Quốc Việt" }],
    source: "webhook.duplicate",
  },
  {
    id: "INC-2611-008", code: "INC-008", title: "Google Drive báo hạn mức 92%", module: "M15", severity: "P2",
    status: "OPEN", owner: "Trần Quốc Việt", branchId: "HN01",
    createdAt: hoursAgo(9), slaDueAt: inMin(240), related: ["BKP-261125-0400"],
    summary: "Dung lượng Drive còn 8%. Cần dọn thời gian lưu và xoay vòng bản sao lưu cũ.",
    timeline: [
      { at: hoursAgo(9), who: "Tiến trình sao lưu", what: "Cảnh báo hạn mức > 90%" },
      { at: hoursAgo(8), who: "M07", what: "Gửi hộp thư + Telegram cho DEV" },
    ],
    tasks: [
      { label: "Rà soát thời gian lưu 30 ngày", done: false, owner: "Trần Quốc Việt" },
      { label: "Chuyển bản cũ sang kho lạnh", done: false, owner: "Trần Quốc Việt" },
    ],
    source: "backup.quota",
  },
  {
    id: "INC-2611-007", code: "INC-007", title: "Mã truy cập Zalo OA hết hạn sau 3 ngày", module: "M07", severity: "P2",
    status: "WAITING_EXTERNAL", owner: "Nguyễn Thu Hà", branchId: "HN01",
    createdAt: hoursAgo(11), slaDueAt: inMin(180), related: ["ZALO-OA"],
    summary: "Làm mới mã truy cập thất bại do thay đổi quyền OA. Đã chuyển dự phòng Telegram + hộp thư.",
    timeline: [
      { at: hoursAgo(11), who: "Sức khỏe tích hợp", what: "Mã truy cập sắp hết hạn · làm mới bị từ chối" },
      { at: hoursAgo(10), who: "Hệ thống", what: "Bật dự phòng Telegram + hộp thư nội bộ" },
    ],
    tasks: [
      { label: "Liên hệ quản trị viên Zalo OA", done: true, owner: "Nguyễn Thu Hà" },
      { label: "Xác minh quyền nhắc tên nhóm GMF", done: false, owner: "Nguyễn Thu Hà" },
    ],
    source: "integration.token_expiry",
  },
  {
    id: "INC-2611-006", code: "INC-006", title: "Hàng đợi trễ 4,2 phút trên tiến trình vận chuyển", module: "M14", severity: "P2",
    status: "RESOLVED", owner: "Trần Quốc Việt", branchId: "HN01",
    createdAt: hoursAgo(14), slaDueAt: hoursAgo(10), related: ["QUEUE-SHIPPING"],
    summary: "Tồn đọng do webhook đơn vị vận chuyển dồn lúc 11:00. Đã mở rộng tiến trình và xử lý hết.",
    timeline: [
      { at: hoursAgo(14), who: "Giám sát", what: "Độ trễ hàng đợi > 3 phút" },
      { at: hoursAgo(13), who: "Tiến trình nền", what: "Mở rộng 2 → 4 tiến trình xử lý" },
      { at: hoursAgo(12), who: "Trần Quốc Việt", what: "Lag về 0.2 phút, đóng" },
    ],
    tasks: [{ label: "Mở rộng tiến trình & xác minh", done: true, owner: "Trần Quốc Việt" }],
    source: "queue.lag",
  },
  {
    id: "INC-2611-005", code: "INC-005", title: "Chênh lệch kiểm kê 36 chai tại HN01", module: "M08", severity: "P2",
    status: "WAITING_APPROVAL", owner: "Lê Quốc Bảo", branchId: "HN01",
    createdAt: daysAgo(1), slaDueAt: inMin(300), related: ["LOT-2611-108", "AP-2603"],
    summary: "Sai lệch 36 chai lô sữa dâu. Đang chờ duyệt điều chỉnh AP-2603.",
    timeline: [
      { at: daysAgo(1), who: "Kiểm kê", what: "Ảnh chụp & đếm thực tế" },
      { at: hoursAgo(6), who: "Lê Quốc Bảo", what: "Tạo đề xuất điều chỉnh AP-2603" },
    ],
    tasks: [{ label: "Duyệt điều chỉnh", done: false, owner: "Nguyễn Thu Hà" }],
    source: "inventory.count_variance",
  },
  {
    id: "INC-2611-004", code: "INC-004", title: "Cảm biến tủ mát CT01 trễ hiệu chuẩn 6 ngày", module: "M18", severity: "P3",
    status: "OPEN", owner: "Phạm Ngọc Lan", branchId: "CT01",
    createdAt: daysAgo(2), slaDueAt: inMin(1440), related: ["SENSOR-CT-02"],
    summary: "Thiết bị vẫn hoạt động nhưng quá hạn hiệu chuẩn. Cần đặt lịch hiệu chuẩn.",
    timeline: [{ at: daysAgo(2), who: "Theo dõi hiệu chuẩn", what: "Quá hạn 6 ngày" }],
    tasks: [{ label: "Đặt lịch hiệu chuẩn", done: false, owner: "Phạm Ngọc Lan" }],
    source: "coldchain.calibration",
  },
  {
    id: "INC-2611-003", code: "INC-003", title: "Tài liệu SOP giá hết hiệu lực 3 ngày", module: "M24", severity: "P3",
    status: "ACKNOWLEDGED", owner: "Nguyễn Thu Hà", branchId: "HN01",
    createdAt: daysAgo(2), slaDueAt: inMin(720), related: ["DOC-SOP-012"],
    summary: "SOP giá bán đã hết hiệu lực, AI đang dùng phiên bản mới hơn. Cần lưu trữ bản cũ.",
    timeline: [{ at: daysAgo(2), who: "Kiểm toán tri thức", what: "Phát hiện tài liệu hết hạn" }],
    tasks: [{ label: "Lưu trữ & phát hành bản thay thế", done: false, owner: "Nguyễn Thu Hà" }],
    source: "knowledge.expired",
  },
];
