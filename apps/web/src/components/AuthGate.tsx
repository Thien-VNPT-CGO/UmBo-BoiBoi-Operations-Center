import type { ReactNode } from "react";
import { useAuth } from "../store/AuthStore";
import Login, { AuthSplash, ForcePasswordChange } from "../pages/Login";

/**
 * Cổng xác thực: chặn toàn bộ không gian làm việc khi chưa có phiên hợp lệ.
 * - Chưa đăng nhập → trang đăng nhập đầy đủ (quên mật khẩu, MFA).
 * - Đang dùng mật khẩu tạm → bắt buộc đổi mật khẩu.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { ready, session } = useAuth();
  if (!ready) return <AuthSplash />;
  if (!session) return <Login />;
  if (session.mustChange) return <ForcePasswordChange />;
  return <>{children}</>;
}
