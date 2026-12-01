/**
 * OCR proxy cho M30 — giữ API key ở phía máy chủ.
 *
 * Giao thức: POST /api/ocr  { image: "<base64 hoặc data URL>", mimeType?: string }
 * Trả về:    { text?: string, rows?: string[][], provider?: string }
 *
 * Bộ OCR được cắm qua biến môi trường:
 *   OCR_ENDPOINT  URL nhận ảnh và trả JSON { text } hoặc { rows }
 *   OCR_API_KEY   Bearer token (tuỳ chọn)
 *   OCR_MODEL     tên model/engine (tuỳ chọn)
 *
 * Chưa cấu hình endpoint → trả 501 kèm hướng dẫn; giao diện vẫn cho phép
 * dán bảng hoặc tải CSV/Excel để chạy đúng ngay.
 */
import type { Connect, Plugin } from "vite";
import { loadEnv } from "vite";

declare const process: { env: Record<string, string | undefined> };

const MAX_BYTES = 10 * 1024 * 1024;

interface ProxyRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  on?(event: string, listener: (chunk?: unknown) => void): void;
}

interface ProxyResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

function sendJson(res: ProxyResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req: ProxyRequest, limit = MAX_BYTES): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!req.on) {
      resolve("");
      return;
    }
    let size = 0;
    const chunks: string[] = [];
    req.on("data", (chunk) => {
      const value = typeof chunk === "string" ? chunk : String(chunk ?? "");
      size += value.length;
      if (size > limit) {
        reject(new Error("Ảnh vượt quá 10 MB"));
        return;
      }
      chunks.push(value);
    });
    req.on("end", () => resolve(chunks.join("")));
    req.on("error", (error) => reject(error instanceof Error ? error : new Error(String(error))));
  });
}

export function ocrProxy(): Plugin {
  let endpoint = "";
  let apiKey = "";
  let model = "";

  const handler: Connect.NextHandleFunction = async (req, res) => {
    const request = req as unknown as ProxyRequest;
    const response = res as unknown as ProxyResponse;
    const method = (request.method ?? "GET").toUpperCase();
    if (method !== "POST") {
      sendJson(response, 405, { error: "Chỉ hỗ trợ POST /api/ocr" });
      return;
    }
    if (!endpoint) {
      sendJson(response, 501, {
        error: "Chưa cấu hình bộ OCR",
        hint: "Đặt OCR_ENDPOINT (và OCR_API_KEY nếu cần) trong apps/web/.env.local. Trong lúc chờ, hãy dán bảng từ Excel hoặc tải tệp CSV.",
      });
      return;
    }

    try {
      const raw = await readBody(request);
      const parsed = JSON.parse(raw) as { image?: string; mimeType?: string };
      if (!parsed.image) {
        sendJson(response, 400, { error: "Thiếu trường image (base64 hoặc data URL)" });
        return;
      }

      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          image: parsed.image,
          mimeType: parsed.mimeType ?? "image/png",
          ...(model ? { model } : {}),
        }),
        signal: AbortSignal.timeout(60_000),
      });

      const text = await upstream.text();
      let body: unknown = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = text; }

      if (!upstream.ok) {
        sendJson(response, 502, {
          error: `Bộ OCR trả HTTP ${upstream.status}`,
          detail: typeof body === "string" ? body.slice(0, 500) : body,
        });
        return;
      }

      if (typeof body === "string") {
        sendJson(response, 200, { text: body });
        return;
      }
      const record = body as { text?: string; rows?: string[][]; [key: string]: unknown };
      sendJson(response, 200, {
        text: typeof record.text === "string" ? record.text : "",
        rows: Array.isArray(record.rows) ? record.rows : undefined,
      });
    } catch (error) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Lỗi OCR không xác định",
      });
    }
  };

  return {
    name: "umbo-ocr-proxy",
    configResolved(resolved) {
      const envDir = typeof resolved.envDir === "string" ? resolved.envDir : resolved.root;
      const env = loadEnv(resolved.mode, envDir, "");
      const pick = (key: string) => String(process.env[key] ?? env[key] ?? "").trim();
      endpoint = pick("OCR_ENDPOINT");
      apiKey = pick("OCR_API_KEY");
      model = pick("OCR_MODEL");
    },
    configureServer(server) {
      server.middlewares.use("/api/ocr", handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/ocr", handler);
    },
  };
}
