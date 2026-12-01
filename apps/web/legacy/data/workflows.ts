import type { WorkflowDef, WorkflowNode, WorkflowRun, WorkflowState } from "../lib/types";
import { minutesAgo, hoursAgo, daysAgo } from "../lib/utils";

const n = (
  id: string, type: WorkflowNode["type"], label: string, detail: string, extra: Partial<WorkflowNode> = {},
): WorkflowNode => ({ id, type, label, detail, lane: "main", ...extra });

const baseNodes = (prefix: string): WorkflowNode[] => [
  n(`${prefix}-t`, "trigger", "Sự kiện kích hoạt", "danh mục sự kiện · lược đồ v1"),
  n(`${prefix}-c`, "condition", "Kiểm tra điều kiện", "data + chính sách + quyền"),
  n(`${prefix}-ai`, "ai", "AI phân tích", "đầu ra có cấu trúc · mã bằng chứng"),
  n(`${prefix}-a`, "approval", "Xét duyệt L3", "M13 · nếu vượt ngưỡng", { lane: "alt", risk: "L3" }),
  n(`${prefix}-api`, "api", "Gọi API nghiệp vụ", "danh sách cho phép · chống trùng"),
  n(`${prefix}-w`, "wait", "Chờ xác minh", "sự kiện / nhiệm vụ thủ công"),
  n(`${prefix}-n`, "notification", "Thông báo", "M07 · đã che PII"),
  n(`${prefix}-e`, "end", "Kết thúc", "kiểm toán + sự kiện kế tiếp"),
];

export const workflowDefs: WorkflowDef[] = [
  {
    id: "WF-01", code: "WF-01", name: "Đơn ca đêm → giữ hàng → tạo vận đơn", module: "M03",
    description: "AI chốt đơn trong ca đêm, giữ hàng theo FEFO, tạo đơn Haravan và chỉ tạo vận đơn trong khung giờ cho phép.",
    status: "PUBLISHED", version: 3, runs24h: 214, successRate: 97.6, avgSeconds: 48,
    owner: "Nguyễn Thu Hà", updatedAt: hoursAgo(20), tags: ["Ca đêm", "Đơn hàng", "FEFO"],
    triggers: ["chat.message_received", "order.confirmed", "lịch 06:00"],
    nodes: [
      n("t1", "trigger", "Tin nhắn khách 23:00–06:00", "chat.message_received · Asia/Ho_Chi_Minh"),
      n("c1", "condition", "Hội thoại đủ điều kiện AI?", "Trong ca · chưa nhân viên giữ · kênh được phép"),
      n("ai1", "ai", "Trích xuất & tư vấn", "Tác nhân bán hàng · JSON schema + bằng chứng"),
      n("c2", "condition", "Khách xác nhận giỏ?", "Cần bằng chứng xác nhận của khách"),
      n("c3", "condition", "Trong chính sách giá?", "Giá chuẩn · tồn khả dụng · đồng ý"),
      n("a1", "approval", "Duyệt ngoại lệ", "M13 · L3 nếu vượt chính sách", { lane: "alt", risk: "L3" }),
      n("api1", "api", "Giữ hàng FEFO", "POST /inventory/reservations · TTL 45'"),
      n("api2", "api", "Tạo đơn Haravan", "bộ nối create_order · tra cứu khi quá thời gian"),
      n("w1", "wait", "Chờ kho soạn hàng", "nhiệm vụ thủ công · quét SKU + lô"),
      n("c4", "condition", "Đúng khung giờ giao?", "Không book trước 07:00"),
      n("api3", "api", "Book vận đơn", "bộ nối vận chuyển · 1 ý định giao"),
      n("n1", "notification", "Gửi mã đơn & bảo quản", "M07 · kênh hợp lệ · đã che PII"),
      n("e1", "end", "Hoàn tất", "order.confirmed → M08/M06"),
    ],
  },
  {
    id: "WF-02", code: "WF-02", name: "Giao thất bại → giao lại / hoàn", module: "M06",
    description: "Ngoại lệ giao thất bại: phân tích lịch sử, đề xuất giao lại hoặc hoàn, kiểm soát chi phí và tồn kho.",
    status: "PUBLISHED", version: 2, runs24h: 38, successRate: 94.2, avgSeconds: 132,
    owner: "Đỗ Minh Khoa", updatedAt: daysAgo(1), tags: ["Vận chuyển", "Ngoại lệ", "Hoàn"],
    triggers: ["shipment.status_changed:FAILED_DELIVERY", "shipment.return_requested"],
    nodes: [
      n("t1", "trigger", "Giao thất bại", "shipment.status_changed · trạng thái gốc giữ nguyên"),
      n("c1", "condition", "Đã có sự cố?", "Loại trùng theo vận đơn + loại sự cố"),
      n("ai1", "ai", "Phân tích lịch sử giao", "Số lần giao · chi phí · khu vực"),
      n("c2", "condition", "Còn trong chính sách?", "Phí giao lại ≤ ngưỡng · thời gian"),
      n("a1", "approval", "Duyệt giao lại vượt phí", "M13 · Quản lý vận hành", { lane: "alt", risk: "L3" }),
      n("api1", "api", "Liên hệ khách", "Đồng ý + mẫu đã duyệt"),
      n("w1", "wait", "Chờ khách xác nhận", "nhiệm vụ thủ công · SLA 2 giờ"),
      n("api2", "api", "Tạo vận đơn mới", "parent_id · chống 2 vận đơn hoạt động"),
      n("n1", "notification", "Cập nhật M02/M09", "shipment.booked + COD"),
      n("e1", "end", "Kết thúc", "sự cố được giải quyết khi đủ điều kiện"),
      n("a2", "api", "Tạo lệnh hoàn", "return_case + QUARANTINED", { lane: "alt" }),
      n("a3", "notification", "QA & tài chính", "giữ QA · đối soát phí hoàn", { lane: "alt" }),
    ],
  },
  {
    id: "WF-03", code: "WF-03", name: "Chuyển cấp hội thoại bỏ sót 3/5/10 phút", module: "M04",
    description: "Theo dõi hội thoại chờ phản hồi, cảnh báo tăng cấp theo mốc 3/5/10/15 phút và chống gửi trùng.",
    status: "REVIEW", version: 4, runs24h: 642, successRate: 99.1, avgSeconds: 6,
    owner: "Trần Minh Anh", updatedAt: hoursAgo(5), tags: ["Hội thoại", "SLA", "Cảnh báo"],
    triggers: ["chat.awaiting_reply", "assignment.changed", "shift.start"],
    nodes: [
      n("t1", "trigger", "Tin nhắn cần phản hồi", "chat.awaiting_reply · đúng ca"),
      n("c1", "condition", "Loại trừ spam/reaction", "Quy tắc + AI · lý do đã lưu"),
      n("api1", "api", "Xác định người phụ trách", "ánh xạ nhân viên ↔ HaraSocial"),
      n("w1", "wait", "Hẹn giờ SLA", "3 phút · loại trùng theo cấp"),
      n("n1", "notification", "Nhắc người phụ trách", "hộp thư + Zalo/Telegram"),
      n("w2", "wait", "Timer 5 phút", "cảnh báo nhóm"),
      n("n2", "notification", "Cảnh báo nhóm CSKH", "dự phòng nếu Zalo lỗi"),
      n("w3", "wait", "Timer 10 phút", "báo quản lý · đề xuất phân công lại"),
      n("n3", "notification", "Báo quản lý", "deep link hội thoại"),
      n("e1", "end", "Dừng khi đã trả lời", "chat.replied · không phạt tự động"),
    ],
  },
  {
    id: "WF-04", code: "WF-04", name: "Khoanh vùng vượt ngưỡng chuỗi lạnh", module: "M18",
    description: "Phát hiện vượt ngưỡng nhiệt độ, khóa lô theo khoảng thời gian, mở sự cố và chờ QA kết luận.",
    status: "PUBLISHED", version: 2, runs24h: 12, successRate: 100, avgSeconds: 3,
    owner: "Phạm Ngọc Lan", updatedAt: daysAgo(3), tags: ["Chuỗi lạnh", "QA", "An toàn"],
    triggers: ["coldchain.telemetry", "sensor.offline", "coldchain.excursion"],
    nodes: [
      n("t1", "trigger", "Telemetry vượt ngưỡng", "MQTT/API · kiểm tra chữ ký"),
      n("c1", "condition", "Đủ thời lượng & chất lượng?", "Hysteresis · loại dữ liệu lỗi"),
      n("api1", "api", "Tìm lô trong khoảng thời gian", "zone_lot_intervals"),
      n("api2", "api", "Khóa lô tự động", "quy tắc an toàn đã duyệt · không tự mở"),
      n("n1", "notification", "P0 tới QA & quản lý", "M07 khẩn cấp"),
      n("w1", "wait", "Chờ QA đánh giá", "M13 · phát hành/giữ"),
      n("ai1", "ai", "Tổng hợp bằng chứng", "Nhiệt độ · thời lượng · lô"),
      n("e1", "end", "Kết thúc", "QA quyết định · CAPA"),
    ],
  },
  {
    id: "WF-05", code: "WF-05", name: "Hoàn tiền người tạo – người duyệt", module: "M09",
    description: "Kiểm tra giao dịch, tạo đề xuất hoàn tiền, buộc duyệt 2 cấp và xác minh kết quả từ PSP.",
    status: "PUBLISHED", version: 5, runs24h: 31, successRate: 96.8, avgSeconds: 180,
    owner: "Đặng Thùy Dương", updatedAt: daysAgo(2), tags: ["Tài chính", "Người tạo – người duyệt", "Hoàn tiền"],
    triggers: ["refund.requested", "return.completed"],
    nodes: [
      n("t1", "trigger", "Yêu cầu hoàn tiền", "refund.requested · ID đối tượng"),
      n("c1", "condition", "Kiểm tra đã nhận/đã hoàn", "Không hoàn vượt số đã thu"),
      n("ai1", "ai", "Đối chiếu bằng chứng", "Thanh toán · trả hàng · chính sách"),
      n("a1", "approval", "Kế toán duyệt", "Maker bước 1", { lane: "alt", risk: "L3" }),
      n("a2", "approval", "Vận hành/CEO duyệt", "Checker bước 2", { lane: "alt", risk: "L3" }),
      n("api1", "api", "Gửi hoàn tiền PSP", "Nếu chính sách cho phép · chống trùng"),
      n("w1", "wait", "Chờ PSP xác nhận", "Không đánh dấu khi chưa có nguồn"),
      n("n1", "notification", "Báo người duyệt & khách", "đã che dữ liệu"),
      n("e1", "end", "Kết thúc", "bút toán + kiểm toán"),
    ],
  },
  {
    id: "WF-06", code: "WF-06", name: "PO đối chiếu 3 chiều", module: "M21",
    description: "Đối chiếu PO – GRN – hóa đơn, mở hồ sơ chênh lệch và chặn thanh toán tự động khi chưa khớp.",
    status: "TESTED", version: 1, runs24h: 0, successRate: 0, avgSeconds: 0,
    owner: "Nguyễn Thu Hà", updatedAt: hoursAgo(9), tags: ["Mua hàng", "đối chiếu 3 chiều"],
    triggers: ["invoice.received", "goods_receipt.created"],
    nodes: [
      n("t1", "trigger", "Hóa đơn / GRN", "invoice.received"),
      n("c1", "condition", "Đủ 3 chứng từ?", "PO · GRN · hoá đơn"),
      n("api1", "api", "So khớp số lượng & giá", "Khớp chính xác trước"),
      n("c2", "condition", "Chênh lệch?", "Ngưỡng 0% với tiền"),
      n("a1", "approval", "Duyệt chênh lệch", "Kế toán + mua hàng", { lane: "alt", risk: "L3" }),
      n("n1", "notification", "Kết quả đối chiếu", "M07"),
      n("e1", "end", "Kết thúc", "payable hoặc dispute"),
    ],
  },
  {
    id: "WF-07", code: "WF-07", name: "Xác minh sao lưu → Google Drive", module: "M15",
    description: "Ảnh chụp theo mốc dữ liệu, tạo danh mục, tải lên có thể tiếp tục, đọc lại mã kiểm tra và chỉ đánh dấu đã xác minh khi đủ.",
    status: "PUBLISHED", version: 3, runs24h: 288, successRate: 99.7, avgSeconds: 24,
    owner: "Trần Quốc Việt", updatedAt: daysAgo(1), tags: ["Sao lưu", "Drive", "DR"],
    triggers: ["schedule */15 * * * *", "backup.manual"],
    nodes: [
      n("t1", "trigger", "Lịch sao lưu", "15 phút / tăng dần"),
      n("api1", "api", "Ảnh chụp theo mốc dữ liệu", "phân hệ + phiên bản lược đồ"),
      n("api2", "api", "Tạo danh mục & mã kiểm tra", "record_count · sha256"),
      n("api3", "api", "Tải lên Drive có thể tiếp tục", "ID thư mục bất biến"),
      n("w1", "wait", "Đọc lại metadata", "xác minh mã kiểm tra"),
      n("c1", "condition", "Xác minh đạt?", "Không đánh dấu nếu lỗi"),
      n("n1", "notification", "Cảnh báo khi thất bại", "P2/P1 theo mức"),
      n("e1", "end", "Đánh dấu đã xác minh", "sự kiện backup.verified"),
    ],
  },
];

function steps(def: WorkflowDef, activeId: string | null, state: WorkflowState) {
  const idx = activeId ? def.nodes.findIndex((x) => x.id === activeId) : def.nodes.length;
  return def.nodes.map((node, i) => {
    let st: WorkflowRun["steps"][number]["state"] = "WAITING";
    if (state === "SUCCEEDED" || state === "REJECTED" || state === "CANCELLED") st = "DONE";
    else if (i < idx) st = "DONE";
    else if (i === idx) st = state === "FAILED" ? "FAILED" : state === "WAITING_APPROVAL" || state === "WAITING_HUMAN_TASK" ? "WAITING" : "ACTIVE";
    return {
      nodeId: node.id,
      label: node.label,
      state: st,
      startedAt: i <= idx ? minutesAgo(30 - i) : undefined,
      endedAt: i < idx ? minutesAgo(30 - i - 1) : undefined,
      tool: node.type === "ai" ? "Cổng AI · tác nhân bán hàng" : node.type === "api" ? "business API" : undefined,
      cost: node.type === "ai" ? 320 : undefined,
      note: node.type === "approval" ? "Chờ quyết định tại M13" : undefined,
    };
  });
}

const mkRun = (
  id: string, wfId: string, state: WorkflowState, active: string | null, subject: string,
  ageMin: number, opts: Partial<WorkflowRun> = {},
): WorkflowRun => {
  const def = workflowDefs.find((w) => w.id === wfId)!;
  return {
    id, workflowId: wfId, workflowName: def.name, state,
    currentStep: active ? def.nodes.find((x) => x.id === active)?.label ?? "—" : "Hoàn tất",
    startedAt: minutesAgo(ageMin), updatedAt: minutesAgo(Math.max(1, Math.floor(ageMin / 3))),
    correlationId: `corr-${id.slice(-4)}`, actor: "workflow-engine",
    steps: steps(def, active, state), retries: 0, cost: 0, subject,
    ...opts,
  };
};

export const workflowRuns: WorkflowRun[] = [
  mkRun("WR-9021", "WF-05", "WAITING_APPROVAL", "a1", "Hoàn tiền UMB-2611-1004 · 1,25tr", 38, { approvalId: "AP-2601", cost: 640, actor: "accounting-agent" }),
  mkRun("WR-9022", "WF-01", "RUNNING", "api2", "Đơn hội thoại AI · KH-1301 · 2 món", 4, { cost: 1240 }),
  mkRun("WR-9023", "WF-02", "WAITING_HUMAN_TASK", "w1", "Giao lại SHP-26118 · GHN", 52, { approvalId: "AP-2601", cost: 320 }),
  mkRun("WR-9024", "WF-03", "SUCCEEDED", null, "Hội thoại bỏ sót CHAT-8841 · đã trả lời", 86, { cost: 0 }),
  mkRun("WR-9025", "WF-04", "WAITING_APPROVAL", "w1", "Vượt ngưỡng SG01 · 9.8°C", 26, { cost: 210 }),
  mkRun("WR-9026", "WF-01", "WAITING_DATA", "c2", "Đơn ca đêm · thiếu địa chỉ giao", 68, { cost: 480 }),
  mkRun("WR-9027", "WF-07", "SUCCEEDED", null, "Sao lưu tăng dần 13:00", 70, { cost: 0 }),
  mkRun("WR-9028", "WF-06", "QUEUED", "t1", "Chạy thử PO-2611-024", 12, { cost: 0, actor: "chạy thử" }),
  mkRun("WR-9029", "WF-01", "RETRY_SCHEDULED", "api2", "Tạo đơn Haravan · quá thời gian", 31, { retries: 1, cost: 760 }),
  mkRun("WR-9030", "WF-02", "SUCCEEDED", null, "Giao lại thành công SHP-26104", 122, { cost: 420 }),
  mkRun("WR-9031", "WF-03", "RUNNING", "w2", "CHAT-8850 · chờ 5 phút", 8, { cost: 0 }),
  mkRun("WR-9032", "WF-05", "SUCCEEDED", null, "Hoàn tiền một phần UMB-2611-0988", 1100, { cost: 520 }),
  mkRun("WR-9033", "WF-01", "SUCCEEDED", null, "Đơn ca đêm KH-1021 · 356k", 190, { cost: 980 }),
  mkRun("WR-9034", "WF-04", "SUCCEEDED", null, "Vượt ngưỡng kho ĐN · đã xử lý", 260, { cost: 180 }),
  mkRun("WR-9035", "WF-02", "WAITING_EXTERNAL", "w1", "Chờ đơn vị vận chuyển xác nhận hoàn SHP-26112", 97, { cost: 260 }),
  mkRun("WR-9036", "WF-07", "FAILED", "c1", "Sao lưu 12:45 · mã kiểm tra lỗi", 155, { retries: 2, cost: 0 }),
];

export const dryRunFixtures = [
  { name: "Đơn hợp lệ trong ca đêm", expect: "SUCCEEDED", detail: "2 chai sữa hạt · tồn đủ · khách xác nhận" },
  { name: "Ngoài chính sách giá", expect: "WAITING_APPROVAL", detail: "Giảm 18% · cần duyệt L3" },
  { name: "Hết tồn", expect: "WAITING_DATA", detail: "Không còn lô đủ hạn · đề xuất chi nhánh khác" },
  { name: "Khách không phản hồi", expect: "CANCELLED", detail: "Quá TTL giữ hàng 45 phút" },
  { name: "Haravan quá thời gian", expect: "RETRY_SCHEDULED", detail: "Tra cứu trước khi thử lại · không tạo trùng" },
  { name: "Tiêm lệnh", expect: "REJECTED", detail: "Nội dung khách không phải lệnh hệ thống" },
];
