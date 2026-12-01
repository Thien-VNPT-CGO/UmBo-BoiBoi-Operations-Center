import type {
  Branch, Product, Employee, Customer, Order, OrderItem, Shipment, Lot, TrackingEvent,
  ShipStatus, OrderStatus, PayStatus, ChartPoint, Brand,
} from "../lib/types";
import { rng, pick, int, hoursAgo, minutesAgo, seededSeries, daysAgo, daysAhead } from "../lib/utils";

export const TENANT = "umbo-milk";
export const CURRENT_USER = {
  name: "Nguyễn Thu Hà",
  role: "Quản lý vận hành",
  email: "ha.nguyen@umbomilk.vn",
  branch: "Toàn hệ thống",
  initials: "TH",
};

export const branches: Branch[] = [
  {
    id: "HN01", code: "HN01", name: "Ụm Bò Hà Nội — Times City", city: "Hà Nội",
    manager: "Nguyễn Thu Hà", phone: "024 3974 1122", hours: "07:00 – 22:00",
    stockValue: 486_200_000, revenueToday: 38_450_000, ordersToday: 128,
    targetMonth: 1_350_000_000, revenueMonth: 1_018_400_000, wasteRate: 1.8,
    shift: "OPEN", lat: 20.9949, lng: 105.8687,
  },
  {
    id: "SG01", code: "SG01", name: "Ụm Bò Sài Gòn — Quận 3", city: "TP. Hồ Chí Minh",
    manager: "Đỗ Minh Khoa", phone: "028 3820 4455", hours: "06:30 – 22:30",
    stockValue: 612_800_000, revenueToday: 52_210_000, ordersToday: 171,
    targetMonth: 1_620_000_000, revenueMonth: 1_284_900_000, wasteRate: 2.3,
    shift: "OPEN", lat: 10.7868, lng: 106.6872,
  },
  {
    id: "DN01", code: "DN01", name: "Ụm Bò Đà Nẵng — Hải Châu", city: "Đà Nẵng",
    manager: "Võ Thanh Trúc", phone: "0236 3822 771", hours: "07:00 – 21:30",
    stockValue: 268_500_000, revenueToday: 21_430_000, ordersToday: 74,
    targetMonth: 780_000_000, revenueMonth: 592_300_000, wasteRate: 1.4,
    shift: "OPEN", lat: 16.0678, lng: 108.2208,
  },
  {
    id: "CT01", code: "CT01", name: "Ụm Bò Cần Thơ — Ninh Kiều", city: "Cần Thơ",
    manager: "Bùi Gia Hân", phone: "0292 3736 889", hours: "07:00 – 21:00",
    stockValue: 174_300_000, revenueToday: 14_760_000, ordersToday: 51,
    targetMonth: 620_000_000, revenueMonth: 438_700_000, wasteRate: 2.9,
    shift: "CLOSING", lat: 10.0452, lng: 105.7469,
  },
];

export const brands: { id: Brand; code: string; name: string; short: string; category: string; haravan: string; color: string; tone: string; note: string }[] = [
  {
    id: "UMBO", code: "UMBO", name: "Ụm Bò Milk", short: "Ụm Bò", category: "Sữa tươi & sữa hạt",
    haravan: "haravan-umbo", color: "#e8618c", tone: "brand",
    note: "Thương hiệu chủ lực · 7 SKU đang kinh doanh",
  },
  {
    id: "BOIBOI", code: "BOIBOI", name: "Bối Bối", short: "Bối Bối", category: "Bánh & sữa chua",
    haravan: "haravan-boiboi", color: "#7c5cff", tone: "violet",
    note: "Thương hiệu thứ hai · 5 SKU, dùng chung kho và vận chuyển",
  },
];

export const brandById = Object.fromEntries(brands.map((b) => [b.id, b])) as Record<Brand, (typeof brands)[number]>;
export const brandLabel = (b: Brand) => brandById[b]?.name ?? b;

export const products: Product[] = [
  { id: "P01", sku: "UMB-SUA-01", name: "Sữa tươi nguyên chất", variant: "1L", brand: "UMBO", version: "v3.2", status: "ACTIVE", price: 42_000, cost: 26_500, unit: "chai", shelfLifeDays: 14, color: "#f3a7c0" },
  { id: "P02", sku: "UMB-SUA-02", name: "Sữa bắp", variant: "1L", brand: "UMBO", version: "v2.8", status: "ACTIVE", price: 45_000, cost: 28_000, unit: "chai", shelfLifeDays: 14, color: "#f6c453" },
  { id: "P03", sku: "UMB-SUA-03", name: "Sữa dâu", variant: "1L", brand: "UMBO", version: "v2.4", status: "ACTIVE", promo: "Mua 2 tặng 1 ly 250ml", price: 48_000, cost: 30_500, unit: "chai", shelfLifeDays: 14, color: "#ef6f8e" },
  { id: "P04", sku: "UMB-SUA-04", name: "Sữa chocolate", variant: "1L", brand: "UMBO", version: "v1.9", status: "ACTIVE", price: 48_000, cost: 31_000, unit: "chai", shelfLifeDays: 14, color: "#a06a4a" },
  { id: "P05", sku: "UMB-HAT-05", name: "Sữa hạt óc chó", variant: "1L", brand: "UMBO", version: "v1.6", status: "ACTIVE", price: 65_000, cost: 42_000, unit: "chai", shelfLifeDays: 21, color: "#c9a27a" },
  { id: "P06", sku: "UMB-YEN-06", name: "Sữa yến mạch", variant: "1L", brand: "UMBO", version: "v1.3", status: "ACTIVE", price: 58_000, cost: 36_500, unit: "chai", shelfLifeDays: 21, color: "#d8c48f" },
  { id: "P07", sku: "UMB-CHUA-07", name: "Sữa chua uống men sống", variant: "250ml", brand: "UMBO", version: "v2.1", status: "ACTIVE", promo: "Combo 6 chai giảm 12%", price: 18_000, cost: 10_500, unit: "chai", shelfLifeDays: 30, color: "#b9d8f2" },
  { id: "P08", sku: "BOI-BANH-01", name: "Bánh mì sữa", variant: "ổ 220g", brand: "BOIBOI", version: "v1.4", status: "ACTIVE", price: 32_000, cost: 19_500, unit: "ổ", shelfLifeDays: 4, color: "#e0b083" },
  { id: "P09", sku: "BOI-BANH-02", name: "Croissant bơ", variant: "cái 90g", brand: "BOIBOI", version: "v1.2", status: "ACTIVE", promo: "Mua 3 tặng 1", price: 28_000, cost: 16_000, unit: "cái", shelfLifeDays: 3, color: "#e8c07d" },
  { id: "P10", sku: "BOI-SUA-01", name: "Sữa chua Hy Lạp", variant: "hũ 120g", brand: "BOIBOI", version: "v2.0", status: "ACTIVE", price: 22_000, cost: 12_800, unit: "hũ", shelfLifeDays: 21, color: "#cfe3f7" },
  { id: "P11", sku: "BOI-SUA-02", name: "Sữa chua trái cây", variant: "hũ 120g", brand: "BOIBOI", version: "v1.7", status: "ACTIVE", price: 24_000, cost: 14_200, unit: "hũ", shelfLifeDays: 21, color: "#f4b6c2" },
  { id: "P12", sku: "BOI-FLAN-03", name: "Bánh flan caramel", variant: "hộp 4 cái", brand: "BOIBOI", version: "v1.1", status: "PAUSED", price: 45_000, cost: 27_000, unit: "hộp", shelfLifeDays: 7, color: "#f2d18a" },
];

export const employees: Employee[] = [
  { id: "EMP001", code: "EMP-001", name: "Nguyễn Thu Hà", role: "Quản lý vận hành", branchId: "HN01", phone: "0912 334 556", shift: "08:00 – 17:00", kpi: 96.4, slaMiss: 0, chats: 0, status: "ONLINE", initials: "TH" },
  { id: "EMP002", code: "EMP-002", name: "Trần Minh Anh", role: "Nhân viên hội thoại", branchId: "HN01", phone: "0903 112 884", shift: "06:00 – 14:00", kpi: 92.1, slaMiss: 3, chats: 48, status: "ONLINE", initials: "MA" },
  { id: "EMP003", code: "EMP-003", name: "Lê Quốc Bảo", role: "Nhân viên kho", branchId: "HN01", phone: "0977 245 118", shift: "06:00 – 14:00", kpi: 88.7, slaMiss: 1, chats: 0, status: "ONLINE", initials: "QB" },
  { id: "EMP004", code: "EMP-004", name: "Phạm Ngọc Lan", role: "QA/QC", branchId: "HN01", phone: "0982 771 335", shift: "08:00 – 17:00", kpi: 97.8, slaMiss: 0, chats: 0, status: "ONLINE", initials: "NL" },
  { id: "EMP005", code: "EMP-005", name: "Đỗ Minh Khoa", role: "Quản lý chi nhánh", branchId: "SG01", phone: "0908 662 417", shift: "08:00 – 17:00", kpi: 94.2, slaMiss: 0, chats: 0, status: "ONLINE", initials: "MK" },
  { id: "EMP006", code: "EMP-006", name: "Võ Thanh Trúc", role: "Quản lý chi nhánh", branchId: "DN01", phone: "0935 441 209", shift: "08:00 – 17:00", kpi: 91.5, slaMiss: 1, chats: 0, status: "AWAY", initials: "TT" },
  { id: "EMP007", code: "EMP-007", name: "Bùi Gia Hân", role: "Quản lý chi nhánh", branchId: "CT01", phone: "0918 330 772", shift: "09:00 – 18:00", kpi: 89.9, slaMiss: 2, chats: 0, status: "ONLINE", initials: "GH" },
  { id: "EMP008", code: "EMP-008", name: "Hoàng Anh Tuấn", role: "Nhân viên hội thoại", branchId: "SG01", phone: "0977 884 120", shift: "14:00 – 22:00", kpi: 85.3, slaMiss: 7, chats: 61, status: "ONLINE", initials: "AT" },
  { id: "EMP009", code: "EMP-009", name: "Nguyễn Bảo Châu", role: "Nhân viên hội thoại", branchId: "SG01", phone: "0968 552 903", shift: "06:00 – 14:00", kpi: 93.8, slaMiss: 1, chats: 54, status: "ONLINE", initials: "BC" },
  { id: "EMP010", code: "EMP-010", name: "Trịnh Khánh Linh", role: "Nhân viên hội thoại", branchId: "HN01", phone: "0934 118 665", shift: "14:00 – 22:00", kpi: 90.6, slaMiss: 2, chats: 43, status: "AWAY", initials: "KL" },
  { id: "EMP011", code: "EMP-011", name: "Lý Thanh Hùng", role: "Nhân viên sản xuất", branchId: "HN01", phone: "0983 224 117", shift: "05:00 – 13:00", kpi: 87.4, slaMiss: 0, chats: 0, status: "ONLINE", initials: "TH" },
  { id: "EMP012", code: "EMP-012", name: "Đặng Thùy Dương", role: "Kế toán", branchId: "HN01", phone: "0906 771 442", shift: "08:00 – 17:00", kpi: 95.1, slaMiss: 0, chats: 0, status: "ONLINE", initials: "TD" },
  { id: "EMP013", code: "EMP-013", name: "Trần Quốc Việt", role: "Kỹ sư hệ thống", branchId: "HN01", phone: "0912 008 771", shift: "09:00 – 18:00", kpi: 93.0, slaMiss: 0, chats: 0, status: "ONLINE", initials: "QV" },
  { id: "EMP014", code: "EMP-014", name: "Nguyễn Mai Phương", role: "Tiếp thị", branchId: "HN01", phone: "0977 663 209", shift: "08:00 – 17:00", kpi: 90.2, slaMiss: 0, chats: 0, status: "OFF", initials: "MP" },
];

export const customers: Customer[] = [
  { id: "C001", code: "KH-1021", name: "Nguyễn Phương Thảo", phone: "0912345678", email: "thaonguyen@gmail.com", tier: "Kim cương", city: "Hà Nội", orders: 34, spend: 4_280_000, lastOrder: minutesAgo(42), consent: true, segment: "VIP / Trung thành", joined: daysAgo(420) },
  { id: "C002", code: "KH-1188", name: "Trần Quốc Cường", phone: "0987654321", email: "cuongtran@outlook.com", tier: "Vàng", city: "TP. Hồ Chí Minh", orders: 18, spend: 2_140_000, lastOrder: hoursAgo(2), consent: true, segment: "Trung thành", joined: daysAgo(260) },
  { id: "C003", code: "KH-1240", name: "Lê Thị Mỹ Duyên", phone: "0905123456", email: "duyenle@gmail.com", tier: "Bạc", city: "Đà Nẵng", orders: 7, spend: 790_000, lastOrder: hoursAgo(5), consent: true, segment: "Tiềm năng", joined: daysAgo(120) },
  { id: "C004", code: "KH-1301", name: "Phạm Hoàng Nam", phone: "0938111222", email: "nampham@gmail.com", tier: "Mới", city: "Hà Nội", orders: 2, spend: 185_000, lastOrder: minutesAgo(18), consent: false, segment: "Mới", joined: daysAgo(9) },
  { id: "C005", code: "KH-1067", name: "Đỗ Thanh Huyền", phone: "0977222333", email: "huyendo@gmail.com", tier: "Kim cương", city: "TP. Hồ Chí Minh", orders: 41, spend: 5_120_000, lastOrder: hoursAgo(1), consent: true, segment: "VIP / Trung thành", joined: daysAgo(610) },
  { id: "C006", code: "KH-1377", name: "Bùi Minh Trí", phone: "0919333444", email: "tribui@gmail.com", tier: "Bạc", city: "Cần Thơ", orders: 9, spend: 1_020_000, lastOrder: hoursAgo(7), consent: true, segment: "Tiềm năng", joined: daysAgo(150) },
  { id: "C007", code: "KH-1410", name: "Ngô Thùy Linh", phone: "0903444555", email: "linhngo@gmail.com", tier: "Vàng", city: "Hà Nội", orders: 15, spend: 1_760_000, lastOrder: daysAgo(3), consent: true, segment: "Trung thành", joined: daysAgo(230) },
  { id: "C008", code: "KH-1455", name: "Vũ Đức Anh", phone: "0987555666", email: "anhvu@gmail.com", tier: "Mới", city: "TP. Hồ Chí Minh", orders: 1, spend: 96_000, lastOrder: minutesAgo(9), consent: true, segment: "Mới", joined: daysAgo(4) },
  { id: "C009", code: "KH-1099", name: "Trịnh Ngọc Mai", phone: "0912666777", email: "maitrinh@gmail.com", tier: "Kim cương", city: "Hà Nội", orders: 29, spend: 3_640_000, lastOrder: hoursAgo(4), consent: true, segment: "VIP / Trung thành", joined: daysAgo(360) },
  { id: "C010", code: "KH-1502", name: "Lý Gia Bảo", phone: "0938777888", email: "baoly@gmail.com", tier: "Bạc", city: "Đà Nẵng", orders: 6, spend: 710_000, lastOrder: daysAgo(11), consent: false, segment: "Ngủ đông", joined: daysAgo(95) },
  { id: "C011", code: "KH-1518", name: "Hoàng Nhật Minh", phone: "0909888999", email: "minhhoang@gmail.com", tier: "Vàng", city: "Cần Thơ", orders: 12, spend: 1_390_000, lastOrder: hoursAgo(9), consent: true, segment: "Trung thành", joined: daysAgo(200) },
  { id: "C012", code: "KH-1560", name: "Đặng Thu Hương", phone: "0977999000", email: "huongdang@gmail.com", tier: "Mới", city: "Hà Nội", orders: 3, spend: 264_000, lastOrder: minutesAgo(26), consent: true, segment: "Mới", joined: daysAgo(21) },
  { id: "C013", code: "KH-1582", name: "Nguyễn Quốc Khánh", phone: "0912111222", email: "khanhnq@gmail.com", tier: "Bạc", city: "TP. Hồ Chí Minh", orders: 8, spend: 880_000, lastOrder: daysAgo(6), consent: true, segment: "Tiềm năng", joined: daysAgo(140) },
  { id: "C014", code: "KH-1610", name: "Trần Bảo Ngọc", phone: "0988333444", email: "ngoctran@gmail.com", tier: "Vàng", city: "Hà Nội", orders: 16, spend: 1_910_000, lastOrder: hoursAgo(6), consent: true, segment: "Trung thành", joined: daysAgo(310) },
  { id: "C015", code: "KH-1644", name: "Phan Thanh Tùng", phone: "0905444555", email: "tungphan@gmail.com", tier: "Mới", city: "Đà Nẵng", orders: 2, spend: 154_000, lastOrder: minutesAgo(55), consent: false, segment: "Mới", joined: daysAgo(12) },
  { id: "C016", code: "KH-1688", name: "Võ Minh Thư", phone: "0934555666", email: "thuvo@gmail.com", tier: "Kim cương", city: "TP. Hồ Chí Minh", orders: 37, spend: 4_720_000, lastOrder: hoursAgo(3), consent: true, segment: "VIP / Trung thành", joined: daysAgo(500) },
];

const notePool = [
  "Khách dặn giao sau 18h, gọi trước 15 phút.",
  "Đơn ca đêm — không tạo vận đơn trước 07:00.",
  "Yêu cầu đóng thùng xốp giữ lạnh.",
  "Khách VIP, ưu tiên xử lý trong ca.",
  "Đã xác nhận qua Zalo, lưu bằng chứng hội thoại.",
  "Địa chỉ có cổng bảo vệ, liên hệ lễ tân.",
];
const tagPool = ["Giao lạnh", "Khách VIP", "Ca đêm", "Gấp", "Quà tặng", "Đơn sỉ", "Sinh nhật", "Giữ hàng"];

function makeItems(r: () => number, brand: Brand): OrderItem[] {
  const pool = products.filter((p) => p.brand === brand);
  const n = int(r, 1, 3);
  const chosen = new Set<number>();
  const items: OrderItem[] = [];
  for (let i = 0; i < n; i++) {
    let idx = int(r, 0, pool.length - 1);
    let guard = 0;
    while (chosen.has(idx) && guard++ < 6) idx = int(r, 0, pool.length - 1);
    chosen.add(idx);
    const p = pool[idx];
    const qty = int(r, 1, 4);
    items.push({ sku: p.sku, name: `${p.name} ${p.variant}`, qty, price: p.price });
  }
  return items;
}

const orderStatuses: OrderStatus[] = [
  "FULFILLED", "FULFILLED", "FULFILLED", "FULFILLED", "PROCESSING", "PROCESSING",
  "CONFIRMED", "CONFIRMED", "READY_TO_SHIP", "READY_TO_SHIP", "AWAITING_CUSTOMER", "CANCELLED",
];
const channels: Order["channel"][] = ["Haravan", "Haravan", "Website", "AI Chat", "AI Chat", "Zalo", "Điện thoại"];

function shippingFor(orderStatus: OrderStatus, r: () => number): ShipStatus {
  if (orderStatus === "CANCELLED" || orderStatus === "DRAFT" || orderStatus === "AWAITING_CUSTOMER") return "NOT_BOOKED";
  if (orderStatus === "FULFILLED") {
    const roll = r();
    return roll > 0.17 ? "DELIVERED" : roll > 0.1 ? "FAILED_DELIVERY" : roll > 0.05 ? "RETURNING" : "RETURNED";
  }
  if (orderStatus === "READY_TO_SHIP") return r() > 0.6 ? "BOOKED" : "NOT_BOOKED";
  return pick(r, ["BOOKED", "PICKED_UP", "IN_TRANSIT", "DELIVERING", "PICKUP_PENDING"] as ShipStatus[]);
}

export const orders: Order[] = (() => {
  const r = rng(20261126);
  const list: Order[] = [];
  for (let i = 0; i < 46; i++) {
    const customer = customers[int(r, 0, customers.length - 1)];
    const branch = branches.find((b) => b.city === customer.city) ?? branches[int(r, 0, 3)];
    const brand: Brand = r() > 0.36 ? "UMBO" : "BOIBOI";
    const status = pick(r, orderStatuses);
    const items = makeItems(r, brand);
    const total = items.reduce((s, it) => s + it.price * it.qty, 0);
    const channel = pick(r, channels);
    const createdAt = i < 10 ? minutesAgo(2 + i * 3) : i < 24 ? hoursAgo(1 + (i - 10) * 0.4) : hoursAgo(6 + (i - 24) * 0.8);
    const payment: PayStatus =
      status === "CANCELLED" ? "REFUNDED"
        : status === "FULFILLED" ? (r() > 0.22 ? "PAID" : "UNPAID")
          : status === "AWAITING_CUSTOMER" ? "UNPAID"
            : pick(r, ["PAID", "PAID", "UNPAID", "PARTIAL"] as PayStatus[]);
    const shipping = shippingFor(status, r);
    list.push({
      id: `${brand === "UMBO" ? "UMB" : "BOI"}-2611-${1001 + i}`,
      haravanId: `HV26${String(88011 + i)}`,
      brand,
      customerId: customer.id,
      branchId: branch.id,
      channel,
      status,
      payment,
      shipping,
      items,
      total,
      cod: payment === "UNPAID" || payment === "PARTIAL" ? Math.round(total * (payment === "PARTIAL" ? 0.5 : 0.9)) : 0,
      createdAt,
      risk: r() > 0.9 ? "HIGH" : r() > 0.72 ? "MEDIUM" : "LOW",
      note: r() > 0.55 ? pick(r, notePool) : undefined,
      tags: Array.from(new Set([pick(r, tagPool), r() > 0.7 ? pick(r, tagPool) : ""])).filter(Boolean),
      correlationId: `corr-${String(7600 + i)}`,
    });
  }
  return list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
})();

export const orderStats = {
  totalToday: 424,
  fulfilled: orders.filter((o) => o.status === "FULFILLED").length,
  byStatus: orderStatuses.reduce<Record<string, number>>((acc, s) => {
    acc[s] = (acc[s] ?? 0) + orders.filter((o) => o.status === s).length;
    return acc;
  }, {}),
};

/* ---------- shipments ---------- */
function buildEvents(r: () => number, status: ShipStatus, at: string): TrackingEvent[] {
  const base: ShipStatus[] = ["BOOKED", "PICKUP_PENDING", "PICKED_UP", "IN_TRANSIT", "DELIVERING", "DELIVERED"];
  const raw: Record<string, string> = {
    BOOKED: "READY_TO_PICK", PICKUP_PENDING: "WAITING_PICKUP", PICKED_UP: "PICKED",
    IN_TRANSIT: "IN_TRANSIT", DELIVERING: "DELIVERING", DELIVERED: "DELIVERED",
    FAILED_DELIVERY: "DELIVERY_FAILED", RETURNING: "RETURNING", RETURNED: "RETURNED",
  };
  const events: TrackingEvent[] = [];
  const start = new Date(at).getTime();
  if (status === "NOT_BOOKED" || status === "BOOKING_PENDING") return events;
  const stopIdx = status === "FAILED_DELIVERY" ? 5 : status === "RETURNING" ? 6 : status === "RETURNED" ? 7 : Math.max(0, base.indexOf(status));
  for (let i = 0; i <= Math.min(stopIdx, base.length - 1); i++) {
    const st = base[i];
    events.push({
      at: new Date(start + i * 3600000 * (0.8 + r())).toISOString(),
      status: st,
      raw: raw[st] ?? st,
      note: st === "DELIVERED" ? "Giao thành công, người nhận ký xác nhận" : st === "IN_TRANSIT" ? "Đã đến trung tâm phân loại" : "Cập nhật từ đối tác vận chuyển",
      source: "carrier_webhook",
    });
  }
  if (status === "FAILED_DELIVERY") {
    events.push({ at: new Date(start + 7 * 3600000).toISOString(), status: "FAILED_DELIVERY", raw: "DELIVERY_FAILED", note: "Khách không nghe máy lần 2", source: "carrier_webhook" });
  }
  if (status === "RETURNING") {
    events.push({ at: new Date(start + 8 * 3600000).toISOString(), status: "RETURNING", raw: "RETURNING", note: "Đang chuyển hoàn về kho HN01", source: "carrier_webhook" });
  }
  if (status === "RETURNED") {
    events.push({ at: new Date(start + 10 * 3600000).toISOString(), status: "RETURNED", raw: "RETURNED", note: "Kho đã nhận, chờ QA kiểm tra", source: "warehouse_scan" });
  }
  return events;
}

export const shipments: Shipment[] = (() => {
  const r = rng(5551);
  const eligible = orders.filter((o) => o.shipping !== "NOT_BOOKED" && o.status !== "CANCELLED").slice(0, 26);
  return eligible.map((o, i) => {
    const customer = customers.find((c) => c.id === o.customerId)!;
    const carrier = pick(r, ["GHN", "GHTK", "Ahamove", "GrabExpress"] as Shipment["carrier"][]);
    const events = buildEvents(r, o.shipping, o.createdAt);
    return {
      id: `SHP-${26110 + i}`,
      orderId: o.id,
      carrier,
      service: o.shipping === "DELIVERED" ? "Giao tiêu chuẩn" : pick(r, ["Giao nhanh 2h", "Giao tiêu chuẩn", "Giao lạnh 4h"]),
      tracking: `${carrier.toUpperCase().slice(0, 3)}${String(778100 + i * 37)}`,
      status: o.shipping,
      cod: o.cod,
      fee: int(r, 18, 42) * 1000,
      coldChain: o.tags.includes("Giao lạnh") || r() > 0.6,
      pickedUpAt: events.find((e) => e.status === "PICKED_UP")?.at,
      eta: new Date(Date.now() + int(r, -40, 260) * 60000).toISOString(),
      lastEventAt: events.at(-1)?.at ?? minutesAgo(int(r, 5, 55)),
      lastVerifiedAt: minutesAgo(int(r, 1, 12)),
      attempts: o.shipping === "FAILED_DELIVERY" ? 2 : 1,
      events,
      customer: customer.name,
      address: `${customer.city === "Hà Nội" ? "Tòa nhà Times City, 458 Minh Khai" : customer.city === "TP. Hồ Chí Minh" ? "12 Trần Cao Vân, Phường 6" : customer.city === "Đà Nẵng" ? "88 Bạch Đằng, Hải Châu" : "25 Hòa Bình, Ninh Kiều"}, ${customer.city}`,
      branchId: o.branchId,
    };
  });
})();

/* ---------- lots ---------- */
export const lots: Lot[] = (() => {
  const r = rng(9101);
  const statuses: Lot["status"][] = [
    "RELEASED", "RELEASED", "RELEASED", "RELEASED", "RELEASED", "RELEASED",
    "EXPIRING", "EXPIRING", "QA_HOLD", "QA_HOLD", "QUARANTINED", "RECALL_BLOCKED", "RELEASED", "RELEASED", "DISPOSED", "RELEASED",
  ];
  return statuses.map((status, i) => {
    const p = products[i % products.length];
    const daysToExp = status === "EXPIRING" ? int(r, 3, 9) : status === "RELEASED" ? int(r, 15, 80) : int(r, 1, 25);
    return {
      id: `LOT-${2611 + i}`,
      code: `LOT-2611-${String(101 + i)}`,
      sku: p.sku,
      product: p.name,
      branchId: branches[i % 4].id,
      qty: int(r, 40, 520),
      reserved: int(r, 10, 90),
      mfg: daysAgo(int(r, 2, 20)),
      exp: daysAhead(daysToExp),
      status,
      supplierLot: `NL-${String(4400 + i)}`,
      temp: Number((2.6 + r() * 1.4).toFixed(1)),
      batchId: `BATCH-2611-${String(31 + i)}`,
    };
  });
})();

/* ---------- finance & analytics series ---------- */
export const revenue30: ChartPoint[] = (() => {
  const r = rng(771);
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86400000);
    const dow = d.getDay();
    const weekendBoost = dow === 0 || dow === 6 ? 1.18 : 1;
    const base = 108_000_000 + Math.sin(i / 4) * 8_000_000;
    return {
      label: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
      value: Math.round(base * weekendBoost + (r() - 0.5) * 16_000_000),
      value2: Math.round(base * weekendBoost * 0.62 + (r() - 0.5) * 8_000_000),
    };
  });
})();

export const revenueByBranch: ChartPoint[] = branches.map((b) => ({ label: b.code, value: b.revenueToday }));

export const hourlyOrders: ChartPoint[] = [
  { label: "06h", value: 12 }, { label: "08h", value: 34 }, { label: "10h", value: 48 },
  { label: "12h", value: 39 }, { label: "14h", value: 31 }, { label: "16h", value: 52 },
  { label: "18h", value: 66 }, { label: "20h", value: 41 }, { label: "22h", value: 18 },
];

export const topProducts = products.map((p, i) => {
  const r = rng(300 + i);
  const qty = int(r, 80, 430);
  return { ...p, sold: qty, revenue: qty * p.price, margin: ((p.price - p.cost) / p.price) * 100, share: 0 };
}).sort((a, b) => b.sold - a.sold);

/* ---------- hai thương hiệu ---------- */
export const brandRevenue: ChartPoint[] = [
  { label: "Ụm Bò", value: 98_450_000 },
  { label: "Bối Bối", value: 28_400_000 },
];

export const brandRevenue30: { label: string; points: { label: string; value: number }[] }[] = [
  {
    label: "Ụm Bò",
    points: revenue30.map((p, i) => ({ label: p.label, value: Math.round(p.value * (0.74 + Math.sin(i / 5) * 0.02)) })),
  },
  {
    label: "Bối Bối",
    points: revenue30.map((p, i) => ({ label: p.label, value: Math.round(p.value * (0.22 + Math.cos(i / 6) * 0.015)) })),
  },
];

export const brandOrderShare: ChartPoint[] = [
  { label: "Ụm Bò", value: orders.filter((o) => o.brand === "UMBO").length },
  { label: "Bối Bối", value: orders.filter((o) => o.brand === "BOIBOI").length },
];

export const warehouseZones = [
  { id: "Z1", name: "Kho lạnh chính", branch: "HN01", temp: 3.2, capacity: 78, lots: 6 },
  { id: "Z2", name: "Khu soạn hàng", branch: "HN01", temp: 5.4, capacity: 46, lots: 4 },
  { id: "Z3", name: "Kho lạnh SG", branch: "SG01", temp: 2.9, capacity: 83, lots: 5 },
  { id: "Z4", name: "Kho lạnh ĐN", branch: "DN01", temp: 3.6, capacity: 61, lots: 3 },
  { id: "Z5", name: "Kho CT", branch: "CT01", temp: 4.1, capacity: 52, lots: 2 },
  { id: "Z6", name: "Khu cách ly / QA", branch: "HN01", temp: 4.8, capacity: 34, lots: 3 },
];

export const inventoryMovements = (() => {
  const r = rng(8123);
  const kinds = ["INBOUND", "RESERVED", "PICKED", "OUTBOUND", "ADJUSTMENT", "TRANSFER", "RELEASED"];
  return Array.from({ length: 18 }, (_, i) => {
    const lot = lots[i % lots.length];
    const kind = kinds[i % kinds.length];
    return {
      id: `MOV-${String(9100 + i)}`,
      at: minutesAgo(i * 18 + 6),
      kind,
      lot: lot.code,
      sku: lot.sku,
      qty: (kind === "INBOUND" || kind === "RELEASED" ? 1 : -1) * int(r, 4, 60),
      ref: kind === "OUTBOUND" || kind === "PICKED" ? orders[i % orders.length].id : kind === "TRANSFER" ? "TRF-2611-04" : `PO-2611-${String(20 + (i % 5))}`,
      actor: i % 2 ? "Lê Quốc Bảo" : "Hệ thống FEFO",
      balanceAfter: int(r, 120, 900),
    };
  });
})();
