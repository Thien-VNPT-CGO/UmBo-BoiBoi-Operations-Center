# M32 — Quản lý Tổng hợp Zalo

Phân hệ `/zalo-hub` gộp **toàn bộ tài khoản Zalo cá nhân** vào một hộp thư duy nhất để nhân viên
chat trực tiếp mà không phải đổi tài khoản trên điện thoại hay mở nhiều cửa sổ Zalo Web.

```
Admin (M10 · IAM)
  └─ tạo tài khoản nhân viên + gán vai trò
       ├─ Quản lý kênh Zalo
       │    ├─ kết nối / gỡ kênh Zalo bằng QR
       │    ├─ phân công hội thoại cho nhân viên sale
       │    └─ cấu hình ca làm theo kênh
       └─ Nhân viên chat Zalo
            └─ chỉ thấy hội thoại được phân công, trả lời trong hộp thư
```

## 1. Phạm vi và nguyên tắc dữ liệu

- **Nguồn sự thật:** cầu nối `apps/zalo-bridge` (zca-js) giữ tài khoản, hội thoại và tin nhắn.
- **Web không đăng nhập Zalo, không giữ cookie.** Web chỉ gọi HTTP + SSE tới cầu nối.
- **Bản triển khai dùng chung cầu nối trên VPS:** nginx chuyển tiếp `/zalo-bridge/*` qua HTTPS cùng
  tên miền; token do `/api/auth/bridge` cấp cho phiên đăng nhập có quyền xem M32. Nhờ vậy Admin và
  Quản lý kênh Zalo kết nối được từ bất kỳ máy nào, không phụ thuộc máy nào đang chạy Node.
  Chạy cục bộ `127.0.0.1:4321` vẫn được hỗ trợ khi máy chủ không cấu hình `ZALO_BRIDGE_URL`.
- **Không dựng dữ liệu mẫu.** Chưa bật cầu nối ⇒ hộp thư trống kèm hướng dẫn; chưa kết nối kênh ⇒
  nút “Kết nối Zalo”.
- **Phân công và ca làm dùng chung:** lưu ở máy chủ (`/api/auth/zalo-config`, trong kho xác thực) để
  admin, quản lý kênh và nhân viên chat đăng nhập ở máy nào cũng thấy cùng một cấu hình. `localStorage`
  (`umbo-zalo-config-v1`) chỉ còn là bản đệm ngoại tuyến; lần đầu mở sau khi cập nhật, cấu hình đang có
  trên máy quản lý được đẩy lên máy chủ. Tài khoản/hội thoại đệm trong `umbo-zalo-cache-v1` để lần mở
  sau có ngữ cảnh.
- **M31 và M32 tách biệt:** M31 chỉ dùng webhook Zalo Bot/OA + QR nhóm, không đăng nhập tài khoản cá nhân.
  M32 mới là nơi kết nối tài khoản Zalo cá nhân, có cảnh báo rủi ro rõ ràng.

## 2. Phân quyền

### Vai trò mới

| Vai trò | Phạm vi | Quyền chính | Ghi chú |
| --- | --- | --- | --- |
| **Quản lý kênh Zalo** | Kênh Zalo được giao | `zalo.accounts.connect`, `zalo.channels.manage`, `zalo.shifts.manage`, `zalo.inbox.viewAll`, `zalo.inbox.assign`, `zalo.inbox.reply` | Không có `iam.manage`: không tự tạo tài khoản hệ thống |
| **Nhân viên chat Zalo** | Hội thoại được phân công | `zalo.inbox.reply` | Không xem hội thoại đã giao cho người khác |

Admin vẫn giữ toàn quyền (đã có `M32` trong danh sách module và toàn bộ quyền `zalo.*`).

### Ma trận thao tác

| Thao tác | Quyền | Admin | Quản lý kênh | Nhân viên chat |
| --- | --- | :---: | :---: | :---: |
| Tạo tài khoản nhân viên | `iam.manage` | ✅ | — | — |
| Quét QR thêm kênh | `zalo.accounts.connect` | ✅ | ✅ | — |
| Đặt nhãn, làm mới, đồng bộ, ngắt kênh | `zalo.channels.manage` | ✅ | ✅ | — |
| Xem mọi hội thoại | `zalo.inbox.viewAll` | ✅ | ✅ | — |
| Xem hội thoại được giao | `zalo.inbox.reply` | ✅ | ✅ | ✅ |
| Phân công / bỏ phân công | `zalo.inbox.assign` | ✅ | ✅ | — |
| Trả lời hội thoại | `zalo.inbox.reply` | ✅ | ✅ | ✅ |
| Thêm / sửa / xoá ca làm | `zalo.shifts.manage` | ✅ | ✅ | — |

Quyền được cấp trong **M10 · IAM** bằng ma trận tick theo vai trò hoặc quyền riêng của tài khoản.
Thiếu quyền, thao tác bị chặn kèm toast và ghi audit `permission.denied`.

## 3. Các màn hình

### Hộp thư

- Cột trái: tìm kiếm, lọc theo kênh, danh sách hội thoại (avatar, tin cuối, số chưa đọc, kênh nhận,
  nhân viên phụ trách).
- Cột giữa: khung chat theo bố cục Zalo
  - bong bóng trái/phải, tên người gửi trong nhóm, gộp tin cùng người trong 5 phút;
  - chia ngày “Hôm nay / Hôm qua / dd/mm/yyyy”;
  - trích dẫn, ảnh, video, thoại, nhãn dán, tệp, liên kết, vị trí, danh thiếp, thông báo hệ thống;
  - rê chuột lên tin nhắn: thanh tác vụ **Trả lời · Cảm xúc nhanh · Thu hồi · Tuỳ chọn**;
  - bấm ảnh mở **trình xem ảnh toàn màn hình** (mũi tên ←/→, dải ảnh thu nhỏ, Ctrl+lăn để phóng to);
  - chọn được **nhiều ảnh một lần**; từ 2 ảnh liên tiếp trở lên được gom thành lưới ảnh gọn (như album
    Zalo) để khung chat không bị trôi tin, ảnh lẻ vẫn hiển thị như cũ;
  - chuột phải: 6 cảm xúc nhanh, trả lời, sao chép, xem/tải ảnh, ghim tin, thu hồi, xoá khỏi máy;
  - đầu khung chat: tìm tin trong hội thoại, dải tin đã ghim, gọi thoại/video (chỉ nhắc mở app Zalo), ẩn/hiện cột thông tin;
  - ô soạn tin Enter để gửi, Shift+Enter xuống dòng, gửi trạng thái đang nhập, gửi ảnh và tệp thật qua cầu nối (tối đa 8 MB).
- Cột phải (desktop): thông tin hội thoại, kênh nhận, phân công, ca trực hiện tại.
- **Trên điện thoại (< 1024px):** hộp thư và khung chat là hai màn hình riêng như ứng dụng Zalo. Chạm
  một khách để mở chat phủ toàn màn hình; nút **←** ở đầu khung chat quay lại danh sách khách để chọn
  người khác chat tiếp. Bảng thông tin hội thoại cũng mở thành màn hình riêng có nút quay lại. Trên máy
  nhỏ, hộp thư tràn hai mép màn hình và cao đúng phần còn lại của màn hình (đo theo tiêu đề trang, thẻ
  cảnh báo) nên danh sách khách luôn đủ chỗ. Danh sách khách có tìm kiếm + chọn kênh trên cùng một hàng,
  hội thoại chưa đọc in đậm; giữ tin nhắn để mở menu Trả lời/Cảm xúc/Ghim/Thu hồi. Thanh tiêu đề và ô soạn
  tin chừa vùng an toàn tai thỏ/thanh home, ô nhập dùng cỡ chữ 16px để iOS không tự phóng to khi gõ.
- Nhân viên chat không có `zalo.inbox.viewAll` thấy: hội thoại được phân công cho mình + hội thoại chưa
  phân công thuộc kênh trong ca làm của mình. Chưa được xếp ca nào thì xem mọi kênh (để tài khoản mới
  không bị hộp thư trống); hội thoại đã giao cho nhân viên khác vẫn bị ẩn.

### Kênh & tài khoản

- Danh sách kênh kèm trạng thái thật (`CONNECTED`, `DEGRADED`, `EXPIRED`…), số hội thoại, tin chưa đọc.
- **Thêm kênh:** mở modal QR. Bấm **Tạo mã QR** cho tài khoản thứ nhất rồi **Thêm mã QR** để mở tiếp
  nhiều mã song song — mỗi mã quét bằng điện thoại đang đăng nhập chính tài khoản đó. Tất cả phiên
  được đăng nhập và nghe tin **cùng lúc**, sau đó gộp chung vào hộp thư M32.
- Nhãn nội bộ đặt riêng cho từng mã; mã tự gia hạn khi hết hạn, có nút **Tạo lại** trên từng thẻ.
- **Làm mới:** nạp bạn bè + nhóm từ Zalo.
- **Đồng bộ:** xin lịch sử 30 ngày từ điện thoại (cần xác nhận trên máy). Cầu nối cũng **tự đồng bộ
  30 ngày ngay sau khi quét QR** và 7 ngày định kỳ khi kết nối/khôi phục phiên; tiến trình hiện ngay trên
  thẻ kênh (đang lấy hội thoại, đang tải tin x/y, chờ xác nhận trên điện thoại) kèm thanh tiến độ và lần
  đồng bộ gần nhất. Tin cũ hơn nữa dùng nút **Tải thêm tin cũ** trong khung chat.
- **Ngắt:** dừng listener, xoá phiên và bộ đệm của kênh trên cầu nối. Không ảnh hưởng ứng dụng Zalo.
- **Tự kết nối lại:** khi socket bị Zalo đóng (đổi thiết bị, mạng chập chờn), cầu nối tự đăng nhập lại
  bằng cookie đã lưu — 5 lần, giãn 15 giây → 5 phút. Nếu vẫn thất bại, kênh chuyển `EXPIRED` và cần quét QR lại.

### Proxy tĩnh cho từng kênh

- **Vì sao:** cầu nối chạy trên máy chủ/VPS nên mọi request tới Zalo mang IP của máy đó. Proxy tĩnh giúp
  che IP datacenter và giữ nguyên “vị trí” của tài khoản giữa các lần đăng nhập.
- **Thêm kênh:** trong modal QR mở mục **Proxy tĩnh cho tài khoản**, nhập giao thức (HTTP/HTTPS), host/IP,
  cổng, tên đăng nhập/mật khẩu (nếu có), bấm **Kiểm tra proxy** để xem IP thoát + độ trễ, rồi tạo mã QR.
  Mã QR được tạo **qua proxy đó**; proxy lỗi thì cầu nối báo lỗi và **không** tạo mã thay vì quay về IP máy chủ.
- **Kênh đã có phiên:** nút **Proxy** trên thẻ kênh mở hộp thoại cấu hình. **Lưu** chỉ ghi cấu hình (áp dụng
  ở lần khôi phục/kết nối lại kế tiếp); **Lưu & kết nối lại** áp dụng ngay bằng cookie đã lưu (không xoá hội
  thoại). **Tắt proxy** để quay về IP máy chủ.
- Proxy được áp dụng cho **cả HTTP API lẫn WebSocket** của zca-js (đăng nhập QR, gửi/nhận tin, đồng bộ lịch sử).
  Mật khẩu proxy chỉ lưu trong tệp phiên `apps/zalo-bridge/.data/sessions/*.json` (quyền `600`), API chỉ trả
  `hasPassword`, không bao giờ trả mật khẩu hay ghi vào log.
- **Chọn proxy:** HTTP/HTTPS tĩnh IPv4 Việt Nam (residential hoặc 4G/LTE), một IP riêng cho một tài khoản,
  hỗ trợ `CONNECT` + WSS, độ trễ thấp, cố định lâu dài. Tránh proxy free, proxy xoay và proxy datacenter dùng chung.
  Đổi proxy liên tục hoặc đổi giữa phiên còn rủi ro hơn để nguyên IP máy chủ.
- **Giới hạn:** proxy chỉ giảm một tín hiệu bị quét. zca-js vẫn là API không chính thức nên Zalo có thể kiểm tra
  fingerprint/hành vi (tốc độ gửi, thêm bạn hàng loạt) và khoá tài khoản. SOCKS5 chưa hỗ trợ.

### Nhân viên & ca làm

- Danh sách nhân viên, vai trò, số hội thoại đang phụ trách, số ca, trạng thái “Đang trực”.
- **Chỉ nhân viên có vai trò “Nhân viên chat Zalo” mới có ca làm.** Các vai trò còn lại (Admin, Quản lý kênh
  Zalo, nhân viên bộ phận khác) không được chọn và không hiển thị ca; ca cũ nếu có cũng bị bỏ qua.
- Ca làm gồm: nhân viên, kênh áp dụng (bỏ trống = mọi kênh), thứ trong tuần, giờ bắt đầu/kết thúc,
  ghi chú, bật/tắt.
- **Áp dụng ca:** nhân viên chat có ít nhất một ca đang bật cho kênh đó sẽ **chỉ gửi được tin trong ca**;
  ngoài giờ ô soạn bị khoá kèm nhắc nhở. Nhân viên chưa có ca nào cho kênh thì không bị giới hạn.
  Ca qua đêm (giờ kết thúc nhỏ hơn giờ bắt đầu) được tính liền mạch sang ngày hôm sau; kết thúc `00:00`
  nghĩa là hết ngày. Admin/Quản lý kênh có `zalo.inbox.viewAll` không bị chặn bởi ca để còn xử lý khẩn cấp.
- Chỉ người có `zalo.shifts.manage` mới thêm/sửa/xoá; người khác xem read-only.

### Cầu nối

- Trạng thái, phiên bản, số tài khoản, số listener, lần kiểm tra gần nhất.
- Đổi địa chỉ cầu nối (khi chạy cổng khác), nút kiểm tra, copy URL.
- Hướng dẫn `cd apps/zalo-bridge && npm install && npm start`.
- Cảnh báo bảo mật và liên kết `/health`.

## 4. Cài đặt

### Cầu nối

```bash
cd apps/zalo-bridge
npm install
npm start
# http://127.0.0.1:4321/health
```

Chi tiết biến môi trường, API và xử lý sự cố: [`apps/zalo-bridge/README.md`](../apps/zalo-bridge/README.md).

Bản chạy trên VPS: cầu nối do systemd `zalo-bridge` quản lý, dữ liệu ở `/var/lib/umbo-zalo`, nginx
chuyển tiếp `/zalo-bridge/*` → `127.0.0.1:4321`. Cấu hình `apps/web/.env` trên máy chủ:

```bash
ZALO_BRIDGE_URL=/zalo-bridge
ZALO_BRIDGE_TOKEN=<cùng token với /opt/umbo-ops/zalo-bridge.env>
```

### Web

Mặc định (khi máy chủ chưa cấu hình) web gọi `http://127.0.0.1:4321`. Nếu cầu nối ở cổng khác:

```bash
# apps/web/.env.local
VITE_ZALO_BRIDGE_URL=http://127.0.0.1:4322
```

Hoặc đổi trực tiếp trong tab **Cầu nối** (lưu vào `localStorage` của trình duyệt). Khi máy chủ đã
cấu hình cầu nối dùng chung, web tự chuyển sang `/zalo-bridge` và lấy token qua `/api/auth/bridge`.

Nếu cầu nối đặt `ZALO_BRIDGE_TOKEN`, cấu hình thêm `VITE_ZALO_BRIDGE_TOKEN` hoặc
`localStorage["umbo-zalo-bridge-token"]` rồi tải lại trang (không cần khi dùng cầu nối trên máy chủ).

### Cấp quyền lần đầu

1. Admin vào **M10 · IAM**, tạo tài khoản cho nhân viên (bắt buộc MFA với vai trò nhạy cảm).
2. Gán vai trò **Quản lý kênh Zalo** hoặc **Nhân viên chat Zalo**.
3. Quản lý kênh đăng nhập → **M32** → kết nối kênh bằng QR → phân công hội thoại → xếp ca.
4. Nhân viên chat đăng nhập → thấy hội thoại được giao và hội thoại mới trên kênh trong ca làm.

## 5. Luồng dữ liệu

```
Zalo (điện thoại/Web) ⇄ zca-js listener ⇄ apps/zalo-bridge (VPS)
                                           │ HTTP + SSE (127.0.0.1:4321)
                                           ▼
                                  nginx /zalo-bridge/* (HTTPS cùng tên miền)
                                           ▼
                                  M32 /zalo-hub (React)
                                           │
                             /api/auth/zalo-config (phân công, ca làm — dùng chung)
                                           │
                             localStorage (bản đệm + nhãn kênh)
```

- **Phân công & ca làm dùng chung:** sau khi đăng nhập, web gọi `GET /api/auth/zalo-config` để nạp cấu
  hình từ máy chủ; thay đổi của người có quyền được gửi lại bằng `POST` (bản vá: `null` = bỏ phân công /
  xoá ca). Nhờ vậy nhân viên chat ở máy khác thấy đúng hội thoại được giao thay vì hộp thư trống.

- Tin mới: listener → chuẩn hoá → lưu bộ đệm → SSE `message` → reducer `ZALO_PUSH_MESSAGE` (sắp theo thời gian, giữ 5000 tin/hội thoại).
  Listener bật `selfListen` nên tin do chính tài khoản gửi từ điện thoại/Zalo Web cũng vào hộp thư chung
  (hiện là “Bạn”), tránh thiếu nửa cuộc trò chuyện. `/health` có `messagesReceived`/`lastMessageAt` để kiểm tra kênh realtime.
- Dự phòng khi SSE bị proxy/mạng chặn: trang M32 tự tải lại tin của hội thoại đang mở mỗi 15 giây (chỉ khi tab đang hiển thị).
- Tin cũ đẩy bù khi listener kết nối lại (`old_messages`) cũng đi qua cùng pipeline và chống trùng theo `msgId`.
- **Bù lịch sử hội thoại:** khi hội thoại chưa có tin mà nhận tin đầu tiên, cầu nối gọi
  `listener.requestOldMessages()` một lần; mở hội thoại còn ít tin thì web tự gọi
  `POST /messages/backfill` (3 trang) để nạp thêm.
- **Tải lịch sử sâu (như Zalo Web):** nút **Tải thêm tin cũ** / **Tải toàn bộ lịch sử** →
  `POST /messages/backfill`. Cầu nối dùng dịch vụ **cloud message** của Zalo
  (`getCloudMessage(threadId, lastMsgId, { isOld })`) — chính API Zalo Web gọi khi kéo lên —
  mỗi trang ~50 tin, lặp theo con trỏ `lastMsgId` tới khi `hasMore = 0` hoặc chạm
  `ZALO_MAX_MESSAGES` tin/hội thoại (mặc định **5000**, tối đa 20000). Nếu dịch vụ cloud không
  trả (một số hội thoại cũ), tự quay về `requestOldMessages` + sự kiện `old_messages`.
- **Vì sao trước đây thiếu tin:** Zalo không có API trả toàn bộ kho lịch sử trong một lần; gói
  `syncMessages` chỉ nhả vùng gần đây và cần điện thoại xác nhận. Bản cũ còn phân loại tin đồng bộ
  theo `msgType` dạng số (không cùng bảng với Zalo Web) nên nhiều tin bị bỏ trắng. Nay loại tin được
  suy từ nội dung/`meta.attachs`, và các bản ghi sync rỗng rác được dọn khi khởi động.
- **Đồng bộ từ điện thoại:** ngay sau khi quét QR, cầu nối tự gọi `syncMessages()` cho **90 ngày**
  gần nhất (`ZALO_FIRST_SYNC_DAYS`); các lần sau lấy bù 7 ngày (`ZALO_AUTO_SYNC_DAYS`) nếu quá 6 giờ.
  Kênh đã đồng bộ nông từ bản cũ sẽ tự nâng một lần lên mốc sâu (tối đa 1 lần/ngày, đánh dấu
  `deepSyncedAt` khi thành công). Phát SSE `sync` để web hiện tiến độ; kết quả ghi vào bộ đệm và cập nhật
  tin cuối. Tin đồng bộ **không** phát từng tin qua SSE (tránh ngập khi có hàng nghìn tin) — web nạp lại
  hội thoại đang mở khi nhận `sync: done`. Sau khi đồng bộ, cầu nối tra tên người gửi và tên/ảnh hội thoại
  còn mang tên tạm bằng id. Điện thoại phải mở Zalo và có thể phải bấm xác nhận. Lần thành công gần nhất
  lưu ở `lastSyncedAt`; lỗi lưu ở `syncError` và tự thử lại (lần đầu ~3 phút, các lần sau 2 giờ). Gói đồng
  bộ nén **zstd**: Node 22.15+ giải nén sẵn, Node cũ hơn cần gói `fzstd` (khai báo trong
  `apps/zalo-bridge/package.json`).
- Tin bị thu hồi: SSE `message:removed` → reducer `ZALO_REMOVE_MESSAGE`, đồng thời cập nhật lại tin cuối hội thoại.
- Gửi tin: web `POST /messages` → zca-js gửi Zalo → trả tin đã chuẩn hoá; SSE cũng phát lại, reducer
  chống trùng theo `id`.
- Đã đọc: `POST /messages/read` + reducer `ZALO_MARK_READ`.
- Đồng bộ lịch sử: `POST /accounts/:id/sync` → chuẩn hoá `syncMessages` → ghi bộ đệm → SSE `conversations`.
- Khôi phục sau khởi động: `loadSessions()` đọc `.data/sessions/*.json`, `login()` lại và mở listener.

## 6. Mô hình dữ liệu web

| Kiểu | Ý nghĩa |
| --- | --- |
| `ZaloAccount` | Tài khoản Zalo: uid, tên, avatar, trạng thái, nhãn nội bộ |
| `ZaloConversation` | Hội thoại: kênh, threadId, loại user/group, tên, avatar, tin cuối, chưa đọc |
| `ZaloMessage` | Tin đã chuẩn hoá: loại, văn bản, tệp, người gửi, trích dẫn, thời điểm gốc |
| `ZaloAssignment` | Ai phụ trách hội thoại, do ai gán, lúc nào |
| `ZaloShift` | Ca làm: nhân viên, kênh, thứ, giờ, trạng thái |
| `ZaloBridgeState` | Trạng thái cầu nối, URL, lần thấy cuối, lỗi |

Reducer M32: `ZALO_BRIDGE`, `ZALO_SET_ACCOUNTS`, `ZALO_UPSERT_ACCOUNT`, `ZALO_REMOVE_ACCOUNT`,
`ZALO_SET_CONVERSATIONS`, `ZALO_UPSERT_CONVERSATION`, `ZALO_SET_MESSAGES`, `ZALO_PUSH_MESSAGE`,
`ZALO_ASSIGN`, `ZALO_UNASSIGN`, `ZALO_SHIFT_SAVE`, `ZALO_SHIFT_DELETE`, `ZALO_MARK_READ`,
`ZALO_REMOVE_MESSAGE`.
Các action phân công/ca làm kiểm tra quyền trong cả store và UI.

## 7. Bảo mật & rủi ro

- Cầu nối dùng chung bind `127.0.0.1` trên VPS; chỉ nginx (HTTPS cùng tên miền) chuyển tiếp
  `/zalo-bridge/*`. Mọi request phải kèm `X-Bridge-Token`; token chỉ cấp cho phiên đăng nhập có
  quyền xem M32 qua `/api/auth/bridge`, không nhúng vào bundle.
- Cookie Zalo nằm trong thư mục dữ liệu của cầu nối (`ZALO_BRIDGE_DATA_DIR`, mặc định
  `/var/lib/umbo-zalo` khi chạy trên máy chủ), không nằm trong bundle hay localStorage.
- Không commit dữ liệu cầu nối; sao lưu cẩn thận vì tệp phiên tương đương quyền đăng nhập.
- zca-js **không phải API chính thức**. Zalo có thể yêu cầu xác minh, cảnh báo hoặc khoá tài khoản.
  Không dùng để spam, không đăng nhập tài khoản không thuộc quyền quản lý.
- Chạy trên máy chủ nghĩa là phiên Zalo được tạo từ IP máy chủ — rủi ro bị Zalo cảnh báo cao hơn
  chạy trên máy cá nhân. Cân nhắc dùng tài khoản phụ hoặc chấp nhận rủi ro trước khi kết nối.
- Trang web chỉ chặn quyền phía client; token cầu nối là ranh giới thật ở phía máy chủ.

## 8. Kiểm thử chấp nhận

1. `cd apps/zalo-bridge && npm install && npm start` → `GET /health` trả `ok: true`.
2. Mở **M32** khi cầu nối tắt → banner “Cầu nối chưa chạy”, không có dữ liệu giả.
3. Bật cầu nối → **Thêm kênh** → tạo 2 mã QR cùng lúc → quét mỗi mã bằng một điện thoại → cả hai
   tài khoản xuất hiện `CONNECTED` thành hai kênh riêng; tab Kênh hiển thị đúng.
4. Gửi tin từ điện thoại khác → hộp thư cập nhật ngay, số chưa đọc tăng.
5. Mở hội thoại → tin cũ hiển thị đúng thứ tự, ảnh/tệp/trích dẫn đúng loại.
6. Trả lời trong M32 → tin đến Zalo; Enter gửi, Shift+Enter xuống dòng.
7. Gán hội thoại cho nhân viên chat → đăng nhập tài khoản đó chỉ thấy hội thoại được giao.
8. Tài khoản không có `zalo.inbox.reply` → ô soạn bị khoá, có nhắc quyền.
9. Thêm ca làm → tab Nhân viên hiển thị “Đang trực” đúng khung giờ.
10. Nhân viên chat có ca cho kênh, thử gửi ngoài giờ → ô soạn khoá, báo “Ngoài ca làm”; trong giờ gửi được.
11. **Ngắt** kênh → phiên và bộ đệm biến mất, quét lại được.
12. Đăng nhập **Quản lý kênh Zalo** trên một máy khác → M32 thấy cầu nối dùng chung trực tuyến,
    không cần cài gì trên máy đó, và quét QR kết nối được kênh mới.
13. `npm run build` trong `apps/web` → PASS (TypeScript strict).

## 9. Giới hạn đã biết

- Chưa gửi được nhãn dán/vị trí/danh thiếp/tin thoại từ web (nhận về vẫn hiển thị); ảnh &amp; tệp gửi được tối đa 8 MB.
- Tin trả lời (trích dẫn) khi gửi từ web chỉ hiển thị phía web; Zalo nhận nội dung văn bản thuần.
- Ghim tin và “xoá khỏi máy” lưu trên trình duyệt, chưa đẩy lên Zalo.
- Phân công/ca làm chưa đồng bộ giữa nhiều máy; mỗi trình duyệt giữ bản riêng.
- Zalo **không có API trả toàn bộ kho lịch sử trong một lần**: `syncMessages` chỉ nhả vùng gần đây và cần
  điện thoại xác nhận; tin cũ sâu hơn lấy bằng cách phân trang **cloud message** (`getCloudMessage`) —
  đúng cách Zalo Web tải khi kéo lên. Vì vậy hội thoại mới mở có thể chỉ vài tin, bấm **Tải toàn bộ lịch sử**
  trong cột thông tin (hoặc kéo lên tới nút **Tải thêm tin cũ**) để lấy sâu dần tới 5000 tin.
- Điện thoại đang đăng nhập phải **mở Zalo và online** trong lúc đồng bộ/đồng bộ sâu; Zalo có thể hỏi xác nhận.
- Bộ đệm giới hạn `ZALO_MAX_MESSAGES` tin/hội thoại (mặc định 5000). Muốn giữ nhiều hơn, đặt biến môi trường
  này khi chạy cầu nối (tối đa 20000) — tệp `.data/state.json` sẽ lớn tương ứng.
- Chưa có thông báo đẩy khi tab đóng; chỉ cập nhật khi trang mở và SSE còn sống.
- Một cầu nối dùng chung cho cả công ty; chưa hỗ trợ nhiều cầu nối/load-balancing. Cầu nối cục bộ
  trên từng máy vẫn chạy được nếu máy chủ không đặt `ZALO_BRIDGE_URL`.
