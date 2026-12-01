import { Check, Circle } from "lucide-react";
import { passwordChecks, passwordStrength } from "../lib/auth";
import { cn } from "../lib/utils";

/**
 * Thanh đo độ mạnh + danh sách yêu cầu mật khẩu.
 * Dùng chung cho trang đăng nhập, đặt lại mật khẩu và hộp thoại đổi mật khẩu.
 */
export function PasswordStrength({ value, compact = false }: { value: string; compact?: boolean }) {
  const checks = passwordChecks(value);
  const { score, label, tone } = passwordStrength(value);
  const segments = Array.from({ length: 5 }, (_, index) => index < score);

  return (
    <div className={cn("rounded-xl border border-line bg-surface-2 px-3 py-2.5", compact && "px-2.5 py-2")}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.66rem] font-medium text-muted">Độ mạnh mật khẩu</span>
        <span className="text-[0.66rem] font-semibold" style={{ color: value ? `var(--${tone})` : "var(--muted)" }}>
          {label}
        </span>
      </div>
      <div className="mt-1.5 flex gap-1">
        {segments.map((active, index) => (
          <span
            key={index}
            className="h-1.5 flex-1 rounded-full transition-colors duration-300"
            style={{ background: active ? `var(--${tone})` : "var(--line-strong)" }}
          />
        ))}
      </div>
      {!compact && (
        <ul className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2">
          {checks.map((check) => (
            <li key={check.id} className="flex items-center gap-1.5 text-[0.66rem]" style={{ color: check.ok ? "var(--ok)" : "var(--muted)" }}>
              {check.ok ? <Check size={11} className="shrink-0" /> : <Circle size={7} className="shrink-0" />}
              <span className={cn(check.ok && "font-medium")}>{check.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
