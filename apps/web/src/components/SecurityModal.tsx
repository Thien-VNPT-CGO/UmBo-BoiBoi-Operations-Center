import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check, CheckCircle2, Copy, KeyRound, Loader2, Lock, QrCode, RefreshCw,
  ShieldAlert, ShieldCheck, Smartphone, Sparkles, Timer, TriangleAlert,
} from "lucide-react";
import { Modal, Tabs } from "./ui";
import { PasswordStrength } from "./PasswordStrength";
import { useAuth } from "../store/AuthStore";
import { useApp } from "../store/AppStore";
import { roleDef } from "../lib/rbac";
import { formatSecret, otpauthUri, TOTP_PERIOD } from "../lib/totp";
import { cn } from "../lib/utils";

type Tab = "password" | "totp";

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

function CopyButton({ value, label = "Sao chép" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={() => {
        void copyText(value).then((ok) => {
          setCopied(ok);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />} {copied ? "Đã sao chép" : label}
    </button>
  );
}

function Notice({ tone, icon: Icon, children }: { tone: "info" | "warn" | "danger" | "ok"; icon: React.ElementType; children: ReactNode }) {
  return (
    <div
      className="flex items-start gap-2 rounded-lg border px-3 py-2 text-[0.68rem] leading-relaxed"
      style={{ borderColor: `color-mix(in srgb, var(--${tone}) 28%, transparent)`, background: `var(--${tone}-soft)`, color: `var(--${tone})` }}
    >
      <Icon size={13} className="mt-0.5 shrink-0" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}

function Field({
  id, label, icon: Icon, children,
}: { id: string; label: string; icon: React.ElementType; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[0.7rem] font-semibold text-ink-2">{label}</label>
      <div className="relative">
        <Icon size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

const inputClass =
  "h-10 w-full rounded-lg border border-line-strong bg-surface-2 pl-9 pr-3 text-[0.8rem] text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-[var(--ring)]";

/* ------------------------------------------------------------------ */
/*  Mật khẩu                                                           */
/* ------------------------------------------------------------------ */

function PasswordPane({ onDone }: { onDone: () => void }) {
  const { changeOwnPassword } = useAuth();
  const { addToast, currentUser } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (busy) return;
    setError(null);
    if (!current) { setError("Nhập mật khẩu hiện tại."); return; }
    if (next !== confirm) { setError("Mật khẩu xác nhận không khớp."); return; }
    setBusy(true);
    const result = await changeOwnPassword(current, next);
    setBusy(false);
    if (!result.ok) { setError(result.error ?? "Không thể đổi mật khẩu."); return; }
    setDone(true);
    setCurrent(""); setNext(""); setConfirm("");
    addToast({
      title: "Đã đổi mật khẩu",
      body: `${currentUser.name} · mật khẩu mới đã được lưu an toàn trên thiết bị này.`,
      severity: "P3",
    });
  };

  if (done) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-xl border border-ok/25 bg-ok-soft px-3 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ok text-white"><CheckCircle2 size={18} /></span>
          <div>
            <p className="text-sm font-semibold text-ink">Mật khẩu đã được cập nhật</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Lần đăng nhập sau hãy dùng mật khẩu mới. Thiết bị khác đang mở phiên nên đăng xuất và đăng nhập lại.
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-primary w-full" onClick={onDone}><CheckCircle2 size={14} /> Hoàn tất</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Field id="chg-current" label="Mật khẩu hiện tại" icon={Lock}>
        <input
          id="chg-current" type="password" value={current} autoComplete="current-password" placeholder="Nhập mật khẩu đang dùng"
          onChange={(event) => { setCurrent(event.target.value); setError(null); }} className={inputClass}
        />
      </Field>
      <Field id="chg-new" label="Mật khẩu mới" icon={KeyRound}>
        <input
          id="chg-new" type="password" value={next} autoComplete="new-password" placeholder="Tạo mật khẩu mới"
          onChange={(event) => { setNext(event.target.value); setError(null); }} className={inputClass}
        />
      </Field>
      <Field id="chg-confirm" label="Xác nhận mật khẩu mới" icon={KeyRound}>
        <input
          id="chg-confirm" type="password" value={confirm} autoComplete="new-password" placeholder="Nhập lại mật khẩu mới"
          onChange={(event) => { setConfirm(event.target.value); setError(null); }} className={inputClass}
        />
      </Field>
      <PasswordStrength value={next} />
      {error && <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[0.72rem] font-medium text-danger">{error}</p>}
      <Notice tone="info" icon={ShieldCheck}>Mật khẩu được băm PBKDF2-SHA256 trước khi lưu. Hệ thống không giữ mật khẩu gốc.</Notice>
      <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => void submit()}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Lưu mật khẩu
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Xác thực hai lớp                                                   */
/* ------------------------------------------------------------------ */

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="space-y-3">
      <Notice tone="warn" icon={TriangleAlert}>
        Đây là lần duy nhất hiển thị đầy đủ mã dự phòng. Hãy lưu vào nơi an toàn — mỗi mã dùng được một lần.
      </Notice>
      <div className="rounded-xl border border-line bg-surface-2 p-3">
        <div className="grid grid-cols-2 gap-1.5">
          {codes.map((code) => (
            <code key={code} className="rounded-lg border border-line bg-surface px-2 py-1.5 text-center font-mono text-[0.74rem] font-semibold tracking-wider text-ink">
              {code}
            </code>
          ))}
        </div>
        <div className="mt-2 flex justify-end">
          <CopyButton value={codes.join("\n")} label="Sao chép tất cả" />
        </div>
      </div>
      <label className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.7rem] leading-relaxed text-ink-2">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} className="mt-0.5 accent-[var(--brand)]" />
        Tôi đã lưu mã dự phòng ở nơi an toàn.
      </label>
      <button type="button" className="btn btn-primary w-full" disabled={!saved} onClick={onDone}>
        <Check size={14} /> Hoàn tất thiết lập
      </button>
    </div>
  );
}

function ConfirmAction({
  mode, onCancel, onSuccess,
}: { mode: "disable" | "regenerate"; onCancel: () => void; onSuccess: (codes?: string[]) => void }) {
  const { disableTotp, regenerateBackupCodes } = useAuth();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const result = mode === "disable"
      ? await disableTotp(password, code)
      : await regenerateBackupCodes(password, code);
    setBusy(false);
    if (!result.ok) { setError(result.error ?? "Không thể xác nhận."); return; }
    onSuccess(mode === "regenerate" ? (result as { backupCodes?: string[] }).backupCodes : undefined);
  };

  return (
    <div className="space-y-3">
      <Notice tone={mode === "disable" ? "danger" : "info"} icon={mode === "disable" ? ShieldAlert : RefreshCw}>
        {mode === "disable"
          ? "Tắt xác thực hai lớp sẽ giảm mức bảo vệ tài khoản. Xác nhận bằng mật khẩu và mã hiện tại."
          : "Mã dự phòng cũ sẽ mất hiệu lực ngay khi tạo bộ mới. Xác nhận bằng mật khẩu và mã hiện tại."}
      </Notice>
      <Field id="sec-password" label="Mật khẩu hiện tại" icon={Lock}>
        <input
          id="sec-password" type="password" value={password} autoComplete="current-password" placeholder="Nhập mật khẩu"
          onChange={(event) => { setPassword(event.target.value); setError(null); }} className={inputClass}
        />
      </Field>
      <Field id="sec-code" label="Mã xác thực hoặc mã dự phòng" icon={Smartphone}>
        <input
          id="sec-code" value={code} inputMode="numeric" autoComplete="one-time-code" placeholder="123456 hoặc XXXX-XXXX"
          onChange={(event) => { setCode(event.target.value); setError(null); }} className={cn(inputClass, "font-mono tracking-widest")}
        />
      </Field>
      {error && <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[0.72rem] font-medium text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn flex-1" onClick={onCancel}>Hủy</button>
        <button
          type="button"
          className={cn("btn flex-1", mode === "disable" ? "btn-danger" : "btn-primary")}
          disabled={busy}
          onClick={() => void submit()}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : mode === "disable" ? <ShieldAlert size={14} /> : <RefreshCw size={14} />}
          {mode === "disable" ? "Tắt 2FA" : "Tạo bộ mã mới"}
        </button>
      </div>
    </div>
  );
}

function TwoFactorPane() {
  const { currentUser } = useApp();
  const { totpStatus, newTotpSecret, currentTotpCode, enableTotp } = useAuth();
  const status = totpStatus(currentUser.id);
  const sensitive = roleDef(currentUser.role).sensitive;

  const [enrolling, setEnrolling] = useState(false);
  const [secret, setSecret] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [confirmMode, setConfirmMode] = useState<"disable" | "regenerate" | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(TOTP_PERIOD - (Math.floor(Date.now() / 1000) % TOTP_PERIOD));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft(TOTP_PERIOD - (Math.floor(Date.now() / 1000) % TOTP_PERIOD));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!secret) { setQr(null); return; }
    let cancelled = false;
    void (async () => {
      try {
        const { default: QRCode } = await import("qrcode");
        const url = await QRCode.toDataURL(otpauthUri(secret, currentUser.email), {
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
  }, [secret, currentUser.email]);

  const startEnrollment = () => {
    setSecret(newTotpSecret());
    setCode("");
    setError(null);
    setEnrolling(true);
  };

  const confirmEnrollment = async () => {
    if (busy) return;
    if (code.replace(/\D/g, "").length !== 6) { setError("Nhập đủ 6 chữ số từ ứng dụng xác thực."); return; }
    setBusy(true);
    const result = await enableTotp(secret, code);
    setBusy(false);
    if (!result.ok || !result.backupCodes) {
      setError(result.error ?? "Không thể bật xác thực hai lớp.");
      return;
    }
    setBackupCodes(result.backupCodes);
    setEnrolling(false);
  };

  const filled = code.replace(/\D/g, "").length === 6;
  const remaining = secondsLeft;

  if (backupCodes) return <BackupCodes codes={backupCodes} onDone={() => { setBackupCodes(null); setSecret(""); setCode(""); }} />;

  if (status.enrolled) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-xl border border-ok/25 bg-ok-soft px-3.5 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ok text-white"><ShieldCheck size={18} /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Đã bật xác thực hai lớp</p>
            <p className="mt-0.5 text-[0.7rem] leading-relaxed text-muted">
              Thiết bị xác thực đã liên kết với <strong className="text-ink-2">{currentUser.email}</strong>
              {status.enabledAt ? ` · từ ${new Date(status.enabledAt).toLocaleDateString("vi-VN")}` : ""}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="flex items-center gap-1 text-[0.62rem] font-semibold uppercase tracking-wide text-muted"><Smartphone size={11} /> Phương thức</p>
            <p className="mt-1 text-[0.78rem] font-semibold text-ink">Ứng dụng xác thực</p>
            <p className="text-[0.64rem] text-muted">TOTP · đổi mã mỗi 30 giây</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="flex items-center gap-1 text-[0.62rem] font-semibold uppercase tracking-wide text-muted"><KeyRound size={11} /> Mã dự phòng</p>
            <p className={cn("mt-1 text-[0.78rem] font-semibold", status.backupRemaining <= 2 ? "text-warn" : "text-ink")}>
              Còn {status.backupRemaining}/{status.backupTotal} mã
            </p>
            <p className="text-[0.64rem] text-muted">Mỗi mã dùng một lần</p>
          </div>
        </div>

        {status.backupRemaining <= 2 && (
          <Notice tone="warn" icon={TriangleAlert}>
            Bạn sắp hết mã dự phòng. Tạo bộ mã mới để không bị khóa ngoài hệ thống.
          </Notice>
        )}

        {confirmMode ? (
          <ConfirmAction
            mode={confirmMode}
            onCancel={() => setConfirmMode(null)}
            onSuccess={(codes) => {
              setConfirmMode(null);
              if (codes) setBackupCodes(codes);
            }}
          />
        ) : (
          <div className="space-y-2">
            <button type="button" className="btn w-full" onClick={() => setConfirmMode("regenerate")}>
              <RefreshCw size={14} /> Tạo lại mã dự phòng
            </button>
            <button
              type="button"
              className="btn btn-danger w-full"
              disabled={sensitive}
              title={sensitive ? "Vai trò nhạy cảm bắt buộc giữ 2FA" : "Tắt xác thực hai lớp"}
              onClick={() => setConfirmMode("disable")}
            >
              <ShieldAlert size={14} /> Tắt xác thực hai lớp
            </button>
            {sensitive && (
              <p className="text-center text-[0.62rem] leading-relaxed text-muted">
                Vai trò <strong className="text-ink-2">{currentUser.role}</strong> là nhạy cảm nên bắt buộc giữ 2FA.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  if (enrolling) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[0.72rem] font-semibold text-ink">Bước 2 · Quét mã và xác nhận</p>
          <button type="button" className="text-[0.68rem] font-semibold text-muted hover:text-brand" onClick={() => { setEnrolling(false); setSecret(""); setCode(""); setError(null); }}>
            Hủy
          </button>
        </div>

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
              <CopyButton value={secret} label="" />
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-[0.62rem] text-muted">
              <Timer size={11} /> Mã đổi sau {remaining}s · thuật toán SHA1
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="enroll-code" className="mb-1 block text-[0.7rem] font-semibold text-ink-2">Mã 6 số từ ứng dụng xác thực</label>
          <input
            id="enroll-code"
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            onChange={(event) => { setCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(null); }}
            className="h-11 w-full rounded-lg border border-line-strong bg-surface-2 text-center font-display text-lg font-semibold tracking-[0.4em] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-[var(--ring)]"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-[0.62rem] text-muted">Bản demo: lấy mã hiện tại của khóa trên</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-[0.64rem] font-semibold text-brand hover:underline"
              onClick={() => { void currentTotpCode(secret).then((value) => { setCode(value); setError(null); }); }}
            >
              <Sparkles size={11} /> Điền mã demo
            </button>
          </div>
        </div>

        {error && <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[0.72rem] font-medium text-danger">{error}</p>}

        <button type="button" className="btn btn-primary w-full" disabled={busy || !filled} onClick={() => void confirmEnrollment()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Bật xác thực hai lớp
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: "var(--violet-soft)", color: "var(--violet)" }}>
          <QrCode size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Xác thực hai lớp (TOTP)</p>
          <p className="mt-0.5 text-[0.7rem] leading-relaxed text-muted">
            Thêm một lớp bảo vệ: sau mật khẩu, hệ thống yêu cầu mã 6 số sinh ra trên điện thoại của bạn.
          </p>
        </div>
      </div>

      <ol className="space-y-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-[0.7rem] text-ink-2">
        {[
          "Cài Google Authenticator, Microsoft Authenticator hoặc Authy.",
          "Quét mã QR (hoặc nhập khóa thủ công) để thêm tài khoản.",
          "Nhập mã 6 số để xác nhận và lưu bộ mã dự phòng.",
        ].map((step, index) => (
          <li key={step} className="flex items-start gap-2">
            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-soft text-[0.56rem] font-bold text-brand-deep">{index + 1}</span>
            <span className="leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>

      {sensitive && (
        <Notice tone="warn" icon={ShieldAlert}>
          Vai trò <strong>{currentUser.role}</strong> là nhạy cảm — 2FA là bắt buộc để đăng nhập.
        </Notice>
      )}

      <button type="button" className="btn btn-primary w-full" onClick={startEnrollment}>
        <QrCode size={14} /> Bắt đầu thiết lập
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Hộp thoại                                                          */
/* ------------------------------------------------------------------ */

export function SecurityModal({ open, onClose, initialTab = "password" }: { open: boolean; onClose: () => void; initialTab?: Tab }) {
  const { currentUser } = useApp();
  const { totpStatus } = useAuth();
  const [tab, setTab] = useState<Tab>(initialTab);
  const status = useMemo(() => totpStatus(currentUser.id), [totpStatus, currentUser.id]);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bảo mật tài khoản"
      subtitle={`${currentUser.email} · ${currentUser.role}`}
    >
      <div className="space-y-4">
        <Tabs<Tab>
          tabs={[
            { id: "password", label: "Mật khẩu" },
            { id: "totp", label: status.enrolled ? "Xác thực 2 lớp ✓" : "Xác thực 2 lớp" },
          ]}
          value={tab}
          onChange={setTab}
          size="sm"
        />
        {tab === "password" ? <PasswordPane onDone={onClose} /> : <TwoFactorPane />}
      </div>
    </Modal>
  );
}
