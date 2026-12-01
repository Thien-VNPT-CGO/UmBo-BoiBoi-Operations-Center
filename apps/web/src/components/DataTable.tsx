import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Filter, Search, SlidersHorizontal } from "lucide-react";
import { motion } from "framer-motion";
import type { Severity } from "../lib/types";
import { cn, fmtDate, fmtNum, fmtVND, relativeDay, statusMeta, tagLabel, optionLabel, timeAgo, toneStyle, maskPhone, maskAddress } from "../lib/utils";
import { EmptyState, Progress, StatusBadge, SeverityBadge, ToneChip } from "./ui";

export type CellKind = "text" | "money" | "num" | "date" | "status" | "severity" | "progress" | "tag" | "masked" | "bool" | "ago";

export interface Column {
  key: string;
  label: string;
  kind?: CellKind;
  subKey?: string;
  align?: "right" | "left";
  width?: string;
}

export interface FilterSpec {
  key: string;
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}

export interface RowAction {
  label: string;
  onClick: (row: Record<string, unknown>) => void;
}

interface Props {
  columns: Column[];
  rows: Record<string, unknown>[];
  searchKeys?: string[];
  filters?: FilterSpec[];
  pageSize?: number;
  onRowClick?: (row: Record<string, unknown>) => void;
  toolbar?: React.ReactNode;
  actions?: RowAction[];
  emptyTitle?: string;
  emptyDesc?: string;
  dense?: boolean;
  initialSort?: { key: string; dir: "asc" | "desc" };
  stickyHeader?: boolean;
  hideSearch?: boolean;
  footNote?: string;
  exportName?: string;
  /** Ghi đè nút CSV mặc định, dùng cho báo cáo có nhận diện công ty. */
  onExport?: () => void;
  exportLabel?: string;
}

/* tone per tag string (stable hash) */
const tagTones = ["brand", "violet", "info", "ok", "warn", "slate"];
const tagTone = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return tagTones[h % tagTones.length];
};

function sortValue(v: unknown): string | number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  const s = String(v ?? "");
  const d = Date.parse(s);
  if (!Number.isNaN(d) && /^\d{4}-\d{2}-\d{2}T/.test(s)) return d;
  return s.toLowerCase();
}

export function DataTable({
  columns, rows, searchKeys = [], filters, pageSize = 8, onRowClick, toolbar, actions,
  emptyTitle = "Không có dữ liệu phù hợp", emptyDesc = "Thử bỏ bộ lọc hoặc từ khóa tìm kiếm khác.",
  dense, initialSort, stickyHeader, hideSearch, footNote, exportName, onExport, exportLabel,
}: Props) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(initialSort ?? null);
  const [showFilters, setShowFilters] = useState(true);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows;
    if (needle) {
      const keys = searchKeys.length ? searchKeys : columns.map((c) => c.key);
      out = out.filter((r) => keys.some((k) => String(r[k] ?? "").toLowerCase().includes(needle)));
    }
    if (sort) {
      out = [...out].sort((a, b) => {
        const av = sortValue(a[sort.key]);
        const bv = sortValue(b[sort.key]);
        if (av === bv) return 0;
        const r = av > bv ? 1 : -1;
        return sort.dir === "asc" ? r : -r;
      });
    }
    return out;
  }, [rows, q, searchKeys, columns, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const view = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const activeFilters = filters?.filter((f) => f.value !== "all").length ?? 0;

  const csv = () => {
    const head = columns.map((c) => c.label).join(",");
    const body = filtered.map((r) => columns.map((c) => `"${String(r[c.key] ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob([`\uFEFF${head}\n${body}`], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${exportName ?? "umbo-export"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const cell = (row: Record<string, unknown>, col: Column) => {
    const raw = row[col.key];
    switch (col.kind) {
      case "money":
        return <span className="tabular font-medium text-ink">{typeof raw === "number" ? fmtVND(raw) : String(raw ?? "—")}</span>;
      case "num":
        return <span className="tabular text-ink-2">{typeof raw === "number" && Number.isFinite(raw) ? fmtNum(raw) : raw === undefined || raw === null || raw === "" ? "—" : String(raw)}</span>;
      case "date":
        return <span className="whitespace-nowrap text-[0.74rem] text-muted">{raw && raw !== "—" ? timeAgo(String(raw)) : "—"}</span>;
      case "ago":
        return <span className="whitespace-nowrap text-[0.74rem] text-muted">{raw && raw !== "—" ? timeAgo(String(raw)) : "—"}</span>;
      case "status":
        return <StatusBadge value={String(raw ?? "UNKNOWN")} />;
      case "severity":
        return <SeverityBadge value={String(raw ?? "P3") as Severity} />;
      case "progress": {
        const n = Number(raw) || 0;
        const tone = n >= 90 ? "ok" : n >= 70 ? "brand" : n >= 50 ? "warn" : "danger";
        return (
          <div className="flex min-w-[74px] items-center gap-2">
            <Progress value={n} tone={tone} className="w-14" />
            <span className="tabular text-[0.7rem] text-muted">{Math.round(n)}%</span>
          </div>
        );
      }
      case "tag":
        return <ToneChip label={tagLabel(String(raw ?? "—"))} tone={tagTone(String(raw ?? "—"))} />;
      case "bool":
        return (
          <span className="inline-flex items-center gap-1 text-[0.72rem] font-medium" style={{ color: raw === "Bật" || raw === "Có" || raw === true ? "var(--ok)" : "var(--muted)" }}>
            <span className="dot" style={{ background: raw === "Bật" || raw === "Có" || raw === true ? "var(--ok)" : "var(--line-strong)" }} />
            {typeof raw === "boolean" ? (raw ? "Có" : "Không") : String(raw ?? "—")}
          </span>
        );
      case "masked":
        return <span className="tabular text-muted">{maskPhone(String(raw ?? ""))}</span>;
      default:
        return <span className="text-ink-2">{String(raw ?? "—")}</span>;
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {!hideSearch && (
            <div className="relative min-w-[190px] max-w-[300px] flex-1">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); setPage(0); }}
                placeholder="Tìm trong bảng…"
                className="input h-8 pl-8 text-xs"
                aria-label="Tìm trong bảng"
              />
            </div>
          )}
          {filters && filters.length > 0 && (
            <button className={cn("btn btn-sm", activeFilters > 0 && "border-brand text-brand")} onClick={() => setShowFilters((v) => !v)}>
              <Filter size={13} /> Bộ lọc {activeFilters > 0 && <span className="rounded-full bg-brand px-1.5 text-[0.6rem] text-white">{activeFilters}</span>}
            </button>
          )}
          <span className="hidden text-[0.7rem] text-muted sm:inline">{fmtNum(filtered.length)} / {fmtNum(rows.length)} dòng</span>
        </div>
        <div className="flex items-center gap-1.5">
          {toolbar}
          <button
            className="btn btn-sm"
            onClick={onExport ?? csv}
            title={onExport ? "Xuất báo cáo có logo và tên công ty" : "Xuất CSV theo bộ lọc hiện tại"}
          >
            <Download size={13} /> {onExport ? (exportLabel ?? "Xuất báo cáo") : "CSV"}
          </button>
        </div>
      </div>

      {showFilters && filters && filters.length > 0 && (
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-4 py-2">
          <SlidersHorizontal size={13} className="text-muted" />
          {filters.map((f) => (
            <label key={f.key} className="flex items-center gap-1.5 text-[0.7rem] text-muted">
              {f.label}
              <select
                value={f.value}
                onChange={(e) => { f.onChange(e.target.value); setPage(0); }}
                className="select h-7 w-auto min-w-[96px] text-[0.7rem]"
              >
                <option value="all">Tất cả</option>
                {f.options.map((o) => <option key={o} value={o}>{optionLabel(o)}</option>)}
              </select>
            </label>
          ))}
        </motion.div>
      )}

      <div className="scroll-thin overflow-x-auto">
        <table className="table-base min-w-full">
          <thead className={cn(stickyHeader && "sticky top-0 z-10")}>
            <tr>
              {columns.map((c) => (
                <th key={c.key} style={{ width: c.width, textAlign: c.align === "right" ? "right" : "left" }}>
                  <button
                    className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink"
                    onClick={() => setSort((s) => s?.key === c.key ? { key: c.key, dir: s.dir === "asc" ? "desc" : "asc" } : { key: c.key, dir: "asc" })}
                  >
                    {c.label}
                    {sort?.key === c.key ? <ChevronDown size={11} className={cn("transition-transform", sort.dir === "asc" && "rotate-180")} /> : <ChevronsUpDown size={11} className="opacity-40" />}
                  </button>
                </th>
              ))}
              {actions && actions.length > 0 && <th className="text-right">Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {view.map((row, i) => (
              <tr
                key={String(row.id ?? i)}
                className={cn(onRowClick && "cursor-pointer", "animate-[riseIn_0.3s_ease_both]")}
                style={{ animationDelay: `${i * 18}ms` }}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((c) => (
                  <td key={c.key} style={{ textAlign: c.align === "right" ? "right" : "left" }} className={cn(dense && "py-2")}>
                    {c.subKey ? (
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">{String(row[c.key] ?? "—")}</div>
                        <div className="truncate text-[0.68rem] text-muted">{String(row[c.subKey] ?? "")}</div>
                      </div>
                    ) : cell(row, c)}
                  </td>
                ))}
                {actions && actions.length > 0 && (
                  <td className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-1">
                      {actions.map((a) => (
                        <button key={a.label} className="btn btn-sm" onClick={() => a.onClick(row)}>{a.label}</button>
                      ))}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {view.length === 0 && <EmptyState icon={Search} title={emptyTitle} desc={emptyDesc} />}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5">
        <span className="text-[0.68rem] text-muted">{footNote ?? `Trang ${safePage + 1} / ${pages}`}</span>
        <div className="flex items-center gap-1.5">
          <button className="btn btn-sm btn-icon" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} aria-label="Trang trước"><ChevronLeft size={14} /></button>
          {Array.from({ length: Math.min(pages, 5) }, (_, i) => {
            const start = Math.max(0, Math.min(safePage - 2, pages - 5));
            const p = start + i;
            return (
              <button key={p} className={cn("btn btn-sm btn-icon tabular", p === safePage && "btn-primary")} onClick={() => setPage(p)}>
                {p + 1}
              </button>
            );
          })}
          <button className="btn btn-sm btn-icon" disabled={safePage >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} aria-label="Trang sau"><ChevronRight size={14} /></button>
        </div>
      </div>
    </div>
  );
}
