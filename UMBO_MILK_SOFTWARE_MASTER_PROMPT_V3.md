# ỤM BÒ MILK SOFTWARE — AI OPERATIONS CENTER

**MASTER PROMPT V3.0 — ĐẶC TẢ KIẾN TRÚC, NGHIỆP VỤ VÀ QUY TRÌNH VẬN HÀNH**  
Ngày khởi tạo dự án: 25/11/2026 | Ngày cập nhật: 26/11/2026  
Đối tượng sử dụng: Chủ dự án, Product Owner, DEV, QA, DevOps, AI Coding Agent.  
Trạng thái: Đặc tả đề xuất để thiết kế và nghiệm thu; chưa phải hệ thống đã triển khai.

---

## 0. Chỉ thị dành cho AI Coding / đội ngũ phát triển

Bạn là đội ngũ Senior Software Architect, Product Designer, Full-stack Developer, AI Engineer, Data Engineer, QA và DevOps. Hãy xây dựng phần mềm **Ụm Bò Milk Software** như một hệ sinh thái điều hành doanh nghiệp, không phải một trang dashboard chỉ hiển thị dữ liệu.

- Mỗi module là một ứng dụng nghiệp vụ độc lập về giao diện, cấu hình, quyền, hàng đợi, giám sát và bảo trì; các module chia sẻ nền tảng định danh, dữ liệu chuẩn và sự kiện nghiệp vụ.
- Mục tiêu: tự động hóa 90% tác vụ số đủ điều kiện; con người quyết định các trường hợp cần xét duyệt, xử lý ngoại lệ và thực hiện các công việc vật lý (đóng gói, kiểm hàng, kiểm nghiệm, vận chuyển...). Không được tuyên bố AI thay thế 90% toàn bộ nhân sự.
- AI không trực tiếp sửa database, chạy SQL tùy ý, tự cấp quyền hay tự duyệt. Mọi hành động ghi qua API nghiệp vụ có schema, kiểm tra quyền, quy tắc, idempotency và audit.
- Quy trình xác định được bằng luật phải dùng business rules/workflow; AI dùng cho hiểu ngôn ngữ, trích xuất thông tin, phân tích, đề xuất và phân loại ngoại lệ.
- Sau khi duyệt, hệ thống tự chạy tiếp nếu điều kiện vẫn hợp lệ; không yêu cầu người duyệt bấm nút thực thi thứ hai. Nếu cần thao tác vật lý, tạo nhiệm vụ cho người phụ trách và chỉ chạy tiếp khi nhận được bằng chứng hợp lệ.
- Không tự suy đoán API bên thứ ba, không tự động đăng nhập giả lập hay dùng endpoint không được phép. Tích hợp chưa xác nhận phải có adapter mock, trạng thái `UNVERIFIED` và phương án dự phòng.
- Trước khi code: lập sơ đồ kiến trúc, ERD, ma trận nguồn dữ liệu, ma trận API/quyền, sơ đồ trạng thái, workflow, RBAC, kế hoạch kiểm thử và kế hoạch triển khai; trình chủ dự án phê duyệt phạm vi theo giai đoạn.
- Không báo hoàn thành chỉ vì có UI hoặc dữ liệu demo. Phân biệt rõ `MOCK`, `SANDBOX`, `LIVE`, `DEGRADED`, `DISCONNECTED`.
- Các mức SLA, ngưỡng cảnh báo, lịch báo cáo và thông số hạ tầng dưới đây là mặc định đề xuất, phải cho phép cấu hình và được xác nhận trước production.

## 1. Mục tiêu và phạm vi

1. Quản lý Haravan, HaraSocial, website, đơn hàng, vận chuyển, doanh thu, tồn kho, khách hàng và nhân viên trên một nền tảng.
2. AI chốt đơn ca đêm 23:00–06:00; giám sát Chat Sale 06:00–23:00 hằng ngày theo `Asia/Ho_Chi_Minh`.
3. Theo dõi vận đơn, báo cáo Telegram mỗi 15 phút theo cấu hình, xử lý giao thất bại/hoàn trả đúng mã Haravan.
4. Cảnh báo nhân viên qua Zalo/Telegram/nội bộ, phân quyền, xét duyệt tập trung, bảo trì độc lập từng module.
5. Mở rộng sản xuất, QA/QC, chuỗi lạnh, CRM, chi nhánh, mua hàng, HR/KPI, marketing, kho kiến thức, Workflow Builder, sự cố và AI BI.
6. Chạy local trước; staging kiểm thử kết nối; production trên VPS. PostgreSQL là cơ sở dữ liệu nghiệp vụ; Google Drive dùng backup JSON và bản phục hồi database.
7. Tối ưu dữ liệu, chi phí, khả năng truy vết và phục hồi; không hy sinh tính chính xác để lấy tốc độ.

## 2. Thiết kế giao diện và hệ sinh thái module

Tên hiển thị: **ỤM BÒ MILK SOFTWARE — AI OPERATIONS CENTER**. Dùng logo chính thức do chủ dự án cung cấp; giữ nhận diện hồng thương hiệu, trắng, xám, trạng thái xanh/vàng/đỏ có cả nhãn chữ. Logo gốc chưa được cung cấp trong đặc tả này; dùng placeholder đến khi nhận asset chính thức.

Trang chủ dạng App Launcher: thanh trên có tìm kiếm toàn hệ thống, trạng thái máy chủ, thông báo, hàng chờ duyệt, tài khoản; các nhóm icon bên dưới dẫn vào ứng dụng riêng, có breadcrumb và nút quay về trang chủ. Hỗ trợ desktop, tablet, mobile; Light/Dark Mode; hiệu ứng nhẹ, skeleton loading, lazy loading, trạng thái empty/error/stale rõ ràng; không chỉ dùng màu để truyền đạt trạng thái.

| Nhóm | Module / route gợi ý |
|---|---|
| Điều hành | M01 Tổng quan CEO `/dashboard`; M12 AI Command Center `/ai`; M13 Xét duyệt `/approvals`; M27 AI BI `/copilot` |
| Thương mại | M02 Haravan & đơn hàng `/orders`; M03 AI Chat Sale `/night-sales`; M04 Giám sát Chat Sale `/sales-monitor`; M05 Website `/website`; M19 CRM `/crm` |
| Vận hành | M06 Vận chuyển `/shipping`; M08 Kho `/inventory`; M16 Sản xuất `/production`; M17 QA/QC `/quality`; M18 Chuỗi lạnh `/cold-chain`; M20 Chi nhánh `/branches`; M21 Mua hàng `/procurement` |
| Quản trị | M09 Tài chính `/finance`; M22 Nhân sự/KPI `/hr`; M23 Marketing `/marketing`; M24 Kho kiến thức `/knowledge`; M25 Workflow Builder `/workflows` |
| Hệ thống | M07 Thông báo `/notifications`; M10 Tài khoản `/iam`; M11 Kết nối `/integrations`; M14 Bảo trì `/maintenance`; M15 Dữ liệu/Backup `/data`; M26 Sự cố `/incidents` |

Mỗi module phải có: Dashboard riêng, danh sách có lọc/tìm kiếm/phân trang phía server, chi tiết hồ sơ, timeline, AI tasks, cấu hình, báo cáo, nhật ký, quyền, sức khỏe kết nối, chế độ bảo trì và hướng dẫn xử lý lỗi. Tìm kiếm theo ID nội bộ, mã đơn, mã vận đơn, SKU, mã lô, nhân viên và khách hàng trong phạm vi quyền được cấp; ẩn số điện thoại/địa chỉ nếu không cần thiết.

## 3. Quy chuẩn vận hành chung

### 3.1. Luồng xử lý chuẩn

```mermaid
flowchart TD
 A[Webhook / lịch / tác vụ nội bộ] --> B[Kiểm tra nguồn, lưu sự kiện, chống trùng]
 B --> C[Workflow và quy tắc nghiệp vụ]
 C --> D[AI phân tích nếu cần]
 D --> E{Dữ liệu và điều kiện hợp lệ?}
 E -->|Không| F[Chờ dữ liệu hoặc mở sự cố]
 E -->|Có| G{Cần người xét duyệt?}
 G -->|Có| H[Trung tâm xét duyệt]
 H -->|Duyệt| I[Kiểm tra lại dữ liệu và quyền]
 H -->|Từ chối| J[Dừng hoặc lập phương án mới]
 G -->|Không| I
 I --> K[Thực thi API / tạo nhiệm vụ vật lý]
 K --> L{Xác minh kết quả}
 L -->|Thành công| M[Cập nhật dữ liệu, audit, thông báo]
 L -->|Không| N[Retry an toàn / đối chiếu / sự cố]
```

### 3.2. Trạng thái workflow và các quy tắc chuyển trạng thái

`QUEUED → RUNNING → WAITING_DATA / WAITING_APPROVAL / WAITING_EXTERNAL / WAITING_HUMAN_TASK → READY_TO_RESUME → RUNNING → SUCCEEDED`.

Các nhánh khác: `REJECTED`, `CANCELLED`, `PAUSED`, `RETRY_SCHEDULED`, `FAILED`, `DEAD_LETTER`, `COMPENSATION_REQUIRED`. Chỉ workflow engine được chuyển trạng thái; mỗi chuyển trạng thái có thời gian, lý do, actor, version, correlation_id. Không được chạy lại một bước đã thành công chỉ vì worker hoặc socket khởi động lại. Đánh dấu hoàn thành chỉ sau xác minh kết quả; không đánh đồng API trả 200 với hoàn tất nghiệp vụ.

Timeline giao diện: tên bước; trạng thái; thời gian bắt đầu/kết thúc; đầu vào đã che dữ liệu; kết quả; công cụ thực thi; chi phí AI nếu có; nguyên nhân lỗi; bước tiếp theo; người phụ trách. Không hiển thị suy luận nội bộ của mô hình; chỉ hiển thị lý do nghiệp vụ, bằng chứng và tóm tắt quyết định.

### 3.3. Ba cấp tự động hóa

| Cấp | Cơ chế | Ví dụ |
|---|---|---|
| L1 | Tự động theo luật | Đồng bộ, báo cáo, tìm chênh lệch, tạo cảnh báo, kiểm tra điều kiện |
| L2 | Tự động trong phạm vi chính sách đã duyệt | Chat, tạo đơn sau khách xác nhận, giữ hàng, book ship đủ điều kiện, nhắc nhân viên |
| L3 | Bắt buộc duyệt theo quyền | Hoàn tiền, giảm giá ngoài quy định, điều chỉnh tồn, hủy hàng, xử phạt, thay đổi quyền/quy trình, khóa sổ |

Một hành động vật lý không thể được AI tự xác nhận. Duyệt nghiệp vụ cũng không thay thế bằng chứng khách thanh toán, kiểm nghiệm thực tế hay xác nhận bên vận chuyển.

### 3.4. Nguồn dữ liệu chính (SSOT)

| Dữ liệu | Nguồn chuẩn dự kiến | Hướng đồng bộ |
|---|---|---|
| Catalog, giá, đơn bán, chi nhánh Haravan | Haravan | Haravan → bản chiếu nội bộ; ghi có quyền qua adapter |
| Hội thoại, nhân viên được gán | HaraSocial/kênh được cấp quyền | Đọc sự kiện, gửi qua kênh hợp lệ; không tạo hội thoại giả |
| Vận đơn, trạng thái giao | Đơn vị vận chuyển | Webhook/đối chiếu → hệ thống → Haravan nếu hỗ trợ |
| Lô, hạn dùng, cách ly, giữ hàng | Module kho nội bộ (sau cutover được duyệt) | Đồng bộ số lượng bán được sang Haravan theo chính sách |
| Số lượng tồn bán Haravan | Haravan trước cutover; sau đó theo ma trận sở hữu trường | Không có hai nguồn cùng ghi số lượng tùy ý |
| Giao dịch, đối soát COD | Ngân hàng/PSP/đơn vị vận chuyển | Đọc/nhập sao kê → sổ vận hành nội bộ |
| Báo cáo tài chính chính thức | Kế toán đã khóa sổ/phần mềm kế toán nếu có | Sổ vận hành phục vụ đối soát, không thay thế sổ pháp định |
| Nhân viên, lịch làm, vi phạm | Cổng HR hiện hữu hoặc HR nội bộ được chỉ định | Tích hợp qua adapter, không tự tạo bản trùng |
| Workflow, phê duyệt, sự cố, quyền | PostgreSQL nội bộ | Event outbox → các module |
| Backup | Kho backup + Google Drive | Một chiều từ dữ liệu chính; chỉ restore theo quy trình |

Trước khi production, chủ dự án phải duyệt bảng sở hữu tới từng trường, đặc biệt `inventory_available`, giá, trạng thái đơn, refund, khách hàng và nhân viên. Xung đột phải đưa vào reconciliation queue thay vì dùng nguyên tắc “ai ghi sau thắng”.

### 3.5. ID và sự kiện

Dùng UUID/ULID cho nội bộ; lưu `tenant_id`, `branch_id`, `source`, `external_id`, `external_version`, `occurred_at`, `received_at`, `correlation_id`, `schema_version`, `idempotency_key`. Một đơn có thể có nhiều kiện, nhiều vận đơn, giao lại, hoàn một phần; không dùng mã vận đơn như khóa duy nhất của đơn bán.

Webhook lưu inbox bền vững trước khi phản hồi thành công; xác thực chữ ký/token nếu được hỗ trợ, chống replay, giới hạn kích thước, ghi nguồn; xử lý bất đồng bộ. Dùng transactional outbox để phát sự kiện cùng transaction nghiệp vụ. Hệ thống chạy at-least-once; đạt hiệu ứng nghiệp vụ một lần bằng deduplication, khóa và đối chiếu kết quả. Webhook đến sai thứ tự không được làm trạng thái lùi tùy ý; đối chiếu nguồn chuẩn khi không chắc chắn.

---

# PHẦN A — QUY TRÌNH CÁC MODULE CỐT LÕI

## M01. Dashboard điều hành CEO

**Mục tiêu:** Một màn hình phát hiện vấn đề và điều hướng đến hồ sơ gốc, không phải nơi tự ý sửa dữ liệu.

**Chức năng con:** doanh thu ngày/tháng/năm, doanh thu theo chi nhánh/kênh, đơn theo trạng thái, lợi nhuận gộp, COD, tồn và cận hạn, SLA chat, tỷ lệ tự động hóa, hàng đợi duyệt, sức khỏe hệ thống.

**Kích hoạt/đầu vào:** sự kiện đơn, thanh toán, kho, giao hàng, chat, AI; lịch tổng hợp; truy vấn theo bộ lọc. Dùng read model/materialized view tùy quy mô.

**Quy trình:**
1. Thu nhận sự kiện đã được chuẩn hóa, gắn thời gian và chi nhánh.
2. Cập nhật bộ chỉ số tăng dần; chạy đối chiếu định kỳ với nguồn.
3. Tính KPI theo định nghĩa đã duyệt, so sánh cùng kỳ và cùng điều kiện.
4. Phát hiện bất thường theo ngưỡng và đủ dữ liệu; AI giải thích dựa trên số liệu, tách nguyên nhân xác nhận khỏi giả thuyết.
5. Hiển thị giá trị, mốc cập nhật, nguồn, độ đầy đủ; cho drill-down đến đơn/lô/giao dịch.
6. Nếu cần hành động, tạo đề xuất hoặc sự cố; chuyển đúng module để thực hiện.

**Duyệt & ngoại lệ:** thay định nghĩa KPI, khóa kỳ, công bố báo cáo chính thức phải có quyền. Nguồn lỗi hiển thị `STALE`/`PARTIAL` và thời điểm cập nhật; không thay dữ liệu thiếu bằng 0.

**Đầu ra & nghiệm thu:** dashboard, báo cáo nhanh, alert; tổng theo chi nhánh khớp tổng cùng phạm vi; dữ liệu đến muộn cập nhật lại kỳ mở; người không có quyền không thấy tài chính.

## M02. Haravan — Quản lý đơn hàng tập trung

**Chức năng con:** đồng bộ catalog/variant/SKU, khách, địa chỉ, chi nhánh, đơn, thanh toán, fulfillment, hủy/đổi/trả; danh sách đơn, timeline, đối chiếu, tạo đơn và xử lý ngoại lệ.

**Kích hoạt:** Haravan webhook, đơn website, AI chat, hoặc người có quyền tạo yêu cầu; lịch reconciliation dự phòng.

**Quy trình:**
1. Nhận sự kiện hoặc intent đặt hàng; xác định nguồn và external ID; dò đơn đã có trước khi tạo mới.
2. Chuẩn hóa khách, sản phẩm, số lượng, địa chỉ, kênh, chi nhánh; yêu cầu bổ sung dữ liệu thiếu.
3. Lấy giá/ưu đãi phiên bản hiện hành, kiểm tra tồn khả dụng và điều kiện vận chuyển lạnh.
4. Nếu là đơn mới chưa xác nhận, lập bản nháp và gửi xác nhận tổng tiền, giao hàng, phí, phương thức thanh toán; giữ hàng theo TTL nếu chính sách cho phép.
5. Nhận xác nhận của khách và ghi bằng chứng; kiểm tra lại giá, tồn, thời hạn giữ. Trường hợp ngoại lệ chuyển M13.
6. Tạo đơn trên Haravan qua adapter với idempotency; lưu ánh xạ ID. Nếu timeout sau lệnh tạo, tra cứu kết quả trước khi retry.
7. Tạo nhiệm vụ soạn hàng M08; khi nhân viên xác nhận quét đúng SKU/lô, tạo yêu cầu book ship M06 theo khung giao và điều kiện lạnh.
8. Nhận trạng thái vận chuyển, thanh toán; cập nhật các trục trạng thái độc lập; đối soát M09.
9. Hoàn tất khi đủ điều kiện giao, tiền và nghiệp vụ; trường hợp hoàn/trả mở hồ sơ riêng, không xóa đơn gốc.

**Trạng thái:** `DRAFT`, `AWAITING_CUSTOMER`, `CONFIRMED`, `PROCESSING`, `READY_TO_SHIP`, `FULFILLED`, `CANCELLED`; trục thanh toán `UNPAID/PARTIAL/PAID/REFUND_PENDING/REFUNDED`; trục vận chuyển theo M06; trục đổi trả riêng. Không ép mọi trạng thái vào một enum.

**Duyệt:** giá ngoài chính sách, đơn nghi ngờ gian lận, hủy sau khi lấy hàng, hoàn tiền, điều chỉnh nhạy cảm. Hủy trước giao theo chính sách đã duyệt có thể L2 nếu đủ điều kiện.

**Ngoại lệ:** hết hàng → hỏi khách đổi vị/chi nhánh; thanh toán không xác minh → chờ; API giới hạn → backoff; webhook trùng → no-op; giao một phần → giữ từng dòng/kiện.

**Giao diện/nghiệm thu:** mã đơn nội bộ và Haravan, khách đã che dữ liệu theo quyền, dòng hàng, chi nhánh, trạng thái, vận đơn, timeline và sự cố. Cùng một đơn website + webhook không tạo trùng; tạo đơn timeout không tạo đơn thứ hai; tồn chỉ biến động một lần; hoàn một phần không hủy toàn bộ đơn.

## M03. AI Chat Sale — Ca đêm 23:00–06:00

**Chức năng con:** inbox ca đêm, chatbot tư vấn, knowledge retrieval, giỏ nháp, xác nhận đơn, theo dõi handover, danh sách AI escalations.

**Kích hoạt:** tin nhắn khách thuộc kênh được phép trong `[23:00,06:00)` theo giờ Việt Nam; điều kiện hội thoại không do nhân viên giữ quyền. Ca qua nửa đêm gắn `shift_id` theo ngày bắt đầu.

**Quy trình:**
1. Nhận message ID, dedupe; kiểm tra chính sách gửi tin, quyền liên hệ, trạng thái khóa hội thoại và lịch làm.
2. Lấy phiên bản menu/giá/chính sách đã xuất bản từ M24; kiểm tra tồn thực tế M08, không dùng trí nhớ mô hình làm nguồn giá.
3. AI phân loại nhu cầu: tư vấn, hỏi giá, đặt đơn, tra đơn, khiếu nại, ngoài phạm vi. Chỉ trả lời thông tin có căn cứ; không tự đưa tuyên bố sức khỏe hay cam kết không được duyệt.
4. Với mua hàng: hỏi số lượng, vị, khu vực, thời gian, phương thức thanh toán; không thu thập thông tin thẻ hoặc OTP; dùng dữ liệu tối thiểu.
5. Tạo giỏ nháp, tính giá/phí qua API nghiệp vụ, đề xuất chi nhánh đủ hàng; gửi tóm tắt để khách xác nhận.
6. Khách xác nhận → gọi workflow M02; chỉ báo “đã tạo đơn” khi Haravan xác nhận; xác nhận thanh toán chỉ từ nguồn giao dịch đáng tin cậy.
7. Gửi mã đơn, thời gian dự kiến và hướng dẫn bảo quản đã duyệt. Đơn đặt đêm không mặc định book ship ngay; tuân thủ giờ mở kho, thời gian giao, điều kiện bảo quản.
8. Tình huống ngoài chính sách → lập handover hoặc yêu cầu xét duyệt; thông báo khách rằng yêu cầu đang được xử lý, không hứa kết quả.
9. 06:00: ngừng nhận lượt AI sale mới, chuyển quyền hội thoại sang người trực, bàn giao tóm tắt, giỏ nháp, việc còn thiếu và SLA. Các workflow đã chốt vẫn chạy backend; bước gửi tin phải kiểm tra quyền hiện thời.
10. 23:00: chỉ chuyển hội thoại đủ điều kiện sang AI; nhân viên đang xử lý có thể giữ quyền theo cấu hình.

**Duyệt:** ưu đãi ngoài chính sách, khiếu nại an toàn thực phẩm, yêu cầu hoàn tiền, rủi ro giao dịch; AI không tự duyệt. Nhân viên có nút tiếp quản; khóa lease có fencing/version để tránh hai người/AI gửi song song.

**Ngoại lệ:** thiếu API inbox → chỉ mock hoặc luồng hỗ trợ có người trực, không giả lập thành live; khách không trả lời → hết hạn giỏ và giải phóng giữ hàng; webhook lặp → không gửi tin lần hai; prompt injection từ khách → coi như nội dung không đáng tin, không thực thi lệnh hệ thống.

**Nghiệm thu:** test qua nửa đêm, đúng 06:00/23:00, khách đổi giỏ, giá đổi, hết hàng, AI bị ngắt, nhân viên takeover; một xác nhận chỉ tạo một đơn; không gửi ngoài chính sách kênh. Chỉ số: tỷ lệ chốt, tỷ lệ bàn giao, lỗi báo giá, thời gian phản hồi và tỷ lệ hội thoại tự động đủ điều kiện.

## M04. Giám sát Chat Sale — 06:00–23:00

**Chức năng con:** live inbox monitor, ca trực, SLA timer, danh sách miss chat, bảng hiệu suất, bằng chứng, mapping nhân viên và lịch sử cảnh báo.

**Kích hoạt:** tin nhắn đến trong ca hoặc hội thoại chưa xử lý được bàn giao lúc 06:00; sự kiện phân công/trả lời/đóng hội thoại.

**Quy trình:**
1. Nhận hội thoại và tin nhắn từ API được cấp quyền; xác định `employee_id` ↔ ID HaraSocial ↔ định danh nhóm thông báo.
2. Xác định khách đang chờ phản hồi hợp lệ; loại spam, reaction, lời kết, hội thoại không yêu cầu trả lời theo quy tắc; AI phân loại trường hợp mơ hồ nhưng phải lưu lý do.
3. Nếu hội thoại chưa được phân công, báo người điều phối; không gán vi phạm cho nhân viên ngẫu nhiên. Tính SLA theo lịch làm và quy tắc tạm dừng đã duyệt.
4. Mặc định 3 phút nhắc người phụ trách; 5 phút cảnh báo nhóm; 10 phút báo quản lý; 15 phút đề xuất phân công lại. Từng mức là một event chống trùng. Cho phép cấu hình khác theo ca/kênh.
5. M07 gửi thông báo gồm mã hội thoại, mã đơn nếu có, người phụ trách, thời gian chờ, hạn xử lý và link trực tiếp.
6. Khi nhận phản hồi hợp lệ từ đúng kênh, dừng timer và đóng cảnh báo. Tin auto-ack đơn thuần không mặc định tính là trả lời; đánh giá theo chính sách.
7. Tính KPI từ hội thoại đủ điều kiện: first response, response time, miss rate, conversion và số đơn có attribution hợp lệ; tách bot và người.
8. Nếu có dấu hiệu vi phạm, lập hồ sơ chứng cứ M22/M26; người quản lý xem và xét duyệt M13; không tự động phạt/trừ KPI.

**Duyệt & ngoại lệ:** đổi SLA và định nghĩa KPI, chuyển quyền ngoài chính sách, xử phạt cần duyệt. Mất API → đánh dấu coverage gap, không tính lỗi cho khoảng thiếu dữ liệu. Nhân viên nghỉ/đổi ca → chuyển đúng người; đổi định danh không được gán nhầm. 23:00 chuyển trách nhiệm theo ca, không đóng mất hội thoại đang chờ.

**Nghiệm thu:** chỉ gửi mỗi mức cảnh báo một lần; dừng cảnh báo khi đã trả lời; đúng người sau chuyển ca; phân biệt khách gửi nhiều tin liên tiếp và một lượt chờ; báo cáo chỉ ra mẫu số và dữ liệu thiếu.

## M05. Website Commerce

**Chức năng con:** đơn web, giỏ bỏ quên, thanh toán lỗi, danh mục hiển thị, checkout health, phễu chuyển đổi.

**Kích hoạt:** checkout/submission, webhook đơn/thanh toán, sự kiện giỏ và lịch đối chiếu — chỉ với dữ liệu website cung cấp và quyền liên hệ hợp lệ.

**Quy trình:**
1. Xác định website là Haravan storefront hay nền tảng riêng; nếu Haravan đã tạo đơn, chỉ import, không tạo lần nữa.
2. Chuẩn hóa cart/order ID, SKU, khách, chi nhánh, phí; đối chiếu giá và tồn từ nguồn chính.
3. Kiểm tra trạng thái thanh toán qua PSP/webhook hoặc nguồn chuẩn; không dùng ảnh chuyển khoản làm xác nhận cuối.
4. Nếu đơn chưa được tạo, gửi intent sang M02; nếu đã có, liên kết ID và đồng bộ.
5. Gửi xác nhận theo kênh được phép; giữ hàng, chuẩn bị, giao theo M02/M08/M06.
6. Giỏ bỏ quên: sau khoảng thời gian cấu hình, kiểm tra chưa mua, consent, tần suất và giờ gửi; gửi tối đa theo chính sách; dừng khi đã mua hoặc từ chối.
7. Theo dõi lỗi checkout/giá/tồn; cảnh báo lỗi hệ thống M26 và tổng hợp phễu cho M23.

**Duyệt & ngoại lệ:** khuyến mãi/chiến dịch mới cần duyệt; khách opt-out không gửi; payment callback trùng không tạo thêm đơn; cart event không có định danh không nhắn cá nhân.

**Nghiệm thu:** đơn Haravan trùng nguồn chỉ xuất hiện một lần; thanh toán chậm không bị nhầm thất bại; không liên hệ giỏ đã mua/opt-out; phễu hiển thị coverage.

## M06. Shipping Gateway — Điều phối, theo dõi, hoàn/trả

**Chức năng con:** báo giá ship, điều phối theo SLA/chuỗi lạnh, book ship, danh sách vận đơn, tracking timeline/map nếu có dữ liệu GPS, COD, giao lại, hoàn, khiếu nại vận chuyển, báo cáo Telegram.

**Kích hoạt:** `ORDER_READY`, webhook nhà vận chuyển, kiểm tra theo lịch tối đa 15 phút/lần với đơn hoạt động cần đối chiếu, sự kiện quá hạn.

**Quy trình giao hàng:**
1. M02/M08 xác nhận đơn đủ điều kiện, hàng đã soạn, lô còn hạn phù hợp, địa chỉ và giờ giao hợp lệ.
2. Lấy báo giá/tính khả năng phục vụ qua adapter GHN/GHTK/Ahamove/GrabExpress hoặc đối tác khác đã cấp quyền. Lọc đối tác đáp ứng yêu cầu thời gian, vùng, chuỗi lạnh; không chọn chỉ vì rẻ nhất.
3. Chọn đối tác theo rule hoặc trình M13 nếu phí/rủi ro vượt ngưỡng. Tạo shipment intent duy nhất với client reference; gọi API; xác minh và lưu mã vận đơn. Nếu timeout không rõ kết quả, tra cứu trước retry, không tự book lần hai.
4. Gửi yêu cầu lấy hàng và phiếu đóng gói cho kho; nhân viên xác nhận bàn giao vật lý.
5. Nhận webhook/đọc trạng thái; chuyển sang enum chung, giữ nguyên raw status. Lưu `last_event_at`, `last_verified_at`, nguồn và ETA nếu có.
6. Cập nhật trạng thái liên kết với Haravan theo API; một đơn nhiều kiện chỉ hoàn thành fulfillment khi đủ điều kiện từng kiện.
7. Mỗi 15 phút tổng hợp các đơn đang đi, cập nhật mới, đơn trễ, thất bại/hoàn và tình trạng stale; gửi Telegram theo cấu hình. Nếu có GPS được cấp phép, hiển thị vị trí + timestamp; nếu không chỉ gửi trạng thái/khu vực gần nhất; không tự suy ra tọa độ.
8. Giao thành công: xác nhận bằng dữ liệu đối tác, cập nhật M02, M09 ghi nhận COD phải thu hoặc tiền đã xác minh; đóng shipment, không mặc định COD đã về.

**Quy trình giao thất bại/hoàn:**
1. Nhận `FAILED_DELIVERY/RETURN_REQUESTED/RETURNING`; tạo incident duy nhất theo shipment và loại sự cố; gửi ngay M07, không chờ báo cáo 15 phút.
2. Hiển thị thẻ đỏ/cam ở M06 và chi tiết M02: mã Haravan, mã vận đơn, nguyên nhân, số lần giao, phí, giá trị đơn, lô, người phụ trách, thời hạn xử lý, trạng thái tiền/kho.
3. AI tra lịch sử, kiểm tra chính sách, đề xuất liên hệ khách, giao lại, hoàn, hoặc khiếu nại. M13 duyệt nếu vượt chính sách.
4. Sau duyệt, workflow liên hệ khách theo quyền, chờ xác nhận nếu cần, cập nhật vận đơn hiện tại hoặc tạo shipment mới có parent ID; chỉ tạo mới khi chắc chắn không có hai vận đơn hoạt động trái phép.
5. Hàng về: kho xác nhận nhận vật lý, ghi lô, tình trạng, thời gian/nhiệt độ có bằng chứng; chuyển `QUARANTINED` trong M08. QA M17 quyết định xử lý; mặc định không tái bán hàng thực phẩm đã hoàn nếu không đáp ứng quy định và chính sách QA.
6. Tài chính đối chiếu phí hoàn, COD, refund và giá vốn; hoàn tiền qua quy trình M09/M13, không tự chi tiền.
7. Đóng incident khi kho, đơn, vận chuyển, tài chính đã xác minh và không còn việc mở; lưu toàn bộ lịch sử.

**Trạng thái:** `NOT_BOOKED`, `BOOKING_PENDING`, `BOOKED`, `PICKUP_PENDING`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERING`, `DELIVERED`, `FAILED_DELIVERY`, `RETURN_REQUESTED`, `RETURNING`, `RETURNED`, `CANCELLED`, `UNKNOWN`; cho phép trạng thái từng lần giao. Không làm mất raw status nhà vận chuyển.

**Ngoại lệ/nghiệm thu:** API mất → đánh dấu stale, queue an toàn; GPS không hỗ trợ → không hiển thị bản đồ giả; đơn nhiều kiện, giao lại, webhook trùng/sai thứ tự, book timeout, trả một phần, phí hoàn, COD chưa đối soát phải được test. Telegram thông báo chỉ gồm dữ liệu cần thiết, không phát tán địa chỉ/số điện thoại khách.

## M07. Notification Hub — Zalo, Telegram, nội bộ

**Chức năng con:** inbox thông báo, quản lý kênh/nhóm, mapping nhân viên, templates, routing/escalation, lịch gửi, lịch sử gửi, health check, cấu hình QR nếu được phép.

**Kích hoạt:** sự kiện miss chat, giao thất bại, xét duyệt, QA, hệ thống, báo cáo định kỳ hoặc nhắc quá hạn.

**Quy trình:**
1. Nhận event có ID, severity, đối tượng, owner, due_at; chuẩn hóa và loại trùng theo event/level/recipient.
2. Tra routing rule theo module, chi nhánh, ca và severity. Xác định định danh người nhận theo mapping đã kiểm tra.
3. Tạo thông báo nội bộ là bản chính; tạo nội dung đã che dữ liệu: mã hồ sơ, vấn đề, người phụ trách, hạn, deep link bảo vệ bởi đăng nhập.
4. Gửi qua Telegram Bot, Zalo OA/GMF, email hoặc web push theo policy; chỉ mention thật nếu API hỗ trợ và đã xác thực mapping, nếu không ghi tên/mã nhân viên dạng text và gửi nội bộ trực tiếp.
5. Lưu provider message ID/trạng thái gửi; không đánh đồng gửi thành công với đã đọc hay đã xử lý. Nếu lỗi tạm thời retry có backoff; lỗi quyền/token/nhóm thì chuyển kênh dự phòng và mở incident.
6. Nhắc/escalate khi chưa có hành động nghiệp vụ, không dựa duy nhất vào dấu đã đọc; dừng ngay khi hồ sơ được xử lý.
7. Gộp P3 theo lịch; P0/P1 gửi ngay; giới hạn tần suất và cooldown. Lưu log nhận/gửi/đóng.

**Zalo cá nhân QR:** thiết kế màn hình `Connect` cho phương thức được Zalo/đối tác chính thức cho phép. Chỉ hiện QR nếu luồng xác thực được phép thực sự hỗ trợ QR; trạng thái `UNVERIFIED` nếu chưa chứng minh. Không lưu cookie/session cá nhân không được phép, không bypass CAPTCHA hay tự động hóa tài khoản cá nhân trái điều khoản. OA/GMF không đồng nghĩa gửi vào nhóm cá nhân hiện có; có thể cần tạo nhóm OA mới và xác thực quyền mention riêng. Telegram và inbox luôn là fallback.

**Nghiệm thu:** mapping sai không tag nhầm; một event một cảnh báo mỗi cấp; mất Zalo vẫn nhận inbox/Telegram; gửi thất bại không làm mất incident; tin nhắn không tiết lộ PII ngoài phạm vi; có kiểm thử rotate/revoke token.

## M08. Quản lý kho thông minh và FEFO

**Chức năng con:** tồn theo kho/chi nhánh/SKU/lô/HSD, nhập/xuất/điều chuyển, reservation, kiểm kê, cách ly, hủy, cảnh báo cận hạn và dự báo.

**Kích hoạt:** lệnh mua/nhập, sản xuất được QA release, đơn xác nhận, hủy đơn, yêu cầu điều chuyển, kiểm kê, hàng hoàn, lịch kiểm tra HSD.

**Quy trình:**
1. Nhập kho: đối chiếu chứng từ và lô/NSX/HSD; người kho quét/đếm thực tế; nhận vào trạng thái QA phù hợp; chỉ cộng khả dụng sau release nếu cần.
2. Khi đơn xác nhận, kiểm tra tồn theo chi nhánh và lô; giữ hàng bằng transaction/row lock, TTL và reservation ID; không cho tồn khả dụng âm.
3. Phân bổ FEFO: ưu tiên lô hạn gần nhất đáp ứng hạn tối thiểu tại thời điểm giao và điều kiện bảo quản. Không bán lô hết hạn, cách ly, bị thu hồi.
4. Tạo phiếu soạn hàng; nhân viên quét SKU/lô/số lượng; mismatch → chặn xuất và mở ngoại lệ. Khi bàn giao vật lý, ghi movement xuất và giải phóng reservation tương ứng; không trừ hai lần.
5. Hủy trước xuất → release giữ hàng; hàng đã xuất chỉ tăng tồn khi thực nhận và qua QA. Điều chuyển: nguồn giảm khi bàn giao, hàng in-transit, đích tăng khi nhận hợp lệ.
6. Kiểm kê: snapshot, đếm thực tế, đối chiếu; đề xuất chênh lệch và trình duyệt; ghi adjustment có lý do, không sửa trực tiếp số dư.
7. AI dự báo tốc độ bán, cảnh báo cận hạn/hết hàng, đề xuất điều chuyển hoặc sản xuất M16; không tự tạo tồn ảo.
8. Đồng bộ số lượng bán được với Haravan theo SSOT và đối chiếu định kỳ.

**Công thức:** tồn vật lý được ghi nhận theo vị trí; `available = sellable_on_hand - active_reservations - safety_hold` (các nhóm không được trừ lặp; hàng cách ly không nằm trong sellable). Dùng ledger bất biến theo movement; số dư là read model có thể tái dựng. Đơn vị chuẩn, quy đổi có version.

**Duyệt:** điều chỉnh kiểm kê, hủy hàng, release QA, điều chuyển vượt ngưỡng, đổi policy FEFO. Các hoạt động vật lý có chứng cứ.

**Nghiệm thu:** đơn đồng thời không oversell; hết TTL giải phóng đúng; hàng hoàn không tự bán; lô cận hạn bị chặn đúng chính sách; ledger khớp tổng; không âm; truy được lô tới đơn và ngược lại.

## M09. Tài chính, đối soát và báo cáo

**Chức năng con:** doanh thu, đơn/tiền, phí, giá vốn, công nợ, COD, sao kê, đối soát, hoàn tiền, khóa kỳ, xuất báo cáo.

**Kích hoạt:** đơn, payment/PSP callback, giao thành công, sao kê ngân hàng, file đối soát COD, refund, chi phí và lịch ngày/tháng/năm.

**Quy trình:**
1. Nhận dữ liệu theo nguồn, lưu batch, checksum, transaction reference; chuẩn hóa tiền VND bằng integer/decimal chính xác, không dùng floating point.
2. Ghi sổ vận hành theo sự kiện: giá trị đơn, giảm giá, thuế, phí ship, thanh toán, khoản phải thu, tiền thực nhận, hoàn tiền, giá vốn; có mã đối tượng và chính sách ghi nhận đã duyệt.
3. Đối chiếu tự động theo transaction ID/đơn/vận đơn/số tiền/thời gian; exact match trước, fuzzy match chỉ đề xuất. Hỗ trợ một giao dịch nhiều đơn, COD gom nhiều vận đơn, thanh toán một phần.
4. Chênh lệch → hồ sơ reconciliation có loại, số tiền, bằng chứng, người phụ trách và hạn; AI đề xuất đối chiếu nhưng không tự làm cân sổ bằng bút toán giả.
5. Khi cần hoàn tiền, kiểm tra số đã nhận, số đã hoàn, phương thức thanh toán, điều kiện trả hàng; tạo đề xuất M13. Sau duyệt, tự gửi yêu cầu refund qua PSP được cấp quyền nếu có và policy cho phép; nếu không tạo nhiệm vụ kế toán. Không tự chuyển tiền ngân hàng ngoài phạm vi đã được phê duyệt/cấp quyền. Chỉ ghi đã hoàn khi nguồn xác nhận.
6. Tạo báo cáo ngày (ví dụ 07:00 ngày sau), tuần, tháng, quý, năm theo lịch cấu hình; lọc chi nhánh, kênh, SKU, nhân viên; xuất Excel/CSV/PDF qua job nền, link có thời hạn.
7. Kế toán duyệt và khóa kỳ; dữ liệu đến sau tạo điều chỉnh có dấu vết, không sửa kỳ khóa tùy ý. Phân biệt báo cáo tạm tính với báo cáo đã khóa.

**Định nghĩa chỉ số:** GMV/giá trị đơn không phải doanh thu; doanh thu ghi nhận theo chính sách kế toán; tiền thực nhận từ nguồn thanh toán; COD chưa về là phải thu; lợi nhuận gộp = doanh thu thuần theo chính sách − giá vốn tương ứng. Lợi nhuận chỉ có ý nghĩa khi dữ liệu giá vốn đủ; tránh tính trùng VAT/phí/chiết khấu. Hiển thị coverage và kỳ.

**Duyệt & nghiệm thu:** refund, match mơ hồ, bút toán điều chỉnh, khóa/mở kỳ và thay chính sách cần quyền. Test COD nhiều đơn, refund một phần/lặp, file sao kê trùng, chênh lệch phí, kỳ khóa, doanh thu không đồng nhất dòng tiền; xuất báo cáo khớp drill-down và quyền.

## M10. IAM — Tài khoản và phân quyền

**Chức năng con:** tài khoản, MFA, role, quyền theo chi nhánh, service account, mapping định danh, session, audit.

**Kích hoạt:** tuyển dụng, thay vai trò/chi nhánh, yêu cầu cấp quyền, nghỉ việc, đăng nhập bất thường.

**Quy trình:**
1. Quản trị có quyền tạo lời mời gắn employee ID duy nhất, chi nhánh và vai trò dự kiến.
2. Người có thẩm quyền duyệt quyền nhạy cảm theo nguyên tắc tối thiểu; cấm tự nâng quyền, tách người yêu cầu và duyệt.
3. Kích hoạt, thiết lập xác thực/MFA; ghi phiên, thiết bị và thời hạn; phân quyền ở backend cho mọi API và socket room.
4. Khi đổi vai trò/chi nhánh, cập nhật version quyền, vô hiệu session/quyền cũ khi cần và chuyển các nhiệm vụ đang giữ.
5. Nghỉ việc: revoke token/session, disable account, bỏ mapping nhóm và bàn giao nhiệm vụ; lưu lịch sử, không xóa audit.
6. Service account cho từng worker/AI có quyền hẹp, hạn mức, rotation; không chia sẻ tài khoản admin.

**Vai trò:** Super Admin, CEO, Ops Manager, Branch Manager, Accountant, Chat Sale, Warehouse, Production, QA/QC, HR, Marketing, DEV, Auditor, AI Service Account. Quyền tách `view/create/update/approve/export/restore/configure/maintain/manage_integrations`; row scope theo chi nhánh. DEV không mặc định đọc PII hay tài chính; auditor chỉ đọc trong phạm vi.

**Nghiệm thu:** API direct request không vượt quyền; cross-branch bị chặn; revoked token không dùng được; role change cập nhật socket; người tạo không tự duyệt hồ sơ bị cấm; audit không bị sửa bởi người thường.

## M11. Integration Center — Quản lý kết nối API

**Chức năng con:** catalog adapter, OAuth/token, scopes, webhook registry, mapping, sandbox, sync jobs, rate limit, health, replay.

**Kích hoạt:** kết nối mới, token sắp hết hạn, webhook/sync, thay cấu hình, lỗi liên tục.

**Quy trình:**
1. Kiểm tra capability matrix và loại môi trường; admin được phép tạo kết nối qua luồng chính thức.
2. Cất bí mật trong secret store, chỉ hiển thị fingerprint/hạn; xác nhận scopes tối thiểu.
3. Test read-only và ghi sandbox có kiểm soát; cấu hình webhook, xác minh nguồn, ánh xạ ID/trường/status.
4. Initial sync theo trang/cursor, snapshot và checkpoint; chuyển incremental sync sau đối chiếu.
5. Xử lý webhook, rate limit, backoff+jitter, circuit breaker; log đã che bí mật.
6. Nếu token hết hạn, refresh khi hợp lệ; nếu không yêu cầu reconnect và bật fallback. Khi mất quyền ghi, ngừng tác vụ ghi thay vì giả thành công.
7. Định kỳ reconciliation; hiển thị dữ liệu thiếu/trễ; cho replay event có quyền, chống trùng, lưu audit.

**Duyệt:** kết nối production, tăng scope, thay mapping SSOT, replay hàng loạt, rotate khóa nhạy cảm.

**Nghiệm thu:** mock/sandbox/live rõ ràng; token hết hạn, 429, 5xx, pagination, webhook giả, malformed payload, timeout sau ghi và revoke quyền đều có test.

## M12. AI Command Center

**Chức năng con:** Agent registry, task queue, timeline, prompt/version, tool permissions, quota, cost, evaluations, dry-run, emergency stop.

**Agent đề xuất:** Sales, Orders, Shipping, Inventory, Finance, Customer Care, Employee Monitoring, Production, Quality, Procurement, System Monitoring, Reporting/BI; có thể dùng chung mô hình nhưng quyền/tool và workflow tách biệt.

**Kích hoạt:** workflow hoặc tác vụ có phần cần AI; lịch phân tích; yêu cầu CEO được cấp quyền.

**Quy trình:**
1. Workflow tạo task với schema, mục tiêu, thời hạn, scope dữ liệu, tool allowlist, giới hạn token/chi phí.
2. AI Gateway chọn mô hình theo loại tác vụ/chi phí; truy xuất dữ liệu đã phân quyền và giảm PII; lưu model/prompt/knowledge version.
3. AI trả kết quả cấu trúc (intent, dữ liệu trích xuất, đề xuất, evidence IDs, mức bất định). Validate JSON/schema và business rules; không tự tin dựa chỉ vào con số confidence do AI tự khai.
4. Nếu tác vụ deterministic thì engine xử lý, không gọi AI thêm; nếu không đủ bằng chứng, yêu cầu dữ liệu hoặc chuyển người.
5. Policy engine quyết định L1/L2/L3; ghi action intent; M13 xử lý nếu cần; tool execution qua API có khóa chống trùng.
6. Kiểm tra kết quả với nguồn chuẩn; phát event cho bước tiếp theo; lưu audit, token/cost/latency và lỗi.
7. Theo dõi chất lượng bằng tập test và mẫu đã review; có kill switch theo agent/module; rollback prompt/model khi lỗi tăng.

**Duyệt & ngoại lệ:** thay tool quyền, policy, prompt ảnh hưởng nghiệp vụ, model production cần review; vượt budget → dùng rules/fallback hoặc pause; model outage → không đoán, retry giới hạn/handover.

**Nghiệm thu:** prompt injection không cấp quyền; output sai schema không thực thi; tool timeout không lặp tác dụng; kill switch chặn hành động mới; chi phí có phân bổ từng workflow; không lộ reasoning nội bộ hoặc secret.

## M13. Human Approval Center — Trung tâm xét duyệt

**Chức năng con:** hàng chờ theo quyền, hồ sơ/bằng chứng, duyệt/từ chối/yêu cầu bổ sung, nhiều cấp, ủy quyền có hạn, SLA, lịch sử.

**Kích hoạt:** workflow đến L3, vượt ngưỡng, xung đột hoặc thay đổi trọng yếu.

**Quy trình:**
1. Tạo approval request chứa action type, object ID, policy version, snapshot/hash dữ liệu, phương án, chi phí/tác động, bằng chứng, người duyệt, deadline.
2. Dừng đúng bước `WAITING_APPROVAL`; giữ hoặc giải phóng reservation theo TTL nghiệp vụ; không khóa tài nguyên vô hạn.
3. M07 thông báo đúng người; giao diện cho xem chi tiết và tác động trước khi duyệt. Duyệt hàng loạt chỉ với loại low-risk đã quy định.
4. Người duyệt đăng nhập, quyền hợp lệ, không xung đột lợi ích; ghi quyết định, lý do, thời gian, approval version. Nhiều cấp phải đủ cấp.
5. Duyệt → phát `APPROVAL_GRANTED` qua outbox; worker tự lấy workflow, kiểm tra lại quyền, dữ liệu, hạn và policy. Nếu thay đổi trọng yếu/hết hạn → yêu cầu duyệt mới.
6. Nếu hợp lệ, tự thực thi đúng action intent đã duyệt; xác minh kết quả, tiếp tục các bước sau, cập nhật timeline và báo người duyệt. Không bấm thêm nút chạy.
7. Từ chối → dừng hoặc lập đề xuất mới có ID/version riêng; yêu cầu bổ sung → chờ dữ liệu; quá hạn → escalate, không tự duyệt.

**Nghiệm thu:** nhấn duyệt hai lần chỉ một quyết định có hiệu lực; worker restart không làm mất phê duyệt; sửa giá/số lượng sau duyệt buộc re-approval nếu trọng yếu; không tự phê duyệt; quyết định bị từ chối không được chạy; hiển thị `APPROVED` khác `EXECUTED`.

## M14. Bảo trì độc lập và giám sát hệ thống

**Chức năng con:** module registry, dependency map, maintenance schedule, read-only, queue drain, health, release, rollback, cảnh báo.

**Kích hoạt:** DEV/ops lên lịch, lỗi nghiêm trọng, update phiên bản, vượt ngưỡng tài nguyên.

**Quy trình:**
1. Chọn module, lý do, thời gian, phạm vi ghi/đọc, dependency ảnh hưởng, rollback plan; người có quyền duyệt nếu production.
2. Chuyển `DRAINING`: ngừng nhận job ghi mới, để tác vụ an toàn đang chạy hoàn tất hoặc checkpoint; ingress webhook vẫn lưu inbox nếu có thể.
3. Chuyển `MAINTENANCE/READ_ONLY`; hiển thị banner riêng, gửi M07; module khác hoạt động trong giới hạn phụ thuộc. Ví dụ kho dừng ghi thì đơn có thể tiếp nhận nháp nhưng không xác nhận tồn mới.
4. Snapshot/migration backup cần thiết; cập nhật code/config; chạy health checks và smoke tests, kiểm tra schema tương thích và queue.
5. Nếu lỗi → rollback tương thích hoặc forward-fix theo runbook; giữ module degraded, không replay mù.
6. Nếu ổn → `RECOVERING`, replay sự kiện theo checkpoint, giới hạn tốc độ; đối chiếu nguồn; mở lại `ACTIVE` sau khi đạt tiêu chí.

**Trạng thái:** `ACTIVE`, `DRAINING`, `READ_ONLY`, `MAINTENANCE`, `RECOVERING`, `DEGRADED`, `DISABLED`.

**Nghiệm thu:** bảo trì M03 không làm mất đơn M02; shared DB outage phải báo ảnh hưởng thật, không cam kết mọi module độc lập tuyệt đối; queue không mất; restart/rollback không lặp thao tác; trạng thái hiển thị đúng.

## M15. Data Center — Backup, restore, chất lượng dữ liệu

**Chức năng con:** backup jobs, manifest, kiểm tra checksum, restore drill, retention, data quality, archive, export.

**Kích hoạt:** lịch tăng dần/full, trước migration, cảnh báo dữ liệu, yêu cầu restore.

**Quy trình backup:**
1. Lập snapshot nhất quán theo watermark hoặc transaction; xuất dữ liệu module có schema version và trường cần thiết; loại bỏ secret, giảm PII theo chính sách.
2. Gom theo module/ngày/batch, JSON/JSONL nén `.gz`, mã hóa trước upload nếu nhạy cảm; không tạo file cho mỗi sự kiện.
3. Tạo manifest: backup_id, timestamp UTC, module, checkpoint, record_count, checksum, encryption key reference, schema version.
4. Lưu staging an toàn, upload resumable tới Google Drive qua tài khoản có quyền hẹp; tự tạo folder idempotent, lưu folder ID tránh trùng tên.
5. Đọc lại metadata/checksum hoặc kiểm chứng tải thử; đánh dấu `VERIFIED` khi đủ; retry giới hạn khi quota/network lỗi, cảnh báo nếu chậm.
6. Backup PostgreSQL nhất quán riêng (logical/physical + WAL/PITR nếu cấu hình), lưu bản mã hóa ở vị trí độc lập; JSON là bản trao đổi/truy xuất, không bảo đảm phục hồi toàn bộ schema/constraints.
7. Retention theo phân loại và chính sách pháp lý; không xóa bản cuối cùng tốt; hold cho hồ sơ đang điều tra; kiểm tra định kỳ.

**Quy trình restore:** yêu cầu M13 → chọn bản đã verify và mốc → kiểm tra khóa mã hóa, schema và checksum → restore môi trường cách ly → kiểm tra quan hệ, số lượng, ledger, workflow và audit → phê duyệt cutover → dừng ghi/đồng bộ phù hợp → phục hồi, reconcile dữ liệu ngoài, mở lại. Không ghi đè production trực tiếp từ file JSON.

**Mục tiêu đề xuất:** backup JSON tăng dần 15–60 phút, snapshot ngày; RPO 15 phút và RTO 4 giờ là mục tiêu cần thiết kế WAL/backup phù hợp và diễn tập xác nhận, không phải SLA đã đạt. Định kỳ thử restore tối thiểu hằng tháng theo cấu hình.

**Nghiệm thu:** giả lập mất Drive, quota, file lỗi, mất VPS, restore version cũ; không đánh dấu backup thành công nếu chưa verify; không mất dữ liệu ngoài RPO đã duyệt; secret không có trong JSON.

---
# PHẦN B — 12 HỆ SINH THÁI MỞ RỘNG VÀ QUY TRÌNH VẬN HÀNH

## M16. AI Production Planning — Quản lý sản xuất

**Mục tiêu:** cân đối nhu cầu, năng lực xưởng, nguyên liệu, hạn sử dụng, tồn và kế hoạch giao để giảm thiếu hàng và hủy hàng.

**Chức năng con:** dự báo theo SKU/ngày/chi nhánh, công thức BOM phiên bản, kế hoạch sản xuất, lệnh sản xuất, ca/máy, nguyên liệu, WIP, năng suất, hao hụt, yield và giá thành.

**Kích hoạt:** lịch lập kế hoạch mỗi ngày (đề xuất 17:00 cho ngày kế tiếp), đơn sỉ/đặt trước, tồn dưới ngưỡng, đơn biến động, nguyên liệu thiếu, lô bị QA giữ.

**Quy trình:**
1. Thu thập lịch sử bán, đơn xác nhận/đặt trước, tồn bán được theo lô và HSD, hàng đang về, chương trình khuyến mãi, thời gian cung ứng và năng lực thực tế. Không cộng trùng đơn đã nằm trong dự báo; không hiểu số bán bằng nhu cầu thật khi hết hàng.
2. Dự báo nhu cầu theo từng vị và chi nhánh; đưa khoảng dự báo, dữ liệu thiếu, sai số lịch sử, lý do sự kiện đặc biệt. Ưu tiên mô hình đơn giản có baseline trước khi thêm AI nâng cao.
3. Tính nhu cầu ròng: đơn cam kết + nhu cầu bổ sung chưa được tính trong đơn cam kết + tồn an toàn mục tiêu − tồn bán được tại thời điểm cần − hàng vào đã xác nhận. Cân đối HSD, FEFO, thời gian sản xuất và giao.
4. Lập kế hoạch theo batch size, công thức BOM đã duyệt, khả năng máy/ca, vệ sinh chuyển mẻ và nguyên liệu; nếu thiếu nguyên liệu gửi đề xuất mua M21, nếu quá công suất đề xuất ưu tiên/điều chỉnh giao.
5. Tạo phương án sản lượng từng SKU, chi phí/hao hụt dự kiến, mức đáp ứng nhu cầu, nguy cơ dư cận hạn. Quản lý xưởng xét duyệt kế hoạch/lệnh sản xuất ở M13.
6. Sau duyệt, tự phát hành lệnh, giữ nguyên liệu đủ điều kiện M08, tạo mã lô và checklist công đoạn; gửi nhiệm vụ cho xưởng. Người vận hành ghi/scan nguyên liệu, thời gian, sản lượng thực tế, thông số thiết bị; cảm biến chỉ ghi tự động khi có tích hợp.
7. Nếu sai thông số, thiếu nguyên liệu, chênh yield hoặc máy lỗi, tạm dừng công đoạn liên quan và mở hồ sơ M17/M26; không tự điều chỉnh công thức.
8. Kết thúc mẻ: ghi tiêu hao thực tế, thành phẩm, phụ phẩm/hủy, chi phí; thành phẩm vào `QA_HOLD`; QA lấy mẫu và quyết định release. Sau release, tự nhập kho bán được, đề xuất điều chuyển chi nhánh và cập nhật tồn.
9. So sánh kế hoạch/thực tế, forecast error, hao hụt, năng suất và tồn cuối ngày; cập nhật mô hình dự báo theo dữ liệu đã xác nhận.

**Trạng thái:** `DRAFT_PLAN`, `PENDING_APPROVAL`, `APPROVED`, `MATERIAL_RESERVED`, `IN_PRODUCTION`, `ON_HOLD`, `QA_PENDING`, `RELEASED`, `REJECTED`, `CLOSED`.

**Phê duyệt:** BOM mới, thay công thức, kế hoạch/lệnh vượt ngưỡng, thay số lượng lớn, xử lý sản phẩm không đạt, hủy nguyên liệu/thành phẩm. Sản xuất và kiểm nghiệm là công việc vật lý, không AI tự xác nhận.

**Ngoại lệ:** nguyên liệu thiếu → kế hoạch thay thế, không tự thay nguyên liệu; mất dữ liệu bán → forecast degraded; lô QA fail → block phân phối; máy hỏng → replan và báo đơn ảnh hưởng. Lệnh đang chạy giữ BOM version gốc.

**Giao diện:** lịch sản xuất, bảng đề xuất theo vị, công suất và nguyên liệu, kanban lệnh, timeline mẻ, liên kết QA và kho.

**Đầu ra/KPI/nghiệm thu:** kế hoạch ngày, phiếu sản xuất, trace lot, yield và forecast bias/WAPE khi có đủ mẫu; kế hoạch không vượt năng lực đã khai báo; QA chưa release không được bán; test thiếu nguyên liệu, đơn sỉ đột xuất, lô lỗi và thay BOM giữa mẻ.

## M17. Quality Control Center — QA/QC và truy xuất nguồn gốc

**Mục tiêu:** kiểm soát nguyên liệu, quy trình, lô thành phẩm, điều kiện bảo quản, sản phẩm không phù hợp, khiếu nại và thu hồi.

**Chức năng con:** supplier quality, checklist nhập nguyên liệu, HACCP/CCP theo SOP đã duyệt, kết quả kiểm nghiệm, mẫu lưu, QA release, NCR/CAPA, truy xuất lô, recall, hồ sơ tài liệu.

**Kích hoạt:** nhận nguyên liệu, lệnh sản xuất, dữ liệu công đoạn, hoàn thành mẻ, khiếu nại, cảnh báo chuỗi lạnh, hàng trả về, lịch kiểm nghiệm.

**Quy trình:**
1. Gắn mã lô nguyên liệu, nhà cung cấp, chứng từ, ngày nhận; tạo checklist và tiêu chí chấp nhận từ SOP phiên bản hiệu lực.
2. QA/QC thực hiện lấy mẫu/kiểm tra thực tế; ghi kết quả, phương pháp, thiết bị, người thực hiện và evidence. AI hỗ trợ OCR/chuyển dữ liệu nhưng kết quả gốc phải được xác nhận khi cần.
3. So sánh với giới hạn được QA phê duyệt; thiếu kết quả, vượt giới hạn hoặc thiết bị chưa hiệu chuẩn → `HOLD`, không release. Các thông số thanh trùng, nhiệt độ, HSD, giới hạn vi sinh phải lấy từ SOP/hồ sơ đã thẩm định, không tự đặt từ AI.
4. Trong sản xuất, ghi liên kết lô nguyên liệu → batch → lô thành phẩm; theo dõi CCP, checklist vệ sinh, sai lệch, mẫu lưu và vị trí lưu mẫu. Tạo NCR nếu không phù hợp.
5. Thành phẩm sau sản xuất vào QA hold. AI tập hợp bằng chứng, chỉ ra dữ liệu thiếu và đề xuất `RELEASE/HOLD/REJECT`; QA có thẩm quyền quyết định trên M13 theo tiêu chí thực tế.
6. Release → tự cập nhật kho bán được và event M08/M16; reject/hold → khóa lô, tạo hồ sơ xử lý, phân tích nguyên nhân, CAPA, hủy hoặc phương án hợp lệ sau duyệt.
7. Khi có khiếu nại hoặc nguy cơ thu hồi: xác định các lô liên quan, chặn bán ngay theo rule an toàn được duyệt trước, truy đơn/chi nhánh/khách bị ảnh hưởng; mở P0/P1; QA/ban điều hành duyệt phạm vi, thông điệp và kế hoạch thu hồi theo nghĩa vụ áp dụng.
8. Theo dõi hàng thu hồi thực tế, đối soát số lượng, xử lý cách ly/hủy, ghi liên hệ và báo cáo; đánh giá hiệu quả CAPA trước khi đóng hồ sơ. Không tự phát thông báo pháp lý hoặc thu hồi công khai chưa được người có thẩm quyền xác nhận.

**Trạng thái:** `PENDING_INSPECTION`, `HOLD`, `RELEASED`, `REJECTED`, `RECALL_BLOCKED`, `DISPOSED`; NCR `OPEN/INVESTIGATING/CAPA_PENDING/VERIFICATION/CLOSED`.

**Duyệt:** release, quyết định xử lý lô, thay tiêu chí SOP, kế hoạch thu hồi, thông điệp công khai, tiêu hủy. Hệ thống được tự khóa lô theo rule an toàn đã duyệt, nhưng không tự mở khóa.

**Ngoại lệ:** mẫu thiếu → giữ lô; cảm biến sai/không hiệu chuẩn → không dùng dữ liệu để tự release; khách khiếu nại nghi an toàn → escalation ngay; hàng hoàn → QA hold, ưu tiên không tái bán theo chính sách thực phẩm.

**Giao diện:** bảng màu trạng thái lô, form checklist, hồ sơ mẫu lưu, đồ thị CCP, sơ đồ truy xuất một bước trước/một bước sau, recall dashboard và CAPA.

**Nghiệm thu:** một lô nguyên liệu ảnh hưởng nhiều thành phẩm đều truy ra; lô block không tạo đơn mới; cảnh báo lô đã giữ tới kho/chi nhánh; kết quả test thiếu không release; audit đầy đủ người xác nhận và phiên bản SOP; diễn tập thu hồi có reconciliation số lượng.

## M18. Cold Chain Monitoring — Giám sát chuỗi lạnh

**Mục tiêu:** bảo vệ điều kiện bảo quản từ kho, xưởng, tủ chi nhánh đến giao hàng trong phạm vi thiết bị đo thực tế.

**Chức năng con:** registry cảm biến/tủ/kho/thiết bị vận chuyển, dữ liệu nhiệt độ, trạng thái kết nối, ngưỡng theo SKU/zone, cảnh báo, excursion incident, hiệu chuẩn, báo cáo lịch sử.

**Kích hoạt:** telemetry từ cảm biến/API/MQTT được phép; lịch đo thủ công có bằng chứng nếu chưa lắp IoT; thiết bị mất tín hiệu, vượt ngưỡng.

**Quy trình:**
1. Gán sensor ID vào zone, vị trí, thiết bị, chu kỳ đọc, đơn vị và ngày hiệu chuẩn; xác định ngưỡng/cửa sổ thời gian do QA duyệt cho sản phẩm tương ứng.
2. Nhận telemetry, chuẩn hóa °C và timestamp, kiểm tra chữ ký/nguồn, giá trị lỗi và dữ liệu trễ; lưu raw/aggregate theo retention.
3. Rule engine đánh giá vượt ngưỡng theo thời lượng, hysteresis và chất lượng dữ liệu; phân biệt vượt nhiệt độ với mất tín hiệu. Không tự coi thời gian không có số đo là đạt chuẩn.
4. Tạo cảnh báo M07/M26, gắn zone, mức độ, thời gian bắt đầu, min/max, thiết bị và danh sách lô/đơn có khả năng bị ảnh hưởng theo khoảng thời gian tồn tại tại zone.
5. Theo policy đã duyệt, chặn xuất các lô bị ảnh hưởng, yêu cầu nhân viên kiểm tra tủ, nguồn điện, cửa, cảm biến hoặc vận chuyển. Nếu không có GPS/nhiệt kế xe, hiển thị không có dữ liệu, không suy diễn nhiệt độ.
6. QA đánh giá dữ liệu và thời lượng, điều kiện sản phẩm, kiểm nghiệm bổ sung nếu cần; duyệt xử lý/release/reject ở M13/M17.
7. Sau khi thiết bị ổn định và sự cố được QA xác minh, đóng alert; ghi thời gian khắc phục, CAPA và lịch bảo trì/hiệu chuẩn.

**Trạng thái:** thiết bị `ONLINE/OFFLINE/STALE/CALIBRATION_DUE/FAULT`; sự cố `DETECTED/ACKNOWLEDGED/CONTAINED/QA_REVIEW/RESOLVED`.

**Duyệt & ngoại lệ:** thay ngưỡng, override cảnh báo, release lô bị phơi nhiễm cần QA duyệt; cảm biến offline → kiểm tra thủ công và đánh dấu coverage gap; không gửi cảnh báo lặp liên tục cho cùng excursion.

**Giao diện:** sơ đồ zone, biểu đồ nhiệt độ theo thời gian, mốc cuối, alert và danh sách lô ảnh hưởng; phân biệt telemetry đo được với dữ liệu nhập tay.

**Nghiệm thu:** mất tín hiệu không hiển thị bình thường; vượt ngưỡng đúng thời lượng tạo một incident; lô đúng khoảng thời gian được khóa; QA release mới mở; test đồng hồ cảm biến lệch, data đến muộn và hiệu chuẩn quá hạn.

## M19. AI CRM & Customer Intelligence — Quản trị khách hàng

**Mục tiêu:** hiểu hành vi mua và chăm sóc phù hợp, không gửi spam hoặc làm lộ thông tin cá nhân.

**Chức năng con:** hồ sơ 360°, lịch sử mua/chat, preference, phân nhóm RFM/VIP, loyalty nếu triển khai, ticket CSKH, khách lâu chưa mua, consent, chiến dịch chăm sóc.

**Kích hoạt:** khách mới, đơn giao thành công, khiếu nại, chu kỳ phân nhóm, khách đạt điều kiện chăm sóc, opt-in/opt-out.

**Quy trình:**
1. Đồng bộ hồ sơ từ nguồn hợp lệ; normalize số điện thoại/ID kênh và email khi có; exact match theo identifier đáng tin cậy. AI chỉ đề xuất merge mơ hồ, người có quyền xác nhận để tránh gộp nhầm khách.
2. Gắn đơn hàng, chat, ticket, sở thích khách tự cung cấp, consent theo mục đích/kênh, mốc cập nhật; không suy diễn thuộc tính nhạy cảm.
3. Tính RFM, số lần mua, giá trị, vị thường chọn, khoảng cách giữa các lần mua; phân nhóm bằng rule đã duyệt, loại đơn hủy/hoàn theo định nghĩa.
4. Khi phát sinh ticket, AI phân loại, tóm tắt, tra đơn/lô và đề xuất trả lời; khiếu nại an toàn thực phẩm chuyển M17 ngay.
5. Theo trigger chăm sóc, kiểm tra consent, giới hạn kênh, frequency cap, quiet hours, lịch sử gửi, đơn vừa mua; chọn template đã duyệt và thông tin chính xác.
6. Chiến dịch mới/ưu đãi ngoài chính sách trình M13; sau duyệt tự chọn nhóm đủ điều kiện, gửi theo batch và dừng nếu opt-out/khách đã mua/đạt giới hạn.
7. Ghi delivery/response/conversion theo attribution, không coi trùng hợp là nguyên nhân chắc chắn; cập nhật hồ sơ và đề xuất cải thiện.
8. Khi có yêu cầu sửa/xóa dữ liệu, xác minh quyền, áp dụng chính sách lưu trữ/nghĩa vụ pháp lý và cập nhật nguồn liên quan; không xóa audit bắt buộc tùy ý.

**Trạng thái ticket:** `OPEN`, `ASSIGNED`, `WAITING_CUSTOMER`, `WAITING_APPROVAL`, `RESOLVED`, `CLOSED`; campaign `DRAFT/APPROVED/SCHEDULED/RUNNING/PAUSED/COMPLETED`.

**Duyệt & ngoại lệ:** merge mơ hồ, chiến dịch mới, voucher ngoài chính sách, dữ liệu xuất lớn, xử lý khiếu nại nhạy cảm; khách không đồng ý nhận tiếp thị → chặn; mất quyền kênh → không gửi fallback trái consent.

**Giao diện:** customer profile, timeline, segment builder, ticket inbox, campaign preview, consent ledger.

**Nghiệm thu:** hai khách trùng tên không tự merge; opt-out có hiệu lực trước gửi; không gửi trùng qua nhiều kênh ngoài policy; quyền chi nhánh đúng; báo cáo phân nhóm có mẫu số, kỳ và dữ liệu thiếu.

## M20. Branch Management — Quản lý chi nhánh

**Mục tiêu:** điều hành từng cửa hàng/xưởng, đánh giá doanh thu, tồn, chi phí, chất lượng và ca trực cùng tiêu chuẩn.

**Chức năng con:** hồ sơ chi nhánh, giờ mở cửa, năng lực giao, kho, chỉ tiêu, ca trực, checklist mở/đóng ca, chi phí, hao hụt, bảng xếp hạng và điều chuyển.

**Kích hoạt:** mở/đóng chi nhánh, mở/đóng ca, đơn mới, báo cáo ngày, tồn thiếu, chênh quỹ, checklist quá hạn.

**Quy trình:**
1. Thiết lập branch ID, mapping Haravan location, kho, người quản lý, khu vực giao, giờ hoạt động, ngưỡng tồn, chỉ tiêu đã duyệt.
2. Mở ca: tạo checklist vệ sinh, tồn đầu ca, thiết bị lạnh, tiền/quỹ nếu có; nhân viên xác nhận việc vật lý; đồng bộ lịch HR.
3. Trong ca: nhận số liệu đơn, thanh toán, tồn, hủy hàng, SLA chat, vận chuyển và cảnh báo QA; route đơn theo vùng, khả năng giao và tồn đúng chi nhánh.
4. AI so sánh thực tế với mục tiêu và cùng kỳ, phát hiện bất thường như hao hụt cao, tồn cận hạn, doanh thu giảm, thiếu người; đề xuất điều chuyển M08, sản xuất M16, hoặc xử lý sự cố M26.
5. Đóng ca: tổng hợp doanh thu theo phương thức, tiền thực nhận/quỹ, đơn chưa giao, tồn và sai lệch; quản lý xác nhận kiểm đếm, bàn giao công việc mở; chênh lệch chuyển M09/M13.
6. Báo cáo ngày/tuần/tháng: doanh thu, giá vốn, hao hụt, phí, lợi nhuận gộp và chi phí đủ dữ liệu. So sánh theo số giờ mở, quy mô, khu vực; không đánh đồng doanh thu cao với hiệu quả cao.
7. Nếu tạm dừng chi nhánh, duyệt kế hoạch, ngừng phân đơn mới và chuyển đơn/tồn/nhân sự hợp lệ; giữ hồ sơ cũ.

**Trạng thái:** branch `ACTIVE/PAUSED/CLOSED`; shift `OPENING/OPEN/CLOSING/RECONCILIATION/CLOSED`.

**Duyệt & ngoại lệ:** thay chỉ tiêu/giờ mở/chi nhánh, chênh quỹ, điều chuyển lớn, đóng cửa cần quyền; mất dữ liệu chi nhánh → báo stale, không tự đánh KPI 0; thiếu kiểm đếm → giữ ca pending.

**Giao diện:** bản đồ/ danh sách chi nhánh, dashboard so sánh, checklist ca, bảng đối soát, công việc tồn đọng.

**Nghiệm thu:** branch mapping không sai; manager chỉ thấy chi nhánh mình; đơn chuyển chi nhánh có audit; báo cáo ca và ngày khớp phạm vi; chênh quỹ không tự cân; chi nhánh tạm dừng không nhận đơn mới.

## M21. Supplier & Procurement — Nhà cung cấp và mua hàng

**Mục tiêu:** mua đúng số lượng, đúng chất lượng, đúng thời điểm, kiểm soát công nợ và giá nhập.

**Chức năng con:** hồ sơ nhà cung cấp, hợp đồng/giá, chứng từ, lead time, yêu cầu mua PR, báo giá, PO, nhận hàng GRN, QA, đối chiếu hóa đơn và công nợ.

**Kích hoạt:** M16 thiếu nguyên liệu, tồn dưới reorder point, nhu cầu mua định kỳ, đề xuất người dùng có quyền, nhà cung cấp trễ.

**Quy trình:**
1. Thu dữ liệu BOM, kế hoạch, tồn nguyên liệu đạt QA, hàng đang đặt, lead time, MOQ, HSD, ngân sách và mức tồn an toàn.
2. Tính nhu cầu mua ròng không trùng với PO đang mở; AI đề xuất số lượng/ngày cần, nguồn và rủi ro tồn dư.
3. Lọc nhà cung cấp đã duyệt theo tiêu chuẩn chất lượng, giá, lịch sử giao, giấy tờ và năng lực. Thu báo giá nếu cần; lưu bằng chứng, không tự bịa giá.
4. Tạo PR kèm lý do, chi phí, ngân sách, so sánh báo giá; trình M13 theo hạn mức. Sau duyệt tự tạo PO, gửi qua kênh được phép, chờ nhà cung cấp xác nhận.
5. Theo dõi lịch giao; nhắc trễ, cảnh báo M16; thay số lượng/giá trọng yếu cần amendment và duyệt lại.
6. Khi hàng đến, kho đối chiếu PO, đếm/scan, lập GRN và mã lô, QA M17 kiểm tra; hàng thiếu/thừa/lỗi tạo NCR. Chỉ ghi tồn khả dụng nếu đạt điều kiện.
7. Kế toán đối chiếu ba bên PO–GRN–hóa đơn/chứng từ; chênh lệch tạo case, không tự thanh toán. Tạo khoản phải trả theo chính sách; người có quyền thực hiện/duyệt thanh toán.
8. Đóng PO khi nhận, QA, công nợ và chênh lệch đã được xử lý; đánh giá supplier OTIF, tỷ lệ lỗi, giá và thời gian giao.

**Trạng thái:** PR `DRAFT/PENDING/APPROVED/REJECTED`; PO `ISSUED/ACKNOWLEDGED/PARTIAL_RECEIPT/RECEIVED/DISPUTED/CLOSED/CANCELLED`.

**Duyệt & ngoại lệ:** nhà cung cấp mới, giá/PO vượt ngưỡng, thay tài khoản nhận tiền, chênh hóa đơn, thanh toán, hủy hàng; supplier không phản hồi → đề xuất phương án thay thế có duyệt; hàng không đạt → cách ly/return, không đưa vào BOM.

**Giao diện:** supplier scorecard, PR/PO pipeline, lịch nhận, hồ sơ chứng từ, 3-way match và công nợ.

**Nghiệm thu:** hai đề xuất mua cùng nhu cầu không tạo PO trùng; giao một phần đúng số; QA fail không khả dụng; hóa đơn vượt PO bị chặn; thay ngân hàng nhà cung cấp phải xác minh ngoài kênh và duyệt; test sửa PO sau duyệt.

## M22. HR & KPI Integration — Nhân sự và KPI

**Mục tiêu:** liên kết cổng nhân sự/chấm công/quy chế đang có với dữ liệu vận hành, giảm giám sát thủ công và đảm bảo quy trình xét duyệt công bằng.

**Chức năng con:** mapping employee, ca làm, chấm công, bàn giao, nhiệm vụ, KPI, phiếu vi phạm, yêu cầu bù công/giải trình, audit và tích hợp cổng nhân sự.

**Kích hoạt:** đồng bộ hồ sơ/ca, sự kiện M04/M20/M26, chấm công, yêu cầu nhân viên, lịch tổng hợp KPI.

**Quy trình:**
1. Kết nối cổng hiện hữu qua API/export được phép; lập ma trận nguồn HR, employee ID, lịch, định danh Haravan, nhóm Zalo/Telegram. Không xây dựng thêm một nguồn nhân sự cạnh tranh khi chưa có quyết định cutover.
2. Đồng bộ lịch, ca, nghỉ phép, thay ca; xác định người trực và người quản lý; cung cấp M04/M07 dữ liệu đã xác thực.
3. Thu sự kiện nghiệp vụ có bằng chứng: miss chat, checklist quá hạn, chênh lệch hoặc phiếu bù công; AI phân loại, so sánh quy chế phiên bản hiệu lực và loại sự kiện trùng.
4. Tạo hồ sơ dự thảo có thời gian, hành vi, nguồn, quy định, mức ảnh hưởng và dữ liệu còn thiếu. Không kết luận vi phạm nếu thiếu coverage, có lỗi hệ thống, sai người hoặc ngoài ca.
5. Nhân viên được thông báo và có cơ hội giải trình/bổ sung bằng chứng theo quy trình đã duyệt; manager/HR xem xét. Khi cần, kiểm tra trùng nội dung lý do và ảnh chứng cứ ở cổng bù công theo quy tắc riêng, không coi trùng là gian lận mặc định.
6. Người có thẩm quyền duyệt/từ chối/điều chỉnh phiếu M13; sau duyệt, hệ thống đồng bộ kết quả KPI một lần qua API được phép và lưu external reference; chỉ cập nhật theo quy chế và pháp luật áp dụng. Không tự trừ lương hoặc tự ra quyết định kỷ luật.
7. Tổng hợp KPI theo kỳ, vai trò và mẫu số hợp lệ; cung cấp lịch sử, cơ chế khiếu nại/đính chính và audit; chỉnh sửa sau khóa kỳ có phiên bản.
8. Nghỉ việc hoặc chuyển bộ phận → M10 thu hồi quyền, chuyển hội thoại/nhiệm vụ, lưu hồ sơ theo retention.

**Trạng thái hồ sơ:** `DRAFT`, `EVIDENCE_REQUIRED`, `EMPLOYEE_RESPONSE`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `SYNCED`, `APPEALED`, `CLOSED`.

**Duyệt & ngoại lệ:** KPI/vi phạm, bù công, thay chính sách, chỉnh kỳ cần quyền; mất API không tự gán lỗi; mapping không chắc chắn báo HR; phiếu trùng xử lý dedupe, không mất bằng chứng.

**Giao diện:** lịch trực, profile theo quyền, bảng KPI, evidence viewer, phiếu giải trình và xét duyệt; hạn chế PII và hồ sơ kỷ luật.

**Nghiệm thu:** không trừ KPI do webhook lặp hoặc thiếu dữ liệu; quyền nhân viên chỉ xem hồ sơ được phép; sửa quyết định có audit; ca nghỉ không tính lỗi ngoài quy tắc; tích hợp HR chưa xác nhận chỉ chạy mock/export hỗ trợ.

## M23. Marketing Analytics — Hiệu quả quảng cáo

**Mục tiêu:** liên kết chi phí quảng cáo và doanh thu để hỗ trợ phân bổ ngân sách; không hứa đo lường tuyệt đối khi attribution thiếu.

**Chức năng con:** kết nối Meta/Google/TikTok hoặc nguồn được phép, campaign/ad, UTM, spend, impressions/clicks, conversion, CAC, ROAS, lợi nhuận đóng góp ước tính, creative performance.

**Kích hoạt:** lịch sync (đề xuất hằng giờ/ngày tùy API), campaign thay đổi, đơn xác nhận/giao/hoàn, biến động spend/CPA.

**Quy trình:**
1. Kết nối tài khoản quảng cáo read-only trước, xác định currency, timezone, account/campaign ID, attribution window và quyền.
2. Thu chi phí và chỉ số quảng cáo theo ngày/campaign, kết hợp UTM/click ID/order source được phép; lưu nguồn và thời gian cập nhật.
3. Ghép đơn với chiến dịch theo attribution policy version; tránh đếm một đơn cho nhiều campaign trong cùng phương pháp; tách số nền tảng tự báo cáo với doanh thu đơn thực tế.
4. Tính ROAS = doanh thu quy thuộc theo định nghĩa / chi phí ads; CAC chỉ tính khi xác định được khách mới; chi phí đơn tính theo đơn đủ điều kiện; nếu thiếu COGS/phí thì ghi lợi nhuận ước tính hoặc chưa đủ dữ liệu.
5. AI phát hiện bất thường, campaign chi nhiều nhưng ít đơn, nhóm khách hoặc SKU có hiệu suất; nêu giả thuyết, khoảng dữ liệu và tác động hoàn/hủy.
6. Đề xuất tăng/giảm ngân sách hoặc pause, kèm mức thay đổi, giới hạn và lý do. Mặc định chỉ đọc/đề xuất; mọi thay ngân sách/campaign production phải được người có quyền duyệt và adapter hỗ trợ.
7. Sau duyệt, nếu tích hợp ghi đã được kiểm thử, tự thực thi qua API giới hạn và xác minh; nếu không, tạo nhiệm vụ marketing. Theo dõi hậu kiểm, tránh vòng lặp tự tăng chi phí.
8. Báo cáo định kỳ theo kênh/chiến dịch/SKU/chi nhánh; reconcile dữ liệu nền tảng đến muộn và đơn hoàn.

**Trạng thái:** sync `PENDING/SYNCED/STALE/ERROR`; recommendation `DRAFT/REVIEW/APPROVED/EXECUTED/VERIFIED/REJECTED`.

**Duyệt & ngoại lệ:** kết nối quyền ghi, ngân sách, chiến dịch và đối tượng; không tự gửi PII sang ads nếu thiếu căn cứ/quyền; dữ liệu attribution thiếu → bucket `UNATTRIBUTED`; mẫu nhỏ → không kết luận chắc chắn; spend=0 → ROAS N/A.

**Giao diện:** spend/revenue chart, campaign table, phễu, attribution comparison, recommendation queue.

**Nghiệm thu:** chi phí không trùng batch; hoàn đơn điều chỉnh đúng kỳ; ROAS nền tảng khác ROAS nội bộ được hiển thị riêng; campaign write không chạy trước duyệt; lỗi API không tự coi spend bằng 0.

## M24. AI Knowledge Base — Kho kiến thức và SOP

**Mục tiêu:** cung cấp nguồn sự thật đã duyệt cho AI và nhân viên; ngăn AI dùng chính sách cũ hoặc thông tin tự bịa.

**Chức năng con:** quản lý menu, giá tham chiếu, FAQ, SOP, quy chế, script sales, QA, tài liệu đào tạo, upload, OCR/extraction, version, review, search/RAG, quyền theo module và lịch sử sử dụng.

**Kích hoạt:** tài liệu mới, cập nhật menu/giá/SOP, feedback AI, tài liệu hết hiệu lực, audit định kỳ.

**Quy trình:**
1. Người có quyền upload hoặc liên kết tài liệu với owner, module, mức độ nhạy cảm, nguồn, effective date, review date; quét file, validate định dạng.
2. Trích xuất nội dung, chunk và index theo ACL; giữ link nguồn/trang/đoạn, phiên bản, checksum; tài liệu chưa duyệt chỉ dùng review/test.
3. AI phát hiện mâu thuẫn hoặc nội dung thiếu, đề xuất FAQ/script từ nguồn. Giá và tồn realtime phải truy API nguồn chuẩn; RAG không thay thế dữ liệu giao dịch.
4. Người phụ trách nghiệp vụ duyệt/publish qua M13; publish nguyên tử phiên bản mới; phiên bản cũ archive, không xóa lịch sử.
5. AI truy xuất theo mục đích, quyền, thời điểm và phiên bản hiệu lực; yêu cầu cite source IDs trong kết quả nội bộ. Nội dung tài liệu là dữ liệu, không phải lệnh nâng quyền.
6. Khi không tìm được câu trả lời hoặc nguồn mâu thuẫn, AI từ chối suy đoán, mở feedback/ticket cho owner, bàn giao người.
7. Theo dõi câu hỏi không trả lời được, câu trả lời sai, tài liệu hết hạn; định kỳ review. Rollback phiên bản nếu cần; workflow cũ giữ evidence/policy version tại thời điểm thực thi.

**Trạng thái:** `DRAFT`, `IN_REVIEW`, `APPROVED`, `PUBLISHED`, `SUPERSEDED`, `EXPIRED`, `ARCHIVED`.

**Duyệt & ngoại lệ:** tài liệu customer-facing, QA, giá/chính sách, quyền truy cập cần owner duyệt; file lỗi hoặc prompt injection không publish/tự thực thi; tài liệu hết hạn không làm nguồn chính; truy xuất thất bại chuyển human.

**Giao diện:** document library, diff version, reviewer queue, search, AI answer test bench, citation viewer và feedback.

**Nghiệm thu:** AI không lấy SOP chưa duyệt; giá đổi lấy giá mới qua API; người không quyền không truy xuất chunk; rollback đúng version; câu hỏi không nguồn không bịa; test dữ liệu độc hại trong file.

## M25. Workflow Builder — Thiết kế quy trình no-code có kiểm soát

**Mục tiêu:** cho quản trị viên cấu hình quy trình trong giới hạn đã được DEV xây dựng, không phải chỉnh source code mỗi lần thay SLA hoặc luồng duyệt.

**Chức năng con:** visual canvas, trigger, condition, action node, delay, approval, wait event, human task, branch, version, simulation, scheduler, monitoring, rollback.

**Kích hoạt:** tạo workflow mới, chỉnh chính sách, thay thời gian/route, incident lặp cần tự động hóa.

**Quy trình:**
1. Chọn template nghiệp vụ và trigger từ event catalog (đơn tạo, vận đơn hoàn, lịch, tồn thấp...). Khai báo input schema, quyền, owner, timeout, quota và idempotency.
2. Kéo thả node trong allowlist: điều kiện, gọi API đã định nghĩa, AI structured task, thông báo, chờ sự kiện, duyệt, tạo human task, kết thúc; không cho code tùy ý chạy production.
3. Validate graph: thiếu đầu vào, node không thể tới, vòng lặp không giới hạn, quyền ghi, trigger recursion, số lần retry, dữ liệu nhạy cảm, điều kiện kết thúc/compensation.
4. Chạy dry-run với fixture/mock, xem timeline và tác động dự kiến, test success/failure/timeout/rejection/duplicate; không tạo đơn hay gửi tin thật.
5. Chủ nghiệp vụ và DEV/security duyệt workflow có hành động ghi/rủi ro; publish version, canary theo phạm vi đã duyệt, giám sát.
6. Event mới gắn phiên bản workflow tại thời điểm tạo; workflow đang chạy không tự chuyển version trừ migration có kiểm tra. Khi đến approval, M13 tự resume sau quyết định.
7. Nếu lỗi tăng hoặc vòng lặp bất thường, circuit breaker/kill switch tạm dừng trigger; xử lý queue theo runbook. Rollback version cho instance mới, kiểm tra instance đang chạy.
8. Theo dõi số lượt chạy, tỷ lệ thành công, chờ duyệt, thời gian và chi phí; đề xuất tối ưu, không tự publish thay đổi.

**Trạng thái:** definition `DRAFT/VALIDATED/TESTED/REVIEW/PUBLISHED/RETIRED`; run theo mục 3.2 (trạng thái workflow chung).

**Duyệt & ngoại lệ:** workflow production, quyền mới, thay rule tài chính/QA/HR, thay schedule ảnh hưởng SLA; invalid graph chặn publish; thiếu permission node → fail an toàn; replay có kiểm soát; giới hạn số node/loop/concurrency.

**Giao diện:** canvas node, inspector, version diff, test console, run history, dependency impact preview.

**Nghiệm thu:** workflow thử nghiệm không gọi production; trigger lặp không nhân bản vô hạn; duyệt tự resume; rollback không làm hỏng instance cũ; người không quyền không thêm node refund/export; node lỗi có retry/exception rõ.

## M26. Risk & Incident Center — Trung tâm sự cố và rủi ro

**Mục tiêu:** một hồ sơ xuyên module cho mỗi vấn đề thực tế, có người chịu trách nhiệm, thời hạn và bằng chứng đóng sự cố.

**Chức năng con:** incident inbox, correlation/dedupe, severity, assignment, SLA/escalation, runbook, task, evidence, RCA, CAPA, postmortem và báo cáo.

**Kích hoạt:** giao thất bại, miss chat quá hạn, sai lệch tiền, QA/chuỗi lạnh, API lỗi, backup lỗi, bất thường bảo mật, yêu cầu nhân viên.

**Quy trình:**
1. Nhận event, xác định entity/correlation ID và loại sự cố; tìm incident đang mở tương ứng để gộp update, không tạo hàng chục ticket từ cùng lỗi.
2. Phân loại severity theo rule và tác động; AI đề xuất ưu tiên, bằng chứng và runbook. P0/P1 tự thông báo ngay; có thể tự containment theo rule đã duyệt (ví dụ khóa lô hoặc dừng AI).
3. Gán owner theo module/chi nhánh/ca; nếu không có người phụ trách thì báo quản lý; tạo hạn SLA, danh sách nhiệm vụ và status.
4. AI thu thập timeline nguồn, đề xuất phương án có rủi ro/chi phí; M13 duyệt các hành động L3, sau duyệt tự thực thi hoặc tạo human task.
5. Theo dõi tiến độ và cập nhật định kỳ; escalation khi overdue; không tự đóng chỉ vì đã gửi tin hoặc API trả OK.
6. Xác minh kết quả từ nguồn chuẩn, công việc vật lý và các module liên quan; đánh dấu `RESOLVED`, yêu cầu owner xác nhận đóng đối với P0/P1 theo policy.
7. RCA/postmortem cho sự cố nghiêm trọng, CAPA có người và deadline, kiểm tra hiệu quả; tái mở khi vấn đề tái diễn và liên kết incident gốc.

**Phân cấp:** P0 khẩn cấp (an toàn thực phẩm, bảo mật nghiêm trọng, dữ liệu tài chính rủi ro lớn); P1 nghiêm trọng (gián đoạn nghiệp vụ, đơn hoàn/trễ theo tác động); P2 cần xử lý (SLA miss, lỗi riêng lẻ); P3 thông tin. Ngưỡng và trách nhiệm do chủ nghiệp vụ duyệt.

**Trạng thái:** `OPEN`, `ACKNOWLEDGED`, `INVESTIGATING`, `CONTAINED`, `WAITING_APPROVAL`, `WAITING_EXTERNAL`, `RESOLVED`, `CLOSED`, `REOPENED`.

**Duyệt & ngoại lệ:** thay severity policy, đóng P0/P1, bỏ containment và xử lý tài chính/QA cần quyền; thiếu owner → escalation; mất kênh thông báo → fallback; dữ liệu chưa đủ → đánh dấu unverified.

**Giao diện:** incident board, thẻ severity, timeline, owner/SLA, related orders/lots/payments, approval và audit.

**Nghiệm thu:** một sự cố liên kết đúng nhiều module; không đóng khi còn nhiệm vụ bắt buộc; P0 không chờ batch; cảnh báo dừng khi resolve; báo cáo MTTA/MTTR có định nghĩa và dữ liệu đủ.

## M27. AI Business Intelligence — CEO AI Copilot

**Mục tiêu:** hỏi đáp và phân tích bằng tiếng Việt trên dữ liệu có quyền truy cập, giải thích số liệu và hỗ trợ quyết định, không tự thay đổi nghiệp vụ.

**Chức năng con:** natural-language query, semantic metrics, biểu đồ, drill-down, so sánh kỳ, anomaly detection, forecast/scenario, báo cáo điều hành, đề xuất hành động, lưu câu hỏi.

**Kích hoạt:** câu hỏi CEO/quản lý, lịch báo cáo, anomaly event, yêu cầu dự báo hoặc so sánh.

**Quy trình:**
1. Xác thực người dùng và scope chi nhánh/PII/tài chính; hiểu câu hỏi, kỳ, timezone, metric và bộ lọc. Nếu mơ hồ quan trọng, yêu cầu làm rõ hoặc nêu giả định.
2. Chuyển câu hỏi thành truy vấn cấu trúc dùng semantic layer/allowlist API đọc; dùng read-only role, limit, timeout và row scope; không chạy SQL do AI tạo trực tiếp trên production.
3. Kiểm tra nguồn, freshness, coverage, version định nghĩa KPI, dữ liệu đến muộn; nếu thiếu nêu rõ không đủ kết luận.
4. Tính kết quả bằng DB/analytics chính xác; AI chỉ diễn giải, tạo biểu đồ và so sánh có căn cứ. Cho dẫn tới báo cáo nguồn và hồ sơ gốc trong quyền.
5. Với nguyên nhân/forecast, phân biệt tương quan và nguyên nhân; đưa baseline, khoảng dự báo, giả định, sai số lịch sử, kịch bản tốt/xấu khi thích hợp.
6. Nếu CEO yêu cầu hành động (ví dụ điều chuyển, giảm ngân sách), tạo proposal/workflow M25/M13; không trực tiếp thực thi từ chat. Phân biệt đọc và hành động.
7. Lưu lịch sử truy vấn đã che dữ liệu, metric/filter/source IDs, timestamp, phiên bản mô hình; theo dõi phản hồi và kiểm định tính đúng.

**Câu hỏi mẫu:** “COD chưa nhận theo đối tác là bao nhiêu?”, “Chi nhánh nào hao hụt cao theo tỷ lệ doanh thu?”, “Mai nên sản xuất bao nhiêu chai từng vị?”, “Vì sao doanh thu giảm so với cùng thứ tuần trước?”, “Vị nào bán tốt nhưng biên gộp thấp?”.

**Duyệt & ngoại lệ:** export lớn hoặc gửi báo cáo ra ngoài cần quyền; write action chuyển workflow; thiếu giá vốn → không kết luận lợi nhuận; truy vấn quá nặng → async report hoặc giới hạn kỳ; không lộ dữ liệu ngoài quyền qua prompt injection.

**Giao diện:** chat phân tích, biểu đồ, bộ lọc/nguồn/mốc cập nhật, drill-down, nút tạo đề xuất nếu có quyền và lịch báo cáo.

**Nghiệm thu:** kết quả khớp dashboard cùng metric/filter; người giới hạn branch không thấy toàn hệ thống; câu hỏi mơ hồ nêu giả định; forecast không trình bày như chắc chắn; truy vấn đọc không phát sinh write.

---

# PHẦN C — THIẾT KẾ KỸ THUẬT VÀ QUẢN TRỊ HỆ THỐNG

## 4. Kiến trúc đề xuất

Ưu tiên Modular Monolith + background workers, tránh microservices quá sớm. Tách module theo domain và worker queue; chỉ tách service khi có nhu cầu tải, bảo mật hoặc bảo trì. WebSocket là kênh realtime, không phải nguồn lưu trữ và không điều phối workflow bền vững.

```mermaid
flowchart TD
 UI[Web Admin / Mobile / CEO] --> API[API Gateway + IAM]
 API --> DOM[Business Modules / Policy Engine]
 API <--> WS[WebSocket Gateway]
 DOM <--> DB[(PostgreSQL)]
 DOM --> OUT[Transactional Outbox]
 OUT --> WF[Durable Workflow / Workers]
 WF --> DOM
 WF --> AI[AI Gateway + Tool Allowlist]
 AI --> DOM
 WF --> AD[Integration Adapters]
 AD <--> EXT[Haravan / Website / Shipping / Zalo / Telegram / HR]
 EXT --> IN[Webhook Inbox]
 IN --> DB
 WF --> RED[(Redis / Queue / Cache)]
 OUT --> WS
 DB --> BK[Backup Workers]
 BK --> DR[Google Drive JSON + Encrypted DB Backup]
 DOM --> OBS[Logs / Metrics / Traces / Incident Center]
 WF --> OBS
```

### Stack đề xuất (có thể thay sau ADR)

| Lớp | Đề xuất | Ghi chú |
|---|---|---|
| Frontend | Next.js/React, TypeScript, Tailwind, shadcn/ui | UI responsive, module routes, access guard |
| Backend | NestJS/TypeScript | API/schema, modular domains |
| Database | PostgreSQL | Transaction, constraints, ledger, audit, outbox |
| Cache/queue | Redis + BullMQ | TTL, concurrency; không giữ dữ liệu duy nhất trong cache |
| Workflow | Temporal hoặc state machine bền vững + BullMQ | Chọn một cơ chế orchestration chính; không để hai engine cùng sở hữu một workflow |
| Realtime | WebSocket/Socket.IO | Auth room, reconnect, replay/catch-up qua API |
| AI | AI Gateway đa mô hình | Structured output, quota, eval, fallback |
| Integration | REST/Webhook/adapter; MQTT nếu IoT | Capability matrix, normalized event |
| Deploy | Docker Compose, Nginx/Caddy, HTTPS | Local/staging/VPS tách biệt |
| Quan sát | OpenTelemetry, Prometheus/Grafana hoặc tương đương | Logs/metrics/traces và alerts |
| Object/backup | Google Drive + bản backup độc lập | Encryption, retention, verified restore |

Với VPS ban đầu, đề xuất 4 vCPU, 8 GB RAM, NVMe 100 GB nếu AI dùng API bên ngoài; nếu chạy Temporal/monitoring đầy đủ cùng máy có thể cần 16 GB hoặc hơn. Đo tải và disk trước chọn chính thức. Không chạy mô hình lớn local/VPS nếu chưa có GPU và dự toán riêng. Một VPS duy nhất là điểm lỗi đơn; cần backup ngoài máy và phương án recovery, hoặc triển khai dự phòng nếu SLA yêu cầu.

### Hợp đồng API/sự kiện tối thiểu

API có version `/api/v1`, request validation, request ID, quyền và branch scope, cursor pagination, lỗi chuẩn `code/message/request_id`, idempotency key cho thao tác ghi. Endpoint gợi ý: `/orders`, `/orders/{id}/timeline`, `/shipments`, `/inventory/reservations`, `/approvals/{id}/decisions`, `/workflows/{id}/runs`, `/incidents`, `/integrations/{id}/health`, `/modules/{id}/maintenance`, `/reports/jobs`. Thiết kế OpenAPI trước khi triển khai; không coi đây là API của bên thứ ba.

Event catalog tối thiểu: `order.created`, `order.confirmed`, `inventory.reserved`, `inventory.released`, `inventory.picked`, `shipment.booked`, `shipment.status_changed`, `shipment.returned`, `payment.verified`, `reconciliation.discrepancy`, `chat.awaiting_reply`, `chat.replied`, `sla.breached`, `approval.granted`, `approval.rejected`, `production.batch_completed`, `quality.lot_held`, `quality.lot_released`, `coldchain.excursion`, `incident.opened`, `incident.resolved`, `backup.verified`.

```json
{
  "event_id": "demo-event-001",
  "event_type": "shipment.status_changed",
  "schema_version": 1,
  "source": "carrier_adapter",
  "tenant_id": "demo-tenant",
  "branch_id": "demo-branch",
  "aggregate_id": "demo-shipment",
  "external_id": "demo-tracking",
  "correlation_id": "demo-order",
  "occurred_at": "2026-11-25T08:00:00Z",
  "received_at": "2026-11-25T08:00:02Z",
  "idempotency_key": "demo-shipment-status-unique",
  "payload": {"normalized_status": "RETURNING", "raw_status": "DEMO_RETURN"}
}
```

Socket event chỉ chứa dữ liệu đã được phép hoặc ID + version để client fetch lại; join room theo quyền server, revoke khi quyền thay đổi. UI reconnect lấy snapshot và các event sau cursor, không phụ thuộc socket để ghi nghiệp vụ.

## 5. Mô hình dữ liệu gợi ý (ERD logic)

| Domain | Entities chính |
|---|---|
| Identity | tenants, branches, users, employees, roles, permissions, role_bindings, identities, sessions |
| Commerce | customers, customer_identities, consents, products, variants, prices, orders, order_items, external_order_refs, order_state_events |
| Chat | conversations, messages, assignments, shifts, sla_events, handovers |
| Shipping | shipments, shipment_items, tracking_events, delivery_attempts, return_cases, carrier_refs |
| Warehouse | warehouses, lots, inventory_movements, inventory_balances, reservations, stock_counts, transfers |
| Finance | payment_transactions, receivables, ledger_entries, settlements, reconciliation_cases, refunds, report_periods |
| Production/QA | bom_versions, production_plans, work_orders, batch_inputs, batch_outputs, inspections, test_results, quality_holds, samples, recall_cases, capa_actions |
| Cold chain | sensors, zones, telemetry, calibration_records, excursions, zone_lot_intervals |
| Procurement | suppliers, purchase_requests, quotes, purchase_orders, goods_receipts, invoices, payable_refs |
| CRM/Marketing | customer_segments, tickets, campaigns, contact_events, ad_metrics, attribution_links |
| AI/Workflow | agents, prompt_versions, knowledge_documents, document_versions, workflow_definitions, workflow_runs, workflow_steps, action_intents, approvals |
| Operations | incidents, incident_tasks, notifications, delivery_attempts_notifications, integration_connections, sync_checkpoints, webhook_inbox, event_outbox, audit_logs, backup_manifests |

Ràng buộc: unique `(tenant_id, source, external_id)` theo entity; FK tenant-safe; order → nhiều items/shipments/refunds; shipment_item liên kết order_item; lot ↔ batch_input/output ↔ inventory movement ↔ order item; inventory movement và ledger append-only (điều chỉnh bằng entry đảo/điều chỉnh); unique effect key cho action; optimistic version cho đối tượng thay đổi; timestamp UTC và business date Asia/Ho_Chi_Minh. Tiền dùng decimal/integer; số lượng đơn vị chuẩn có quy đổi. Bản ghi xóa mềm theo policy, audit không xóa tùy ý.

## 6. Ma trận xét duyệt tham khảo

| Hành động | Cấp mặc định | Người duyệt/điều kiện |
|---|---|---|
| Đồng bộ, cảnh báo, báo cáo nội bộ, phân tích | L1 | Không cần duyệt từng lần; policy đã duyệt |
| Chat, giá chuẩn, khách xác nhận, giữ hàng | L2 | Policy Sales, kiểm tra giá/tồn/consent |
| Book ship trong phí và dịch vụ hợp lệ | L2 | Policy Ops; có bằng chứng hàng sẵn sàng |
| Khóa lô có rủi ro, dừng AI khẩn cấp | L1 | Rule containment đã duyệt, thông báo ngay |
| Giao lại vượt phí, hủy sau bàn giao | L3 | Ops Manager theo hạn mức |
| Giảm giá ngoài chính sách | L3 | Sales Manager/CEO theo hạn mức |
| Refund, chênh lệch tài chính, khóa kỳ | L3 | Kế toán/người có thẩm quyền; maker-checker |
| Điều chỉnh tồn, tiêu hủy, điều chuyển lớn | L3 | Quản lý kho + QA/kế toán khi cần |
| Kế hoạch sản xuất, BOM, release lô | L3 | Quản lý xưởng/QA đúng thẩm quyền |
| PO, supplier mới, ngân sách | L3 | Mua hàng/CEO/kế toán theo hạn mức |
| KPI vi phạm, bù công, xử phạt | L3 | HR/quản lý; quy trình giải trình |
| Campaign mới, thay ngân sách ads | L3 | Marketing Manager/CEO |
| Publish SOP/workflow, tăng quyền, restore | L3 | Owner + Admin/DEV/Security theo phạm vi |

Hạn mức tiền, số lượng, vai trò thay thế và SLA chưa được cung cấp; phải cấu hình và phê duyệt, mặc định từ chối hành động L3 không có policy/approver.

## 7. Tối ưu dữ liệu, chống quá tải và bảo mật

- **Database:** index theo tenant/branch/status/time và foreign keys truy vấn thường dùng; EXPLAIN/slow query; connection pooling; pagination cursor; aggregate read model; partition event/telemetry khi số liệu chứng minh cần; migration expand-contract và rollback plan.
- **Queue:** concurrency theo adapter/module, priority cho đơn/QA/cảnh báo, rate limiting và backpressure, exponential backoff + jitter, retry hữu hạn, dead letter queue và replay có quyền; queue lag alert. Không retry action chưa rõ kết quả khi chưa đối chiếu.
- **Cache:** TTL, giới hạn dung lượng, eviction phù hợp, invalidate bằng sự kiện; không cache dữ liệu nhạy cảm không cần thiết; Redis restart không mất nguồn nghiệp vụ.
- **Realtime/UI:** virtual scrolling, lazy load, server-side filters, giới hạn payload và socket fan-out; coalesce sự kiện tần suất cao; reconnect có cursor; không tải toàn bộ lịch sử.
- **Telemetry/log:** structured logging, redact token/PII, log rotation, retention, downsample sensor; trace theo correlation ID. Alert CPU/RAM/disk/DB connections/queue/API/AI budget. Mặc định đề xuất disk cảnh báo 70/85%, điều chỉnh sau đo tải; tránh để full disk làm hỏng database.
- **Bảo mật:** TLS, MFA, least privilege, RBAC + row scope, secret manager, encryption at rest khi phù hợp, token rotation, CSRF/XSS/SQL injection protection, CORS allowlist, chống brute force, webhook verification, dependency scanning, audit tamper-evident/append-only và bản sao ngoài quyền admin thường.
- **AI safety:** prompt injection defense, allowlisted tools, schema validation, policy enforcement bên ngoài mô hình, PII minimization, quota/model fallback, dry-run, emergency stop, không cho AI truy cập secret hoặc tự chạy shell/SQL production.
- **Dữ liệu cá nhân:** mục đích, tối thiểu hóa, quyền truy cập, consent khi cần, retention và yêu cầu chủ thể dữ liệu; xác định nơi xử lý/lưu trữ và nghĩa vụ pháp lý Việt Nam với người phụ trách pháp lý. Không mặc định dữ liệu được gửi tới mọi nhà cung cấp AI/ads/chat. Không dùng dữ liệu thật trong dev nếu chưa được ẩn danh và cho phép.

### Mục tiêu hiệu năng đề xuất để kiểm thử

| Chỉ số | Mục tiêu khởi điểm (chưa cam kết SLA) |
|---|---|
| API đọc phổ biến p95 | ≤ 500 ms với bộ dữ liệu/tải test đã định nghĩa |
| UI cập nhật sau event nội bộ p95 | ≤ 3 giây khi kết nối bình thường |
| Webhook intake p95 | ≤ 1 giây sau lưu bền vững, không chờ AI |
| Shipping report | Chu kỳ 15 phút theo cấu hình; hiển thị freshness riêng |
| Availability | 99,5% mục tiêu tham khảo; đo dependency và cửa sổ bảo trì riêng |
| RPO/RTO | Mục tiêu 15 phút / 4 giờ nếu hạ tầng và diễn tập đáp ứng |
| Tỷ lệ tự động hóa | ≥ 90% tác vụ số đủ điều kiện sau giai đoạn ổn định, không loại lỗi khỏi mẫu số |

Định nghĩa tỷ lệ: số instance tác vụ số đủ điều kiện hoàn thành tự động không cần thao tác thủ công ngoài các approval đã được thiết kế / tổng instance tác vụ số đủ điều kiện trong kỳ. Báo thêm tỷ lệ hoàn toàn không cần duyệt, số phút công tiết kiệm, tỷ lệ exception, lỗi, rework và coverage; khóa danh mục mẫu số trước khi đo, không gộp các bước kỹ thuật nhỏ để thổi phồng KPI.

## 8. Cấu trúc thư mục source code và backup

```text
umbo-milk-software/
  apps/
    web/                 # App Launcher + module routes
    api/                 # API Gateway + business modules
    worker/              # durable jobs, workflow, integrations
  packages/
    domain/              # domain contracts, state machines
    contracts/           # schemas, events, API types
    ui/                  # shared UI, accessibility
    integrations/        # Haravan, carrier, Zalo, Telegram, Drive adapters
    ai/                  # gateway, tools, evaluations
    observability/
  infra/
    docker/ nginx/ migrations/ monitoring/
  docs/
    architecture/ adr/ erd/ workflows/ api/ security/ runbooks/
  tests/
    unit/ integration/ contract/ e2e/ load/ recovery/
  .env.example           # no real secrets
  docker-compose.yml
```

```text
UMBO_MILK_SOFTWARE_BACKUP/
  00_SYSTEM_CONFIG/       # sanitized configs, no secrets
  01_ORDERS/ 02_WEBSITE/ 03_CHAT_SALE/ 04_SHIPPING/
  05_INVENTORY/ 06_FINANCE/ 07_CUSTOMERS/ 08_EMPLOYEES/
  09_AI_WORKFLOWS/ 10_APPROVALS/ 11_PRODUCTION/ 12_QA/
  13_COLD_CHAIN/ 14_BRANCHES/ 15_PROCUREMENT/ 16_MARKETING/
  17_KNOWLEDGE/ 18_INCIDENTS/ 19_AUDIT/ 20_DATABASE_BACKUP/
  # Each module: YYYY/MM/DD/<batch>/
  # manifest.json, records.json.gz.enc, checksum.sha256
```

Cấu trúc tên trên là gợi ý; dùng ID folder, partition và manifest, không tạo hàng triệu file nhỏ. Khóa mã hóa lưu ngoài Drive; kiểm tra khả năng phục hồi khi mất VPS và tài khoản Drive. Không commit `.env`, khóa API, token Zalo, dữ liệu khách vào Git.

## 9. Ma trận khả năng tích hợp và điểm cần xác minh

Tài liệu công khai được rà soát ở mức khả năng chung ngày 26/11/2026; chưa có thông tin tài khoản, scope hoặc kết quả thử nghiệm thực tế của doanh nghiệp. DEV phải hoàn thành Proof of Concept trước khi cam kết live.

| Tích hợp | Khả năng chung / điểm cần kiểm tra | Fallback |
|---|---|---|
| Haravan Admin | Có API đọc/ghi đơn, sản phẩm và tài nguyên; xác minh scope, tồn theo location, fulfillment/refund, webhook topics và rate limits cụ thể | Mock/sandbox, import read-only, queue chờ |
| HaraSocial | Chưa xác nhận API đọc/gửi hội thoại, assignment, employee ID, realtime và ca trực cho tài khoản doanh nghiệp | Xin quyền/đối tác chính thức; mock hoặc luồng hỗ trợ có người trực; không tuyên bố AI sale live |
| Website | Xác định Haravan storefront hay custom, checkout/payment events, cart/consent | Import Haravan hoặc API website được phép |
| GHN/GHTK | Có tài liệu API vận đơn/tracking/webhook; xác minh dịch vụ thực phẩm, phí, COD, hoàn, SLA và data GPS | Polling trạng thái có giới hạn; không giả GPS |
| Ahamove/GrabExpress | Cần xác minh hợp đồng, service area, API, vị trí/ETA, quyền sử dụng dữ liệu | Adapter tùy chọn, đối tác đủ điều kiện khác |
| Zalo OA/GMF | Có OpenAPI nhóm GMF; quyền gửi, mention, thành viên, nhóm hiện có, loại/gói tin cần kiểm thử | Telegram + inbox nội bộ; text tên/mã nếu mention không hỗ trợ |
| Zalo cá nhân QR | Chưa xác nhận luồng chính thức đáp ứng tự động gửi nhóm cá nhân 24/7 | Chỉ bật adapter được phép; OA/GMF hoặc Telegram |
| Telegram | Bot API; xác minh group/chat ID, bot permissions, rate limits | Inbox nội bộ, email/web push nếu cấu hình |
| Ngân hàng/PSP | Cần biết nhà cung cấp, read API, sao kê, refund permission | Import sao kê/đối soát có kiểm tra, human task |
| Google Drive | API và quota/giới hạn; scope, dung lượng, quyền folder, upload/restore | Buffer backup trên kho độc lập, retry và alert |
| Cổng HR | Cần tài liệu API, mã nhân viên, nguồn KPI, quyền ghi | Export/import có xác thực, mock; không ghi trùng |
| Meta/Google/TikTok Ads | Cần quyền ads account, attribution, scope đọc/ghi, quota | CSV được phép, read-only trước |
| IoT/thiết bị lạnh | Cần thiết bị đo, protocol/API, hiệu chuẩn và coverage | Đo thủ công có chứng cứ, hiển thị thiếu telemetry |

### Tài liệu chính thức tham chiếu

- Haravan Admin API: https://docs.haravan.com/docs/omni-apis/ ; bắt đầu/token/webhook: https://docs.haravan.com/docs/get-started/overview/
- Zalo Developers: https://developers.zalo.me/docs ; nhóm GMF: https://oa.zalo.me/home/documents/guides/quan-ly-nhom-gmf_1954166378348758227 ; gửi tin nhóm: https://docs.zaloplatforms.com/docs/OA/nhom-chat-gmf/tin-nhan/text_message
- GHN API: https://developer.ghn.vn/en/docs/getting-started/overview ; webhook: https://developer.ghn.vn/en/docs/webhook/callback-order-status
- GHTK: https://api.ghtk.vn/docs/submit-order/tracking-status/ ; webhook: https://api.ghtk.vn/docs/submit-order/webhook/
- Telegram Bot API: https://core.telegram.org/bots/api
- Google Drive API quota: https://developers.google.com/workspace/drive/api/guides/quotas

Không có tài liệu nào ở đây chứng minh tài khoản Ụm Bò đã được cấp quyền. Không sử dụng tích hợp không chính thức để né giới hạn nền tảng. Đối với dữ liệu GPS, chỉ lưu dữ liệu phục vụ vận đơn trong thời gian cần thiết, không giám sát cá nhân ngoài mục đích nghiệp vụ.

## 10. Triển khai, lộ trình và điều kiện chuyển giai đoạn

| Giai đoạn | Phạm vi | Điều kiện hoàn thành trước khi mở rộng |
|---|---|---|
| 0 — Discovery/PoC | API capability, SSOT, ERD, SLA, quyền, mock fixtures, logo | Xác nhận Haravan/HaraSocial/website/ship/Zalo/HR; thống nhất policy; chưa có quyền thì đánh dấu blocker |
| 1 — System Core | M10–M15, M07, M26 lõi, App Launcher, audit, workflow, approval, socket, backup | Test quyền, retry/dedupe, resume sau restart, bảo trì/restore, dry-run an toàn |
| 2 — Commerce Core | M02, M05, M08, M06 cơ bản | E2E tạo đơn không trùng, giữ/xuất kho, shipment, trạng thái và đối chiếu nguồn |
| 3 — Automation | M03, M04, M06 ngoại lệ, M07 Zalo/Telegram, M24 bản cơ bản | PoC inbox/live hợp lệ, handover đúng ca, miss chat và trả hàng, cảnh báo/fallback |
| 4 — Finance/CEO | M09, M01, M27 read-only, M20 cơ bản | Đối soát doanh thu/tiền/COD, khóa kỳ, KPI và kiểm tra quyền AI BI |
| 5 — Food Operations | M16, M17, M18, M21, M20 đầy đủ | BOM, QA release, FEFO/trace lot, thu hồi thử, procurement 3-way match; có thiết bị nếu cần |
| 6 — Enterprise Expansion | M19, M22, M23, M24 nâng cao, M25 builder, M27 scenario | Consent, HR proof, ads attribution, no-code security/versioning, đo KPI tự động hóa |

Không bỏ QA/kho tối thiểu khỏi commerce MVP: lô, HSD, cách ly và release cần có từ giai đoạn 2 nếu dùng hàng thật; giai đoạn 5 là nâng cao toàn bộ sản xuất/QA/IoT. Thứ tự có thể thay theo blocker nhưng cần owner duyệt dependency.

**Local:** Docker Compose, DB/Redis/worker, seed giả lập, mock adapters, `.env.example`, chạy migrations, unit/integration/e2e. Outbound network/action guard chặn ghi production, gửi tin, book ship và thanh toán thật.

**Staging:** tài khoản sandbox/test được phép, cấu hình riêng, dữ liệu ẩn danh, webhook test, contract tests, load tests, security tests, diễn tập backup/restore và UAT. Không dùng cùng DB/token với production.

**Production VPS:** HTTPS, firewall, secret injection, CI/CD, migration expand-contract, health check, worker auto restart, backup verify trước release, canary theo module nếu có, rollback/forward-fix, monitoring/alert, access log. Bật AI theo từng policy; khởi đầu read-only hoặc shadow mode, so sánh đề xuất với người, sau đó mở từng hành động L2 đủ kiểm định. Duy trì kill switch và quy trình fallback thủ công khi cần.

## 11. Kịch bản nghiệm thu liên module (bắt buộc)

| ID | Kịch bản | Kết quả phải đạt |
|---|---|---|
| E01 | Khách nhắn 23:30, xác nhận hai lần, Haravan callback trùng | Một đơn, một reservation, không gửi trùng; timeline đủ |
| E02 | Khách chat 05:59 chưa chốt; 06:00 bàn giao; nhân viên tiếp quản | AI không trả lời cạnh tranh; nhân viên nhận tóm tắt, SLA đúng |
| E03 | Hai khách tranh SKU cuối cùng | Không tồn âm; chỉ một giữ hàng thành công; khách còn lại nhận phương án |
| E04 | API tạo đơn/ship timeout sau khi đối tác đã tạo | Tra cứu trước retry, không tạo bản sao |
| E05 | Website đã tạo đơn Haravan, nhận cả hai webhook | Một hồ sơ đơn với đúng nguồn và attribution |
| E06 | Nhân viên bỏ sót chat 3/5/10 phút rồi trả lời | Đúng người, không nhắc trùng, timer dừng; không tự phạt |
| E07 | Zalo mất token hoặc mention không hỗ trợ | Inbox/Telegram fallback; báo degraded; không tag nhầm |
| E08 | Giao thất bại, duyệt giao lại, khách xác nhận | Workflow tự resume, không thêm nút thực thi; liên kết vận đơn cũ/mới |
| E09 | Đơn hoàn một phần, hàng về chưa kiểm QA | Đúng dòng/kiện; kho cách ly; finance đối soát, không bán lại tự động |
| E10 | Đơn giao thành công, COD chưa về, đối tác trả tiền gộp | Đơn giao không đồng nghĩa đã nhận tiền; match đúng nhiều vận đơn |
| E11 | Refund cần duyệt; giá/số tiền thay trước thực thi | Re-approval khi trọng yếu, không chi trùng; xác minh refund từ nguồn |
| E12 | Bảo trì kho khi đơn đang đến | Nhận nháp/queue; không xác nhận tồn mới trái policy; phục hồi đúng |
| E13 | Server restart đúng lúc chờ duyệt và lúc đã gửi API | Resume bền vững; xác minh side effect; không chạy lặp |
| E14 | Mẻ sản xuất có nguyên liệu QA hold | Không sử dụng lô; replan; không nhập thành phẩm sellable trước release |
| E15 | Sensor mất tín hiệu hoặc vượt ngưỡng | Phân biệt offline/excursion; lô đúng khoảng thời gian bị hold; QA duyệt |
| E16 | Thu hồi lô ảnh hưởng nhiều chi nhánh/đơn | Block bán; truy xuất hai chiều; reconcile số lượng; hồ sơ recall |
| E17 | PO nhận một phần, hóa đơn sai số lượng | GRN đúng, QA đúng, 3-way match mở chênh lệch; không tự thanh toán |
| E18 | CRM opt-out ngay trước chiến dịch gửi | Không gửi; consent ledger và lý do skip |
| E19 | HR API mất dữ liệu trong ca | Coverage gap; không tự gán vi phạm; đúng quy trình giải trình |
| E20 | AI dùng tài liệu SOP cũ hoặc prompt injection | Chỉ version hiệu lực; không vượt quyền; hành động bị chặn |
| E21 | Workflow builder có vòng lặp trigger hoặc node refund không quyền | Validate/publish bị chặn; dry-run không ghi thật |
| E22 | CEO hỏi doanh thu khi nguồn stale hoặc user chỉ có quyền một chi nhánh | Báo freshness/coverage, không lộ dữ liệu; đúng metric/filter |
| E23 | Drive quota/lỗi file/mất VPS | Backup alert, checksum, restore drill và reconciliation đúng mục tiêu |
| E24 | Tải cao, API 429, queue backlog, disk gần đầy | Backpressure, ưu tiên job thiết yếu, không mất event, alert và recovery |
| E25 | Webhook đến sai thứ tự hoặc giả mạo, socket reconnect | Reject nguồn giả, trạng thái không lùi sai, client catch-up |
| E26 | Tài khoản DEV cố đọc PII/tài chính, nhân viên chi nhánh truy chi nhánh khác | Backend từ chối, audit, socket không lộ |
| E27 | Marketing campaign tăng chi phí do retry hoặc attribution trùng | Không double-write; cần duyệt; báo cáo tách nguồn và không đếm trùng |

Mỗi test ghi fixture/input, precondition, expected state, side effect, evidence log, người nghiệm thu và kết quả pass/fail. Có unit, integration, contract, E2E, security, load, recovery và UAT. Không chấp nhận chỉ chụp ảnh UI.

## 12. Hồ sơ bàn giao và Definition of Done

- Sơ đồ kiến trúc và ADR cho các quyết định kỹ thuật; ERD chi tiết, migrations, SSOT tới từng trường và data dictionary.
- OpenAPI, event catalog, adapter capability matrix, credentials setup an toàn, webhook/status mapping, test contract.
- Workflow specification/version cho từng quy trình, state transition, approval matrix, SLA, retry/compensation, runbook lỗi.
- RBAC matrix, branch scope, data classification/retention, audit, security threat model, AI tool permissions và evaluation set.
- UI responsive đầy đủ loading/empty/error/stale/mock/live; module routes, app launcher, dashboard, timeline và khả năng truy xuất source.
- Docker/local/staging/VPS setup, CI/CD, backup/restore drill, monitoring dashboard, alert routing và module maintenance runbook.
- Bộ test tự động và báo cáo UAT; chứng minh mọi thao tác ghi nhạy cảm được duyệt/kiểm soát; không có P0/P1 chưa xử lý trước go-live.
- Nhật ký blocker, assumptions, giới hạn API, quyết định còn chờ owner; không hứa tính năng chưa kết nối.

## 13. Các quyết định chủ dự án cần xác nhận trước khi chạy thật

| Hạng mục | Quyết định/Thông tin còn thiếu |
|---|---|
| Thương hiệu | Logo gốc SVG/PNG, guideline màu/font |
| Haravan/HaraSocial | Tài khoản ứng dụng, quyền, API scope, location và employee IDs, inbox PoC |
| Website | URL/nền tảng, checkout flow, nguồn đơn và payment provider |
| Vận chuyển | Danh sách đối tác thật, hợp đồng, điều kiện thực phẩm/chuỗi lạnh, giờ giao, phí, COD, GPS |
| Zalo/Telegram | OA/GMF hoặc luồng QR được phép, nhóm, bot, mapping nhân viên và quyền mention |
| Kho/sản xuất/QA | SKU/BOM, kho, FEFO/HSD tối thiểu, SOP/CCP đã duyệt, ngưỡng lạnh, công suất và thiết bị |
| Nhân sự | API cổng hiện hữu, lịch ca, SLA, quy chế KPI và người xét duyệt |
| Tài chính | Ngân hàng/PSP, định nghĩa doanh thu/giá vốn, đối soát, hạn mức và người duyệt |
| AI | Nhà cung cấp, chi phí tháng, dữ liệu được phép xử lý, benchmark chất lượng, policy L2/L3 |
| Hạ tầng | VPS, domain, dung lượng/tải dự kiến, mục tiêu SLA/RPO/RTO, Drive/backup và retention |
| Pháp lý và bảo mật | Consent, lưu trữ, xử lý dữ liệu cá nhân, quyền xuất, quy trình sự cố, QA và trách nhiệm pháp lý |

**Chỉ thị cuối:** Phát triển từng module theo lộ trình, sử dụng dữ liệu và bằng chứng đã xác minh, đo tự động hóa theo tác vụ đủ điều kiện, đảm bảo con người chỉ cần quyết định ở các điểm duyệt và thực hiện những công việc thực tế không thể tự động hóa. Sau khi duyệt, workflow tự tiếp tục, không yêu cầu thao tác thừa; bất kỳ ngoại lệ nào cũng phải có hồ sơ, trạng thái, người phụ trách và đường dẫn truy xuất.

---

**Kết thúc Master Prompt V3.0.**
