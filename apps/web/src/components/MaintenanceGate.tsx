import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, CalendarClock, CheckCircle2, Clock3, Gauge, Lock, ShieldCheck, Sparkles, Wrench,
} from "lucide-react";
import { PageHeader } from "./layout";
import { Card, Progress, ToneChip } from "./ui";
import { useApp } from "../store/AppStore";
import { moduleByCode } from "../data/modules";
import { featureLabel, featuresOf, WHOLE_MODULE_FEATURE } from "../data/features";
import {
  MAINTENANCE_KIND_LABEL, MAINTENANCE_KIND_TONE, formatRemaining, formatWindowTime, progressOf,
} from "../lib/maintenance";
import { cn } from "../lib/utils";
import type { MaintenanceWindow } from "../lib/types";

function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return now;
}

function scopeLabel(window: MaintenanceWindow): string {
  if (window.features.includes(WHOLE_MODULE_FEATURE)) return "toàn bộ phân hệ";
  return window.features.map((key) => featureLabel(window.module, key)).join(" · ");
}

/**
 * Chặn toàn bộ phân hệ khi IT mở cửa sổ cập nhật có phạm vi "*".
 * Người dùng thấy rõ IT đang làm gì, còn bao lâu, và các phân hệ khác không bị ảnh hưởng.
 */
export function ModuleMaintenance({ code, window }: { code: string; window: MaintenanceWindow }) {
  const now = useNow();
  const meta = moduleByCode[code];
  const remaining = Date.parse(window.endsAt) - now;
  const progress = progressOf(window, now);
  const done = remaining <= 0;
  const features = window.features.includes(WHOLE_MODULE_FEATURE) ? [] : window.features;

  return (
    <div>
      <PageHeader
        code={code}
        title={meta?.name ?? code}
        description="Phân hệ này đang trong cửa sổ cập nhật do IT mở. Chỉ phạm vi bên dưới bị tạm khóa; các phân hệ khác vẫn hoạt động bình thường."
        badges={
          <>
            <ToneChip label="IT đang cập nhật" tone="warn" dot />
            <ToneChip label={MAINTENANCE_KIND_LABEL[window.kind]} tone={MAINTENANCE_KIND_TONE[window.kind]} />
            <ToneChip label={window.code} tone="slate" />
          </>
        }
        actions={
          <Link to="/maintenance" className="btn btn-sm">
            <Gauge size={13} /> Trung tâm bảo trì
          </Link>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr]">
        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-warn/15 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 left-1/4 h-40 w-40 rounded-full bg-violet/10 blur-2xl" />

          <div className="relative flex items-start gap-3">
            <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-warn-soft text-warn">
              <Wrench size={22} />
              {!done && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-warn pulse-dot" />}
            </span>
            <div className="min-w-0">
              <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-warn">
                {MAINTENANCE_KIND_LABEL[window.kind]} · {window.module}
              </p>
              <h2 className="mt-1 font-display text-[1.22rem] font-semibold leading-tight text-ink">
                {window.title}
              </h2>
              <p className="mt-1 text-[0.78rem] leading-relaxed text-ink-2">
                IT đang cập nhật <span className="font-semibold">{scopeLabel(window)}</span>.
                Người dùng không cần thao tác gì; chức năng sẽ tự mở lại khi hoàn tất.
              </p>
            </div>
          </div>

          <div className="relative mt-4 rounded-xl border border-warn/30 bg-warn-soft/70 p-3.5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-warn">
                  <Clock3 size={11} /> {done ? "Đang hoàn tất" : "Dự kiến còn lại"}
                </p>
                <p className="mt-0.5 font-display text-[1.55rem] font-semibold leading-none tabular text-ink">
                  {formatRemaining(remaining)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[0.6rem] text-muted">Bắt đầu</p>
                <p className="text-[0.72rem] font-medium tabular text-ink-2">{formatWindowTime(window.startsAt)}</p>
                <p className="mt-0.5 text-[0.6rem] text-muted">Dự kiến xong</p>
                <p className="text-[0.72rem] font-medium tabular text-ink-2">{formatWindowTime(window.endsAt)}</p>
              </div>
            </div>
            <div className="mt-2.5">
              <Progress value={progress} tone={done ? "ok" : "warn"} height={7} />
              <div className="mt-1 flex items-center justify-between text-[0.6rem] text-muted">
                <span>{Math.round(progress)}% tiến trình</span>
                <span className="flex items-center gap-1">
                  <span className={cn("dot", !done && "pulse-dot")} style={{ background: done ? "var(--ok)" : "var(--warn)" }} />
                  {done ? "Đang mở lại chức năng…" : "Tự động theo dõi mỗi 3 giây"}
                </span>
              </div>
            </div>
          </div>

          {window.detail && (
            <div className="relative mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted">Nội dung IT đang thực hiện</p>
              <p className="mt-0.5 text-[0.72rem] leading-relaxed text-ink-2">{window.detail}</p>
            </div>
          )}

          <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.64rem] text-muted">
            <span className="flex items-center gap-1"><ShieldCheck size={11} className="text-ok" /> Chỉ phạm vi này bị khóa</span>
            <span className="flex items-center gap-1"><Sparkles size={11} className="text-info" /> Các phân hệ khác chạy bình thường</span>
            <span className="flex items-center gap-1"><Wrench size={11} /> Mở bởi {window.createdBy}</span>
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <Lock size={14} className="text-warn" />
              <h3 className="text-[0.84rem] font-semibold text-ink">Phạm vi đang bảo trì</h3>
            </div>
            <div className="mt-2 space-y-1.5">
              {features.length === 0 ? (
                <div className="rounded-lg border border-warn/25 bg-warn-soft px-3 py-2">
                  <p className="text-[0.72rem] font-medium text-ink">Toàn bộ phân hệ {window.module}</p>
                  <p className="mt-0.5 text-[0.62rem] text-muted">Tất cả màn hình và thao tác trong phân hệ tạm khóa.</p>
                </div>
              ) : (
                features.map((key) => (
                  <div key={key} className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-warn-soft text-warn">
                      <Wrench size={9} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[0.72rem] font-medium text-ink">{featureLabel(window.module, key)}</p>
                      <p className="text-[0.6rem] text-muted">{featuresOf(window.module).find((f) => f.key === key)?.desc ?? "Đang được IT cập nhật"}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="mt-3 rounded-lg border border-info/25 bg-info-soft px-3 py-2 text-[0.66rem] leading-snug text-ink-2">
              Ngoài phạm vi trên, mọi chức năng khác của phân hệ và toàn bộ phân hệ khác vẫn hoạt động bình thường.
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <CalendarClock size={14} className="text-brand" />
              <h3 className="text-[0.84rem] font-semibold text-ink">Liên hệ & theo dõi</h3>
            </div>
            <div className="mt-2 space-y-1.5 text-[0.68rem]">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5">
                <span className="text-muted">Người mở cửa sổ</span>
                <span className="font-medium text-ink-2">{window.createdBy}</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5">
                <span className="text-muted">Mã cửa sổ</span>
                <span className="font-mono text-[0.64rem] text-ink-2">{window.code}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Trạng thái</span>
                <span className="flex items-center gap-1 font-medium text-warn">
                  <span className="dot pulse-dot bg-warn" /> Đang bảo trì
                </span>
              </div>
            </div>
            {window.note && <p className="mt-2 rounded-lg bg-surface-2 px-2.5 py-2 text-[0.64rem] leading-snug text-muted">{window.note}</p>}
            <Link to="/maintenance" className="mt-3 flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.7rem] font-medium text-brand hover:bg-surface-3">
              Xem tất cả cửa sổ cập nhật
              <ArrowRight size={13} />
            </Link>
            <Link to="/dashboard" className="mt-1.5 flex items-center justify-between rounded-lg border border-line px-3 py-2 text-[0.7rem] font-medium text-ink-2 hover:bg-surface-2">
              Về tổng quan để dùng phân hệ khác
              <ArrowRight size={13} />
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Thông báo nhỏ khi phân hệ có lịch cập nhật sắp tới nhưng chưa tới giờ khóa. */
export function UpcomingMaintenanceNotice({ window }: { window: MaintenanceWindow }) {
  const now = useNow(15_000);
  const remaining = Date.parse(window.startsAt) - now;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-info/30 bg-info-soft px-3 py-2.5 text-[0.7rem] text-ink-2">
      <CalendarClock size={14} className="shrink-0 text-info" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold text-info">Lịch cập nhật:</span> IT sẽ bảo trì{" "}
        <span className="font-semibold">{scopeLabel(window)}</span> lúc {formatWindowTime(window.startsAt)} ({formatRemaining(remaining)}).
        Chỉ phạm vi đó bị ảnh hưởng.
      </p>
      <Link to="/maintenance" className="shrink-0 font-semibold text-info hover:underline">Xem lịch</Link>
    </div>
  );
}

/** Thông báo trong phân hệ khi chỉ một vài chức năng đang bảo trì. */
export function FeatureMaintenanceNotice({ module }: { module: string }) {
  const { activeFeatureWindows } = useApp();
  const now = useNow(1000);
  const windows = activeFeatureWindows(module);
  if (windows.length === 0) return null;

  return (
    <div className="mb-3 rounded-xl border border-warn/35 bg-warn-soft/70 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Wrench size={14} className="shrink-0 text-warn" />
        <p className="min-w-0 flex-1 text-[0.7rem] leading-snug text-ink-2">
          <span className="font-semibold text-warn">IT đang cập nhật:</span>{" "}
          {windows.map((window, index) => (
            <span key={window.id}>
              {index > 0 && " · "}
              <span className="font-semibold">{scopeLabel(window)}</span>
              <span className="text-muted"> (còn {formatRemaining(Date.parse(window.endsAt) - now)})</span>
            </span>
          ))}
          . Các chức năng khác trong phân hệ vẫn hoạt động bình thường.
        </p>
        <Link to="/maintenance" className="shrink-0 text-[0.66rem] font-semibold text-warn hover:underline">Chi tiết</Link>
      </div>
    </div>
  );
}

/**
 * Bọc một nút/thao tác thuộc chức năng đang bảo trì.
 * Chỉ chặn tương tác của phần tử con, không ẩn dữ liệu hay chặn cả trang.
 */
export function FeatureGate({
  module, feature, children, className,
}: { module: string; feature: string; children: ReactNode; className?: string }) {
  const { featureMaintenance } = useApp();
  const window = featureMaintenance(module, feature);
  if (!window) return <>{children}</>;
  return (
    <span
      className={cn("relative inline-flex items-center", className)}
      title={`IT đang cập nhật “${featureLabel(module, feature)}”. Dự kiến xong ${formatWindowTime(window.endsAt)}.`}
      aria-disabled="true"
    >
      <span className="pointer-events-none select-none opacity-45 saturate-50">{children}</span>
      <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-warn text-white shadow-sm">
        <Wrench size={9} />
      </span>
    </span>
  );
}

/** Dòng trạng thái dùng ở đầu trang quản trị M14. */
export function MaintenanceStatusPill({ window }: { window: MaintenanceWindow }) {
  const now = useNow(1000);
  const active = Date.now() >= Date.parse(window.startsAt);
  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold",
      active ? "bg-warn-soft text-warn" : "bg-info-soft text-info",
    )}>
      {active ? <Wrench size={10} /> : <CalendarClock size={10} />}
      {active ? `còn ${formatRemaining(Date.parse(window.endsAt) - now)}` : `bắt đầu ${formatWindowTime(window.startsAt)}`}
    </span>
  );
}

export function MaintenanceDonePill() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-[0.6rem] font-semibold text-ok">
      <CheckCircle2 size={10} /> Đã hoàn tất
    </span>
  );
}
