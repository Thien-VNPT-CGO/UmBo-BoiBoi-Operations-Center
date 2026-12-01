import http from "node:http";
import fs from "node:fs";
import { URL } from "node:url";
import { loadConfig, ensureDirs } from "./config.mjs";
import {
  ensureBrowser, closeBrowser, currentPage, goto, pageInfo, screenshot,
  collectDiagnostics, isRunning, readShot,
} from "./browser.mjs";
import { runPlan, StepError } from "./transfer.mjs";

const cfg = loadConfig();
ensureDirs();

const runs = [];
let sequence = 0;
let busy = false;

const CORS_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function cors(req, res) {
  const origin = req.headers.origin || "";
  if (CORS_ORIGIN.test(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "600");
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 2_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Payload quá lớn"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("JSON không hợp lệ");
  }
}

async function health() {
  const info = currentPage() ? await pageInfo(currentPage()) : null;
  return {
    ok: true,
    running: isRunning(),
    busy,
    page: info,
    loggedIn: info ? !/login|dang-nhap|signin/i.test(`${info.url} ${info.title}`) : null,
    haravanOrigin: cfg.haravanOrigin,
    transferPath: cfg.transferPath,
    channel: cfg.channel || "auto",
    configPath: cfg.configPath,
    runs: runs.length,
  };
}

function saveRun(run) {
  sequence += 1;
  const record = { id: `run-${sequence}`, createdAt: new Date().toISOString(), ...run };
  runs.unshift(record);
  if (runs.length > 30) runs.pop();
  return record;
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const path = url.pathname;

  try {
    if (req.method === "GET" && path === "/health") {
      sendJson(res, 200, await health());
      return;
    }

    if (req.method === "GET" && path.startsWith("/shots/")) {
      const file = readShot(path.slice("/shots/".length));
      if (!file) {
        sendJson(res, 404, { error: "Không có ảnh" });
        return;
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store");
      const stream = fs.createReadStream(file);
      stream.pipe(res);
      return;
    }

    if (req.method === "GET" && path === "/runs") {
      sendJson(res, 200, { runs });
      return;
    }

    if (req.method === "GET" && path.startsWith("/runs/")) {
      const run = runs.find((item) => item.id === path.slice("/runs/".length));
      sendJson(res, run ? 200 : 404, run ?? { error: "Không có lượt chạy" });
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Chỉ hỗ trợ GET/POST" });
      return;
    }

    if (path === "/session/open") {
      const page = await ensureBrowser(cfg);
      await goto(page, `${cfg.haravanOrigin}/admin`);
      sendJson(res, 200, { ok: true, ...(await pageInfo(page)), haravanOrigin: cfg.haravanOrigin });
      return;
    }

    if (path === "/session/close") {
      await closeBrowser();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (path === "/session/goto") {
      const body = await readJson(req);
      const target = String(body.path || "/admin");
      if (!target.startsWith("/")) {
        sendJson(res, 400, { error: "Chỉ cho phép đường dẫn nội bộ Haravan" });
        return;
      }
      const page = await ensureBrowser(cfg);
      await goto(page, `${cfg.haravanOrigin}${target}`);
      sendJson(res, 200, { ok: true, ...(await pageInfo(page)) });
      return;
    }

    if (path === "/inspect") {
      const page = await ensureBrowser(cfg);
      const body = await readJson(req);
      if (body.path) {
        await goto(page, `${cfg.haravanOrigin}${String(body.path)}`);
      }
      const info = await pageInfo(page);
      const diagnostics = await collectDiagnostics(page);
      const shot = await screenshot(page, "inspect");
      sendJson(res, 200, { ok: true, ...info, screenshot: shot, ...diagnostics });
      return;
    }

    if (path === "/transfer/run") {
      if (busy) {
        sendJson(res, 409, { error: "Đang có lượt chạy khác. Chờ xong rồi thử lại." });
        return;
      }
      const body = await readJson(req);
      const commit = Boolean(body.commit);
      if (commit && body.confirm !== "DRAFT_ONLY") {
        sendJson(res, 400, {
          error: "Thiếu xác nhận DRAFT_ONLY",
          hint: "Giao diện phải gửi confirm: \"DRAFT_ONLY\" để tránh lưu nhầm.",
        });
        return;
      }

      busy = true;
      const started = Date.now();
      try {
        const page = await ensureBrowser(cfg);
        const outcome = await runPlan(page, cfg, body.plan, { commit });
        const record = saveRun({
          ok: true,
          commit,
          ms: Date.now() - started,
          steps: outcome.steps,
          results: outcome.results,
        });
        sendJson(res, 200, record);
      } catch (error) {
        const stepError = error instanceof StepError ? error : null;
        const record = saveRun({
          ok: false,
          commit,
          ms: Date.now() - started,
          error: error instanceof Error ? error.message : String(error),
          step: stepError?.step ?? null,
          screenshot: stepError?.extra?.screenshot ?? null,
          diagnostics: stepError?.extra?.diagnostics ?? null,
          steps: [],
        });
        sendJson(res, 200, record);
      } finally {
        busy = false;
      }
      return;
    }

    sendJson(res, 404, { error: `Không có đường dẫn ${path}` });
  } catch (error) {
    sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(cfg.port, cfg.host, () => {
  console.log(`[agent] http://${cfg.host}:${cfg.port}`);
  console.log(`[agent] Haravan: ${cfg.haravanOrigin}${cfg.transferPath}`);
  console.log(`[agent] Trình duyệt: ${cfg.channel || "chrome → msedge"}`);
});
