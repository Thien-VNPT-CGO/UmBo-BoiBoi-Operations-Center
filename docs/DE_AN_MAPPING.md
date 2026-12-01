# Ánh xạ Đề án Operations Center → bản dựng

Nguồn: `De_an_Operations_Center_UmBoMilk_BoiBoi.md` (bản đề xuất 1.0, 26/11/2026).
Phạm vi: hai thương hiệu **Ụm Bò Milk (UMBO)** và **Bối Bối (BOIBOI)** trong cùng một Operations Center.

> Nguyên tắc: đề án bắt đầu từ **vấn đề vận hành** (BRD), rồi mới chuyển thành SRS/kỹ thuật. Bản dựng này chạy dữ liệu thật từ các bộ nối đã cấu hình (Haravan, Zalo bridge); phân hệ chưa có nguồn thật sẽ hiển thị trạng thái khóa, không dựng dữ liệu mô phỏng.

---

## 1. Mười hai phân hệ và module tương ứng

| # | Phân hệ (đề án) | Module trong bản dựng | Trạng thái | Điểm đã thể hiện |
| --- | --- | --- | --- | --- |
| 01 | Order Management | M02 `/orders` | Đã có | 3 trục `status/payment/shipping`, lọc theo thương hiệu, nhân viên phụ trách, timeline, phát hiện bỏ sót – quá hạn – nghi trùng |
| 02 | Shipping Management | M06 `/shipping` | Đã có | Kiện giao & vận đơn đọc từ fulfillment Haravan, tách chi tiết theo 2 kênh, link theo dõi của hãng vận chuyển, trạng thái hãng, COD, phí tạm tính vs phí chính thức, nhật ký vận chuyển realtime (SSE/poll, ghi rõ nguồn Haravan vs hãng); chưa tạo/huỷ vận đơn |
| 03 | Product Management | **M28 `/products`** (mới) | Mới bổ sung | SKU/phiên bản 2 thương hiệu, giá bán–giá vốn, khuyến mãi, hiệu quả, lịch sử đổi giá có cấp duyệt |
| 04 | Inventory Management | M08 `/inventory`, M16 `/production` | Đã có | Tồn thực tế vs khả dụng, lô/HSD, FEFO, cận date, lọc theo thương hiệu/kho/chi nhánh, dự báo nhập/sản xuất |
| 05 | Customer Management (CRM) | M19 `/crm` | Đã có | Hồ sơ 360°, RFM, ticket, consent ledger, khách lâu chưa quay lại |
| 06 | AI Social Monitoring | M04 `/sales-monitor`, M03 `/night-sales` | Đã có · mở rộng | Vòng đời cảnh báo `Chưa xử lý → Đang xử lý → Đã xử lý`, leo thang 5/10/15 phút, tag Zalo (mô phỏng), nhận diện cơ hội bán bị bỏ lỡ, lọc thương hiệu |
| 07 | Sales Automation | M03 `/night-sales`, M25 `/workflows` | Đã có · mở rộng | Tiếp nhận – phân loại – tư vấn, tạo đơn idempotent, bán 23:00–06:00, handover, kiểm tra giá/tồn |
| 08 | Finance & Reporting | M09 `/finance`, M01 `/dashboard` | Đã có · mở rộng | Doanh thu theo thương hiệu/chi nhánh/kênh/nhân viên, tách **đặt hàng – thực tế – tiền đã thu**, công nợ/COD, khóa kỳ |
| 09 | Employee Performance | M22 `/hr`, M04 `/sales-monitor` | Đã có · mở rộng | KPI, ca, chat, miss SLA, bằng chứng, loại trừ coverage gap trước khi trừ KPI |
| 10 | Executive Dashboard | M01 `/dashboard`, M27 `/copilot` | Đã có · mở rộng | Bộ lọc phạm vi 5 cấp: toàn hệ thống / thương hiệu / chi nhánh / bộ phận / nhân viên; KPI, hiệu suất nhân viên, vấn đề cần xử lý, hỏi Copilot |
| 11 | Notification Center | M07 `/notifications` | Đã có | Inbox-first, phân loại thường/quan trọng/khẩn cấp, tự gán người, deadline, escalate, delivery log |
| 12 | System Administration | M10 `/iam`, M11 `/integrations`, M15 `/data`, M14 `/maintenance` | Đã có · mở rộng | Phân quyền theo thương hiệu/chi nhánh/bộ phận/chức vụ, sức khỏe API, audit, backup/restore |

Trang **M29 `/de-an`** tổng hợp chính đề án: 12 phân hệ, kiến trúc 5 lớp, lộ trình 5 giai đoạn, 8 rủi ro cần kiểm soát và khung BRD 16 mục.

---

## 2. Hai thương hiệu trong cùng một hệ thống

- **Kiểu dữ liệu:** `Brand = "UMBO" | "BOIBOI"`, `BrandScope = Brand | "ALL"` (`src/lib/types.ts`).
- **Sản phẩm:** 7 SKU Ụm Bò + 5 SKU Bối Bối; mỗi SKU có `brand`, `version`, `status`, `promo` (`src/data/base.ts`).
- **Đơn hàng:** mỗi đơn gắn `brand`; mã đơn `UMB-…` hoặc `BOI-…`; dòng hàng chỉ lấy từ danh mục cùng thương hiệu.
- **Bộ chuyển phạm vi:** topbar `Tổng / Ụm Bò / Bối Bối` → `SET_BRAND_SCOPE` trong store, áp dụng cho Dashboard, Đơn hàng, Sản phẩm.
- **Dùng chung:** kho, vận chuyển, tài chính, nhân sự. **Tách:** danh mục, store Haravan, doanh thu, báo cáo.

---

## 3. Cảnh báo và leo thang (phân hệ 06)

Luồng mẫu đã cài trong M04:

| Mốc | Hành động | Đối tượng |
| --- | --- | --- |
| T+0 | Khách nhắn đến Fanpage, xác định người phụ trách | Nhân viên |
| T+5 | Cảnh báo lần 1 nếu chưa phản hồi | Nhân viên |
| T+10 | Cảnh báo nhóm Zalo, tag tên người phụ trách | Nhóm CSKH |
| T+15 | Chuyển quản lý chi nhánh, mở sự cố P1 | Quản lý |
| Khi phản hồi | Ghi thời gian xử lý, kiểm tra nhu cầu đã giải quyết | Hệ thống + quản lý |

Ranh giới: mốc thời gian là cấu hình mẫu; tag Zalo phụ thuộc quyền tích hợp cần xác minh. AI chỉ tạo **tín hiệu**, mọi điều chỉnh KPI cần con người xác nhận và bằng chứng hội thoại.

---

## 4. Kiểm soát rủi ro trước triển khai

| Rủi ro | Kiểm soát trong bản dựng |
| --- | --- |
| Phụ thuộc phần mềm ngoài | Mọi tích hợp gắn nhãn `MOCK/SANDBOX/LIVE/DEGRADED/UNVERIFIED`; không tuyên bố production |
| Xung đột dữ liệu | Mỗi thực thể một nguồn sự thật; hiển thị hệ thống gốc (Haravan/HaraSocial) |
| Sai lệch tồn kho | Ledger bất biến, đối chiếu định kỳ, chênh lệch phải có bằng chứng |
| AI đánh giá sai nhân viên | Bắt buộc bằng chứng + bước xét duyệt; loại trừ coverage gap |
| Tạo đơn trùng | Idempotency key, phát hiện nghi trùng trong M02 |
| Cảnh báo quá nhiều | Phân cấp P0–P3, gộp trùng, quiet hours, fallback kênh |
| Mất kết nối API | Retry/backoff, circuit breaker, hàng đợi không mất event, cảnh báo |
| Rò rỉ dữ liệu | Phân quyền theo phạm vi, che PII, audit truy cập |

---

## 5. Việc cần làm để tiến từ prototype → sản phẩm

1. **BRD đầy đủ 16 mục** cho từng chức năng (xem M29) và chuyển thành SRS.
2. Xác minh quyền API thực tế của Haravan (2 store), HaraSocial (2 thương hiệu), Zalo OA, nhà vận chuyển.
3. Chốt hệ thống nguồn gốc (system of record) cho đơn, tồn, khách, doanh thu.
4. Thiết kế DB + API + tiêu chí nghiệm thu; thay dữ liệu mock bằng adapter có health check.
5. Kiểm thử đối chiếu số liệu, nghiệm thu, đào tạo, rồi mới chuyển LIVE từng phân hệ.
