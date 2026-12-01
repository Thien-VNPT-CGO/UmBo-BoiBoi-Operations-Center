# ỤM BÒ MILK — AI Operations Center

Hệ thống vận hành **AI Operations Center** của hai thương hiệu **Ụm Bò Milk** và **Bối Bối**, bám sát `UMBO_MILK_SOFTWARE_MASTER_PROMPT_V3.md` (27 module M01–M27) và bổ sung các module vận hành theo `De_an_Operations_Center_UmBoMilk_BoiBoi.md` — tổng cộng **32 module (M01–M32)**.

- Stack: **Vite + React 18 + TypeScript + Tailwind CSS v4**
- Chuyển động: **Framer Motion**
- Biểu đồ: SVG tự dựng (không phụ thuộc thư viện chart)
- Dữ liệu: **chỉ dữ liệu thật** — Haravan (đơn, khách, sản phẩm) và cấu hình cục bộ; không còn seed/mock trong kho trạng thái
- Kết nối thật: **Haravan chỉ đọc** — đơn hàng, khách hàng, sản phẩm qua proxy máy chủ, token không xuống trình duyệt

> Hệ thống không còn dữ liệu minh hoạ. Phân hệ nào chưa có nguồn thật sẽ hiển thị trạng thái **tạm khóa** kèm điều kiện mở; khi nguồn thật trả bản ghi đầu tiên, phân hệ **tự động mở khóa** (xem `src/lib/dataSources.ts` + `src/components/DataGate.tsx`). Haravan là bộ nối thật duy nhất đang hoạt động; GHN/GHTK, tồn kho, tài chính… chưa có bộ nối nên bị khóa. Zalo có bộ nối **chính thức** ở M31 (webhook Zalo Bot/OA + QR nhóm) và **cầu nối cục bộ** ở M32 (zca-js cho tài khoản Zalo cá nhân do người dùng tự nguyện kết nối). Chưa cấu hình nguồn thì phân hệ ghi rõ trạng thái và không dựng dữ liệu mẫu.

> **Cập nhật theo chức năng:** khi IT sửa/nâng cấp một chức năng, hệ thống hiển thị cảnh báo “IT đang cập nhật”, **chỉ phạm vi được chọn** chuyển sang bảo trì và **tự mở lại khi hết giờ**; mọi chức năng, phân hệ khác vẫn hoạt động bình thường. Xem [`docs/MAINTENANCE_WINDOWS.md`](docs/MAINTENANCE_WINDOWS.md).

---

## 1. Chạy dự án

```bash
cd apps/web
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc -b && vite build
npm run preview  # xem bản build
```

Yêu cầu: Node 20+ (đã kiểm thử với Node 24).

### Kết nối Haravan (tùy chọn)

```bash
cd apps/web
cp .env.example .env.local
# điền token private app cho từng cửa hàng:
#   HARAVAN_UMBO_TOKEN / HARAVAN_UMBO_DOMAIN  → Ụm Bò Milk
#   HARAVAN_BOI_TOKEN  / HARAVAN_BOI_DOMAIN   → Bối Bối
npm run dev
```

- Mỗi thương hiệu là một cửa hàng Haravan riêng → hai private app, hai token. Nếu dùng chung một store, đặt `HARAVAN_ACCESS_TOKEN`.
- Token chỉ nằm ở máy chủ Vite, không nhúng vào bundle trình duyệt.
- Proxy `/api/haravan/<store>/*` mặc định **chỉ đọc**, mỗi cửa hàng có hàng đợi ≤ 4 request/giây riêng.
- **Realtime:** webhook Haravan → SSE xuống trình duyệt (độ trễ < 1 giây) + poll dự phòng 5 giây. Cấu hình:
  ```bash
  npm run tunnel   # terminal thứ hai: tạo URL HTTPS công khai, tự ghi HARAVAN_PUBLIC_URL
  ```
  Sau đó dán 2 URL webhook mà script in ra vào Haravan Admin → Cài đặt → Thông báo → Webhooks, và copy secret vào `HARAVAN_WEBHOOK_SECRET`.
- Vào **M11 Trung tâm kết nối** để xem trạng thái từng cửa hàng, badge **Realtime 100%**, sự kiện gần nhất và hướng dẫn; **M02 Đơn hàng** đổi chip sang **Haravan · realtime**.
- Chi tiết: [`docs/HARAVAN_INTEGRATION.md`](docs/HARAVAN_INTEGRATION.md).

### Xác thực máy chủ (bắt buộc khi public VPS)

Đăng nhập, 2FA và phiên chạy trong tiến trình Vite (`vite.auth.ts`), không lưu mật khẩu trong trình duyệt:

- Kho xác thực: `apps/web/.auth/auth.json` (băm scrypt, bí mật TOTP, phiên, khóa đăng nhập) — đã gitignore, quyền `0600`.
- Phiên: cookie `umbo_sid` `HttpOnly` + `SameSite=Lax` (Secure tự bật khi thấy HTTPS). Không có token phiên nào trong `localStorage`.
- Lần chạy đầu: mở `/login`, nhập **mã khởi tạo** trong `apps/web/.auth/setup-token.txt` (hoặc biến `AUTH_SETUP_TOKEN`) rồi đặt mật khẩu quản trị; sau đó bắt buộc quét QR để đăng ký 2FA.
- Quên mật khẩu: quản trị cấp **mật khẩu tạm** ở M10 → người dùng buộc đổi ở lần đăng nhập kế tiếp. Không gửi mã qua trình duyệt.
- Đặt lại 2FA, cấp mật khẩu tạm, đồng bộ danh bạ đều kiểm tra vai trò **ở máy chủ**; phiên không hợp lệ bị từ chối.
- Nginx chỉ cần proxy toàn bộ `/api/*` (đã có cho Haravan/Zalo) là `/api/auth/*` hoạt động. Không đặt `AUTH_STORE_DIR` trỏ vào thư mục được phục vụ tĩnh.
- Biến môi trường: `AUTH_STORE_DIR`, `AUTH_SETUP_TOKEN`, `AUTH_COOKIE_SECURE` (xem `.env.example`).

---

## 2. Thứ tự thực hiện: Build → Design → Grow → Make → Run

Dự án được triển khai đúng thứ tự 5 giai đoạn:

| Giai đoạn | Nội dung đã hoàn thành |
| --- | --- |
| **BUILD** | Scaffold Vite/React/TS, token hệ thống, type domain, store reducer, router 32 module, bộ component dùng chung (Card, DataTable, charts, Modal, Drawer, Toast…), cổng dữ liệu thật cho từng phân hệ. |
| **DESIGN** | Nhận diện thương hiệu (hồng/trắng/xám), Light/Dark, responsive desktop/tablet/mobile, breadcrumb + home, ⌘K command palette, skeleton/empty/error/stale, motion (riseIn, pulse, ticker, shimmer), hệ thống thông báo + toast. |
| **GROW** | Nhóm thương mại: M02 Đơn hàng, M03 AI Chat Sale ca đêm, M04 Giám sát chat, M05 Website, M19 CRM, M23 Marketing, M24 Knowledge, M28 Quản lý sản phẩm. |
| **MAKE** | Nhóm sản xuất – chuỗi cung ứng: M08 Kho/FEFO, M16 Sản xuất, M17 QA/QC, M18 Chuỗi lạnh, M20 Chi nhánh, M21 Mua hàng. |
| **RUN** | Nhóm vận hành – điều hành: M01 Dashboard, M06 Shipping, M07 Notification Hub, M09 Tài chính, M10 IAM, M11 Kết nối, M12 AI Center, M13 Duyệt, M14 Bảo trì, M15 Data Center, M22 HR/KPI, M25 Workflow, M26 Sự cố, M27 Copilot, M29 Đề án & kiến trúc. |

Chi tiết ánh xạ từng module theo giai đoạn: [`docs/PHASES.md`](docs/PHASES.md).

---

## 3. Bản đồ 32 module

| Mã | Route | Module | Nhóm |
| --- | --- | --- | --- |
| M01 | `/dashboard` | Tổng quan CEO | Điều hành |
| M02 | `/orders` | Haravan & Đơn hàng | Thương mại |
| M03 | `/night-sales` | AI Chat Sale · Ca đêm | Thương mại |
| M04 | `/sales-monitor` | Giám sát Chat Sale | Thương mại |
| M05 | `/website` | Website Commerce | Thương mại |
| M06 | `/shipping` | Shipping Gateway | Vận hành |
| M07 | `/notifications` | Notification Hub | Hệ thống |
| M08 | `/inventory` | Kho thông minh & FEFO | Vận hành |
| M09 | `/finance` | Tài chính & Đối soát | Quản trị |
| M10 | `/iam` | IAM · Tài khoản | Hệ thống |
| M11 | `/integrations` | Integration Center | Hệ thống |
| M12 | `/ai` | AI Command Center | Điều hành |
| M13 | `/approvals` | Trung tâm xét duyệt | Điều hành |
| M14 | `/maintenance` | Bảo trì & Giám sát | Hệ thống |
| M15 | `/data` | Data Center · Backup | Hệ thống |
| M16 | `/production` | AI Production Planning | Vận hành |
| M17 | `/quality` | Quality Control Center | Vận hành |
| M18 | `/cold-chain` | Cold Chain Monitoring | Vận hành |
| M19 | `/crm` | AI CRM & Customer Intel | Thương mại |
| M20 | `/branches` | Branch Management | Vận hành |
| M21 | `/procurement` | Supplier & Procurement | Vận hành |
| M22 | `/hr` | HR & KPI Integration | Quản trị |
| M23 | `/marketing` | Marketing Analytics | Quản trị |
| M24 | `/knowledge` | AI Knowledge Base | Quản trị |
| M25 | `/workflows` | Workflow Builder | Quản trị |
| M26 | `/incidents` | Risk & Incident Center | Hệ thống |
| M27 | `/copilot` | AI Business Intelligence | Điều hành |
| M28 | `/products` | Product Management · 2 thương hiệu | Thương mại |
| M29 | `/de-an` | Đề án Operations Center · 12 phân hệ | Điều hành |
| M30 | `/stock-transfer` | Nhập & điều chuyển tự động | Vận hành |
| M31 | `/zalo-transfer` | Zalo QR · Nhập & điều chuyển | Vận hành |
| M32 | `/zalo-hub` | Quản lý Tổng hợp Zalo | Thương mại |

Ngoài ra: `/` là **App Launcher** (lưới 32 module + trạng thái môi trường), mọi route lạ rơi vào trang 404 có điều hướng nhanh.

**Hai thương hiệu:** bộ chuyển phạm vi `Tổng / Ụm Bò / Bối Bối` trên topbar áp dụng cho Dashboard, Đơn hàng, Sản phẩm và các màn hình có dữ liệu thương hiệu. Bối Bối dùng chung kho, vận chuyển và tài chính với Ụm Bò nhưng tách doanh thu, danh mục và store Haravan.

---

## 4. Quy ước trạng thái & môi trường

**Môi trường:** `LIVE` · `DEGRADED` · `DISCONNECTED` · `UNVERIFIED` — luôn hiển thị cạnh tên module, không tuyên bố production khi chưa xác minh.

**Ba trục trạng thái đơn hàng** (không gộp): `status` (xử lý) · `payment` (thanh toán) · `shipping` (giao vận).

**Workflow:** `QUEUED → RUNNING → WAITING_DATA / WAITING_APPROVAL / WAITING_EXTERNAL / WAITING_HUMAN_TASK → READY_TO_RESUME → RUNNING → SUCCEEDED`.

**Module state:** `ACTIVE` · `DRAINING` · `READ_ONLY` · `MAINTENANCE` · `RECOVERING` · `DEGRADED` · `DISABLED`.

**Cửa sổ cập nhật:** `SCHEDULED → ACTIVE → COMPLETED` (hoặc `CANCELLED` nếu IT huỷ). Trạng thái suy ra từ giờ bắt đầu/kết thúc, tự kiểm tra mỗi 3 giây; phạm vi là một phân hệ với danh sách chức năng cụ thể hoặc `*` cho toàn phân hệ.

**Luồng duyệt (M13):** bấm duyệt → trạng thái `APPROVED` (đang thực thi) → tự chạy tiếp workflow → `EXECUTED`. **Không có nút "thực thi" thứ hai.**

---

## 5. Những điểm cốt lõi đã cài đặt

- **App Launcher** + rail module theo nhóm, breadcrumb + nút Home, tìm kiếm toàn cục (⌘K), chuông thông báo có panel.
- **Dashboard CEO** drill-down, KPI, cảnh báo, hoạt động gần đây, sức khỏe hệ thống; bộ lọc phạm vi 5 cấp (toàn hệ thống → thương hiệu → chi nhánh → bộ phận → nhân viên).
- **Đơn hàng**: bảng đa bộ lọc, 3 trục trạng thái, nhân viên phụ trách, timeline, chi tiết đơn.
- **Ca đêm / Giám sát chat**: inbox hội thoại, AI/handover/escalation, SLA timer, bằng chứng.
- **Shipping**: điều phối, tracking, giao lại/hoàn, báo cáo 15 phút.
- **Kho FEFO**: tồn theo lô/HSD, reservation, cách ly, cận hạn, ledger; lọc và hiển thị theo thương hiệu.
- **AI Center**: agent registry, budget, task queue, guardrail, tool allowlist, eval, kill switch.
- **Duyệt**: hàng chờ theo quyền, bằng chứng, chuỗi duyệt nhiều cấp, SLA, audit, auto-resume.
- **Workflow Builder**: canvas node, run monitor, dry-run fixture, version & rollback.
- **Notification Hub**: inbox-first, routing severity, template, delivery log, fallback khi kênh ngoài lỗi.
- **Bảo trì**: registry 31 module, dependency map, drain/read-only, queue không mất event.
- **Cửa sổ cập nhật theo chức năng (M14)**: IT chọn phân hệ + chức năng đang sửa; banner toàn cục, trang chặn phân hệ, dải nhắc trong trang và nút bị khóa hiển thị đúng phạm vi; hết giờ tự mở lại, các phân hệ khác không bị ảnh hưởng.
- **Data Center**: backup manifest + checksum, restore drill trên schema tạm, chất lượng dữ liệu, retention Drive.
- **Copilot**: hỏi tiếng Việt, trả lời có nguồn + biểu đồ + đề xuất mở hồ sơ gốc (không tự thực thi).
- **Quản lý sản phẩm (M28)**: danh mục 12 SKU của 2 thương hiệu, phiên bản, giá bán/giá vốn, khuyến mãi, hiệu quả, lịch sử đổi giá có cấp duyệt.
- **Bất thường đơn hàng**: phát hiện bỏ sót xác nhận, quá hạn xử lý và nghi trùng đơn, luôn kèm người phụ trách.
- **Cảnh báo HaraSocial (M04)**: vòng đời `Chưa xử lý → Đang xử lý → Đã xử lý`, thang leo thang 5/10/15 phút, nhận diện cơ hội bán bị bỏ lỡ, lọc theo thương hiệu.
- **Đề án (M29)**: 12 phân hệ, kiến trúc 5 lớp, lộ trình 5 giai đoạn, ma trận 8 rủi ro và khung BRD 16 mục — ánh xạ trực tiếp tới module đang chạy.
- **Nhập & điều chuyển (M30)**: dán bảng/CSV/Excel/OCR → alias theo chi nhánh → kiểm tra số lượng → tạo **phiếu nháp** Haravan (điều chuyển hoặc điều chỉnh tăng), không tự nhận hàng.
- **Zalo QR · Nhập & điều chuyển (M31)**: quét QR/link nhóm Zalo để gán nhóm ↔ chi nhánh, nhận tin qua webhook Zalo Bot/OA chính thức hoặc dán tay, đọc bảng, ánh xạ, chống trùng và tự tạo phiếu nháp khi đạt chính sách — ngoài ngưỡng hoặc lỗi chặn thì dừng ở **Cần duyệt**. Không đăng nhập/lưu phiên Zalo cá nhân.
- **Quản lý Tổng hợp Zalo (M32)**: gộp mọi tài khoản Zalo cá nhân vào **một hộp thư duy nhất**, khung chat theo bố cục Zalo (bong bóng, trích dẫn, ảnh/video/tệp/nhãn dán/vị trí), phân quyền **Admin → Quản lý kênh → Nhân viên chat**, phân công hội thoại và xếp ca làm theo kênh. Tin nhắn là dữ liệu thật từ cầu nối cục bộ `apps/zalo-bridge` (zca-js); web không giữ cookie, không dựng tin mẫu.
- **Đồng bộ thời gian thực**: đơn mới, tồn kho và vận đơn cập nhật qua SSE + webhook Haravan, kèm toast, notification, activity feed và audit — không có bộ sinh sự kiện giả lập.

---

## 6. Cấu trúc thư mục

```
apps/web/
  src/
    components/     # ui, charts, DataTable, layout (Shell, PageHeader…), DataGate, MaintenanceGate, MaintenanceBanner
    data/           # modules (metadata 32 phân hệ), features (chức năng con), permissions, nguồn dữ liệu thật
    lib/            # types, utils (format/mask/status), icons, haravan, zaloBridge, dataSources, maintenance
    pages/          # trang dùng dữ liệu thật + PendingModule cho phân hệ chưa có nguồn
    store/          # AppStore: reducer, realtime Haravan, cổng dữ liệu module
    App.tsx         # router 32 module, Guard + DataGate
    main.tsx
    index.css       # design tokens, light/dark, animation
apps/zalo-bridge/   # Cầu nối Zalo cá nhân cục bộ (zca-js): QR login, SSE, lưu phiên trong .data
```

Không còn thư mục dữ liệu mẫu: mọi màn hình chỉ đọc từ bộ nối thật (Haravan, Zalo bridge) hoặc hiển thị trạng thái khóa khi chưa có nguồn.

---

## 7. Giới hạn có chủ đích

- Haravan là tích hợp thật duy nhất đang hoạt động (chỉ đọc, webhook + SSE realtime). GHN/GHTK, Telegram, Google Drive… chưa có bộ nối nên các phân hệ liên quan **tạm khóa** và tự mở khi có dữ liệu thật.
- Zalo có **hai phạm vi tách biệt**:
  - **M31** chỉ dùng đường chính thức: webhook Zalo Bot/OA có chữ ký HMAC và QR/link nhóm để gán chi nhánh. Không đăng nhập tài khoản Zalo cá nhân.
  - **M32** dùng **cầu nối cục bộ** `apps/zalo-bridge` (zca-js) để đọc/gửi tin trên tài khoản Zalo cá nhân do người dùng tự nguyện kết nối bằng QR. Cookie/phiên chỉ nằm trên máy chạy cầu nối, bind `127.0.0.1`, không gửi lên máy chủ web. zca-js không phải API chính thức của Zalo nên tài khoản có thể bị cảnh báo/khoá — UI và tài liệu nêu rõ rủi ro trước khi kết nối.
- Không hiển thị GPS hoặc dữ liệu không có nguồn; thiếu dữ liệu hiển thị "không có dữ liệu" hoặc trạng thái khóa.
- Không tự thực thi hành động tài chính/tồn kho; các hành động nhạy cảm đi qua M13.
- PII (SĐT, địa chỉ) được che ở nơi không cần thiết.
- Dữ liệu Haravan nằm trong bộ nhớ phiên và được nạp lại khi mở ứng dụng. Danh bạ tài khoản (tên, email, vai trò, quyền) lưu trên máy chủ; mật khẩu băm scrypt, bí mật TOTP và phiên nằm trong `apps/web/.auth/` (gitignore). Trình duyệt chỉ giữ cookie phiên `HttpOnly`.

---

## 8. Kiểm chứng

- `npm run build` → **PASS** (TypeScript strict + Vite build, 2040 module; M31 và M32 tách chunk riêng nhờ lazy-load).
- **M31 · kiểm thử logic**: `scripts/check-zalo.ts` → **PASS** toàn bộ (QR nhóm/từ chối QR login, đọc dòng chat, tách nhiều chi nhánh, bảng Excel, khoá chống trùng, 6 nhánh quyết định tự động).
- **M31 · endpoint webhook**: `GET /api/zalo/status` trả JSON trạng thái (không lộ token); `POST /api/zalo/webhook` trả `503` khi chưa có secret, `401` khi sai chữ ký, `200` khi đúng chữ ký kèm chống trùng (`duplicate: true` ở lần gửi thứ hai); `GET /api/zalo/events` trả đúng tin đã nhận.
- **Smoke test route** bằng Chrome DevTools Protocol: các phân hệ có nguồn thật mở được, phân hệ chưa có bộ nối hiển thị màn hình khóa, không còn chuỗi dữ liệu tự tạo trên giao diện.
- **Cửa sổ cập nhật:** mở cửa sổ M02 · Đồng bộ Haravan → banner + nút khóa đúng phạm vi, M01/M13/M28 không đổi; hết giờ hoặc kết thúc sớm → tự mở lại.
- **Dữ liệu thật:** 2 cửa hàng Haravan kết nối; đơn/khách/SKU hiển thị đúng bằng dữ liệu đồng bộ thật từ Haravan (không có bộ dữ liệu mẫu đi kèm); M01/M02/M28 tự mở sau khi đồng bộ.
- **Webhook:** chữ ký sai/thiếu → `401`; secret đã cấu hình ở máy chủ, chờ đăng ký webhook trong Haravan Admin.
- **Code splitting:** `react`, `motion`, `icons` tách chunk riêng; M31 lazy-load chunk riêng ~209 kB, M32 ~54 kB (index ~616 kB / 163 kB gzip).
- **M32 · cầu nối Zalo:** `npm install && npm start` trong `apps/zalo-bridge` → `GET /health` trả `ok: true`; `POST /accounts/login` trả mã QR thật; build web TypeScript strict PASS.

---

## 9. Tài liệu

- [`docs/PHASES.md`](docs/PHASES.md) — ánh xạ Build → Design → Grow → Make → Run, luồng nghiệm thu liên module, điều kiện chuyển giai đoạn.
- [`docs/DE_AN_MAPPING.md`](docs/DE_AN_MAPPING.md) — ánh xạ 12 phân hệ của đề án Operations Center tới module, dữ liệu và kiểm soát rủi ro.
- [`docs/UPGRADE_AUTOPILOT_90.md`](docs/UPGRADE_AUTOPILOT_90.md) — đề xuất nâng cấp Autopilot 90: AI tự động hóa 90%, con người chỉ duyệt, tự chạy tiếp sau duyệt, M30 Control Tower và lộ trình triển khai.
- [`docs/HARAVAN_INTEGRATION.md`](docs/HARAVAN_INTEGRATION.md) — kết nối Haravan chỉ đọc: bảo mật token, cấu hình, ánh xạ dữ liệu, xử lý sự cố và giới hạn.
- [`docs/AUTH_SERVER.md`](docs/AUTH_SERVER.md) — xác thực máy chủ: kho scrypt/TOTP, cookie HttpOnly, khởi tạo lần đầu, cấp lại mật khẩu/2FA, API nội bộ và xử lý sự cố.
- [`docs/MAINTENANCE_WINDOWS.md`](docs/MAINTENANCE_WINDOWS.md) — cửa sổ cập nhật/bảo trì theo chức năng: phạm vi, vòng đời, quyền, giao diện người dùng và cách kiểm thử.
- [`docs/STOCK_TRANSFER.md`](docs/STOCK_TRANSFER.md) — M30: đọc bảng đặt hàng, ánh xạ, kiểm tra, tạo phiếu nháp; cấu hình và kiểm thử.
- [`docs/ZALO_QR_TRANSFER.md`](docs/ZALO_QR_TRANSFER.md) — M31: quét QR nhóm Zalo, webhook chính thức, chính sách tự động và ranh giới an toàn.
- [`docs/ZALO_HUB.md`](docs/ZALO_HUB.md) — M32: hộp thư Zalo tổng hợp, phân quyền 3 cấp, cầu nối zca-js, ca làm và cảnh báo rủi ro tài khoản.
- `UMBO_MILK_SOFTWARE_MASTER_PROMPT_V3.md` — đặc tả gốc 27 module.
- `De_an_Operations_Center_UmBoMilk_BoiBoi.md` — đề án 12 phân hệ cho 2 thương hiệu.
