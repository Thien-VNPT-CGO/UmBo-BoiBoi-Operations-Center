import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, AtSign, BadgeCheck, Bot, Building2,
  Check, CheckCircle2, ChevronRight, CircleHelp, Clock, Copy, Eye, EyeOff, Fingerprint,
  Headphones, Info, KeyRound, Loader2, Lock, LogOut, Mail, MessageSquare, Moon,
  ShieldAlert, ShieldCheck, Smartphone, Sun, Zap,
} from "lucide-react";
import { useApp } from "../store/AppStore";
import { useAuth } from "../store/AuthStore";
import { PasswordStrength } from "../components/PasswordStrength";
import {
  COMPANY_EMAIL_SUFFIX,
} from "../lib/auth";
import { formatSecret, otpauthUri, TOTP_PERIOD } from "../lib/totp";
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
        <img src="/umbo-logo.png" alt="Ụm Bò" className="h-12 w-12 object-contain drop-shadow-[0_12px_26px_rgba(0,0,0,0.55)]" />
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
/*  Thiết lập lần đầu                                                  */
/* ------------------------------------------------------------------ */

function SetupView() {
  const { completeSetup, unavailable } = useAuth();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!token.trim()) {
      setError("Nhập mã khởi tạo lấy từ máy chủ.");
      return;
    }
    if (password !== confirm) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    const result = await completeSetup(password, token);
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Không thể khởi tạo tài khoản quản trị.");
  };

  return (
    <div className="p-6 sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-2">
        <span className="text-[0.62rem] font-medium uppercase tracking-[0.14em] text-muted">Khởi tạo hệ thống</span>
        <span className="chip ml-auto" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>
          <ShieldAlert size={11} /> Lần chạy đầu
        </span>
      </div>

      <ViewHeading
        icon={ShieldCheck}
        tone="violet"
        title="Đặt mật khẩu quản trị"
        subtitle={
          <>
            Hệ thống chưa có mật khẩu cho tài khoản quản trị gốc. Tự đặt mật khẩu riêng ngay bây giờ — không có mật
            khẩu mặc định nào được gieo sẵn.
          </>
        }
      />

      <form className="mt-6 space-y-4" onSubmit={(event) => void submit(event)} noValidate>
        <Field id="setup-token" label="Mã khởi tạo máy chủ" icon={KeyRound}>
          <input
            id="setup-token"
            value={token}
            onChange={(event) => { setToken(event.target.value); setError(null); }}
            placeholder="Dán mã trong .auth/setup-token.txt"
            autoComplete="off"
            autoFocus
            disabled={busy}
            className={inputClass}
          />
        </Field>
        <p className="-mt-2 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
          <ShieldCheck size={12} className="mt-0.5 shrink-0 text-brand" />
          Mã chỉ nằm trên máy chủ: xem tệp <code className="font-mono text-ink-2">.auth/setup-token.txt</code> hoặc
          biến môi trường <code className="font-mono text-ink-2">AUTH_SETUP_TOKEN</code>. Chỉ người triển khai mới có mã này.
        </p>
        <Field id="setup-password" label="Mật khẩu quản trị" icon={Lock}>
          <PasswordInput
            id="setup-password"
            value={password}
            onChange={(next) => { setPassword(next); setError(null); }}
            placeholder="Tối thiểu 8 ký tự, có hoa/thường/số/ký tự đặc biệt"
            autoComplete="new-password"
            autoFocus
            disabled={busy}
          />
        </Field>
        <PasswordStrength value={password} />
        <Field id="setup-confirm" label="Xác nhận mật khẩu" icon={Lock}>
          <PasswordInput
            id="setup-confirm"
            value={confirm}
            onChange={(next) => { setConfirm(next); setError(null); }}
            placeholder="Nhập lại mật khẩu"
            autoComplete="new-password"
            disabled={busy}
          />
        </Field>

        {error && <FormAlert>{error}</FormAlert>}
        {unavailable && !error && <FormAlert tone="warn">{unavailable}</FormAlert>}

        <SubmitButton busy={busy}>Lưu &amp; tiếp tục</SubmitButton>
      </form>

      <p className="mt-4 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-brand" />
        Sau bước này, lần đăng nhập đầu tiên sẽ yêu cầu đăng ký ứng dụng xác thực (2FA) trước khi vào hệ thống.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Đăng nhập                                                          */
/* ------------------------------------------------------------------ */

function SignInView({ onForgot }: { onForgot: () => void }) {
  const { signIn, unavailable } = useAuth();
  // Luôn để trống: không gợi ý sẵn email của người đăng nhập trước (đặc biệt là
  // tài khoản quản trị) để không lộ danh tính khi chia sẻ link cho nhân viên.
  const [email, setEmail] = useState("");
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
        <Field
          id="login-email"
          label="Email công ty"
          icon={AtSign}
          hint={
            <p className="mt-1 text-[0.62rem] text-muted">
              Tài khoản nhân sự dùng đuôi <strong className="font-medium text-ink-2">{COMPANY_EMAIL_SUFFIX}</strong>.
            </p>
          }
        >
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ten.nhanvien@umbomilk.boiboi.vn"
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
        {unavailable && !error && <FormAlert tone="warn">{unavailable}</FormAlert>}

        <SubmitButton busy={busy}>Đăng nhập</SubmitButton>
      </form>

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

function MfaEnrollView() {
  const { pendingMfa, mfaAttempts, verifyMfa, cancelMfa } = useAuth();
  const { state } = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState<"secret" | "backup" | null>(null);
  const now = useNow(!!pendingMfa);

  const user = pendingMfa ? state.users.find((item) => item.id === pendingMfa.userId) : undefined;
  const secret = pendingMfa?.secret ?? "";
  // Không dùng email quản trị làm nhãn dự phòng để tránh lộ danh tính.
  const email = user?.email ?? "tài khoản nội bộ";
  const backupCodes = pendingMfa?.backupCodes ?? [];

  useEffect(() => {
    if (!secret) {
      setQr(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const { default: QRCode } = await import("qrcode");
        const url = await QRCode.toDataURL(otpauthUri(secret, email), {
          margin: 1,
          width: 320,
          errorCorrectionLevel: "M",
          color: { dark: "#1b0911", light: "#ffffff" },
        });
        if (!cancelled) setQr(url);
      } catch {
        if (!cancelled) setQr(null);
      }
    })();
    return () => { cancelled = true; };
  }, [secret, email]);

  if (!pendingMfa) return null;
  const remaining = pendingMfa.expiresAt - now;
  const digits = code.replace(/\D/g, "");
  const ready = digits.length === 6;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    const result = await verifyMfa(digits);
    setBusy(false);
    if (!result.ok) setError(result.error ?? "Mã xác thực không hợp lệ.");
  };

  return (
    <div className="p-6 sm:p-7">
      <div className="flex items-center justify-between gap-2">
        <BackButton onClick={cancelMfa}>Đăng nhập tài khoản khác</BackButton>
        <span className="chip" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>Bắt buộc 2FA</span>
      </div>

      <div className="mt-5">
        <ViewHeading
          icon={ShieldCheck}
          tone="violet"
          eyebrow="Thiết lập lần đầu"
          title="Đăng ký xác thực hai lớp"
          subtitle={
            <>
              Tài khoản <strong className="font-semibold text-ink-2">{user?.name ?? "của bạn"}</strong> bắt buộc dùng 2FA.
              Quét mã QR bằng ứng dụng xác thực để hoàn tất đăng nhập.
            </>
          }
        />
      </div>

      <form className="mt-6 space-y-4" onSubmit={(event) => void submit(event)}>
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2 p-3 sm:flex-row">
          <div className="mx-auto grid h-[132px] w-[132px] shrink-0 place-items-center rounded-lg bg-white p-1.5 shadow-sm">
            {qr ? (
              <img src={qr} alt="Mã QR đăng ký xác thực hai lớp" className="h-full w-full" />
            ) : (
              <Loader2 size={20} className="animate-spin text-muted" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted">Không quét được mã?</p>
            <p className="mt-1 text-[0.68rem] leading-relaxed text-muted">Nhập khóa thủ công vào ứng dụng xác thực:</p>
            <div className="mt-1.5 flex items-center gap-1.5">
              <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-surface px-2 py-1 font-mono text-[0.68rem] tracking-wider text-ink">
                {formatSecret(secret)}
              </code>
              <button
                type="button"
                className="btn btn-ghost btn-sm shrink-0"
                onClick={() => {
                  void copyText(secret).then((ok) => {
                    setCopied(ok ? "secret" : null);
                    window.setTimeout(() => setCopied(null), 1600);
                  });
                }}
              >
                {copied === "secret" ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
              </button>
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-[0.62rem] text-muted">
              <Clock size={11} /> Mã đổi mỗi {TOTP_PERIOD} giây · thuật toán SHA1
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-warn/25 bg-warn-soft/60 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-warn">Mã dự phòng — lưu ngay</p>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-[0.64rem] font-semibold text-brand hover:underline"
              onClick={() => {
                void copyText(backupCodes.join("\n")).then((ok) => {
                  setCopied(ok ? "backup" : null);
                  window.setTimeout(() => setCopied(null), 1600);
                });
              }}
            >
              {copied === "backup" ? <Check size={11} className="text-ok" /> : <Copy size={11} />} Sao chép tất cả
            </button>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-4">
            {backupCodes.map((item) => (
              <code key={item} className="rounded-md bg-surface px-1.5 py-1 text-center font-mono text-[0.66rem] text-ink-2">{item}</code>
            ))}
          </div>
          <p className="mt-1.5 text-[0.6rem] leading-snug text-muted">
            Mỗi mã dùng một lần. Cất ở nơi an toàn; đây là cách duy nhất vào hệ thống nếu mất điện thoại.
          </p>
        </div>

        <div>
          <label htmlFor="mfa-enroll-code" className="mb-1.5 block text-[0.7rem] font-semibold text-ink-2">Mã 6 số từ ứng dụng xác thực</label>
          <OtpInput value={code} onChange={(next) => { setCode(next); setError(null); }} disabled={busy} autoFocus />
        </div>

        {error && <FormAlert>{error}</FormAlert>}
        {mfaAttempts > 0 && !error && <FormAlert tone="warn">Đã nhập sai {mfaAttempts} lần. Tối đa 5 lần.</FormAlert>}

        <SubmitButton busy={busy}>Xác nhận &amp; vào hệ thống</SubmitButton>
      </form>

      <p className="mt-4 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <Clock size={12} className="mt-0.5 shrink-0 text-brand" />
        Phiên thiết lập còn {formatClock(remaining)}. Hết hạn thì đăng nhập lại để tạo khóa mới.
      </p>
    </div>
  );
}

function MfaView() {
  const { pendingMfa, mfaAttempts, verifyMfa, cancelMfa } = useAuth();
  const { state } = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backupMode, setBackupMode] = useState(false);
  const now = useNow(!!pendingMfa);

  if (!pendingMfa) return null;
  if (pendingMfa.mode === "enroll") return <MfaEnrollView />;

  const user = state.users.find((item) => item.id === pendingMfa.userId);
  const remaining = pendingMfa.expiresAt - now;
  const digits = code.replace(/\D/g, "");
  const backupChars = code.replace(/[^a-zA-Z0-9]/g, "");
  const ready = backupMode ? backupChars.length === 8 : digits.length === 6;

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

        {error && <FormAlert>{error}</FormAlert>}
        {mfaAttempts > 0 && !error && <FormAlert tone="warn">Đã nhập sai {mfaAttempts} lần. Tối đa 5 lần cho mỗi mã.</FormAlert>}

        <SubmitButton busy={busy}>Xác nhận &amp; vào hệ thống</SubmitButton>
      </form>

      <p className="mt-4 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-brand" />
        Mất điện thoại? Dùng một mã dự phòng đã lưu, hoặc liên hệ quản trị để đặt lại 2FA.
        Phiên còn {formatClock(remaining)}.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Khôi phục mật khẩu (không dùng mã hiển thị trên trình duyệt)        */
/* ------------------------------------------------------------------ */

function RecoveryView({ onBack }: { onBack: () => void }) {
  return (
    <div className="p-6 sm:p-7">
      <div className="flex items-center justify-between gap-2">
        <BackButton onClick={onBack}>Về đăng nhập</BackButton>
        <span className="chip" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>Qua quản trị</span>
      </div>

      <div className="mt-5">
        <ViewHeading
          icon={KeyRound}
          tone="brand"
          eyebrow="Khôi phục truy cập"
          title="Quên mật khẩu?"
          subtitle={
            <>
              Hệ thống không gửi mã đặt lại qua trình duyệt. Quản trị hệ thống cấp lại mật khẩu tạm để bảo vệ dữ liệu thật.
            </>
          }
        />
      </div>

      <ol className="mt-6 space-y-2 rounded-xl border border-line bg-surface-2 px-3 py-3 text-[0.72rem] text-ink-2">
        {[
          "Liên hệ Quản trị hệ thống (M10 · IAM) hoặc bộ phận IT nội bộ.",
          "Quản trị cấp mật khẩu tạm cho tài khoản của bạn trong mục Tài khoản.",
          "Đăng nhập bằng mật khẩu tạm; hệ thống bắt buộc đặt mật khẩu riêng ngay sau đó.",
        ].map((item, index) => (
          <li key={item} className="flex items-start gap-2">
            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.55rem] font-bold text-brand-deep">{index + 1}</span>
            <span>{item}</span>
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <a href="mailto:it@umbomilk.vn" className="btn btn-primary h-10 flex-1 rounded-xl text-[0.78rem] font-semibold">
          <Mail size={14} /> Liên hệ IT
        </a>
        <button type="button" className="btn h-10 flex-1 rounded-xl text-[0.78rem] font-semibold" onClick={onBack}>
          <ArrowLeft size={14} /> Quay lại đăng nhập
        </button>
      </div>

      <p className="mt-4 flex items-start gap-1.5 text-[0.62rem] leading-relaxed text-muted">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-brand" />
        Mọi lần cấp lại mật khẩu và đăng nhập đều được ghi vào nhật ký kiểm toán.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Trang đăng nhập                                                    */
/* ------------------------------------------------------------------ */

export default function Login() {
  const { state, dispatch } = useApp();
  const { pendingMfa, needsSetup } = useAuth();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const key = pendingMfa ? "mfa" : needsSetup ? "setup" : mode;

  return (
    <div className="app-bg relative flex min-h-screen flex-col overflow-hidden">
      <div className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-brand/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-[380px] w-[380px] rounded-full bg-violet/10 blur-3xl" />

      <header className="relative z-10 mx-auto flex w-full max-w-[1400px] items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 lg:invisible">
          <img src="/umbo-logo.png" alt="Ụm Bò" className="h-9 w-9 object-contain" />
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
                {key === "setup" && <SetupView />}
                {key === "forgot" && <RecoveryView onBack={() => setMode("login")} />}
                {key === "login" && <SignInView onForgot={() => setMode("forgot")} />}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[0.6rem] text-muted">
            <span className="flex items-center gap-1"><ShieldCheck size={10} /> Phiên máy chủ · cookie HttpOnly</span>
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
          <img src="/umbo-logo.png" alt="Ụm Bò" className="h-10 w-10 object-contain" />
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
          <img src="/umbo-logo.png" alt="Ụm Bò" className="h-14 w-14 object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.35)]" />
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
