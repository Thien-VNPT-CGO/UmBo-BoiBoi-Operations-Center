import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "./AppStore";
import { roleDef } from "../lib/rbac";
import type { User } from "../lib/types";
import {
  MAX_LOGIN_ATTEMPTS, LOCK_MINUTES, OTP_MAX_ATTEMPTS, OTP_RESEND_SECONDS, OTP_TTL_MS,
  clearStoredSession, createCredential, generateCode, generateTemporaryPassword,
  loadAuthDb, loadSession, loadTotp, normalizeEmail, passwordValid, randomHex, readLastEmail,
  saveAuthDb, saveTotp, seedBootstrapCredential, sessionTtl, verifyCredential, writeLastEmail,
  writeSession,
  type AuthSession,
  type TotpRecord,
} from "../lib/auth";
import {
  TOTP_DIGITS, TOTP_PERIOD, findBackupCode, generateBackupCodes, generateTotpSecret,
  hashBackupCode, normalizeBackupCode, totpCode, verifyTotp,
} from "../lib/totp";

export interface SignInResult {
  ok: boolean;
  stage?: "mfa" | "session";
  error?: string;
  lockedUntil?: number;
}

export interface ResetRequestResult {
  ok: boolean;
  found: boolean;
  code?: string;
  expiresAt?: number;
  error?: string;
}

export interface ResetVerifyResult {
  ok: boolean;
  token?: string;
  error?: string;
}

export interface TotpStatus {
  enrolled: boolean;
  enabledAt?: number;
  backupRemaining: number;
  backupTotal: number;
}

interface PendingMfa {
  userId: string;
  /** `totp` = tài khoản đã đăng ký ứng dụng xác thực; `demo` = chưa đăng ký. */
  mode: "totp" | "demo";
  /** Chỉ dùng cho chế độ demo. */
  code?: string;
  remember: boolean;
  expiresAt: number;
}

interface AuthContextValue {
  ready: boolean;
  session: AuthSession | null;
  pendingMfa: PendingMfa | null;
  mfaAttempts: number;
  lastEmail: string;
  /** Tăng sau mỗi thay đổi kho xác thực để UI đọc lại trạng thái 2FA. */
  version: number;
  signIn: (email: string, password: string, remember: boolean) => Promise<SignInResult>;
  verifyMfa: (code: string) => Promise<{ ok: boolean; error?: string }>;
  resendMfa: () => string | null;
  cancelMfa: () => void;
  signOut: () => void;
  requestReset: (email: string) => Promise<ResetRequestResult>;
  verifyReset: (email: string, code: string) => Promise<ResetVerifyResult>;
  completeReset: (token: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  issueTemporaryPassword: (userId: string) => Promise<{ ok: boolean; password?: string; error?: string }>;
  hasCredential: (userId: string) => boolean;
  /** Trạng thái 2FA của một tài khoản. */
  totpStatus: (userId: string) => TotpStatus;
  /** Bí mật mới cho bước đăng ký (chưa lưu cho tới khi xác nhận mã). */
  newTotpSecret: () => string;
  /** Mã hiện tại của một bí mật — chỉ dùng cho bản demo hiển thị gợi ý. */
  currentTotpCode: (secret: string) => Promise<string>;
  enableTotp: (secret: string, code: string) => Promise<{ ok: boolean; error?: string; backupCodes?: string[] }>;
  disableTotp: (password: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  regenerateBackupCodes: (password: string, code: string) => Promise<{ ok: boolean; error?: string; backupCodes?: string[] }>;
  adminResetTotp: (userId: string) => Promise<{ ok: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function tempMfaCode(): string {
  return generateCode(6);
}

/**
 * Chấp nhận mã TOTP hiện tại hoặc một mã dự phòng chưa dùng.
 * Hàm cập nhật `record` tại chỗ (đánh dấu mã đã dùng, chặn phát lại) và trả về
 * kết quả; nơi gọi chịu trách nhiệm lưu lại bản ghi.
 */
async function verifyTotpOrBackup(record: TotpRecord, code: string): Promise<boolean> {
  const digits = code.replace(/\D/g, "");
  if (normalizeBackupCode(code).length === 8 && !/^\d{8}$/.test(digits)) {
    const index = await findBackupCode(code, record.backup.map((entry) => entry.hash));
    if (index < 0 || record.backup[index].usedAt) return false;
    record.backup[index] = { ...record.backup[index], usedAt: Date.now() };
    return true;
  }
  if (digits.length !== (record.digits || TOTP_DIGITS)) return false;
  const result = await verifyTotp(record.secret, digits, {
    digits: record.digits || TOTP_DIGITS,
    period: record.period || TOTP_PERIOD,
    notBefore: record.lastStep,
  });
  if (!result.ok) return false;
  record.lastStep = result.step;
  return true;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { state, dispatch, can } = useApp();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [pendingMfa, setPendingMfa] = useState<PendingMfa | null>(null);
  const [mfaAttempts, setMfaAttempts] = useState(0);
  const [lastEmail, setLastEmail] = useState(() => readLastEmail());
  const [version, bumpVersion] = useState(0);
  const bump = useCallback(() => bumpVersion((value) => value + 1), []);
  const booted = useRef(false);

  const usersRef = useRef(state.users);
  usersRef.current = state.users;

  const userById = useCallback((id: string): User | undefined => usersRef.current.find((user) => user.id === id), []);

  /* Khởi động: gieo mật khẩu quản trị nếu cần, rồi khôi phục phiên hợp lệ. */
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void (async () => {
      try {
        await seedBootstrapCredential(usersRef.current);
      } catch {
        /* bỏ qua: vẫn cho phép đăng nhập bằng thông tin đã lưu */
      }
      const stored = loadSession();
      if (stored) {
        const user = userById(stored.userId);
        const credential = loadAuthDb().credentials[stored.userId];
        if (user && user.status === "ACTIVE" && credential) {
          const next: AuthSession = {
            ...stored,
            email: user.email,
            name: user.name,
            mustChange: credential.mustChange,
          };
          writeSession(next);
          setSession(next);
          dispatch({ type: "SESSION_RESTORE", id: user.id });
          setReady(true);
          return;
        }
        clearStoredSession();
      }
      setReady(true);
    })();
  }, [dispatch, userById]);

  const commitSession = useCallback((user: User, remember: boolean, mustChange: boolean) => {
    const now = Date.now();
    const next: AuthSession = {
      userId: user.id,
      email: user.email,
      name: user.name,
      issuedAt: now,
      expiresAt: now + sessionTtl(remember),
      remember,
      mustChange,
      mfaVerified: true,
    };
    writeSession(next);
    setSession(next);
    setPendingMfa(null);
    setMfaAttempts(0);
    dispatch({ type: "SESSION_LOGIN", id: user.id });
  }, [dispatch]);

  const signIn = useCallback(async (email: string, password: string, remember: boolean): Promise<SignInResult> => {
    const normalized = normalizeEmail(email);
    if (!normalized || !password) {
      return { ok: false, error: "Nhập email và mật khẩu để tiếp tục." };
    }
    const user = usersRef.current.find((item) => item.email.toLowerCase() === normalized);
    if (!user) {
      return { ok: false, error: "Email hoặc mật khẩu không đúng." };
    }

    const db = loadAuthDb();
    const lock = db.locks[user.id];
    if (lock && lock.lockedUntil > Date.now()) {
      return {
        ok: false,
        error: `Tài khoản tạm khóa do nhập sai quá ${MAX_LOGIN_ATTEMPTS} lần. Thử lại sau ít phút.`,
        lockedUntil: lock.lockedUntil,
      };
    }

    if (user.status === "INVITED") {
      return { ok: false, error: "Tài khoản chưa được kích hoạt. Liên hệ quản trị để cấp mật khẩu tạm và kích hoạt." };
    }
    if (user.status === "SUSPENDED") {
      return { ok: false, error: "Tài khoản đang bị tạm khóa. Liên hệ quản trị hệ thống để mở lại." };
    }
    if (user.status !== "ACTIVE") {
      return { ok: false, error: "Tài khoản không ở trạng thái hoạt động." };
    }
    if (roleDef(user.role).sensitive && !user.mfa) {
      return { ok: false, error: "Vai trò nhạy cảm bắt buộc bật MFA trước khi đăng nhập. Liên hệ quản trị hệ thống." };
    }

    const credential = db.credentials[user.id];
    if (!credential) {
      return {
        ok: false,
        error: "Tài khoản chưa thiết lập mật khẩu. Dùng “Quên mật khẩu?” hoặc nhờ quản trị cấp mật khẩu tạm.",
      };
    }

    const valid = await verifyCredential(credential, password);
    if (!valid) {
      const attempts = (lock?.attempts ?? 0) + 1;
      const shouldLock = attempts >= MAX_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock ? Date.now() + LOCK_MINUTES * 60 * 1000 : 0;
      db.locks[user.id] = {
        attempts: shouldLock ? 0 : attempts,
        lockedUntil,
        lastAt: Date.now(),
      };
      saveAuthDb(db);
      bump();
      if (shouldLock) {
        return {
          ok: false,
          error: `Đã nhập sai ${MAX_LOGIN_ATTEMPTS} lần. Tài khoản tạm khóa ${LOCK_MINUTES} phút để bảo vệ phiên.`,
          lockedUntil,
        };
      }
      return { ok: false, error: `Email hoặc mật khẩu không đúng. Còn ${MAX_LOGIN_ATTEMPTS - attempts} lần thử.` };
    }

    db.locks[user.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    saveAuthDb(db);
    bump();
    writeLastEmail(user.email);
    setLastEmail(user.email);

    const record = loadTotp(user.id);
    if (user.mfa || record) {
      setPendingMfa({
        userId: user.id,
        mode: record ? "totp" : "demo",
        code: record ? undefined : tempMfaCode(),
        remember,
        expiresAt: Date.now() + OTP_TTL_MS,
      });
      setMfaAttempts(0);
      return { ok: true, stage: "mfa" };
    }

    commitSession(user, remember, credential.mustChange);
    return { ok: true, stage: "session" };
  }, [bump, commitSession]);

  const verifyMfa = useCallback(async (code: string): Promise<{ ok: boolean; error?: string }> => {
    if (!pendingMfa) return { ok: false, error: "Phiên xác thực đã hết hạn. Đăng nhập lại." };
    if (Date.now() > pendingMfa.expiresAt) {
      setPendingMfa(null);
      setMfaAttempts(0);
      return { ok: false, error: "Mã xác thực đã hết hiệu lực. Đăng nhập lại để nhận mã mới." };
    }

    const user = userById(pendingMfa.userId);
    if (!user) {
      setPendingMfa(null);
      return { ok: false, error: "Tài khoản không còn tồn tại." };
    }

    const fail = (message: string) => {
      const attempts = mfaAttempts + 1;
      setMfaAttempts(attempts);
      if (attempts >= OTP_MAX_ATTEMPTS) {
        setPendingMfa(null);
        setMfaAttempts(0);
        return { ok: false, error: "Sai mã quá số lần cho phép. Đăng nhập lại để bắt đầu phiên mới." };
      }
      return { ok: false, error: `${message} Còn ${OTP_MAX_ATTEMPTS - attempts} lần thử.` };
    };

    if (pendingMfa.mode === "demo") {
      const digits = code.replace(/\D/g, "");
      if (digits.length !== 6) return { ok: false, error: "Nhập đủ 6 chữ số của mã xác thực." };
      if (digits !== pendingMfa.code) return fail("Mã xác thực không đúng.");
    } else {
      const record = loadTotp(user.id);
      if (!record) {
        setPendingMfa(null);
        setMfaAttempts(0);
        return { ok: false, error: "Thiết bị 2FA đã bị gỡ. Đăng nhập lại để tiếp tục." };
      }
      const digits = code.replace(/\D/g, "");
      const isBackup = normalizeBackupCode(code).length === 8;
      if (!isBackup && digits.length !== TOTP_DIGITS) {
        return { ok: false, error: `Nhập đủ ${TOTP_DIGITS} chữ số của mã xác thực hoặc mã dự phòng.` };
      }
      if (isBackup) {
        const index = await findBackupCode(code, record.backup.map((entry) => entry.hash));
        if (index < 0 || record.backup[index].usedAt) return fail("Mã dự phòng không hợp lệ hoặc đã dùng.");
        record.backup[index] = { ...record.backup[index], usedAt: Date.now() };
        saveTotp(user.id, record);
        bump();
      } else {
        const result = await verifyTotp(record.secret, digits, {
          digits: record.digits || TOTP_DIGITS,
          period: record.period || TOTP_PERIOD,
          notBefore: record.lastStep,
        });
        if (!result.ok) {
          const replay = await verifyTotp(record.secret, digits, {
            digits: record.digits || TOTP_DIGITS,
            period: record.period || TOTP_PERIOD,
          });
          return fail(replay.ok ? "Mã này vừa được dùng. Chờ mã tiếp theo." : "Mã xác thực không đúng.");
        }
        record.lastStep = result.step;
        saveTotp(user.id, record);
        bump();
      }
    }

    const credential = loadAuthDb().credentials[user.id];
    commitSession(user, pendingMfa.remember, credential?.mustChange ?? false);
    return { ok: true };
  }, [bump, commitSession, mfaAttempts, pendingMfa, userById]);

  const resendMfa = useCallback((): string | null => {
    if (!pendingMfa || pendingMfa.mode !== "demo") return null;
    const code = tempMfaCode();
    setPendingMfa({ ...pendingMfa, code, expiresAt: Date.now() + OTP_TTL_MS });
    setMfaAttempts(0);
    return code;
  }, [pendingMfa]);

  const cancelMfa = useCallback(() => {
    setPendingMfa(null);
    setMfaAttempts(0);
  }, []);

  const signOut = useCallback(() => {
    clearStoredSession();
    setSession(null);
    setPendingMfa(null);
    setMfaAttempts(0);
  }, []);

  const requestReset = useCallback(async (email: string): Promise<ResetRequestResult> => {
    const normalized = normalizeEmail(email);
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return { ok: false, found: false, error: "Email không hợp lệ." };
    }
    const user = usersRef.current.find((item) => item.email.toLowerCase() === normalized);
    if (!user || user.status !== "ACTIVE") {
      return { ok: true, found: false };
    }
    const db = loadAuthDb();
    const existing = db.resets[normalized];
    const now = Date.now();
    if (existing && now - existing.createdAt < OTP_RESEND_SECONDS * 1000) {
      const wait = Math.ceil((OTP_RESEND_SECONDS * 1000 - (now - existing.createdAt)) / 1000);
      return { ok: false, found: true, error: `Vui lòng chờ ${wait} giây trước khi yêu cầu mã mới.` };
    }
    const code = generateCode(6);
    const expiresAt = now + OTP_TTL_MS;
    db.resets[normalized] = {
      email: normalized,
      userId: user.id,
      code,
      createdAt: now,
      expiresAt,
      attempts: 0,
      verified: false,
    };
    saveAuthDb(db);
    bump();
    return { ok: true, found: true, code, expiresAt };
  }, [bump]);

  const verifyReset = useCallback(async (email: string, code: string): Promise<ResetVerifyResult> => {
    const normalized = normalizeEmail(email);
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) return { ok: false, error: "Nhập đủ 6 chữ số của mã xác nhận." };
    const db = loadAuthDb();
    const ticket = db.resets[normalized];
    if (!ticket) return { ok: false, error: "Không tìm thấy yêu cầu đặt lại mật khẩu. Hãy gửi lại mã." };
    if (Date.now() > ticket.expiresAt) {
      delete db.resets[normalized];
      saveAuthDb(db);
      bump();
      return { ok: false, error: "Mã xác nhận đã hết hiệu lực. Hãy yêu cầu mã mới." };
    }
    if (ticket.attempts >= OTP_MAX_ATTEMPTS) {
      return { ok: false, error: "Đã nhập sai quá số lần cho phép. Hãy yêu cầu mã mới." };
    }
    if (ticket.code !== digits) {
      ticket.attempts += 1;
      saveAuthDb(db);
      bump();
      return { ok: false, error: `Mã xác nhận không đúng. Còn ${OTP_MAX_ATTEMPTS - ticket.attempts} lần thử.` };
    }
    ticket.verified = true;
    ticket.token = randomHex(24);
    ticket.verifiedAt = Date.now();
    saveAuthDb(db);
    bump();
    return { ok: true, token: ticket.token };
  }, [bump]);

  const completeReset = useCallback(async (token: string, password: string): Promise<{ ok: boolean; error?: string }> => {
    if (!passwordValid(password)) {
      return { ok: false, error: "Mật khẩu mới chưa đáp ứng đủ yêu cầu bảo mật." };
    }
    const db = loadAuthDb();
    const ticket = Object.values(db.resets).find((item) => item.token === token && item.verified);
    if (!ticket || Date.now() > ticket.expiresAt || !ticket.verifiedAt || Date.now() - ticket.verifiedAt > OTP_TTL_MS) {
      return { ok: false, error: "Phiên đặt lại mật khẩu đã hết hạn. Hãy thực hiện lại từ đầu." };
    }
    const user = userById(ticket.userId);
    if (!user) return { ok: false, error: "Tài khoản không còn tồn tại." };
    db.credentials[user.id] = await createCredential(user.id, user.email, password, false);
    delete db.resets[ticket.email];
    db.locks[user.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    saveAuthDb(db);
    bump();
    writeLastEmail(user.email);
    setLastEmail(user.email);
    return { ok: true };
  }, [bump, userById]);

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
    if (!session) return { ok: false, error: "Phiên đăng nhập không hợp lệ." };
    if (!passwordValid(newPassword)) {
      return { ok: false, error: "Mật khẩu mới chưa đáp ứng đủ yêu cầu bảo mật." };
    }
    if (currentPassword === newPassword) {
      return { ok: false, error: "Mật khẩu mới phải khác mật khẩu hiện tại." };
    }
    const db = loadAuthDb();
    const credential = db.credentials[session.userId];
    const user = userById(session.userId);
    if (!user) return { ok: false, error: "Tài khoản không còn tồn tại." };
    if (credential) {
      const valid = await verifyCredential(credential, currentPassword);
      if (!valid) return { ok: false, error: "Mật khẩu hiện tại không đúng." };
    }
    db.credentials[user.id] = await createCredential(user.id, user.email, newPassword, false);
    db.locks[user.id] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    saveAuthDb(db);
    bump();
    const next: AuthSession = { ...session, mustChange: false };
    writeSession(next);
    setSession(next);
    return { ok: true };
  }, [bump, session, userById]);

  const issueTemporaryPassword = useCallback(async (userId: string): Promise<{ ok: boolean; password?: string; error?: string }> => {
    const user = userById(userId);
    if (!user) return { ok: false, error: "Tài khoản không tồn tại." };
    const password = generateTemporaryPassword();
    const db = loadAuthDb();
    db.credentials[userId] = await createCredential(userId, user.email, password, true);
    db.locks[userId] = { attempts: 0, lockedUntil: 0, lastAt: Date.now() };
    delete db.resets[user.email.toLowerCase()];
    saveAuthDb(db);
    bump();
    return { ok: true, password };
  }, [bump, userById]);

  const hasCredential = useCallback((userId: string): boolean => !!loadAuthDb().credentials[userId], []);

  /* ---------------- Xác thực hai lớp theo tài khoản ---------------- */

  const totpStatus = useCallback((userId: string): TotpStatus => {
    const record = loadTotp(userId);
    if (!record) return { enrolled: false, backupRemaining: 0, backupTotal: 0 };
    return {
      enrolled: true,
      enabledAt: record.enabledAt,
      backupRemaining: record.backup.filter((entry) => !entry.usedAt).length,
      backupTotal: record.backup.length,
    };
    // `version` đổi sau mỗi lần ghi kho xác thực → hàm được tạo lại và UI đọc mới.
  }, [version]);

  const newTotpSecret = useCallback((): string => generateTotpSecret(), []);

  const currentTotpCode = useCallback((secret: string): Promise<string> => totpCode(secret), []);

  const checkOwnPassword = useCallback(async (userId: string, password: string): Promise<boolean> => {
    const credential = loadAuthDb().credentials[userId];
    if (!credential) return false;
    return verifyCredential(credential, password);
  }, []);

  const enableTotp = useCallback(async (secret: string, code: string): Promise<{ ok: boolean; error?: string; backupCodes?: string[] }> => {
    if (!session) return { ok: false, error: "Phiên đăng nhập không hợp lệ." };
    const user = userById(session.userId);
    if (!user) return { ok: false, error: "Tài khoản không còn tồn tại." };
    if (loadTotp(user.id)) return { ok: false, error: "Tài khoản đã bật xác thực hai lớp." };
    const result = await verifyTotp(secret, code);
    if (!result.ok) {
      return { ok: false, error: "Mã xác thực không đúng. Kiểm tra đồng hồ thiết bị rồi thử lại." };
    }
    const backupCodes = generateBackupCodes(8);
    const backup = await Promise.all(backupCodes.map(async (item) => ({ hash: await hashBackupCode(item) })));
    saveTotp(user.id, {
      secret,
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD,
      enabledAt: Date.now(),
      lastStep: 0,
      backup,
    });
    dispatch({ type: "SET_USER_MFA", id: user.id, mfa: true, reason: "enable" });
    bump();
    return { ok: true, backupCodes };
  }, [bump, dispatch, session, userById]);

  const disableTotp = useCallback(async (password: string, code: string): Promise<{ ok: boolean; error?: string }> => {
    if (!session) return { ok: false, error: "Phiên đăng nhập không hợp lệ." };
    const user = userById(session.userId);
    if (!user) return { ok: false, error: "Tài khoản không còn tồn tại." };
    if (roleDef(user.role).sensitive) {
      return { ok: false, error: `Vai trò “${user.role}” là nhạy cảm nên bắt buộc giữ xác thực hai lớp.` };
    }
    const record = loadTotp(user.id);
    if (!record) return { ok: false, error: "Tài khoản chưa bật xác thực hai lớp." };
    if (!password) return { ok: false, error: "Nhập mật khẩu hiện tại để xác nhận." };
    if (!(await checkOwnPassword(user.id, password))) {
      return { ok: false, error: "Mật khẩu hiện tại không đúng." };
    }
    const verified = await verifyTotpOrBackup(record, code);
    if (!verified) return { ok: false, error: "Mã xác thực hoặc mã dự phòng không đúng." };
    saveTotp(user.id, null);
    dispatch({ type: "SET_USER_MFA", id: user.id, mfa: false, reason: "disable" });
    bump();
    return { ok: true };
  }, [bump, checkOwnPassword, dispatch, session, userById]);

  const regenerateBackupCodes = useCallback(async (password: string, code: string): Promise<{ ok: boolean; error?: string; backupCodes?: string[] }> => {
    if (!session) return { ok: false, error: "Phiên đăng nhập không hợp lệ." };
    const user = userById(session.userId);
    if (!user) return { ok: false, error: "Tài khoản không còn tồn tại." };
    const record = loadTotp(user.id);
    if (!record) return { ok: false, error: "Tài khoản chưa bật xác thực hai lớp." };
    if (!(await checkOwnPassword(user.id, password))) {
      return { ok: false, error: "Mật khẩu hiện tại không đúng." };
    }
    if (!(await verifyTotpOrBackup(record, code))) {
      return { ok: false, error: "Mã xác thực hoặc mã dự phòng không đúng." };
    }
    const backupCodes = generateBackupCodes(8);
    const backup = await Promise.all(backupCodes.map(async (item) => ({ hash: await hashBackupCode(item) })));
    saveTotp(user.id, { ...record, backup });
    bump();
    return { ok: true, backupCodes };
  }, [bump, checkOwnPassword, session, userById]);

  const adminResetTotp = useCallback(async (userId: string): Promise<{ ok: boolean; error?: string }> => {
    if (!can("iam.manage")) {
      return { ok: false, error: "Cần quyền “Cấp và thu hồi tài khoản” để đặt lại 2FA." };
    }
    const user = userById(userId);
    if (!user) return { ok: false, error: "Tài khoản không tồn tại." };
    if (!loadTotp(userId)) return { ok: false, error: "Tài khoản chưa đăng ký xác thực hai lớp." };
    saveTotp(userId, null);
    dispatch({ type: "SET_USER_MFA", id: userId, mfa: user.mfa, reason: "reset" });
    bump();
    return { ok: true };
  }, [bump, can, dispatch, userById]);

  const value = useMemo<AuthContextValue>(() => ({
    ready,
    session,
    pendingMfa,
    mfaAttempts,
    lastEmail,
    version,
    signIn,
    verifyMfa,
    resendMfa,
    cancelMfa,
    signOut,
    requestReset,
    verifyReset,
    completeReset,
    changeOwnPassword,
    issueTemporaryPassword,
    hasCredential,
    totpStatus,
    newTotpSecret,
    currentTotpCode,
    enableTotp,
    disableTotp,
    regenerateBackupCodes,
    adminResetTotp,
  }), [
    ready, session, pendingMfa, mfaAttempts, lastEmail, version,
    signIn, verifyMfa, resendMfa, cancelMfa, signOut,
    requestReset, verifyReset, completeReset, changeOwnPassword,
    issueTemporaryPassword, hasCredential,
    totpStatus, newTotpSecret, currentTotpCode, enableTotp,
    disableTotp, regenerateBackupCodes, adminResetTotp,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải được dùng bên trong AuthProvider");
  return ctx;
}
