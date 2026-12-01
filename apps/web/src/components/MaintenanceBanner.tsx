import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock, ShieldCheck, Wrench } from "lucide-react";
import { useApp } from "../store/AppStore";
import { featuresLabel } from "../data/features";
import { formatRemaining, formatWindowTime, isWindowActive, isWindowScheduled } from "../lib/maintenance";
import { cn } from "../lib/utils";

function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return now;
}

/**
 * Cảnh báo toàn cục: luôn hiển thị ở đầu vùng nội dung khi IT đang cập nhật
 * hoặc đã lên lịch cập nhật một phân hệ/chức năng mà người dùng có quyền xem.
 */
export function MaintenanceBanner() {
  const { maintenanceWindows, canAccess } = useApp();
  const now = useNow(1000);

  const visible = maintenanceWindows.filter((window) =>
    canAccess(window.module) && (isWindowActive(window, now) || isWindowScheduled(window, now))
  );
  if (visible.length === 0) return null;

  const active = visible.filter((window) => isWindowActive(window, now));
  const scheduled = visible.filter((window) => isWindowScheduled(window, now));
  const primary = active[0] ?? scheduled[0];
  if (!primary) return null;

  const isActive = active.length > 0;
  const more = visible.length - 1;
  const remaining = isActive
    ? formatRemaining(Date.parse(primary.endsAt) - now)
    : formatRemaining(Date.parse(primary.startsAt) - now);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "mb-3 overflow-hidden rounded-xl border shadow-sm",
        isActive ? "border-warn/40 bg-warn-soft" : "border-info/35 bg-info-soft",
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5">
        <span className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
          isActive ? "bg-warn/15 text-warn" : "bg-info/15 text-info",
        )}>
          {isActive ? <Wrench size={16} /> : <CalendarClock size={16} />}
        </span>

        <div className="min-w-0 flex-1">
          <p className={cn("text-[0.74rem] font-semibold leading-tight", isActive ? "text-warn" : "text-info")}>
            {isActive ? "IT đang cập nhật" : "Lịch cập nhật"}{" "}
            <span className="text-ink">{primary.module} · {featuresLabel(primary.module, primary.features)}</span>
          </p>
          <p className="mt-0.5 text-[0.66rem] leading-snug text-ink-2">
            <span className="font-medium">{primary.title}</span>
            {" · "}
            <span className="tabular">{isActive ? `còn ${remaining}` : `bắt đầu ${formatWindowTime(primary.startsAt)} (còn ${remaining})`}</span>
            {" · "}
            <span className="inline-flex items-center gap-1 text-muted">
              <ShieldCheck size={10} className="text-ok" />
              {isActive ? "Các phân hệ khác vẫn hoạt động bình thường." : "Chỉ phạm vi này sẽ bị ảnh hưởng."}
            </span>
          </p>
        </div>

        {more > 0 && (
          <span className="shrink-0 rounded-full bg-surface/70 px-2 py-0.5 text-[0.6rem] font-semibold text-ink-2">
            +{more} cửa sổ khác
          </span>
        )}

        <Link
          to="/maintenance"
          className={cn(
            "flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[0.66rem] font-semibold transition-colors",
            isActive ? "text-warn hover:bg-warn/10" : "text-info hover:bg-info/10",
          )}
        >
          Xem tiến trình <ArrowRight size={12} />
        </Link>
      </div>

      {isActive && scheduled.length > 0 && (
        <div className="border-t border-warn/20 bg-surface/40 px-3.5 py-1.5 text-[0.62rem] text-muted">
          Tiếp theo: {scheduled[0].module} · {featuresLabel(scheduled[0].module, scheduled[0].features)} lúc {formatWindowTime(scheduled[0].startsAt)}.
        </div>
      )}
    </div>
  );
}
