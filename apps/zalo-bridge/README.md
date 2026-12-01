# UmBo Zalo Bridge

Cầu nối Zalo cá nhân cục bộ cho phân hệ **M32 · Quản lý Tổng hợp Zalo**.

Cầu nối chạy trên máy người dùng, đăng nhập từng tài khoản Zalo bằng QR, giữ phiên trong
`.data/sessions/`, mở HTTP + SSE tại `127.0.0.1:4321`. Trang web **không** đăng nhập Zalo và
**không** lưu cookie; web chỉ đọc/ghi qua HTTP nội bộ.

> **Cảnh báo:** cầu nối dùng [`zca-js`](https://github.com/RFS-ADRENO/zca-js) mô phỏng Zalo Web,
> không phải API chính thức. Tài khoản có thể bị Zalo cảnh báo hoặc khoá. Chỉ kết nối tài khoản
> do bạn sở hữu hoặc được chủ tài khoản cho phép. Không mở cổng này ra Internet.

---

## Yêu cầu

- Node.js **20+**
- Một tài khoản Zalo cá nhân trên điện thoại để quét QR
- Trình duyệt chạy web app trên **cùng máy** với cầu nối

## Cài & chạy

```bash
cd apps/zalo-bridge
npm install
npm start
```

Mặc định: `http://127.0.0.1:4321` — mở trang này để xem nhanh trạng thái.

Mở web app → **M32 · Quản lý Tổng hợp Zalo** → tab **Kênh & tài khoản** → **Thêm kênh** → **Tạo mã QR**.
Có thể bấm **Thêm mã QR** để mở nhiều mã cùng lúc; mỗi mã quét bằng điện thoại đang đăng nhập tài khoản
tương ứng. Tất cả tài khoản đã kết nối được nghe tin đồng thời và dùng chung một hộp thư.

Giữ cửa sổ terminal mở trong lúc dùng. Dừng bằng `Ctrl+C`; cầu nối ghi nốt bộ đệm trước khi thoát.

## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `ZALO_BRIDGE_PORT` | `4321` | Cổng HTTP nội bộ |
| `ZALO_BRIDGE_HOST` | `127.0.0.1` | Địa chỉ bind; **không** đổi thành `0.0.0.0` trừ khi hiểu rõ rủi ro |
| `ZALO_BRIDGE_TOKEN` | trống | Nếu đặt, mọi request phải kèm `X-Bridge-Token` (SSE dùng `?token=`) |
| `ZALO_BRIDGE_ORIGINS` | tên miền web đã triển khai | Danh sách origin HTTPS được phép gọi cầu nối, phân tách bằng dấu phẩy (ngoài localhost) |
| `ZALO_AUTO_SYNC` | `1` | Tự đồng bộ lịch sử từ điện thoại khi kết nối/khôi phục phiên (`0` để tắt) |
| `ZALO_AUTO_SYNC_DAYS` | `7` | Số ngày đồng bộ định kỳ cho kênh đã từng đồng bộ (1–365) |
| `ZALO_FIRST_SYNC_DAYS` | `30` | Lần đồng bộ đầu ngay sau khi quét QR: số ngày lấy lùi (1–3650) |
| `ZALO_MAX_SYNC_DAYS` | `365` | Giới hạn số ngày cho một yêu cầu đồng bộ (1–3650) |
| `ZALO_AUTO_SYNC_HOURS` | `6` | Không tự đồng bộ lại trong khoảng này (giờ) khi lần trước thành công |
| `ZALO_AUTO_SYNC_RETRY_HOURS` | `2` | Chờ bao lâu mới tự thử lại sau một lần thất bại (lần đầu: ~3 phút) |
| `ZALO_AUTO_SYNC_CONFIRM_TIMEOUT` | `45` | Giây chờ xác nhận trên điện thoại khi tự đồng bộ định kỳ |
| `ZALO_FIRST_SYNC_CONFIRM_TIMEOUT` | `120` | Giây chờ xác nhận cho lần đồng bộ đầu sau khi quét QR |
| `ZALO_BACKFILL` | `1` | Tự xin Zalo gửi bù tin cũ khi hội thoại mới có tin đầu tiên (`0` để tắt) |
| `ZALO_MAX_MESSAGES` | `2000` | Số tin giữ lại mỗi hội thoại (100–10000) |
| `ZALO_USER_AGENT` | Firefox trên Windows | User-Agent khi đăng nhập; đổi nếu Zalo chặn |
| `ZALO_DEBUG` | `0` | `1` để in log zca-js |

Nếu dùng token, đặt trên web: `VITE_ZALO_BRIDGE_TOKEN=<token>` hoặc
`localStorage.setItem("umbo-zalo-bridge-token", "<token>")` rồi tải lại trang.

## Dữ liệu trên máy

```
.data/
  state.json              # tài khoản + hội thoại + bộ đệm tin nhắn (mặc định tối đa 2000 tin/hội thoại)
  sessions/<uid>.json     # cookie + imei + userAgent của từng phiên Zalo (chmod 600 nếu hỗ trợ)
```

- Không commit `.data/` — đã nằm trong `.gitignore` gốc.
- Xoá `sessions/<uid>.json` tương đương ngắt phiên; web có nút **Ngắt**.
- Bộ đệm giới hạn để tránh phình tệp; tin cũ hơn có thể đồng bộ lại từ điện thoại.

## API

| Method | Đường dẫn | Chức năng |
| --- | --- | --- |
| `GET` | `/` | Trang trạng thái HTML |
| `GET` | `/health` | Trạng thái cầu nối, số tài khoản, số listener, dung lượng |
| `GET` | `/accounts` | Danh sách tài khoản đã lưu |
| `POST` | `/accounts/login` | Bắt đầu phiên QR; body `{ label? }` → `{ loginId, qr, status }`. Có thể gọi nhiều lần để mở nhiều mã song song |
| `GET` | `/logins/:id` | Trạng thái phiên QR hiện tại |
| `POST` | `/logins/:id/cancel` | Huỷ phiên QR |
| `POST` | `/accounts/:id/refresh` | Nạp lại bạn bè + nhóm |
| `POST` | `/accounts/:id/sync` | Đồng bộ lịch sử từ điện thoại; body `{ days?: 1..365 }` |
| `POST` | `/accounts/:id/logout` | Dừng listener, xoá phiên + dữ liệu tài khoản |
| `GET` | `/conversations?accountId=` | Hội thoại, sắp xếp theo tin mới nhất |
| `GET` | `/messages?accountId=&threadId=&limit=` | Tin nhắn trong bộ đệm |
| `POST` | `/messages` | Gửi tin văn bản; body `{ accountId, threadId, threadType, text }` |
| `POST` | `/messages/older` | Xin Zalo gửi thêm tin cũ hơn; body `{ accountId, threadId, threadType, lastMsgId? }` (kết quả về qua SSE) |
| `POST` | `/messages/read` | Đánh dấu đã đọc; body `{ conversationId }` |
| `POST` | `/typing` | Gửi trạng thái đang nhập |
| `GET` | `/events` | SSE: `hello`, `login`, `account`, `account:removed`, `conversations`, `message`, `message:removed`, `conversation`, `sync`, `ping` |

Mọi phản hồi JSON đều có `ok`. Lỗi trả `{ ok: false, error }` với mã 4xx/5xx phù hợp.

### SSE

- `login`: tiến trình QR (`WAITING_QR → SCANNED → CONNECTING → CONNECTED`, hoặc `EXPIRED`/`DECLINED`/`ERROR`).
- `message`: `{ accountId, conversationId, message, conversation }` — web nối thẳng vào hộp thư.
- `message:removed`: `{ conversationId, msgId }` khi tin bị thu hồi; web gỡ bong bóng tương ứng.
- `sync`: tiến trình đồng bộ lịch sử từ điện thoại (`start`, `progress`, `done`, `error`), kèm
  `device_status`, số hội thoại và số tin đã tải.
- `ping` mỗi 25 giây để giữ kết nối qua proxy nội bộ.

## Đồng bộ lịch sử từ điện thoại

Ba lớp dữ liệu chạy song song:

1. **Thời gian thực:** listener nhận `message`, `old_messages`, `undo` ngay khi Zalo gửi tới.
2. **Tin cũ trong hội thoại:** khi hội thoại chưa có lịch sử mà nhận tin đầu tiên, cầu nối gọi
   `listener.requestOldMessages()` một lần để Zalo gửi bù các tin trước đó (không cần xác nhận).
   Trong khung chat, nút **Tải thêm tin cũ** tiếp tục xin Zalo gửi lùi thêm khi bộ đệm đã hết.
3. **Đồng bộ theo thiết bị:** `syncMessages()` kéo danh sách hội thoại + tin của điện thoại:

   - **Ngay sau khi quét QR:** tự động lấy **30 ngày** gần nhất (`ZALO_FIRST_SYNC_DAYS`), chờ xác nhận
     trên điện thoại tới 120 giây (`ZALO_FIRST_SYNC_CONFIRM_TIMEOUT`).
   - **Định kỳ:** mỗi lần kết nối/khôi phục phiên lấy bù **7 ngày** (`ZALO_AUTO_SYNC_DAYS`) nếu lần
     trước đã quá 6 giờ.
   - **Thủ công:** nút **Đồng bộ** trong M32 lấy **30 ngày**; gọi API có thể xin tới
     `ZALO_MAX_SYNC_DAYS` (mặc định 365 ngày).

4. Điện thoại phải **đang mở Zalo và online**; Zalo có thể hiện hộp thoại xác nhận — bấm đồng ý.
5. Tiến trình (`đang lấy hội thoại`, `đang tải tin x/y`, `chờ xác nhận`) phát qua SSE `sync` và
   hiển thị trên thẻ kênh ở M32.

Không xác nhận kịp hoặc điện thoại offline ⇒ kênh ghi `syncError`, không ảnh hưởng việc nhận tin mới.
Lần đồng bộ đầu lỗi được thử lại sau ~3 phút; các lần sau thử lại sau `ZALO_AUTO_SYNC_RETRY_HOURS`
(mặc định 2 giờ), và đồng bộ định kỳ sau `ZALO_AUTO_SYNC_HOURS` (mặc định 6 giờ) nếu lần trước thành công.

## Giới hạn hiện tại

- Gửi **văn bản** từ web; tệp/ảnh/nhãn dán hiển thị theo liên kết gốc Zalo nhưng chưa upload từ web.
- Lịch sử rất cũ (ngoài 30 ngày mặc định) cần bấm **Đồng bộ** với số ngày lớn hơn; Zalo giới hạn tần suất.
- Bộ đệm tin nhắn là cục bộ, không phải cơ sở dữ liệu nhiều máy.
- Chạy một cầu nối cho một máy; nhiều máy muốn dùng chung cần tự dựng lớp đồng bộ riêng (chưa có).
- `zca-js` có thể hỏng khi Zalo đổi giao thức; cập nhật gói khi gặp lỗi lạ.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
| --- | --- |
| Web báo “Cầu nối chưa chạy” | Kiểm tra terminal, mở `http://127.0.0.1:4321/health`, kiểm tra cổng bị chiếm |
| Web HTTPS báo “Không gọi được cầu nối” dù `/health` vẫn mở được | Trình duyệt chặn trang HTTPS gọi `127.0.0.1`: bấm “Cho phép” khi được hỏi quyền truy cập mạng nội bộ; kiểm tra origin web có trong `ZALO_BRIDGE_ORIGINS` |
| Không tạo được mã QR | Thử lại, kiểm tra mạng, đổi `ZALO_USER_AGENT`, xem log `ZALO_DEBUG=1` |
| QR hết hạn | Bấm **Tạo mã mới** trong modal |
| Phiên hết hạn sau vài ngày | Quét QR lại; Zalo có thể thu hồi phiên bất kỳ lúc nào |
| Kênh chuyển “Mất kết nối” | Cầu nối tự đăng nhập lại bằng cookie đã lưu (5 lần, giãn 15 giây → 5 phút). Nếu vẫn `EXPIRED`, quét QR lại |
| Không thấy hội thoại | Bấm **Làm mới** ở tab Kênh; kiểm tra tài khoản còn `CONNECTED` |
| Thiếu tin cũ | Bấm **Đồng bộ** (14 ngày), xác nhận trên điện thoại |
| Gửi tin lỗi | Kiểm tra listener còn sống; thử gửi trên Zalo Web điện thoại để loại trừ khoá tài khoản |

## Cấu trúc mã

```
src/
  config.mjs     # cổng, host, token, CORS, giới hạn bộ đệm
  util.mjs       # ghi JSON nguyên tử, thời gian, cắt chữ
  normalize.mjs  # chuẩn hoá UserMessage/GroupMessage và gói syncMessages
  store.mjs      # tài khoản, hội thoại, tin nhắn, phiên (JSON trên đĩa)
  zalo.mjs       # đăng nhập QR, listener, gửi tin, refresh, sync
  server.mjs     # HTTP + SSE, CORS localhost, xử lý lỗi
```
