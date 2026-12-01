import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Boxes, ChevronRight, Clock, Database, Gauge,
  Layers, Lock, Plug, Radio, ShieldCheck, TrendingUp, Zap,
} from "lucide-react";
import { groups, modules } from "../data/modules";
import { moduleIcons } from "../lib/icons";
import { useApp } from "../store/AppStore";
import { fmtCompact, fmtNum, greeting, timeAgo, cn } from "../lib/utils";
import { Card, EnvBadge, ToneChip } from "../components/ui";

const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
};

export default function Launcher() {
  const { state, pendingApprovals, currentUser, canAccess, haravan, moduleData } = useApp();
  const nav = useNavigate();

  const orders = state.orders;
  const revenue = orders.reduce((sum, order) => sum + order.total, 0);
  const paid = orders.filter((order) => order.payment === "PAID").reduce((sum, order) => sum + order.total, 0);
  const liveCount = modules.filter((module) => moduleData[module.code]?.available).length;
  const lockedCount = modules.length - liveCount;
  const connectedStores = haravan.stores.filter((store) => store.status === "CONNECTED").length;
  const realtime = haravan.realtime.state === "live";
  const hasOrders = orders.length > 0;

  const metricFor = (code: string): { value: string; label: string } => {
    switch (code) {
      case "M01": return { value: hasOrders ? `${fmtCompact(revenue)}₫` : "—", label: hasOrders ? "giá trị đơn đã nạp" : "chờ đồng bộ Haravan" };
      case "M02": return { value: fmtNum(orders.length), label: "đơn Haravan" };
      case "M28": return { value: fmtNum(haravan.productSample.length), label: "SKU từ Haravan" };
      case "M11": return { value: `${connectedStores}/${haravan.stores.length || 0}`, label: "cửa hàng đã kết nối" };
      case "M10": return { value: fmtNum(state.users.length), label: "tài khoản thật" };
      case "M14": return { value: `${liveCount}/${modules.length}`, label: "phân hệ có dữ liệu" };
      case "M29": return { value: String(modules.length), label: "phân hệ trong đề án" };
      default: return { value: "—", label: "chờ dữ liệu thật" };
    }
  };

  const quickActions = [
    { code: "M01", title: "Bảng điều khiển", desc: hasOrders ? `${fmtNum(orders.length)} đơn · ${fmtCompact(revenue)}₫` : "Chờ đồng bộ Haravan", route: "/dashboard", icon: Gauge, tone: "brand" },
    { code: "M02", title: "Đơn hàng Haravan", desc: `${fmtNum(orders.length)} đơn · ${state.customers.length} khách`, route: "/orders", icon: Boxes, tone: "violet" },
    { code: "M28", title: "Danh mục sản phẩm", desc: `${fmtNum(haravan.productSample.length)} SKU thật`, route: "/products", icon: Layers, tone: "ok" },
    { code: "M11", title: "Trung tâm kết nối", desc: `${connectedStores}/${haravan.stores.length || 0} cửa hàng · webhook`, route: "/integrations", icon: Plug, tone: "info" },
  ].filter((action) => canAccess(action.code));

  return (
    <div className="space-y-5">
      {/* hero */}
      <motion.div {...fadeUp} className="relative overflow-hidden rounded-[1.4rem] border border-line bg-surface shadow-sm">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-violet/15 blur-3xl" />
        <div className="relative grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ToneChip label="TRUNG TÂM ĐIỀU HÀNH AI" tone="brand" dot />
              <ToneChip label={haravan.configured ? "DỮ LIỆU THẬT HARAVAN" : "CHƯA KẾT NỐI DỮ LIỆU"} tone={haravan.configured ? "ok" : "warn"} />
              <ToneChip label="2 THƯƠNG HIỆU" tone="violet" />
              <span className="flex items-center gap-1 text-[0.65rem] text-muted">
                <span className={cn("dot", realtime && "pulse-dot")} style={{ background: realtime ? "var(--ok)" : haravan.configured ? "var(--warn)" : "var(--muted)" }} />
                {haravan.configured ? (realtime ? "Realtime đang chạy" : "Polling dự phòng") : "Chờ cấu hình token"}
              </span>
            </div>
            <h1 className="mt-3 max-w-2xl font-display text-[1.85rem] font-semibold leading-[1.12] tracking-tight text-ink sm:text-[2.35rem]">
              {greeting()}, {currentUser.name}.
              <span className="mt-1 block bg-gradient-to-r from-[var(--brand)] via-[var(--brand-deep)] to-[var(--violet)] bg-clip-text text-transparent">
                {liveCount} phân hệ có dữ liệu thật, {lockedCount} đang chờ nguồn.
              </span>
            </h1>
            <p className="mt-2.5 max-w-xl text-[0.82rem] leading-relaxed text-muted">
              Toàn bộ dữ liệu tự tạo đã được gỡ bỏ. Hệ thống chỉ hiển thị dữ liệu lấy từ Haravan và cấu hình thật trên
              máy này. Phân hệ chưa có nguồn sẽ tạm khóa và tự mở khi dữ liệu thật xuất hiện.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button className="btn btn-primary" onClick={() => nav(hasOrders ? "/dashboard" : "/integrations")}>
                <Gauge size={15} /> {hasOrders ? "Vào bảng điều khiển" : "Kiểm tra kết nối"} <ArrowRight size={14} />
              </button>
              <button className="btn" onClick={() => nav("/orders")}>
                <Boxes size={15} /> Đơn Haravan
                {orders.length > 0 && <span className="rounded-full bg-brand px-1.5 text-[0.6rem] text-white">{fmtNum(orders.length)}</span>}
              </button>
              <button className="btn btn-ghost" onClick={() => nav("/maintenance")}>
                <Lock size={14} /> Trạng thái phân hệ
              </button>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.68rem] text-muted">
              <span className="flex items-center gap-1"><Clock size={12} /> {new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })}</span>
              <span className="flex items-center gap-1"><Radio size={12} /> {connectedStores} cửa hàng Haravan · {state.customers.length} khách hàng</span>
              <span className="flex items-center gap-1"><ShieldCheck size={12} /> Chỉ đọc · không dữ liệu tự tạo</span>
            </div>
          </div>

          {/* real snapshot */}
          <div className="grid grid-cols-2 gap-2.5 self-center">
            {[
              { label: "Giá trị đơn đã nạp", value: hasOrders ? fmtCompact(revenue) + "₫" : "—", sub: hasOrders ? `${fmtCompact(paid)}₫ đã thanh toán` : "chờ đồng bộ", icon: TrendingUp, tone: "brand" },
              { label: "Đơn Haravan", value: fmtNum(orders.length), sub: `${state.customers.length} khách hàng`, icon: Boxes, tone: "violet" },
              { label: "Chờ duyệt", value: String(pendingApprovals), sub: pendingApprovals ? "hồ sơ thật" : "chưa có nguồn duyệt", icon: BadgeCheck, tone: "info" },
              { label: "Phân hệ mở khóa", value: `${liveCount}/${modules.length}`, sub: `${lockedCount} chờ dữ liệu thật`, icon: Database, tone: "warn" },
            ].map((k, i) => {
              const Icon = k.icon;
              return (
                <motion.div
                  key={k.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + i * 0.06 }}
                  className="rounded-xl border border-line bg-surface/85 p-3 backdrop-blur-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[0.63rem] uppercase tracking-wide text-muted">{k.label}</span>
                    <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `var(--${k.tone}-soft)`, color: `var(--${k.tone})` }}><Icon size={12} /></span>
                  </div>
                  <div className="mt-1.5 font-display text-xl font-semibold tabular text-ink">{k.value}</div>
                  <div className="text-[0.6rem] text-muted">{k.sub}</div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* env legend */}
        <div className="relative border-t border-line bg-surface-2/70 px-5 py-2 sm:px-7">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.62rem] text-muted">
            <span className="font-semibold uppercase tracking-wider text-ink-2">Trạng thái dữ liệu</span>
            <span className="flex items-center gap-1"><EnvBadge env="LIVE" small /> có nguồn thật đang hoạt động</span>
            <span className="flex items-center gap-1"><Lock size={11} className="text-warn" /> tạm khóa, chờ dữ liệu thật</span>
            <span className="flex items-center gap-1"><EnvBadge env="DISCONNECTED" small /> chưa có bộ nối</span>
          </div>
        </div>
      </motion.div>

      {/* quick actions */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map((a, i) => {
          const Icon = a.icon;
          const locked = moduleData[a.code] ? !moduleData[a.code].available : false;
          return (
            <motion.button
              key={a.title}
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.05 * i }}
              onClick={() => nav(a.route)}
              className="card card-hover flex items-center gap-3 p-3.5 text-left"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `var(--${locked ? "slate" : a.tone}-soft)`, color: `var(--${locked ? "muted" : a.tone})` }}>
                {locked ? <Lock size={17} /> : <Icon size={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.82rem] font-semibold text-ink">{a.title}</span>
                <span className="block truncate text-[0.68rem] text-muted">{locked ? "Chờ dữ liệu thật" : a.desc}</span>
              </span>
              <ChevronRight size={15} className="shrink-0 text-muted" />
            </motion.button>
          );
        })}
      </div>

      {/* modules by group */}
      {groups.map((g, gi) => {
        const items = modules.filter((m) => m.group === g.id && canAccess(m.code));
        if (items.length === 0) return null;
        const openInGroup = items.filter((m) => moduleData[m.code]?.available).length;
        return (
          <section key={g.id}>
            <div className="mb-2.5 flex items-end justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-surface-3 text-[0.62rem] font-bold text-muted">{String(gi + 1).padStart(2, "0")}</span>
                <div>
                  <h2 className="font-display text-[1rem] font-semibold text-ink">{g.label}</h2>
                  <p className="text-[0.68rem] text-muted">{g.desc}</p>
                </div>
              </div>
              <span className="text-[0.65rem] text-muted">{openInGroup}/{items.length} có dữ liệu</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {items.map((m, i) => {
                const Icon = moduleIcons[m.code] ?? Layers;
                const info = moduleData[m.code];
                const locked = info ? !info.available : false;
                const metric = metricFor(m.code);
                const badge = m.code === "M13" ? pendingApprovals : 0;
                return (
                  <motion.div
                    key={m.code}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(0.25, i * 0.03), duration: 0.35 }}
                  >
                    <Link to={m.route} className={cn("card card-hover group flex h-full flex-col p-3.5", locked && "opacity-80")}>
                      <div className="flex items-start gap-2.5">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `var(--${locked ? "slate" : m.tone}-soft)`, color: `var(--${locked ? "muted" : m.tone})` }}>
                          {locked ? <Lock size={15} /> : <Icon size={16} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[0.6rem] text-muted">{m.code}</span>
                            <EnvBadge env={locked ? "DISCONNECTED" : "LIVE"} small />
                            {locked && <span className="ml-auto text-[0.55rem] font-semibold uppercase tracking-wide text-warn">Khóa</span>}
                            {!locked && badge > 0 && <span className="ml-auto rounded-full bg-brand px-1.5 py-px text-[0.55rem] font-bold text-white tabular">{badge}</span>}
                          </div>
                          <h3 className="mt-0.5 truncate text-[0.82rem] font-semibold leading-tight text-ink group-hover:text-brand-deep">{m.name}</h3>
                        </div>
                      </div>
                      <p className="mt-2 line-clamp-2 text-[0.68rem] leading-snug text-muted">{locked ? info?.requirement || m.tagline : m.tagline}</p>
                      <div className="mt-2.5 flex items-end justify-between gap-2 border-t border-line pt-2">
                        <div>
                          <div className={cn("font-display text-[0.95rem] font-semibold tabular", locked ? "text-muted" : "text-ink")}>{metric.value}</div>
                          <div className="text-[0.6rem] text-muted">{metric.label}</div>
                        </div>
                        {locked ? <Lock size={14} className="text-muted" /> : <ArrowUpRight size={14} className="text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />}
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* bottom info */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="mb-2 flex items-center gap-2">
            <Database size={15} className="text-brand" />
            <h3 className="text-[0.85rem] font-semibold text-ink">Dữ liệu thật đang có</h3>
            <span className="ml-auto text-[0.62rem] text-muted">cập nhật {state.haravan.lastSyncAt ? timeAgo(state.haravan.lastSyncAt) : "chưa đồng bộ"}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { k: "Haravan", v: `${connectedStores}/${haravan.stores.length || 0}`, d: "cửa hàng đã kết nối" },
              { k: "Đơn hàng", v: fmtNum(orders.length), d: "đơn đã nạp" },
              { k: "Khách hàng", v: fmtNum(state.customers.length), d: "hồ sơ Haravan" },
              { k: "Sản phẩm", v: fmtNum(haravan.productSample.length), d: "SKU đã nạp từ Haravan" },
            ].map((p) => (
              <div key={p.k} className="rounded-lg border border-line bg-surface-2 p-2.5">
                <p className="text-[0.6rem] uppercase tracking-wide text-muted">{p.k}</p>
                <p className="mt-0.5 font-display text-[1.05rem] font-semibold tabular text-ink">{p.v}</p>
                <p className="text-[0.6rem] text-muted">{p.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-info/25 bg-info-soft px-3 py-2 text-[0.66rem] leading-snug text-ink-2">
            <Zap size={12} className="mt-0.5 shrink-0 text-info" />
            Phân hệ khóa không hiển thị dữ liệu tự tạo. Khi bộ nối thật trả bản ghi đầu tiên, trạng thái tự chuyển sang mở —
            không cần thao tác tay.
          </div>
        </Card>
        <Card className="p-4">
          <div className="mb-1.5 flex items-center gap-2">
            <ShieldCheck size={15} className="text-ok" />
            <h3 className="text-[0.85rem] font-semibold text-ink">Ranh giới dữ liệu</h3>
          </div>
          <ul className="space-y-1.5 text-[0.68rem] leading-snug text-muted">
            <li className="flex gap-1.5"><span className="text-ok">•</span> Không còn dữ liệu tự tạo trong kho trạng thái.</li>
            <li className="flex gap-1.5"><span className="text-ok">•</span> Haravan là nguồn thật duy nhất đang kết nối.</li>
            <li className="flex gap-1.5"><span className="text-ok">•</span> Phân hệ thiếu nguồn bị khóa, không hiển thị số liệu giả.</li>
            <li className="flex gap-1.5"><span className="text-ok">•</span> Mọi con số đều mở được tới bản ghi gốc.</li>
          </ul>
          <Link to="/maintenance" className="mt-3 flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2 text-[0.7rem] font-medium text-brand hover:bg-surface-3">
            Xem {modules.length} phân hệ
            <ArrowRight size={13} />
          </Link>
        </Card>
      </div>
    </div>
  );
}
