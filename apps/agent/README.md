# Agent Haravan (Playwright)

Tiến trình nhỏ chạy trên **máy của bạn**, mở Chrome/Edge với profile Haravan đã
đăng nhập rồi điền form phiếu điều chuyển theo kế hoạch do phân hệ M30 gửi
xuống.

Dùng khi **không có private app token** của Haravan. Không cần token, không cần
quyền API — chỉ cần một phiên đăng nhập Haravan Admin bình thường.

## Nguyên tắc an toàn

- Agent **chỉ tạo phiếu nháp**. Không có bước nào bấm “Nhận hàng”.
- Trước khi lưu, agent tự bỏ chọn mọi ô “nhận hàng ngay” nếu có.
- Lượt lưu chỉ chạy khi yêu cầu có `confirm: "DRAFT_ONLY"`.
- Mỗi lượt chạy lưu lại từng bước, thời gian và ảnh chụp màn hình.
- Agent chỉ nghe trên `127.0.0.1`, CORS chỉ mở cho `localhost`/`127.0.0.1`.

## Cài đặt

```powershell
cd apps/agent
npm install
npm start
```

Mặc định: `http://127.0.0.1:4319`. Dùng Chrome hoặc Edge đã cài trên máy
(`playwright-core` không tải thêm trình duyệt).

## Đăng nhập Haravan một lần

1. Trong app admin, mở `/stock-transfer`.
2. Cột phải → thẻ **Agent Haravan** → bấm **Mở cửa sổ Haravan**.
3. Đăng nhập trong cửa sổ vừa mở (kể cả 2FA). Phiên được lưu trong
   `apps/agent/.data/profile`, các lần sau không phải đăng nhập lại.

## Cách dùng

1. Dán bảng / tải CSV / Excel như bình thường.
2. Kiểm tra ánh xạ và kho đích (nhập tay tên kho nếu không có API).
3. **Điền thử (không lưu)** — agent mở form, điền toàn bộ dòng, chụp ảnh, rồi
   đóng. Không tạo gì trên Haravan.
4. Khi form đã đúng: **Lưu nháp qua Agent** → xác nhận → agent lưu từng phiếu ở
   trạng thái nháp.
5. Mở Haravan kiểm tra, tự bấm nhận hàng khi hàng thực sự về.

## Khi Haravan đổi giao diện

Agent dò nút/ô theo **nhãn tiếng Việt** khai báo trong `agent.config.json`
(xem `agent.config.example.json`). Nếu một bước không tìm thấy phần tử:

```powershell
npm run inspect -- /admin/inventories/transfers
```

Lệnh này mở trang, liệt kê mọi nút/ô nhập đang thấy và lưu ảnh chụp, giúp cập
nhật `selectors` mà không phải sửa mã.

## Cấu hình

Sao chép `agent.config.example.json` → `agent.config.json` rồi sửa. Biến môi
trường tương đương:

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `AGENT_HOST` | `127.0.0.1` | Địa chỉ lắng nghe |
| `AGENT_PORT` | `4319` | Cổng |
| `HARAVAN_ADMIN_ORIGIN` | `https://umbomilk.myharavan.com` | Domain Haravan Admin |
| `HARAVAN_TRANSFER_PATH` | `/admin/inventories/transfers` | Trang danh sách phiếu |
| `AGENT_CHANNEL` | tự dò | `chrome` hoặc `msedge` |
| `AGENT_HEADLESS` | `0` | `1` để chạy ẩn (không đăng nhập được) |
| `AGENT_CONFIG` | `agent.config.json` | Đường dẫn tệp cấu hình |

## HTTP API

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| `GET` | `/health` | Trạng thái, trang hiện tại, đã đăng nhập chưa |
| `POST` | `/session/open` | Mở trình duyệt và vào Haravan Admin |
| `POST` | `/session/goto` | `{ path }` — chuyển tới đường dẫn nội bộ |
| `POST` | `/session/close` | Đóng trình duyệt |
| `POST` | `/inspect` | `{ path? }` — chụp ảnh + liệt kê phần tử |
| `POST` | `/transfer/run` | `{ plan, commit, confirm }` — chạy kế hoạch |
| `GET` | `/runs` | 30 lượt chạy gần nhất |
| `GET` | `/shots/<tên>` | Ảnh chụp từng bước |

`plan` gửi xuống có dạng:

```json
{
  "date": "2025-11-28",
  "branches": [
    {
      "branchCode": "111",
      "branchName": "111 Tôn Đản",
      "sourceLocationName": "Kho trung gian",
      "targetLocationName": "111 Tôn Đản",
      "lines": [
        { "productName": "SỮA BÒ VÁNG MỚI VẮT ÍT NGỌT", "variantTitle": "Default Title", "qty": 39 }
      ]
    }
  ]
}
```

## Giới hạn cần biết

- Phụ thuộc giao diện Haravan; nếu Haravan đổi bố cục, chạy `npm run inspect`
  để cập nhật nhãn.
- Agent chạy tuần tự từng chi nhánh; đừng đóng cửa sổ Chrome giữa chừng.
- Không dùng agent trên máy không tin cậy: nó giữ phiên đăng nhập Haravan của
  bạn trong `.data/profile`.
