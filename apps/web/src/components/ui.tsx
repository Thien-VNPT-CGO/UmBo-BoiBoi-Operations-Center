import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X, XCircle, ChevronDown, ArrowUpRight, ArrowDownRight } from "lucide-react";
import type { Env, Severity, Toast } from "../lib/types";
import { cn, statusMeta, severityTone, severityLabel, toneStyle, envTone, envLabel } from "../lib/utils";
import { useApp } from "../store/AppStore";

/* ---------------- basic ---------------- */
export function Card({ className, children, hover, ...rest }: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return <div className={cn("card", hover && "card-hover", className)} {...rest}>{children}</div>;
}

export function CardHeader({
  title, subtitle, right, icon: Icon, className,
}: { title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode; icon?: React.ComponentType<{ size?: number | string; className?: string }>; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-4 pb-3", className)}>
      <div className="min-w-0 flex items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
            <Icon size={15} />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[0.95rem] font-semibold leading-tight text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function StatusBadge({ value, dot = true, className }: { value: string; dot?: boolean; className?: string }) {
  const meta = statusMeta(value);
  return (
    <span className={cn("chip", className)} style={toneStyle(meta.tone)}>
      {dot && <span className="dot" style={{ background: `var(--${meta.tone === "brand" ? "brand" : meta.tone})` }} />}
      {meta.label}
    </span>
  );
}

export function SeverityBadge({ value }: { value: Severity }) {
  const tone = severityTone(value);
  return (
    <span className="chip" style={toneStyle(tone)}>
      <span className="dot" style={{ background: `var(--${tone})` }} />
      {value}
    </span>
  );
}

export function EnvBadge({ env, small }: { env: Env; small?: boolean }) {
  const tone = envTone(env);
  return (
    <span className="chip" style={toneStyle(tone)}>
      <span className={cn("dot", env === "LIVE" && "pulse-dot")} style={{ background: `var(--${tone})` }} />
      {!small && envLabel[env]}
    </span>
  );
}

export function ToneChip({ label, tone = "slate", dot = false }: { label: string; tone?: string; dot?: boolean }) {
  return (
    <span className="chip" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
      {dot && <span className="dot" style={{ background: `var(--${tone})` }} />}
      {label}
    </span>
  );
}

export function Progress({ value, tone = "brand", className, height = 6 }: { value: number; tone?: string; className?: string; height?: number }) {
  return (
    <div className={cn("w-full overflow-hidden rounded-full bg-surface-3", className)} style={{ height }}>
      <div
        className="h-full rounded-full transition-all duration-700"
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: `linear-gradient(90deg, var(--${tone}), color-mix(in srgb, var(--${tone}) 65%, white))` }}
      />
    </div>
  );
}

export function Avatar({ name, tone = "brand", size = 34 }: { name: string; tone?: string; size?: number }) {
  const initials = name.split(" ").filter(Boolean).slice(-2).map((x) => x[0]).join("").toUpperCase();
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full font-semibold"
      style={{ width: size, height: size, background: `var(--${tone}-soft)`, color: `var(--${tone})`, fontSize: size * 0.34 }}
    >
      {initials}
    </span>
  );
}

export function Delta({ value, tone = "ok" }: { value: string; tone?: "ok" | "danger" | "muted" }) {
  const up = value.trim().startsWith("+") || value.trim().startsWith("-3") === false && !value.trim().startsWith("-");
  const positive = tone === "ok";
  return (
    <span className="inline-flex items-center gap-0.5 text-[0.7rem] font-semibold" style={{ color: positive ? "var(--ok)" : tone === "danger" ? "var(--danger)" : "var(--muted)" }}>
      {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {value}
    </span>
  );
}

export function KpiCard({
  label, value, sub, delta, deltaTone, icon: Icon, tone = "brand", spark, index = 0,
}: {
  label: string; value: React.ReactNode; sub?: string; delta?: string; deltaTone?: "ok" | "danger" | "muted";
  icon?: React.ComponentType<{ size?: number | string; className?: string }>; tone?: string; spark?: number[]; index?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.045, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="card card-hover relative overflow-hidden p-4"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-[0.13] blur-xl"
        style={{ background: `var(--${tone})` }}
      />
      <div className="flex items-start justify-between gap-2">
        <p className="text-[0.7rem] font-medium uppercase tracking-wide text-muted">{label}</p>
        {Icon && (
          <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
            <Icon size={14} />
          </span>
        )}
      </div>
      <div className="mt-2 font-display text-[1.55rem] font-semibold leading-none tracking-tight text-ink tabular">{value}</div>
      <div className="mt-2 flex min-h-[1rem] items-center gap-1.5">
        {delta && <Delta value={delta} tone={deltaTone} />}
        {sub && <span className="truncate text-[0.7rem] text-muted">{sub}</span>}
      </div>
      {spark && <Sparkline data={spark} tone={tone} className="mt-3" />}
    </motion.div>
  );
}

export function Sparkline({ data, tone = "brand", className, height = 30 }: { data: number[]; tone?: string; className?: string; height?: number }) {
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const pts = data.map((d, i) => `${(i / (data.length - 1)) * 100},${100 - ((d - min) / (max - min || 1)) * 88 - 6}`).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={className} style={{ width: "100%", height }} aria-hidden>
      <polyline points={pts} fill="none" stroke={`var(--${tone})`} strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}

/* ---------------- tabs ---------------- */
export function Tabs<T extends string>({ tabs, value, onChange, size = "md" }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; size?: "sm" | "md" }) {
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface-2 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 font-medium transition-colors",
            size === "sm" ? "h-7 text-xs" : "h-8 text-[0.78rem]",
            value === t.id ? "text-white" : "text-muted hover:text-ink",
          )}
        >
          {value === t.id && (
            <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-lg bg-brand" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
          )}
          <span className="relative z-10">{t.label}</span>
          {typeof t.count === "number" && (
            <span className={cn("relative z-10 rounded-full px-1.5 py-px text-[0.62rem] tabular", value === t.id ? "bg-white/20" : "bg-surface-3 text-muted")}>{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ---------------- overlays ---------------- */
export function Modal({
  open, onClose, title, subtitle, children, footer, wide,
}: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.99 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className={cn("relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
                {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
              </div>
              <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm focus-ring" aria-label="Đóng"><X size={16} /></button>
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Drawer({
  open, onClose, title, subtitle, children, footer, width = "480px",
}: { open: boolean; onClose: () => void; title: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; width?: string }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75]">
          <motion.div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 38 }}
            className="absolute right-0 top-0 flex h-full w-full flex-col border-l border-line bg-surface shadow-2xl"
            style={{ maxWidth: width }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <div className="font-display text-base font-semibold text-ink">{title}</div>
                {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
              </div>
              <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm focus-ring" aria-label="Đóng"><X size={16} /></button>
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ---------------- toast ---------------- */
const toastIcon = { P0: XCircle, P1: AlertCircle, P2: AlertCircle, P3: Info };
const toastTone = { P0: "danger", P1: "danger", P2: "warn", P3: "ok" };

export function ToastHost() {
  const { state, dispatch } = useApp();
  useEffect(() => {
    if (!state.toasts.length) return;
    const timers = state.toasts.map((t) => window.setTimeout(() => dispatch({ type: "TOAST_DISMISS", id: t.id }), 6000));
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [state.toasts, dispatch]);
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-[68px] z-[100] flex w-[min(94vw,370px)] flex-col gap-2">
      <AnimatePresence initial={false}>
        {state.toasts.map((t) => {
          const Icon = toastIcon[t.severity] ?? Info;
          const tone = toastTone[t.severity] ?? "ok";
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 30, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="pointer-events-auto relative overflow-hidden rounded-xl border border-line bg-surface p-3 pr-9 shadow-lg"
            >
              <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: `var(--${tone})` }} />
              <div className="flex gap-2.5">
                <Icon size={17} style={{ color: `var(--${tone})` }} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[0.8rem] font-semibold leading-tight text-ink">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-[0.72rem] leading-snug text-muted">{t.body}</p>}
                </div>
              </div>
              <button onClick={() => dispatch({ type: "TOAST_DISMISS", id: t.id })} className="absolute right-2 top-2 text-muted hover:text-ink" aria-label="Đóng thông báo">
                <X size={14} />
              </button>
              <motion.span
                className="absolute bottom-0 left-0 h-[2px]"
                style={{ background: `var(--${tone})` }}
                initial={{ width: "100%" }} animate={{ width: "0%" }} transition={{ duration: 6, ease: "linear" }}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

/* ---------------- misc ---------------- */
export function EmptyState({ icon: Icon, title, desc, action }: { icon?: React.ComponentType<{ size?: number | string; className?: string }>; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {Icon && <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-3 text-muted"><Icon size={20} /></span>}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {desc && <p className="max-w-sm text-xs text-muted">{desc}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, tone = "brand" }: { checked: boolean; onChange: (v: boolean) => void; label?: string; tone?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2"
    >
      <span className="relative h-5 w-9 rounded-full transition-colors" style={{ background: checked ? `var(--${tone})` : "var(--line-strong)" }}>
        <motion.span layout className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow" animate={{ left: checked ? 18 : 2 }} transition={{ type: "spring", stiffness: 500, damping: 32 }} />
      </span>
      {label && <span className="text-xs text-ink-2">{label}</span>}
    </button>
  );
}

export function ConfirmDialog({
  open, onClose, onConfirm, title, body, confirmLabel = "Xác nhận", tone = "danger", requireNote, extra,
}: { open: boolean; onClose: () => void; onConfirm: (note: string) => void; title: string; body: string; confirmLabel?: string; tone?: "danger" | "brand" | "ok"; requireNote?: boolean; extra?: React.ReactNode }) {
  const [note, setNote] = useState("");
  useEffect(() => { if (open) setNote(""); }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button className="btn" onClick={onClose}>Hủy</button>
          <button
            className={cn("btn", tone === "danger" ? "btn-danger" : "btn-primary")}
            disabled={requireNote && note.trim().length < 5}
            onClick={() => onConfirm(note)}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-2">{body}</p>
      {extra}
      {requireNote && (
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-muted">Lý do (bắt buộc, tối thiểu 5 ký tự)</label>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi rõ lý do quyết định để lưu nhật ký kiểm toán…" />
        </div>
      )}
    </Modal>
  );
}

export function Countdown({ iso, prefix }: { iso: string; prefix?: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const diff = new Date(iso).getTime() - now;
  const overdue = diff < 0;
  const mins = Math.abs(Math.floor(diff / 60000));
  const text = overdue ? `quá ${mins} phút` : mins >= 60 ? `còn ${Math.floor(mins / 60)}h ${mins % 60}m` : `còn ${mins} phút`;
  return (
    <span className="inline-flex items-center gap-1 text-[0.7rem] font-medium" style={{ color: overdue ? "var(--danger)" : "var(--ink-2)" }}>
      <span className={cn("dot", !overdue && "pulse-dot")} style={{ background: overdue ? "var(--danger)" : "var(--warn)" }} />
      {prefix} {text}
    </span>
  );
}

export function Timeline({ items }: { items: { at: string; title?: string; detail?: string; who?: string; tone?: string }[] }) {
  return (
    <ol className="relative ml-2 border-l border-line pl-4">
      {items.map((it, i) => {
        const at = new Date(it.at);
        const atLabel = Number.isNaN(at.getTime())
          ? it.at
          : at.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
        return (
        <li key={i} className="relative pb-4 last:pb-0">
          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-surface" style={{ background: `var(--${it.tone ?? "brand"})` }} />
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            {it.title && <p className="text-xs font-medium text-ink">{it.title}</p>}
            <span className="text-[0.68rem] text-muted">{atLabel}</span>
          </div>
          {it.detail && <p className="mt-0.5 text-[0.72rem] leading-snug text-muted">{it.detail}</p>}
          {it.who && <p className="mt-0.5 text-[0.68rem] font-medium text-ink-2">{it.who}</p>}
        </li>
        );
      })}
    </ol>
  );
}

export function Section({ title, desc, right, children, className }: { title: string; desc?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[1.02rem] font-semibold text-ink">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-muted">{desc}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function HelpTip({ children }: { children: React.ReactNode }) {
  return (
    <span className="group relative inline-flex">
      <Info size={13} className="text-muted" />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 w-52 -translate-x-1/2 rounded-lg border border-line bg-surface p-2 text-[0.68rem] leading-snug text-ink-2 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
        {children}
      </span>
    </span>
  );
}
