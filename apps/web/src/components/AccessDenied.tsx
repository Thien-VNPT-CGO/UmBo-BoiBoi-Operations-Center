import { Link } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { useApp } from "../store/AppStore";
import { moduleByCode, modules } from "../data/modules";
import { moduleIcons } from "../lib/icons";
import { Card, ToneChip } from "./ui";
import { cn } from "../lib/utils";

/**
 * Chặn tuyến đường khi vai trò hiện tại không có quyền xem phân hệ.
 * Đây là lớp bảo vệ phía giao diện; backend thật phải kiểm tra lại.
 */
export default function AccessDenied({ code }: { code: string }) {
  const { currentUser, role, canAccess, addToast } = useApp();
  const meta = moduleByCode[code];
  const allowed = modules.filter((m) => canAccess(m.code));

  return (
    <div className="mx-auto max-w-3xl py-6">
      <Card className="overflow-hidden">
        <div className="flex items-start gap-4 border-b border-line bg-danger-soft/40 px-5 py-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger-soft text-danger">
            <ShieldAlert size={22} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-semibold text-ink">Không có quyền truy cập</h1>
              <ToneChip label={code} tone="danger" />
            </div>
            <p className="mt-1 text-[0.78rem] leading-relaxed text-ink-2">
              Vai trò <strong>{currentUser.role}</strong> không được xem {meta ? `phân hệ “${meta.name}”` : "trang này"}.
              Quyền được kiểm tra theo vai trò và phạm vi dòng, không dựa vào việc gõ đúng đường dẫn.
            </p>
          </div>
        </div>

        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div>
            <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted">Phiên hiện tại</p>
            <div className="mt-1.5 rounded-lg border border-line bg-surface-2 px-3 py-2">
              <p className="text-[0.8rem] font-semibold text-ink">{currentUser.name}</p>
              <p className="text-[0.66rem] text-muted">{currentUser.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <ToneChip label={role.name} tone={role.sensitive ? "warn" : "info"} />
                <ToneChip label={currentUser.scope} tone="slate" />
                <ToneChip label={currentUser.mfa ? "MFA bật" : "MFA tắt"} tone={currentUser.mfa ? "ok" : "danger"} />
              </div>
            </div>
            <p className="mt-2 text-[0.64rem] leading-relaxed text-muted">
              Cần quyền cho phân hệ này? Gửi yêu cầu tới Quản trị hệ thống. Quyền nhạy cảm phải tách người tạo và người duyệt.
            </p>
          </div>

          <div>
            <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted">Phân hệ bạn được xem ({allowed.length})</p>
            <div className="scroll-thin mt-1.5 flex max-h-[168px] flex-wrap gap-1.5 overflow-y-auto">
              {allowed.map((m) => {
                const Icon = moduleIcons[m.code];
                return (
                  <Link key={m.code} to={m.route} className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-1 text-[0.62rem] text-ink-2 hover:border-brand hover:text-brand">
                    {Icon ? <Icon size={10} /> : null}
                    {m.short}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface-2 px-5 py-3">
          <Link to="/dashboard" className="btn btn-sm btn-primary"><ArrowLeft size={13} /> Về tổng quan</Link>
          {canAccess("M10") ? (
            <Link to="/iam" className="btn btn-sm"><ShieldCheck size={13} /> Tài khoản & phân quyền</Link>
          ) : (
            <button
              className="btn btn-sm"
              onClick={() => addToast({
                title: "Đã ghi nhận yêu cầu quyền",
                body: `Yêu cầu xem ${code} được gửi tới Quản trị hệ thống. Không tự nâng quyền.`,
                severity: "P3",
                route: "/iam",
              })}
            >
              <BadgeCheck size={13} /> Yêu cầu quyền
            </button>
          )}
          <span className={cn("ml-auto flex items-center gap-1 text-[0.62rem]", "text-muted")}>
            <Lock size={11} /> Kiểm tra ở cả giao diện và máy chủ
          </span>
        </div>
      </Card>
    </div>
  );
}
