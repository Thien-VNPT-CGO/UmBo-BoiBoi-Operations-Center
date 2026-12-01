/**
 * Kiểm tra danh mục Haravan thật có khớp bộ alias của M30 hay không.
 * Chạy khi dev server đang mở ở cổng 5199:
 *   node scripts/verify-catalog.mjs
 */
const BASE = "http://localhost:5199/api/haravan/umbo";

const normalize = (input) =>
  String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\bko\b/g, "khong")
    .replace(/\bk\b/g, "khong")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

const targets = [
  ["Váng", "SỮA BÒ VÁNG MỚI VẮT ÍT NGỌT", ["vang moi vat", "it ngot"], []],
  ["Váng ko", "SỮA BÒ VÁNG MỚI VẮT KHÔNG ĐƯỜNG", ["vang moi vat", "khong duong"], []],
  ["Matcha", "BÒ MATCHA NHẬT BẢN", ["matcha"], []],
  ["Cacao", "BÒ CACAO DAKLAK", ["cacao"], []],
  ["Choco", "BÒ CHOCO HẠNH NHÂN", ["choco hanh nhan"], []],
  ["Dẻ", "BÒ DẺ CƯƠI", ["de cuoi"], []],
  ["Café", "BÒ CAFE RANG CỦI", ["cafe"], []],
  ["Olong", "BÒ SỮA OLONG TRÀ", ["olong"], []],
  ["Chuối", "BÒ BANANA", ["banana"], []],
  ["Mint", "BÒ MINT", ["mint"], []],
  ["Larva", "BÒ PHÔ MAI LAVA", ["pho mai lava"], []],
  ["VSC PHÔ MAI", "VÁNG SỮA CHUA PHÔ MAI", ["vang sua chua", "pho mai"], []],
  ["VSC LÁ DỨA", "VÁNG SỮA CHUA LÁ DỨA", ["vang sua chua", "la dua"], []],
  ["CHOCO BÒ NOLA", "THANH BÒ CHOCO NOLA", ["choco nola"], ["combo"]],
  ["Hộp Đựng Sữa Chua", "TÚI NHỰA", ["tui nhua"], []],
  ["Túi Giữ Nhiệt Ụm Bò", "TÚI GIỮ NHIỆT", ["tui giu nhiet"], []],
  ["Thùng Xốp Vừa", "THÙNG XỐP VỪA", ["thung xop vua"], []],
  ["Thùng xốp lớn", "THÙNG XỐP LỚN", ["thung xop lon"], []],
  ["Thùng xốp Nhỏ", "THÙNG XỐP NHỎ", ["thung xop nho"], []],
];

const products = [];
for (let page = 1; page <= 8; page += 1) {
  const res = await fetch(`${BASE}/products.json?limit=50&page=${page}`);
  if (!res.ok) {
    console.error(`HTTP ${res.status} ở trang ${page}`);
    process.exit(1);
  }
  const body = await res.json();
  const batch = Array.isArray(body.products) ? body.products : [];
  products.push(...batch);
  if (batch.length < 50) break;
}

console.log(`Đọc ${products.length} sản phẩm thật từ Haravan.`);

const variants = [];
for (const product of products) {
  for (const variant of product.variants ?? []) {
    variants.push({
      productName: product.title ?? product.name ?? "",
      variantTitle: variant.title ?? "",
      sku: variant.sku ?? "",
      id: variant.id,
      haystack: normalize(
        [product.title, product.name, variant.title, variant.sku, ...(variant.options ?? [])].join(" "),
      ),
    });
  }
}

let failures = 0;
for (const [label, productName, keys, exclude] of targets) {
  const keyMatched = variants.filter(
    (item) =>
      keys.every((key) => item.haystack.includes(key)) &&
      !exclude.some((key) => item.haystack.includes(key)),
  );
  const exactNames = keyMatched.filter((item) => normalize(item.productName) === normalize(productName));
  const hits = exactNames.length > 0 ? exactNames : keyMatched;
  if (hits.length === 1) {
    console.log(`ok   ${label} → ${hits[0].productName} / ${hits[0].variantTitle} (${hits[0].id})`);
  } else if (hits.length === 0) {
    failures += 1;
    console.log(`MISS ${label} → không khớp biến thể nào`);
  } else {
    failures += 1;
    console.log(`AMB  ${label} → ${hits.length} biến thể:`);
    for (const hit of hits.slice(0, 6)) {
      console.log(`       · ${hit.productName} / ${hit.variantTitle} (${hit.id})`);
    }
  }
}

console.log(failures === 0 ? "\nToàn bộ alias khớp đúng 1 biến thể." : `\n${failures} alias cần xem lại.`);
process.exit(failures === 0 ? 0 : 2);
