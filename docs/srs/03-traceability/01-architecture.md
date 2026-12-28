---
title: "03 — Truy xuất nguồn gốc — Kiến trúc và giao diện"
code: SRS-03
type: srs
status: official
version: 0.3.0
date: 2026-11-18
---

# 03 — Truy xuất nguồn gốc — Kiến trúc và giao diện

[BRD 0.1.2](../../brd/03-traceability/usecase.md) · [ERD](../../design/erd.md) · [Phụ thuộc liên nhóm](../README.md) · [Đặc tả chức năng](02-feature-description.md) · [Ca nghiệm thu](03-test-cases.md)

API dùng tiền tố `/api/v1`. Backend lấy danh tính từ phiên và kiểm quyền trên đối tượng ở mỗi thao tác. Các lệnh dưới đây mô tả giao diện chính của từng UC.

## UC-14 — Quản lý lô sản xuất, tự sinh QR

[API mục 2.4](../../design/api.md#24-nhóm-03-traceability-uc-14--uc-17) · [Quy tắc và ca nghiệm thu](../../brd/03-traceability/usecase.md#uc-14--quản-lý-lô-sản-xuất-tự-sinh-qr)

| Step | Action | Check |
|---|---|---|
| 1 | `GET /seller/lots` lọc và phân trang. Truyền `includeSources=true` cho form tạo | Nguồn theo xưởng trong phiên. Lô cũ vẫn có trong danh sách sau khi đơn đổi trạng thái |
| 2 | `POST /seller/lots` kiểm nguồn và phân loại trong transaction, giữ khóa đọc đến khi lưu | Không nhận phân loại tự gán cho sản phẩm. Nếu `category_id` trống khi đọc `FOR SHARE`, trả 422 `ERR-UC14-09` trước khi ghi. Đơn đặt riêng dùng phân loại Hiển thị từ UC-12. Khóa cấp mã theo năm giờ Việt Nam |
| 3 | Sinh PNG bằng `qrcode` sau khi lưu token; `GET /seller/lots/{id}` trả chi tiết và sinh lại QR | Giữ ổn định `PUBLIC_WEB_URL` cho mỗi môi trường. Đường dẫn `/trace/{qrToken}` không phụ thuộc tên hay trạng thái lô. Lỗi mã hóa không hoàn tác tạo lô |
| 4 | `PATCH /seller/lots/{id}` khóa hàng lô trước khi kiểm tra và sửa | Không dời ngày bắt đầu sau mốc đầu tiên. Giữ phân loại cũ đã bị ẩn nếu không đổi |
| 5 | `POST /seller/lots/{id}/state` khóa cùng hàng, đọc trạng thái mới nhất và kiểm tra mốc | Hoàn thành cần ít nhất một mốc, đặt `everCompleted`. Mở lại cập nhật `reopenedAt`, không xóa cờ. Đã xuất xưởng là trạng thái cuối |

**Dữ liệu liên quan** `lots`, `orders`, `products`, `categories`, `lot_steps`, `corrections`, `assets`.

## UC-15 — Ghi nhật ký sản xuất, ghi chú đính chính

[API UC-15](../../design/api.md#uc-15--nhật-ký-sản-xuất-và-đính-chính) dùng tiền tố `/api/v1`. Mỗi thao tác ghi mốc hoặc đính chính kiểm tra xưởng từ phiên và khóa hàng lô trước khi kiểm tra trạng thái, cùng cách khóa với UC-14.

| Action | Check |
|---|---|
| `POST /assets/upload` | Tải từng ảnh minh chứng, nhận ID ảnh và ảnh thu nhỏ. Ảnh chưa gắn với mốc nào. |
| `POST /seller/lots/{id}/steps` | Lô đang thực hiện. Kiểm tra ngày mốc và quyền sở hữu 1–10 ảnh trước khi gắn vào mốc mới. |
| `PATCH /seller/lots/{id}/steps/{stepId}` | Mốc thuộc đúng lô đang thực hiện. Khi thêm hoặc sửa mốc sau khi mở lại lô, đặt `isEdited` theo `everCompleted`. |
| `DELETE /seller/lots/{id}/steps/{stepId}` | Chủ xưởng xác nhận xóa. Gỡ liên kết ảnh và xóa mốc trong cùng giao dịch khi lô đang thực hiện. |
| `POST /seller/lots/{id}/corrections` | Chỉ thêm đính chính ở cấp lô đã xuất xưởng. Giữ nguyên các mốc cũ. |

Sau khi ghi, đọc lại chi tiết lô. Đọc mốc và ảnh trong cùng giao dịch `REPEATABLE READ`. Sắp xếp mốc theo ngày sản xuất, thời điểm ghi rồi ID. Nếu mất phản hồi, đối chiếu dữ liệu đã lưu trước khi thử lại.

**Dữ liệu liên quan** `lots`, `lot_steps`, `corrections`, `assets`.

## UC-16 — Xem, tải, in QR

[API mục 2.4](../../design/api.md#uc-16--rules) · [Quy tắc và ca nghiệm thu](../../brd/03-traceability/usecase.md#uc-16--xem-tải-in-qr)

| Step | Action | Check |
|---|---|---|
| 1 | Xem bằng `GET /seller/lots/{id}/qr` hoặc dùng ảnh có sẵn trong chi tiết lô UC-14 | Dùng chung bộ mã hóa PNG và URL theo token đã lưu. Hiện cảnh báo nếu gian hàng `PREPARING` |
| 2 | Khi tải/in, gọi lại API mã QR với `action=download` hoặc `action=print&count=…` | Kiểm quyền và trạng thái hiện tại trên mỗi lần gọi, kể cả sau khi mở lại lô. Chỉ `COMPLETED` và `SHIPPED` cho phép tải/in |
| 3 | Lưu PNG hoặc tạo bản in bằng CSS với số tem đã kiểm tra | Chỉ in mã QR, tên sản phẩm hoặc mã đơn, mã lô và tên xưởng. Không lưu bộ đếm hay đổi token khi in lại |

**Dữ liệu liên quan** `lots`, `products`, `orders`, `shops`.

## UC-17 — Xem nguồn gốc qua QR

[`GET /trace/{qrToken}`](../../design/api.md#uc-17--truy-xuất-nguồn-gốc) không đọc phiên. Trang `/trace/[token]` dùng [DTO công khai](../../design/data-dictionary.md#bảng-lots), không đọc API chủ xưởng.

| Step | Action                                                                                  | Check                                                                                                      |
| ---- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1    | Tra `qrToken` và kiểm trạng thái gian hàng trong giao dịch `REPEATABLE READ`            | Không tìm thấy hoặc `PREPARING`: dừng trước khi đọc nhật ký, không trả thông tin lô                        |
| 2    | Đọc lô, mốc, ảnh, đính chính từ cùng ảnh chụp dữ liệu                                   | Thứ tự như UC-15; không truy vấn đơn, Buyer, báo giá hay sản phẩm mẫu                                      |
| 3    | Hiển thị theo [UC-17](../../brd/03-traceability/usecase.md#uc-17--xem-nguồn-gốc-qua-qr) | Ảnh thu nhỏ tải dần, chạm để xem ảnh gốc. Hiện ngày mở lại và nhãn theo `isEdited`. Định dạng giờ Việt Nam |

**Dữ liệu liên quan** `lots`, `lot_steps`, `corrections`, `shops`, `products`, `categories`, `assets`.

## Liên kết với Trang quản trị

UC-35 tra các lô theo đơn đặt riêng qua lots.order_id và lấy QR hiện có. Chi tiết giám sát chỉ đọc. Các quyền quản lý lô và điều kiện in tem tiếp tục kiểm tra tại UC-14 đến UC-16.

## Dọn tệp tải lên chưa gắn chủ thể

Job nền `assets.delete-orphans` (module `assets`, lịch `daily-0200`) dọn các bản ghi `assets` chưa gắn chủ thể (`owner_id IS NULL`) sau 24 giờ, gồm cả ảnh mốc nhật ký bị bỏ dở hoặc gỡ khỏi mốc ở UC-15.

| Step | Action | Check |
|---|---|---|
| 1 | Duyệt theo lô bằng con trỏ `(created_at, id)` các bản ghi `owner_id IS NULL` và `created_at` cũ hơn 24 giờ tính tới lúc chạy | Bản ghi đúng 24 giờ hoặc mới hơn được giữ; giới hạn số bản ghi xử lý mỗi lần chạy để nằm dưới `JOB_TIMEOUT_MS` |
| 2 | Mở transaction ngắn cho từng bản ghi, khóa bằng `SELECT ... FOR UPDATE SKIP LOCKED` và kiểm tra lại hai điều kiện trên | Không xóa bản ghi vừa được gắn `owner_id` hoặc đang bị giao dịch khác khóa |
| 3 | Với `owner_kind = 'PRODUCT'`, kiểm tra lại sau khóa xem `object_key` hoặc `thumbnail_key` còn nằm trong `order_lines.product_snapshot` hay `rfqs.sample_product_snapshot` bằng `strpos` | Nếu còn tham chiếu thì bỏ qua, không tính lỗi và không chiếm giới hạn mỗi lần chạy |
| 4 | Xóa object gốc và thumbnail trong bucket tương ứng (`public`/`private`), rồi mới xóa dòng trong bảng `assets` | Xóa object không còn tồn tại được coi là thành công; lỗi ở một bản ghi ghi log cảnh báo kèm `id` và bỏ qua để lần chạy sau thử lại |
