/**
 * Kiểm tra M31 — Zalo QR · Nhập & điều chuyển.
 *
 *   npx esbuild scripts/check-zalo.ts --bundle --platform=node --format=esm \
 *     --outfile=scripts/check-zalo.mjs --log-level=warning
 *   node scripts/check-zalo.mjs
 */
import {
  DEFAULT_ZALO_AUTOMATION, buildIntakePlan, decideIntake, parseGroupOrderText,
  parseQtyLine, parseZaloQrPayload,
  type IntakePlan, type ZaloAutomation, type ZaloGroup,
} from "../src/lib/zalo";
import { buildVariantCatalog } from "../src/lib/transfer";
import { buildOfflineProducts } from "../src/data/transferCatalog";

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`ok  ${message}`);
};

/* ------------------------------------------------------------------ */
/*  1 · QR nhóm Zalo                                                   */
/* ------------------------------------------------------------------ */

const qr1 = parseZaloQrPayload("https://zalo.me/g/ab12cd34");
assert(qr1?.groupId === "ab12cd34", "đọc QR https://zalo.me/g/<mã>");
assert(qr1?.link === "https://zalo.me/g/ab12cd34", "chuẩn hoá link nhóm");

const qr2 = parseZaloQrPayload("zalo.me/g/xyz-987");
assert(qr2?.groupId === "xyz-987", "đọc link không có https://");

const qr3 = parseZaloQrPayload("  https://zalo.app/g/abc_123  ");
assert(qr3?.groupId === "abc_123", "đọc link zalo.app và cắt khoảng trắng");

assert(parseZaloQrPayload("") === null, "QR rỗng bị từ chối");
assert(parseZaloQrPayload("zalo://login?token=abc") === null, "QR đăng nhập cá nhân bị từ chối");
assert(parseZaloQrPayload("https://facebook.com/g/abc") === null, "link ngoài Zalo bị từ chối");
assert(parseZaloQrPayload("zalo.me/g/ab") === null, "mã nhóm quá ngắn bị từ chối");

/* ------------------------------------------------------------------ */
/*  2 · Đọc dòng số lượng trong chat                                   */
/* ------------------------------------------------------------------ */

const line1 = parseQtyLine("Váng 39");
assert(line1?.name === "Váng" && line1?.order === 39 && line1?.sl === null, "“Váng 39” → Váng, ORDER 39");

const line2 = parseQtyLine("- Váng ko: 20 chai");
assert(line2?.name === "Váng ko" && line2?.order === 20, "bỏ gạch đầu dòng và đơn vị “chai”");

const line3 = parseQtyLine("Matcha 37 / 39");
assert(line3?.sl === 37 && line3?.order === 39, "“Matcha 37 / 39” → SL 37, ORDER 39");

const line4 = parseQtyLine("4. Lấy Cacao x12");
assert(line4?.name === "Cacao" && line4?.order === 12, "bỏ số thứ tự và tiền tố “Lấy”");

assert(parseQtyLine("Cảm ơn shop") === null, "dòng không có số lượng bị bỏ");
assert(parseQtyLine("Tổng 74")?.name === "Tổng", "dòng Tổng vẫn đọc được để lọc riêng");

const unknownName = parseGroupOrderText("Sữa chua: 10", "111");
assert(
  unknownName.branches[0]?.rows[0]?.rawName === "Sữa chua" && unknownName.branches[0]?.rows[0]?.order === 10,
  "tên sản phẩm lạ có dấu “:” không bị cắt thành người gửi",
);

/* ------------------------------------------------------------------ */
/*  3 · Tin nhắn chat → ParsedDocument                                 */
/* ------------------------------------------------------------------ */

const chat = [
  "Đặt hàng ngày 28/11/2025",
  "Chị Lan: Váng 39",
  "[08:15] Váng ko 20",
  "Matcha 10",
  "- Choco: 5 chai",
  "Tổng 74",
  "Cảm ơn shop",
].join("\n");

const chatDoc = parseGroupOrderText(chat, "111");
assert(chatDoc.date === "2025-11-28", "đọc ngày từ tin nhắn chat");
assert(chatDoc.branches.length === 1, "chat một chi nhánh → 1 nhánh");
const chatBranch = chatDoc.branches[0];
assert(chatBranch.code === "111", "gán đúng chi nhánh mặc định của nhóm");
assert(chatBranch.rows.length === 4, "đọc đúng 4 dòng sản phẩm, bỏ Tổng/cảm ơn");
assert(chatBranch.rows.find((row) => row.rawName === "Váng")?.order === 39, "Váng 39");
assert(chatBranch.rows.find((row) => row.rawName === "Choco")?.order === 5, "Choco 5");
assert(chatBranch.displayedOrder === 74, "đọc dòng Tổng làm số đối chiếu");

/* ------------------------------------------------------------------ */
/*  4 · Tin nhắn nhiều chi nhánh                                       */
/* ------------------------------------------------------------------ */

const multi = [
  "Chi nhánh 111",
  "Váng 30",
  "Matcha 10",
  "Chi nhánh 261",
  "Váng 40",
  "Choco 6",
  "Chi nhánh 130",
  "Váng 20",
  "Cacao 4",
].join("\n");

const multiDoc = parseGroupOrderText(multi, "111");
assert(multiDoc.branches.length === 3, "tách đúng 3 chi nhánh từ tiêu đề");
assert(multiDoc.branches.map((branch) => branch.code).join(",") === "111,261,130", "giữ đúng thứ tự chi nhánh");
assert(multiDoc.branches[1].rows.find((row) => row.rawName === "Váng")?.order === 40, "261 Váng 40");

/* ------------------------------------------------------------------ */
/*  5 · Bảng dán từ Excel                                              */
/* ------------------------------------------------------------------ */

const table = "Tên\tSL\tORDER\nVáng\t37\t39\nVáng ko\t15\t20\nMatcha\t26\t";
const tableDoc = parseGroupOrderText(table, "130");
assert(tableDoc.branches.length === 1 && tableDoc.branches[0].code === "130", "bảng không có tiêu đề → chi nhánh nhóm");
assert(tableDoc.branches[0].rows.find((row) => row.rawName === "Váng ko")?.order === 20, "đọc cột ORDER từ bảng");

/* ------------------------------------------------------------------ */
/*  6 · Kế hoạch nhập và quyết định tự động                            */
/* ------------------------------------------------------------------ */

const catalog = buildVariantCatalog(buildOfflineProducts(), "umbo");
const automation: ZaloAutomation = {
  ...DEFAULT_ZALO_AUTOMATION,
  sourceLocationId: "1",
  branchLocationIds: { "111": "2", "261": "3", "130": "4" },
};

const group: ZaloGroup = {
  id: "g-111",
  name: "Ụm Bò 111 · đặt hàng",
  link: "https://zalo.me/g/g111",
  branchCode: "111",
  auto: true,
  createdAt: new Date().toISOString(),
};

const plan: IntakePlan = buildIntakePlan(chatDoc, catalog, {}, automation);
assert(plan.blockCount === 0, "không có lỗi chặn với danh mục rút gọn");
assert(plan.totalLines === 4, "kế hoạch có 4 dòng");
assert(plan.totalQty === 74, "tổng số lượng = 74");
assert(plan.branchCodes.join(",") === "111", "kế hoạch chỉ gồm chi nhánh 111");
assert(plan.keys["111"]?.startsWith("UMBO-2025-11-28-111-"), "sinh khoá chống trùng đúng định dạng");

const noGroup = decideIntake({ plan, group: null, automation, writeEnabled: true, duplicate: false });
assert(noGroup.decision === "REJECT", "nhóm chưa liên kết → từ chối");

const duplicate = decideIntake({ plan, group, automation, writeEnabled: true, duplicate: true });
assert(duplicate.decision === "DUPLICATE", "trùng khoá → bỏ qua");

const disabledGroup = decideIntake({
  plan, group: { ...group, auto: false }, automation, writeEnabled: true, duplicate: false,
});
assert(disabledGroup.decision === "READY", "tắt tự động cho nhóm → chờ người bấm");

const noWrite = decideIntake({
  plan, group, automation: { ...automation, autoDraft: true }, writeEnabled: false, duplicate: false,
});
assert(noWrite.decision === "REVIEW", "bật tự động nhưng chưa cho ghi Haravan → cần duyệt");

const noSource = decideIntake({
  plan, group,
  automation: { ...automation, autoDraft: true, sourceLocationId: "" },
  writeEnabled: true, duplicate: false,
});
assert(noSource.decision === "REVIEW", "điều chuyển thiếu kho nguồn → cần duyệt");

const autoDraft = decideIntake({
  plan, group, automation: { ...automation, autoDraft: true }, writeEnabled: true, duplicate: false,
});
assert(autoDraft.decision === "AUTO_DRAFT", "đủ điều kiện → tự tạo phiếu nháp");

const autoApply = decideIntake({
  plan, group, automation: { ...automation, autoDraft: true, autoApply: true }, writeEnabled: true, duplicate: false,
});
assert(autoApply.decision === "AUTO_APPLY", "bật áp dụng → tự động 100% (vẫn chỉ phiếu nháp)");

const tooManyLines = decideIntake({
  plan, group,
  automation: { ...automation, autoDraft: true, maxLines: 2 },
  writeEnabled: true, duplicate: false,
});
assert(tooManyLines.decision === "REVIEW", "vượt ngưỡng số dòng → cần duyệt");

const tooMuchQty = decideIntake({
  plan, group,
  automation: { ...automation, autoDraft: true, maxTotalQty: 10 },
  writeEnabled: true, duplicate: false,
});
assert(tooMuchQty.decision === "REVIEW", "vượt ngưỡng tổng số lượng → cần duyệt");

const strictMapping = decideIntake({
  plan, group,
  automation: { ...automation, autoDraft: true, requireExactMapping: true },
  writeEnabled: true, duplicate: false,
});
assert(strictMapping.decision === "AUTO_DRAFT", "dữ liệu khớp chính xác nên vẫn tự động");

/* ------------------------------------------------------------------ */
/*  7 · Tin rỗng / không đọc được                                      */
/* ------------------------------------------------------------------ */

const empty = parseGroupOrderText("", "111");
assert(empty.branches.length === 0 && empty.warnings.length > 0, "tin rỗng → cảnh báo, không có nhánh");

const junk = parseGroupOrderText("Ok em nhận rồi ạ", "111");
assert(junk.branches.length === 0, "tin không có dòng hàng → không tạo nhánh");

const junkPlan = buildIntakePlan(junk, catalog, {}, automation);
const junkDecision = decideIntake({ plan: junkPlan, group, automation, writeEnabled: true, duplicate: false });
assert(junkDecision.decision === "REJECT", "kế hoạch 0 dòng → từ chối, không tạo phiếu rỗng");

console.log("\nTất cả kiểm tra M31 đã qua.");
