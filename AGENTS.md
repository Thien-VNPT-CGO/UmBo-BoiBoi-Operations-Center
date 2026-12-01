# Hướng dẫn cho agent

## Quy trình bắt buộc sau mỗi yêu cầu

Sau khi xử lý xong một yêu cầu (code, sửa lỗi, cấu hình…), **luôn tự động đưa thay đổi lên VPS**:

1. Kiểm tra build/typecheck nếu có sửa mã nguồn.
2. Commit thay đổi vào nhánh `main` với thông điệp rõ ràng (tiếng Việt không dấu hoặc conventional commit).
3. Push lên GitHub:
   ```bash
   git push origin main
   ```
4. Triển khai lên VPS (git pull → npm ci → build → restart service):
   ```bash
   ssh ubm-vps "/opt/umbo-ops/deploy.sh"
   ```
5. Xác nhận kết quả deploy (service `active`, HTTP 200 tại `http://127.0.0.1:4173/`).

Thông tin máy chủ:

- SSH host: `ubm-vps` (root@103.167.89.125, khóa `~/.ssh/umbomilk_vps`)
- Thư mục ứng dụng: `/opt/umbo-ops/app`
- Script deploy: `/opt/umbo-ops/deploy.sh`
- Service: `umbo-ops` (systemd), chạy `vite preview` tại cổng 4173
- Tên miền: https://operations-center-umbomilk-boiboi.duckdns.org

Không commit `.env`, `.auth/`, token hay bí mật. Nếu deploy thất bại, dừng lại, báo lỗi và hướng dẫn rollback thay vì che giấu.
