/** Tiện ích dò phần tử theo nhãn tiếng Việt, có nhiều phương án dự phòng. */

export const normalize = (input) =>
  String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function bestMatch(options, value) {
  const target = normalize(value);
  if (!target) return null;
  const scored = options
    .map((option) => ({ option, norm: normalize(option) }))
    .map(({ option, norm }) => {
      if (norm === target) return { option, score: 100 };
      if (norm.includes(target)) return { option, score: 80 - (norm.length - target.length) / 100 };
      if (target.includes(norm)) return { option, score: 60 - (target.length - norm.length) / 100 };
      const tokens = target.split(" ").filter((token) => token.length >= 2);
      const hit = tokens.filter((token) => norm.includes(token)).length;
      return { option, score: tokens.length ? (hit / tokens.length) * 40 : 0 };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].score >= 30 ? scored[0].option : null;
}

async function visible(locator) {
  return (await locator.count().catch(() => 0)) > 0 && (await locator.first().isVisible().catch(() => false));
}

/** Bấm phần tử đầu tiên khớp một trong các nhãn. */
export async function clickLabel(page, labels, { exact = false, timeout = 6000 } = {}) {
  for (const label of labels) {
    const candidates = [
      page.getByRole("button", { name: label, exact }),
      page.getByRole("link", { name: label, exact }),
      page.getByRole("menuitem", { name: label, exact }),
      page.locator(`[role="button"]:has-text("${label}")`),
      page.locator(`button:has-text("${label}")`),
      page.locator(`a:has-text("${label}")`),
    ];
    for (const candidate of candidates) {
      const count = await candidate.count().catch(() => 0);
      for (let index = 0; index < Math.min(count, 4); index += 1) {
        const element = candidate.nth(index);
        if (!(await element.isVisible().catch(() => false))) continue;
        if (!(await element.isEnabled().catch(() => false))) continue;
        await element.click({ timeout }).catch(() => {});
        return label;
      }
    }
  }
  throw new Error(`Không tìm thấy nút/link: ${labels.join(" / ")}`);
}

/** Tìm ô nhập theo label, placeholder hoặc ô kế bên nhãn. */
export async function findField(page, labels) {
  for (const label of labels) {
    const byLabel = page.getByLabel(label, { exact: false });
    if (await visible(byLabel)) return byLabel.first();

    const byPlaceholder = page.getByPlaceholder(label, { exact: false });
    if (await visible(byPlaceholder)) return byPlaceholder.first();

    const labelNode = page.getByText(label, { exact: true }).first();
    if (await visible(labelNode)) {
      const container = labelNode.locator("xpath=ancestor::*[self::div or self::label or self::td][1]");
      const control = container.locator("input, textarea, [role='combobox'], select").first();
      if (await visible(control)) return control;
      const next = labelNode.locator("xpath=following::input[1]");
      if (await visible(next)) return next.first();
    }
  }
  return null;
}

/** Điền ô nhập theo nhãn. */
export async function fillLabel(page, labels, value) {
  const field = await findField(page, labels);
  if (!field) throw new Error(`Không tìm thấy ô nhập: ${labels.join(" / ")}`);
  await field.click({ timeout: 4000 }).catch(() => {});
  await field.fill(String(value), { timeout: 4000 });
  return labels[0];
}

/** Chọn giá trị trong select thường hoặc dropdown tự dựng. */
export async function chooseOption(page, labels, value) {
  const field = await findField(page, labels);
  if (!field) throw new Error(`Không tìm thấy ô chọn: ${labels.join(" / ")}`);

  const tag = await field.evaluate((element) => element.tagName.toLowerCase()).catch(() => "");
  if (tag === "select") {
    const options = await field.locator("option").allTextContents();
    const match = bestMatch(options, value);
    if (!match) throw new Error(`Không có lựa chọn “${value}” trong ${labels[0]}`);
    await field.selectOption({ label: match });
    return match;
  }

  await field.click({ timeout: 4000 }).catch(() => {});
  await field.fill("").catch(() => {});
  await field.type(String(value), { delay: 25 }).catch(() => {});
  await page.waitForTimeout(700);

  const option = page.getByRole("option", { name: value, exact: false }).first();
  if (await visible(option)) {
    const text = (await option.innerText().catch(() => "")) || value;
    await option.click();
    return text.trim();
  }

  const fallback = page.locator(`[role='option']:has-text("${value}")`).first();
  if (await visible(fallback)) {
    const text = (await fallback.innerText().catch(() => "")) || value;
    await fallback.click();
    return text.trim();
  }

  await field.press("Enter").catch(() => {});
  return value;
}

/** Đảm bảo không có tuỳ chọn “nhận hàng ngay” nào đang bật. */
export async function assertNoAutoReceive(page) {
  const warnings = [];
  const checkboxes = page.locator("input[type='checkbox']");
  const count = await checkboxes.count().catch(() => 0);
  for (let index = 0; index < Math.min(count, 40); index += 1) {
    const box = checkboxes.nth(index);
    const checked = await box.isChecked().catch(() => false);
    if (!checked) continue;
    const labelText = await box
      .evaluate((element) => {
        const id = element.getAttribute("id");
        const label = id ? document.querySelector(`label[for="${id}"]`) : null;
        const wrapper = element.closest("label");
        return (label?.innerText || wrapper?.innerText || element.getAttribute("aria-label") || "").trim();
      })
      .catch(() => "");
    if (normalize(labelText).includes("nhan hang")) {
      await box.uncheck().catch(() => {});
      warnings.push(`Đã bỏ chọn “${labelText}” để giữ trạng thái nháp.`);
    }
  }
  return warnings;
}
