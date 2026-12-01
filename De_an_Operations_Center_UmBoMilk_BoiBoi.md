# ĐỀ ÁN XÂY DỰNG OPERATIONS CENTER

**HỆ THỐNG QUẢN TRỊ VÀ ĐIỀU HÀNH VẬN HÀNH TẬP TRUNG**

UMBO MILK & BỐI BỐI \| Phiên bản đề xuất 1.0 \| 26/11/2026

## I. Tổng quan dự án

Sắp tới, em sẽ triển khai một dự án lớn mang tên Operations Center – Trung tâm quản trị và điều hành vận hành tập trung.

Mục tiêu của dự án là tận dụng tối đa các nền tảng, phần mềm bên ngoài mà công ty đang sử dụng, liên kết và đồng bộ dữ liệu về một hệ thống quản trị duy nhất. Từ đó, ban quản trị có thể theo dõi, giám sát, điều hành và tự động hóa các hoạt động kinh doanh mà không cần thao tác trên quá nhiều nền tảng riêng biệt.

Do đây là dự án có quy mô lớn và ảnh hưởng trực tiếp đến toàn bộ hoạt động vận hành của công ty, em cần anh @Nguyễn Thế Hùng và @Ụm Bò Milk Hr phối hợp xây dựng bộ yêu cầu nghiệp vụ, mô tả chi tiết từng chức năng, tính năng và quy trình vận hành thực tế.

**Yêu cầu càng chi tiết thì hệ thống khi triển khai càng chính xác, hạn chế tối đa việc phát sinh lỗi, thiếu chức năng hoặc phải thay đổi cấu trúc sau này.**

## II. Mục tiêu của hệ thống

- Tập trung toàn bộ dữ liệu quản trị về một nền tảng duy nhất.

- Quản lý đồng thời hai thương hiệu: UmBo Milk và Bối Bối.

- Tự động hóa các công việc mang tính lặp lại.

- Ứng dụng AI trong quản lý, giám sát và cảnh báo vận hành.

- Giảm thiểu sai sót và sự phụ thuộc vào thao tác thủ công của nhân viên.

- Phát hiện kịp thời các bất thường trong quá trình kinh doanh.

- Theo dõi hiệu suất làm việc của từng bộ phận và nhân viên.

- Cung cấp dữ liệu, báo cáo phục vụ việc ra quyết định của ban quản trị.

## III. Cấu trúc các phân hệ chức năng

### 01. Order Management – Quản lý đơn hàng

Tích hợp với Haravan của cả hai thương hiệu UmBo Milk và Bối Bối.

- Đồng bộ toàn bộ đơn hàng từ các kênh bán hàng.

- Theo dõi đơn hàng theo từng thương hiệu, chi nhánh và nhân viên phụ trách.

- Quản lý trạng thái đơn hàng từ khi tiếp nhận đến khi hoàn tất.

- Quản lý đơn chờ xác nhận, chờ thanh toán, chờ đóng gói, chờ giao hàng.

- Quản lý đơn hủy, đơn hoàn trả và hoàn tiền.

- Phát hiện đơn hàng bị bỏ sót, trùng lặp hoặc xử lý quá thời gian quy định.

- Theo dõi lịch sử thay đổi và người chịu trách nhiệm xử lý đơn hàng.

- Tự động cảnh báo các đơn hàng có dấu hiệu bất thường.

### 02. Shipping Management – Quản lý vận chuyển

Liên kết Haravan và các đối tác vận chuyển mà công ty đang sử dụng.

- Quản lý và tạo đơn vận chuyển trên hệ thống khi được API hỗ trợ.

- Theo dõi tiến độ giao hàng theo dữ liệu cập nhật từ nhà vận chuyển.

- Kiểm tra trạng thái và vị trí đơn hàng nếu đối tác có cung cấp dữ liệu.

- Quản lý thời gian lấy hàng và giao hàng dự kiến.

- Cảnh báo đơn giao chậm, giao thất bại hoặc chưa được lấy hàng.

- Quản lý đơn hoàn, nguyên nhân hoàn và chi phí phát sinh.

- Quản lý tiền thu hộ COD và đối soát vận chuyển.

- Thống kê hiệu suất của từng đơn vị vận chuyển.

- Tự động cảnh báo người phụ trách khi phát sinh sự cố giao hàng.

### 03. Product Management – Quản lý sản phẩm

- Đồng bộ danh mục sản phẩm của hai thương hiệu.

- Quản lý mã sản phẩm, SKU và các phiên bản sản phẩm.

- Quản lý giá bán, giá vốn và chương trình khuyến mãi.

- Quản lý trạng thái kinh doanh của từng sản phẩm.

- Thống kê sản lượng tiêu thụ theo thời gian.

- Theo dõi hiệu quả kinh doanh của từng sản phẩm.

- Quản lý lịch sử thay đổi thông tin và giá bán.

### 04. Inventory Management – Quản lý tồn kho

- Đồng bộ số lượng tồn kho từ Haravan.

- Quản lý tồn kho theo từng thương hiệu, kho và chi nhánh.

- Theo dõi nhập kho, xuất kho và chuyển kho.

- Quản lý số lượng hàng đã được giữ cho đơn hàng.

- Quản lý số lượng tồn kho thực tế và tồn kho khả dụng.

- Kiểm soát mã lô, hạn sử dụng và hàng cận date.

- Cảnh báo hàng sắp hết, tồn kho cao hoặc chênh lệch tồn kho.

- Thống kê hàng hủy, hàng lỗi và hàng hoàn.

- Dự báo nhu cầu nhập hàng và sản xuất dựa trên lịch sử tiêu thụ.

### 05. Customer Management – Quản lý khách hàng (CRM)

- Đồng bộ thông tin khách hàng từ các kênh bán hàng.

- Quản lý lịch sử mua hàng và tương tác.

- Phân loại khách hàng mới, khách hàng cũ, khách hàng VIP và khách hàng sỉ.

- Thống kê tần suất mua hàng và giá trị mua hàng.

- Theo dõi lịch sử khiếu nại và chăm sóc khách hàng.

- Phát hiện khách hàng lâu ngày chưa quay lại.

- Hỗ trợ xây dựng chương trình chăm sóc khách hàng tự động.

- Kiểm soát quyền truy cập và bảo mật dữ liệu khách hàng.

### 06. AI Social Monitoring – AI giám sát nhân viên Sale

Tích hợp HaraSocial của cả hai thương hiệu UmBo Milk và Bối Bối, tùy theo quyền truy cập dữ liệu được nền tảng hỗ trợ.

### Giám sát hoạt động bán hàng

- Kiểm tra toàn bộ hội thoại của khách hàng trong phạm vi được cấp quyền.

- Phát hiện tin nhắn và bình luận của khách hàng chưa được phản hồi.

- Phát hiện hội thoại đang tư vấn nhưng bị bỏ dở.

- Phát hiện khách hàng có nhu cầu đặt hàng nhưng chưa được lên đơn.

- Theo dõi tốc độ phản hồi của từng nhân viên.

- Kiểm tra tỷ lệ chốt đơn và tỷ lệ bỏ sót khách hàng.

- Giám sát chất lượng tư vấn dựa trên quy trình bán hàng của công ty.

### 06. AI Social Monitoring (tiếp theo)

### Tích hợp AI phân tích

- Nhận diện nhu cầu và ý định mua hàng của khách.

- Phát hiện cơ hội bán hàng bị bỏ lỡ.

- Phát hiện nội dung khiếu nại hoặc phản hồi tiêu cực.

- Kiểm tra các thông tin tư vấn có dấu hiệu sai lệch.

- Đề xuất hướng xử lý cho nhân viên và quản lý.

- Tổng hợp báo cáo hiệu suất làm việc theo từng ca.

### Cơ chế cảnh báo tự động

- Cảnh báo khi nhân viên không phản hồi khách hàng đúng thời gian quy định.

- Cảnh báo khi khách hàng có nhu cầu mua nhưng chưa được xử lý.

- Gửi thông báo vào nhóm Zalo và tag tên nhân viên chịu trách nhiệm nếu phương thức tích hợp hỗ trợ.

- Chuyển cảnh báo lên cấp quản lý nếu nhân viên tiếp tục không xử lý.

- Theo dõi trạng thái cảnh báo: Chưa xử lý – Đang xử lý – Đã xử lý.

- Lưu trữ lịch sử cảnh báo để phục vụ đánh giá hiệu suất và KPI.

### 07. Sales Automation – Tự động hóa bán hàng

- Tiếp nhận và phân loại nhu cầu của khách hàng.

- Hỗ trợ tư vấn sản phẩm tự động.

- Hỗ trợ xác nhận thông tin và tạo đơn hàng.

- Tự động nhắc khách hàng chưa hoàn tất đặt hàng.

- Hỗ trợ bán hàng ngoài giờ làm việc (khung giờ dự kiến 23:00–06:00).

- Chuyển giao hội thoại cho nhân viên khi vượt quá khả năng xử lý của AI.

- Kiểm soát tính chính xác của giá bán, khuyến mãi và tồn kho trước khi xác nhận đơn hàng.

- Ghi nhận rõ các đơn hàng do AI hoặc nhân viên thực hiện.

### 08. Finance & Reporting – Quản lý tài chính và báo cáo

- Báo cáo doanh thu theo ngày, tuần, tháng, quý và năm.

- Báo cáo doanh thu theo thương hiệu, chi nhánh và kênh bán hàng.

- Báo cáo doanh thu theo từng nhân viên.

- Quản lý các phương thức thanh toán.

- Theo dõi công nợ và tiền COD chưa được đối soát.

- Thống kê chiết khấu, khuyến mãi, đơn hủy và hoàn tiền.

- Theo dõi giá vốn, chi phí vận chuyển và lợi nhuận gộp.

- Phân biệt doanh thu đặt hàng, doanh thu thực tế và dòng tiền đã thu.

- Tự động xuất báo cáo định kỳ.

- Cảnh báo các chênh lệch và bất thường về số liệu tài chính.

### 09. Employee Performance – Giám sát hiệu suất nhân viên

- Theo dõi hiệu suất theo từng nhân viên, bộ phận và ca làm việc.

- Thống kê số lượng khách hàng đã tiếp nhận.

- Thống kê số lượng đơn hàng đã xử lý.

- Thống kê tốc độ phản hồi và tỷ lệ chốt đơn.

- Ghi nhận các trường hợp bỏ sót khách hàng.

- Theo dõi số lượng cảnh báo và thời gian khắc phục.

- Tổng hợp dữ liệu phục vụ đánh giá KPI.

- Nghiên cứu khả năng tích hợp với hệ thống quản trị nhân sự hiện tại.

### 10. Executive Dashboard – Trung tâm điều hành dành cho ban quản trị

Xây dựng một màn hình tổng quan giúp ban quản trị nắm bắt tình hình hoạt động của toàn bộ doanh nghiệp.

- Tổng doanh thu.

- Tổng số đơn hàng.

- Tổng số khách hàng.

- Tình trạng vận chuyển.

- Tình trạng tồn kho.

- Hiệu suất nhân viên.

- Tình trạng chăm sóc khách hàng.

- Công nợ và đối soát.

- Danh sách các vấn đề cần xử lý.

- Các cảnh báo vận hành quan trọng.

- Phân tích và đề xuất từ AI.

Cho phép xem dữ liệu tổng hợp toàn hệ thống hoặc riêng từng thương hiệu, chi nhánh, bộ phận và nhân viên.

### 11. Notification Center – Trung tâm thông báo và cảnh báo

- Tập trung toàn bộ cảnh báo từ các phân hệ.

- Phân loại mức độ cảnh báo theo mức thông thường, quan trọng và khẩn cấp.

- Tự động xác định người chịu trách nhiệm.

- Cảnh báo trên hệ thống và các kênh thông báo được tích hợp.

- Thiết lập thời hạn xử lý cho từng loại cảnh báo.

- Tự động chuyển cảnh báo lên cấp quản lý khi quá hạn.

- Lưu trữ lịch sử xử lý và kết quả khắc phục.

### 12. System Administration – Quản trị hệ thống

- Quản lý tài khoản và phân quyền người dùng.

- Phân quyền theo thương hiệu, chi nhánh, bộ phận và chức vụ.

- Quản lý các kết nối API với nền tảng bên ngoài.

- Theo dõi trạng thái đồng bộ dữ liệu.

- Cảnh báo lỗi kết nối và lỗi đồng bộ.

- Lưu trữ nhật ký hoạt động của người dùng.

- Kiểm soát quyền chỉnh sửa, phê duyệt và xuất dữ liệu.

- Sao lưu và khôi phục dữ liệu.

- Bảo mật hệ thống và thông tin doanh nghiệp.

## IV. Yêu cầu xây dựng tài liệu nghiệp vụ

Đối với từng chức năng được đề xuất, anh Hùng và bộ phận HR cần phối hợp với các bộ phận liên quan để làm rõ các nội dung sau:

| **STT** | **Hạng mục**        | **Nội dung cần mô tả**                             |
|---------|---------------------|----------------------------------------------------|
| 01      | Tên chức năng       | Chức năng cần xây dựng                             |
| 02      | Mục đích            | Giải quyết vấn đề gì trong vận hành?               |
| 03      | Hiện trạng          | Quy trình hiện tại đang thực hiện như thế nào?     |
| 04      | Vấn đề tồn tại      | Sai sót, bất cập thường xuyên xảy ra               |
| 05      | Đối tượng sử dụng   | Nhân viên, quản lý hay ban giám đốc                |
| 06      | Dữ liệu đầu vào     | Dữ liệu được lấy từ đâu?                           |
| 07      | Quy trình xử lý     | Chi tiết từng bước thực hiện                       |
| 08      | Điều kiện xử lý     | Các quy định và điều kiện nghiệp vụ                |
| 09      | Tự động hóa         | Những thao tác nào hệ thống có thể tự thực hiện?   |
| 10      | Ngoại lệ            | Xử lý thế nào khi phát sinh tình huống bất thường? |
| 11      | Cảnh báo            | Khi nào cần cảnh báo và cảnh báo cho ai?           |
| 12      | Trách nhiệm         | Ai chịu trách nhiệm xử lý và phê duyệt?            |
| 13      | Phân quyền          | Ai được xem, tạo, sửa, duyệt hoặc hủy?             |
| 14      | Kết quả đầu ra      | Dữ liệu, báo cáo hoặc kết quả cần nhận được        |
| 15      | Tiêu chí nghiệm thu | Điều kiện xác định chức năng hoạt động chính xác   |
| 16      | Mức độ ưu tiên      | Bắt buộc, cần thiết hoặc phát triển sau            |

**Không chỉ liệt kê tên chức năng mà phải mô tả đầy đủ cách chức năng đó hoạt động trong thực tế, bao gồm cả tình huống đúng quy trình và tình huống phát sinh ngoài quy trình.**

## V. Ví dụ về cách mô tả một chức năng

### AI phát hiện nhân viên Sale bỏ sót tin nhắn khách hàng

1.  Khách hàng gửi tin nhắn đến Fanpage.

2.  Hệ thống ghi nhận tin nhắn và xác định nhân viên phụ trách.

3.  Sau 5 phút chưa có phản hồi, hệ thống gửi cảnh báo lần 1.

4.  Sau 10 phút chưa xử lý, hệ thống gửi cảnh báo vào nhóm Zalo và tag nhân viên.

5.  Sau 15 phút chưa xử lý, hệ thống chuyển cảnh báo đến quản lý.

6.  Khi nhân viên phản hồi đúng yêu cầu, hệ thống ghi nhận thời gian xử lý.

7.  AI kiểm tra hội thoại để xác định nhu cầu của khách hàng đã được giải quyết hay chưa.

8.  Hệ thống lưu lại toàn bộ lịch sử và tổng hợp báo cáo cuối ngày.

9.  Quản lý kiểm tra các trường hợp bất thường trước khi sử dụng dữ liệu để đánh giá KPI.

Các mốc thời gian trên chỉ là ví dụ. Bộ phận phụ trách cần đề xuất thời gian phù hợp với tình hình vận hành thực tế. Việc tag Zalo cần xác minh khả năng tích hợp.

## VI. Phân công xây dựng yêu cầu dự án

### @Nguyễn Thế Hùng

- Rà soát toàn bộ quy trình vận hành kinh doanh hiện tại.

- Tổng hợp yêu cầu từ các bộ phận bán hàng, kho, vận chuyển và kế toán.

- Xác định các điểm nghẽn và công việc cần tự động hóa.

- Đề xuất các chức năng phục vụ quản lý và điều hành.

### @Ụm Bò Milk Hr

- Xây dựng yêu cầu liên quan đến nhân sự và giám sát hiệu suất.

- Hoàn thiện quy trình cảnh báo, xử lý và phân cấp trách nhiệm.

- Đề xuất các tiêu chí đánh giá nhân viên và KPI.

- Xây dựng ma trận phân quyền theo vị trí công việc.

- Phối hợp chuẩn hóa quy trình vận hành giữa các bộ phận.

### Bộ phận kỹ thuật

- Đánh giá khả năng tích hợp của các nền tảng bên ngoài.

- Xác định giới hạn API và quyền truy cập dữ liệu.

- Xây dựng kiến trúc tổng thể của hệ thống.

- Đề xuất phương án đồng bộ, bảo mật và xử lý sự cố.

- Chuyển đổi yêu cầu nghiệp vụ thành tài liệu phát triển phần mềm.

## VII. Lộ trình triển khai dự kiến

### Giai đoạn 1 – Khảo sát và chuẩn hóa nghiệp vụ

Thu thập yêu cầu, phân tích quy trình hiện tại, xác định vấn đề và thống nhất phạm vi dự án.

### Giai đoạn 2 – Xây dựng nền tảng quản trị

Tích hợp Haravan, quản lý đơn hàng, sản phẩm, khách hàng, tồn kho và vận chuyển.

### Giai đoạn 3 – Tích hợp AI và tự động hóa

Giám sát Sale, cảnh báo, chăm sóc khách hàng và hỗ trợ bán hàng tự động.

### Giai đoạn 4 – Quản trị chuyên sâu

Hoàn thiện báo cáo tài chính, KPI, hiệu suất nhân viên và trung tâm điều hành.

### Giai đoạn 5 – Kiểm thử và vận hành

Kiểm thử từng chức năng, đối chiếu dữ liệu, nghiệm thu, đào tạo nhân viên và đưa vào sử dụng chính thức.

## VIII. Định hướng chung của dự án

Operations Center không đơn thuần là một phần mềm tổng hợp dữ liệu, mà phải trở thành trung tâm điều hành toàn bộ hoạt động kinh doanh của công ty.

**GHI NHẬN – PHÂN TÍCH – GIÁM SÁT – CẢNH BÁO – PHÂN CÔNG – THEO DÕI XỬ LÝ – BÁO CÁO KẾT QUẢ**

Mục tiêu cuối cùng là xây dựng một hệ thống có khả năng phát hiện vấn đề trước khi ban quản trị phải chủ động đi tìm vấn đề.

Vì vậy, trong quá trình xây dựng yêu cầu, mọi người không nên giới hạn tư duy ở những chức năng phần mềm hiện tại đang có. Hãy xuất phát từ những vấn đề thực tế mà công ty đang gặp phải, từ đó đề xuất giải pháp để hệ thống có thể hỗ trợ vận hành chính xác, hiệu quả và có khả năng mở rộng trong tương lai.

## IX. Mô hình kiến trúc tổng thể đề xuất

Luồng tích hợp dữ liệu và điều hành tập trung

> **NỀN TẢNG BÊN NGOÀI**
> Haravan (2 thương hiệu) • HaraSocial (2 thương hiệu) • Nhà vận chuyển

↓

> **INTEGRATION & DATA HUB**
> API / Webhook / Đồng bộ / Chuẩn hóa dữ liệu / Kiểm soát lỗi

↓

> **PHÂN HỆ NGHIỆP VỤ**
> Đơn hàng • Vận chuyển • Sản phẩm • Tồn kho • Khách hàng
> Tài chính • AI giám sát Sale • Nhân sự & KPI

↓

> **AI & AUTOMATION ENGINE**
> Phân tích • Phát hiện bất thường • Tự động hóa • Phân công xử lý

↓

> **NOTIFICATION CENTER & EXECUTIVE DASHBOARD**
> Cảnh báo, Zalo, phân cấp xử lý / Báo cáo, giám sát, điều hành

Sơ đồ mang tính định hướng, chưa phải kiến trúc kỹ thuật đã được xác nhận. Luồng dữ liệu ghi ngược về nền tảng gốc cần kiểm tra quyền API, phân quyền và quy tắc chống trùng.

## X. Những vấn đề cần kiểm soát trước khi triển khai

Các phân hệ tự động hóa bán hàng, quản trị nhân sự, trung tâm cảnh báo và quản trị hệ thống được đề xuất bổ sung ngoài ba nhóm tích hợp ban đầu. Đây là những cấu phần cần thiết để Operations Center có khả năng điều hành, thay vì chỉ là một trang tổng hợp báo cáo.

| **Rủi ro**                   | **Yêu cầu kiểm soát**                                                                               |
|------------------------------|-----------------------------------------------------------------------------------------------------|
| Phụ thuộc phần mềm bên ngoài | Xác minh quyền API của Haravan, HaraSocial, Zalo và các nhà vận chuyển trước khi cam kết chức năng. |
| Xung đột dữ liệu             | Xác định hệ thống nào là nguồn dữ liệu gốc cho từng nghiệp vụ.                                      |
| Sai lệch tồn kho             | Phải có cơ chế đối chiếu và xử lý chênh lệch.                                                       |
| AI đánh giá sai nhân viên    | Có bằng chứng và cơ chế xét duyệt trước khi trừ KPI.                                                |
| Tạo đơn hàng trùng           | Có cơ chế chống thực hiện giao dịch lặp lại.                                                        |
| Cảnh báo quá nhiều           | Phân cấp mức độ nghiêm trọng, gộp cảnh báo trùng.                                                   |
| Mất kết nối API              | Có cơ chế thử lại, phục hồi và cảnh báo lỗi.                                                        |
| Rò rỉ dữ liệu                | Phân quyền, mã hóa và nhật ký truy cập.                                                             |

### Nguyên tắc triển khai

**Không bắt đầu dự án bằng câu hỏi “phần mềm cần có những chức năng gì”, mà phải bắt đầu bằng câu hỏi “doanh nghiệp đang có những vấn đề vận hành nào cần giải quyết”.**

Từ tài liệu yêu cầu nghiệp vụ (BRD), bộ phận kỹ thuật mới chuyển hóa thành tài liệu đặc tả yêu cầu phần mềm (SRS), thiết kế cơ sở dữ liệu, kiến trúc API và tiêu chí nghiệm thu. Việc tách riêng hai bước này sẽ hạn chế đáng kể tình trạng phát triển phần mềm xong nhưng không đáp ứng đúng nhu cầu vận hành.

Trạng thái tài liệu: Bản đề xuất để các bộ phận bổ sung và thống nhất yêu cầu. Các chức năng phụ thuộc nền tảng bên ngoài, mốc cảnh báo và lộ trình cần được xác minh trước khi chốt phạm vi phát triển.
