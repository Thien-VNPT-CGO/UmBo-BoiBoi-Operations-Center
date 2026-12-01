# Cửa sổ cập nhật & bảo trì theo chức năng

Tài liệu này mô tả cơ chế **IT đang cập nhật / sửa lỗi một chức năng** thì phần mềm
cảnh báo cho người dùng và **chỉ chức năng đó** chuyển sang bảo trì; mọi chức năng
và phân hệ còn lại vẫn hoạt động bình thường.

## 1. Mục tiêu

- Người dùng luôn biết **IT đang làm gì**, ở **phân hệ/chức năng nào**, **còn bao lâu**.
- Phạm vi bị khóa đúng bằng phạm vi IT khai báo — không khóa cả hệ thống.
- Không cần thao tác tay để mở lại: hết giờ là chức năng tự hoạt động.
- Không ảnh hưởng dữ liệu, không chặn các phân hệ khác.

## 2. Ai được mở cửa sổ

Quyền: `system.maintenance` (**Đổi trạng thái phân hệ**).

| Vai trò | Có quyền |
| --- | --- |
| Quản trị hệ thống | ✅ |
| Quản lý vận hành | ✅ |
| Kỹ sư hệ thống (IT) | ✅ |
| Các vai trò khác | ❌ |

Người không có quyền vẫn **thấy cảnh báo** và **thấy chức năng bị khóa**, nhưng không
mở/kết thúc/huỷ được cửa sổ.

## 3. Hai cấp phạm vi

Mỗi cửa sổ thuộc **một phân hệ** (M01–M29) và chọn một trong hai cấp:

| Phạm vi | Cách khai báo | Tác động |
| --- | --- | --- |
| **Toàn bộ phân hệ** | `features: ["*"]` | Màn hình phân hệ thay bằng trang “IT đang cập nhật”; mọi route của phân hệ bị chặn |
| **Một số chức năng** | vd. `["sync", "export"]` | Chỉ các nút/thao tác thuộc chức năng đó bị vô hiệu hóa; phần còn lại của phân hệ dùng bình thường |

Danh mục chức năng của từng phân hệ nằm trong
[`apps/web/src/data/features.ts`](../apps/web/src/data/features.ts). Mỗi chức năng có
`key`, `label` và `desc` để IT chọn đúng thứ đang sửa.

Ví dụ thực tế:

- Sửa đồng bộ Haravan của M02 → chọn `M02 · Đồng bộ Haravan`. Người dùng vẫn xem,
  lọc, in và tạo đơn bình thường; chỉ nút đồng bộ bị khóa.
- Nâng cấp toàn bộ màn hình Kho (M08) → chọn `M08 · Toàn bộ phân hệ`. Chỉ M08 bị
  chặn; M02, M14, M28… vẫn chạy.

## 4. Vòng đời một cửa sổ

```
SCHEDULED ──(tới giờ bắt đầu)──▶ ACTIVE ──(tới giờ kết thúc)──▶ COMPLETED
     │                              │
     └──────────(IT huỷ)────────────┴──▶ CANCELLED
                                    │
                                    └──(IT kết thúc sớm)──▶ COMPLETED
```

- **SCHEDULED**: đã lên lịch, chưa khóa gì. Người dùng thấy thông báo “Lịch cập nhật”.
- **ACTIVE**: đang bảo trì, phạm vi bị khóa, banner cảnh báo hiển thị toàn hệ thống.
- **COMPLETED**: hết giờ hoặc IT kết thúc sớm, chức năng tự mở lại.
- **CANCELLED**: IT huỷ trước khi bắt đầu; không khóa gì.

Store tự kiểm tra mỗi **3 giây** (`MAINTENANCE_TICK`) nên trạng thái chuyển đúng giờ
mà không cần tải lại trang. Đồng hồ đếm ngược trên giao diện cập nhật mỗi **1 giây**.

## 5. Người dùng thấy gì

1. **Banner toàn cục** ở đầu vùng nội dung (`MaintenanceBanner`):
   - màu cảnh báo khi đang bảo trì, màu thông tin khi mới lên lịch;
   - nêu phân hệ, phạm vi chức năng, tiêu đề, thời gian còn lại;
   - luôn kèm câu “Các phân hệ khác vẫn hoạt động bình thường”;
   - liên kết tới trung tâm bảo trì.
2. **Chip trên topbar**: `Bảo trì N` khi có cửa sổ đang hoạt động.
3. **Biểu tượng cờ lê trong sidebar** ở phân hệ đang bảo trì một phần.
4. **Trang chặn phân hệ** (`ModuleMaintenance`) khi khóa toàn phân hệ:
   - tiêu đề, loại can thiệp (cập nhật / sửa lỗi / hotfix / triển khai);
   - thanh tiến trình + đếm ngược + giờ bắt đầu/kết thúc;
   - danh sách chính xác chức năng đang bảo trì;
   - ghi rõ ngoài phạm vi đó mọi thứ vẫn chạy.
5. **Dải nhắc trong phân hệ** (`FeatureMaintenanceNotice`) khi chỉ vài chức năng bị khóa.
6. **Nút bị khóa** (`FeatureGate`): nút mờ + biểu tượng cờ lê + tooltip thời gian mở lại.
   Dữ liệu và các nút khác trong trang vẫn dùng được.

## 6. IT thao tác ở đâu

Vào **M14 · `/maintenance`**:

- **Mở cửa sổ cập nhật**: chọn phân hệ, chức năng (hoặc toàn bộ), loại can thiệp,
  tiêu đề người dùng thấy, mô tả, thời gian bắt đầu/kết thúc, ghi chú nội bộ.
  - “Bắt đầu ngay bây giờ” và các nút `+15m / +30m / +60m / +120m` để chọn nhanh.
  - Nếu giờ bắt đầu ở tương lai, cửa sổ được **lên lịch** thay vì khóa ngay.
- **Danh sách đang bảo trì / đã lên lịch**: tiến trình, thời gian còn lại, phạm vi,
  người mở; nút **Kết thúc sớm** và **Huỷ**.
- **Lịch sử gần đây**: các cửa sổ đã hoàn tất/đã huỷ.
- **Bảng 29 phân hệ**: lọc `Tất cả / Mở / Khóa / Bảo trì`, hiển thị nguồn dữ liệu và
  cửa sổ cập nhật đang ảnh hưởng từng phân hệ.

Mỗi thao tác mở/kết thúc/huỷ đều sinh **thông báo**, **audit**, **dòng hoạt động**
và **toast** để có dấu vết kiểm toán.

## 7. Lưu trữ & đồng bộ

- Khóa lưu trữ: `localStorage["umbo-maintenance-v1"]`.
- Bản ghi hỏng bị bỏ qua khi đọc, không làm sập ứng dụng.
- Đồng bộ giữa các tab cùng máy qua sự kiện `storage`.
- Đây là prototype frontend: chưa có API tập trung, nên cửa sổ **không đồng bộ giữa
  các máy/người dùng khác nhau**. Khi nối backend, thay `loadMaintenanceWindows` +
  effect lưu trữ bằng API và giữ nguyên reducer/selector.

## 8. Kiểm thử nhanh

1. Đăng nhập vai trò **Kỹ sư hệ thống**.
2. Vào **M14 → Mở cửa sổ cập nhật**.
3. Chọn `M02`, chức năng `Đồng bộ Haravan`, bắt đầu **ngay**, kết thúc sau **15 phút**,
   nhập tiêu đề rồi lưu.
4. Quan sát:
   - banner vàng toàn cục hiện “IT đang cập nhật M02 · Đồng bộ Haravan”;
   - vào `/orders`: dải nhắc xuất hiện, nút Haravan bị mờ, các nút Đối soát/Tạo đơn
     vẫn bấm được;
   - vào `/products`, `/dashboard`, `/approvals`: không bị ảnh hưởng.
5. Quay lại M14 bấm **Kết thúc sớm** → nút đồng bộ mở lại, banner biến mất.
6. Lặp lại với phạm vi **Toàn bộ phân hệ** cho `M08` → chỉ `/inventory` hiện trang
   “IT đang cập nhật”; các route khác bình thường.

## 9. Giới hạn có chủ đích

- Không chặn ở tầng API (chưa có backend nghiệp vụ); đây là cổng giao diện.
- Không tự động phát hiện deploy; IT khai báo cửa sổ.
- Không gửi email/SMS; cảnh báo nằm trong ứng dụng (banner, topbar, chuông, toast).
- M14 không bao giờ tự khóa để tránh IT tự khóa mình không kết thúc được cửa sổ.
