import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "./AppStore";
import { roleDef } from "../lib/rbac";
import type { User } from "../lib/types";
import {
  DEFAULT_ADMIN_EMAIL, normalizeEmail, passwordValid, purgeLegacyAuthStorage, readLastEmail, writeLastEmail,
} from "../lib/auth";
import {
  AuthApiError, authApi,
  type ApiPendingMfa, type ApiSession, type ApiTotpStatus,
} from "../lib/authApi";

export interface SignInResult {
  ok: boolean;
  stage?: "mfa" | "session";
  error?: string;
  lockedUntil?: number;
}

export interface TotpStatus {
  enrolled: boolean;
  enabledAt?: number;
  backupRemaining: number;
  backupTotal: number;
}

interface PendingMfa {
  id: string;
  userId: string;
  /** `totp` = đã đăng ký ứng dụng xác thực; `enroll` = bắt buộc đăng ký ở lần đăng nhập đầu. */
  mode: "totp" | "enroll";
  secret?: string;
  backupCodes?: string[];
  expiresAt: number;
}

interface Directory {
  credentials: Record<string, true>;
  totp: Record<string, ApiTotpStatus>;
}

interface AuthContextValue {
  ready: boolean;
  /** Chưa có mật khẩu quản trị gốc: mở màn hình thiết lập lần đầu. */
  needsSetup: boolean;
  bootstrapEmail: string;
  /** Lý do dịch vụ xác thực không dùng được (máy chủ tắt, sai cấu hình…). */
  unavailable: string | null;
  session: ApiSession | null;
  pendingMfa: PendingMfa | null;
  mfaAttempts: number;
  lastEmail: string;
  /** Tăng sau mỗi thay đổi danh bạ/2FA để UI đọc lại trạng thái. */
  version: number;
  completeSetup: (password: string, token: string) => Promise<{ ok: boolean; error?: string }>;
  signIn: (email: string, password: string, remember: boolean) => Promise<SignInResult>;
  verifyMfa: (code: string) => Promise<{ ok: boolean; error?: string }>;
  cancelMfa: () => void;
  signOut: () => void;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  issueTemporaryPassword: (userId: string) => Promise<{ ok: boolean; password?: string; error?: string }>;
  hasCredential: (userId: string) => boolean;
  /** Trạng thái 2FA của một tài khoản (đọc từ danh bạ máy chủ). */
  totpStatus: (userId: string) => TotpStatus;
  /** Bí mật mới cho bước đăng ký; máy chủ giữ bản tạm tới khi xác nhận mã. */
  newTotpSecret: () => Promise<string>;
  enableTotp: (secret: string, code: string) => Promise<{ ok: boolean; error?: string; backupCodes?: string[] }>;
  disableTotp: (password: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  regenerateBackupCodes: (password: string, code: string) => Promise<{ ok: boolean; error?: string; backupCodes?: string[] }>;
  adminResetTotp: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  /** Tải lại danh bạ tài khoản + trạng thái 2FA từ máy chủ. */
  refreshDirectory: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Thao tác không thành công. Thử lại sau.";
}

function toPending(pending: ApiPendingMfa): PendingMfa {
  return {
    id: pending.id,
    userId: pending.userId,
    mode: pending.mode,
    secret: pending.secret,
    backupCodes: pending.backupCodes,
    expiresAt: pending.expiresAt,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = useApp();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<ApiSession | null>(null);
  const [pendingMfa, setPendingMfa] = useState<PendingMfa | null>(null);
  const [mfaAttempts, setMfaAttempts] = useState(0);
  const [lastEmail, setLastEmail] = useState(() => readLastEmail());
  const [needsSetup, setNeedsSetup] = useState(false);
  const [bootstrapEmail, setBootstrapEmail] = useState(DEFAULT_ADMIN_EMAIL);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [directory, setDirectory] = useState<Directory>({ credentials: {}, totp: {} });
  const [version, bumpVersion] = useState(0);
  const bump = useCallback(() => bumpVersion((value) => value + 1), []);
  const booted = useRef(false);
  const hydrated = useRef(false);
  const lastSynced = useRef("");

  const usersRef = useRef(state.users);
  usersRef.current = state.users;
  const sessionRef = useRef<ApiSession | null>(null);
  sessionRef.current = session;

  const userById = useCallback((id: string): User | undefined => usersRef.current.find((user) => user.id === id), []);

  const refreshDirectory = useCallback(async (): Promise<void> => {
    try {
      const data = await authApi.users();
      const users = data.users.length > 0 ? data.users : usersRef.current;
      lastSynced.current = JSON.stringify(users);
      hydrated.current = true;
      setDirectory({ credentials: data.credentials ?? {}, totp: data.totp ?? {} });
      dispatch({
        type: "HYDRATE_USERS",
        users,
        currentUserId: sessionRef.current?.userId,
      });
      bump();
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 401) {
        setSession(null);
        sessionRef.current = null;
      }
      throw error;
    }
  }, [bump, dispatch]);

  /* Khởi động: hỏi máy chủ xem đã thiết lập chưa và phiên cookie còn hạn không. */
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void (async () => {
      purgeLegacyAuthStorage();
      try {
        const boot = await authApi.session();
        setNeedsSetup(boot.setupRequired);
        setBootstrapEmail(boot.bootstrapEmail || DEFAULT_ADMIN_EMAIL);
        if (boot.session) {
          sessionRef.current = boot.session;
          setSession(boot.session);
          // Quản trị đăng nhập: đẩy danh bạ đang có trên máy này lên máy chủ trước
          // (upsert) để không mất tài khoản tạo từ bản cũ, rồi mới tải danh bạ chuẩn.
          if (boot.session.role === "Quản trị hệ thống") {
            try {
              await authApi.syncUsers(usersRef.current);
            } catch {
              /* danh bạ trên máy chủ vẫn dùng được */
            }
          }
          await refreshDirectory();
        }
        setUnavailable(null);
      } catch (error) {
        setUnavailable(errorMessage(error));
      } finally {
        setReady(true);
      }
    })();
  }, [refreshDirectory]);

  const applySession = useCallback((next: ApiSession) => {
    sessionRef.current = next;
    setSession(next);
    setPendingMfa(null);
    setMfaAttempts(0);
    dispatch({ type: "SESSION_LOGIN", id: next.userId });
  }, [dispatch]);

  const completeSetup = useCallback(async (password: string, token: string): Promise<{ ok: boolean; error?: string }> => {
    if (!passwordValid(password)) {
      return { ok: false, error: "Mật khẩu chưa đáp ứng đủ yêu cầu bảo mật." };
    }
    if (!token.trim()) {
      return { ok: false, error: "Nhập mã khởi tạo lấy từ máy chủ." };
    }
    try {
      const result = await authApi.setup(password, token.trim());
      setPendingMfa(toPending(result.pending));
      setMfaAttempts(0);
      setNeedsSetup(false);
      setUnavailable(null);
      const email = bootstrapEmail || DEFAULT_ADMIN_EMAIL;
      writeLastEmail(email);
      setLastEmail(email);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, [bootstrapEmail]);

  const signIn = useCallback(async (email: string, password: string, remember: boolean): Promise<SignInResult> => {
    const normalized = normalizeEmail(email);
    if (!normalized || !password) {
      return { ok: false, error: "Nhập email và mật khẩu để tiếp tục." };
    }
    try {
      const result = await authApi.login(normalized, password, remember);
      setUnavailable(null);
      writeLastEmail(normalized);
      setLastEmail(normalized);
      if (result.stage === "mfa") {
        setPendingMfa(toPending(result.pending));
        setMfaAttempts(0);
        return { ok: true, stage: "mfa" };
      }
      applySession(result.session);
      try {
        await refreshDirectory();
      } catch {
        /* phiên vẫn hợp lệ; danh bạ tải lại khi mở M10 */
      }
      return { ok: true, stage: "session" };
    } catch (error) {
      const lockedUntil = error instanceof AuthApiError ? error.lockedUntil : undefined;
      return { ok: false, error: errorMessage(error), lockedUntil };
    }
  }, [applySession, refreshDirectory]);

  const verifyMfa = useCallback(async (code: string): Promise<{ ok: boolean; error?: string }> => {
    if (!pendingMfa) return { ok: false, error: "Phiên xác thực đã hết hạn. Đăng nhập lại." };
    if (Date.now() > pendingMfa.expiresAt) {
      setPendingMfa(null);
      setMfaAttempts(0);
      return { ok: false, error: "Mã xác thực đã hết hiệu lực. Đăng nhập lại để nhận mã mới." };
    }
    try {
      const result = await authApi.mfa(pendingMfa.id, code);
      applySession(result.session);
      try {
        await refreshDirectory();
      } catch {
        /* bỏ qua */
      }
      return { ok: true };
    } catch (error) {
      if (error instanceof AuthApiError && (error.status === 429 || error.status === 410)) {
        setPendingMfa(null);
        setMfaAttempts(0);
      } else {
        setMfaAttempts((value) => value + 1);
      }
      return { ok: false, error: errorMessage(error) };
    }
  }, [applySession, pendingMfa, refreshDirectory]);

  const cancelMfa = useCallback(() => {
    setPendingMfa(null);
    setMfaAttempts(0);
  }, []);

  const signOut = useCallback(() => {
    void authApi.logout().catch(() => undefined);
    sessionRef.current = null;
    setSession(null);
    setPendingMfa(null);
    setMfaAttempts(0);
    setDirectory({ credentials: {}, totp: {} });
    hydrated.current = false;
    lastSynced.current = "";
    dispatch({ type: "SESSION_LOGOUT", actor: userById(session?.userId ?? "")?.name ?? "Người dùng" });
  }, [dispatch, session?.userId, userById]);

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
    if (!session) return { ok: false, error: "Phiên đăng nhập không hợp lệ." };
    if (!passwordValid(newPassword)) {
      return { ok: false, error: "Mật khẩu mới chưa đáp ứng đủ yêu cầu bảo mật." };
    }
    if (currentPassword === newPassword) {
      return { ok: false, error: "Mật khẩu mới phải khác mật khẩu hiện tại." };
    }
    try {
      const result = await authApi.changePassword(currentPassword, newPassword);
      if (result.session) {
        sessionRef.current = result.session;
        setSession(result.session);
      } else {
        const next = { ...session, mustChange: false };
        sessionRef.current = next;
        setSession(next);
      }
      return { ok: true };
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 401) {
        return { ok: false, error: errorMessage(error) };
      }
      return { ok: false, error: errorMessage(error) };
    }
  }, [session]);

  const issueTemporaryPassword = useCallback(async (userId: string): Promise<{ ok: boolean; password?: string; error?: string }> => {
    try {
      // Bảo đảm máy chủ đã biết tài khoản vừa tạo trước khi cấp mật khẩu tạm.
      try {
        await authApi.syncUsers(usersRef.current);
      } catch {
        /* vẫn thử cấp mật khẩu; lỗi thật sẽ trả về bên dưới */
      }
      const result = await authApi.temporaryPassword(userId);
      try {
        await refreshDirectory();
      } catch {
        /* bỏ qua */
      }
      return { ok: true, password: result.password };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, [refreshDirectory]);

  const hasCredential = useCallback((userId: string): boolean => directory.credentials[userId] === true, [directory]);

  /* ---------------- Xác thực hai lớp theo tài khoản ---------------- */

  const totpStatus = useCallback((userId: string): TotpStatus => {
    const status = directory.totp[userId];
    if (!status || !status.enrolled) return { enrolled: false, backupRemaining: 0, backupTotal: 0 };
    return {
      enrolled: true,
      enabledAt: status.enabledAt,
      backupRemaining: status.backupRemaining,
      backupTotal: status.backupTotal,
    };
    // `version` đổi sau mỗi lần tải lại danh bạ → UI đọc trạng thái mới.
  }, [directory, version]);

  const newTotpSecret = useCallback(async (): Promise<string> => {
    const result = await authApi.totpBegin();
    return result.secret;
  }, []);

  const enableTotp = useCallback(async (secret: string, code: string): Promise<{ ok: boolean; error?: string; backupCodes?: string[] }> => {
    try {
      const result = await authApi.totpEnable(secret, code);
      const user = userById(sessionRef.current?.userId ?? "");
      if (user) dispatch({ type: "SET_USER_MFA", id: user.id, mfa: true, reason: "enable" });
      try {
        await refreshDirectory();
      } catch {
        /* bỏ qua */
      }
      return { ok: true, backupCodes: result.backupCodes };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, [dispatch, refreshDirectory, userById]);

  const disableTotp = useCallback(async (password: string, code: string): Promise<{ ok: boolean; error?: string }> => {
    const user = userById(sessionRef.current?.userId ?? "");
    if (!user) return { ok: false, error: "Tài khoản không còn tồn tại." };
    if (roleDef(user.role).sensitive) {
      return { ok: false, error: `Vai trò “${user.role}” là nhạy cảm nên bắt buộc giữ xác thực hai lớp.` };
    }
    try {
      await authApi.totpDisable(password, code);
      dispatch({ type: "SET_USER_MFA", id: user.id, mfa: false, reason: "disable" });
      try {
        await refreshDirectory();
      } catch {
        /* bỏ qua */
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, [dispatch, refreshDirectory, userById]);

  const regenerateBackupCodes = useCallback(async (password: string, code: string): Promise<{ ok: boolean; error?: string; backupCodes?: string[] }> => {
    try {
      const result = await authApi.totpRegenerate(password, code);
      try {
        await refreshDirectory();
      } catch {
        /* bỏ qua */
      }
      return { ok: true, backupCodes: result.backupCodes };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, [refreshDirectory]);

  const adminResetTotp = useCallback(async (userId: string): Promise<{ ok: boolean; error?: string }> => {
    const user = userById(userId);
    if (!user) return { ok: false, error: "Tài khoản không tồn tại." };
    try {
      try {
        await authApi.syncUsers(usersRef.current);
      } catch {
        /* bỏ qua */
      }
      await authApi.totpReset(userId);
      dispatch({ type: "SET_USER_MFA", id: userId, mfa: user.mfa, reason: "reset" });
      try {
        await refreshDirectory();
      } catch {
        /* bỏ qua */
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, [dispatch, refreshDirectory, userById]);

  /* Đồng bộ danh bạ: quản trị sửa tài khoản ở M10 → đẩy lên máy chủ (upsert). */
  useEffect(() => {
    if (!hydrated.current || !session) return;
    if (session.role !== "Quản trị hệ thống") return;
    const payload = JSON.stringify(state.users);
    if (payload === lastSynced.current) return;
    const timer = window.setTimeout(() => {
      lastSynced.current = payload;
      void authApi.syncUsers(state.users).then(() => bump()).catch(() => undefined);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [state.users, session, bump]);

  const value = useMemo<AuthContextValue>(() => ({
    ready,
    needsSetup,
    bootstrapEmail,
    unavailable,
    session,
    pendingMfa,
    mfaAttempts,
    lastEmail,
    version,
    completeSetup,
    signIn,
    verifyMfa,
    cancelMfa,
    signOut,
    changeOwnPassword,
    issueTemporaryPassword,
    hasCredential,
    totpStatus,
    newTotpSecret,
    enableTotp,
    disableTotp,
    regenerateBackupCodes,
    adminResetTotp,
    refreshDirectory,
  }), [
    ready, needsSetup, bootstrapEmail, unavailable, session, pendingMfa, mfaAttempts, lastEmail, version,
    completeSetup, signIn, verifyMfa, cancelMfa, signOut, changeOwnPassword,
    issueTemporaryPassword, hasCredential, totpStatus, newTotpSecret, enableTotp,
    disableTotp, regenerateBackupCodes, adminResetTotp, refreshDirectory,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải được dùng bên trong AuthProvider");
  return ctx;
}
