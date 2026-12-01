import { useMemo, useState } from "react";
import { CheckCheck, Info, RotateCcw, ShieldCheck, X } from "lucide-react";
import { Modal } from "./ui";
import { groups, modules } from "../data/modules";
import { MODULE_ACTIONS, PERMISSION_LABELS, type Permission } from "../lib/rbac";
import type { Grants } from "../lib/types";
import { cn } from "../lib/utils";

interface Props {
  title: string;
  subtitle: string;
  roleName: string;
  initial: Grants;
  onClose: () => void;
  onSave: (grants: Grants) => void;
  onReset: () => void;
  resetLabel: string;
}

/**
 * Ma trận tick chọn: chức năng lớn (phân hệ) → chức năng nhỏ (quyền thao tác).
 * Tick phân hệ = được xem; tick chức năng con = được thao tác.
 */
export default function PermissionEditor({ title, subtitle, roleName, initial, onClose, onSave, onReset, resetLabel }: Props) {
  const [selectedModules, setSelectedModules] = useState<string[]>(initial.modules);
  const [selectedPermissions, setSelectedPermissions] = useState<Permission[]>(initial.permissions);

  const allPermissions = useMemo(
    () => modules.flatMap((m) => (MODULE_ACTIONS[m.code] ?? []).map((a) => a.permission)),
    [],
  );

  const toggleModule = (code: string) => {
    const on = selectedModules.includes(code);
    if (on) {
      const actions = (MODULE_ACTIONS[code] ?? []).map((a) => a.permission);
      setSelectedModules((prev) => prev.filter((c) => c !== code));
      setSelectedPermissions((prev) => prev.filter((p) => !actions.includes(p)));
    } else {
      setSelectedModules((prev) => [...prev, code]);
    }
  };

  const togglePermission = (permission: Permission, code: string) => {
    setSelectedPermissions((prev) => prev.includes(permission) ? prev.filter((p) => p !== permission) : [...prev, permission]);
    setSelectedModules((prev) => prev.includes(code) ? prev : [...prev, code]);
  };

  const selectAll = () => {
    setSelectedModules(modules.map((m) => m.code));
    setSelectedPermissions(allPermissions);
  };

  const clearAll = () => {
    setSelectedModules([]);
    setSelectedPermissions([]);
  };

  const reset = () => {
    setSelectedModules(initial.modules);
    setSelectedPermissions(initial.permissions);
  };

  const save = () => {
    const modulesSet = new Set(selectedModules);
    const permissions = selectedPermissions.filter((p) =>
      modules.some((m) => modulesSet.has(m.code) && (MODULE_ACTIONS[m.code] ?? []).some((a) => a.permission === p)),
    );
    onSave({ modules: modules.filter((m) => modulesSet.has(m.code)).map((m) => m.code), permissions });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      wide
      footer={
        <>
          <button className="btn btn-sm" onClick={onReset}><RotateCcw size={12} /> {resetLabel}</button>
          <button className="btn btn-sm" onClick={reset}><X size={12} /> Hoàn tác thay đổi</button>
          <span className="mr-auto text-[0.62rem] text-muted">
            {selectedModules.length}/{modules.length} phân hệ · {selectedPermissions.length} quyền thao tác
          </span>
          <button className="btn btn-sm" onClick={onClose}>Hủy</button>
          <button className="btn btn-sm btn-primary" onClick={save}><CheckCheck size={13} /> Lưu phân quyền</button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.66rem] leading-relaxed text-info">
          <Info size={13} className="shrink-0" />
          <span className="min-w-[200px] flex-1">
            Vai trò gốc: <strong>{roleName}</strong>. Tick ô phân hệ để cho xem; tick ô chức năng con để cho thao tác.
            Bỏ tick phân hệ sẽ tự bỏ các quyền con bên trong.
          </span>
          <button className="btn btn-sm" onClick={selectAll}>Chọn tất cả</button>
          <button className="btn btn-sm" onClick={clearAll}>Bỏ chọn tất cả</button>
        </div>

        {!selectedPermissions.includes("iam.manage") && (
          <p className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-[0.64rem] leading-relaxed text-warn">
            Lưu ý: cấu hình này không có quyền “{PERMISSION_LABELS["iam.manage"]}”. Người dùng sẽ không mở được trang Tài khoản.
          </p>
        )}

        <div className="space-y-3">
          {groups.map((g) => {
            const items = modules.filter((m) => m.group === g.id);
            if (items.length === 0) return null;
            const groupSelected = items.filter((m) => selectedModules.includes(m.code)).length;
            return (
              <section key={g.id} className="overflow-hidden rounded-xl border border-line">
                <header className="flex items-center gap-2 border-b border-line bg-surface-2 px-3 py-2">
                  <ShieldCheck size={13} className="text-brand" />
                  <p className="text-[0.72rem] font-semibold text-ink">{g.label}</p>
                  <span className="text-[0.6rem] text-muted">{g.desc}</span>
                  <span className="ml-auto text-[0.62rem] tabular text-muted">{groupSelected}/{items.length}</span>
                </header>
                <div className="divide-y divide-line">
                  {items.map((m) => {
                    const actions = MODULE_ACTIONS[m.code] ?? [];
                    const on = selectedModules.includes(m.code);
                    const grantedActions = actions.filter((a) => selectedPermissions.includes(a.permission)).length;
                    return (
                      <div key={m.code} className={cn("px-3 py-2", on ? "bg-surface" : "bg-surface-2/40")}>
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => toggleModule(m.code)}
                            className="h-3.5 w-3.5 accent-[var(--brand)]"
                          />
                          <span className="rounded bg-surface-3 px-1.5 py-px font-mono text-[0.58rem] text-muted">{m.code}</span>
                          <span className="text-[0.72rem] font-medium text-ink">{m.name}</span>
                          <span className="ml-auto text-[0.6rem] text-muted">
                            {actions.length === 0 ? "Chỉ xem" : `${grantedActions}/${actions.length} thao tác`}
                          </span>
                        </label>
                        {actions.length > 0 && (
                          <div className={cn("mt-1.5 grid gap-1 pl-5 sm:grid-cols-2", !on && "opacity-45")}>
                            {actions.map((a) => (
                              <label key={a.permission} className={cn("flex items-center gap-2 text-[0.66rem] text-ink-2", on ? "cursor-pointer" : "cursor-not-allowed")}>
                                <input
                                  type="checkbox"
                                  disabled={!on}
                                  checked={selectedPermissions.includes(a.permission)}
                                  onChange={() => togglePermission(a.permission, m.code)}
                                  className="h-3.5 w-3.5 accent-[var(--brand)]"
                                />
                                {a.label}
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
