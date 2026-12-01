# Xác thực máy chủ & phiên đăng nhập

Tài liệu vận hành cho lớp xác thực chạy trong tiến trình Vite (`apps/web/vite.auth.ts`, mã nguồn cầu nối phía giao diện ở `apps/web/src/lib/authApi.ts`).

## 1. Vì sao không dùng localStorage

Bản trước lưu mật khẩu đã băm, bí mật TOTP và phiên trong `localStorage`. Hệ quả: mỗi trình duyệt có kho riêng, người đầu tiên mở URL công khai có thể tự nhận quyền quản trị, và mật khẩu/MFA tồn tại trên máy người dùng. Từ bản này:

- Mật khẩu chỉ nằm ở máy chủ, băm **scrypt** (muối ngẫu nhiên 16 byte, khóa 64 byte).
- Bí mật TOTP và mã dự phòng (băm SHA-256) chỉ nằm ở máy chủ.
- Phiên là cookie `umbo_sid` **HttpOnly**, `SameSite=Lax`, tự thêm `Secure` khi chạy HTTPS; JavaScript không đọc được.
- Mọi endpoint quản trị kiểm tra vai trò ở máy chủ, không tin vai trò do trình duyệt gửi.

## 2. Kho dữ liệu

```
apps/web/.auth/
  auth.json         # users, credentials, totp, locks, sessions, pending
  setup-token.txt   # mã khởi tạo lần đầu (tự sinh, quyền 0600)
```

- Thư mục mặc định `<apps/web>/.auth`, đổi bằng `AUTH_STORE_DIR`.
- Đã nằm trong `.gitignore`. **Sao lưu thư mục này** cùng dữ liệu vận hành; mất kho = phải khởi tạo lại quản trị.
- Không trỏ `AUTH_STORE_DIR` vào thư mục được nginx phục vụ tĩnh.
- Ghi nguyên tử (tệp tạm → rename) nên mất điện giữa chừng không làm hỏng JSON.

## 3. Biến môi trường

| Biến | Ý nghĩa |
| --- | --- |
| `AUTH_STORE_DIR` | Thư mục kho xác thực. Mặc định `<apps/web>/.auth`. |
| `AUTH_SETUP_TOKEN` | Mã khởi tạo lần đầu. Bỏ trống: máy chủ sinh `setup-token.txt` và chỉ in đường dẫn ra log. |
| `AUTH_COOKIE_SECURE` | `1` để luôn đặt cookie `Secure`. Mặc định tự nhận diện `X-Forwarded-Proto: https`. |

## 4. Luồng lần đầu trên VPS

1. `git pull` → `npm ci` → `npm run build` trong `apps/web`.
2. Khởi động lại service (systemd/PM2) đang chạy `vite preview`.
3. Đọc mã khởi tạo trên máy chủ:
   ```bash
   sudo cat apps/web/.auth/setup-token.txt
   ```
4. Mở `https://<domain>/login` → dán mã → đặt mật khẩu quản trị mạnh.
5. Quét QR bằng Google/Microsoft Authenticator → lưu 8 mã dự phòng → vào hệ thống.
6. Tạo tài khoản nhân sự ở **M10 · IAM**, cấp mật khẩu tạm; người dùng buộc đổi mật khẩu ở lần đăng nhập đầu và tự đăng ký 2FA nếu vai trò yêu cầu.

Sau khi đã có mật khẩu quản trị, endpoint `/api/auth/setup` luôn trả `409` — không ai có thể "giành" quyền quản trị lần nữa.

## 5. Quy tắc bảo mật đang áp dụng

- Khóa tài khoản 5 phút sau 5 lần sai mật khẩu; giới hạn 30 lần sai/10 phút theo IP.
- Mã 2FA chấp nhận lệch ±1 bước 30 giây, chống dùng lại cùng một mã (`lastStep`).
- Mã dự phòng dùng một lần; đánh dấu đã dùng ở máy chủ.
- Vai trò nhạy cảm (Quản trị hệ thống, Tổng giám đốc, Quản lý vận hành, QA/QC, Kế toán) bắt buộc 2FA và không được tắt.
- Đổi mật khẩu thu hồi mọi phiên khác của cùng tài khoản.
- Cấp mật khẩu tạm / đặt lại 2FA thu hồi phiên của tài khoản bị tác động.
- Chặn CSRF bằng `SameSite` + kiểm tra `Origin`/`Host` (hỗ trợ `X-Forwarded-Host` sau nginx).
- Tài khoản gốc `U-001` luôn là quản trị đang hoạt động; không thể tự hạ quyền qua đồng bộ danh bạ.

## 6. Sự cố thường gặp

| Hiện tượng | Nguyên nhân / cách xử lý |
| --- | --- |
| Trang đăng nhập báo “Không kết nối được dịch vụ xác thực” | Service chưa chạy hoặc nginx không proxy `/api/auth`. Kiểm tra `curl -i https://<domain>/api/auth/session`. |
| Đăng nhập xong bị trả về trang đăng nhập | Cookie bị chặn (HTTP + `Secure`) hoặc `Origin` khác `Host`. Kiểm tra `X-Forwarded-Proto`, `proxy_set_header Host $host`. |
| Quên mật khẩu quản trị | Trên máy chủ, dừng service, xóa `apps/web/.auth/auth.json` (giữ bản sao), khởi động lại → hệ thống về trạng thái khởi tạo, dùng `setup-token.txt`. Toàn bộ tài khoản/2FA phải tạo lại. |
| Mất điện thoại 2FA | Quản trị khác vào M10 → **Đặt lại 2FA** cho tài khoản; người dùng đăng ký lại ở lần đăng nhập sau. Nếu là quản trị duy nhất: dùng một mã dự phòng đã lưu. |
| Nghi lộ mật khẩu | M10 → cấp mật khẩu tạm mới (thu hồi phiên cũ) hoặc xóa `auth.json` nếu là tài khoản gốc. |

## 7. API nội bộ

Tất cả dưới `/api/auth`, JSON, không cache:

| Phương thức | Đường dẫn | Quyền |
| --- | --- | --- |
| `GET` | `/session` | Công khai (báo đã thiết lập chưa + phiên hiện tại) |
| `POST` | `/setup` | Công khai nhưng cần mã khởi tạo, chỉ khi chưa có mật khẩu |
| `POST` | `/login` | Công khai |
| `POST` | `/mfa` | Công khai (theo phiên chờ) |
| `POST` | `/logout` | Phiên hiện tại |
| `POST` | `/password` | Phiên hiện tại |
| `POST` | `/password/temp` | Quản trị |
| `POST` | `/totp/begin`, `/totp/enable`, `/totp/disable`, `/totp/regenerate` | Phiên hiện tại |
| `POST` | `/totp/reset` | Quản trị |
| `GET` | `/users` | Phiên hiện tại (danh bạ + trạng thái 2FA, không lộ bí mật) |
| `POST` | `/users/sync` | Quản trị (upsert danh bạ) |

Không có endpoint nào trả mật khẩu đã lưu, bí mật TOTP hay mã dự phòng cũ.
