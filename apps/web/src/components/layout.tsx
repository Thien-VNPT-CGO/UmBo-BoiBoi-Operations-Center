import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, BadgeCheck, Bell, BellRing, CheckCheck, ChevronRight, Command as CommandIcon, CornerDownLeft,
  Home, LayoutGrid, Lock, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Pause, Search, Settings2,
  ShieldCheck, Sparkles, Sun, UserCheck, X, Zap, ArrowUpRight, CircleDot, Keyboard, Wrench, KeyRound,
} from "lucide-react";
import { useApp } from "../store/AppStore";
import { useAuth } from "../store/AuthStore";
import { groups, modules, moduleByRoute } from "../data/modules";
import { moduleIcons } from "../lib/icons";
import { cn, timeAgo, toneStyle, channelLabel } from "../lib/utils";
import { isWindowActive } from "../lib/maintenance";
import { Avatar, EnvBadge, SeverityBadge, StatusBadge, ToneChip, Toggle } from "./ui";
import { MaintenanceBanner } from "./MaintenanceBanner";
import { SecurityModal } from "./SecurityModal";

/* ------------------------------------------------------------------ */
/*  Sidebar                                                            */
/* ------------------------------------------------------------------ */
function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const {
    state, pendingApprovals, unread, canAccess, currentUser, moduleData, haravan,
    moduleStateOf, activeFeatureWindows,
  } = useApp();
  const loc = useLocation();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const active = moduleByRoute[loc.pathname];
  const visibleCount = modules.filter((m) => canAccess(m.code)).length;
  const liveCount = modules.filter((m) => canAccess(m.code) && moduleData[m.code]?.available).length;
  const realtime = haravan.realtime.state === "live";

  const badgeFor = (code: string) => {
    if (code === "M13") return pendingApprovals;
    if (code === "M07") return unread;
    if (code === "M26") return state.incidents.filter((i) => i.status !== "RESOLVED" && i.status !== "CLOSED").length;
    if (code === "M12") return state.aiPaused ? 1 : 0;
    if (code === "M25") return state.runs.filter((r) => ["WAITING_APPROVAL", "FAILED", "DEAD_LETTER"].includes(r.state)).length;
    return 0;
  };

  const stateOf = (code: string) => moduleStateOf(code);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 py-4">
        <Link to="/dashboard" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5">
          <img src="/umbo-logo.png" alt="Ụm Bò · Bối Bối" className="h-9 w-9 shrink-0 object-contain" />
          <span className="min-w-0">
            <span className="block truncate font-display text-[0.9rem] font-semibold leading-tight text-ink">Ụm Bò · Bối Bối</span>
            <span className="block truncate text-[0.63rem] uppercase tracking-[0.12em] text-muted">Trung tâm điều hành</span>
          </span>
        </Link>
        <Link to="/" onClick={onNavigate} className="btn btn-ghost btn-icon btn-sm ml-auto shrink-0" title="Trình khởi chạy" aria-label="Trình khởi chạy">
          <LayoutGrid size={15} />
        </Link>
      </div>

      <nav className="scroll-thin flex-1 overflow-y-auto px-2 pb-6">
        {groups.map((g) => {
          const items = modules.filter((m) => m.group === g.id && canAccess(m.code));
          if (items.length === 0) return null;
          const collapsed = collapsedGroups[g.id];
          const hasActive = items.some((m) => m.route === loc.pathname);
          return (
            <div key={g.id} className="mb-1">
              <button
                className="flex w-full items-center gap-1.5 px-2 pb-1 pt-2.5 text-[0.6rem] font-semibold uppercase tracking-[0.13em] text-muted hover:text-ink-2"
                onClick={() => setCollapsedGroups((s) => ({ ...s, [g.id]: !s[g.id] }))}
              >
                {g.label}
                <ChevronRight size={11} className={cn("ml-auto transition-transform", !collapsed && "rotate-90", hasActive && "text-brand")} />
              </button>
              <AnimatePresence initial={false}>
                {!collapsed && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    {items.map((m) => {
                      const Icon = moduleIcons[m.code];
                      const badge = badgeFor(m.code);
                      const st = stateOf(m.code);
                      const isActive = loc.pathname === m.route;
                      const locked = moduleData[m.code] ? !moduleData[m.code].available : false;
                      return (
                        <NavLink
                          key={m.code}
                          to={m.route}
                          onClick={onNavigate}
                          className={cn(
                            "group relative mb-0.5 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[0.78rem] transition-colors",
                            isActive ? "bg-brand-soft font-semibold text-brand-deep" : locked ? "text-muted/80 hover:bg-surface-3 hover:text-ink-2" : "text-ink-2 hover:bg-surface-3 hover:text-ink",
                          )}
                        >
                          {isActive && <motion.span layoutId="nav-active" className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-brand" />}
                          <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md", isActive ? "bg-white/60 text-brand" : "bg-surface-3 text-muted group-hover:text-ink-2")}>
                            {Icon ? <Icon size={13} /> : <CircleDot size={13} />}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{m.short}</span>
                          {badge > 0 && (
                            <span className="shrink-0 rounded-full bg-danger px-1.5 py-px text-[0.58rem] font-bold text-white tabular">{badge}</span>
                          )}
                          {locked && badge === 0 && (
                            <Lock size={11} className="shrink-0 text-muted/70" aria-label="Chờ dữ liệu thật" />
                          )}
                          {!locked && activeFeatureWindows(m.code).length > 0 && badge === 0 && (
                            <Wrench size={11} className="shrink-0 text-warn" aria-label="IT đang cập nhật một phần chức năng" />
                          )}
                          {!locked && st && st !== "ACTIVE" && badge === 0 && (
                            <span className="dot shrink-0" style={{ background: `var(--${st === "DEGRADED" ? "warn" : st === "MAINTENANCE" ? "violet" : "slate"})` }} title={st} />
                          )}
                        </NavLink>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line p-3">
        <div className="rounded-xl border border-line bg-surface-2 p-2.5">
          <div className="flex items-center gap-2">
            <span className={cn("dot", realtime && "pulse-dot")} style={{ background: realtime ? "var(--ok)" : haravan.configured ? "var(--warn)" : "var(--muted)" }} />
            <span className="text-[0.7rem] font-semibold text-ink">
              {haravan.configured ? (realtime ? "Haravan trực tiếp" : "Haravan · polling") : "Chưa kết nối Haravan"}
            </span>
            <span className="ml-auto text-[0.6rem] text-muted tabular">{liveCount}/{modules.length}</span>
          </div>
          <p className="mt-1 text-[0.62rem] leading-snug text-muted">
            Chỉ hiển thị dữ liệu thật. Phân hệ thiếu nguồn đang tạm khóa và tự mở khi có dữ liệu.
          </p>
          <div className="mt-1.5 flex items-center gap-1.5 border-t border-line pt-1.5 text-[0.6rem] text-muted">
            <ShieldCheck size={10} className="shrink-0 text-brand" />
            <span className="truncate">{currentUser.role}</span>
            <span className="ml-auto shrink-0 tabular">{visibleCount} quyền</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Command palette                                                    */
/* ------------------------------------------------------------------ */
function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const nav = useNavigate();
  const { state, canAccess } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) { setQ(""); setIdx(0); setTimeout(() => inputRef.current?.focus(), 60); }
  }, [open]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const items: { id: string; label: string; sub: string; route: string; kind: string; icon: React.ElementType }[] = [];
    modules.forEach((m) => items.push({ id: m.code, label: m.name, sub: `${m.code} · ${m.tagline}`, route: m.route, kind: "Module", icon: moduleIcons[m.code] ?? LayoutGrid }));
    state.approvals.filter((a) => a.status === "PENDING").forEach((a) => items.push({ id: a.id, label: `${a.code} · ${a.action}`, sub: `${a.summary}`, route: "/approvals", kind: "Chờ duyệt", icon: BadgeCheck }));
    state.incidents.filter((i) => i.status !== "RESOLVED" && i.status !== "CLOSED").forEach((i) => items.push({ id: i.id, label: `${i.code} · ${i.title}`, sub: `${i.severity} · ${i.owner}`, route: "/incidents", kind: "Sự cố", icon: Activity }));
    state.orders.slice(0, 20).forEach((o) => items.push({ id: o.id, label: o.id, sub: `${channelLabel(o.channel)} · ${o.branchId} · ${o.status}`, route: "/orders", kind: "Đơn hàng", icon: Search }));
    const allowed = items.filter((i) => {
      const code = moduleByRoute[i.route]?.code;
      return !code || canAccess(code);
    });
    const filtered = needle
      ? allowed.filter((i) => `${i.label} ${i.sub} ${i.kind}`.toLowerCase().includes(needle))
      : allowed.filter((i) => i.kind === "Module");
    return filtered.slice(0, 9);
  }, [q, state.approvals, state.incidents, state.orders, canAccess]);

  const run = (route: string) => { nav(route); onClose(); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
      if (e.key === "Enter" && results[idx]) { e.preventDefault(); run(results[idx].route); }
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [open, results, idx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[95] flex items-start justify-center px-4 pt-[12vh]">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-[620px] overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <Search size={16} className="text-muted" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => { setQ(e.target.value); setIdx(0); }}
                placeholder="Tìm phân hệ, đơn hàng, hồ sơ duyệt, sự cố…"
                className="h-7 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
              />
              <span className="kbd">ESC</span>
            </div>
            <div className="scroll-thin max-h-[52vh] overflow-y-auto py-1.5">
              {results.length === 0 && <p className="px-4 py-8 text-center text-xs text-muted">Không tìm thấy kết quả cho “{q}”.</p>}
              {results.map((r, i) => {
                const Icon = r.icon;
                return (
                  <button
                    key={`${r.kind}-${r.id}`}
                    onMouseEnter={() => setIdx(i)}
                    onClick={() => run(r.route)}
                    className={cn("flex w-full items-center gap-3 px-3 py-2 text-left transition-colors", i === idx ? "bg-brand-soft" : "hover:bg-surface-2")}
                  >
                    <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg", i === idx ? "bg-white text-brand" : "bg-surface-3 text-muted")}>
                      <Icon size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8rem] font-medium text-ink">{r.label}</span>
                      <span className="block truncate text-[0.68rem] text-muted">{r.sub}</span>
                    </span>
                    <span className="shrink-0 rounded-md bg-surface-3 px-1.5 py-0.5 text-[0.6rem] font-medium text-muted">{r.kind === "Module" ? "Phân hệ" : r.kind}</span>
                    {i === idx && <CornerDownLeft size={13} className="shrink-0 text-brand" />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 border-t border-line bg-surface-2 px-4 py-2 text-[0.65rem] text-muted">
              <span className="flex items-center gap-1"><span className="kbd">↑</span><span className="kbd">↓</span> di chuyển</span>
              <span className="flex items-center gap-1"><span className="kbd">↵</span> mở</span>
              <span className="ml-auto flex items-center gap-1"><CommandIcon size={11} /> K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/*  Notification bell + panel                                          */
/* ------------------------------------------------------------------ */
function NotificationPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch, canAccess } = useApp();
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"all" | "unread" | "critical">("all");

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    if (open) document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open, onClose]);

  const list = state.notifications
    .filter((n) => canAccess(n.module))
    .filter((n) =>
      tab === "unread" ? !n.read : tab === "critical" ? n.severity === "P0" || n.severity === "P1" : true,
    );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.99 }}
          transition={{ duration: 0.18 }}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(94vw,400px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <p className="font-display text-sm font-semibold text-ink">Trung tâm thông báo</p>
              <p className="text-[0.65rem] text-muted">{state.notifications.filter((n) => !n.read && canAccess(n.module)).length} chưa đọc · Hộp thư là bản chính</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: "NOTIF_READ_ALL" })}>
              <CheckCheck size={13} /> Đọc tất cả
            </button>
          </div>
          <div className="flex gap-1 border-b border-line bg-surface-2 px-3 py-1.5">
            {([["all", "Tất cả"], ["unread", "Chưa đọc"], ["critical", "P0/P1"]] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn("rounded-md px-2 py-1 text-[0.68rem] font-medium", tab === id ? "bg-brand text-white" : "text-muted hover:text-ink")}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="scroll-thin max-h-[380px] overflow-y-auto">
            {list.length === 0 && <p className="px-4 py-10 text-center text-xs text-muted">Không có thông báo trong nhóm này.</p>}
            {list.slice(0, 12).map((n) => (
              <button
                key={n.id}
                onClick={() => { dispatch({ type: "NOTIF_READ", id: n.id }); nav(n.route); onClose(); }}
                className={cn("flex w-full gap-2.5 border-b border-line px-4 py-2.5 text-left transition-colors last:border-0 hover:bg-surface-2", !n.read && "bg-brand-soft/40")}
              >
                <span className="mt-0.5 shrink-0"><SeverityBadge value={n.severity} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start gap-1.5">
                    <span className={cn("line-clamp-2 text-[0.76rem] leading-snug", n.read ? "text-ink-2" : "font-semibold text-ink")}>{n.title}</span>
                    {!n.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />}
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[0.66rem] leading-snug text-muted">{n.body}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[0.6rem] text-muted">
                    <span className="rounded bg-surface-3 px-1 py-px">{n.module}</span>
                    {timeAgo(n.createdAt)}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <Link to="/notifications" onClick={onClose} className="flex items-center justify-center gap-1 border-t border-line py-2.5 text-[0.72rem] font-semibold text-brand hover:bg-surface-2">
            Mở Trung tâm thông báo <ArrowUpRight size={12} />
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/*  Shell                                                              */
/* ------------------------------------------------------------------ */
export function Shell({ children }: { children: React.ReactNode }) {
  const {
    state, dispatch, unread, currentUser, canAccess, haravan, moduleData,
    moduleStateOf, activeFeatureWindows,
  } = useApp();
  const { session, signOut, totpStatus } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [securityTab, setSecurityTab] = useState<"password" | "totp">("password");
  const totp = totpStatus(currentUser.id);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen((v) => !v); }
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setUserOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [loc.pathname]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (userRef.current && !userRef.current.contains(e.target as Node)) setUserOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const realtime = haravan.realtime.state === "live";
  const activeModule = moduleByRoute[loc.pathname];
  const activeInfo = activeModule ? moduleData[activeModule.code] : undefined;
  const activeModState = activeModule ? moduleStateOf(activeModule.code) : undefined;
  const activeMaintenance = state.maintenanceWindows.filter((window) => canAccess(window.module) && isWindowActive(window));
  const activeFeatureCount = activeModule ? activeFeatureWindows(activeModule.code).length : 0;
  const activityFeed = state.activity.slice(0, 12);
  const tickerItems = activityFeed.length === 0
    ? []
    : Array.from({ length: Math.max(1, Math.ceil(12 / activityFeed.length)) }, () => activityFeed).flat();

  return (
    <div className="app-bg flex min-h-screen">
      {/* desktop sidebar */}
      <aside className={cn("sticky top-0 hidden h-screen shrink-0 border-r border-line bg-surface/70 backdrop-blur-xl transition-[width] duration-300 lg:block", collapsed ? "w-[76px]" : "w-[252px]")}>
        {collapsed ? (
          <div className="flex h-full flex-col items-center py-4">
            <Link to="/dashboard" className="block h-9 w-9 shrink-0" aria-label="Ụm Bò · Bối Bối"><img src="/umbo-logo.png" alt="Ụm Bò · Bối Bối" className="h-9 w-9 object-contain" /></Link>
            <button onClick={() => setCollapsed(false)} className="btn btn-ghost btn-icon btn-sm mt-3" aria-label="Mở rộng thanh bên"><PanelLeftOpen size={16} /></button>
            <div className="mt-4 flex flex-1 flex-col items-center gap-1 overflow-y-auto no-scrollbar">
              {modules.map((m) => {
                const Icon = moduleIcons[m.code];
                const isActive = loc.pathname === m.route;
                return (
                  <Link key={m.code} to={m.route} title={`${m.code} · ${m.name}`} className={cn("grid h-8 w-8 place-items-center rounded-lg transition-colors", isActive ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-3 hover:text-ink")}>
                    {Icon ? <Icon size={15} /> : <CircleDot size={15} />}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <SidebarBody />
            <button onClick={() => setCollapsed(true)} className="absolute -right-0 top-[60px] hidden h-6 w-6 place-items-center rounded-full border border-line bg-surface text-muted shadow-sm hover:text-ink xl:grid" aria-label="Thu gọn thanh bên">
              <PanelLeftClose size={13} />
            </button>
          </>
        )}
      </aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[70] lg:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/45" onClick={() => setMobileOpen(false)} />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }} className="absolute left-0 top-0 h-full w-[280px] border-r border-line bg-surface shadow-2xl">
              <SidebarBody onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* topbar */}
        <header className="glass sticky top-0 z-40 border-b border-line">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
            <button onClick={() => setMobileOpen(true)} className="btn btn-ghost btn-icon btn-sm lg:hidden" aria-label="Mở menu"><Menu size={18} /></button>

            <div className="hidden min-w-0 items-center gap-1.5 text-[0.72rem] text-muted md:flex">
              <Link to="/" className="hover:text-ink" aria-label="Trình khởi chạy"><Home size={13} /></Link>
              <ChevronRight size={11} />
              {activeModule ? (
                <>
                  <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[0.62rem] text-ink-2">{activeModule.code}</span>
                  <span className="truncate font-medium text-ink">{activeModule.name}</span>
                  {activeInfo && !activeInfo.available && <Lock size={11} className="shrink-0 text-warn" aria-label="Chờ dữ liệu thật" />}
                  {activeModState === "MAINTENANCE" && <ToneChip label="Bảo trì" tone="warn" dot />}
                  {activeFeatureCount > 0 && <ToneChip label={`${activeFeatureCount} chức năng bảo trì`} tone="warn" />}
                </>
              ) : (
                <span className="font-medium text-ink">Không gian làm việc</span>
              )}
            </div>

            <div className="ml-2 hidden items-center rounded-lg border border-line bg-surface-2 p-0.5 sm:flex">
              {([["ALL", "Tổng"], ["UMBO", "Ụm Bò"], ["BOIBOI", "Bối Bối"]] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => dispatch({ type: "SET_BRAND_SCOPE", scope: id })}
                  className={cn(
                    "rounded-md px-2 py-1 text-[0.64rem] font-semibold transition-colors",
                    state.brandScope === id
                      ? id === "BOIBOI" ? "bg-violet text-white" : id === "UMBO" ? "bg-brand text-white" : "bg-ink text-surface"
                      : "text-muted hover:text-ink",
                  )}
                  title={id === "ALL" ? "Xem toàn hệ thống" : id === "UMBO" ? "Chỉ Ụm Bò Milk" : "Chỉ Bối Bối"}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setPaletteOpen(true)}
              className="ml-auto flex h-8 w-[130px] items-center gap-2 rounded-lg border border-line-strong bg-surface-2 px-2.5 text-[0.72rem] text-muted transition-colors hover:border-brand hover:text-ink sm:w-[220px]"
            >
              <Search size={13} />
              <span className="truncate">Tìm kiếm toàn hệ thống…</span>
              <span className="ml-auto hidden items-center gap-0.5 sm:flex"><span className="kbd">Ctrl</span><span className="kbd">K</span></span>
            </button>

            <div className="ml-1 hidden items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 py-1 md:flex" title="Nguồn dữ liệu thật">
              <span className={cn("dot", realtime && "pulse-dot")} style={{ background: realtime ? "var(--ok)" : haravan.configured ? "var(--warn)" : "var(--muted)" }} />
              <span className="text-[0.63rem] font-medium text-ink-2">
                {haravan.configured ? (realtime ? "HARAVAN REALTIME" : "HARAVAN POLLING") : "CHƯA KẾT NỐI"}
              </span>
            </div>

            {activeMaintenance.length > 0 && (
              <Link
                to="/maintenance"
                className="ml-1 hidden items-center gap-1.5 rounded-lg border border-warn/40 bg-warn-soft px-2 py-1 md:flex"
                title="IT đang cập nhật một số chức năng — các phân hệ khác vẫn hoạt động bình thường"
              >
                <Wrench size={12} className="text-warn" />
                <span className="text-[0.62rem] font-bold uppercase tracking-wide text-warn">Bảo trì {activeMaintenance.length}</span>
              </Link>
            )}

            <button onClick={() => dispatch({ type: "TOGGLE_THEME" })} className="btn btn-ghost btn-icon btn-sm" aria-label="Đổi giao diện" title="Sáng / Tối">
              {state.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <div className="relative">
              <button onClick={() => { setNotifOpen((v) => !v); setUserOpen(false); }} className="btn btn-ghost btn-icon btn-sm relative" aria-label="Thông báo">
                {unread > 0 ? <BellRing size={16} className="text-brand" /> : <Bell size={16} />}
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[0.55rem] font-bold text-white tabular">{unread > 9 ? "9+" : unread}</span>
                )}
              </button>
              <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
            </div>

            <div className="relative" ref={userRef}>
              <button onClick={() => { setUserOpen((v) => !v); setNotifOpen(false); }} className="flex items-center gap-2 rounded-lg px-1 py-1 transition-colors hover:bg-surface-3">
                <Avatar name={currentUser.name} size={30} />
                <span className="hidden text-left lg:block">
                  <span className="block text-[0.72rem] font-semibold leading-tight text-ink">{currentUser.name}</span>
                  <span className="block text-[0.6rem] leading-tight text-muted">{currentUser.role}</span>
                </span>
              </button>
              <AnimatePresence>
                {userOpen && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
                    <div className="border-b border-line px-3 py-2.5">
                      <p className="text-[0.8rem] font-semibold text-ink">{currentUser.name}</p>
                      <p className="truncate text-[0.66rem] text-muted">{currentUser.email} · {currentUser.role}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <ToneChip
                          label={totp.enrolled ? "2FA đã đăng ký" : currentUser.mfa ? "Chưa đăng ký 2FA" : "2FA tắt"}
                          tone={totp.enrolled ? "ok" : currentUser.mfa ? "warn" : "danger"}
                        />
                        <ToneChip label={currentUser.scope} tone="info" />
                        {session && (
                          <ToneChip label={session.remember ? "Ghi nhớ 7 ngày" : "Phiên 12 giờ"} tone="violet" />
                        )}
                      </div>
                    </div>
                    <div className="p-1">
                      {canAccess("M13") && (
                        <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[0.76rem] text-ink-2 hover:bg-surface-2" onClick={() => { nav("/approvals"); setUserOpen(false); }}>
                          <BadgeCheck size={14} /> Hồ sơ chờ tôi duyệt
                        </button>
                      )}
                      {canAccess("M10") && (
                        <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[0.76rem] text-ink-2 hover:bg-surface-2" onClick={() => { nav("/iam"); setUserOpen(false); }}>
                          <Settings2 size={14} /> Tài khoản & phân quyền
                        </button>
                      )}
                      <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[0.76rem] text-ink-2 hover:bg-surface-2" onClick={() => { setUserOpen(false); setSecurityTab("password"); setSecurityOpen(true); }}>
                        <KeyRound size={14} /> Đổi mật khẩu
                      </button>
                      <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[0.76rem] text-ink-2 hover:bg-surface-2" onClick={() => { setUserOpen(false); setSecurityTab("totp"); setSecurityOpen(true); }}>
                        <ShieldCheck size={14} /> Xác thực hai lớp
                        <span className="ml-auto">
                          <ToneChip
                            label={totp.enrolled ? "Đã bật" : currentUser.mfa ? "Chưa đăng ký" : "Tắt"}
                            tone={totp.enrolled ? "ok" : currentUser.mfa ? "warn" : "danger"}
                          />
                        </span>
                      </button>
                      <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[0.76rem] text-ink-2 hover:bg-surface-2" onClick={() => { setPaletteOpen(true); setUserOpen(false); }}>
                        <Keyboard size={14} /> Phím tắt
                        <span className="ml-auto kbd">Ctrl K</span>
                      </button>
                    </div>
                    <div className="border-t border-line px-3 py-2">
                      <p className="flex items-center gap-1 text-[0.58rem] font-semibold uppercase tracking-wide text-muted">
                        <UserCheck size={10} /> Phiên làm việc
                      </p>
                      <p className="mt-1 text-[0.62rem] leading-relaxed text-muted">
                        Muốn dùng tài khoản khác? Hãy đăng xuất rồi đăng nhập lại — danh tính được xác thực bằng mật khẩu và 2FA.
                      </p>
                    </div>
                    <div className="border-t border-line p-1">
                      <button
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[0.76rem] text-muted hover:bg-danger-soft hover:text-danger"
                        onClick={() => {
                          dispatch({ type: "SESSION_LOGOUT", actor: currentUser.name });
                          setUserOpen(false);
                          signOut();
                        }}
                      >
                        <LogOut size={14} /> Đăng xuất
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* ticker */}
          <div className="flex items-center gap-2 border-t border-line/70 px-3 py-1 sm:px-5">
            <span className="flex shrink-0 items-center gap-1 text-[0.6rem] font-semibold uppercase tracking-wider text-brand">
              <span className="dot pulse-dot bg-brand" /> Nhịp vận hành
            </span>
            <span className="hidden shrink-0 text-[0.58rem] text-muted sm:inline">liên tục theo thời gian thực</span>
            <div className="ticker-mask relative min-w-0 flex-1 overflow-hidden">
              {tickerItems.length === 0 ? (
                <span className="text-[0.66rem] text-muted">Đang tải nhịp hoạt động…</span>
              ) : (
                <div className="ticker-track">
                  {[0, 1].map((copy) => (
                    <div key={copy} className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={copy === 1 ? true : undefined}>
                      {tickerItems.map((a, i) => (
                        <Link to={a.route} key={`${a.id}-${copy}-${i}`} className="flex shrink-0 items-center gap-1.5 text-[0.66rem] text-muted hover:text-ink">
                          <span className="dot" style={{ background: `var(--${a.tone})` }} />
                          <span className="font-medium text-ink-2">{a.title}</span>
                          <span className="hidden sm:inline">· {a.detail}</span>
                          <span className="opacity-70">· {timeAgo(a.at)}</span>
                        </Link>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {state.aiPaused && (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[0.6rem] font-bold text-danger">
                <Pause size={9} /> AI STOP
              </span>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] flex-1 px-3 py-4 sm:px-5 sm:py-5">
          <MaintenanceBanner />
          {children}
        </main>

        <footer className="mx-auto w-full max-w-[1500px] px-3 pb-6 pt-2 sm:px-5">
          <div className="flex flex-col items-center justify-between gap-1.5 border-t border-line pt-3 text-[0.63rem] text-muted sm:flex-row">
            <span>CÔNG TY TNHH UNIQUE&NICHE GROUP · ỤM BÒ MILK SOFTWARE · dữ liệu thật Haravan</span>
            <span className="flex items-center gap-2">
              <span className="flex items-center gap-1"><span className="dot" style={{ background: "var(--ok)" }} /> {modules.length} phân hệ · 2 thương hiệu</span>
              <span className="flex items-center gap-1"><span className="dot" style={{ background: realtime ? "var(--ok)" : "var(--warn)" }} /> {realtime ? "Haravan realtime" : haravan.configured ? "Haravan polling" : "chưa kết nối"}</span>
              <span className="tabular">{new Date().toLocaleDateString("vi-VN")}</span>
            </span>
          </div>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <SecurityModal open={securityOpen} initialTab={securityTab} onClose={() => setSecurityOpen(false)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page header                                                        */
/* ------------------------------------------------------------------ */
export function PageHeader({
  code, title, description, actions, badges, tabs, compact = false,
}: {
  code?: string; title: string; description?: string; actions?: React.ReactNode;
  badges?: React.ReactNode; tabs?: React.ReactNode;
  /** Trên điện thoại: ẩn đường dẫn + mô tả để nhường chỗ cho nội dung chính. */
  compact?: boolean;
}) {
  const loc = useLocation();
  const meta = code ? modules.find((m) => m.code === code) : moduleByRoute[loc.pathname];
  return (
    <div className={cn("mb-4", compact && "page-head-compact")}>
      <div className="page-head-crumb mb-2 flex flex-wrap items-center gap-1.5 text-[0.68rem] text-muted">
        <Link to="/" className="flex items-center gap-1 rounded hover:text-brand"><Home size={11} /> Trình khởi chạy</Link>
        <ChevronRight size={10} />
        <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[0.6rem] text-ink-2">{meta?.code ?? code ?? "—"}</span>
        <ChevronRight size={10} />
        <span className="font-medium text-ink-2">{meta?.short ?? title}</span>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[1.45rem] font-semibold leading-tight tracking-tight text-ink sm:text-[1.6rem]">{title}</h1>
            {meta && <ModuleDataBadge code={meta.code} />}
            {badges}
          </div>
          {description && <p className="page-head-desc mt-1 max-w-3xl text-[0.8rem] leading-relaxed text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      {tabs && <div className="mt-3">{tabs}</div>}
    </div>
  );
}

export function IndexBadge({ label, tone = "slate" }: { label: string; tone?: string }) {
  return <span className="chip" style={toneStyle(tone as never)}>{label}</span>;
}

/** Nhãn nguồn dữ liệu thật thay cho nhãn môi trường mẫu trước đây. */
function ModuleDataBadge({ code }: { code: string }) {
  const { moduleData } = useApp();
  const info = moduleData[code];
  if (!info) return null;
  return <ToneChip label={info.available ? "Dữ liệu thật" : "Chờ dữ liệu thật"} tone={info.available ? "ok" : "warn"} dot />;
}
