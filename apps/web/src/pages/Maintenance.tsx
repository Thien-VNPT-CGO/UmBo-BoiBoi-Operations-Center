import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, Ban, Boxes, CalendarClock, CheckCircle2, CircleAlert, Clock3, Database,
  History, Lock, Plug, Plus, Radio, RefreshCw, Server, ShieldCheck, Users, Webhook, Wrench, XCircle,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Card, CardHeader, EmptyState, KpiCard, Modal, Progress, ToneChip } from "../components/ui";
import { useApp } from "../store/AppStore";
import { groups, modules, moduleByCode } from "../data/modules";
import { featureLabel, featuresLabel, featuresOf, WHOLE_MODULE_FEATURE } from "../data/features";
import { moduleIcons } from "../lib/icons";
import {
  MAINTENANCE_KIND_LABEL, MAINTENANCE_KIND_TONE, MAINTENANCE_STATUS_LABEL, defaultMaintenanceInput,
  formatRemaining, formatWindowTime, fromDateTimeLocal, isWindowActive, isWindowScheduled, progressOf,
  toDateTimeLocal,
} from "../lib/maintenance";
import { cn, fmtNum, timeAgo } from "../lib/utils";
import type { MaintenanceInput, MaintenanceKind, MaintenanceWindow } from "../lib/types";

type Filter = "all" | "open" | "locked" | "maintenance";

export default function Maintenance() {
  const {
    state, haravan, moduleData, syncHaravan, maintenanceWindows,
    activeWholeModuleMaintenance, upcomingWholeModuleMaintenance, activeFeatureWindows,
    moduleStateOf, can, createMaintenance, endMaintenance, cancelMaintenance, requirePermission,
  } = useApp();
  const [filter, setFilter] = useState<Filter>("all");
  const [now, setNow] = useState(() => Date.now());
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<MaintenanceInput>(() => defaultMaintenanceInput("M02"));
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const canManage = can("system.maintenance");
  const open = modules.filter((module) => moduleData[module.code]?.available && !activeWholeModuleMaintenance(module.code));
  const locked = modules.filter((module) => moduleData[module.code] && !moduleData[module.code].available);
  const maintenanceModules = modules.filter((module) =>
    activeWholeModuleMaintenance(module.code) || activeFeatureWindows(module.code).length > 0
  );
  const connectedStores = haravan.stores.filter((store) => store.status === "CONNECTED").length;
  const realtime = haravan.realtime.state === "live";

  const activeWindows = maintenanceWindows.filter((window) => isWindowActive(window, now));
  const scheduledWindows = maintenanceWindows.filter((window) => isWindowScheduled(window, now));
  const historyWindows = maintenanceWindows
    .filter((window) => !isWindowActive(window, now) && !isWindowScheduled(window, now))
    .slice(0, 8);

  const inventory = [
    { label: "Đơn hàng Haravan", value: state.orders.length, icon: Boxes, source: "Haravan orders" },
    { label: "Khách hàng", value: state.customers.length, icon: Users, source: "Haravan customers" },
    { label: "Sản phẩm", value: haravan.productSample.length, icon: Database, source: "Haravan products" },
    { label: "Tài khoản hệ thống", value: state.users.length, icon: ShieldCheck, source: "Cấu hình cục bộ" },
    { label: "Hồ sơ duyệt", value: state.approvals.length, icon: CheckCircle2, source: "Chưa có nguồn tạo" },
    { label: "Sự cố", value: state.incidents.length, icon: CircleAlert, source: "Chưa có giám sát" },
  ];

  const filtered = useMemo(() => {
    if (filter === "open") return open;
    if (filter === "locked") return locked;
    if (filter === "maintenance") return maintenanceModules;
    return modules;
  }, [filter, open, locked, maintenanceModules]);

  const selectedFeatures = featuresOf(form.module).filter((feature) => feature.key !== WHOLE_MODULE_FEATURE);
  const formStart = Date.parse(form.startsAt);
  const formEnd = Date.parse(form.endsAt);
  const formIsFuture = Number.isFinite(formStart) && formStart > now + 60_000;

  const openForm = () => {
    if (!canManage) {
      requirePermission("system.maintenance", "Mở cửa sổ cập nhật");
      return;
    }
    setForm(defaultMaintenanceInput("M02"));
    setFormError(null);
    setFormOpen(true);
  };

  const toggleFeature = (key: string) => {
    setForm((current) => {
      if (key === WHOLE_MODULE_FEATURE) return { ...current, features: [WHOLE_MODULE_FEATURE] };
      const withoutWhole = current.features.filter((item) => item !== WHOLE_MODULE_FEATURE);
      const next = withoutWhole.includes(key)
        ? withoutWhole.filter((item) => item !== key)
        : [...withoutWhole, key];
      return { ...current, features: next.length ? next : [WHOLE_MODULE_FEATURE] };
    });
  };

  const setDuration = (minutes: number) => {
    const base = Number.isFinite(formStart) ? formStart : Date.now();
    setForm((current) => ({ ...current, endsAt: new Date(base + minutes * 60_000).toISOString() }));
  };

  const startNow = () => {
    const start = new Date();
    const duration = Number.isFinite(formEnd) && Number.isFinite(formStart) && formEnd > formStart
      ? formEnd - formStart
      : 30 * 60_000;
    setForm((current) => ({
      ...current,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + Math.max(5 * 60_000, duration)).toISOString(),
    }));
  };

  const submitForm = () => {
    const error = createMaintenance(form);
    if (error) {
      setFormError(error);
      return;
    }
    setFormError(null);
    setFormOpen(false);
  };

  return (
    <div>
      <PageHeader
        code="M14"
        title="Trạng thái hệ thống & dữ liệu"
        description={`Tình trạng khóa/mở của ${modules.length} phân hệ, sức khỏe nguồn dữ liệu thật và các cửa sổ cập nhật do IT mở. Mỗi cửa sổ chỉ khóa đúng phân hệ hoặc chức năng đang sửa; phần còn lại vẫn hoạt động bình thường.`}
        badges={
          <>
            <ToneChip label={`${open.length}/${modules.length} phân hệ có dữ liệu`} tone={open.length > 0 ? "ok" : "warn"} dot />
            <ToneChip label={`${activeWindows.length} cửa sổ đang bảo trì`} tone={activeWindows.length ? "warn" : "ok"} dot />
            <ToneChip label={realtime ? "Haravan realtime" : haravan.configured ? "Haravan polling" : "Chưa kết nối"} tone={realtime ? "ok" : haravan.configured ? "warn" : "slate"} />
            <ToneChip label="Không dữ liệu tự tạo" tone="info" />
          </>
        }
        actions={
          <>
            <button className="btn btn-sm btn-primary" onClick={openForm}>
              <Wrench size={13} /> Mở cửa sổ cập nhật
            </button>
            <button className="btn btn-sm" onClick={() => void syncHaravan({ notify: true })}>
              <RefreshCw size={13} /> Đồng bộ Haravan
            </button>
          </>
        }
      />

      {activeWholeModuleMaintenance("M14") && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-warn/35 bg-warn-soft px-3 py-2.5 text-[0.7rem] text-ink-2">
          <Wrench size={14} className="mt-0.5 shrink-0 text-warn" />
          <p>
            <span className="font-semibold text-warn">M14 cũng đang trong cửa sổ cập nhật.</span>{" "}
            Trung tâm bảo trì vẫn được mở để IT kết thúc hoặc huỷ cửa sổ; các thao tác khác trong phân hệ chỉ nên dùng khi thật cần.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard index={0} label="Phân hệ mở khóa" value={`${open.length}/${modules.length}`} sub={`${locked.length} chờ dữ liệu · ${maintenanceModules.length} bảo trì`} icon={CheckCircle2} tone={maintenanceModules.length ? "warn" : "ok"} />
        <KpiCard index={1} label="Đang bảo trì" value={String(activeWindows.length)} sub={activeWindows.length ? `${featuresLabel(activeWindows[0].module, activeWindows[0].features)}` : "không có cửa sổ nào"} icon={Wrench} tone={activeWindows.length ? "warn" : "info"} />
        <KpiCard index={2} label="Đã lên lịch" value={String(scheduledWindows.length)} sub={scheduledWindows.length ? `gần nhất ${formatWindowTime(scheduledWindows[0].startsAt)}` : "chưa có lịch"} icon={CalendarClock} tone="violet" />
        <KpiCard index={3} label="Cửa hàng Haravan" value={`${connectedStores}/${haravan.stores.length}`} sub={haravan.status === "ERROR" ? "có cửa hàng lỗi" : haravan.configured ? "đã xác minh quyền đọc" : "chưa cấu hình token"} icon={Server} tone={connectedStores > 0 ? "brand" : "warn"} />
        <KpiCard index={4} label="Bản ghi thật" value={fmtNum(state.orders.length + state.customers.length)} sub={`${fmtNum(state.orders.length)} đơn · ${fmtNum(state.customers.length)} khách`} icon={Database} tone="info" />
      </div>

      <Card className="mt-3 border-warn/30">
        <CardHeader
          title="Cập nhật & bảo trì theo chức năng"
          subtitle="IT chọn đúng phân hệ và chức năng đang sửa. Người dùng thấy cảnh báo, chức năng tự chuyển sang bảo trì; các chức năng khác không bị ảnh hưởng."
          icon={Wrench}
          right={
            <button className={cn("btn btn-sm", canManage ? "btn-primary" : "opacity-70")} onClick={openForm}>
              <Plus size={13} /> Mở cửa sổ
            </button>
          }
        />

        <div className="grid gap-2.5 px-4 pb-4 sm:grid-cols-3">
          <div className="rounded-xl border border-warn/25 bg-warn-soft p-3">
            <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-warn"><Wrench size={11} /> Đang bảo trì</p>
            <p className="mt-1 font-display text-[1.35rem] font-semibold leading-none tabular text-ink">{activeWindows.length}</p>
            <p className="mt-1 text-[0.62rem] leading-snug text-muted">
              {activeWindows.length
                ? activeWindows.map((window) => `${window.module} · ${featuresLabel(window.module, window.features)}`).join(" · ")
                : "Không có chức năng nào bị khóa."}
            </p>
          </div>
          <div className="rounded-xl border border-info/25 bg-info-soft p-3">
            <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-info"><CalendarClock size={11} /> Đã lên lịch</p>
            <p className="mt-1 font-display text-[1.35rem] font-semibold leading-none tabular text-ink">{scheduledWindows.length}</p>
            <p className="mt-1 text-[0.62rem] leading-snug text-muted">
              {scheduledWindows.length
                ? scheduledWindows.map((window) => `${window.module} · ${formatWindowTime(window.startsAt)}`).join(" · ")
                : "Chưa có lịch cập nhật."}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2 p-3">
            <p className="flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-muted"><History size={11} /> Hoàn tất gần đây</p>
            <p className="mt-1 font-display text-[1.35rem] font-semibold leading-none tabular text-ink">{historyWindows.length}</p>
            <p className="mt-1 text-[0.62rem] leading-snug text-muted">
              {historyWindows.length ? `Cửa sổ gần nhất: ${historyWindows[0].code}` : "Chưa có lịch sử."}
            </p>
          </div>
        </div>

        {activeWindows.length + scheduledWindows.length === 0 ? (
          <div className="border-t border-line">
            <EmptyState
              icon={ShieldCheck}
              title="Không có cửa sổ cập nhật"
              desc="Hệ thống đang chạy bình thường. Khi IT sửa một chức năng, mở cửa sổ tại đây để người dùng biết chính xác phạm vi đang bảo trì."
            />
          </div>
        ) : (
          <div className="divide-y divide-line border-t border-line">
            {[...activeWindows, ...scheduledWindows].map((window) => (
              <MaintenanceWindowRow
                key={window.id}
                window={window}
                now={now}
                canManage={canManage}
                onEnd={(id) => endMaintenance(id)}
                onCancel={(id) => cancelMaintenance(id)}
              />
            ))}
          </div>
        )}

        {historyWindows.length > 0 && (
          <details className="border-t border-line">
            <summary className="cursor-pointer px-4 py-2.5 text-[0.68rem] font-semibold text-muted hover:text-ink">
              Lịch sử gần đây ({historyWindows.length})
            </summary>
            <div className="divide-y divide-line border-t border-line">
              {historyWindows.map((window) => (
                <div key={window.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                  <span className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                    window.status === "CANCELLED" ? "bg-surface-3 text-muted" : "bg-ok-soft text-ok",
                  )}>
                    {window.status === "CANCELLED" ? <Ban size={13} /> : <CheckCircle2 size={13} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.72rem] font-medium text-ink">{window.title}</p>
                    <p className="text-[0.62rem] text-muted">
                      {window.code} · {window.module} · {featuresLabel(window.module, window.features)} · {MAINTENANCE_STATUS_LABEL[window.status]} · {formatWindowTime(window.startsAt)} → {formatWindowTime(window.endsAt)}
                    </p>
                  </div>
                  <ToneChip label={MAINTENANCE_KIND_LABEL[window.kind]} tone={MAINTENANCE_KIND_TONE[window.kind]} />
                </div>
              ))}
            </div>
          </details>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-surface-2 px-4 py-2.5 text-[0.64rem] text-muted">
          <span className="flex items-center gap-1"><ShieldCheck size={11} className="text-ok" /> Chỉ khóa đúng phạm vi IT chọn</span>
          <span className="flex items-center gap-1"><Clock3 size={11} /> Tự chuyển trạng thái mỗi 3 giây</span>
          <span className="flex items-center gap-1"><Radio size={11} /> Cảnh báo hiển thị toàn hệ thống</span>
          <span className="ml-auto font-medium text-ink-2">Quyền cần có: “Đổi trạng thái phân hệ”</span>
        </div>
      </Card>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.45fr_1fr]">
        <Card>
          <CardHeader title="Sức khỏe kết nối" subtitle="Chỉ số lấy từ proxy Haravan thật trong phiên này" icon={Plug} />
          <div className="grid gap-2.5 p-4 pt-1 sm:grid-cols-2">
            {[
              { label: "Trạng thái tổng", value: haravan.status, ok: haravan.status === "CONNECTED" },
              { label: "Webhook đã bật", value: `${haravan.stores.filter((store) => store.webhookConfigured).length}/${haravan.stores.length}`, ok: haravan.stores.some((store) => store.webhookConfigured) },
              { label: "Sự kiện webhook", value: fmtNum(haravan.stores.reduce((sum, store) => sum + (store.webhookHits ?? 0), 0)), ok: haravan.stores.some((store) => (store.webhookHits ?? 0) > 0) },
              { label: "Lần đồng bộ cuối", value: haravan.lastSyncAt ? timeAgo(haravan.lastSyncAt) : "chưa có", ok: Boolean(haravan.lastSyncAt) },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-line bg-surface-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[0.62rem] uppercase tracking-wide text-muted">{item.label}</p>
                  <span className={cn("dot", item.ok ? "bg-ok" : "bg-warn")} />
                </div>
                <p className="mt-0.5 font-display text-[1.02rem] font-semibold tabular text-ink">{item.value}</p>
              </div>
            ))}
          </div>
          <div className="space-y-2 px-4 pb-4">
            {haravan.stores.map((store) => (
              <div key={store.key} className="rounded-lg border border-line px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className={cn("dot", store.status === "CONNECTED" ? "bg-ok" : "bg-warn")} />
                  <p className="text-[0.74rem] font-medium text-ink">{store.label}</p>
                  <ToneChip label={store.status} tone={store.status === "CONNECTED" ? "ok" : "warn"} />
                  <span className="ml-auto font-mono text-[0.6rem] text-muted">{store.domain ?? "—"}</span>
                </div>
                <p className="mt-1 text-[0.62rem] text-muted">
                  {fmtNum(store.orderCount)} đơn · {fmtNum(store.customerCount)} khách · {fmtNum(store.productCount)} sản phẩm
                  {store.lastSyncAt ? ` · đồng bộ ${timeAgo(store.lastSyncAt)}` : ""}
                  {store.error ? ` · lỗi: ${store.error}` : ""}
                </p>
                {store.webhookUrl && (
                  <p className="mt-0.5 truncate font-mono text-[0.56rem] text-muted" title={store.webhookUrl}>
                    <Webhook size={9} className="mr-1 inline" />{store.webhookUrl}
                  </p>
                )}
              </div>
            ))}
            {haravan.stores.length === 0 && (
              <EmptyState icon={Plug} title="Chưa có cửa hàng" desc="Cấu hình token Haravan trong .env để bắt đầu." />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Kho dữ liệu thật" subtitle="Số bản ghi hiện có và nguồn tương ứng" icon={Database} />
          <div className="divide-y divide-line">
            {inventory.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-center gap-2.5 px-4 py-2.5">
                  <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg", item.value > 0 ? "bg-ok-soft text-ok" : "bg-surface-3 text-muted")}>
                    <Icon size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.74rem] font-medium text-ink">{item.label}</p>
                    <p className="text-[0.6rem] text-muted">{item.source}</p>
                  </div>
                  <span className={cn("text-[0.8rem] font-semibold tabular", item.value > 0 ? "text-ink" : "text-muted")}>{fmtNum(item.value)}</span>
                </div>
              );
            })}
          </div>
          <div className="border-t border-line bg-info-soft px-4 py-2.5 text-[0.66rem] leading-snug text-ink-2">
            Phân hệ chưa có nguồn tự mở khóa ngay khi bản ghi thật đầu tiên xuất hiện. Cửa sổ cập nhật không làm mất dữ liệu.
          </div>
        </Card>
      </div>

      <Card className="mt-3">
        <CardHeader
          title={`Danh mục ${modules.length} phân hệ`}
          subtitle="Trạng thái khóa/mở tính từ nguồn dữ liệu và cửa sổ cập nhật, không phải cấu hình tay"
          icon={Lock}
          right={
            <div className="flex flex-wrap items-center rounded-lg border border-line bg-surface-2 p-0.5">
              {([
                ["all", `Tất cả ${modules.length}`],
                ["open", `Mở ${open.length}`],
                ["locked", `Khóa ${locked.length}`],
                ["maintenance", `Bảo trì ${maintenanceModules.length}`],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[0.64rem] font-semibold transition-colors",
                    filter === id ? "bg-ink text-surface" : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Phân hệ</th>
                <th>Nhóm</th>
                <th>Nguồn dữ liệu</th>
                <th>Điều kiện / cửa sổ cập nhật</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((module) => {
                const info = moduleData[module.code];
                const available = info?.available ?? false;
                const whole = activeWholeModuleMaintenance(module.code);
                const partial = activeFeatureWindows(module.code);
                const upcoming = upcomingWholeModuleMaintenance(module.code);
                const effectiveState = moduleStateOf(module.code);
                const Icon = moduleIcons[module.code] ?? LayersIcon;
                const groupLabel = groups.find((group) => group.id === module.group)?.label ?? module.group;
                return (
                  <tr key={module.code}>
                    <td className="font-mono text-[0.64rem] text-muted">{module.code}</td>
                    <td>
                      <Link to={module.route} className="flex items-center gap-1.5 text-[0.72rem] font-medium text-ink hover:text-brand-deep">
                        <Icon size={12} className="text-muted" />
                        {module.name}
                      </Link>
                    </td>
                    <td className="text-[0.66rem] text-muted">{groupLabel}</td>
                    <td className="text-[0.66rem] text-ink-2">{info?.source ?? "—"}</td>
                    <td className="max-w-[340px] text-[0.64rem] text-muted">
                      {whole
                        ? `${whole.title} · ${whole.createdBy}`
                        : partial.length
                          ? partial.map((window) => `${window.title} (${featuresLabel(window.module, window.features)})`).join(" · ")
                          : upcoming
                            ? `Sắp bảo trì ${formatWindowTime(upcoming.startsAt)} · ${featuresLabel(upcoming.module, upcoming.features)}`
                            : available ? "Đã thỏa" : info?.requirement || "—"}
                    </td>
                    <td>
                      {whole ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-[0.6rem] font-semibold text-warn">
                          <Wrench size={10} /> Bảo trì
                        </span>
                      ) : partial.length ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-[0.6rem] font-semibold text-warn">
                          <Wrench size={10} /> Một phần
                        </span>
                      ) : upcoming ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-[0.6rem] font-semibold text-info">
                          <CalendarClock size={10} /> Sắp bảo trì
                        </span>
                      ) : available && effectiveState === "ACTIVE" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-[0.6rem] font-semibold text-ok">
                          <CheckCircle2 size={10} /> Mở
                        </span>
                      ) : available ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-[0.6rem] font-semibold text-muted">
                          {effectiveState}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-[0.6rem] font-semibold text-warn">
                          <Lock size={10} /> Chờ dữ liệu
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-surface-2 px-4 py-2.5 text-[0.64rem] text-muted">
          <span className="flex items-center gap-1"><CheckCircle2 size={11} className="text-ok" /> {open.length} phân hệ đang mở</span>
          <span className="flex items-center gap-1"><Lock size={11} className="text-warn" /> {locked.length} phân hệ chờ dữ liệu</span>
          <span className="flex items-center gap-1"><Wrench size={11} className="text-warn" /> {maintenanceModules.length} phân hệ có phạm vi bảo trì</span>
          <span className="flex items-center gap-1"><Clock3 size={11} /> tự kiểm tra lại mỗi 3 giây</span>
          <Link to="/integrations" className="ml-auto flex items-center gap-1 font-medium text-brand hover:underline">
            Trung tâm kết nối <ArrowRight size={11} />
          </Link>
        </div>
      </Card>

      <div className="mt-3">
        <Card className="p-4">
          <div className="mb-2 flex items-center gap-2">
            <Activity size={14} className="text-brand" />
            <h3 className="text-[0.85rem] font-semibold text-ink">Sự kiện gần nhất</h3>
            <span className="ml-auto text-[0.62rem] text-muted">{state.activity.length} sự kiện trong phiên</span>
          </div>
          {state.activity.length > 0 ? (
            <div className="space-y-1.5">
              {state.activity.slice(0, 6).map((item) => (
                <div key={item.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
                  <span className="dot shrink-0" style={{ background: `var(--${item.tone})` }} />
                  <p className="min-w-0 flex-1 truncate text-[0.7rem] text-ink-2">{item.title} · {item.detail}</p>
                  <span className="shrink-0 text-[0.6rem] text-muted">{timeAgo(item.at)}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={Activity} title="Chưa có sự kiện" desc="Sự kiện chỉ ghi khi Haravan gửi webhook, khi đồng bộ đơn thật hoặc khi IT mở cửa sổ cập nhật." />
          )}
        </Card>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Mở cửa sổ cập nhật"
        subtitle="Chỉ phạm vi được chọn bị chuyển sang bảo trì. Các phân hệ và chức năng khác vẫn chạy bình thường."
        wide
        footer={
          <>
            <button className="btn" onClick={() => setFormOpen(false)}>Huỷ</button>
            <button className="btn btn-primary" onClick={submitForm}>
              <Wrench size={13} /> {formIsFuture ? "Lên lịch cập nhật" : "Bắt đầu cập nhật"}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[0.7rem] text-danger">
              <XCircle size={14} className="mt-0.5 shrink-0" />
              <p>{formError}</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Phân hệ bị ảnh hưởng</label>
              <select
                className="input"
                value={form.module}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  module: event.target.value,
                  features: [WHOLE_MODULE_FEATURE],
                }))}
              >
                {modules.map((module) => (
                  <option key={module.code} value={module.code}>{module.code} · {module.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Loại can thiệp</label>
              <select
                className="input"
                value={form.kind}
                onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value as MaintenanceKind }))}
              >
                {(Object.keys(MAINTENANCE_KIND_LABEL) as MaintenanceKind[]).map((kind) => (
                  <option key={kind} value={kind}>{MAINTENANCE_KIND_LABEL[kind]}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label className="text-[0.68rem] font-semibold text-muted">Chức năng cụ thể</label>
              <span className="text-[0.6rem] text-muted">Chọn “Toàn bộ phân hệ” nếu thay đổi ảnh hưởng mọi màn hình</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => toggleFeature(WHOLE_MODULE_FEATURE)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[0.68rem] font-medium transition-colors",
                  form.features.includes(WHOLE_MODULE_FEATURE)
                    ? "border-warn bg-warn-soft text-warn"
                    : "border-line bg-surface-2 text-ink-2 hover:border-warn/50",
                )}
              >
                <Lock size={11} /> Toàn bộ phân hệ
              </button>
              {selectedFeatures.map((feature) => {
                const selected = form.features.includes(feature.key);
                return (
                  <button
                    key={feature.key}
                    type="button"
                    title={feature.desc}
                    onClick={() => toggleFeature(feature.key)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[0.68rem] font-medium transition-colors",
                      selected
                        ? "border-warn bg-warn-soft text-warn"
                        : "border-line bg-surface-2 text-ink-2 hover:border-warn/50",
                    )}
                  >
                    {selected && <CheckCircle2 size={11} />}
                    {feature.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[0.62rem] leading-snug text-muted">
              Đang chọn: <span className="font-semibold text-ink-2">{featuresLabel(form.module, form.features)}</span>.
              Các chức năng còn lại của {moduleByCode[form.module]?.short ?? form.module} vẫn dùng được.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Tiêu đề người dùng sẽ thấy</label>
            <input
              className="input"
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              placeholder={`Ví dụ: Sửa lỗi ${selectedFeatures[0]?.label ?? "đồng bộ"} cho ${moduleByCode[form.module]?.short ?? form.module}`}
            />
          </div>

          <div>
            <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Mô tả ngắn (không bắt buộc)</label>
            <textarea
              className="input"
              rows={2}
              value={form.detail}
              onChange={(event) => setForm((current) => ({ ...current, detail: event.target.value }))}
              placeholder="IT đang làm gì, người dùng cần lưu ý gì, có mất dữ liệu không…"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Bắt đầu</label>
              <input
                type="datetime-local"
                className="input"
                value={toDateTimeLocal(form.startsAt)}
                onChange={(event) => {
                  const iso = fromDateTimeLocal(event.target.value);
                  if (iso) setForm((current) => ({ ...current, startsAt: iso }));
                }}
              />
              <button type="button" className="mt-1 text-[0.62rem] font-medium text-brand hover:underline" onClick={startNow}>
                Bắt đầu ngay bây giờ
              </button>
            </div>
            <div>
              <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Dự kiến hoàn tất</label>
              <input
                type="datetime-local"
                className="input"
                value={toDateTimeLocal(form.endsAt)}
                onChange={(event) => {
                  const iso = fromDateTimeLocal(event.target.value);
                  if (iso) setForm((current) => ({ ...current, endsAt: iso }));
                }}
              />
              <div className="mt-1 flex flex-wrap gap-1">
                {[15, 30, 60, 120].map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[0.6rem] font-medium text-muted hover:border-warn/50 hover:text-ink"
                    onClick={() => setDuration(minutes)}
                  >
                    +{minutes}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[0.68rem] font-semibold text-muted">Ghi chú nội bộ (không bắt buộc)</label>
            <input
              className="input"
              value={form.note ?? ""}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
              placeholder="Ví dụ: deploy 14:30, kiểm tra webhook sau khi xong…"
            />
          </div>

          <div className="rounded-lg border border-info/25 bg-info-soft px-3 py-2.5 text-[0.66rem] leading-relaxed text-ink-2">
            <p className="font-semibold text-info">Cách hệ thống xử lý</p>
            <p className="mt-0.5">
              Tới giờ bắt đầu, người dùng thấy cảnh báo “IT đang cập nhật” và chỉ phạm vi đã chọn bị khóa.
              Hết giờ kết thúc, chức năng tự mở lại; không cần thao tác tay và không ảnh hưởng phân hệ khác.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function MaintenanceWindowRow({
  window, now, canManage, onEnd, onCancel,
}: {
  window: MaintenanceWindow;
  now: number;
  canManage: boolean;
  onEnd: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const active = isWindowActive(window, now);
  const scheduled = isWindowScheduled(window, now);
  const meta = moduleByCode[window.module];
  const progress = progressOf(window, now);
  const remaining = active ? Date.parse(window.endsAt) - now : Date.parse(window.startsAt) - now;

  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-start gap-2.5">
        <span className={cn(
          "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg",
          active ? "bg-warn-soft text-warn" : "bg-info-soft text-info",
        )}>
          {active ? <Wrench size={15} /> : <CalendarClock size={15} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[0.6rem] text-muted">{window.code}</span>
            <ToneChip label={MAINTENANCE_KIND_LABEL[window.kind]} tone={MAINTENANCE_KIND_TONE[window.kind]} />
            <ToneChip label={active ? `Còn ${formatRemaining(remaining)}` : `Bắt đầu ${formatWindowTime(window.startsAt)}`} tone={active ? "warn" : "info"} dot />
            <span className="text-[0.6rem] text-muted">{window.module} · {meta?.short ?? window.module}</span>
          </div>
          <p className="mt-1 text-[0.78rem] font-semibold text-ink">{window.title}</p>
          <p className="mt-0.5 text-[0.66rem] leading-snug text-ink-2">
            Phạm vi: <span className="font-medium">{featuresLabel(window.module, window.features)}</span>
            {" · "}mở bởi {window.createdBy}
            {" · "}{formatWindowTime(window.startsAt)} → {formatWindowTime(window.endsAt)}
          </p>
          {active && (
            <div className="mt-1.5 max-w-md">
              <Progress value={progress} tone="warn" height={5} />
              <p className="mt-0.5 text-[0.58rem] text-muted">{Math.round(progress)}% · tự mở lại khi hết giờ</p>
            </div>
          )}
          {scheduled && (
            <p className="mt-1 text-[0.6rem] text-info">Chưa khóa chức năng nào. Hệ thống sẽ tự chuyển sang bảo trì đúng giờ.</p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <Link to={meta?.route ?? "/maintenance"} className="btn btn-sm btn-ghost">Mở phân hệ</Link>
          {canManage && active && (
            <button className="btn btn-sm" onClick={() => onEnd(window.id)}>
              <CheckCircle2 size={12} /> Kết thúc sớm
            </button>
          )}
          {canManage && (active || scheduled) && (
            <button className="btn btn-sm btn-danger" onClick={() => onCancel(window.id)}>
              <Ban size={12} /> Huỷ
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function LayersIcon({ size = 12 }: { size?: number }) {
  return <Database size={size} />;
}
