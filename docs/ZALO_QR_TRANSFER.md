# M31 — Zalo QR · Nhập & điều chuyển tự động

Phân hệ M31 (`/zalo-transfer`) nối nhóm Zalo với quy trình nhập hàng đã có ở M30:

```
QR/link nhóm Zalo  →  gán nhóm ↔ chi nhánh (111 / 261 / 130)
tin nhắn trong nhóm →  đọc bảng  →  ánh xạ biến thể Haravan
                    →  kiểm tra số lượng, chống trùng
                    →  tự tạo phiếu NHÁP (hoặc chờ duyệt)
```

M31 **không** thay đổi tồn kho Haravan. Nó dùng đúng pipeline của M30 (`src/lib/transfer.ts`) và chỉ gọi hai endpoint ghi đã được mở:

- `POST /inventories/transfer.json` — phiếu điều chuyển nháp
- `POST /inventories/adjustorset.json` — phiếu điều chỉnh tăng nháp

Không có lời gọi API nhận hàng/xác nhận phiếu, nên tồn kho không tự cộng.

---

## 1. Ranh giới an toàn (bắt buộc)

| Được phép | Không được phép |
| --- | --- |
| Quét QR/link **nhóm** Zalo (`zalo.me/g/…`) để lấy mã nhóm | Quét QR **đăng nhập** Zalo cá nhân |
| Nhận tin qua **webhook Zalo Bot/OA** có chữ ký | Đăng nhập tài khoản Zalo, lưu cookie/session |
| Dán nội dung tin nhắn do người dùng sao chép | Tự động hoá tài khoản cá nhân trái điều khoản Zalo |
| Tạo **phiếu nháp** trong giới hạn chính sách | Tự xác nhận nhận hàng / tự cộng tồn |

`parseZaloQrPayload` chỉ chấp nhận `zalo.me/g/<mã>` và `zalo.app/g/<mã>`; mọi payload khác (kể cả QR login) bị từ chối kèm cảnh báo.

---

## 2. Cấu hình

Thêm vào `apps/web/.env.local`:

```bash
ZALO_BOT_TOKEN=
ZALO_BOT_ID=
ZALO_WEBHOOK_SECRET=
ZALO_WEBHOOK_ALLOW_UNSIGNED=0
ZALO_PUBLIC_URL=          # để trống thì dùng HARAVAN_PUBLIC_URL
```

- Chưa có `ZALO_BOT_TOKEN` ⇒ M31 hiển thị **UNVERIFIED**; vẫn quét QR và dán tin được, nhưng không có tin tự động.
- Webhook cần trỏ tới `https://<public-url>/api/zalo/webhook`.
- `ZALO_WEBHOOK_SECRET` bắt buộc để nhận webhook; thiếu secret ⇒ endpoint trả `503`.
- Chữ ký được kiểm tra theo `X-Zalo-Signature` / `X-Zalo-OA-Signature` (HMAC-SHA256 hex hoặc base64).
- Chỉ dùng `ZALO_WEBHOOK_ALLOW_UNSIGNED=1` khi thử nội bộ, không dùng ở môi trường thật.
- Để ghi phiếu Haravan vẫn cần `HARAVAN_ALLOW_WRITE=1` như M30.

### kiểm tra trạng thái

```bash
curl http://localhost:5173/api/zalo/status
curl http://localhost:5173/api/zalo/events
```

`status` trả `configured`, `official` (`ZALO_BOT` hoặc `UNVERIFIED`), `webhookUrl`, `lastEventAt`, `eventCount`. Không lộ token.

---

## 3. Quy trình sử dụng

1. **Quét QR nhóm** — chọn *Dán link nhóm*, *Quét camera* (BarcodeDetector) hoặc *Tải ảnh QR* (giải mã offline bằng `jsQR`).
2. **Gán chi nhánh** — mỗi nhóm ↔ một chi nhánh mặc định. Tin có tiêu đề `Chi nhánh 111/261/130` sẽ tự tách nhiều nhánh.
3. **Chính sách tự động** — bật/tắt từng bước:
   - `autoProcess` — đọc tin mới tự động
   - `autoDraft` — tự tạo phiếu nháp (cần `HARAVAN_ALLOW_WRITE=1`)
   - `autoApply` — tự đánh dấu *Đã áp dụng* trong sổ nội bộ (không nhận hàng)
   - `requireExactMapping` — bắt buộc khớp chính xác alias/biến thể
   - `allowWarnings` — cho phép tự động khi chỉ có cảnh báo
   - ngưỡng `maxLines`, `maxTotalQty`, `maxQty`
4. **Kho & chế độ ghi** — chọn kho nguồn/đích Haravan, chế độ *Điều chuyển* hoặc *Điều chỉnh tăng*, người tạo phiếu.
5. **Theo dõi** — tab *Tin nhắn*, *Phiếu*, *Nhật ký*; mở chi tiết để đổi ánh xạ từng dòng, đọc lỗi chặn và trạng thái phiếu Haravan (đã khớp / lệch / trùng).

### Quyết định tự động

| Quyết định | Khi nào |
| --- | --- |
| `AUTO_APPLY` | Đủ điều kiện, đã bật `autoDraft` + `autoApply` |
| `AUTO_DRAFT` | Đủ điều kiện, đã bật `autoDraft` |
| `READY` | Dữ liệu hợp lệ nhưng tự động đang tắt (nhóm/hệ thống) |
| `REVIEW` | Có lỗi chặn, vượt ngưỡng, thiếu kho nguồn, hoặc chưa cho ghi Haravan |
| `REJECT` | Nhóm chưa liên kết, hoặc tin không có dòng sản phẩm |
| `DUPLICATE` | Trùng khoá `UMBO-<ngày>-<chi nhánh>-<hash>` với phiếu đã có |

Chống trùng dùng chính `idempotencyKey` của M30: cùng ngày + chi nhánh + biến thể + số lượng ⇒ cùng khoá. Trước khi tạo nháp, M31 còn đọc lại phiếu Haravan để tìm khoá này trong ghi chú.

---

## 4. Đọc tin nhắn

`parseGroupOrderText(text, fallbackBranch)` xử lý hai dạng:

- **Bảng dán từ Excel/CSV** có tiêu đề `Tên / SL / ORDER` ⇒ dùng `parseTableText` của M30.
- **Chat tự do**, ví dụ:

```text
Đặt hàng ngày 28/11/2025
Chị Lan: Váng 39
[08:15] Váng ko 20
Matcha 10
- Choco: 5 chai
Tổng 74
```

Hỗ trợ `Váng 39`, `Váng: 39 chai`, `- Váng x39`, `Matcha 37 / 39`, bỏ tiền tố người gửi/thời gian, bỏ dòng `Tổng`, `Cảm ơn`, `Ok`… và đọc ngày `dd/mm/yyyy`.

Dòng `Tổng` chỉ dùng để **đối chiếu**, không thay số lượng từng dòng (cùng nguyên tắc M30).

---

## 5. Kiểm thử

```bash
cd apps/web

npx esbuild scripts/check-zalo.ts --bundle --platform=node --format=esm \
  --outfile=scripts/check-zalo.mjs --log-level=warning
node scripts/check-zalo.mjs
```

Bộ kiểm tra bao phủ: đọc/từ chối QR, đọc dòng số lượng, tin chat một & nhiều chi nhánh, bảng Excel, ánh xạ danh mục rút gọn, khoá chống trùng và toàn bộ nhánh quyết định (`REJECT`/`DUPLICATE`/`READY`/`REVIEW`/`AUTO_DRAFT`/`AUTO_APPLY`).

Kiểm thử webhook thủ công:

```bash
# không có secret ⇒ 503
curl -i -X POST http://localhost:5173/api/zalo/webhook -H "Content-Type: application/json" -d "{}"
```

Có secret:

```bash
node -e "const c=require('crypto');const b=JSON.stringify({data:{chat:{id:'g-test'},message:{text:'Váng 10'}}});console.log('sha256='+c.createHmac('sha256',process.env.ZALO_WEBHOOK_SECRET).update(b).digest('hex'))"
```

rồi gửi `POST` với header `X-Zalo-Signature: sha256=<hex>`.

---

## 6. Giới hạn đã biết

- Payload webhook Zalo Bot/OA có thể khác nhau theo phiên bản; bộ đọc hỗ trợ nhiều khoá phổ biến (`chat.id`, `group_id`, `message.text`…) và **bỏ qua an toàn** sự kiện không phải tin nhắn văn bản.
- Khi chưa có token/webhook, trạng thái là **UNVERIFIED** — không tuyên bố “đã tự động 100%” mà chỉ chạy chế độ QR + dán tay.
- Sự kiện webhook giữ trong bộ đệm ngắn (200 sự kiện) ở tiến trình Vite; khởi động lại sẽ mất. Đây là thiết kế cố ý để không lưu dữ liệu Zalo ngoài phạm vi cần thiết.
- Phiếu vẫn là **nháp**; việc nhận hàng/xác nhận tồn do con người thực hiện trên Haravan.
