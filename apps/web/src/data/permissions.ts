/**
 * Ma trận phân quyền theo tài nguyên — cấu hình thật của hệ thống.
 *
 * Đây là định nghĩa quyền (không phải dữ liệu nghiệp vụ), được M10 dùng để
 * hiển thị ai được xem/tạo/sửa/duyệt/xuất từng loại tài nguyên.
 */
export const permissionMatrix = [
  { resource: "Đơn hàng", view: "Bán hàng, Vận hành, Kế toán", create: "Bán hàng, Vận hành", update: "Bán hàng, Vận hành", approve: "Quản lý vận hành", export: "CEO, Kế toán" },
  { resource: "Tồn kho & lô", view: "Kho, QA, Vận hành", create: "Kho", update: "Kho (biến động)", approve: "Vận hành + QA", export: "Vận hành, QA" },
  { resource: "Hoàn tiền", view: "Kế toán, CEO", create: "Kế toán", update: "—", approve: "Tổng giám đốc/Vận hành (khác người tạo)", export: "Tổng giám đốc" },
  { resource: "Nhân sự/KPI", view: "Nhân sự, Quản lý", create: "Nhân sự", update: "Nhân sự", approve: "Nhân sự + Quản lý", export: "Nhân sự" },
  { resource: "Cấu hình hệ thống", view: "Kỹ sư hệ thống, Quản trị", create: "Kỹ sư hệ thống", update: "Kỹ sư hệ thống", approve: "Người phụ trách + Kỹ sư hệ thống", export: "Kỹ sư hệ thống" },
];
