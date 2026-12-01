# Kết nối Haravan — lấy dữ liệu thật (chỉ đọc)

**Mục tiêu:** nạp đơn hàng, khách hàng và danh mục sản phẩm thật từ Haravan vào Operations Center, thay cho dữ liệu mẫu, **mà không lộ token** và **không ghi ngược** lên cửa hàng.

Tài liệu này mô tả cách bản dựng `apps/web` kết nối Haravan, cách cấu hình, cách ánh xạ dữ liệu và những giới hạn còn lại.

---

## 1. Nguyên tắc bảo mật

| Nguyên tắc | Cách thực hiện |
| --- | --- |
| Token không xuống trình duyệt | Token chỉ đọc từ `.env.local` trong plugin máy chủ `vite.haravan.ts` |
| Không nhúng token vào bundle | Không dùng tiền tố `VITE_`; mọi biến `VITE_*` đều bị đưa vào mã chạy trên trình duyệt |
| Mặc định chỉ đọc | Proxy chặn `POST/PUT/DELETE` trừ khi đặt `HARAVAN_ALLOW_WRITE=1` |
| Chỉ mở endpoint đã biết | Danh sách cho phép: `orders`, `products`, `customers`, `users`, `shop`, `locations`, `transactions`, `refunds`, `inventory_*`, `collects` |
| Không lộ token trong log | Log chỉ ghi phương thức, đường dẫn, mã HTTP, độ trễ; health trả “vân tay” băm 16 ký tự |
| Tôn trọng giới hạn Haravan | Hàng đợi giữ nhịp ≤ 4 request/giây; đọc header `X-Haravan-Api-Call-Limit` |

> Nếu triển khai thật: đặt proxy sau xác thực nội bộ, dùng kho bí mật (Vault/SSM), xoay token định kỳ và bật allowlist IP của Haravan.

---

## 2. Cấu hình

### 2.1 Tạo token private app trong Haravan

Bạn có **hai kênh bán hàng riêng** — Ụm Bò Milk và Bối Bối. Mỗi thương hiệu nằm trên một cửa hàng Haravan riêng, nên cần **hai private app và hai token**. Nếu cả hai thương hiệu cùng bán trên một cửa hàng Haravan, xem mục 2.3.

Với **từng cửa hàng**:

1. Đăng nhập Haravan Admin của cửa hàng đó bằng **chủ cửa hàng**.
2. Vào **Ứng dụng → Private apps → Create new private app**.
3. Đặt tên gợi nhớ, ví dụ `UmBoMilk Ops Center` / `BoiBoi Ops Center`.
4. Cấp quyền đọc tối thiểu:
   - `com.read_orders` — đơn hàng
   - quyền đọc sản phẩm
   - quyền đọc khách hàng
5. Lưu và sao chép **Token**. Token của cửa hàng nào chỉ dùng cho cửa hàng đó.

### 2.2 Thêm token vào máy chủ

```bash
cd apps/web
copy .env.example .env.local
```

Điền token của từng cửa hàng:

```dotenv
# Ụm Bò Milk
HARAVAN_UMBO_TOKEN=token_private_app_cua_umbo
HARAVAN_UMBO_DOMAIN=ten-store-umbo.myharavan.com

# Bối Bối
HARAVAN_BOI_TOKEN=token_private_app_cua_boi
HARAVAN_BOI_DOMAIN=ten-store-boi.myharavan.com

HARAVAN_API_BASE=https://apis.haravan.com/com
HARAVAN_ALLOW_WRITE=0
HARAVAN_TIMEOUT_MS=20000

# Thời gian thực (tùy chọn, khuyến nghị)
HARAVAN_WEBHOOK_SECRET=secret_lay_tu_haravan_webhooks
HARAVAN_POLL_MS=8000
```

Khởi động lại:

```bash
npm run dev
```

Khi khởi động, terminal sẽ in một dòng cho mỗi cửa hàng:

```
[haravan:umbo] đã nạp token 1a2b3c4d5e6f7788 · https://apis.haravan.com/com · ten-store-umbo.myharavan.com
[haravan:boi]  đã nạp token 9f8e7d6c5b4a3210 · https://apis.haravan.com/com · ten-store-boi.myharavan.com
```

Nếu chưa có token:

```
[haravan] chưa có token — các phân hệ phụ thuộc Haravan tạm khóa, chờ dữ liệu thật.
```

Chỉ cấu hình một cửa hàng cũng hợp lệ: cửa hàng còn lại hiện trạng thái “lỗi/chưa cấu hình” nhưng dữ liệu của cửa hàng đã cấu hình vẫn được nạp.

### 2.3 Trường hợp hai thương hiệu dùng chung một cửa hàng Haravan

Để trống `HARAVAN_UMBO_*` và `HARAVAN_BOI_*`, dùng:

```dotenv
HARAVAN_ACCESS_TOKEN=token_private_app_duy_nhat
HARAVAN_SHOP_DOMAIN=ten-store.myharavan.com
```

Khi đó thương hiệu của mỗi đơn được **suy ra từ SKU/tên sản phẩm** (xem mục 5.1), và mã đơn không bị gắn hậu tố cửa hàng.

---

## 3. Kiến trúc

```
Trình duyệt
  │  GET /api/haravan/umbo/orders.json   (same-origin, không có token)
  │  GET /api/haravan/boi/orders.json
  ▼
Vite middleware  (vite.haravan.ts)
  │  chọn token theo tiền tố cửa hàng
  │  Ụm Bò → Authorization: Bearer <HARAVAN_UMBO_TOKEN>
  │  Bối Bối → Authorization: Bearer <HARAVAN_BOI_TOKEN>
  │  hàng đợi riêng mỗi cửa hàng ≤ 4 req/s · timeout 20s · allowlist đường dẫn
  ▼
https://apis.haravan.com/com/*
  │  JSON gốc
  ▼
src/lib/haravan.ts
  │  chuẩn hóa → Order / Customer / HaravanProductSummary
  │  gộp đơn của hai cửa hàng, gắn hậu tố cửa hàng vào mã đơn
  ▼
AppStore  (HARAVAN_SYNC_OK)
  │
  ├── M02 Đơn hàng     (state.orders)
  ├── M19 Khách hàng   (state.customers)
  └── M11 Kết nối      (HaravanPanel: trạng thái từng cửa hàng, số lượng, xem trước)
```

Điểm vào duy nhất trên trình duyệt là `/api/haravan/*`. Không có lời gọi trực tiếp nào tới `apis.haravan.com` từ React.

> Tương thích cấu hình một cửa hàng: nếu chỉ có một token, có thể gọi `/api/haravan/orders.json` mà không cần tiền tố.

---

## 4. Endpoint đang dùng

Với mỗi cửa hàng, thay `<store>` bằng `umbo` hoặc `boi`:

| Mục đích | Endpoint | Ghi chú |
| --- | --- | --- |
| Kiểm tra cấu hình | `GET /api/haravan/health` | Nội bộ, trả danh sách cửa hàng, không gọi Haravan |
| Kiểm tra một cửa hàng | `GET /api/haravan/<store>/health` | Không gọi Haravan |
| Đơn hàng | `GET /com/orders.json?limit=50&page=1&status=any&order=created_at desc` | Tối đa 50 đơn/trang mỗi cửa hàng |
| Tổng số đơn | `GET /com/orders/count.json?status=any` | Hiển thị “tổng đơn Haravan” theo từng cửa hàng |
| Khách hàng | `GET /com/customers.json?limit=50` | Ánh xạ sang `Customer` |
| Người dùng cửa hàng | `GET /com/users.json?limit=250` | Tra tên người tạo đơn từ `user_id` (chỉ đọc) |
| Sản phẩm | `GET /com/products.json?limit=50` | Chỉ xem trước trong M11 |
| **SSE realtime** | `GET /api/haravan/stream` | Nội bộ; đẩy sự kiện đơn xuống trình duyệt |
| **Webhook nhận đơn** | `POST /api/haravan/<store>/webhook` | Haravan gọi vào; xác thực HMAC-SHA256 |
| Poll dự phòng | `GET /com/orders.json?...&updated_at_min=<10 phút trước>` | Chạy nền mỗi `HARAVAN_POLL_MS` khi chưa có webhook |

Giới hạn chính thức của Haravan: **bucket 80 request, rò 4 request/giây cho mỗi cửa hàng**; vượt sẽ nhận `429` kèm `Retry-After`. Proxy giữ **một hàng đợi riêng cho từng cửa hàng**, nên đồng bộ hai store không tranh hạn mức của nhau.

---

## 5. Ánh xạ dữ liệu

### 5.1 Đơn hàng

| Haravan | Nội bộ | Quy tắc |
| --- | --- | --- |
| `name` (`#100020`) | `Order.id` | Giữ mã người dùng thấy |
| `id` | `Order.haravanId` | Khoá kỹ thuật |
| `line_items[]` | `Order.items[]` | `sku`, `title`, `quantity`, `price` |
| `total_price` | `Order.total` | |
| `financial_status` | `Order.payment` | `paid→PAID`, `partially_paid→PARTIAL`, `refunded/partially_refunded→REFUNDED`, còn lại `UNPAID` |
| `fulfillment_status` | `Order.shipping` | Ưu tiên trạng thái kiện (`carrier_status_code`); không có kiện thì `fulfilled→DELIVERED`, `partial→IN_TRANSIT`, còn lại `NOT_BOOKED` |
| `cancelled_at` / `cancelled_status` | `Order.status = CANCELLED` | |
| `closed_status` / `fulfillment_status=fulfilled` | `Order.status = FULFILLED` | |
| `confirmed_status=confirmed` | `Order.status = PROCESSING` | |
| mặc định | `Order.status = CONFIRMED` | Đơn đã đặt trên Haravan coi như khách đã xác nhận |
| `gateway_code=COD` | `Order.cod = total` | |
| `tags` | `Order.tags[]` | Tách theo dấu phẩy |
| `note` | `Order.note` | |

**Thương hiệu** (`Order.brand`): khi cấu hình hai cửa hàng, thương hiệu được **gán cứng theo cửa hàng** — `HARAVAN_UMBO_TOKEN` → `UMBO`, `HARAVAN_BOI_TOKEN` → `BOIBOI`. Khi dùng chung một cửa hàng, suy ra từ SKU/tên hàng — có `BOI-`, “Bối”, “Bánh”, “Croissant”, “Flan” → `BOIBOI`; còn lại `UMBO`.

**Mã đơn** (`Order.id`): khi có hai cửa hàng, gắn hậu tố để tránh trùng — ví dụ `#100020 · Ụm Bò` và `#100020 · Bối Bối`. Khoá kỹ thuật `Order.haravanId` dạng `umbo:12345`.

**Chi nhánh** (`Order.branchName`): lấy nguyên `location_name` (nơi Haravan xử lý đơn), dự phòng `assigned_location_name`. `Order.branchId` vẫn giữ mã nội bộ suy ra từ tỉnh/thành giao hàng — Hồ Chí Minh → `SG01`, Đà Nẵng → `DN01`, Cần Thơ → `CT01`, còn lại `HN01` — chỉ dùng cho phân quyền/báo cáo nội bộ, không hiển thị thay tên chi nhánh.

**Kênh** (`Order.channelName`): lấy từ `source_name` và đổi sang nhãn Haravan đang hiển thị — `pos` → `POS`, `web` → `Website`, `harasocial` → `Harasocial`, `zalo` → `Zalo`, `facebook`/`instagram`/`shopee`/`lazada`/`tiktok`… giữ đúng tên nền tảng. Giá trị lạ do ứng dụng khác tạo được giữ nguyên, không suy diễn.

**Phụ trách** (`Order.ownerName`): lấy `user_id` (người dùng Haravan tạo/xử lý đơn) rồi tra tên trong `/com/users.json` của đúng cửa hàng. Đơn không có `user_id` hoặc không tra được tên sẽ hiển thị “Chưa ghi nhận người tạo”, không gán đại một nhân viên.

**Rủi ro** (`Order.risk`): ≥ 3.000.000₫ → `HIGH`; ≥ 1.500.000₫ → `MEDIUM`; còn lại `LOW`.

### 5.2 Khách hàng

| Haravan | Nội bộ |
| --- | --- |
| `id` | `Customer.id = HRV-CUS-{store}-{id}` |
| `last_name + first_name` | `Customer.name` |
| `phone`, `email` | giữ nguyên |
| `total_spent` | `Customer.spend` và hạng: ≥5tr Kim cương, ≥2tr Vàng, ≥500k Bạc, còn lại Mới |
| `orders_count` | `Customer.orders` |
| `default_address.province` | `Customer.city` |
| `accepts_marketing` | `Customer.consent` |

Đơn không có khách hàng (đơn POS) tạo khách tạm `HRV-GUEST-{store}-{orderId}`. Khách của hai cửa hàng được giữ riêng, không gộp theo số điện thoại để tránh nhầm hồ sơ.

### 5.3 Sản phẩm

Chỉ lấy `id`, `title`, `variants[0].sku`, `variants[0].price`, `variants[0].inventory_quantity` để **xem trước** trong M11. Danh mục vận hành ở M28 vẫn dùng dữ liệu nội bộ, tránh ghi đè cấu hình giá/lô/version đang chạy.

### 5.4 Vận chuyển & phí ship (M02 · M06)

Dữ liệu vận chuyển lấy nguyên từ đơn Haravan, không suy diễn thêm. `fulfillments[]` là nguồn thật cho kiện giao; `shipping_lines[]` là nguồn thật cho phí khách trả.

| Haravan | Nội bộ | Ghi chú |
| --- | --- | --- |
| `shipping_lines[].price` | `Order.shippingFeeEstimated` | **Phí tạm tính** khách trả khi đặt; tổng các dòng |
| `shipping_lines[].title` / `.code` | `Order.shippingMethod` / `.shippingMethodCode` | Bỏ tiêu đề rỗng hoặc chỉ có dấu chấm |
| `fulfillments[].real_shipping_fee` | `OrderFulfillment.shippingFee` | **Phí chính thức** hãng báo cho từng kiện |
| tổng `real_shipping_fee` | `Order.shippingFeeActual` | Chưa có kiện thì `undefined` (không phải 0) |
| `shippingFeeActual − shippingFeeEstimated` | `Order.shippingFeeGap` | Dương: hãng thu cao hơn phí đã thu của khách |
| `fulfillments[].tracking_company` / `_code` | `OrderFulfillment.carrier` / `.carrierCode` | Ví dụ `SPX Express`, `shopeeexpress` |
| `carrier_service_package_name` | `OrderFulfillment.service` | Gói dịch vụ hãng |
| `tracking_number(s)` / `tracking_url(s)` | `OrderFulfillment.trackingNumber(s)` / `.trackingUrl(s)` | Giữ cả mảng khi một kiện có nhiều mã |
| `carrier_status_name` / `_code` | `OrderFulfillment.carrierStatus` / `.carrierStatusCode` | Xem quy tắc trạng thái bên dưới |
| `carrier_cod_status_name` / `_code` | `OrderFulfillment.codStatus` / `.codStatusCode` | Trạng thái thu hộ |
| `cod_amount` | `OrderFulfillment.codAmount`; tổng vào `Order.codActual` | |
| `ready_to_pick_date`, `picking_date`, `delivering_date`, `delivered_date`, `return_date`, `not_meet_customer_date`, `cancel_date`, `cod_paid_date`, `cod_receipt_date` | Các mốc `OrderFulfillment.*At` | Chỉ nhận giá trị ISO hợp lệ |
| `total_weight`, `package_length/width/height` | `OrderFulfillment.weight` / kích thước | Gram và cm |
| `shipping_address`, `ward`, `district`, `province`, `shipping_phone`, `first_name`/`last_name` | `OrderFulfillment.address` / người nhận | Đơn POS không có địa chỉ đơn thì lấy từ kiện đầu tiên |
| `location_name`, `note`, `shipping_notes`, `sort_code`, `is_insurance`, `insurance_price`, `is_open_box`, `is_drop_off` | Trường tương ứng | Hiển thị khi có |
| `line_items[].quantity` | `OrderFulfillment.itemCount` / `.itemQty` | Số dòng và số món trong kiện |

**Quy tắc phí ship**

- **Tạm tính** chỉ lấy từ `shipping_lines`. Chỉ khi đơn không có dòng phí nào mới suy ra từ chênh lệch `total_price − subtotal_price + total_discounts − total_tax`.
- **Chính thức** là tổng `real_shipping_fee` của các kiện. Haravan trả `0` khi hãng chưa báo phí; hệ thống vẫn hiển thị `0` thay vì bịa số.
- `Order.shippingFee` giữ nghĩa **phí tạm tính** để M09 (doanh thu) không đổi hành vi; `shippingFeeActual` là phí chính thức dùng đối soát.
- Một đơn nhiều kiện: phí chính thức cộng dồn theo kiện, còn phí tạm tính chỉ tính một lần theo đơn.

**Quy tắc trạng thái vận chuyển**

`fulfillments[].status = success` chỉ nghĩa là **tạo kiện thành công**, không phải đã giao. Trạng thái hiển thị suy ra từ `carrier_status_code`:

| Mã hãng | Trạng thái nội bộ |
| --- | --- |
| `readytopick` | `PICKUP_PENDING` |
| `picking` / `picked` | `PICKED_UP` |
| `transit` | `IN_TRANSIT` |
| `delivering` | `DELIVERING` |
| `delivered` | `DELIVERED` |
| `notmeet` / `failed` | `FAILED_DELIVERY` |
| `return` | `RETURNING` / `RETURNED` |
| `cancel` | `CANCELLED` |

Đơn nhiều kiện lấy trạng thái bất thường cao nhất (huỷ → hoàn → thất bại → đã giao → đang giao → chờ lấy).

**Liên kết hãng & tách theo kênh**

- M06 nhóm kiện theo **kênh Haravan** (mỗi cửa hàng là một kênh): số kiện, đã giao, đang đi, cần xử lý, phí tạm tính/chính thức và COD hiển thị riêng từng kênh.
- Link theo dõi ưu tiên `tracking_url` Haravan trả. Nếu thiếu, hệ thống dựng link từ mẫu hãng đã biết (SPX `spx.vn/track`, GHN `donhang.ghn.vn`, GHTK `i.ghtk.vn`) hoặc mở trang tra cứu của hãng.
- Danh mục hãng (tên, website, trang tra cứu, hotline) nằm trong `apps/web/src/lib/shipping.ts`; thêm hãng mới chỉ cần bổ sung một mục vào `CARRIER_DIRECTORY`.
- Bấm tên hãng trong bảng phân bổ hoặc nút **Theo dõi** ở drawer để mở trang vận đơn; nút **Mở trên Haravan** mở đơn gốc trong admin của đúng kênh.

---

## 6. Hành vi đồng bộ & thời gian thực

### 6.1 Nạp dữ liệu

- **Khi mở ứng dụng:** gọi `/health`; nếu đã cấu hình thì tự đồng bộ một lần.
- **Đồng bộ nền dự phòng:** realtime đang sống → quét lại mỗi **2 phút**; mất SSE → **20 giây**; luôn bỏ qua khi tab đang ẩn.
- **Thủ công:** nút **Haravan** ở M02 hoặc **Đồng bộ ngay** ở M11.
- **Hai cửa hàng:** đồng bộ lần lượt từng cửa hàng, mỗi cửa hàng một hàng đợi riêng. Một cửa hàng lỗi **không làm mất** dữ liệu của cửa hàng còn lại.
- **Nguồn duy nhất:** `state.orders` và `state.customers` chỉ chứa dữ liệu thật của tất cả cửa hàng đã kết nối; các module khác đọc cùng nguồn này. Không còn seed/mock.
- **Khi lỗi:** giữ dữ liệu đã đồng bộ gần nhất, hiện banner lỗi + gợi ý khắc phục, không xoá dữ liệu cũ.

### 6.2 Đường realtime

```
Haravan  ──webhook (HTTPS, HMAC-SHA256)──▶  POST /api/haravan/<store>/webhook
                                              │  xác thực chữ ký, khử trùng theo updated_at
                                              ▼
                                        LiveHub (in-memory)
                                              │  SSE: event: order
                                              ▼
Trình duyệt  ◀── EventSource /api/haravan/stream ──  HARAVAN_LIVE → state.orders / state.customers
```

- **Webhook** cho độ trễ gần như tức thời (Haravan gọi ngay khi đơn tạo/cập nhật/huỷ/thanh toán/giao).
- **Poll dự phòng** mỗi `HARAVAN_POLL_MS` (mặc định **8 giây**) đọc `updated_at_min` 10 phút gần nhất, so sánh `id + updated_at` rồi đẩy sự kiện giống webhook. Poll chạy song song, nên **không có webhook vẫn có dữ liệu gần realtime**.
- **Chống trùng:** mỗi cặp `store:id` giữ `updated_at` mới nhất; sự kiện trùng bị bỏ.
- **Đứt kết nối:** `EventSource` tự nối lại (retry 3 giây); trong lúc mất SSE, store chuyển sang `polling` và đồng bộ nền 20 giây.
- **Heartbeat:** comment `: ping` mỗi 15 giây giữ kết nối qua proxy/CDN.
- **Replay:** 20 sự kiện gần nhất được gửi lại ngay khi SSE mở, để giao diện không trống sau khi tải lại trang.

#### Nhật ký vận chuyển realtime

- **Làm đầy webhook:** Haravan có thể gửi đơn rút gọn trong webhook. Proxy tự gọi lại `GET /com/orders/{id}.json` để lấy đầy đủ `fulfillments`, trạng thái hãng, phí ship thật, COD và mã vận đơn trước khi phát sự kiện. Nếu gọi lỗi, dùng payload gốc và client giữ kiện gần nhất thay vì xoá.
- **Mốc lịch sử:** `fulfillmentTimeline()` dựng từ đúng các trường ngày Haravan trả (`created_at`, `ready_to_pick_date`, `picking_date`, `delivering_date`, `delivered_date`, `not_meet_customer_date`, `return_date`, `cancel_date`, `cod_paid_date`, `cod_receipt_date`). Mỗi mốc ghi rõ nguồn **Haravan** hay **hãng vận chuyển**.
- **Chuyển biến quan sát:** mỗi lần `state.orders` đổi (SSE hoặc poll), client so sánh ảnh chụp fulfillment trước/sau và ghi thêm một dòng có diff: trạng thái hãng, mã trạng thái, mã vận đơn, kho xuất, phí chính thức, COD, các mốc giao/hoàn/huỷ. Nhật ký lưu trong `localStorage` (`umbo-shipping-snapshots-v1`, `umbo-shipping-events-v1`, tối đa 40 dòng/kiện) nên không mất khi tải lại trang.
- **Hiển thị:** M06 và drawer đơn M02 dùng chung `ShippingLog`; chip **Realtime SSE** hoặc **Polling Ns** cho biết nhật ký đang cập nhật tức thời hay theo nhịp poll. Mốc mới nhất đứng đầu.
- **Giới hạn dữ liệu nguồn:** Haravan chỉ trả trạng thái hãng **hiện tại**, không trả lịch sử từng lần quét của hãng. Vì vậy nhật ký realtime là các chuyển biến quan sát được trong lúc hệ thống chạy, cộng với các mốc ngày có thật; không suy diễn sự kiện không có dữ liệu.

Trạng thái realtime hiển thị ở M11, M02 và M06:

| Trạng thái | Ý nghĩa |
| --- | --- |
| `off` | Chưa cấu hình Haravan |
| `connecting` | Đang mở SSE |
| `live` | SSE đang mở, nhận sự kiện tức thời |
| `polling` | SSE mất kết nối, đang dùng poll dự phòng |

Trạng thái kết nối trong store:

| Trạng thái | Ý nghĩa |
| --- | --- |
| `DISCONNECTED` | Chưa có token |
| `CHECKING` | Đang kiểm tra cấu hình |
| `SYNCING` | Đang gọi Haravan |
| `CONNECTED` | Đã nạp dữ liệu thật |
| `ERROR` | Lỗi token/mạng/quyền |

### 6.3 Đăng ký webhook Haravan (để có realtime tức thời)

1. Mở **Haravan Admin → Cài đặt → Thông báo → Webhooks → Add webhook** cho **từng cửa hàng**.
2. URL:
   - Ụm Bò Milk: `https://<tên-miền-công-khai>/api/haravan/umbo/webhook`
   - Bối Bối: `https://<tên-miền-công-khai>/api/haravan/boi/webhook`
3. Chọn các chủ đề đơn hàng: `orders/create`, `orders/updated`, `orders/cancelled`, `orders/paid`, `orders/fulfilled`.
4. Copy **webhook authentication secret** vào `apps/web/.env`:
   ```dotenv
   HARAVAN_WEBHOOK_SECRET=secret_haravan_cap
   # hoặc riêng từng cửa hàng
   HARAVAN_UMBO_WEBHOOK_SECRET=...
   HARAVAN_BOI_WEBHOOK_SECRET=...
   ```
5. Khởi động lại dev server.

Proxy xác thực header `X-Haravan-Hmacsha256` = `base64(HMAC-SHA256(secret, rawBody))`. Sai hoặc thiếu chữ ký → `401`, sự kiện không được phát.

#### Có URL HTTPS công khai khi phát triển

Haravan chỉ gọi HTTPS, không gọi `localhost`. Dùng tunnel:

```bash
# Terminal 1
npm run dev

# Terminal 2 (trong apps/web)
npm run tunnel          # cloudflared (tự tải bản portable vào apps/web/tools/)
npm run tunnel:ngrok    # hoặc ngrok nếu đã cấu hình authtoken
```

Script tự ghi `HARAVAN_PUBLIC_URL=https://...` vào `apps/web/.env.local` và in ra đúng 2 URL webhook để dán vào Haravan Admin. M11 cũng hiển thị URL này ngay trong khối “Đồng bộ thời gian thực”.

> URL quick tunnel đổi mỗi lần chạy. Khi đổi, sửa lại webhook trong Haravan Admin. Muốn URL cố định, dùng Cloudflare Named Tunnel hoặc triển khai proxy lên máy chủ có tên miền riêng.
>
> **Mở giao diện qua `http://localhost:5173`, không mở qua URL tunnel.** Tunnel chỉ để Haravan gọi webhook vào; một số proxy (gồm Cloudflare quick tunnel) đệm luồng SSE nên giao diện qua tunnel sẽ chậm. SSE từ trình duyệt tới máy chủ local là trực tiếp.

Kiểm thử nhanh bằng webhook giả:

```bash
node -e "const {createHmac}=require('crypto');const s='secret_haravan_cap';const b=JSON.stringify({id:1,name:'#TEST'});const sig=createHmac('sha256',s).update(Buffer.from(b,'utf8')).digest('base64');fetch('http://localhost:5173/api/haravan/umbo/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Haravan-Hmacsha256':sig,'X-Haravan-Topic':'orders/create'},body:b}).then(r=>r.text()).then(console.log)"
```

Kết quả mong đợi: `{"ok":true,"store":"umbo","topic":"orders/create",...}` và sự kiện xuất hiện ngay trong “Sự kiện gần nhất” ở M11.

#### Mức realtime

| Cấu hình | Độ trễ | Nhãn trên giao diện |
| --- | --- | --- |
| Webhook + SSE | < 1 giây (Haravan gọi ngay) | **Realtime 100%** |
| Chỉ SSE + poll 5 giây | ≤ 5 giây | **SSE · chờ webhook** |
| SSE mất kết nối | ≤ 5 giây (poll) + 20 giây đồng bộ nền | **Polling dự phòng** |

---

## 7. Giao diện

### M11 · Trung tâm kết nối (`/integrations`)

Panel **“Kết nối Haravan · dữ liệu thật”** hiển thị:

- Trạng thái kết nối, badge **Realtime / Polling dự phòng**, nút đồng bộ.
- Hướng dẫn tạo token và mẫu `.env` khi chưa cấu hình (2 cửa hàng).
- Thẻ trạng thái **riêng cho từng cửa hàng**: Ụm Bò Milk / Bối Bối, tên miền, số đơn đã nạp, số khách hàng, tổng đơn Haravan báo, lỗi nếu có.
- Số đơn đã nạp (tổng hợp), số khách hàng, số sản phẩm, độ trễ.
- API base, hạn mức, chế độ chỉ đọc.
- Khối **Đồng bộ thời gian thực**: kênh (SSE/Polling), số sự kiện, cập nhật cuối, nguồn cuối (webhook/poll), nhịp poll, trạng thái webhook, hướng dẫn bật webhook.
- Danh sách **Sự kiện gần nhất** (8 sự kiện): mã đơn, cửa hàng, chủ đề, nguồn, thời điểm.
- 5 đơn mới nhất và 8 sản phẩm xem trước.

### M02 · Đơn hàng (`/orders`)

- Chip **Haravan · realtime** (khi SSE sống) hoặc **Haravan LIVE** hiển thị nguồn dữ liệu thật.
- Nút **Haravan** để đồng bộ ngay.
- KPI đầu tiên đổi thành **Đơn từ Haravan** với thời điểm cập nhật realtime.
- Bảng, bộ lọc, drawer chi tiết dùng dữ liệu thật của cả hai cửa hàng; bộ lọc thương hiệu tách Ụm Bò / Bối Bối.
- Đơn mới/cập nhật chèn ngay vào đầu bảng, đồng thời ghi một dòng vào **Nhật ký hoạt động**.

---

## 8. Xử lý sự cố

| Hiện tượng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `Chưa cấu hình token Haravan` | Thiếu token hoặc chưa khởi động lại | Điền `HARAVAN_UMBO_TOKEN` / `HARAVAN_BOI_TOKEN` trong `.env.local`, chạy lại `npm run dev` |
| Chỉ một cửa hàng được nạp | Cửa hàng còn lại thiếu token hoặc sai token | Mở M11 xem thẻ trạng thái từng cửa hàng; sửa đúng cặp biến `HARAVAN_*_TOKEN` |
| `400 Không xác định được cửa hàng` | Gọi sai tiền tố | Dùng `/api/haravan/umbo/...` hoặc `/api/haravan/boi/...` |
| `401/403` | Token sai, hết hiệu lực, thiếu quyền đọc | Tạo lại token với quyền `com.read_orders` + sản phẩm + khách hàng |
| `429` | Vượt 4 request/giây | Đợi vài giây; giảm số lần đồng bộ; xem header hạn mức |
| `504` | Haravan chậm hoặc mạng máy chủ lỗi | Tăng `HARAVAN_TIMEOUT_MS`, kiểm tra mạng |
| `404` | Sai `HARAVAN_API_BASE` | Mặc định `https://apis.haravan.com/com` |
| Panel báo “chưa có token” dù đã điền | File `.env.local` sai thư mục | Phải nằm trong `apps/web/.env.local` |
| Không thấy đơn nào | Cửa hàng trống hoặc token chỉ đọc bộ phận khác | Kiểm tra trang quản trị Haravan và quyền của private app |

---

## 9. Cổng dữ liệu thật (DataGate)

- Mỗi phân hệ có một định nghĩa nguồn dữ liệu trong `src/lib/dataSources.ts`: nguồn cần có, điều kiện mở khóa và cách kiểm tra.
- `src/components/DataGate.tsx` chặn route khi nguồn chưa có dữ liệu; màn hình khóa nêu rõ nguồn cần, điều kiện và cơ chế tự kích hoạt.
- Trạng thái được tính lại mỗi khi dữ liệu trong kho thay đổi. Khi Haravan trả bản ghi đầu tiên (đơn/sản phẩm/kiện giao), M01/M02/M06/M28 tự mở mà không cần thao tác tay.
- Kho trạng thái không còn seed: `orders`, `customers`, `approvals`, `incidents`, `runs`, `notifications`, `shipments`, `audits`, `activity` đều bắt đầu rỗng.
- Tài khoản khởi tạo duy nhất là **Quản trị hệ thống** (`admin@umbomilk.boiboi.vn`); tài khoản khác do người dùng tạo trong M10, lưu tại `umbo-users-v2`.
- Các phân hệ chưa có bộ nối (tạo vận đơn GHN/GHTK, Zalo, tồn kho, tài chính, AI runtime…) hiển thị trạng thái khóa thay vì số liệu mẫu. M06 đã mở bằng dữ liệu fulfillment Haravan.

### 9.1 Webhook secret

- `HARAVAN_WEBHOOK_SECRET` đặt trong `apps/web/.env.local` (không commit).
- Khi tạo webhook trong Haravan Admin, dán đúng secret này vào ô secret của webhook.
- Nếu secret lệch, máy chủ trả `401` và không phát sự kiện; nếu chưa đặt secret, máy chủ trả `503`.
- Secret có thể đổi bất kỳ lúc nào; sau khi đổi phải cập nhật lại webhook trong Haravan.

---

## 10. Giới hạn hiện tại

- **Chỉ đọc.** Chưa tạo/sửa/huỷ đơn, chưa đồng bộ tồn kho, chưa đẩy giá.
- **Một trang 50 đơn mỗi cửa hàng.** Chưa phân trang toàn bộ lịch sử; cần thêm vòng lặp `page` + `since_id` nếu muốn đối soát đầy đủ.
- **Chưa gộp khách hàng giữa hai cửa hàng.** Cùng một người mua ở cả Ụm Bò và Bối Bối sẽ có hai hồ sơ; cần quy tắc master-data trước khi gộp.
- **Realtime cần webhook công khai.** Webhook Haravan bắt buộc HTTPS công khai; máy local phải dùng tunnel và URL quick tunnel đổi mỗi lần chạy. Không có webhook thì hệ thống vẫn cập nhật trong ≤ 5 giây bằng poll, nhưng để đạt đúng **100%** cần webhook (hoặc triển khai proxy lên tên miền cố định).
- **Vận đơn đọc từ fulfillment Haravan.** M06 dùng `fulfillments[]` của đơn (không gọi thêm API): hãng vận chuyển, mã vận đơn, trạng thái hãng, COD và phí ship chính thức. Chưa có API tạo/huỷ vận đơn nên không thể đẩy đơn sang GHN/GHTK/SPX từ hệ thống.
- **Sản phẩm chỉ đọc.** M28 hiển thị SKU/giá/tồn mẫu đồng bộ từ Haravan, không ghi ngược danh mục.
- **Không có backend thật.** Proxy chạy trong Vite; khi triển khai production phải tách thành dịch vụ riêng có xác thực, kho bí mật và audit.

---

## 11. Việc nên làm tiếp

1. **Webhook Haravan** (`orders/create`, `orders/updated`, `orders/cancelled`, `orders/fulfilled`) thay polling.
2. **Phân trang đầy đủ** theo `since_id`, lưu con trỏ đồng bộ.
3. **Đồng bộ tồn kho** một chiều từ Haravan về M08 (chỉ đọc), có đối soát.
4. **Đẩy trạng thái** từ Operations Center lên Haravan sau khi duyệt — cần bật `HARAVAN_ALLOW_WRITE=1`, idempotency key và audit.
5. **Đối soát COD** giữa Haravan, vận đơn và M09.
6. **Che PII** trong log và ảnh chụp bằng chứng duyệt.

---

## 12. Nghiệm thu nhanh

1. Chưa có token → M11 hiện hướng dẫn, M02 hiển thị trạng thái khóa chờ dữ liệu thật; ứng dụng vẫn chạy.
2. Điền token → khởi động lại → M11 tự chuyển **Đã kết nối** trong vài giây.
3. M02 hiện **Haravan LIVE**, danh sách đơn mang mã Haravan thật (`#…`).
4. Bấm **Haravan** → toast “Đã đồng bộ Haravan”, số đơn/khách hàng cập nhật.
5. Mở chi tiết một đơn → thấy đúng khách hàng, mặt hàng, số tiền.
6. Ngắt mạng → đồng bộ báo lỗi có gợi ý, dữ liệu cũ vẫn còn.
7. Kiểm tra bundle `dist/assets/*.js` **không chứa token**.
