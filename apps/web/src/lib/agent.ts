/**
 * Cầu nối tới agent Playwright chạy trên máy.
 *
 * Agent là một tiến trình Node riêng (apps/agent) mở Chrome/Edge với profile
 * Haravan đã đăng nhập, rồi điền form phiếu điều chuyển theo kế hoạch do trang
 * này gửi xuống. Agent **không bao giờ** bấm "Nhận hàng".
 *
 * Giao thức: JSON qua HTTP, CORS chỉ mở cho origin localhost/127.0.0.1.
 */

export interface AgentPageInfo {
  url: string;
  title: string;
}

export interface AgentHealth {
  ok: boolean;
  running: boolean;
  busy: boolean;
  page: AgentPageInfo | null;
  loggedIn: boolean | null;
  haravanOrigin: string;
  transferPath: string;
  channel: string;
  runs: number;
}

export interface AgentStep {
  name: string;
  ok: boolean;
  detail?: unknown;
  error?: string;
  screenshot?: string;
  ms: number;
}

export interface AgentRunResult {
  branchCode: string;
  warnings?: string[];
  transferNumber?: string | null;
  toast?: string | null;
  dryRun?: boolean;
}

export interface AgentRun {
  id: string;
  createdAt: string;
  ok: boolean;
  commit: boolean;
  ms: number;
  steps: AgentStep[];
  results?: AgentRunResult[];
  error?: string;
  step?: string | null;
  screenshot?: string | null;
}

export interface AgentPlanLine {
  sku?: string;
  productName: string;
  variantTitle?: string;
  qty: number;
}

export interface AgentPlanBranch {
  branchCode: string;
  branchName: string;
  sourceLocationName: string;
  targetLocationName: string;
  lines: AgentPlanLine[];
}

export interface AgentPlan {
  date: string | null;
  branches: AgentPlanBranch[];
}

const BASE_KEY = "umbo-agent-base-v1";
const DEFAULT_BASE = "http://127.0.0.1:4319";

export class AgentError extends Error {
  constructor(message: string, readonly hint?: string) {
    super(message);
    this.name = "AgentError";
  }
}

export function agentBase(): string {
  try {
    return localStorage.getItem(BASE_KEY) || DEFAULT_BASE;
  } catch {
    return DEFAULT_BASE;
  }
}

export function setAgentBase(value: string): string {
  const clean = value.trim().replace(/\/+$/, "") || DEFAULT_BASE;
  try {
    localStorage.setItem(BASE_KEY, clean);
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
  return clean;
}

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 30_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${agentBase()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    throw new AgentError(
      aborted ? "Agent không phản hồi kịp." : "Không kết nối được agent trên máy.",
      "Chạy `npm start` trong apps/agent, hoặc kiểm tra địa chỉ agent bên dưới.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    const record = body as { error?: string; hint?: string } | null;
    throw new AgentError(record?.error ?? `Agent trả lỗi ${response.status}.`, record?.hint);
  }
  return body as T;
}

export function agentHealth(timeoutMs = 3_000): Promise<AgentHealth> {
  return call<AgentHealth>("/health", { method: "GET" }, timeoutMs);
}

export function agentOpenSession(): Promise<{ ok: boolean } & AgentPageInfo> {
  return call("/session/open", { method: "POST", body: "{}" }, 45_000);
}

export function agentGoto(path: string): Promise<{ ok: boolean } & AgentPageInfo> {
  return call("/session/goto", { method: "POST", body: JSON.stringify({ path }) }, 45_000);
}

/** Chụp màn hình + liệt kê phần tử đang thấy — dùng để dò selector khi Haravan đổi giao diện. */
export function agentInspect(path?: string): Promise<Record<string, unknown>> {
  return call("/inspect", { method: "POST", body: JSON.stringify(path ? { path } : {}) }, 60_000);
}

/**
 * Chạy kế hoạch. `commit = false` chỉ điền form rồi bỏ, không lưu.
 * `commit = true` bấm lưu nhưng gửi kèm `confirm: "DRAFT_ONLY"` để agent từ chối
 * mọi lượt lưu thiếu xác nhận.
 */
export function agentRun(plan: AgentPlan, commit: boolean): Promise<AgentRun> {
  const body = commit ? { plan, commit: true, confirm: "DRAFT_ONLY" } : { plan, commit: false };
  return call<AgentRun>("/transfer/run", { method: "POST", body: JSON.stringify(body) }, 600_000);
}
