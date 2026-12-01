import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Ban, Check, CheckCircle2, Clock, Copy, KeyRound, Loader2, Lock, MailPlus, RotateCcw, Search,
  ShieldAlert, ShieldCheck, SlidersHorizontal, Smartphone, UserCog, UserPlus, Users, ScrollText, Info,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import { Avatar, Card, CardHeader, EmptyState, KpiCard, Modal, StatusBadge, Tabs, ToneChip } from "../components/ui";
import PermissionEditor from "../components/PermissionEditor";
import { useApp } from "../store/AppStore";
import { useAuth } from "../store/AuthStore";
import { clearAllAuthStorage } from "../lib/auth";
import {
  PERMISSION_GROUPS, PERMISSION_LABELS, ROLE_DEFS, defaultGrantsForRole, roleDef,
  type RoleName,
} from "../lib/rbac";
import { permissionMatrix } from "../data/permissions";
import { modules } from "../data/modules";
import { actionLabel, cn, resultLabel, timeAgo } from "../lib/utils";
import type { Grants, User } from "../lib/types";

type Tab = "accounts" | "roles" | "audit";
type AuditFilter = "all" | "denied" | "iam" | "session";
type EditorState =
  | { mode: "user"; user: User; initial: Grants }
  | { mode: "role"; role: string; initial: Grants }
  | { mode: "new"; role: string; initial: Grants };

const roleOptions = ROLE_DEFS.map((r) => r.name);

export default function IAM() {
  const { state, dispatch, addToast, currentUser, can, requirePermission } = useApp();
  const { issueTemporaryPassword, totpStatus, adminResetTotp } = useAuth();
  const manage = can("iam.manage");

  const [tab, setTab] = useState<Tab>("accounts");
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [auditFilter, setAuditFilter] = useState<AuditFilter>("all");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [tempCred, setTempCred] = useState<{ user: User; password: string } | null>(null);
  const [credBusy, setCredBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState<{ name: string; email: string; role: RoleName; scope: string; mfa: boolean; grants?: Grants }>({
    name: "", email: "", role: "Nhân viên hội thoại", scope: roleDef("Nhân viên hội thoại").scope, mfa: true,
  });

  const active = state.users.filter((u) => u.status === "ACTIVE");
  const invited = state.users.filter((u) => u.status === "INVITED");
  const enrolledCount = state.users.filter((u) => totpStatus(u.id).enrolled).length;
  const mfaPct = Math.round((enrolledCount / Math.max(1, state.users.length)) * 100);
  const requiredCount = state.users.filter((u) => u.mfa).length;
  const sensitiveRoles = ROLE_DEFS.filter((r) => r.sensitive).length;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return state.users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!needle) return true;
      return `${u.name} ${u.email} ${u.role} ${u.scope} ${u.branch}`.toLowerCase().includes(needle);
    });
  }, [state.users, q, roleFilter]);

  const audits = useMemo(() => {
    const list = [...state.audits];
    if (auditFilter === "denied") return list.filter((a) => a.result === "DENIED");
    if (auditFilter === "iam") return list.filter((a) => a.action.startsWith("iam."));
    if (auditFilter === "session") return list.filter((a) => a.action.startsWith("session."));
    return list;
  }, [state.audits, auditFilter]);

  const changeRole = (u: User, role: RoleName) => {
    if (u.role === role) return;
    if (!requirePermission("iam.manage", `Đổi vai trò ${u.email}`)) return;
    dispatch({ type: "UPDATE_USER", id: u.id, patch: { role, scope: roleDef(role).scope } });
  };

  const toggleMfa = (u: User) => {
    if (!requirePermission("iam.manage", `Đổi MFA ${u.email}`)) return;
    dispatch({ type: "SET_USER_MFA", id: u.id, mfa: !u.mfa });
  };

  const resetTotp = async (u: User) => {
    if (!requirePermission("iam.manage", `Đặt lại 2FA ${u.email}`)) return;
    setCredBusy(u.id);
    const result = await adminResetTotp(u.id);
    setCredBusy(null);
    if (!result.ok) {
      addToast({ title: "Không đặt lại được 2FA", body: result.error ?? "Thử lại sau.", severity: "P2", route: "/iam" });
      return;
    }
    addToast({
      title: "Đã đặt lại 2FA",
      body: `${u.name} sẽ đăng ký lại thiết bị xác thực ở lần đăng nhập tới.`,
      severity: "P3",
      route: "/iam",
    });
  };

  const setStatus = (u: User, status: User["status"]) => {
    if (!requirePermission("iam.manage", `${status} ${u.email}`)) return;
    if (status === "ACTIVE" && !u.mfa) {
      addToast({ title: "Chưa thể kích hoạt", body: `${u.name} chưa bật MFA. Bật MFA trước khi kích hoạt tài khoản.`, severity: "P2", route: "/iam" });
      return;
    }
    dispatch({ type: "UPDATE_USER", id: u.id, patch: { status, lastLogin: status === "ACTIVE" ? new Date().toISOString() : u.lastLogin } });
  };

  const issueTempPassword = async (u: User) => {
    if (!requirePermission("iam.manage", `Cấp mật khẩu tạm ${u.email}`)) return;
    if (u.id === currentUser.id) {
      addToast({
        title: "Dùng “Đổi mật khẩu” trong menu tài khoản",
        body: "Không cấp mật khẩu tạm cho chính mình. Mở menu tài khoản ở góc phải để đổi mật khẩu đang dùng.",
        severity: "P2",
        route: "/iam",
      });
      return;
    }
    setCredBusy(u.id);
    const result = await issueTemporaryPassword(u.id);
    setCredBusy(null);
    if (!result.ok || !result.password) {
      addToast({ title: "Không cấp được mật khẩu", body: result.error ?? "Thử lại sau.", severity: "P2", route: "/iam" });
      return;
    }
    setCopied(false);
    setTempCred({ user: u, password: result.password });
  };

  const createAccount = () => {
    if (!requirePermission("iam.manage", "Cấp tài khoản mới")) return;
    if (form.name.trim().length < 2) {
      addToast({ title: "Thiếu họ tên", body: "Nhập họ tên nhân sự trước khi cấp tài khoản.", severity: "P2", route: "/iam" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      addToast({ title: "Email không hợp lệ", body: "Dùng email công ty, ví dụ ten.nhanvien@umbomilk.vn.", severity: "P2", route: "/iam" });
      return;
    }
    if (state.users.some((u) => u.email.toLowerCase() === form.email.trim().toLowerCase())) {
      addToast({ title: "Email đã tồn tại", body: "Mỗi tài khoản phải có email riêng; không dùng chung tài khoản.", severity: "P2", route: "/iam" });
      return;
    }
    if (roleDef(form.role).sensitive && !form.mfa) {
      addToast({ title: "Bắt buộc MFA", body: `Vai trò “${form.role}” là nhạy cảm. Bật MFA trước khi cấp tài khoản.`, severity: "P2", route: "/iam" });
      return;
    }
    let n = state.users.length + 1;
    while (state.users.some((u) => u.id === `U-${String(n).padStart(3, "0")}`)) n += 1;
    const user: User = {
      id: `U-${String(n).padStart(3, "0")}`,
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      role: form.role,
      branch: roleDef(form.role).scope,
      mfa: form.mfa,
      status: "INVITED",
      lastLogin: "—",
      scope: form.scope.trim() || roleDef(form.role).scope,
      grants: form.grants,
    };
    dispatch({ type: "CREATE_USER", user });
    setCreateOpen(false);
    setForm({ name: "", email: "", role: "Nhân viên hội thoại", scope: roleDef("Nhân viên hội thoại").scope, mfa: true });
  };

  const openNewGrants = () => {
    if (!requirePermission("iam.manage", "Phân quyền khi cấp tài khoản")) return;
    setCreateOpen(false);
    setEditor({ mode: "new", role: form.role, initial: form.grants ?? defaultGrantsForRole(form.role) });
  };

  const openUserGrants = (u: User) => {
    if (!requirePermission("iam.manage", `Phân quyền ${u.email}`)) return;
    if (u.id === currentUser.id) {
      dispatch({ type: "PERMISSION_DENIED", permission: "iam.manage", object: `Tự sửa quyền ${u.email}` });
      addToast({ title: "Không thể tự sửa quyền", body: "Không ai được tự thêm/bớt quyền của chính mình. Nhờ Quản trị hệ thống khác thực hiện.", severity: "P2", route: "/iam" });
      return;
    }
    const base = state.roleGrants[u.role] ?? defaultGrantsForRole(u.role);
    setEditor({ mode: "user", user: u, initial: u.grants ?? base });
  };

  const openRoleGrants = (name: RoleName) => {
    if (!requirePermission("iam.manage", `Sửa quyền vai trò ${name}`)) return;
    if (name === currentUser.role) {
      dispatch({ type: "PERMISSION_DENIED", permission: "iam.manage", object: `Tự sửa quyền vai trò ${name}` });
      addToast({ title: "Không thể tự sửa vai trò đang dùng", body: "Nhờ một Quản trị hệ thống khác chỉnh quyền cho vai trò của bạn để tránh tự khóa quyền.", severity: "P2", route: "/iam" });
      return;
    }
    setEditor({ mode: "role", role: name, initial: state.roleGrants[name] ?? defaultGrantsForRole(name) });
  };

  const saveGrants = (grants: Grants) => {
    if (!editor) return;
    if (editor.mode === "user") dispatch({ type: "UPDATE_USER", id: editor.user.id, patch: { grants } });
    else if (editor.mode === "role") dispatch({ type: "SET_ROLE_GRANTS", role: editor.role, grants });
    else {
      setForm((f) => ({ ...f, grants }));
      setCreateOpen(true);
    }
    setEditor(null);
  };

  const resetGrants = () => {
    if (!editor) return;
    if (editor.mode === "user") dispatch({ type: "UPDATE_USER", id: editor.user.id, patch: { grants: undefined } });
    else if (editor.mode === "role") dispatch({ type: "SET_ROLE_GRANTS", role: editor.role, grants: defaultGrantsForRole(editor.role) });
    else {
      setForm((f) => ({ ...f, grants: undefined }));
      setCreateOpen(true);
    }
    setEditor(null);
  };

  return (
    <div>
      <PageHeader
        code="M10"
        title="Quản trị danh tính · Tài khoản"
        description="Cấp tài khoản, gán vai trò và kiểm soát quyền theo phạm vi dòng. Mỗi vai trò chỉ thấy phân hệ và thao tác được cấp; hành động thiếu quyền bị chặn và ghi vào nhật ký kiểm toán."
        badges={
          <>
            <ToneChip label={`${currentUser.role}`} tone={roleDef(currentUser.role).sensitive ? "warn" : "brand"} dot />
            <ToneChip
              label={totpStatus(currentUser.id).enrolled ? "2FA đã đăng ký" : currentUser.mfa ? "2FA (demo)" : "2FA tắt"}
              tone={totpStatus(currentUser.id).enrolled ? "ok" : currentUser.mfa ? "warn" : "danger"}
            />
            <ToneChip label="Quyền tối thiểu" tone="info" />
          </>
        }
        actions={
          <>
            <Link to="/approvals" className="btn btn-sm"><ShieldCheck size={13} /> Hồ sơ chờ duyệt</Link>
            {manage && (
              <button
                className="btn btn-sm"
                title="Xoá tài khoản tự cấp và quyền tuỳ chỉnh, quay về tài khoản quản trị gốc"
                onClick={() => {
                  if (!window.confirm("Khôi phục tài khoản quản trị gốc? Tài khoản tự cấp, quyền tuỳ chỉnh và mật khẩu đã đổi sẽ bị xoá.")) return;
                  localStorage.removeItem("umbo-users-v2");
                  localStorage.removeItem("umbo-role-grants-v1");
                  localStorage.removeItem("umbo-user");
                  clearAllAuthStorage();
                  window.location.href = "/iam";
                }}
              >
                <RotateCcw size={13} /> Khôi phục gốc
              </button>
            )}
            <button
              className={cn("btn btn-sm btn-primary", !manage && "opacity-60")}
              onClick={() => manage ? setCreateOpen(true) : requirePermission("iam.manage", "Cấp tài khoản mới")}
            >
              <UserPlus size={13} /> Cấp tài khoản
            </button>
          </>
        }
      />

      {!manage && (
        <div className="mb-3 flex flex-wrap items-start gap-2.5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-[0.72rem] leading-relaxed text-warn">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          <p className="min-w-[220px] flex-1">
            Bạn đang xem ở chế độ chỉ đọc vì vai trò <strong>{currentUser.role}</strong> không có quyền <strong>“{PERMISSION_LABELS["iam.manage"]}”</strong>.
            Các nút cấp tài khoản, đổi vai trò, bật/tắt MFA và khóa tài khoản sẽ bị từ chối và ghi nhật ký.
          </p>
          {state.users.some((u) => u.role === "Quản trị hệ thống" && u.status === "ACTIVE" && u.mfa) && (
            <button
              className="btn btn-sm shrink-0"
              onClick={() => {
                const admin = state.users.find((u) => u.role === "Quản trị hệ thống" && u.status === "ACTIVE" && u.mfa);
                if (admin) dispatch({ type: "SET_CURRENT_USER", id: admin.id });
              }}
            >
              <ShieldCheck size={12} /> Dùng thử với Quản trị hệ thống
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard index={0} label="Tài khoản" value={String(state.users.length)} sub={`${active.length} hoạt động · ${invited.length} lời mời`} icon={Users} tone="brand" />
        <KpiCard index={1} label="2FA đã đăng ký" value={`${mfaPct}%`} sub={`${enrolledCount}/${state.users.length} TOTP · ${requiredCount} bắt buộc`} icon={KeyRound} tone={mfaPct === 100 ? "ok" : "warn"} />
        <KpiCard index={2} label="Vai trò nhạy cảm" value={String(sensitiveRoles)} sub={`${ROLE_DEFS.length} vai trò đã cấu hình`} icon={UserCog} tone="violet" />
        <KpiCard index={3} label="Từ chối 24h" value={String(state.audits.filter((a) => a.result === "DENIED").length)} sub="đã ghi nhật ký kiểm toán" icon={Lock} tone="danger" />
      </div>

      <div className="mt-3">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: "accounts", label: "Tài khoản", count: state.users.length },
          { id: "roles", label: "Vai trò & quyền", count: ROLE_DEFS.length },
          { id: "audit", label: "Phiên & kiểm toán", count: state.audits.length },
        ]} />
      </div>

      {tab === "accounts" && (
        <div className="mt-3 space-y-3">
          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
              <div className="relative min-w-[180px] flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm theo tên, email, vai trò, phạm vi…"
                  className="h-8 w-full rounded-lg border border-line bg-surface-2 pl-8 pr-2.5 text-[0.72rem] text-ink outline-none placeholder:text-muted focus:border-brand"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-8 rounded-lg border border-line bg-surface-2 px-2 text-[0.7rem] text-ink-2 outline-none focus:border-brand"
              >
                <option value="all">Tất cả vai trò</option>
                {roleOptions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <span className="text-[0.66rem] text-muted">{filtered.length}/{state.users.length} tài khoản</span>
            </div>

            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Nhân sự</th>
                    <th>Vai trò</th>
                    <th>Phạm vi</th>
                    <th>MFA</th>
                    <th>Đăng nhập</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((u) => {
                    const self = u.id === currentUser.id;
                    return (
                      <tr key={u.id} className={cn(self && "bg-brand-soft/30")}>
                        <td>
                          <div className="flex items-center gap-2">
                            <Avatar name={u.name} size={26} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[0.72rem] font-semibold text-ink">{u.name}</span>
                                {self && <ToneChip label="Bạn" tone="brand" />}
                                {u.grants && <ToneChip label="Quyền riêng" tone="warn" />}
                              </div>
                              <div className="truncate text-[0.62rem] text-muted">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <select
                            value={u.role}
                            onChange={(e) => changeRole(u, e.target.value as RoleName)}
                            className={cn(
                              "h-7 max-w-[168px] rounded-md border border-line bg-surface px-1.5 text-[0.66rem] text-ink-2 outline-none focus:border-brand",
                              self && "border-dashed",
                            )}
                            title={self ? "Không thể tự đổi vai trò của mình — thao tác sẽ bị từ chối và ghi kiểm toán" : manage ? "Đổi vai trò" : "Cần quyền cấp tài khoản — thao tác sẽ bị từ chối"}
                          >
                            {roleOptions.map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </td>
                        <td className="text-[0.66rem] text-muted">{u.scope}</td>
                        <td>
                          <div className="flex flex-col items-start gap-1">
                            <button
                              onClick={() => toggleMfa(u)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.62rem] font-semibold",
                                u.mfa ? "border-ok/30 bg-ok-soft text-ok" : "border-danger/30 bg-danger-soft text-danger",
                                !manage && "cursor-not-allowed",
                              )}
                              title={manage ? "Bật/tắt yêu cầu 2FA khi đăng nhập" : "Cần quyền cấp tài khoản"}
                            >
                              <KeyRound size={10} /> {u.mfa ? "Bắt buộc" : "Tắt"}
                            </button>
                            {u.mfa && (
                              totpStatus(u.id).enrolled ? (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[0.58rem] font-semibold text-ok">
                                  <ShieldCheck size={9} /> TOTP đã đăng ký
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[0.58rem] font-medium text-warn" title="Chưa đăng ký ứng dụng xác thực — đang dùng mã demo">
                                  <Smartphone size={9} /> Chưa đăng ký
                                </span>
                              )
                            )}
                          </div>
                        </td>
                        <td className="text-[0.64rem] text-muted">{u.lastLogin === "—" ? "—" : timeAgo(u.lastLogin)}</td>
                        <td><StatusBadge value={u.status} /></td>
                        <td>
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            <button
                              className="btn btn-sm btn-ghost"
                              onClick={() => openUserGrants(u)}
                              title={self ? "Không thể tự sửa quyền của mình" : "Tick chọn phân hệ và chức năng con cho tài khoản này"}
                            >
                              <SlidersHorizontal size={11} /> Phân quyền
                            </button>
                            <button
                              className="btn btn-sm btn-ghost"
                              disabled={credBusy === u.id}
                              onClick={() => void issueTempPassword(u)}
                              title={self ? "Đổi mật khẩu của bạn trong menu tài khoản" : "Cấp mật khẩu tạm; bắt buộc đổi ở lần đăng nhập kế tiếp"}
                            >
                              {credBusy === u.id ? <Loader2 size={11} className="animate-spin" /> : <KeyRound size={11} />} Mật khẩu
                            </button>
                            {totpStatus(u.id).enrolled && (
                              <button
                                className="btn btn-sm btn-ghost"
                                disabled={credBusy === u.id}
                                onClick={() => void resetTotp(u)}
                                title="Xóa thiết bị 2FA đã đăng ký để người dùng đăng ký lại"
                              >
                                <ShieldCheck size={11} /> Reset 2FA
                              </button>
                            )}
                            {u.status === "ACTIVE" && !self && (
                              <button className="btn btn-sm btn-ghost text-danger" onClick={() => setStatus(u, "SUSPENDED")}>
                                <Ban size={11} /> Khóa
                              </button>
                            )}
                            {u.status === "INVITED" && (
                              <button className="btn btn-sm btn-ghost" onClick={() => setStatus(u, "ACTIVE")}>
                                <CheckCircle2 size={11} /> Kích hoạt
                              </button>
                            )}
                            {u.status === "SUSPENDED" && (
                              <button className="btn btn-sm btn-ghost" onClick={() => setStatus(u, "ACTIVE")}>
                                <CheckCircle2 size={11} /> Mở khóa
                              </button>
                            )}
                            {u.status !== "ACTIVE" && (
                              <button
                                className="btn btn-sm btn-ghost"
                                onClick={() => addToast({ title: "Đã gửi lại lời mời", body: `${u.email} nhận lời mời mới. Lời mời cũ hết hiệu lực.`, severity: "P3", route: "/iam" })}
                              >
                                <MailPlus size={11} /> Lời mời
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr><td colSpan={7}><EmptyState icon={Users} title="Không có tài khoản phù hợp" desc="Thử xóa từ khóa hoặc chọn vai trò khác." /></td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-4 py-2 text-[0.62rem] text-muted">
              Không tự nâng quyền, không tự khóa chính mình. Vai trò Quản trị hệ thống cuối cùng không thể bị hạ quyền.
            </div>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader title="Phiên đang mở" subtitle="8 giờ · nhàn rỗi 30 phút · kiểm tra lại ở máy chủ" icon={Clock} />
              <div className="divide-y divide-line">
                {active.slice(0, 6).map((u) => (
                  <div key={u.id} className="flex items-center gap-2.5 px-4 py-2.5">
                    <Avatar name={u.name} size={24} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.7rem] font-medium text-ink">{u.name}</p>
                      <p className="text-[0.62rem] text-muted">{u.role} · {u.scope}</p>
                    </div>
                    <ToneChip label={u.mfa ? "MFA" : "Thiếu MFA"} tone={u.mfa ? "ok" : "danger"} />
                    <span className="text-[0.6rem] text-muted">{u.lastLogin === "—" ? "—" : timeAgo(u.lastLogin)}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Nguyên tắc cấp quyền" subtitle="Kiểm soát trước khi mở quyền" icon={ShieldCheck} />
              <ul className="space-y-2 px-4 pb-4 text-[0.68rem] leading-relaxed text-ink-2">
                {[
                  "Quyền tối thiểu: chỉ cấp quyền cần cho công việc, có thời hạn nếu nhạy cảm.",
                  "Tách người tạo – người duyệt: không tự duyệt hồ sơ do mình tạo.",
                  "MFA bắt buộc trước khi kích hoạt vai trò nhạy cảm.",
                  "Phạm vi dòng theo thương hiệu, chi nhánh, bộ phận và chức vụ.",
                  "Thu hồi mã truy cập và phiên ngay khi nhân sự nghỉ việc; giữ kiểm toán.",
                ].map((x) => (
                  <li key={x} className="flex gap-2"><ShieldCheck size={12} className="mt-0.5 shrink-0 text-ok" /> {x}</li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === "roles" && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 lg:grid-cols-2">
            {ROLE_DEFS.map((r, idx) => {
              const count = state.users.filter((u) => u.role === r.name).length;
              const isCurrent = r.name === currentUser.role;
              const grants = state.roleGrants[r.name] ?? defaultGrantsForRole(r.name);
              const hasOverride = !!state.roleGrants[r.name];
              return (
                <motion.div key={r.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(0.2, idx * 0.03) }}>
                  <Card className={cn("h-full", isCurrent && "border-brand/40")}>
                    <div className="flex items-start gap-2 border-b border-line px-4 py-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-3 text-ink-2"><UserCog size={15} /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[0.8rem] font-semibold text-ink">{r.name}</p>
                          {isCurrent && <ToneChip label="Đang dùng" tone="brand" />}
                          {r.sensitive && <ToneChip label="Nhạy cảm" tone="danger" />}
                          {r.maxApprovalLevel && <ToneChip label={`Duyệt tối đa ${r.maxApprovalLevel}`} tone="warn" />}
                          {hasOverride && <ToneChip label="Đã tuỳ chỉnh" tone="warn" />}
                        </div>
                        <p className="mt-0.5 text-[0.64rem] text-muted">{r.note}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-display text-base font-semibold tabular text-ink">{count}</p>
                        <p className="text-[0.58rem] text-muted">tài khoản</p>
                      </div>
                    </div>
                    <div className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[0.62rem] text-muted">
                        <span>Phạm vi: <strong className="text-ink-2">{r.scope}</strong></span>
                        <span>·</span>
                        <span>{grants.modules.length} phân hệ</span>
                        <span>·</span>
                        <span>{grants.permissions.length} quyền thao tác</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {grants.permissions.length === 0 && <ToneChip label="Chỉ đọc" tone="slate" />}
                        {grants.permissions.map((p) => <ToneChip key={p} label={PERMISSION_LABELS[p]} tone="slate" />)}
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5 border-t border-line pt-2">
                        <button className="btn btn-sm btn-ghost" onClick={() => openRoleGrants(r.name)}>
                          <SlidersHorizontal size={11} /> Phân quyền
                        </button>
                        {hasOverride && (
                          <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: "SET_ROLE_GRANTS", role: r.name, grants: defaultGrantsForRole(r.name) })}>
                            Khôi phục mặc định
                          </button>
                        )}
                        <span className="ml-auto text-[0.58rem] text-muted">Tick chọn chức năng lớn và chức năng con</span>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          <Card>
            <CardHeader title="Ma trận quyền nghiệp vụ" subtitle="Ma trận tham chiếu khi tick chọn · ai được xem · tạo · sửa · duyệt · xuất" icon={Lock} right={<ToneChip label="Người tạo – người duyệt" tone="ok" />} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Tài nguyên</th><th>Xem</th><th>Tạo</th><th>Sửa</th><th>Duyệt</th><th>Xuất</th></tr></thead>
                <tbody>
                  {permissionMatrix.map((row) => (
                    <tr key={row.resource}>
                      <td className="text-[0.72rem] font-medium text-ink">{row.resource}</td>
                      <td className="text-[0.64rem] text-muted">{row.view}</td>
                      <td className="text-[0.64rem] text-muted">{row.create}</td>
                      <td className="text-[0.64rem] text-muted">{row.update}</td>
                      <td className="text-[0.64rem] text-ink-2">{row.approve}</td>
                      <td className="text-[0.64rem] text-muted">{row.export}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title="Quyền thao tác theo nhóm" subtitle="Dùng để kiểm tra trước khi cấp" icon={Info} />
            <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_GROUPS.map((g) => (
                <div key={g.group} className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                  <p className="text-[0.66rem] font-semibold text-ink">{g.group}</p>
                  <ul className="mt-1 space-y-0.5">
                    {g.permissions.map((p) => <li key={p} className="text-[0.62rem] text-muted">• {PERMISSION_LABELS[p]}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "audit" && (
        <div className="mt-3">
          <Card>
            <CardHeader
              title="Nhật ký phiên & kiểm toán"
              subtitle="Bao gồm cả lần bị từ chối do thiếu quyền"
              icon={ScrollText}
              right={
                <select
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value as AuditFilter)}
                  className="h-7 rounded-md border border-line bg-surface px-2 text-[0.66rem] text-ink-2 outline-none"
                >
                  <option value="all">Tất cả</option>
                  <option value="denied">Bị từ chối</option>
                  <option value="iam">Tài khoản</option>
                  <option value="session">Phiên đăng nhập</option>
                </select>
              }
            />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>Kết quả</th><th>IP</th></tr></thead>
                <tbody>
                  {audits.slice(0, 30).map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap text-[0.64rem] text-muted">{timeAgo(a.at)}</td>
                      <td className="text-[0.7rem] text-ink-2">{a.actor}</td>
                      <td className="text-[0.66rem] text-ink-2">{actionLabel(a.action)}</td>
                      <td className="max-w-[260px] truncate text-[0.64rem] text-muted">{a.object}</td>
                      <td>
                        <span className={cn("text-[0.64rem] font-semibold", a.result === "DENIED" ? "text-danger" : "text-ok")}>{resultLabel(a.result)}</span>
                      </td>
                      <td className="text-[0.62rem] text-muted">{a.ip}</td>
                    </tr>
                  ))}
                  {audits.length === 0 && <tr><td colSpan={6}><EmptyState icon={ScrollText} title="Chưa có bản ghi" desc="Thử đổi bộ lọc hoặc thực hiện một thao tác." /></td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Cấp tài khoản mới"
        subtitle="Tài khoản mới ở trạng thái Đã mời; cần bật MFA trước khi kích hoạt"
        footer={
          <>
            <button className="btn" onClick={() => setCreateOpen(false)}>Hủy</button>
            <button className="btn btn-primary" onClick={createAccount}><UserPlus size={13} /> Cấp tài khoản</button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-[0.68rem] font-semibold text-ink-2">Họ tên</label>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ví dụ: Nguyễn Minh Anh"
              className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-2 px-3 text-[0.76rem] text-ink outline-none placeholder:text-muted focus:border-brand"
            />
          </div>
          <div>
            <label className="text-[0.68rem] font-semibold text-ink-2">Email công ty</label>
            <input
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="ten.nhanvien@umbomilk.vn"
              className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-2 px-3 text-[0.76rem] text-ink outline-none placeholder:text-muted focus:border-brand"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[0.68rem] font-semibold text-ink-2">Vai trò</label>
              <select
                value={form.role}
                onChange={(e) => {
                  const role = e.target.value as RoleName;
                  setForm((f) => ({ ...f, role, scope: roleDef(role).scope }));
                }}
                className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-2 px-2 text-[0.74rem] text-ink outline-none focus:border-brand"
              >
                {roleOptions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[0.68rem] font-semibold text-ink-2">Phạm vi dòng</label>
              <input
                value={form.scope}
                onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value }))}
                className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-2 px-3 text-[0.76rem] text-ink outline-none focus:border-brand"
              />
            </div>
          </div>
          <label className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
            <input type="checkbox" checked={form.mfa} onChange={(e) => setForm((f) => ({ ...f, mfa: e.target.checked }))} className="mt-0.5 accent-[var(--brand)]" />
            <span className="text-[0.68rem] leading-relaxed text-ink-2">
              Yêu cầu MFA trước khi kích hoạt. {roleDef(form.role).sensitive && <strong className="text-warn">Vai trò này là nhạy cảm — bắt buộc MFA.</strong>}
            </span>
          </label>
          <div className="rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.64rem] leading-relaxed text-info">
            Vai trò <strong>{form.role}</strong> được xem {roleDef(form.role).modules === "*" ? `toàn bộ ${modules.length} phân hệ` : `${roleDef(form.role).modules.length} phân hệ`} và có {roleDef(form.role).permissions.length} quyền thao tác.
            Quyền nhạy cảm cần người duyệt thứ hai.
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
            <div className="min-w-[180px] flex-1">
              <p className="text-[0.68rem] font-semibold text-ink-2">Quyền chi tiết khi cấp</p>
              <p className="mt-0.5 text-[0.62rem] text-muted">
                {form.grants
                  ? `Tuỳ chỉnh: ${form.grants.modules.length} phân hệ · ${form.grants.permissions.length} quyền thao tác.`
                  : "Đang dùng quyền mặc định của vai trò. Có thể tick chọn từng chức năng lớn và chức năng con."}
              </p>
            </div>
            <button className="btn btn-sm" onClick={openNewGrants}><SlidersHorizontal size={12} /> Tick chọn quyền</button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!tempCred}
        onClose={() => setTempCred(null)}
        title="Mật khẩu tạm đã được cấp"
        subtitle={tempCred ? `${tempCred.user.name} · ${tempCred.user.email}` : ""}
        footer={
          <>
            <button className="btn" onClick={() => setTempCred(null)}>Đóng</button>
            <button
              className="btn btn-primary"
              onClick={() => {
                if (!tempCred) return;
                const value = tempCred.password;
                const fallback = () => {
                  try {
                    const area = document.createElement("textarea");
                    area.value = value;
                    area.style.position = "fixed";
                    area.style.opacity = "0";
                    document.body.appendChild(area);
                    area.select();
                    document.execCommand("copy");
                    document.body.removeChild(area);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                };
                if (navigator.clipboard?.writeText) {
                  navigator.clipboard.writeText(value).then(() => setCopied(true)).catch(fallback);
                } else {
                  fallback();
                }
              }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Đã sao chép" : "Sao chép mật khẩu"}
            </button>
          </>
        }
      >
        {tempCred && (
          <div className="space-y-3">
            <div className="rounded-xl border border-brand/25 bg-brand-soft/60 px-4 py-3 text-center">
              <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-brand-deep">Mật khẩu tạm · chỉ hiển thị một lần</p>
              <p className="mt-1.5 font-mono text-lg font-bold tracking-[0.15em] text-ink">{tempCred.password}</p>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-[0.68rem] leading-relaxed text-warn">
              <ShieldAlert size={13} className="mt-0.5 shrink-0" />
              <p>
                Gửi mật khẩu cho <strong>{tempCred.user.name}</strong> qua kênh nội bộ. Ở lần đăng nhập kế tiếp,
                hệ thống bắt buộc đổi sang mật khẩu riêng trước khi vào làm việc.
              </p>
            </div>
            {tempCred.user.status === "INVITED" && (
              <div className="flex items-start gap-2 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-[0.68rem] leading-relaxed text-info">
                <Info size={13} className="mt-0.5 shrink-0" />
                <p>Tài khoản đang ở trạng thái “Đã mời”. Sau khi giao mật khẩu, bật MFA và bấm “Kích hoạt” để mở đăng nhập.</p>
              </div>
            )}
            <p className="text-[0.64rem] leading-relaxed text-muted">
              Mật khẩu được băm PBKDF2-SHA256 trước khi lưu, không thể xem lại. Nếu thất lạc, cấp lại mật khẩu tạm mới.
            </p>
          </div>
        )}
      </Modal>

      {editor && (
        <PermissionEditor
          title={editor.mode === "user" ? "Phân quyền cho tài khoản" : editor.mode === "role" ? "Phân quyền cho vai trò" : "Phân quyền khi cấp tài khoản"}
          subtitle={
            editor.mode === "user"
              ? `${editor.user.name} · ${editor.user.email}`
              : `${editor.role} · tick chức năng lớn rồi tick chức năng con`
          }
          roleName={editor.mode === "user" ? editor.user.role : editor.role}
          initial={editor.initial}
          onClose={() => setEditor(null)}
          onSave={saveGrants}
          onReset={resetGrants}
          resetLabel={editor.mode === "user" ? "Bỏ quyền riêng" : "Khôi phục mặc định vai trò"}
        />
      )}
    </div>
  );
}
