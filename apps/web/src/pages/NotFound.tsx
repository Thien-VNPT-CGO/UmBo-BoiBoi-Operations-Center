import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Compass, Home, LayoutGrid, SearchX } from "lucide-react";
import { modules } from "../data/modules";
import { moduleIcons } from "../lib/icons";

export default function NotFound() {
  const loc = useLocation();
  return (
    <div className="grid min-h-[62vh] place-items-center">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-lg text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <SearchX size={26} />
        </span>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink">Không tìm thấy trang</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Đường dẫn <span className="font-mono text-ink-2">{loc.pathname}</span> không nằm trong {modules.length} phân hệ của Trung tâm điều hành AI.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link to="/" className="btn btn-primary"><LayoutGrid size={14} /> Trình khởi chạy</Link>
          <Link to="/dashboard" className="btn"><Home size={14} /> Tổng quan</Link>
        </div>
        <div className="mt-6 grid gap-1.5 text-left">
          <p className="mb-1 text-[0.66rem] font-semibold uppercase tracking-wide text-muted">Đi nhanh</p>
          {modules.slice(0, 6).map((m) => {
            const Icon = moduleIcons[m.code] ?? Compass;
            return (
              <Link key={m.code} to={m.route} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[0.74rem] text-ink-2 hover:border-brand hover:text-brand">
                <Icon size={13} /> {m.name}
                <span className="ml-auto font-mono text-[0.6rem] text-muted">{m.code}</span>
              </Link>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
