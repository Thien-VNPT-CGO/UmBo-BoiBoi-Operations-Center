/**
 * Danh mục chức năng con của từng phân hệ.
 *
 * Dùng cho cửa sổ cập nhật / sửa lỗi theo chức năng: IT chọn đúng chức năng
 * đang can thiệp, phần còn lại của phân hệ và các phân hệ khác vẫn chạy bình thường.
 * Mã chức năng chỉ là định danh nội bộ, không phải dữ liệu nghiệp vụ.
 */

export interface FeatureMeta {
  key: string;
  label: string;
  desc: string;
}

export const WHOLE_MODULE_FEATURE = "*";

export const MODULE_FEATURES: Record<string, FeatureMeta[]> = {
  M01: [
    { key: "overview", label: "Tổng quan KPI", desc: "Doanh thu, đơn, dòng tiền và phạm vi thương hiệu" },
    { key: "alerts", label: "Cảnh báo & bất thường", desc: "Danh sách cảnh báo ưu tiên và drill-down" },
    { key: "activity", label: "Dòng hoạt động", desc: "Nhịp vận hành và sự kiện gần nhất" },
    { key: "sync", label: "Đồng bộ dữ liệu", desc: "Làm mới đơn, khách hàng và sản phẩm" },
    { key: "export", label: "Xuất báo cáo", desc: "Xuất số liệu tổng hợp theo phạm vi" },
  ],
  M02: [
    { key: "sync", label: "Đồng bộ Haravan", desc: "Kéo đơn, khách hàng và sản phẩm" },
    { key: "filters", label: "Bộ lọc & tìm kiếm", desc: "Lọc theo trạng thái, kênh, thương hiệu" },
    { key: "create", label: "Tạo đơn thủ công", desc: "Tạo nháp và xác nhận với khách" },
    { key: "update", label: "Cập nhật trạng thái đơn", desc: "Chuyển xử lý, in phiếu soạn hàng" },
    { key: "export", label: "Đối soát & xuất dữ liệu", desc: "Xuất tệp đối soát đơn hàng" },
    { key: "detail", label: "Chi tiết đơn & liên hệ", desc: "Dòng thời gian, PII và hồ sơ khách" },
  ],
  M03: [
    { key: "inbox", label: "Hộp thư ca đêm", desc: "Hội thoại AI và bàn giao ca" },
    { key: "ai-reply", label: "AI trả lời & chốt đơn", desc: "Tra cứu tri thức, giỏ nháp" },
    { key: "handover", label: "Tiếp quản & chuyển cấp", desc: "Chuyển người thật khi cần" },
  ],
  M04: [
    { key: "monitor", label: "Giám sát hội thoại", desc: "Hộp thư trực tiếp và ca trực" },
    { key: "sla", label: "Đồng hồ SLA", desc: "Thang 3/5/10/15 phút" },
    { key: "evidence", label: "Bằng chứng & hiệu suất", desc: "Nhật ký xử lý và đánh giá" },
  ],
  M05: [
    { key: "funnel", label: "Phễu chuyển đổi", desc: "Đơn web và tỷ lệ chuyển đổi" },
    { key: "abandoned-cart", label: "Giỏ bỏ quên", desc: "Danh sách có đồng ý liên hệ" },
    { key: "payment-health", label: "Sức khỏe thanh toán", desc: "Lỗi thanh toán và cổng" },
  ],
  M06: [
    { key: "quote", label: "Báo giá vận chuyển", desc: "So sánh đơn vị và dịch vụ" },
    { key: "dispatch", label: "Điều phối & tạo vận đơn", desc: "Đặt vận chuyển một lần" },
    { key: "tracking", label: "Theo dõi vận đơn", desc: "Cập nhật trạng thái 15 phút" },
    { key: "returns", label: "Giao lại & hoàn hàng", desc: "Xử lý giao thất bại" },
  ],
  M07: [
    { key: "inbox", label: "Hộp thư thông báo", desc: "Bản chính của mọi thông báo" },
    { key: "routing", label: "Định tuyến theo mức độ", desc: "P0–P3 và người phụ trách" },
    { key: "templates", label: "Mẫu tin", desc: "Nội dung theo kênh" },
    { key: "delivery-log", label: "Nhật ký gửi", desc: "Kênh ngoài và dự phòng" },
  ],
  M08: [
    { key: "stock", label: "Tồn kho theo lô", desc: "Số lượng thực tế và giữ hàng" },
    { key: "fefo", label: "FEFO & cận hạn", desc: "Ưu tiên lô hết hạn trước" },
    { key: "reservation", label: "Giữ hàng & soạn hàng", desc: "Reservation theo đơn" },
    { key: "ledger", label: "Sổ cái kho", desc: "Biến động bất biến" },
  ],
  M09: [
    { key: "ledger", label: "Doanh thu & sổ vận hành", desc: "Doanh thu, chiết khấu, phí giao, thuế" },
    { key: "smart", label: "Gợi ý cột thông minh", desc: "AI đề xuất cột và nhận định cho kế toán" },
    { key: "cod-reconcile", label: "Đối soát COD & công nợ", desc: "Sao kê, tuổi công nợ, chênh lệch" },
    { key: "vouchers", label: "Phiếu thu – phiếu chi", desc: "Sinh phiếu từ đơn thật và in mẫu 01-TT / 02-TT" },
    { key: "refund", label: "Hoàn tiền", desc: "Người tạo – người duyệt" },
    { key: "close-period", label: "Khóa kỳ & xuất báo cáo", desc: "Chốt số và xuất PDF/CSV có logo" },
    { key: "sync", label: "Đồng bộ Haravan", desc: "Làm mới đơn thật" },
  ],
  M10: [
    { key: "accounts", label: "Tài khoản", desc: "Cấp, sửa, khóa tài khoản" },
    { key: "roles", label: "Vai trò", desc: "Nhóm quyền mặc định" },
    { key: "permissions", label: "Ma trận phân quyền", desc: "Quyền theo tài nguyên" },
    { key: "sessions", label: "Phiên & nhật ký", desc: "Đăng nhập và kiểm toán" },
  ],
  M11: [
    { key: "haravan", label: "Kết nối Haravan", desc: "Token, cửa hàng, đồng bộ" },
    { key: "webhook", label: "Webhook & realtime", desc: "SSE, chữ ký, phát lại" },
    { key: "connectors", label: "Bộ nối khác", desc: "GHN, Zalo, Drive…" },
    { key: "health", label: "Sức khỏe kết nối", desc: "Độ trễ, tần suất, lỗi" },
  ],
  M12: [
    { key: "agents", label: "Danh mục tác nhân", desc: "Mô hình, công cụ, trạng thái" },
    { key: "budget", label: "Ngân sách & chi phí", desc: "Hạn mức theo tác nhân" },
    { key: "queue", label: "Hàng đợi nhiệm vụ", desc: "Nhận, chạy, chờ duyệt" },
    { key: "guardrails", label: "Guardrail & eval", desc: "Giới hạn và đánh giá" },
    { key: "kill-switch", label: "Công tắc dừng khẩn", desc: "Dừng toàn bộ tác nhân" },
  ],
  M13: [
    { key: "queue", label: "Hàng chờ duyệt", desc: "Theo quyền và mức duyệt" },
    { key: "decide", label: "Quyết định duyệt", desc: "Duyệt, từ chối, cần bổ sung" },
    { key: "multi-level", label: "Chuỗi duyệt nhiều cấp", desc: "L1–L3 và auto-resume" },
    { key: "export", label: "Xuất hàng chờ", desc: "Tệp CSV và bằng chứng" },
  ],
  M14: [
    { key: "registry", label: "Danh mục phân hệ", desc: "Trạng thái khóa/mở toàn bộ phân hệ" },
    { key: "release-windows", label: "Cửa sổ cập nhật", desc: "Mở, kết thúc, huỷ bảo trì" },
    { key: "sync", label: "Đồng bộ Haravan", desc: "Làm mới dữ liệu kết nối" },
    { key: "dependency-map", label: "Sơ đồ phụ thuộc", desc: "Ảnh hưởng giữa phân hệ" },
  ],
  M15: [
    { key: "backup", label: "Sao lưu", desc: "Lịch và mã kiểm tra" },
    { key: "restore-drill", label: "Diễn tập khôi phục", desc: "Schema tạm và xác minh" },
    { key: "quality", label: "Chất lượng dữ liệu", desc: "Thiếu, trùng, lệch" },
    { key: "retention", label: "Thời gian lưu", desc: "Chính sách lưu trữ" },
  ],
  M16: [
    { key: "forecast", label: "Dự báo nhu cầu", desc: "Theo vị và chi nhánh" },
    { key: "bom", label: "BOM & nguyên liệu", desc: "Nhu cầu ròng" },
    { key: "work-orders", label: "Lệnh sản xuất", desc: "Mẻ và phân công" },
    { key: "capacity", label: "Công suất & hiệu suất", desc: "Tải dây chuyền" },
  ],
  M17: [
    { key: "ccp", label: "Điểm kiểm soát CCP", desc: "Ngưỡng và ghi nhận" },
    { key: "labs", label: "Kiểm nghiệm", desc: "Kết quả và lô mẫu" },
    { key: "ncr-capa", label: "NCR / CAPA", desc: "Khắc phục và phòng ngừa" },
    { key: "traceability", label: "Truy xuất & thu hồi", desc: "Từ lô tới đơn" },
  ],
  M18: [
    { key: "sensors", label: "Cảm biến nhiệt độ", desc: "Tủ mát, kho lạnh, xe lạnh" },
    { key: "excursions", label: "Vượt ngưỡng", desc: "Phát hiện và khoanh vùng" },
    { key: "calibration", label: "Hiệu chuẩn", desc: "Lịch và chứng nhận" },
    { key: "reports", label: "Báo cáo chuỗi lạnh", desc: "Tổng hợp theo khu vực" },
  ],
  M19: [
    { key: "profile360", label: "Hồ sơ 360°", desc: "Lịch sử mua và tương tác" },
    { key: "rfm", label: "Phân khúc RFM", desc: "Giá trị và tần suất" },
    { key: "consent", label: "Sổ đồng ý", desc: "Đồng ý tiếp thị" },
    { key: "campaigns", label: "Chiến dịch chăm sóc", desc: "Kịch bản và hiệu quả" },
  ],
  M20: [
    { key: "branches", label: "Hồ sơ chi nhánh", desc: "Địa chỉ, giờ, phụ trách" },
    { key: "shifts", label: "Ca trực", desc: "Lịch và bàn giao" },
    { key: "checklists", label: "Checklist vận hành", desc: "Mở/đóng ca" },
    { key: "pnl", label: "P&L chi nhánh", desc: "Doanh thu và chi phí" },
  ],
  M21: [
    { key: "suppliers", label: "Nhà cung cấp", desc: "Hồ sơ và đánh giá" },
    { key: "po", label: "Đơn mua hàng", desc: "PR/PO và phê duyệt" },
    { key: "grn", label: "Nhận hàng & QA", desc: "GRN và kiểm tra" },
    { key: "three-way-match", label: "Đối chiếu 3 chiều", desc: "PO–GRN–hóa đơn" },
  ],
  M22: [
    { key: "employees", label: "Hồ sơ nhân viên", desc: "Ánh xạ và ca" },
    { key: "kpi", label: "KPI", desc: "Chỉ tiêu và bằng chứng" },
    { key: "violations", label: "Phiếu vi phạm", desc: "Giải trình và duyệt" },
    { key: "integration", label: "Tích hợp nhân sự", desc: "Đồng bộ hệ thống ngoài" },
  ],
  M23: [
    { key: "spend", label: "Chi phí quảng cáo", desc: "Theo kênh và chiến dịch" },
    { key: "attribution", label: "Ghi nhận nguồn", desc: "Nội bộ và nền tảng" },
    { key: "cac", label: "CAC & ROAS", desc: "Hiệu quả đầu tư" },
    { key: "budget", label: "Đề xuất ngân sách", desc: "Phân bổ và duyệt" },
  ],
  M24: [
    { key: "docs", label: "Tài liệu tri thức", desc: "Thực đơn, SOP, FAQ" },
    { key: "versions", label: "Phiên bản & duyệt", desc: "Hiệu lực và thay thế" },
    { key: "rag", label: "Chỉ mục RAG", desc: "Chunk và truy hồi" },
    { key: "citations", label: "Trích dẫn & phản hồi", desc: "Nguồn và đánh giá" },
  ],
  M25: [
    { key: "canvas", label: "Bảng vẽ quy trình", desc: "Node, nút, điều kiện" },
    { key: "publish", label: "Phát hành", desc: "Kiểm tra và phiên bản" },
    { key: "runs", label: "Giám sát lượt chạy", desc: "Trạng thái và retry" },
    { key: "rollback", label: "Hoàn tác", desc: "Quay về phiên bản trước" },
  ],
  M26: [
    { key: "incidents", label: "Hộp thư sự cố", desc: "Mở, xác nhận, xử lý" },
    { key: "severity", label: "Mức độ & SLA", desc: "P0–P3 và hạn xử lý" },
    { key: "runbooks", label: "Sổ tay xử lý", desc: "Các bước và người phụ trách" },
    { key: "capa", label: "CAPA & tổng kết", desc: "Nguyên nhân gốc" },
  ],
  M27: [
    { key: "query", label: "Hỏi đáp tiếng Việt", desc: "Truy vấn ngôn ngữ tự nhiên" },
    { key: "charts", label: "Biểu đồ & so sánh", desc: "Xu hướng và kỳ" },
    { key: "forecast", label: "Dự báo", desc: "Kịch bản và độ tin cậy" },
    { key: "sources", label: "Nguồn & đề xuất", desc: "Trích dẫn và mở hồ sơ gốc" },
  ],
  M28: [
    { key: "catalog", label: "Danh mục sản phẩm", desc: "SKU, biến thể, nhãn hàng" },
    { key: "sync", label: "Đồng bộ sản phẩm", desc: "Làm mới danh mục từ Haravan" },
    { key: "pricing", label: "Giá bán & giá vốn", desc: "Lịch sử đổi giá" },
    { key: "inventory", label: "Tồn kho theo SKU", desc: "Tổng hợp biến thể" },
    { key: "performance", label: "Hiệu quả bán", desc: "Doanh số từ đơn thật" },
    { key: "export", label: "Xuất danh mục", desc: "Tệp CSV sản phẩm" },
  ],
  M29: [
    { key: "charter", label: "Hồ sơ đề án", desc: "Mục tiêu và phạm vi" },
    { key: "architecture", label: "Kiến trúc 5 lớp", desc: "Tích hợp và dữ liệu" },
    { key: "roadmap", label: "Lộ trình", desc: "5 giai đoạn" },
    { key: "risks", label: "Ma trận rủi ro", desc: "Kiểm soát trước triển khai" },
    { key: "print", label: "In / xuất PDF", desc: "Bản đề án đầy đủ" },
  ],
  M30: [
    { key: "import", label: "Nhận bảng đặt hàng", desc: "Dán, CSV/Excel hoặc OCR" },
    { key: "mapping", label: "Ánh xạ sản phẩm", desc: "Alias chính xác theo chi nhánh" },
    { key: "validate", label: "Kiểm tra số lượng", desc: "Chặn dòng thiếu ánh xạ" },
    { key: "draft", label: "Tạo phiếu nháp", desc: "Điều chuyển hoặc điều chỉnh tăng" },
    { key: "verify", label: "Đối chiếu phiếu", desc: "Đọc lại và so từng dòng" },
  ],
  M31: [
    { key: "qr", label: "Quét QR & liên kết nhóm", desc: "QR/link nhóm Zalo, gán chi nhánh" },
    { key: "inbox", label: "Hộp thư nhóm Zalo", desc: "Webhook chính thức hoặc dán tay" },
    { key: "parse", label: "Đọc tin & ánh xạ", desc: "Tách bảng, alias, biến thể Haravan" },
    { key: "automation", label: "Chính sách tự động", desc: "Ngưỡng dòng, số lượng, khớp chính xác" },
    { key: "draft", label: "Tạo phiếu nhập/điều chuyển", desc: "Chỉ tạo nháp, không nhận hàng" },
    { key: "audit", label: "Nhật ký & đối chiếu", desc: "Ai xử lý, phiếu nào đã ghi" },
  ],
  M32: [
    { key: "accounts", label: "Tài khoản Zalo & QR", desc: "Quét QR, theo dõi phiên, ngắt kết nối" },
    { key: "inbox", label: "Hộp thư tổng hợp", desc: "Mọi tài khoản Zalo trên một màn hình" },
    { key: "reply", label: "Trả lời hội thoại", desc: "Gửi tin nhắn, hình ảnh, tệp" },
    { key: "assign", label: "Phân công & ca làm", desc: "Gán hội thoại, xếp ca cho nhân viên chat" },
    { key: "channels", label: "Kênh & nhân viên", desc: "Quản lý kênh Zalo và người phụ trách" },
    { key: "bridge", label: "Cầu nối cục bộ", desc: "Kết nối zca-js chạy trên máy, không lưu cookie trên web" },
  ],
};

export function featuresOf(moduleCode: string): FeatureMeta[] {
  return MODULE_FEATURES[moduleCode] ?? [
    { key: WHOLE_MODULE_FEATURE, label: "Toàn bộ phân hệ", desc: "Khóa toàn bộ phân hệ trong thời gian cập nhật" },
  ];
}

export function featureLabel(moduleCode: string, key: string): string {
  if (key === WHOLE_MODULE_FEATURE) return "Toàn bộ phân hệ";
  return featuresOf(moduleCode).find((f) => f.key === key)?.label ?? key;
}

/** Nhãn gọn cho danh sách chức năng, tối đa 2 mục + số còn lại. */
export function featuresLabel(moduleCode: string, keys: string[]): string {
  if (keys.includes(WHOLE_MODULE_FEATURE) || keys.length === 0) return "Toàn bộ phân hệ";
  const labels = keys.map((key) => featureLabel(moduleCode, key));
  if (labels.length <= 2) return labels.join(" · ");
  return `${labels.slice(0, 2).join(" · ")} +${labels.length - 2}`;
}
