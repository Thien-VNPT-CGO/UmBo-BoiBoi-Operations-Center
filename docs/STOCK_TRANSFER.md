# M30 · Nhập – điều chuyển sữa giữa các cửa hàng

Phân hệ đọc bảng đặt hàng hằng ngày của 3 chi nhánh, ánh xạ tên viết tắt sang
sản phẩm/biến thể Haravan, kiểm tra số lượng rồi **chỉ tạo phiếu nháp**. Hệ thống
không gọi API nhận hàng và không tự thay đổi tồn kho.

## 1. Phạm vi v1

| Hạng mục | Trạng thái |
| --- | --- |
| Dán bảng từ Excel (TSV/CSV) | Có |
| Tải tệp `.csv` / `.tsv` / `.xlsx` / `.xls` | Có |
| Ảnh → OCR | Có, nhưng cần cấu hình `OCR_ENDPOINT` (mặc định trả 501 kèm hướng dẫn) |
| Ánh xạ alias chính xác | Có |
| Kiểm tra số lượng + cảnh báo tổng lệch | Có |
| Lưu nháp nội bộ (localStorage) | Có |
| Tạo phiếu nháp Haravan | Có, cần `HARAVAN_ALLOW_WRITE=1` |
| Tự xác nhận / nhận hàng / cộng tồn | **Không** |

## 2. Chi nhánh

| Mã | Cửa hàng | Từ khoá dò location Haravan |
| --- | --- | --- |
| `111` | 111 Tôn Đản | `111`, `ton dan` |
| `261` | 261 Tô Hiến Thành | `261`, `to hien thanh` |
| `130` | 130 Vạn Kiếp | `130`, `van kiep` |

Khi mở trang lần đầu, hệ thống đọc `/locations.json` và tự gợi ý kho đích nếu
tên/địa chỉ chứa đúng một từ khoá. Người dùng luôn có thể chọn lại tay; lựa chọn
được lưu trên máy.

## 3. Quy tắc số lượng

- Cột **SL** là tồn hiện tại của cửa hàng — chỉ để tham chiếu.
- Cột **ORDER** là số lượng cần nhập. Hệ thống lấy **đúng từng ô**.
- Dòng `Tổng` **không** phải nguồn số liệu. Nếu tổng trên bảng lệch với tổng
  cộng từng dòng, hệ thống cảnh báo nhưng vẫn dùng từng dòng.
- Ô trống, `-`, `—` được hiểu là không nhập.
- `Gạo` và `Chum` bị bỏ qua theo cấu hình.

## 4. Ánh xạ tên viết tắt

Khớp **alias chính xác** trước (đã bỏ dấu, chữ thường, `ko` → `khong`). Chỉ khi
không có alias mới dò theo bộ từ khoá bắt buộc. Không dùng "chứa chuỗi" đơn
thuần, nên các cặp nguy hiểm được tách đúng:

- `Váng` → SỮA BÒ VÁNG MỚI VẮT ÍT NGỌT
- `Váng ko` → SỮA BÒ VÁNG MỚI VẮT KHÔNG ĐƯỜNG
- `Choco` → BÒ CHOCO HẠNH NHÂN
- `CHOCO BÒ NOLA` → THANH BÒ CHOCO NOLA

Danh mục đầy đủ nằm trong `apps/web/src/data/transferCatalog.ts`.

Nếu một dòng khớp nhiều biến thể, dòng đó bị **chặn** cho tới khi người dùng chọn
tay. Lựa chọn tay được lưu theo khoá alias nên lần nhập sau tự áp dụng.

## 5. Hai đường ghi nháp

### 5.1. Qua API (cần private app token)

- **Điều chuyển** — `POST /com/inventories/transfer.json` với kho nguồn và kho
  đích. Tạo phiếu nhưng **không** gọi `/receive.json`, nên tồn kho chưa đổi.
  Trường `user_id` lấy từ lựa chọn “Người tạo phiếu trên Haravan” (mặc định tài
  khoản `Admin` của cửa hàng, đọc từ `/users.json`).
- **Điều chỉnh tăng** — `POST /com/inventories/adjustorset.json`, dùng khi hàng
  vào thẳng kho chi nhánh mà không đi từ kho nguồn.

> Haravan không hỗ trợ điều chỉnh tồn kho qua API cho sản phẩm **combo**, sản
> phẩm quản lý theo **lô/ngày** và sản phẩm có **số lượng thập phân**. Với các
> sản phẩm này, hãy thao tác trên giao diện Haravan.

Mỗi chi nhánh tạo một phiếu riêng. Nội dung ghi chú chứa khoá chống trùng dạng
`UMBO-<ngày>-<chi nhánh>-<hash>`. Trước khi tạo, hệ thống đọc danh sách phiếu
điều chuyển của kho đích; nếu đã có phiếu chứa đúng khoá thì bỏ qua, không tạo
trùng. Sau khi tạo, hệ thống đọc lại phiếu và so từng biến thể/số lượng.

### 5.2. Qua Agent Playwright (không cần token)

Khi không có private app token, dùng agent chạy trên máy:

```powershell
cd apps/agent
npm install
npm start          # http://127.0.0.1:4319
```

Trong `/stock-transfer`, cột phải → thẻ **Agent Haravan**:

1. **Mở cửa sổ Haravan** → đăng nhập một lần trong cửa sổ đó. Phiên lưu ở
   `apps/agent/.data/profile`.
2. **Điền thử (không lưu)** — agent mở form, chọn kho, thêm từng sản phẩm với
   đúng số lượng, chụp ảnh từng bước, rồi đóng. Không tạo gì trên Haravan.
3. **Lưu nháp qua Agent** — chỉ chạy sau khi bấm xác nhận; agent lưu phiếu ở
   trạng thái nháp và không bao giờ bấm “Nhận hàng”.

Agent tìm sản phẩm **theo tên** nên không cần mã biến thể. Khi không có API,
danh mục ánh xạ được dựng từ chính cấu hình alias (19 sản phẩm), đủ để agent
điền form; nút ghi qua API tự động tắt.

Chi tiết cài đặt, cấu hình selector và API nội bộ: `apps/agent/README.md`.

## 6. Cấu hình

Đường API là tuỳ chọn. Không có token thì bỏ qua mục này và dùng Agent Playwright.

Thêm vào `apps/web/.env.local`:

```ini
# Bắt buộc để được phép ghi nháp Haravan qua API (mặc định proxy chỉ đọc)
HARAVAN_ALLOW_WRITE=1

# Bộ OCR tuỳ chọn — không đặt thì tab Ảnh trả 501 kèm hướng dẫn
# OCR_ENDPOINT=https://vi-du-ocr.example.com/v1/ocr
# OCR_API_KEY=...
# OCR_MODEL=...
```

Proxy chỉ mở đúng hai endpoint ghi:

- `POST /inventories/transfer.json`
- `POST /inventories/adjustorset.json`

Mọi đường dẫn ghi khác trả `403` kể cả khi đã bật `HARAVAN_ALLOW_WRITE`.

## 7. Quyền

- Quyền thao tác: `inventory.transfer` — “Tạo phiếu nhập/điều chuyển nháp”.
- Vai trò mặc định có quyền: `Quản trị hệ thống`, `Tổng giám đốc`,
  `Quản lý vận hành`, `Quản lý chi nhánh`, `Nhân viên kho`.
- Người không có quyền vẫn xem và kiểm tra bảng, nhưng nút ghi nháp Haravan bị
  chặn ở tầng `requirePermission`.

## 8. Định dạng bảng được chấp nhận

Hai kiểu bố cục:

1. **Ba bảng xếp dọc** — mỗi bảng có tiêu đề `Chi nhánh 111/261/130` và dòng
   `Tên | SL | ORDER`.
2. **Ba bảng nằm ngang** — mỗi nhóm cột có tiêu đề chi nhánh phía trên; hệ thống
   tự tách nhóm theo cột `Tên` và gán chi nhánh gần nhất.

Nếu bảng không có tiêu đề chi nhánh, chọn “Chi nhánh áp dụng” ở bước 1.

## 9. Kiểm thử

```bash
cd apps/web
npx esbuild scripts/check-transfer.ts --bundle --platform=node --format=esm \
  --outfile=scripts/check-transfer.mjs --log-level=warning
node scripts/check-transfer.mjs
```

Bộ kiểm thử dùng đúng số liệu bảng ngày 28.11.2025: 3 chi nhánh × 21 dòng, xác
nhận tách cột, đọc ORDER, tách `Váng`/`Váng ko`, `Choco`/`Choco Bò Nola`, bỏ qua
`Gạo`/`Chum`, cảnh báo tổng lệch và số dòng cần nhập từng chi nhánh.

Kiểm tra danh mục thật (cần dev server đang chạy):

```bash
node scripts/verify-catalog.mjs
```

Script đọc toàn bộ sản phẩm Haravan của cửa hàng Ụm Bò và xác nhận mỗi alias
khớp **đúng một** biến thể. Biến thể `COMBO 3 THANH BÒ CHOCO NOLA` bị loại trừ
bằng khoá `exclude: ["combo"]`.
