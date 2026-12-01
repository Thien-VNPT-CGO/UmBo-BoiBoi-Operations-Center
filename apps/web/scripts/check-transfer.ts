import {
  buildVariantCatalog, linesByBranch, parseMatrix, resolveDocument, validateDocument,
  type TransferSettings,
} from "../src/lib/transfer";
import { buildOfflineProducts } from "../src/data/transferCatalog";
import type { HaravanProductSummary } from "../src/lib/haravan";

const matrix: string[][] = [
  ["", "", "", "ĐẶT HÀNG NGÀY 28.11.2025", "", "", "", "", "", ""],
  ["Chi nhánh 111", "", "", "Chi nhánh 261", "", "", "Chi nhánh 130", "", ""],
  ["Tên", "SL", "ORDER", "Tên", "SL", "ORDER", "Tên", "SL", "ORDER"],
  ["Váng", "37", "39", "Váng", "59", "60", "Váng", "42", "50"],
  ["Váng ko", "15", "20", "Váng ko", "6", "36", "Váng ko", "8", "30"],
  ["Matcha", "26", "", "Matcha", "26", "26", "Matcha", "23", "23"],
  ["Cacao", "23", "", "Cacao", "23", "", "Cacao", "26", ""],
  ["Choco", "0", "", "Choco", "0", "", "Choco", "0", ""],
  ["Dẻ", "10", "26", "Dẻ", "0", "55", "Dẻ", "0", "45"],
  ["Gạo", "0", "", "Gạo", "0", "", "Gạo", "0", ""],
  ["Chum", "0", "", "Chum", "0", "", "Chum", "0", ""],
  ["Café", "10", "", "Café", "18", "", "Café", "2", ""],
  ["Olong", "24", "", "Olong", "42", "", "Olong", "26", ""],
  ["Chuối", "0", "", "Chuối", "0", "", "Chuối", "0", ""],
  ["Mint", "36", "", "Mint", "47", "", "Mint", "47", ""],
  ["Larva", "0", "", "Larva", "0", "", "Larva", "0", ""],
  ["VSC PHÔ MAI", "64", "", "VSC PHÔ MAI", "95", "", "VSC PHÔ MAI", "52", ""],
  ["VSC LÁ DỨA", "31", "", "VSC LÁ DỨA", "37", "", "VSC LÁ DỨA", "24", ""],
  ["CHOCO BÒ NOLA", "3", "", "CHOCO BÒ NOLA", "0", "", "CHOCO BÒ NOLA", "3", ""],
  ["Hộp Đựng Sữa Chua", "26", "", "Hộp Đựng Sữa Chua", "38", "", "Hộp Đựng Sữa Chua", "14", ""],
  ["Túi Giữ Nhiệt Ụm Bò", "68", "", "Túi Giữ Nhiệt Ụm Bò", "43", "", "Túi Giữ Nhiệt Ụm Bò", "57", ""],
  ["Thùng Xốp Vừa", "2", "", "Thùng Xốp Vừa", "2", "", "Thùng Xốp Vừa", "1", ""],
  ["Thùng xốp lớn", "3", "", "Thùng xốp lớn", "3", "", "Thùng xốp lớn", "5", ""],
  ["Thùng xốp Nhỏ", "0", "", "Thùng xốp Nhỏ", "0", "", "Thùng xốp Nhỏ", "0", ""],
  ["Tổng", "179", "85", "Tổng", "221", "151", "Tổng", "174", "125"],
];

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`ok  ${message}`);
};

const doc = parseMatrix(matrix);
console.log("date:", doc.date, "branches:", doc.branches.map((b) => `${b.code}:${b.rows.length}`).join(", "));
assert(doc.date === "2025-11-28", "đọc đúng ngày 28.11.2025");
assert(doc.branches.length === 3, "tách đúng 3 chi nhánh");
assert(doc.branches.every((b) => b.rows.length === 21), "mỗi chi nhánh 21 dòng sản phẩm");

const b111 = doc.branches.find((b) => b.code === "111")!;
const b261 = doc.branches.find((b) => b.code === "261")!;
const b130 = doc.branches.find((b) => b.code === "130")!;
assert(b111.rows.find((r) => r.rawName === "Váng")?.order === 39, "111 Váng ORDER = 39");
assert(b261.rows.find((r) => r.rawName === "Váng ko")?.order === 36, "261 Váng ko ORDER = 36");
assert(b130.rows.find((r) => r.rawName === "Dẻ")?.order === 45, "130 Dẻ ORDER = 45");
assert(b111.displayedOrder === 85 && b261.displayedOrder === 151 && b130.displayedOrder === 125, "đọc đúng dòng Tổng ORDER");

const products: HaravanProductSummary[] = [
  ["Váng", "SỮA BÒ VÁNG MỚI VẮT", "Ít ngọt", "v1"],
  ["Váng ko", "SỮA BÒ VÁNG MỚI VẮT", "Không đường", "v2"],
  ["Matcha", "BÒ MATCHA NHẬT BẢN", "Mặc định", "v3"],
  ["Cacao", "BÒ CACAO DAKLAK", "Mặc định", "v4"],
  ["Choco", "BÒ CHOCO HẠNH NHÂN", "Mặc định", "v5"],
  ["Dẻ", "BÒ DẺ CƯƠI", "Mặc định", "v6"],
  ["Café", "BÒ CAFE RANG CỦI", "Mặc định", "v7"],
  ["Olong", "BÒ SỮA OLONG TRÀ", "Mặc định", "v8"],
  ["Chuối", "BÒ BANANA", "Mặc định", "v9"],
  ["Mint", "BÒ MINT", "Mặc định", "v10"],
  ["Larva", "BÒ PHÔ MAI LAVA", "Mặc định", "v11"],
  ["VSC PHÔ MAI", "VÁNG SỮA CHUA PHÔ MAI", "Mặc định", "v12"],
  ["VSC LÁ DỨA", "VÁNG SỮA CHUA LÁ DỨA", "Mặc định", "v13"],
  ["Choco Nola", "THANH BÒ CHOCO NOLA", "Mặc định", "v14"],
  ["Túi nhựa", "TÚI NHỰA", "Mặc định", "v15"],
  ["Túi giữ nhiệt", "TÚI GIỮ NHIỆT", "Mặc định", "v16"],
  ["Thùng vừa", "THÙNG XỐP VỪA", "Mặc định", "v17"],
  ["Thùng lớn", "THÙNG XỐP LỚN", "Mặc định", "v18"],
  ["Thùng nhỏ", "THÙNG XỐP NHỎ", "Mặc định", "v19"],
].map(([name, productName, variantTitle, variantId]) => ({
  id: `p-${variantId}`,
  name: productName,
  sku: "",
  price: 0,
  priceMax: 0,
  compareAtPrice: 0,
  inventory: 0,
  storeKey: "umbo",
  storeLabel: "Ụm Bò Milk",
  handle: "",
  vendor: "",
  productType: "",
  tags: [],
  description: "",
  imageUrl: "",
  images: [],
  options: [],
  variants: [{
    id: variantId,
    title: variantTitle,
    sku: variantId.toUpperCase(),
    barcode: "",
    price: 0,
    compareAtPrice: 0,
    inventory: 0,
    inventoryManagement: "haravan",
    inventoryPolicy: "deny",
    weight: 0,
    weightUnit: "g",
    options: [variantTitle],
  }],
  variantCount: 1,
  inStock: true,
  inventoryTracked: true,
  publishedAt: "",
  createdAt: "",
  updatedAt: "",
  url: "",
}));

const catalog = buildVariantCatalog(products, "umbo");
assert(catalog.length === 19, "nạp đủ 19 biến thể mẫu");
assert(catalog.find((c) => c.variantId === "v1")?.haystack.includes("it ngot") === true, "Váng ít ngọt có khoá phân biệt");

const resolved = resolveDocument(doc, catalog);
const flat = resolved.flatMap((b) => b.rows);
const vang = flat.find((r) => r.branchCode === "111" && r.rawName === "Váng")!;
const vangKhong = flat.find((r) => r.branchCode === "111" && r.rawName === "Váng ko")!;
const choco = flat.find((r) => r.branchCode === "111" && r.rawName === "Choco")!;
const nola = flat.find((r) => r.branchCode === "111" && r.rawName === "CHOCO BÒ NOLA")!;
assert(vang.candidate?.variantId === "v1", "Váng → biến thể ít ngọt");
assert(vangKhong.candidate?.variantId === "v2", "Váng ko → biến thể không đường");
assert(choco.candidate?.variantId === "v5", "Choco → Bò choco hạnh nhân");
assert(nola.candidate?.variantId === "v14", "Choco Bò Nola → thanh choco nola");
assert(flat.filter((r) => r.state === "unmapped" && (r.order ?? 0) > 0).length === 0, "không còn dòng có ORDER chưa ánh xạ");
assert(flat.filter((r) => r.state === "ignored").length === 6, "Gạo/Chum được bỏ qua ở cả 3 chi nhánh");

const settings: TransferSettings = {
  mode: "transfer",
  sourceLocationId: "1",
  branchLocationIds: { "111": "2", "261": "3", "130": "4" },
  maxQty: 200,
  forWrite: false,
};
const issues = validateDocument(doc, resolved, settings);
const mismatchBranches = issues.filter((i) => i.code === "TOTAL_ORDER_MISMATCH").map((i) => i.branchCode).sort();
assert(mismatchBranches.join(",") === "130,261", "cảnh báo tổng ORDER lệch ở 261 và 130 (dòng Tổng không dùng làm nguồn)");
assert(issues.filter((i) => i.level === "block").length === 0, "không có lỗi chặn khi đã ánh xạ đủ");

const lines = linesByBranch(resolved);
assert(lines["111"].length === 3, "111 có 3 dòng cần nhập");
assert(lines["261"].length === 4, "261 có 4 dòng cần nhập");
assert(lines["130"].length === 4, "130 có 4 dòng cần nhập (gồm Matcha 23)");
assert(lines["130"].find((line) => line.productName.includes("MATCHA"))?.qty === 23, "130 nhập đúng Matcha 23 dù tổng ghi 125");
console.log("111 lines:", lines["111"].map((l) => `${l.productName}:${l.qty}`).join(" | "));
console.log("261 lines:", lines["261"].map((l) => `${l.productName}:${l.qty}`).join(" | "));
console.log("130 lines:", lines["130"].map((l) => `${l.productName}:${l.qty}`).join(" | "));

/* ---- danh mục rút gọn dùng khi không có API Haravan ---- */
const offline = buildVariantCatalog(buildOfflineProducts(), "umbo");
assert(offline.length === 19, "danh mục rút gọn có 19 sản phẩm");
const offlineResolved = resolveDocument(doc, offline);
const offlineFlat = offlineResolved.flatMap((b) => b.rows);
assert(
  offlineFlat.filter((r) => (r.order ?? 0) > 0 && r.state === "unmapped").length === 0,
  "danh mục rút gọn ánh xạ đủ mọi dòng có ORDER",
);
assert(
  offlineFlat.filter((r) => (r.order ?? 0) > 0 && r.state === "ambiguous").length === 0,
  "danh mục rút gọn không có dòng mơ hồ",
);
const offlineLines = linesByBranch(offlineResolved);
assert(offlineLines["261"].length === 4 && offlineLines["130"].length === 4, "danh mục rút gọn cho cùng số dòng như danh mục Haravan");

console.log("\nTất cả kiểm tra đã qua.");
