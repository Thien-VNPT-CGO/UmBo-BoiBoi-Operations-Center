# Lộ trình triển khai — Build → Design → Grow → Make → Run

Tài liệu này ánh xạ yêu cầu trong `UMBO_MILK_SOFTWARE_MASTER_PROMPT_V3.md` sang 5 giai đoạn thực hiện và cho biết mỗi giai đoạn đã được cài đặt ở đâu trong mã nguồn.

---

## 1. BUILD — Nền móng kỹ thuật

**Mục tiêu:** có một ứng dụng chạy được, đúng hợp đồng dữ liệu, trước khi làm giao diện.

| Hạng mục | Vị trí |
| --- | --- |
| Scaffold Vite + React 18 + TS + Tailwind v4 | `apps/web/package.json`, `vite.config.ts`, `tsconfig.json` |
| Hợp đồng domain (Order, Shipment, Lot, Approval, Incident, Workflow, Agent…) | `src/lib/types.ts` |
| Hàm định dạng, PRNG tất định, che PII, bảng tone trạng thái | `src/lib/utils.ts` |
| Dữ liệu mock: chi nhánh, sản phẩm, khách, đơn, vận đơn, lô | `src/data/base.ts` |
| Dữ liệu vận hành: thông báo, agent, hội thoại, tích hợp | `src/data/opsA.ts` |
| Dữ liệu vận hành: backup, sản xuất, sensor, NCC, PO, chiến dịch, tài chính… | `src/data/opsB.ts` |
| Duyệt / sự cố / workflow | `src/data/approvals.ts`, `incidents.ts`, `workflows.ts` |
| Marketing, chi nhánh, hệ thống, KPI, checklist | `src/data/misc.ts` |
| Registry 31 module + nhóm + môi trường | `src/data/modules.ts` |
| Store reducer + context + realtime Haravan (SSE/webhook) | `src/store/AppStore.tsx` |
| Router 29 route + 404 | `src/App.tsx` |
| Bộ component dùng chung | `src/components/ui.tsx`, `charts.tsx`, `DataTable.tsx`, `layout.tsx` |

**Nguyên tắc dữ liệu:** một nguồn sự thật cho mỗi thực thể, ID theo quy ước (`UMB-2611-xxxx`, `SHP-…`, `LOT-…`), không suy đoán dữ liệu thiếu.

---

## 2. DESIGN — Hệ thống giao diện & chuyển động

**Mục tiêu:** giao diện đẹp, rõ, có nhịp điệu; trạng thái luôn đọc được; không biến trang trí thành thông tin giả.

- **Token màu & typography:** `src/index.css` — Light/Dark, thang màu trạng thái có nhãn (`ok`, `warn`, `danger`, `info`, `violet`, `slate`, `brand`).
- **Nhận diện:** hồng Ụm Bò trên nền trắng/xám, chữ đậm vừa phải, số liệu dùng font tabular.
- **Layout:** `src/components/layout.tsx`
  - Rail module gập/mở, nhóm theo 5 khu vực.
  - Topbar kính mờ, breadcrumb + Home, ⌘K palette, chuông thông báo, đổi theme, menu người dùng.
  - Ticker sự kiện trực tiếp.
- **Chuyển động:** Framer Motion cho vào trang, danh sách, modal/drawer; CSS cho `riseIn`, `pulse-dot`, `tickerScroll`, `shimmer`, `gradient-pan`; tôn trọng `prefers-reduced-motion`.
- **Trạng thái màn hình:** skeleton, empty, error, stale (dữ liệu cũ), "không có dữ liệu" thay vì bịa.
- **Thông báo:** toast host toàn cục + panel chuông + trang M07 (inbox-first, fallback).
- **Responsive:** desktop 3 cột → tablet 2 cột → mobile 1 cột; bảng cuộn ngang có sticky header.
- **Truy cập:** focus ring, aria-label cho nút icon, độ tương phản đạt mức đọc.

---

## 3. GROW — Thương mại & tăng trưởng

| Module | Điểm chính đã cài đặt |
| --- | --- |
| **M02 Đơn hàng** | Ba trục `status/payment/shipping` tách biệt, bộ lọc, timeline, chi tiết, đồng bộ Haravan thật (REST + SSE/webhook). |
| **M03 AI Chat Sale ca đêm** | Inbox hội thoại, AI trả lời có citation, giỏ nháp, xác nhận, handover 06:00, escalation. |
| **M04 Giám sát Chat Sale** | SLA 3/5/10/15 phút, timer, miss chat, ca trực, hiệu suất, bằng chứng trước kết luận. |
| **M05 Website** | Phễu, checkout health, giỏ bỏ quên **chỉ nhắc khi có consent**, thanh toán lỗi. |
| **M19 CRM** | Hồ sơ 360°, RFM, ticket, consent ledger, chiến dịch chăm sóc. |
| **M23 Marketing** | Spend, attribution nội bộ vs nền tảng, CAC, creative, đề xuất ngân sách read-only. |
| **M24 Knowledge** | Menu/SOP/FAQ, version hiệu lực, review, RAG + citation, feedback. |
| **M28 Sản phẩm** | Danh mục 2 thương hiệu, SKU/phiên bản, giá bán–giá vốn, khuyến mãi, hiệu quả, lịch sử đổi giá có duyệt. |

**Ranh giới:** không tạo đơn lần hai nếu Haravan đã có; không nhắn marketing khi chưa consent; ROAS nền tảng chỉ tham khảo; giá/trạng thái bán chỉ đồng bộ Haravan sau khi hồ sơ M13 được duyệt.

---

## 4. MAKE — Sản xuất & chuỗi cung ứng

| Module | Điểm chính đã cài đặt |
| --- | --- |
| **M08 Kho FEFO** | Tồn theo lô/HSD, reservation TTL, soạn hàng FEFO, kiểm kê, cách ly, ledger bất biến, chống oversell. |
| **M16 Sản xuất** | Dự báo có WAPE → nhu cầu ròng → tồn an toàn → công suất → mẻ, yield, QA. |
| **M17 QA/QC** | CCP, kiểm nghiệm, NCR/CAPA, truy xuất, recall; **không test = HOLD**, QA không tự release. |
| **M18 Chuỗi lạnh** | Sensor/zone, telemetry, excursion, khóa lô; **mất tín hiệu = STALE**, không suy đoán nhiệt độ. |
| **M20 Chi nhánh** | P&L theo chi nhánh, ca, checklist, chỉ tiêu, đối soát, xếp hạng có bối cảnh quy mô. |
| **M21 Mua hàng** | NCC, báo giá, PR/PO, nhận hàng, QA, **3-way match** trước công nợ; không tự thanh toán. |

**Ranh giới:** thiếu nguyên liệu thì đề xuất mua, không hứa giao; lô thiếu chứng từ bị giữ, không bán.

---

## 5. RUN — Vận hành, điều hành & tin cậy

| Module | Điểm chính đã cài đặt |
| --- | --- |
| **M01 Dashboard CEO** | Doanh thu, đơn, lợi nhuận, COD, SLA, tự động hóa, sức khỏe hệ thống; drill-down hồ sơ gốc. |
| **M06 Shipping** | Báo giá, book một lần (idempotent), tracking 15 phút, cold-chain, giao lại/hoàn, báo cáo. |
| **M07 Notification** | Inbox là bản chính; Telegram/Zalo/Email fallback; routing P0–P3; quiet hours; delivery log; không gửi trùng. |
| **M09 Tài chính** | GMV → doanh thu ghi nhận → tiền đã xác minh; COD chờ đối soát; refund maker-checker; khóa kỳ. |
| **M10 IAM** | Least privilege, MFA, row scope theo chi nhánh, service account, session, audit. |
| **M11 Integration** | Capability matrix, scopes, webhook, rate limit, health, replay; nhãn LIVE/SANDBOX/MOCK/DEGRADED/UNVERIFIED. |
| **M12 AI Center** | Agent registry, budget, task queue, guardrail, tool allowlist, prompt version, eval, kill switch. |
| **M13 Duyệt** | Hàng chờ theo quyền, bằng chứng, nhiều cấp, SLA, audit; **duyệt xong tự chạy tiếp**. |
| **M14 Bảo trì** | Registry 31 module, dependency map, drain/read-only, queue giữ event, release & rollback. |
| **M15 Data Center** | Backup manifest + checksum, chỉ VERIFIED khi đọc lại khớp; restore drill schema tạm; chất lượng dữ liệu; retention. |
| **M22 HR/KPI** | Mapping nhân viên, ca, KPI, vi phạm, giải trình; loại trừ coverage gap trước kết luận. |
| **M25 Workflow** | Canvas node, trigger, điều kiện, AI, duyệt, API, thông báo; dry-run bắt buộc; version & rollback. |
| **M26 Sự cố** | Một sự cố một owner, severity, SLA, runbook, containment, CAPA, postmortem. |
| **M27 Copilot** | Hỏi tiếng Việt, trả lời có nguồn + biểu đồ, đề xuất mở hồ sơ gốc; **không tự thực thi**. |
| **M29 Đề án** | 12 phân hệ, kiến trúc 5 lớp, lộ trình 5 giai đoạn, ma trận rủi ro, khung BRD 16 mục; trạng thái thật của bản dựng. |

---

## 6. Luồng nghiệm thu liên module (đã mô phỏng được)

1. **Đơn ca đêm** → AI chốt giỏ → tạo đơn idempotent → reserve FEFO → book ship → thông báo.
2. **Refund vượt ngưỡng** → tạo hồ sơ M13 → duyệt → workflow tự resume → ghi sổ M09 → audit.
3. **Excursion chuỗi lạnh** → mở sự cố M26 → khóa lô M08 → QA hold M17 → thông báo P0.
4. **Backup lỗi checksum** → M15 gắn nhãn FAILED → cảnh báo → đề xuất chạy lại (không tự xoá).
5. **Module suy giảm** → M14 chuyển read-only/drain → event xếp hàng → phục hồi → xả queue.
6. **Workflow đổi phiên bản** → dry-run 100% → publish version mới → run cũ giữ version cũ → rollback tạo nháp.

---

## 7. Điều kiện chuyển giai đoạn (Definition of Done)

- Build: `npm run build` PASS, không lỗi TypeScript strict.
- Design: đủ Light/Dark, responsive, empty/error/stale, motion có giảm chuyển động.
- Grow/Make/Run: mỗi module có KPI, dữ liệu, tự động hóa, báo cáo, trợ giúp và ranh giới rõ ràng.
- An toàn: không PII chưa che, không GPS giả, không tự thực thi tài chính/tồn kho, nhãn môi trường trung thực.
