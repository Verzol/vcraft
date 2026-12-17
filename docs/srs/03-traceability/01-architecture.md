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

`POST /seller/lots/{id}/steps` · `POST /seller/lots/{id}/corrections`

Khóa lô trước khi sửa/xóa mốc. Đang thực hiện cho sửa, Hoàn thành cần mở lại, Đã xuất xưởng chỉ ghi đính chính theo BRD.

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

`GET /trace/{token}`

Tra token độc lập với trạng thái niêm yết sản phẩm. Xuất dữ liệu truy xuất theo UC-17, loại liên hệ Buyer và giá đơn.

**Dữ liệu liên quan** `lots`, `lot_steps`, `corrections`, `shops`.

## Liên kết với Trang quản trị

UC-35 tra các lô theo đơn đặt riêng qua lots.order_id và lấy QR hiện có. Chi tiết giám sát chỉ đọc. Các quyền quản lý lô và điều kiện in tem tiếp tục kiểm tra tại UC-14 đến UC-16.
