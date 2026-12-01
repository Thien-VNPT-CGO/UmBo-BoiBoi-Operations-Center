import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { PROFILE_DIR, SHOT_DIR, ensureDirs } from "./config.mjs";

let context = null;
let page = null;

const CHANNEL_CANDIDATES = ["chrome", "msedge", ""];

export function isRunning() {
  return Boolean(context);
}

export function currentPage() {
  return page;
}

export async function ensureBrowser(cfg) {
  if (context) {
    if (!page || page.isClosed()) {
      page = context.pages()[0] ?? (await context.newPage());
    }
    return page;
  }

  ensureDirs();
  const candidates = cfg.channel ? [cfg.channel] : CHANNEL_CANDIDATES;
  let lastError = null;

  for (const channel of candidates) {
    try {
      context = await chromium.launchPersistentContext(PROFILE_DIR, {
        channel: channel || undefined,
        headless: cfg.headless,
        slowMo: cfg.slowMoMs,
        viewport: { width: 1440, height: 900 },
        locale: "vi-VN",
        timezoneId: "Asia/Ho_Chi_Minh",
        acceptDownloads: true,
        args: ["--disable-blink-features=AutomationControlled"],
      });
      context.on("close", () => {
        context = null;
        page = null;
      });
      page = context.pages()[0] ?? (await context.newPage());
      page.setDefaultTimeout(cfg.timeoutMs);
      return page;
    } catch (error) {
      lastError = error;
      context = null;
      page = null;
    }
  }

  throw new Error(
    `Không mở được trình duyệt. Cài Chrome hoặc Edge, hoặc đặt AGENT_CHANNEL=chrome|msedge. Chi tiết: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  );
}

export async function closeBrowser() {
  if (context) {
    await context.close().catch(() => {});
    context = null;
    page = null;
  }
}

export async function goto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
}

export async function screenshot(page, prefix = "step") {
  ensureDirs();
  const name = `${prefix}-${Date.now()}.png`;
  const target = path.join(SHOT_DIR, name);
  await page.screenshot({ path: target, fullPage: false }).catch(() => {});
  return `/shots/${name}`;
}

export async function pageInfo(page) {
  return {
    url: page.url(),
    title: await page.title().catch(() => ""),
  };
}

export async function collectDiagnostics(page) {
  try {
    return await page.evaluate(() => {
      const visible = (element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          rect.width > 0 &&
          rect.height > 0
        );
      };
      const describe = (element) => {
        const html = element;
        return {
          tag: html.tagName.toLowerCase(),
          role: html.getAttribute("role") || "",
          type: html.getAttribute("type") || "",
          text: (html.innerText || html.value || "").replace(/\s+/g, " ").trim().slice(0, 90),
          ariaLabel: html.getAttribute("aria-label") || "",
          placeholder: html.getAttribute("placeholder") || "",
          name: html.getAttribute("name") || "",
          id: html.id || "",
          dataTestId: html.getAttribute("data-testid") || html.getAttribute("data-test-id") || "",
          className: String(html.className || "").slice(0, 120),
        };
      };
      const selector = "button, a, input, select, textarea, [role='button'], [role='combobox'], [role='option'], [contenteditable='true']";
      const elements = Array.from(document.querySelectorAll(selector))
        .filter(visible)
        .slice(0, 500)
        .map(describe);
      const nav = Array.from(document.querySelectorAll("a[href]"))
        .filter(visible)
        .slice(0, 120)
        .map((anchor) => ({
          text: (anchor.innerText || "").replace(/\s+/g, " ").trim().slice(0, 70),
          href: anchor.getAttribute("href") || "",
        }));
      return { elements, nav };
    });
  } catch {
    return { elements: [], nav: [] };
  }
}

export function shotsDir() {
  return SHOT_DIR;
}

export function readShot(name) {
  const safe = path.basename(name);
  const file = path.join(SHOT_DIR, safe);
  if (!fs.existsSync(file)) return null;
  return file;
}
