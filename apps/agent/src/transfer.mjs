import { goto, screenshot, collectDiagnostics } from "./browser.mjs";
import { clickLabel, chooseOption, fillLabel, assertNoAutoReceive, normalize } from "./helpers.mjs";

export class StepError extends Error {
  constructor(step, message, extra = {}) {
    super(message);
    this.name = "StepError";
    this.step = step;
    this.extra = extra;
  }
}

const TRANSFER_PATHS = [
  "/admin/inventories/transfers",
  "/admin/inventory_transfers",
  "/admin/transfers",
  "/admin/inventories/transfer",
];

async function openTransferPage(page, cfg) {
  const paths = [cfg.transferPath, ...TRANSFER_PATHS.filter((path) => path !== cfg.transferPath)];
  let lastInfo = null;
  for (const path of paths) {
    await goto(page, `${cfg.haravanOrigin}${path}`);
    await page.waitForTimeout(900);
    const info = { url: page.url(), title: await page.title().catch(() => "") };
    lastInfo = info;
    if (/login|dang-nhap|signin/i.test(info.url)) {
      throw new Error("Chưa đăng nhập Haravan. Đăng nhập trong cửa sổ vừa mở rồi chạy lại.");
    }
    const createVisible = await page
      .getByRole("button", { name: /tạo phiếu|tạo chuyển kho|thêm phiếu|tạo mới/i })
      .first()
      .isVisible()
      .catch(() => false);
    if (createVisible) return info;
  }
  return lastInfo;
}

async function clickCreate(page, cfg) {
  return clickLabel(page, cfg.selectors.create);
}

async function setLocations(page, cfg, branch) {
  const source = await chooseOption(page, cfg.selectors.source, branch.sourceLocationName);
  const target = await chooseOption(page, cfg.selectors.target, branch.targetLocationName);
  return { source, target };
}

async function addLine(page, cfg, line) {
  await clickLabel(page, cfg.selectors.addProduct);

  const search = await page
    .getByPlaceholder(/tìm|tìm kiếm|search/i)
    .first()
    .isVisible()
    .catch(() => false);
  if (search) {
    const field = page.getByPlaceholder(/tìm|tìm kiếm|search/i).first();
    await field.fill(line.sku || line.productName);
  } else {
    await fillLabel(page, cfg.selectors.search, line.sku || line.productName);
  }

  await page.waitForTimeout(900);

  const needle = line.sku || line.productName;
  const result = page.getByText(needle, { exact: false }).first();
  if (await result.isVisible().catch(() => false)) {
    await result.click();
  } else {
    const byName = page.getByText(line.productName, { exact: false }).first();
    if (await byName.isVisible().catch(() => false)) await byName.click();
    else throw new Error(`Không thấy kết quả cho “${needle}”`);
  }

  await page.waitForTimeout(500);

  if (line.variantTitle && normalize(line.variantTitle) !== "default title") {
    const variant = page.getByText(line.variantTitle, { exact: false }).first();
    if (await variant.isVisible().catch(() => false)) await variant.click();
  }

  // Ô số lượng: ưu tiên ô number gần dòng sản phẩm, sau đó ô number cuối cùng.
  const row = page.locator(`tr:has-text("${line.sku || line.productName}"), [role='row']:has-text("${line.sku || line.productName}")`).last();
  let qtyField = null;
  if ((await row.count().catch(() => 0)) > 0) {
    const inRow = row.locator("input[type='number'], input").first();
    if (await inRow.isVisible().catch(() => false)) qtyField = inRow;
  }
  if (!qtyField) {
    const byLabel = await page.getByLabel(/số lượng/i).first().isVisible().catch(() => false);
    if (byLabel) qtyField = page.getByLabel(/số lượng/i).first();
  }
  if (!qtyField) {
    const numbers = page.locator("input[type='number']");
    if ((await numbers.count().catch(() => 0)) > 0) qtyField = numbers.last();
  }
  if (!qtyField) throw new Error(`Không tìm thấy ô số lượng cho “${line.productName}”`);

  await qtyField.click({ timeout: 4000 }).catch(() => {});
  await qtyField.fill(String(line.qty), { timeout: 4000 });

  // Một số giao diện cần bấm “Thêm” sau khi chọn sản phẩm.
  const confirm = page.getByRole("button", { name: /^thêm$|thêm vào|chọn$/i }).first();
  if (await confirm.isVisible().catch(() => false)) {
    await confirm.click().catch(() => {});
  }

  return { product: line.productName, qty: line.qty };
}

async function saveDraft(page, cfg) {
  const warnings = await assertNoAutoReceive(page);
  await clickLabel(page, cfg.selectors.save);
  await page.waitForTimeout(1600);

  // Nếu có hộp thoại xác nhận, chỉ bấm nút xác nhận (không phải nút nhận hàng).
  const dialogConfirm = page.getByRole("button", { name: /^(đồng ý|xác nhận|lưu|ok|có)$/i }).first();
  if (await dialogConfirm.isVisible().catch(() => false)) {
    await dialogConfirm.click().catch(() => {});
    await page.waitForTimeout(1200);
  }

  const body = await page.locator("body").innerText().catch(() => "");
  const number = body.match(/\bIT\d{3,}\b/)?.[0] ?? null;
  const toast = body.match(/(đã (tạo|lưu)[^\n]{0,80})/i)?.[1] ?? null;
  return { warnings, transferNumber: number, toast };
}

async function discard(page) {
  page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(300);
}

/**
 * Chạy kế hoạch nháp.
 * commit = false: chỉ điền form và chụp ảnh, không bấm lưu.
 * commit = true:  bấm lưu nhưng tuyệt đối không bấm “nhận hàng”.
 */
export async function runPlan(page, cfg, plan, { commit }) {
  if (!Array.isArray(plan?.branches) || plan.branches.length === 0) {
    throw new StepError("Kiểm tra kế hoạch", "Kế hoạch không có chi nhánh nào.");
  }

  const steps = [];
  const runStep = async (name, fn) => {
    const started = Date.now();
    try {
      const detail = await fn();
      steps.push({ name, ok: true, detail: detail ?? null, ms: Date.now() - started });
      return detail;
    } catch (error) {
      const shot = await screenshot(page, `fail-${Date.now()}`);
      const diagnostics = await collectDiagnostics(page);
      steps.push({
        name,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        screenshot: shot,
        ms: Date.now() - started,
      });
      throw new StepError(name, error instanceof Error ? error.message : String(error), {
        screenshot: shot,
        diagnostics,
      });
    }
  };

  const results = [];

  for (const branch of plan.branches) {
    await runStep(`Mở trang chuyển kho · CN ${branch.branchCode}`, () => openTransferPage(page, cfg));
    await runStep(`Tạo phiếu · CN ${branch.branchCode}`, () => clickCreate(page, cfg));
    await runStep(`Chọn kho · CN ${branch.branchCode}`, () => setLocations(page, cfg, branch));

    for (const line of branch.lines) {
      await runStep(`Thêm ${line.sku || line.productName} × ${line.qty}`, () => addLine(page, cfg, line));
    }

    await runStep(`Chụp form · CN ${branch.branchCode}`, () => screenshot(page, `form-${branch.branchCode}`));

    if (commit) {
      const saved = await runStep(`Lưu nháp · CN ${branch.branchCode}`, () => saveDraft(page, cfg));
      results.push({ branchCode: branch.branchCode, ...saved });
    } else {
      await runStep(`Bỏ bản nháp thử · CN ${branch.branchCode}`, () => discard(page));
      results.push({ branchCode: branch.branchCode, dryRun: true });
    }
  }

  return { steps, results };
}
