import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, Bot, CheckCircle2, ExternalLink, Loader2, MonitorPlay, Play, Plug,
  RefreshCw, ShieldCheck, XCircle,
} from "lucide-react";
import { Card, CardHeader, ConfirmDialog, ToneChip } from "./ui";
import { cn, fmtDateTime } from "../lib/utils";
import {
  AgentError, agentBase, agentHealth, agentOpenSession, agentRun, setAgentBase,
  type AgentHealth, type AgentPlan, type AgentRun,
} from "../lib/agent";

/**
 * Bảng điều khiển agent Playwright.
 *
 * Agent mở Chrome/Edge riêng với profile Haravan đã đăng nhập, rồi điền form
 * phiếu điều chuyển theo `plan`. Hai chế độ:
 *  - "Điền thử": điền form, chụp ảnh, rồi đóng — không lưu gì.
 *  - "Lưu nháp": bấm lưu nhưng không bao giờ bấm "Nhận hàng".
 */
export function AgentTransferPanel({
  plan,
  ready,
  blockedReason,
  onSaved,
}: {
  plan: AgentPlan;
  ready: boolean;
  blockedReason?: string;
  onSaved: (run: AgentRun) => void;
}) {
  const [base, setBase] = useState(() => agentBase());
  const [health, setHealth] = useState<AgentHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState<"open" | "dry" | "commit" | null>(null);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const mounted = useRef(true);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setChecking(true);
    try {
      const next = await agentHealth(silent ? 1_500 : 4_000);
      if (!mounted.current) return;
      setHealth(next);
      setError(null);
      setHint(null);
    } catch (caught) {
      if (!mounted.current) return;
      setHealth(null);
      if (!silent) {
        setError(caught instanceof AgentError ? caught.message : "Không kiểm tra được agent.");
        setHint(caught instanceof AgentError ? caught.hint ?? null : null);
      }
    } finally {
      if (mounted.current && !silent) setChecking(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh(true);
    const timer = setInterval(() => void refresh(true), 15_000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [refresh]);

  const state = useMemo(() => {
    if (!health) return { label: "Chưa kết nối", tone: "slate" };
    if (health.busy || busy) return { label: "Đang chạy", tone: "warn" };
    if (health.loggedIn === false) return { label: "Chưa đăng nhập", tone: "danger" };
    if (!health.running) return { label: "Sẵn sàng (chưa mở)", tone: "info" };
    return { label: "Đã đăng nhập", tone: "ok" };
  }, [health, busy]);

  const branchCount = plan.branches.length;
  const lineCount = plan.branches.reduce((sum, branch) => sum + branch.lines.length, 0);
  const canRun = ready && branchCount > 0 && lineCount > 0 && !busy && !health?.busy;

  const openSession = async () => {
    setBusy("open");
    setError(null);
    try {
      await agentOpenSession();
      await refresh(true);
    } catch (caught) {
      setError(caught instanceof AgentError ? caught.message : "Không mở được cửa sổ Haravan.");
      setHint(caught instanceof AgentError ? caught.hint ?? null : null);
    } finally {
      setBusy(null);
    }
  };

  const execute = async (commit: boolean) => {
    setBusy(commit ? "commit" : "dry");
    setRun(null);
    setError(null);
    try {
      const outcome = await agentRun(plan, commit);
      setRun(outcome);
      if (commit) onSaved(outcome);
      if (!outcome.ok) {
        setError(outcome.error ?? "Agent dừng giữa chừng.");
        setHint(outcome.step ? `Bước lỗi: ${outcome.step}` : null);
      }
      await refresh(true);
    } catch (caught) {
      setError(caught instanceof AgentError ? caught.message : "Agent không phản hồi.");
      setHint(caught instanceof AgentError ? caught.hint ?? null : null);
    } finally {
      setBusy(null);
      setConfirmOpen(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Agent Haravan"
        subtitle="Playwright điền form trên tab Haravan đã đăng nhập — chỉ tạo nháp."
        icon={Bot}
        right={<ToneChip label={state.label} tone={state.tone} dot />}
      />
      <div className="space-y-3 px-5 pb-5">
        <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.68rem] text-ink-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-ink">Kế hoạch gửi xuống</span>
            <span className="tabular">{branchCount} phiếu · {lineCount} dòng</span>
          </div>
          {health && (
            <p className="mt-1 truncate text-[0.62rem] text-muted">
              {health.haravanOrigin}{health.transferPath}
            </p>
          )}
          {!ready && (
            <p className="mt-1 flex items-start gap-1 text-[0.62rem] text-warn">
              <AlertTriangle size={11} className="mt-0.5 shrink-0" />
              {blockedReason ?? "Chưa đủ điều kiện để chạy agent."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => void refresh()} disabled={checking}>
            {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            Kiểm tra
          </button>
          <button className="btn btn-sm" onClick={() => void openSession()} disabled={busy !== null}>
            {busy === "open" ? <Loader2 size={13} className="animate-spin" /> : <MonitorPlay size={13} />}
            Mở cửa sổ Haravan
          </button>
          <button
            className="btn btn-ghost btn-sm ml-auto h-6 px-1.5 text-[0.62rem]"
            onClick={() => setShowConfig((value) => !value)}
          >
            <Plug size={11} /> {showConfig ? "Ẩn địa chỉ" : "Địa chỉ agent"}
          </button>
        </div>

        {showConfig && (
          <div>
            <label className="mb-1 block text-[0.68rem] font-medium text-muted">Địa chỉ agent trên máy</label>
            <div className="flex gap-1">
              <input
                className="input h-8 text-xs"
                value={base}
                onChange={(event) => setBase(event.target.value)}
                onBlur={() => setBase(setAgentBase(base))}
                placeholder="http://127.0.0.1:4319"
              />
              <button className="btn btn-sm" onClick={() => { setBase(setAgentBase(base)); void refresh(); }}>
                Lưu
              </button>
            </div>
            <p className="mt-1 text-[0.6rem] text-muted">
              Mặc định <code className="rounded bg-surface-3 px-1">http://127.0.0.1:4319</code>. Chạy{" "}
              <code className="rounded bg-surface-3 px-1">npm start</code> trong{" "}
              <code className="rounded bg-surface-3 px-1">apps/agent</code>.
            </p>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[0.68rem] text-danger">
            <XCircle size={13} className="mt-0.5 shrink-0" />
            <span>{error}{hint && <span className="mt-0.5 block text-[0.62rem] opacity-80">{hint}</span>}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <button
            className="btn btn-sm"
            disabled={!canRun}
            onClick={() => void execute(false)}
          >
            {busy === "dry" ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            Điền thử (không lưu)
          </button>
          <button
            className="btn btn-primary btn-sm"
            disabled={!canRun}
            onClick={() => setConfirmOpen(true)}
          >
            {busy === "commit" ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
            Lưu nháp qua Agent
          </button>
        </div>

        <p className="flex items-start gap-1.5 text-[0.62rem] text-muted">
          <ShieldCheck size={11} className="mt-0.5 shrink-0 text-ok" />
          Agent dừng ở bước lưu: không bấm “Nhận hàng”, không xác nhận tồn kho.
        </p>

        {run && <RunReport run={run} />}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void execute(true)}
        title="Lưu nháp qua agent?"
        body={`Agent sẽ mở ${branchCount} phiếu trên Haravan và bấm lưu ở trạng thái nháp. Không có bước nhận hàng nào được thực hiện. Tiếp tục?`}
        confirmLabel="Lưu nháp"
        tone="brand"
      />
    </Card>
  );
}

function RunReport({ run }: { run: AgentRun }) {
  const [open, setOpen] = useState(false);
  const failed = run.steps.filter((step) => !step.ok).length;
  return (
    <div className="rounded-lg border border-line bg-surface-2 p-2.5">
      <button className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen((value) => !value)}>
        <span className="flex items-center gap-1.5 text-[0.7rem] font-medium text-ink">
          {run.ok ? <CheckCircle2 size={13} className="text-ok" /> : <XCircle size={13} className="text-danger" />}
          {run.ok ? (run.commit ? "Đã lưu nháp" : "Đã điền thử") : "Dừng do lỗi"}
          <span className="font-normal text-muted">
            · {run.steps.filter((step) => step.ok).length}/{run.steps.length} bước
            {failed > 0 ? ` · ${failed} lỗi` : ""} · {(run.ms / 1000).toFixed(1)}s
          </span>
        </span>
        <span className="text-[0.6rem] text-muted">{open ? "Ẩn" : "Chi tiết"}</span>
      </button>

      {run.results && run.results.length > 0 && (
        <ul className="mt-2 space-y-1">
          {run.results.map((result) => (
            <li key={result.branchCode} className="flex items-center justify-between gap-2 text-[0.66rem]">
              <span className="text-ink-2">CN {result.branchCode}</span>
              <span className="tabular text-muted">
                {result.dryRun ? "điền thử" : result.transferNumber ?? "chưa có mã"}
              </span>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <ol className="mt-2 space-y-1 border-t border-line pt-2">
          {run.steps.map((step, index) => (
            <li key={`${step.name}-${index}`} className="flex items-start gap-1.5 text-[0.62rem]">
              <span className={cn("mt-0.5 shrink-0", step.ok ? "text-ok" : "text-danger")}>
                {step.ok ? "✓" : "✕"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-ink-2">{step.name}</span>
                {step.error && <span className="block text-danger">{step.error}</span>}
                {step.screenshot && (
                  <a
                    className="mt-0.5 inline-flex items-center gap-0.5 text-info hover:underline"
                    href={`${agentBase()}${step.screenshot}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={9} /> ảnh bước
                  </a>
                )}
              </span>
              <span className="tabular shrink-0 text-muted">{(step.ms / 1000).toFixed(1)}s</span>
            </li>
          ))}
        </ol>
      )}

      <p className="mt-1.5 text-[0.58rem] text-muted">{fmtDateTime(run.createdAt)}</p>
    </div>
  );
}
