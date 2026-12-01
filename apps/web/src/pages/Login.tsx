import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, AtSign, BadgeCheck, Bot, Building2,
  Check, CheckCircle2, ChevronRight, CircleHelp, Clock, Copy, Eye, EyeOff, Fingerprint,
  Headphones, Info, KeyRound, Loader2, Lock, LogOut, Mail, MessageSquare, Moon,
  RefreshCw, ShieldAlert, ShieldCheck, Smartphone, Sparkles, Sun, Zap,
} from "lucide-react";
import { useApp } from "../store/AppStore";
import { useAuth } from "../store/AuthStore";
import { PasswordStrength } from "../components/PasswordStrength";
import {
  DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD, OTP_RESEND_SECONDS, OTP_TTL_MS,
  PASSWORD_MIN_LENGTH,
} from "../lib/auth";
import { cn } from "../lib/utils";

/* ------------------------------------------------------------------ */
/*  Tiện ích nhỏ                                                       */
/* ------------------------------------------------------------------ */

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* thử cách dự phòng */
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/*  Khối giao diện dùng lại                                            */
/* ------------------------------------------------------------------ */

function FormAlert({ tone = "danger", children }: { tone?: "danger" | "warn" | "info" | "ok"; children: ReactNode }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : AlertCircle;
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[0.72rem] leading-relaxed"
      style={{
        borderColor: `color-mix(in srgb, var(--${tone}) 32%, transparent)`,
        background: `var(--${tone}-soft)`,
        color: `var(--${tone})`,
      }}
    >
      <Icon size={14} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function DemoCode({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-brand/25 bg-brand-soft/60 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[0.62rem] font-semibold uppercase tracking-wide text-brand-deep">
        <Sparkles size={11} /> {label}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <code className="font-display text-[1.15rem] font-bold tracking-[0.32em] text-ink tabular">{code}</code>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm ml-auto"
          title="Sao chép mã"
          aria-label="Sao chép mã"
          onClick={() => {
            void copyText(code).then((ok) => {
              setCopied(ok);
              window.setTimeout(() => setCopied(false), 1800);
            });
          }}
        >
          {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
        </button>
      </div>
      <p className="mt-1 text-[0.6rem] leading-snug text-muted">
        Bản chạy thử hiển thị mã tại đây thay vì gửi email/ứng dụng xác thực.
      </p>
    </div>
  );
}

function OtpInput({
  value, onChange, disabled, autoFocus,
}: { value: string; onChange: (next: string) => void; disabled?: boolean; autoFocus?: boolean }) {
  const LENGTH = 6;
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const chars = Array.from({ length: LENGTH }, (_, index) => {
    const char = value[index] ?? "";
    return /\d/.test(char) ? char : "";
  });

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  const apply = (next: string[]) => onChange(next.map((char) => char || " ").join(""));

  const handleChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    const next = [...chars];
    if (!digits) {
      next[index] = "";
      apply(next);
      return;
    }
    let cursor = index;
    for (const digit of digits) {
      if (cursor >= LENGTH) break;
      next[cursor] = digit;
      cursor += 1;
    }
    apply(next);
    refs.current[Math.min(LENGTH - 1, cursor)]?.focus();
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !chars[index] && index > 0) {
      event.preventDefault();
      const next = [...chars];
      next[index - 1] = "";
      apply(next);
      refs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      refs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowRight" && index < LENGTH - 1) {
      event.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, LENGTH);
    if (!digits) return;
    event.preventDefault();
    const next = Array.from({ length: LENGTH }, (_, index) => digits[index] ?? "");
    apply(next);
    refs.current[Math.min(LENGTH - 1, digits.length)]?.focus();
  };

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {chars.map((char, index) => (
        <input
          key={index}
          ref={(element) => { refs.current[index] = element; }}
          value={char}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          disabled={disabled}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          aria-label={`Chữ số ${index + 1}`}
          className={cn(
            "h-12 w-full min-w-0 rounded-xl border text-center font-display text-lg font-semibold tabular outline-none transition",
            char ? "border-brand bg-brand-soft/60 text-brand-deep" : "border-line-strong bg-surface-2 text-ink",
            "focus:border-brand focus:ring-4 focus:ring-[var(--ring)] disabled:opacity-60",
          )}
        />
      ))}
    </div>
  );
}

function Field({
  id, label, icon: Icon, right, children, hint,
}: { id?: string; label: string; icon: React.ElementType; right?: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="block">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[0.72rem] font-semibold text-ink-2">
        <label htmlFor={id}>{label}</label>
        {right}
      </div>
      <div className="relative">
        <Icon size={15} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted" aria-hidden="true" />
        {children}
      </div>
      {hint}
    </div>
  );
}

const inputClass =
  "h-11 w-full rounded-xl border border-line-strong bg-surface-2 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand focus:bg-surface focus:ring-4 focus:ring-[var(--ring)] disabled:opacity-60";

function PasswordInput({
  id, value, onChange, placeholder, autoComplete = "current-password", autoFocus, disabled, rightPadding = "pr-11",
}: {
  id?: string; value: string; onChange: (next: string) => void; placeholder?: string; autoComplete?: string;
  autoFocus?: boolean; disabled?: boolean; rightPadding?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  return (
    <>
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => setCaps(event.getModifierState?.("CapsLock") ?? false)}
        onKeyUp={(event) => setCaps(event.getModifierState?.("CapsLock") ?? false)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        disabled={disabled}
        className={cn(inputClass, rightPadding)}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-3 hover:text-ink"
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        title={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
      >
        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      {caps && (
        <span className="mt-1 flex items-center gap-1 text-[0.64rem] font-medium text-warn">
          <AlertCircle size={11} /> Caps Lock đang bật
        </span>
      )}
    </>
  );
}

function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="btn btn-primary h-11 w-full rounded-xl text-sm font-semibold shadow-[0_16px_30px_-16px_var(--brand)]"
    >
      {busy ? <Loader2 size={16} className="animate-spin" /> : null}
      {children}
      {!busy ? <ArrowRight size={16} /> : null}
    </button>
  );
}

function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-muted transition-colors hover:text-brand"
    >
      <ArrowLeft size={13} /> {children}
    </button>
  );
}

function ViewHeading({
  icon: Icon, eyebrow, title, subtitle, tone = "brand",
}: { icon: React.ElementType; eyebrow?: string; title: string; subtitle?: ReactNode; tone?: string }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <span
          className="grid h-10 w-10 place-items-center rounded-xl"
          style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}
        >
          <Icon size={19} />
        </span>
        {eyebrow && (
          <span className="chip" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>{eyebrow}</span>
        )}
      </div>
      <h2 className="mt-3.5 font-display text-[1.5rem] font-semibold leading-tight tracking-tight text-ink">{title}</h2>
      {subtitle && <p className="mt-1.5 text-[0.78rem] leading-relaxed text-muted">{subtitle}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Khung thương hiệu bên trái                                         */
/* ------------------------------------------------------------------ */

function BrandChip({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[0.62rem] font-semibold tracking-wide text-white/85 backdrop-blur">
      <Icon size={11} /> {label}
    </span>
  );
}

function Feature({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/10 text-[#ffd3e1] backdrop-blur">
        <Icon size={15} />
      </span>
      <span className="min-w-0 pt-0.5">
        <span className="block text-[0.78rem] font-semibold text-white/90">{title}</span>
        <span className="mt-0.5 block text-[0.7rem] leading-relaxed text-white/55">{desc}</span>
      </span>
    </li>
  );
}

function BrandPanel() {
  return (
    <div className="auth-brand-panel relative hidden overflow-hidden rounded-[1.75rem] border border-white/10 p-8 shadow-[var(--shadow-lg)] lg:flex lg:h-full lg:min-h-[640px] lg:flex-col xl:p-10">
      <div className="auth-brand-grid pointer-events-none absolute inset-0 opacity-70" />
      <motion.div
        className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-[#ff7aa8]/30 auth-glow"
        animate={{ x: [0, 26, 0], y: [0, 20, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-[#7a5cff]/25 auth-glow"
        animate={{ x: [0, -18, 0], y: [0, -24, 0] }}
        transition={{ duration: 17, repeat: Infinity, ease: "easeInOut" }}
      />

      <div className="relative z-10 flex items-start gap-3">
        <img src="/umbo-logo.svg" alt="Ụm Bò" className="h-12 w-12 rounded-2xl shadow-[0_12px_26px_-12px_rgba(0,0,0,0.8)]" />
        <div className="min-w-0">
          <p className="font-display text-[0.95rem] font-semibold leading-tight text-white">Ụm Bò · Bối Bối</p>
          <p className="text-[0.62rem] uppercase tracking-[0.16em] text-white/50">Operations Center</p>
        </div>
        <span className="ml-auto">
          <BrandChip icon={ShieldCheck} label="Nội bộ" />
        </span>
      </div>

      <div className="relative z-10 mt-12 max-w-lg">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[0.62rem] font-semibold text-white/70">
          <span className="dot pulse-dot" style={{ background: "#7dffc4" }} /> Hệ thống đang vận hành
        </span>
        <h1 className="mt-5 font-display text-[2.35rem] font-semibold leading-[1.08] tracking-tight text-white xl:text-[2.65rem]">
          Một cửa vào,
          <br />
          <span className="bg-gradient-to-r from-[#ffb3cd] via-white to-[#d8c7ff] bg-clip-text text-transparent">
            toàn bộ vận hành.
          </span>
        </h1>
        <p className="mt-4 max-w-md text-[0.84rem] leading-relaxed text-white/60">
          Điều hành bán hàng, kho, giao vận, tài chính, AI và hội thoại Zalo trên một
          trung tâm duy nhất — với phân quyền theo vai trò và nhật ký kiểm toán đầy đủ.
        </p>

        <ul className="mt-7 space-y-3.5">
          <Feature icon={Fingerprint} title="Xác thực theo vai trò" desc="Đăng nhập nội bộ, MFA cho vai trò nhạy cảm, khóa tạm khi nhập sai." />
          <Feature icon={Zap} title="Đồng bộ Haravan thời gian thực" desc="Đơn mới, tồn kho và vận đơn cập nhật liên tục trên mọi phân hệ." />
          <Feature icon={Bot} title="AI & Zalo hợp nhất" desc="Bán hàng tự động, hộp thư đa kênh và bàn giao cho nhân viên trong một luồng." />
        </ul>
      </div>

      <div className="relative z-10 mt-auto pt-10">
        <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
          {[["32", "phân hệ"], ["15", "vai trò"], ["2", "thương hiệu"]].map(([value, label]) => (
            <div key={label}>
              <p className="font-display text-xl font-semibold text-white tabular">{value}</p>
              <p className="text-[0.62rem] uppercase tracking-wide text-white/45">{label}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 flex items-center gap-1.5 text-[0.62rem] leading-relaxed text-white/40">
          <Lock size={11} className="shrink-0" />
          Kết nối được bảo vệ · dữ liệu chỉ dành cho nhân sự được cấp quyền
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Đăng nhập                                                          */
/* ------------------------------------------------------------------ */

function SignInView({ onForgot }: { onForgot: () => void }) {
  const { signIn, lastEmail } = useAuth();
  const [email, setEmail] = useState(lastEmail || DEFAULT_ADMIN_EMAIL);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | undefined>(undefined);
  const now = useNow(!!lockedUntil);
  const lockRemaining = lockedUntil ? lockedUntil - now : 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setLockedUntil(undefined);
    if (!email.trim()) {
      setError("Nhập email công ty để đăng nhập.");
      return;
    }
    if (!password) {
      setError("Nhập mật khẩu của tài khoản.");
      return;
    }
    setBusy(true);
    const result = await signIn(email, password, remember);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? "Không thể đăng nhập. Thử lại sau.");
      setLockedUntil(result.lockedUntil);
      return;
    }
    setPassword("");
  };

  return (
    <div className="p-6 sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-2">
        <span className="text-[0.62rem] font-medium uppercase tracking-[0.14em] text-muted">
          Cổng đăng nhập nội bộ
        </span>
        <span className="chip ml-auto" style={{ background: "var(--ok-soft)", color: "var(--ok)" }}>
          <ShieldCheck size={11} /> Cổng an toàn
        </span>
      </div>

      <ViewHeading
        icon={KeyRound}
        title="Đăng nhập"
        subtitle={<>Dùng tài khoản nội bộ do quản trị hệ thống cấp. Mọi phiên đăng nhập đều được ghi nhật ký.</>}
      />

      <form className="mt-6 space-y-4" onSubmit={submit} noValidate>
        <Field id="login-email" label="Email công ty" icon={AtSign}>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ten.nhanvien@umbomilk.vn"
            autoComplete="username"
            autoFocus
            disabled={busy}
            className={inputClass}
          />
        </Field>

        <Field
          id="login-password"
          label="Mật khẩu"
          icon={Lock}
          right={
            <button
              type="button"
              onClick={onForgot}
              className="text-[0.7rem] font-semibold text-brand transition-colors hover:text-brand-deep hover:underline"
            >
              Quên mật khẩu?
            </button>
          }
        >
          <PasswordInput
            id="login-password"
            value={password}
            onChange={setPassword}
            placeholder="Nhập mật khẩu"
            disabled={busy}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-[0.72rem] text-ink-2">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-4 w-4 rounded border-line-strong accent-[var(--brand)]"
            />
            Ghi nhớ đăng nhập 7 ngày
          </label>
          <span className="flex items-center gap-1 text-[0.64rem] text-muted">
            <Smartphone size={11} /> MFA cho vai trò nhạy cảm
          </span>
        </div>

        {error && (
          <FormAlert tone={lockRemaining > 0 ? "warn" : "danger"}>
            {error}
            {lockRemaining > 0 && (
              <span className="mt-1 flex items-center gap-1 font-semibold">
                <Clock size={11} /> Thử lại sau {formatClock(lockRemaining)}
              </span>
            )}
          </FormAlert>
        )}

        <SubmitButton busy={busy}>Đăng nhập</SubmitButton>
      </form>

      <div className="mt-5 rounded-xl border border-dashed border-line-strong bg-surface-2 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-muted">
          <Sparkles size={11} className="text-brand" /> Môi trường dùng thử
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.68rem] text-ink-2">
          <code className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[0.64rem]">{DEFAULT_ADMIN_EMAIL}</code>
          <span className="text-muted">/</span>
          <code className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[0.64rem]">{DEFAULT_ADMIN_PASSWORD}</code>
          <button
            type="button"
            onClick={() => { setEmail(DEFAULT_ADMIN_EMAIL); setPassword(DEFAULT_ADMIN_PASSWORD); setError(null); }}
            className="ml-auto inline-flex items-center gap-1 text-[0.66rem] font-semibold text-brand hover:underline"
          >
            <KeyRound size={11} /> Điền nhanh
          </button>
        </div>
        <p className="mt-1.5 text-[0.6rem] leading-snug text-muted">
          Tài khoản quản trị bật MFA — mã xác thực 6 số sẽ hiển thị ở bước tiếp theo.
        </p>
      </div>

      <p className="mt-4 flex items-center justify-center gap-1 text-center text-[0.62rem] leading-snug text-muted">
        <Lock size={10} className="shrink-0" />
        Không chia sẻ tài khoản. Phiên đăng nhập sẽ tự khóa khi đổi thiết bị.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  MFA                                                                */
/* ------------------------------------------------------------------ */

function MfaView() {
  const { pendingMfa, mfaAttempts, verifyMfa, resendMfa, cancelMfa } = useAuth();
  const { state } = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [backupMode, setBackupMode] = useState(false);
  const now = useNow(!!pendingMfa);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!pendingMfa) return null;
  const user = state.users.find((item) => item.id === pendingMfa.userId);
  const isTotp = pendingMfa.mode === "totp";
  const remaining = pendingMfa.expiresAt - now;
  const digits = code.replace(/\D/g, "");
  const backupChars = code.replace(/[^a-zA-Z0-9]/g, "");
  const ready = isTotp && backupMode ? backupChars.length === 8 : digits.length === 6;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    const result = await verifyMfa(backupMode ? code : digits);
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Mã xác thực không hợp lệ.");
  };

  return (
    <div className="p-6 sm:p-7">
      <div className="flex items-center justify-between gap-2">
        <BackButton onClick={cancelMfa}>Đăng nhập tài khoản khác</BackButton>
        <span className="chip" style={{ background: "var(--surface-3)", color: "var(--muted)" }}>Bước 2/2</span>
      </div>

      <div className="mt-5">
        <ViewHeading
          icon={Fingerprint}
          tone="violet"
          eyebrow="Xác thực hai lớp"
          title="Xác nhận chính là bạn"
          subtitle={
            isTotp ? (
              backupMode ? (
                <>
                  Nhập một mã dự phòng đã lưu cho{" "}
                  <strong className="font-semibold text-ink-2">{user?.name ?? "tài khoản của bạn"}</strong>. Mỗi mã chỉ
                  dùng được một lần.
                </>
              ) : (
                <>
                  Mở ứng dụng xác thực trên điện thoại và nhập mã 6 số cho{" "}
                  <strong className="font-semibold text-ink-2">{user?.name ?? "tài khoản của bạn"}</strong>.
                </>
              )
            ) : (
              <>
                Nhập mã 6 số dành cho <strong className="font-semibold text-ink-2">{user?.name ?? "tài khoản của bạn"}</strong>.
                Mã có hiệu lực {formatClock(remaining)}.
              </>
            )
          }
        />
      </div>

      <form className="mt-6 space-y-4" onSubmit={(event) => void submit(event)}>
        {backupMode ? (
          <div>
            <label htmlFor="mfa-backup" className="mb-1.5 block text-[0.7rem] font-semibold text-ink-2">Mã dự phòng</label>
            <input
              id="mfa-backup"
              value={code}
              autoFocus
              autoComplete="one-time-code"
              placeholder="XXXX-XXXX"
              maxLength={9}
              onChange={(event) => {
                const raw = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
                setCode(raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw);
                setError(null);
              }}
              className="input h-11 text-center font-mono text-base font-semibold tracking-[0.3em]"
            />
          </div>
        ) : (
          <OtpInput value={code} onChange={(next) => { setCode(next); setError(null); }} disabled={busy} autoFocus />
        )}

        {isTotp ? (
          <div className="flex items-center justify-between gap-2 text-[0.66rem] text-muted">
            <span className="flex items-center gap-1">
              <Smartphone size={11} /> Mã đổi mỗi 30 giây
            </span>
            <button
              type="button"
              onClick={() => { setBackupMode((value) => !value); setCode(""); setError(null); }}
              className="inline-flex items-center gap-1 font-semibold text-brand transition-colors hover:text-brand-deep"
            >
              <KeyRound size={11} /> {backupMode ? "Dùng mã 6 số" : "Dùng mã dự phòng"}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-[0.66rem] text-muted">
            <span className="flex items-center gap-1">
              <Clock size={11} /> Hết hạn sau {formatClock(remaining)}
            </span>
            <button
              type="button"
              disabled={cooldown > 0}
              onClick={() => {
                resendMfa();
                setCode("");
                setError(null);
                setCooldown(OTP_RESEND_SECONDS);
              }}
              className="inline-flex items-center gap-1 font-semibold text-brand transition-colors hover:text-brand-deep disabled:cursor-not-allowed disabled:text-muted"
            >
              <RefreshCw size={11} /> {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã"}
            </button>
          </div>
        )}

        {error && <FormAlert>{error}</FormAlert>}
        {mfaAttempts > 0 && !error && <FormAlert tone="warn">Đã nhập sai {mfaAttempts} lần. Tối đa 5 lần cho mỗi mã.</FormAlert>}

        {!isTotp && (
          <>
            <DemoCode code={pendingMfa.code ?? ""} label="Mã xác thực demo" />
            <p className="rounded-lg border border-warn/25 bg-warn-soft px-2.5 py-2 text-[0.62rem] leading-relaxed text-warn">
              Tài khoản chưa đăng ký ứng dụng xác thực nên đang dùng mã demo. Vào hệ thống rồi mở
              <strong className="font-semibold"> Bảo mật tài khoản → Xác thực 2 lớp</strong> để bật TOTP thật.
            </p>
          </>
        )}
        <SubmitButton busy={busy}>Xác nhận & vào hệ thống</SubmitButton>
      </form>

      <p className="mt-4 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-brand" />
        {isTotp
          ? "Mất điện thoại? Dùng một mã dự phòng đã lưu, hoặc liên hệ quản trị để đặt lại 2FA."
          : "Không nhận được mã? Liên hệ IT nội bộ hoặc dùng tài khoản khác. Không chụp màn hình mã xác thực."}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Quên mật khẩu                                                      */
/* ------------------------------------------------------------------ */

type ForgotStep = "email" | "otp" | "password" | "done";

function StepDots({ step }: { step: ForgotStep }) {
  const order: ForgotStep[] = ["email", "otp", "password"];
  const current = Math.max(0, order.indexOf(step));
  return (
    <div className="flex items-center gap-1.5">
      {order.map((item, index) => (
        <span key={item} className="flex items-center gap-1.5">
          <span
            className={cn(
              "grid h-5 w-5 place-items-center rounded-full text-[0.56rem] font-bold transition-colors",
              index < current ? "bg-ok text-white" : index === current ? "bg-brand text-white" : "bg-surface-3 text-muted",
            )}
          >
            {index < current ? <Check size={10} /> : index + 1}
          </span>
          {index < order.length - 1 && (
            <span className={cn("h-px w-5", index < current ? "bg-ok" : "bg-line-strong")} />
          )}
        </span>
      ))}
    </div>
  );
}

function ForgotView({ onBack }: { onBack: () => void }) {
  const { requestReset, verifyReset, completeReset, lastEmail } = useAuth();
  const [step, setStep] = useState<ForgotStep>("email");
  const [email, setEmail] = useState(lastEmail || DEFAULT_ADMIN_EMAIL);
  const [otp, setOtp] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow(step === "otp");

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const sendCode = async () => {
    setError(null);
    const result = await requestReset(email);
    if (!result.ok) {
      setError(result.error ?? "Không thể gửi mã xác nhận.");
      return;
    }
    if (!result.found) {
      setError("Không tìm thấy tài khoản đang hoạt động với email này. Kiểm tra lại hoặc liên hệ quản trị.");
      return;
    }
    setDemoCode(result.code ?? "");
    setExpiresAt(result.expiresAt ?? 0);
    setOtp("");
    setStep("otp");
    setCooldown(OTP_RESEND_SECONDS);
  };

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Nhập đúng địa chỉ email công ty.");
      return;
    }
    setBusy(true);
    void sendCode().finally(() => setBusy(false));
  };

  const submitOtp = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const result = await verifyReset(email, otp);
    setBusy(false);
    if (!result.ok || !result.token) {
      setError(result.error ?? "Mã xác nhận không hợp lệ.");
      return;
    }
    setError(null);
    setToken(result.token);
    setStep("password");
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (password !== confirm) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    const result = await completeReset(token, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? "Không thể đặt lại mật khẩu.");
      return;
    }
    setError(null);
    setStep("done");
  };

  const resetAll = () => {
    setStep("email");
    setOtp("");
    setPassword("");
    setConfirm("");
    setToken("");
    setDemoCode("");
    setError(null);
  };

  return (
    <div className="p-6 sm:p-7">
      <div className="flex items-center justify-between gap-2">
        <BackButton onClick={() => { resetAll(); onBack(); }}>Về đăng nhập</BackButton>
        {step !== "done" && <StepDots step={step} />}
      </div>

      <div className="mt-5">
        <ViewHeading
          icon={step === "done" ? CheckCircle2 : step === "password" ? KeyRound : step === "otp" ? Smartphone : Mail}
          tone={step === "done" ? "ok" : "brand"}
          eyebrow={step === "done" ? "Hoàn tất" : `Bước ${step === "email" ? "1" : step === "otp" ? "2" : "3"}/3`}
          title={
            step === "done" ? "Đã đặt lại mật khẩu"
              : step === "password" ? "Tạo mật khẩu mới"
                : step === "otp" ? "Nhập mã xác nhận"
                  : "Quên mật khẩu?"
          }
          subtitle={
            step === "done" ? <>Mật khẩu cho <strong className="text-ink-2">{email}</strong> đã được cập nhật. Bạn có thể đăng nhập ngay.</>
              : step === "password" ? <>Mật khẩu mới cần tối thiểu {PASSWORD_MIN_LENGTH} ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</>
                : step === "otp" ? <>Nhập mã 6 số đã gửi tới <strong className="text-ink-2">{email}</strong>.</>
                  : "Nhập email tài khoản. Chúng tôi sẽ gửi mã xác nhận 6 số để đặt lại mật khẩu."
          }
        />
      </div>

      {step === "email" && (
        <form className="mt-6 space-y-4" onSubmit={submitEmail} noValidate>
          <Field id="forgot-email" label="Email công ty" icon={AtSign}>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => { setEmail(event.target.value); setError(null); }}
              placeholder="ten.nhanvien@umbomilk.vn"
              autoComplete="username"
              autoFocus
              disabled={busy}
              className={inputClass}
            />
          </Field>
          {error && <FormAlert>{error}</FormAlert>}
          <SubmitButton busy={busy}>Gửi mã xác nhận</SubmitButton>
          <p className="flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
            <Info size={12} className="mt-0.5 shrink-0" />
            Nếu không còn truy cập email, liên hệ quản trị hệ thống để được cấp mật khẩu tạm.
          </p>
        </form>
      )}

      {step === "otp" && (
        <form className="mt-6 space-y-4" onSubmit={submitOtp}>
          <OtpInput value={otp} onChange={(next) => { setOtp(next); setError(null); }} disabled={busy} autoFocus />
          <div className="flex items-center justify-between gap-2 text-[0.66rem] text-muted">
            <span className="flex items-center gap-1">
              <Clock size={11} /> Hết hạn sau {formatClock(expiresAt - now)}
            </span>
            <button
              type="button"
              disabled={cooldown > 0 || busy}
              onClick={() => { setBusy(true); void sendCode().finally(() => setBusy(false)); }}
              className="inline-flex items-center gap-1 font-semibold text-brand transition-colors hover:text-brand-deep disabled:cursor-not-allowed disabled:text-muted"
            >
              <RefreshCw size={11} /> {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã"}
            </button>
          </div>
          {error && <FormAlert>{error}</FormAlert>}
          <DemoCode code={demoCode} label="Mã xác nhận demo" />
          <SubmitButton busy={busy}>Xác nhận mã</SubmitButton>
        </form>
      )}

      {step === "password" && (
        <form className="mt-6 space-y-4" onSubmit={submitPassword} noValidate>
          <Field id="reset-password" label="Mật khẩu mới" icon={Lock}>
            <PasswordInput id="reset-password" value={password} onChange={(next) => { setPassword(next); setError(null); }} placeholder="Tạo mật khẩu mới" autoComplete="new-password" autoFocus />
          </Field>
          <Field id="reset-confirm" label="Xác nhận mật khẩu mới" icon={Lock}>
            <PasswordInput id="reset-confirm" value={confirm} onChange={(next) => { setConfirm(next); setError(null); }} placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" />
          </Field>
          <PasswordStrength value={password} />
          {error && <FormAlert>{error}</FormAlert>}
          <SubmitButton busy={busy}>Lưu mật khẩu mới</SubmitButton>
        </form>
      )}

      {step === "done" && (
        <div className="mt-6 space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-ok/25 bg-ok-soft px-3 py-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ok text-white">
              <Check size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-[0.78rem] font-semibold text-ink">Mật khẩu đã được đổi an toàn</p>
              <p className="mt-0.5 text-[0.66rem] text-muted">Phiên đặt lại đã đóng. Đăng nhập lại bằng mật khẩu mới.</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary h-11 w-full rounded-xl text-sm font-semibold" onClick={() => { resetAll(); onBack(); }}>
            <ArrowLeft size={15} /> Quay lại đăng nhập
          </button>
        </div>
      )}

      <p className="mt-4 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-brand" />
        Vì an toàn, mọi yêu cầu đặt lại mật khẩu và lần đăng nhập đều được ghi vào nhật ký kiểm toán.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Trang đăng nhập                                                    */
/* ------------------------------------------------------------------ */

export default function Login() {
  const { state, dispatch } = useApp();
  const { pendingMfa } = useAuth();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const key = pendingMfa ? "mfa" : mode;

  return (
    <div className="app-bg relative flex min-h-screen flex-col overflow-hidden">
      <div className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-brand/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-[380px] w-[380px] rounded-full bg-violet/10 blur-3xl" />

      <header className="relative z-10 mx-auto flex w-full max-w-[1400px] items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 lg:invisible">
          <img src="/umbo-logo.svg" alt="Ụm Bò" className="h-9 w-9 rounded-xl" />
          <div>
            <p className="font-display text-[0.82rem] font-semibold leading-tight text-ink">Ụm Bò · Bối Bối</p>
            <p className="text-[0.56rem] uppercase tracking-[0.14em] text-muted">Operations Center</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <a
            href="mailto:it@umbomilk.vn"
            className="btn btn-ghost btn-sm hidden items-center gap-1.5 sm:inline-flex"
            title="Liên hệ bộ phận IT"
          >
            <Headphones size={13} /> Hỗ trợ IT
          </a>
          <button
            type="button"
            onClick={() => dispatch({ type: "TOGGLE_THEME" })}
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Đổi giao diện sáng / tối"
            title={state.theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
          >
            {state.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1400px] flex-1 items-center gap-6 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,470px)] lg:gap-10 lg:px-8 lg:pb-12">
        <BrandPanel />

        <div className="mx-auto w-full max-w-[470px] lg:justify-self-end">
          <div className="card overflow-hidden rounded-[1.4rem] shadow-[var(--shadow-lg)]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {key === "mfa" && <MfaView />}
                {key === "forgot" && <ForgotView onBack={() => setMode("login")} />}
                {key === "login" && <SignInView onForgot={() => setMode("forgot")} />}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[0.6rem] text-muted">
            <span className="flex items-center gap-1"><ShieldCheck size={10} /> Phiên mã hoá cục bộ</span>
            <span className="hidden h-3 w-px bg-line-strong sm:block" />
            <span>CÔNG TY TNHH UNIQUE&amp;NICHE GROUP</span>
            <span className="hidden h-3 w-px bg-line-strong sm:block" />
            <span className="flex items-center gap-1"><Building2 size={10} /> v1.0.0</span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-[1400px] px-4 pb-5 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-1.5 border-t border-line pt-3 text-[0.6rem] text-muted sm:flex-row">
          <span>ỤM BÒ MILK SOFTWARE · Trung tâm điều hành hợp nhất</span>
          <span className="flex flex-wrap items-center justify-center gap-3">
            <span className="flex items-center gap-1"><Activity size={10} /> 32 phân hệ</span>
            <span className="flex items-center gap-1"><BadgeCheck size={10} /> Phân quyền theo vai trò</span>
            <span className="flex items-center gap-1"><MessageSquare size={10} /> Zalo &amp; Haravan</span>
          </span>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Bắt buộc đổi mật khẩu & màn hình chờ                               */
/* ------------------------------------------------------------------ */

export function ForcePasswordChange() {
  const { session, changeOwnPassword, signOut } = useAuth();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!current) { setError("Nhập mật khẩu tạm vừa dùng để đăng nhập."); return; }
    if (next !== confirm) { setError("Mật khẩu xác nhận không khớp."); return; }
    setBusy(true);
    const result = await changeOwnPassword(current, next);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? "Không thể cập nhật mật khẩu.");
      return;
    }
    addToast({
      title: "Đã cập nhật mật khẩu",
      body: "Bạn có thể tiếp tục làm việc với mật khẩu mới.",
      severity: "P3",
      route: "/dashboard",
    });
    navigate("/", { replace: true });
  };

  return (
    <div className="app-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -left-32 top-0 h-[420px] w-[420px] rounded-full bg-brand/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-[420px] w-[420px] rounded-full bg-violet/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-[520px]">
        <div className="mb-4 flex items-center justify-center gap-2.5">
          <img src="/umbo-logo.svg" alt="Ụm Bò" className="h-10 w-10 rounded-xl" />
          <div>
            <p className="font-display text-[0.9rem] font-semibold leading-tight text-ink">Ụm Bò · Bối Bối</p>
            <p className="text-[0.58rem] uppercase tracking-[0.14em] text-muted">Bảo mật tài khoản</p>
          </div>
        </div>

        <div className="card rounded-[1.4rem] p-6 shadow-[var(--shadow-lg)] sm:p-7">
          <ViewHeading
            icon={ShieldAlert}
            tone="warn"
            eyebrow="Bắt buộc"
            title="Đổi mật khẩu trước khi tiếp tục"
            subtitle={
              <>
                Tài khoản <strong className="text-ink-2">{session?.email}</strong> đang dùng mật khẩu tạm do quản trị cấp.
                Đặt mật khẩu riêng để bảo vệ phiên làm việc.
              </>
            }
          />

          <form className="mt-6 space-y-4" onSubmit={submit} noValidate>
            <Field id="pwd-current" label="Mật khẩu tạm hiện tại" icon={Lock}>
              <PasswordInput id="pwd-current" value={current} onChange={(value) => { setCurrent(value); setError(null); }} placeholder="Nhập mật khẩu vừa đăng nhập" autoComplete="current-password" autoFocus />
            </Field>
            <Field id="pwd-new" label="Mật khẩu mới" icon={KeyRound}>
              <PasswordInput id="pwd-new" value={next} onChange={(value) => { setNext(value); setError(null); }} placeholder="Tạo mật khẩu riêng" autoComplete="new-password" />
            </Field>
            <Field id="pwd-confirm" label="Xác nhận mật khẩu mới" icon={KeyRound}>
              <PasswordInput id="pwd-confirm" value={confirm} onChange={(value) => { setConfirm(value); setError(null); }} placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" />
            </Field>
            <PasswordStrength value={next} />
            {error && <FormAlert>{error}</FormAlert>}
            <SubmitButton busy={busy}>Lưu mật khẩu &amp; tiếp tục</SubmitButton>
          </form>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1 text-[0.68rem] font-semibold text-muted transition-colors hover:text-danger"
            >
              <LogOut size={12} /> Đăng xuất
            </button>
            <span className="flex items-center gap-1 text-[0.6rem] text-muted">
              <ShieldCheck size={11} className="text-brand" /> Mật khẩu lưu dạng băm PBKDF2
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthSplash() {
  return (
    <div className="app-bg grid min-h-screen place-items-center px-4">
      <div className="flex flex-col items-center gap-3">
        <div className="relative">
          <img src="/umbo-logo.svg" alt="Ụm Bò" className="h-14 w-14 rounded-2xl shadow-[var(--shadow)]" />
          <span className="absolute -inset-2 -z-10 rounded-3xl bg-brand/20 blur-xl" />
        </div>
        <p className="font-display text-sm font-semibold text-ink">Ụm Bò · Bối Bối</p>
        <p className="flex items-center gap-1.5 text-[0.7rem] text-muted">
          <Loader2 size={12} className="animate-spin text-brand" /> Đang kiểm tra phiên đăng nhập…
        </p>
      </div>
    </div>
  );
}
