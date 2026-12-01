import type {
  BackupJob, ProductionPlan, ProductionBatch, Sensor, Excursion, Supplier, PurchaseOrder,
  Campaign, KnowledgeDoc, FinanceTxn, RecoCase, Ticket, Violation, User, AuditEntry, ModuleState,
} from "../lib/types";
import { minutesAgo, hoursAgo, hoursAhead, daysAgo, daysAhead } from "../lib/utils";

export const backups: BackupJob[] = [
  { id: "BKP-261126-1345", at: minutesAgo(12), kind: "INCREMENTAL", module: "Tất cả", records: 1_204_882, sizeMb: 184, checksum: "sha256:9c41…7f02", status: "VERIFIED", driveFolder: "05_INVENTORY/2026/11/26/batch_1345", durationSec: 19 },
  { id: "BKP-261126-1330", at: minutesAgo(28), kind: "INCREMENTAL", module: "Tất cả", records: 1_198_441, sizeMb: 182, checksum: "sha256:11ab…90cd", status: "VERIFIED", driveFolder: "00_SYSTEM_CONFIG/2026/11/26/batch_1330", durationSec: 21 },
  { id: "BKP-261126-1245", at: hoursAgo(1), kind: "INCREMENTAL", module: "Đơn hàng", records: 42_118, sizeMb: 62, checksum: "sha256:ee77…12aa", status: "FAILED", driveFolder: "01_ORDERS/2026/11/26/batch_1245", durationSec: 8 },
  { id: "BKP-261126-1200", at: hoursAgo(2), kind: "FULL_SNAPSHOT", module: "Tất cả", records: 1_190_220, sizeMb: 2_840, checksum: "sha256:3be0…cc41", status: "VERIFIED", driveFolder: "00_SYSTEM_CONFIG/2026/11/26/full_1200", durationSec: 412 },
  { id: "BKP-PG-261126-0400", at: hoursAgo(10), kind: "PG_BASEBACKUP", module: "PostgreSQL", records: 0, sizeMb: 5_120, checksum: "sha256:88d1…4f09", status: "VERIFIED", driveFolder: "20_DATABASE_BACKUP/2026/11/26/base_0400", durationSec: 1_120 },
  { id: "BKP-261125-0400", at: daysAgo(1), kind: "FULL_SNAPSHOT", module: "Tất cả", records: 1_182_004, sizeMb: 2_790, checksum: "sha256:71cc…bb13", status: "VERIFIED", driveFolder: "00_SYSTEM_CONFIG/2026/11/25/full_0400", durationSec: 398 },
  { id: "BKP-261124-0400", at: daysAgo(2), kind: "FULL_SNAPSHOT", module: "Tất cả", records: 1_175_611, sizeMb: 2_760, checksum: "sha256:5a02…dd90", status: "VERIFIED", driveFolder: "00_SYSTEM_CONFIG/2026/11/24/full_0400", durationSec: 405 },
  { id: "BKP-261123-0400", at: daysAgo(3), kind: "FULL_SNAPSHOT", module: "Tất cả", records: 1_169_220, sizeMb: 2_740, checksum: "sha256:2fbe…0091", status: "EXPIRED", driveFolder: "00_SYSTEM_CONFIG/2026/11/23/full_0400", durationSec: 390 },
  { id: "BKP-DRILL-261120", at: daysAgo(6), kind: "RESTORE_DRILL", module: "Cách ly", records: 1_140_882, sizeMb: 2_690, checksum: "sha256:c012…8aa7", status: "VERIFIED", driveFolder: "20_DATABASE_BACKUP/drills/2026/11/20", durationSec: 2_640 },
];

export const productionPlans: ProductionPlan[] = [
  { id: "PLAN-2711", date: daysAhead(1), sku: "UMB-SUA-02", product: "Sữa bắp 1L", demand: 980, committed: 640, available: 320, suggested: 720, capacityUsed: 88, status: "PENDING_APPROVAL", shift: "Ca 1 · 05:00–13:00", line: "L1" },
  { id: "PLAN-2711-B", date: daysAhead(1), sku: "UMB-SUA-01", product: "Sữa tươi nguyên chất 1L", demand: 1_180, committed: 820, available: 460, suggested: 900, capacityUsed: 92, status: "PENDING_APPROVAL", shift: "Ca 1 · 05:00–13:00", line: "L2" },
  { id: "PLAN-2711-C", date: daysAhead(1), sku: "UMB-SUA-03", product: "Sữa dâu 1L", demand: 640, committed: 410, available: 180, suggested: 520, capacityUsed: 76, status: "PENDING_APPROVAL", shift: "Ca 2 · 13:00–21:00", line: "L1" },
  { id: "PLAN-2711-D", date: daysAhead(1), sku: "UMB-HAT-05", product: "Sữa hạt óc chó 1L", demand: 420, committed: 280, available: 96, suggested: 360, capacityUsed: 71, status: "PENDING_APPROVAL", shift: "Ca 2 · 13:00–21:00", line: "L2" },
  { id: "PLAN-2711-E", date: daysAhead(1), sku: "UMB-YEN-06", product: "Sữa yến mạch 1L", demand: 310, committed: 190, available: 84, suggested: 260, capacityUsed: 58, status: "PENDING_APPROVAL", shift: "Ca 2 · 13:00–21:00", line: "L3" },
  { id: "PLAN-2711-F", date: daysAhead(1), sku: "UMB-SUA-04", product: "Sữa chocolate 1L", demand: 280, committed: 160, available: 68, suggested: 230, capacityUsed: 52, status: "PENDING_APPROVAL", shift: "Ca 1 · 05:00–13:00", line: "L3" },
  { id: "PLAN-2711-G", date: daysAhead(1), sku: "UMB-CHUA-07", product: "Sữa chua uống 250ml", demand: 420, committed: 240, available: 110, suggested: 380, capacityUsed: 61, status: "PENDING_APPROVAL", shift: "Ca 3 · 21:00–05:00", line: "L1" },
  { id: "PLAN-2711-H", date: daysAhead(1), sku: "UMB-SUA-02", product: "Sữa bắp 1L", demand: 120, committed: 0, available: 0, suggested: 0, capacityUsed: 0, status: "REJECTED", shift: "Ca 3 · 21:00–05:00", line: "L3" },
];

export const productionBatches: ProductionBatch[] = [
  {
    id: "BATCH-2611-37", workOrder: "WO-2611-037", sku: "UMB-SUA-02", product: "Sữa bắp 1L", qty: 720, yieldPct: 98.2,
    status: "IN_PRODUCTION", startedAt: hoursAgo(3), exp: daysAhead(14), qa: "PENDING_INSPECTION",
    ccp: [
      { name: "Thanh trùng", value: "86.2°C / 16s", limit: "≥ 85°C / 15s", ok: true },
      { name: "Làm nguội", value: "4.1°C", limit: "≤ 5°C", ok: true },
      { name: "Đóng chai", value: "718/720", limit: "≥ 99%", ok: true },
    ],
  },
  {
    id: "BATCH-2611-36", workOrder: "WO-2611-036", sku: "UMB-SUA-01", product: "Sữa tươi nguyên chất 1L", qty: 940, yieldPct: 97.6,
    status: "QA_PENDING", startedAt: hoursAgo(8), exp: daysAhead(14), qa: "PENDING_INSPECTION",
    ccp: [
      { name: "Thanh trùng", value: "85.8°C / 16s", limit: "≥ 85°C / 15s", ok: true },
      { name: "Làm nguội", value: "3.8°C", limit: "≤ 5°C", ok: true },
      { name: "Vi sinh", value: "Chờ kết quả", limit: "Theo SOP-QA-04", ok: false },
    ],
  },
  {
    id: "BATCH-2611-35", workOrder: "WO-2611-035", sku: "UMB-HAT-05", product: "Sữa hạt óc chó 1L", qty: 360, yieldPct: 94.1,
    status: "RELEASED", startedAt: hoursAgo(14), exp: daysAhead(20), qa: "RELEASED",
    ccp: [
      { name: "Thanh trùng", value: "88.1°C / 20s", limit: "≥ 87°C / 18s", ok: true },
      { name: "Làm nguội", value: "3.4°C", limit: "≤ 5°C", ok: true },
      { name: "Vi sinh", value: "Đạt 5/5", limit: "Theo SOP-QA-04", ok: true },
    ],
  },
  {
    id: "BATCH-2611-34", workOrder: "WO-2611-034", sku: "UMB-SUA-03", product: "Sữa dâu 1L", qty: 620, yieldPct: 92.8,
    status: "ON_HOLD", startedAt: hoursAgo(20), exp: daysAhead(13), qa: "HOLD",
    ccp: [
      { name: "Thanh trùng", value: "82.4°C / 12s", limit: "≥ 85°C / 15s", ok: false },
      { name: "Làm nguội", value: "4.6°C", limit: "≤ 5°C", ok: true },
      { name: "Vi sinh", value: "Chờ tái kiểm", limit: "Theo SOP-QA-04", ok: false },
    ],
  },
  {
    id: "BATCH-2611-33", workOrder: "WO-2611-033", sku: "UMB-YEN-06", product: "Sữa yến mạch 1L", qty: 420, yieldPct: 96.4,
    status: "RELEASED", startedAt: daysAgo(1), exp: daysAhead(19), qa: "RELEASED",
    ccp: [
      { name: "Thanh trùng", value: "88.6°C / 18s", limit: "≥ 87°C / 18s", ok: true },
      { name: "Làm nguội", value: "3.1°C", limit: "≤ 5°C", ok: true },
      { name: "Vi sinh", value: "Đạt 5/5", limit: "Theo SOP-QA-04", ok: true },
    ],
  },
  {
    id: "BATCH-2611-32", workOrder: "WO-2611-032", sku: "UMB-SUA-04", product: "Sữa chocolate 1L", qty: 280, yieldPct: 90.2,
    status: "REJECTED", startedAt: daysAgo(1), exp: daysAhead(12), qa: "REJECTED",
    ccp: [
      { name: "Thanh trùng", value: "80.1°C / 10s", limit: "≥ 85°C / 15s", ok: false },
      { name: "Làm nguội", value: "5.8°C", limit: "≤ 5°C", ok: false },
      { name: "Vi sinh", value: "Không đạt", limit: "Theo SOP-QA-04", ok: false },
    ],
  },
];

export const sensors: Sensor[] = [
  { id: "SENSOR-HN-01", zone: "Kho lạnh chính HN01", branchId: "HN01", kind: "Kho lạnh", temp: 3.2, min: 2, max: 6, battery: 88, status: "ONLINE", lastSeen: minutesAgo(1), calibratedAt: daysAgo(24), series: [3.1, 3.2, 3.0, 3.3, 3.1, 3.2, 3.2, 3.4, 3.2, 3.1, 3.3, 3.2] },
  { id: "SENSOR-HN-02", zone: "Khu soạn hàng HN01", branchId: "HN01", kind: "Tủ mát", temp: 5.4, min: 2, max: 8, battery: 74, status: "ONLINE", lastSeen: minutesAgo(2), calibratedAt: daysAgo(41), series: [5.2, 5.4, 5.1, 5.6, 5.4, 5.3, 5.5, 5.4, 5.2, 5.4, 5.3, 5.4] },
  { id: "SENSOR-SG-01", zone: "Kho lạnh SG01", branchId: "SG01", kind: "Kho lạnh", temp: 3.0, min: 2, max: 6, battery: 91, status: "ONLINE", lastSeen: minutesAgo(1), calibratedAt: daysAgo(18), series: [3.0, 3.1, 2.9, 3.0, 3.2, 3.1, 3.0, 3.1, 3.0, 3.2, 3.1, 3.0] },
  { id: "SENSOR-SG-02", zone: "Tủ trưng bày SG01", branchId: "SG01", kind: "Tủ mát", temp: 9.8, min: 2, max: 6, battery: 63, status: "FAULT", lastSeen: minutesAgo(1), calibratedAt: daysAgo(55), series: [3.4, 3.6, 4.1, 5.2, 6.8, 7.9, 8.8, 9.4, 9.8, 9.7, 9.8, 9.6] },
  { id: "SENSOR-DN-01", zone: "Kho lạnh ĐN01", branchId: "DN01", kind: "Kho lạnh", temp: 3.6, min: 2, max: 6, battery: 82, status: "ONLINE", lastSeen: minutesAgo(3), calibratedAt: daysAgo(33), series: [3.5, 3.6, 3.7, 3.5, 3.6, 3.4, 3.6, 3.7, 3.6, 3.5, 3.6, 3.6] },
  { id: "SENSOR-CT-01", zone: "Kho lạnh CT01", branchId: "CT01", kind: "Kho lạnh", temp: 4.1, min: 2, max: 6, battery: 12, status: "OFFLINE", lastSeen: hoursAgo(2), calibratedAt: daysAgo(70), series: [4.0, 4.1, 4.0, 4.2, 4.1, 4.0, 4.1, 4.3, 4.1, 4.0, 4.1, 4.1] },
  { id: "SENSOR-CT-02", zone: "Tủ mát CT01", branchId: "CT01", kind: "Tủ mát", temp: 5.2, min: 2, max: 8, battery: 58, status: "CALIBRATION_DUE", lastSeen: minutesAgo(5), calibratedAt: daysAgo(186), series: [5.1, 5.2, 5.0, 5.3, 5.2, 5.1, 5.2, 5.4, 5.2, 5.1, 5.2, 5.2] },
  { id: "SENSOR-TRUCK-01", zone: "Xe lạnh giao HN", branchId: "HN01", kind: "Xe lạnh", temp: 4.4, min: 2, max: 8, battery: 96, status: "STALE", lastSeen: minutesAgo(38), calibratedAt: daysAgo(12), series: [4.2, 4.3, 4.4, 4.3, 4.5, 4.4, 4.3, 4.4, 4.6, 4.4, 4.3, 4.4] },
];

export const excursions: Excursion[] = [
  { id: "EXC-2611-004", sensorId: "SENSOR-SG-02", zone: "Tủ trưng bày SG01", severity: "P0", startedAt: minutesAgo(26), durationMin: 24, maxTemp: 9.8, status: "QA_REVIEW", affectedLots: ["LOT-2611-103", "LOT-2611-107"], note: "Cửa tủ không đóng kín. Đã khóa 2 lô, chờ QA đánh giá." },
  { id: "EXC-2611-003", sensorId: "SENSOR-CT-01", zone: "Kho lạnh CT01", severity: "P2", startedAt: hoursAgo(2), durationMin: 120, maxTemp: 4.1, status: "ACKNOWLEDGED", affectedLots: ["LOT-2611-105"], note: "Mất tín hiệu 2 giờ, nhiệt độ cuối 4.1°C. Đo thủ công 4.3°C." },
  { id: "EXC-2610-018", sensorId: "SENSOR-DN-01", zone: "Kho lạnh ĐN01", severity: "P1", startedAt: daysAgo(3), durationMin: 8, maxTemp: 7.2, status: "RESOLVED", affectedLots: ["LOT-2611-109"], note: "Mất điện 8 phút, đã kiểm nghiệm lại và xuất lô." },
  { id: "EXC-2610-014", sensorId: "SENSOR-HN-01", zone: "Kho lạnh chính HN01", severity: "P1", startedAt: daysAgo(9), durationMin: 12, maxTemp: 6.8, status: "RESOLVED", affectedLots: ["LOT-2611-102"], note: "Gioăng cửa hỏng, đã sửa và hiệu chuẩn lại." },
];

export const suppliers: Supplier[] = [
  { id: "SUP-01", name: "Trang trại sữa Ba Vì", category: "Nguyên liệu sữa", rating: 4.8, otif: 96.2, leadDays: 3, payable: 128_400_000, status: "APPROVED", contact: "Nguyễn Văn Toàn", lastDelivery: hoursAgo(18) },
  { id: "SUP-02", name: "Bao bì xanh EcoPack", category: "Bao bì", rating: 4.5, otif: 92.8, leadDays: 5, payable: 42_800_000, status: "APPROVED", contact: "Trần Thị Bích", lastDelivery: daysAgo(2) },
  { id: "SUP-03", name: "Đường mía Biên Hòa", category: "Nguyên liệu phụ", rating: 4.1, otif: 88.4, leadDays: 4, payable: 18_200_000, status: "PROBATION", contact: "Lâm Quốc Huy", lastDelivery: daysAgo(5) },
  { id: "SUP-04", name: "Hạt óc chó Mỹ Golden", category: "Nguyên liệu hạt", rating: 4.7, otif: 94.1, leadDays: 7, payable: 76_500_000, status: "APPROVED", contact: "Phạm Anh Dũng", lastDelivery: daysAgo(3) },
  { id: "SUP-05", name: "Yến mạch Úc OatFarm", category: "Nguyên liệu hạt", rating: 4.4, otif: 90.6, leadDays: 6, payable: 33_100_000, status: "APPROVED", contact: "Vũ Hồng Nhung", lastDelivery: daysAgo(7) },
  { id: "SUP-06", name: "Vận tải lạnh Bắc Nam", category: "Logistics", rating: 3.9, otif: 86.5, leadDays: 2, payable: 21_400_000, status: "BLOCKED", contact: "Đỗ Văn Sơn", lastDelivery: daysAgo(12) },
];

export const purchaseOrders: PurchaseOrder[] = [
  { id: "PO-2611-024", supplierId: "SUP-01", supplierName: "Trang trại sữa Ba Vì", items: "Sữa tươi nguyên liệu 1.200L", qty: 1200, amount: 128_400_000, status: "ISSUED", eta: daysAhead(2), invoiceMatch: "PENDING", requester: "Nguyễn Thu Hà" },
  { id: "PO-2611-023", supplierId: "SUP-02", supplierName: "Bao bì xanh EcoPack", items: "Chai PET 1L + nắp", qty: 8_000, amount: 42_800_000, status: "ACKNOWLEDGED", eta: daysAhead(3), invoiceMatch: "PENDING", requester: "Nguyễn Thu Hà" },
  { id: "PO-2611-022", supplierId: "SUP-04", supplierName: "Hạt óc chó Mỹ Golden", items: "Hạt óc chó 240kg", qty: 240, amount: 76_500_000, status: "PARTIAL_RECEIPT", eta: daysAhead(1), invoiceMatch: "VARIANCE", requester: "Lý Thanh Hùng" },
  { id: "PO-2611-021", supplierId: "SUP-05", supplierName: "Yến mạch Úc OatFarm", items: "Yến mạch 180kg", qty: 180, amount: 33_100_000, status: "RECEIVED", eta: daysAgo(1), invoiceMatch: "MATCHED", requester: "Lý Thanh Hùng" },
  { id: "PO-2611-020", supplierId: "SUP-03", supplierName: "Đường mía Biên Hòa", items: "Đường mía 500kg", qty: 500, amount: 18_200_000, status: "DISPUTED", eta: daysAgo(2), invoiceMatch: "VARIANCE", requester: "Nguyễn Thu Hà" },
  { id: "PO-2611-019", supplierId: "SUP-01", supplierName: "Trang trại sữa Ba Vì", items: "Sữa tươi nguyên liệu 900L", qty: 900, amount: 96_300_000, status: "CLOSED", eta: daysAgo(5), invoiceMatch: "MATCHED", requester: "Nguyễn Thu Hà" },
  { id: "PO-2611-018", supplierId: "SUP-06", supplierName: "Vận tải lạnh Bắc Nam", items: "Chuyến lạnh HN–ĐN", qty: 1, amount: 21_400_000, status: "DISPUTED", eta: daysAgo(8), invoiceMatch: "VARIANCE", requester: "Lê Quốc Bảo" },
];

export const campaigns: Campaign[] = [
  { id: "CMP-2611-02", name: "Tuần lễ sữa hạt", channel: "Meta", status: "PENDING_APPROVAL", spend: 0, revenue: 0, roas: 0, cac: 0, conversions: 0, attribution: "INTERNAL", budget: 45_000_000, owner: "Nguyễn Mai Phương" },
  { id: "CMP-2611-01", name: "Combo sữa tươi 6 chai", channel: "Meta", status: "RUNNING", spend: 32_400_000, revenue: 118_600_000, roas: 3.66, cac: 86_000, conversions: 412, attribution: "INTERNAL", budget: 40_000_000, owner: "Nguyễn Mai Phương" },
  { id: "CMP-2610-08", name: "Back to school · sữa bắp", channel: "TikTok", status: "RUNNING", spend: 18_900_000, revenue: 51_200_000, roas: 2.71, cac: 112_000, conversions: 168, attribution: "PLATFORM", budget: 24_000_000, owner: "Nguyễn Mai Phương" },
  { id: "CMP-2610-07", name: "Khách VIP quay lại", channel: "Zalo", status: "COMPLETED", spend: 6_200_000, revenue: 41_800_000, roas: 6.74, cac: 42_000, conversions: 148, attribution: "INTERNAL", budget: 8_000_000, owner: "Nguyễn Mai Phương" },
  { id: "CMP-2610-05", name: "Thử nghiệm sữa chua", channel: "Google", status: "PAUSED", spend: 9_600_000, revenue: 12_100_000, roas: 1.26, cac: 224_000, conversions: 43, attribution: "UNATTRIBUTED", budget: 15_000_000, owner: "Nguyễn Mai Phương" },
  { id: "CMP-2610-03", name: "Remarketing giỏ bỏ quên", channel: "Meta", status: "COMPLETED", spend: 4_800_000, revenue: 26_400_000, roas: 5.5, cac: 61_000, conversions: 79, attribution: "INTERNAL", budget: 6_000_000, owner: "Nguyễn Mai Phương" },
];

export const knowledgeDocs: KnowledgeDoc[] = [
  { id: "DOC-001", title: "Thực đơn & bảng giá bán lẻ 26/11", type: "Menu", module: "M03, M05", version: 12, status: "PUBLISHED", owner: "Nguyễn Thu Hà", effective: daysAgo(2), reviewDue: daysAhead(12), chunks: 42, citations: 1_240, sensitive: "Thấp" },
  { id: "DOC-002", title: "SOP bảo quản & hướng dẫn giao lạnh", type: "SOP", module: "M06, M08, M18", version: 5, status: "PUBLISHED", owner: "Phạm Ngọc Lan", effective: daysAgo(8), reviewDue: daysAhead(22), chunks: 36, citations: 640, sensitive: "Thấp" },
  { id: "DOC-003", title: "Chính sách đổi trả & hoàn tiền", type: "Chính sách", module: "M02, M09", version: 7, status: "PUBLISHED", owner: "Đặng Thùy Dương", effective: daysAgo(15), reviewDue: daysAhead(45), chunks: 28, citations: 412, sensitive: "Trung bình" },
  { id: "DOC-004", title: "Kịch bản tư vấn ca đêm", type: "Script", module: "M03", version: 4, status: "PUBLISHED", owner: "Trần Minh Anh", effective: daysAgo(6), reviewDue: daysAhead(24), chunks: 18, citations: 880, sensitive: "Thấp" },
  { id: "DOC-005", title: "SOP-QA-04 · Kiểm nghiệm vi sinh", type: "SOP", module: "M17", version: 3, status: "PUBLISHED", owner: "Phạm Ngọc Lan", effective: daysAgo(30), reviewDue: daysAhead(60), chunks: 64, citations: 210, sensitive: "Cao" },
  { id: "DOC-006", title: "Hướng dẫn xử lý sự cố chuỗi lạnh", type: "Runbook", module: "M18, M26", version: 2, status: "PUBLISHED", owner: "Trần Quốc Việt", effective: daysAgo(20), reviewDue: daysAhead(40), chunks: 22, citations: 96, sensitive: "Trung bình" },
  { id: "DOC-007", title: "SOP giá bán sỉ 2026 (bản cũ)", type: "Chính sách", module: "M02", version: 6, status: "EXPIRED", owner: "Nguyễn Thu Hà", effective: daysAgo(190), reviewDue: daysAgo(3), chunks: 24, citations: 0, sensitive: "Trung bình" },
  { id: "DOC-008", title: "Hướng dẫn vận hành trình dựng quy trình", type: "Guide", module: "M25", version: 2, status: "IN_REVIEW", owner: "Trần Quốc Việt", effective: daysAhead(1), reviewDue: daysAhead(90), chunks: 30, citations: 0, sensitive: "Thấp" },
  { id: "DOC-009", title: "FAQ sữa hạt cho trẻ em", type: "FAQ", module: "M03, M19", version: 1, status: "DRAFT", owner: "Trần Minh Anh", effective: daysAhead(4), reviewDue: daysAhead(94), chunks: 12, citations: 0, sensitive: "Thấp" },
];

export const financeTxns: FinanceTxn[] = [
  { id: "PAY-88214", at: hoursAgo(4), kind: "PAYMENT", provider: "VNPay", ref: "VNP-2611-88214", orderId: "UMB-2611-1004", amount: 1_250_000, status: "DISCREPANCY" },
  { id: "COD-2621", at: hoursAgo(2), kind: "COD", provider: "GHN", ref: "GHN-SETTLE-2621", orderId: "UMB-2611-1008", amount: 486_000, status: "VERIFIED" },
  { id: "PAY-88210", at: hoursAgo(3), kind: "PAYMENT", provider: "VNPay", ref: "VNP-2611-88210", orderId: "UMB-2611-1009", amount: 356_000, status: "VERIFIED" },
  { id: "COD-2620", at: hoursAgo(6), kind: "COD", provider: "GHTK", ref: "GHTK-SETTLE-2620", orderId: "UMB-2611-1011", amount: 912_000, status: "VERIFIED" },
  { id: "RFD-118", at: hoursAgo(18), kind: "REFUND", provider: "VNPay", ref: "VNP-RFD-118", orderId: "UMB-2611-0988", amount: 240_000, status: "REFUNDED" },
  { id: "FEE-8891", at: hoursAgo(7), kind: "FEE", provider: "GHN", ref: "GHN-FEE-8891", amount: 86_000, status: "VERIFIED" },
  { id: "PAY-88198", at: hoursAgo(9), kind: "PAYMENT", provider: "MoMo", ref: "MOMO-2611-88198", orderId: "UMB-2611-1015", amount: 214_000, status: "VERIFIED" },
  { id: "COD-2619", at: hoursAgo(11), kind: "COD", provider: "GHN", ref: "GHN-SETTLE-2619", amount: 12_400_000, status: "DISCREPANCY" },
  { id: "PAY-88190", at: hoursAgo(13), kind: "PAYMENT", provider: "VNPay", ref: "VNP-2611-88190", orderId: "UMB-2611-1019", amount: 648_000, status: "VERIFIED" },
  { id: "FEE-8888", at: hoursAgo(15), kind: "FEE", provider: "GHTK", ref: "GHTK-FEE-8888", amount: 52_000, status: "VERIFIED" },
  { id: "PAY-88182", at: hoursAgo(20), kind: "PAYMENT", provider: "Chuyển khoản", ref: "VCB-2611-88182", orderId: "UMB-2611-1023", amount: 1_944_000, status: "PENDING" },
  { id: "RFD-117", at: hoursAgo(26), kind: "REFUND", provider: "MoMo", ref: "MOMO-RFD-117", amount: 480_000, status: "REFUNDED" },
];

export const recoCases: RecoCase[] = [
  { id: "REC-2611-004", type: "COD nhiều vận đơn / một giao dịch", amount: 12_400_000, orders: "17 vận đơn GHN", owner: "Đặng Thùy Dương", status: "INVESTIGATING", createdAt: hoursAgo(5), dueAt: hoursAhead(2), note: "Khớp chính xác 87%. Nghi gom quyết toán, cần xác nhận GHN." },
  { id: "REC-2611-003", type: "Hoàn tiền lặp", amount: 240_000, orders: "UMB-2611-0988", owner: "Đặng Thùy Dương", status: "RESOLVED", createdAt: daysAgo(1), dueAt: hoursAgo(30), note: "Đã xác minh 1 giao dịch, 1 hoàn tiền." },
  { id: "REC-2611-002", type: "Phí vận chuyển vượt báo giá", amount: 86_000, orders: "SHP-26109", owner: "Lê Quốc Bảo", status: "PROPOSED", createdAt: daysAgo(2), dueAt: hoursAhead(6), note: "GHN tính phí vượt 18k, đề xuất khiếu nại." },
  { id: "REC-2611-001", type: "Thanh toán một phần", amount: 320_000, orders: "UMB-2611-0962", owner: "Đặng Thùy Dương", status: "OPEN", createdAt: daysAgo(3), dueAt: daysAhead(1), note: "KH chuyển 50%, cần xác nhận phần còn lại." },
  { id: "REC-2610-019", type: "Sao kê trùng lô", amount: 4_800_000, orders: "Lô VCB 24/11", owner: "Đặng Thùy Dương", status: "RESOLVED", createdAt: daysAgo(4), dueAt: daysAgo(2), note: "Loại trùng mã kiểm tra, không ghi trùng." },
];

export const tickets: Ticket[] = [
  { id: "TK-2611-041", customer: "Trần Quốc Cường", subject: "Giao trễ 2 ngày · yêu cầu hoàn tiền", module: "M19", priority: "P1", status: "WAITING_APPROVAL", owner: "Hoàng Anh Tuấn", createdAt: minutesAgo(60), channel: "Facebook" },
  { id: "TK-2611-040", customer: "Nguyễn Phương Thảo", subject: "Đổi địa chỉ giao hàng", module: "M19", priority: "P2", status: "ASSIGNED", owner: "Nguyễn Bảo Châu", createdAt: minutesAgo(22), channel: "Website" },
  { id: "TK-2611-039", customer: "Lê Thị Mỹ Duyên", subject: "Hỏi thành phần sữa bắp cho bé 2 tuổi", module: "M19", priority: "P2", status: "OPEN", owner: "Trần Minh Anh", createdAt: minutesAgo(14), channel: "Zalo" },
  { id: "TK-2611-038", customer: "Đỗ Thanh Huyền", subject: "Báo giá sỉ 60 chai + hóa đơn VAT", module: "M19", priority: "P2", status: "WAITING_CUSTOMER", owner: "Nguyễn Bảo Châu", createdAt: hoursAgo(2), channel: "HaraSocial" },
  { id: "TK-2611-037", customer: "Vũ Đức Anh", subject: "Nghi ngờ dị ứng sau khi dùng sữa hạt", module: "M17", priority: "P0", status: "ASSIGNED", owner: "Phạm Ngọc Lan", createdAt: minutesAgo(48), channel: "Hotline" },
  { id: "TK-2611-036", customer: "Bùi Minh Trí", subject: "Chưa nhận được hàng dù báo giao thành công", module: "M06", priority: "P1", status: "OPEN", owner: "Đỗ Minh Khoa", createdAt: hoursAgo(4), channel: "Zalo" },
  { id: "TK-2611-035", customer: "Nguyễn Quốc Khánh", subject: "Hỏi mã giảm giá đơn đầu", module: "M19", priority: "P3", status: "CLOSED", owner: "Hoàng Anh Tuấn", createdAt: hoursAgo(6), channel: "HaraSocial" },
];

export const violations: Violation[] = [
  { id: "HR-2611-017", employee: "Hoàng Anh Tuấn", type: "Bỏ sót hội thoại vượt SLA", evidence: "7 hội thoại · 4–13 phút", status: "PENDING_REVIEW", impact: "-4.5 điểm KPI tháng", dueAt: hoursAhead(12) },
  { id: "HR-2611-016", employee: "Lê Quốc Bảo", type: "Checklist mở ca trễ", evidence: "Ảnh chụp 07:42 (quy định 07:00)", status: "EMPLOYEE_RESPONSE", impact: "Nhắc nhở · không trừ KPI", dueAt: hoursAhead(20) },
  { id: "HR-2611-015", employee: "Võ Thanh Trúc", type: "Chênh quỹ ca", evidence: "Thiếu 240.000₫ · biên bản kiểm đếm", status: "APPROVED", impact: "Đối soát tài chính, không kết luận vi phạm", dueAt: daysAhead(2) },
  { id: "HR-2611-014", employee: "Trần Minh Anh", type: "Bù công do lỗ hổng giám sát", evidence: "Mất API 12 phút 24/11", status: "SYNCED", impact: "+0.5 ngày công", dueAt: daysAgo(1) },
  { id: "HR-2611-013", employee: "Nguyễn Bảo Châu", type: "Hội thoại phản hồi chậm", evidence: "2 hội thoại chờ 6 phút", status: "CLOSED", impact: "Đã giải trình, loại trừ", dueAt: daysAgo(2) },
];

export const users: User[] = [
  { id: "U-001", name: "Nguyễn Thu Hà", email: "ha.nguyen@umbomilk.vn", role: "Quản lý vận hành", branch: "Toàn hệ thống", mfa: true, status: "ACTIVE", lastLogin: minutesAgo(4), scope: "Tất cả chi nhánh" },
  { id: "U-002", name: "Lê Hoàng Nam", email: "nam.le@umbomilk.vn", role: "Tổng giám đốc", branch: "Toàn hệ thống", mfa: true, status: "ACTIVE", lastLogin: hoursAgo(2), scope: "Toàn hệ thống" },
  { id: "U-003", name: "Trần Minh Anh", email: "anh.tran@umbomilk.vn", role: "Trưởng nhóm hội thoại", branch: "HN01", mfa: true, status: "ACTIVE", lastLogin: minutesAgo(1), scope: "HN01" },
  { id: "U-004", name: "Đỗ Minh Khoa", email: "khoa.do@umbomilk.vn", role: "Quản lý chi nhánh", branch: "SG01", mfa: false, status: "ACTIVE", lastLogin: hoursAgo(1), scope: "SG01" },
  { id: "U-005", name: "Phạm Ngọc Lan", email: "lan.pham@umbomilk.vn", role: "QA/QC", branch: "HN01", mfa: true, status: "ACTIVE", lastLogin: minutesAgo(12), scope: "HN01 + QA" },
  { id: "U-006", name: "Đặng Thùy Dương", email: "duong.dang@umbomilk.vn", role: "Kế toán", branch: "HN01", mfa: true, status: "ACTIVE", lastLogin: hoursAgo(3), scope: "HN01, SG01" },
  { id: "U-007", name: "Trần Quốc Việt", email: "viet.tran@umbomilk.vn", role: "Kỹ sư hệ thống", branch: "Toàn hệ thống", mfa: true, status: "ACTIVE", lastLogin: minutesAgo(20), scope: "Không có PII/tài chính" },
  { id: "U-008", name: "Nguyễn Mai Phương", email: "phuong.nguyen@umbomilk.vn", role: "Tiếp thị", branch: "Toàn hệ thống", mfa: false, status: "INVITED", lastLogin: "—", scope: "Tiếp thị (chưa kích hoạt)" },
  { id: "U-009", name: "Tài khoản dịch vụ AI", email: "ai-svc@umbomilk.vn", role: "Dịch vụ AI", branch: "Hệ thống", mfa: false, status: "ACTIVE", lastLogin: minutesAgo(1), scope: "Danh sách công cụ hẹp" },
  { id: "U-010", name: "Vũ Quốc Bảo", email: "bao.vu@umbomilk.vn", role: "Quản trị hệ thống", branch: "Hệ thống", mfa: true, status: "ACTIVE", lastLogin: hoursAgo(5), scope: "Toàn hệ thống" },
];

export const auditLogs: AuditEntry[] = [
  { id: "AUD-88214", at: minutesAgo(4), actor: "Nguyễn Thu Hà", action: "approval.view", object: "AP-2611-001", result: "OK", ip: "10.20.4.11" },
  { id: "AUD-88213", at: minutesAgo(9), actor: "Tác nhân bán hàng AI", action: "cart.draft.create", object: "CHAT-8848", result: "OK", ip: "svc-ai-01" },
  { id: "AUD-88212", at: minutesAgo(12), actor: "Hệ thống", action: "backup.verified", object: "BKP-261126-1345", result: "OK", ip: "worker-03" },
  { id: "AUD-88211", at: minutesAgo(18), actor: "Trần Quốc Việt", action: "integration.circuit_break", object: "INT-GHN", result: "OK", ip: "10.20.4.45" },
  { id: "AUD-88210", at: minutesAgo(26), actor: "Bộ quy tắc", action: "lot.block", object: "LOT-2611-112", result: "OK", ip: "worker-02" },
  { id: "AUD-88209", at: minutesAgo(31), actor: "Phạm Ngọc Lan", action: "quality.result.create", object: "BATCH-2611-37", result: "OK", ip: "10.20.5.19" },
  { id: "AUD-88208", at: minutesAgo(44), actor: "Đặng Thùy Dương", action: "refund.request", object: "UMB-2611-1004", result: "OK", ip: "10.20.6.7" },
  { id: "AUD-88207", at: minutesAgo(58), actor: "Hoàng Anh Tuấn", action: "chat.reply", object: "CHAT-8844", result: "DENIED", ip: "10.20.7.31" },
  { id: "AUD-88206", at: hoursAgo(1), actor: "Nguyễn Bảo Châu", action: "chat.takeover", object: "CHAT-8845", result: "OK", ip: "10.20.7.22" },
  { id: "AUD-88205", at: hoursAgo(2), actor: "Tác nhân tài chính AI", action: "reco.propose", object: "REC-2611-004", result: "OK", ip: "svc-ai-02" },
  { id: "AUD-88204", at: hoursAgo(3), actor: "Lê Quốc Bảo", action: "inventory.count.create", object: "LOT-2611-108", result: "OK", ip: "10.20.8.12" },
  { id: "AUD-88203", at: hoursAgo(3), actor: "Nguyễn Thu Hà", action: "approval.decide", object: "AP-2590", result: "OK", ip: "10.20.4.11" },
];

export const moduleStates: ModuleState[] = [
  { code: "M01", state: "ACTIVE", since: daysAgo(30) },
  { code: "M02", state: "ACTIVE", since: daysAgo(30) },
  { code: "M03", state: "ACTIVE", since: daysAgo(30), reason: "AI bán hàng ca đêm — hộp thư giả lập, chưa trực tiếp HaraSocial" },
  { code: "M04", state: "ACTIVE", since: daysAgo(30) },
  { code: "M05", state: "ACTIVE", since: daysAgo(30) },
  { code: "M06", state: "DEGRADED", since: minutesAgo(58), reason: "Cầu dao bảo vệ GHN mở, dự phòng GHTK", by: "Trần Quốc Việt" },
  { code: "M07", state: "DEGRADED", since: hoursAgo(2), reason: "Zalo OA mã truy cập sắp hết hạn, dự phòng Telegram", by: "Nguyễn Thu Hà" },
  { code: "M08", state: "ACTIVE", since: daysAgo(30) },
  { code: "M09", state: "ACTIVE", since: daysAgo(30) },
  { code: "M10", state: "ACTIVE", since: daysAgo(30) },
  { code: "M11", state: "ACTIVE", since: daysAgo(30) },
  { code: "M12", state: "ACTIVE", since: daysAgo(30) },
  { code: "M13", state: "ACTIVE", since: daysAgo(30) },
  { code: "M14", state: "ACTIVE", since: daysAgo(30) },
  { code: "M15", state: "DEGRADED", since: hoursAgo(9), reason: "Hạn mức Google Drive 92% — sao lưu nội bộ vẫn chạy", by: "Trần Quốc Việt" },
  { code: "M16", state: "ACTIVE", since: daysAgo(30) },
  { code: "M17", state: "ACTIVE", since: daysAgo(30) },
  { code: "M18", state: "ACTIVE", since: daysAgo(30) },
  { code: "M19", state: "ACTIVE", since: daysAgo(30) },
  { code: "M20", state: "ACTIVE", since: daysAgo(30) },
  { code: "M21", state: "ACTIVE", since: daysAgo(30) },
  { code: "M22", state: "ACTIVE", since: daysAgo(30) },
  { code: "M23", state: "ACTIVE", since: daysAgo(30) },
  { code: "M24", state: "ACTIVE", since: daysAgo(30) },
  { code: "M25", state: "ACTIVE", since: daysAgo(30) },
  { code: "M26", state: "ACTIVE", since: daysAgo(30) },
  { code: "M27", state: "ACTIVE", since: daysAgo(30) },
];
