/**
 * CLI dò giao diện Haravan Admin.
 *
 *   node src/inspect-cli.mjs                      # mở trang điều chuyển mặc định
 *   node src/inspect-cli.mjs /admin/inventories/transfers
 *
 * Lần đầu sẽ mở cửa sổ Chrome/Edge — đăng nhập Haravan trong cửa sổ đó, sau
 * khi vào được Admin thì quay lại terminal bấm Enter. Kết quả gồm danh sách
 * nút/ô nhập đang thấy và ảnh chụp, dùng để cập nhật `selectors` trong
 * agent.config.json khi Haravan đổi giao diện.
 */
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { loadConfig, ensureDirs } from "./config.mjs";
import { ensureBrowser, goto, pageInfo, screenshot, collectDiagnostics, closeBrowser } from "./browser.mjs";

const cfg = loadConfig();
ensureDirs();

const target = process.argv[2] || cfg.transferPath;
const page = await ensureBrowser(cfg);

await goto(page, `${cfg.haravanOrigin}${target}`);
const info = await pageInfo(page);

if (/login|dang-nhap|signin/i.test(`${info.url} ${info.title}`)) {
  console.log("\nChưa đăng nhập. Đăng nhập trong cửa sổ vừa mở rồi bấm Enter…");
  const rl = readline.createInterface({ input: stdin, output: stdout });
  await rl.question("");
  rl.close();
  await goto(page, `${cfg.haravanOrigin}${target}`);
}

const finalInfo = await pageInfo(page);
const diagnostics = await collectDiagnostics(page);
const shot = await screenshot(page, "inspect-cli");

console.log(`\nTrang: ${finalInfo.title}`);
console.log(`URL  : ${finalInfo.url}`);
console.log(`Ảnh  : ${shot}`);

console.log(`\nNút / ô nhập (${diagnostics.elements.length}):`);
for (const element of diagnostics.elements) {
  const label = [element.text, element.ariaLabel, element.placeholder, element.name, element.id, element.dataTestId]
    .filter(Boolean)
    .join(" · ");
  console.log(`  <${element.tag}${element.role ? ` role=${element.role}` : ""}${element.type ? ` type=${element.type}` : ""}> ${label.slice(0, 110)}`);
}

console.log(`\nLiên kết điều hướng (${diagnostics.nav.length}):`);
for (const link of diagnostics.nav) {
  console.log(`  ${link.text.padEnd(38)} ${link.href}`);
}

await closeBrowser();
console.log("\nĐã đóng trình duyệt.");
