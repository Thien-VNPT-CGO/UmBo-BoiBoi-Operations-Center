/**
 * Danh mục nhập – điều chuyển sữa giữa các cửa hàng.
 *
 * Đây là nguồn cấu hình duy nhất cho:
 *  - mã chi nhánh → tên cửa hàng + từ khoá dò Haravan location;
 *  - tên viết tắt trên bảng đặt hàng → sản phẩm/biến thể Haravan.
 *
 * Quy tắc ánh xạ: khớp alias chính xác trước, sau đó mới dò theo bộ từ khoá.
 * Tuyệt đối không dùng "chứa chuỗi" đơn thuần vì "Váng" là tiền tố của
 * "Váng ko" và "Choco" là tiền tố của "Choco Bò Nola".
 */

import type { HaravanProductSummary } from "../lib/haravan";

export interface BranchDef {
  code: string;
  name: string;
  storeKey: string;
  /** Từ khoá dò location Haravan (đã bỏ dấu, chữ thường). */
  keywords: string[];
}

export const BRANCHES: BranchDef[] = [
  { code: "111", name: "111 Tôn Đản", storeKey: "umbo", keywords: ["111", "ton dan"] },
  { code: "261", name: "261 Tô Hiến Thành", storeKey: "umbo", keywords: ["261", "to hien thanh"] },
  { code: "130", name: "130 Vạn Kiếp", storeKey: "umbo", keywords: ["130", "van kiep"] },
];

export const branchByCode = (code: string) => BRANCHES.find((branch) => branch.code === code);

export type AliasGroup = "milk" | "yogurt" | "packaging" | "ignore";

export interface AliasDef {
  /** Khoá ổn định, dùng để lưu ánh xạ thủ công. */
  key: string;
  /** Tên hiển thị ngắn. */
  label: string;
  /** Tên đầy đủ trên Haravan (để đối chiếu). */
  productName: string;
  /** Các cách viết trên bảng đặt hàng. */
  aliases: string[];
  /** Bộ từ khoá bắt buộc cùng xuất hiện trong tên sản phẩm + biến thể. */
  keys: string[];
  /** Từ khoá loại trừ (ví dụ "combo") để tránh khớp nhầm gói ghép. */
  exclude?: string[];
  unit: string;
  group: AliasGroup;
}

export const ALIASES: AliasDef[] = [
  {
    key: "vang",
    label: "Váng",
    productName: "SỮA BÒ VÁNG MỚI VẮT ÍT NGỌT",
    aliases: ["Váng", "Váng ít ngọt", "Sữa bò váng ít ngọt", "Vang it ngot"],
    keys: ["vang moi vat", "it ngot"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "vang-khong-duong",
    label: "Váng ko",
    productName: "SỮA BÒ VÁNG MỚI VẮT KHÔNG ĐƯỜNG",
    aliases: ["Váng ko", "Váng không", "Váng k", "Váng không đường", "Vang khong duong"],
    keys: ["vang moi vat", "khong duong"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "matcha",
    label: "Matcha",
    productName: "BÒ MATCHA NHẬT BẢN",
    aliases: ["Matcha", "Bò matcha"],
    keys: ["matcha"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "cacao",
    label: "Cacao",
    productName: "BÒ CACAO DAKLAK",
    aliases: ["Cacao", "Bò cacao"],
    keys: ["cacao"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "choco",
    label: "Choco",
    productName: "BÒ CHOCO HẠNH NHÂN",
    aliases: ["Choco", "Bò choco", "Bò choco hạnh nhân"],
    keys: ["choco hanh nhan"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "de",
    label: "Dẻ",
    productName: "BÒ DẺ CƯỜI",
    aliases: ["Dẻ", "Bò dẻ cười", "De cuoi"],
    keys: ["de cuoi"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "cafe",
    label: "Café",
    productName: "BÒ CAFE RANG CỦI",
    aliases: ["Café", "Cafe", "Cà phê", "Bò cafe"],
    keys: ["cafe"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "olong",
    label: "Olong",
    productName: "BÒ SỮA OLONG TRÀ",
    aliases: ["Olong", "O long", "Ô long", "Bò olong"],
    keys: ["olong"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "chuoi",
    label: "Chuối",
    productName: "BÒ BANANA",
    aliases: ["Chuối", "Bò banana", "Banana"],
    keys: ["banana"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "mint",
    label: "Mint",
    productName: "BÒ MINT",
    aliases: ["Mint", "Bò mint"],
    keys: ["mint"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "larva",
    label: "Larva",
    productName: "BÒ PHÔ MAI LAVA",
    aliases: ["Larva", "Bò phô mai lava", "Phô mai lava"],
    keys: ["pho mai lava"],
    unit: "chai",
    group: "milk",
  },
  {
    key: "vsc-pho-mai",
    label: "VSC PHÔ MAI",
    productName: "VÁNG SỮA CHUA PHÔ MAI",
    aliases: ["VSC PHÔ MAI", "VSC phô mai", "Váng sữa chua phô mai"],
    keys: ["vang sua chua", "pho mai"],
    unit: "hũ",
    group: "yogurt",
  },
  {
    key: "vsc-la-dua",
    label: "VSC LÁ DỨA",
    productName: "VÁNG SỮA CHUA LÁ DỨA",
    aliases: ["VSC LÁ DỨA", "VSC lá dứa", "Váng sữa chua lá dứa"],
    keys: ["vang sua chua", "la dua"],
    unit: "hũ",
    group: "yogurt",
  },
  {
    key: "choco-bo-nola",
    label: "CHOCO BÒ NOLA",
    productName: "THANH BÒ CHOCO NOLA",
    aliases: ["CHOCO BÒ NOLA", "Choco bò nola", "Thanh bò choco nola"],
    keys: ["choco nola"],
    exclude: ["combo"],
    unit: "thanh",
    group: "packaging",
  },
  {
    key: "hop-dung-sua-chua",
    label: "Hộp Đựng Sữa Chua",
    productName: "TÚI NHỰA",
    aliases: ["Hộp Đựng Sữa Chua", "Hộp đựng sữa chua", "Túi nhựa"],
    keys: ["tui nhua"],
    unit: "cái",
    group: "packaging",
  },
  {
    key: "tui-giu-nhiet",
    label: "Túi Giữ Nhiệt Ụm Bò",
    productName: "TÚI GIỮ NHIỆT",
    aliases: ["Túi Giữ Nhiệt Ụm Bò", "Túi giữ nhiệt", "Túi giữ nhiệt ụm bò"],
    keys: ["tui giu nhiet"],
    unit: "cái",
    group: "packaging",
  },
  {
    key: "thung-xop-vua",
    label: "Thùng Xốp Vừa",
    productName: "THÙNG XỐP VỪA",
    aliases: ["Thùng Xốp Vừa", "Thùng xốp vừa"],
    keys: ["thung xop vua"],
    unit: "thùng",
    group: "packaging",
  },
  {
    key: "thung-xop-lon",
    label: "Thùng xốp lớn",
    productName: "THÙNG XỐP LỚN",
    aliases: ["Thùng xốp lớn", "Thùng Xốp Lớn"],
    keys: ["thung xop lon"],
    unit: "thùng",
    group: "packaging",
  },
  {
    key: "thung-xop-nho",
    label: "Thùng xốp Nhỏ",
    productName: "THÙNG XỐP NHỎ",
    aliases: ["Thùng xốp Nhỏ", "Thùng Xốp Nhỏ"],
    keys: ["thung xop nho"],
    unit: "thùng",
    group: "packaging",
  },
  {
    key: "gao",
    label: "Gạo",
    productName: "— bỏ qua theo cấu hình —",
    aliases: ["Gạo", "Gao"],
    keys: [],
    unit: "",
    group: "ignore",
  },
  {
    key: "chum",
    label: "Chum",
    productName: "— bỏ qua theo cấu hình —",
    aliases: ["Chum"],
    keys: [],
    unit: "",
    group: "ignore",
  },
];

export const aliasByKey = (key: string) => ALIASES.find((alias) => alias.key === key);

/**
 * Danh mục rút gọn dùng khi **không có API** Haravan.
 *
 * Mỗi alias đã cấu hình trở thành một sản phẩm một biến thể. Đủ để agent
 * Playwright tìm và chọn trên giao diện Haravan, vì agent tìm theo **tên**
 * chứ không dùng id. Không dùng danh mục này để gọi API ghi.
 */
export function buildOfflineProducts(): HaravanProductSummary[] {
  const byName = new Map<string, HaravanProductSummary>();
  for (const alias of ALIASES) {
    if (alias.group === "ignore" || byName.has(alias.productName)) continue;
    const id = `local-${alias.key}`;
    byName.set(alias.productName, {
      id,
      name: alias.productName,
      sku: "",
      price: 0,
      priceMax: 0,
      compareAtPrice: 0,
      inventory: 0,
      storeKey: "umbo",
      storeLabel: "Ụm Bò Milk",
      handle: alias.key,
      vendor: "Ụm Bò Milk",
      productType: alias.group,
      tags: ["offline-catalog"],
      description: "",
      imageUrl: "",
      images: [],
      options: [],
      variants: [{
        id: `${id}-default`,
        title: "Default Title",
        sku: "",
        barcode: "",
        price: 0,
        compareAtPrice: 0,
        inventory: 0,
        inventoryManagement: "",
        inventoryPolicy: "",
        weight: 0,
        weightUnit: "g",
        options: [],
      }],
      variantCount: 1,
      inStock: false,
      inventoryTracked: false,
      publishedAt: "",
      createdAt: "",
      updatedAt: "",
      url: "",
    });
  }
  return [...byName.values()];
}
