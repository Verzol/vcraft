---
title: "01 — Tài khoản — Kiến trúc và giao diện"
code: SRS-01
type: srs
status: official
version: 0.4.0
date: 2026-11-18
---

# 01 — Tài khoản — Kiến trúc và giao diện

[BRD 0.4.0](../../brd/01-account/usecase.md) · [ERD](../../design/erd.md) · [Phụ thuộc liên nhóm](../README.md) · [Đặc tả chức năng](02-feature-description.md) · [Ca nghiệm thu](03-test-cases.md)

API dùng tiền tố `/api/v1`. Backend lấy danh tính từ phiên và kiểm quyền trên đối tượng ở mỗi thao tác. Các lệnh dưới đây mô tả giao diện chính của từng UC.

## UC-01 — Đăng ký bán hàng bằng tài khoản hiện có

Khi gửi mới hoặc nộp lại, chỉ chụp Trưởng BQL và Admin đang hoạt động có quyền Kiểm duyệt & Danh mục vào danh sách nhận.

`GET /me/seller-applications` · `PUT /me/seller-applications/draft` · `POST /me/seller-applications`

Lấy account_id từ phiên mua. Mỗi tài khoản một bản ghi `applications`: bản nháp, lần gửi và lần gửi lại dùng chung bản ghi. Khóa sửa ở Chờ duyệt. Nộp lại sau Cần chỉnh sửa tăng `revision` trên cùng bản ghi. Ảnh tải lên với `ownerKind=APPLICATION` và gắn vào hồ sơ khi lưu nháp hoặc gửi; chỉ gắn được ảnh do chính tài khoản tải lên. Chi tiết request: [api.md §2.2](../../design/api.md#22-nhóm-01-account-uc-01--uc-05).

**Dữ liệu liên quan** `applications`, `application_events`, `assets`, `events`.

## UC-02 — Kiểm duyệt hồ sơ bán hàng

Mỗi thao tác cần Trưởng BQL hoặc quyền Kiểm duyệt & Danh mục, kể cả duyệt thay đổi địa chỉ và xác minh chứng nhận. Sai quyền trả ERR-UC04-06.

`GET /admin/applications` · `GET /admin/applications/{id}` · `POST /admin/applications/{id}/decisions` · `GET /admin/shop-changes` · `GET /admin/shop-changes/{id}` · `POST /admin/shop-changes/{id}/decisions` · `GET /admin/certificates` · `POST /admin/certificates/{id}/verify`

Tham số `id` sai định dạng UUID trả [`422 ERR-SYS-07`](../../design/api.md#1-quy-ước-chung).

Quyết định có điều kiện theo trạng thái hiện tại: chỉ cập nhật khi hồ sơ còn Chờ duyệt, nếu không trả ERR-UC02-02 (BR-5). Duyệt lần đầu chuyển tài khoản thành Artisan và khởi tạo gian hàng Đang chuẩn bị trong cùng giao dịch, rồi sao chép ảnh xưởng sang gian hàng. Mỗi lần gửi, gửi lại và quyết định ghi một dòng `application_events` để hiển thị lịch sử xử lý (BR-7). Xử lý thay đổi tên, địa chỉ và xác minh chứng nhận bằng lệnh riêng. Chi tiết request: [api.md §2.2](../../design/api.md#22-nhóm-01-account-uc-01--uc-05).

Đổi thông tin xưởng (Alt-05) dùng cùng cách khóa: chỉ cập nhật khi yêu cầu còn `PENDING`; duyệt ghi tên, địa chỉ và tọa độ ghim vào `shops` trong một transaction, `slug` giữ nguyên để link cũ vẫn dùng được. Xác minh chứng nhận (Alt-06) dùng khóa lạc quan theo `certificates.version`: UC-07 tăng `version` và đặt lại `SELF_PROVIDED` khi xưởng sửa tên hoặc ảnh.

**Dữ liệu liên quan** `applications`, `application_events`, `shops`, `assets`, `shop_changes`, `certificates`, `events`.

## UC-03 — Đăng ký tài khoản mua hàng

Chỉ Trưởng BQL được nạp sẵn. UC-34 tạo các tài khoản quản trị còn lại.

`POST /auth/register`

Kiểm tra duy nhất email tại DB. Băm mật khẩu. Gộp giỏ Guest theo UC-30 và khôi phục điểm vào.

**Dữ liệu liên quan** `accounts`, `sessions`, `cart_items`.

## UC-04 — Đăng nhập, đăng xuất

Kiểm mật khẩu trước trạng thái khóa. Sai mật khẩu trả ERR-UC04-01. Đúng mật khẩu nhưng Admin đã khóa trả ERR-UC04-07. Khi thiếu URL đích, chọn mục đầu có quyền theo UC-34 BR-9.

`POST /auth/login` · `POST /auth/logout`

Tách quyền mua và quyền vào kênh bán theo hồ sơ duyệt. Thu hồi phiên đăng xuất và gộp giỏ một lần khi xác thực thành công.

**Dữ liệu liên quan** `accounts`, `sessions`, `cart_items`.

## UC-05 — Quản lý thông tin tài khoản

Admin tự sửa họ tên và mật khẩu ở đây. Trưởng BQL đặt lại mật khẩu cho Admin khác qua UC-34.

`PATCH /me` · `POST /me/password`

Chỉ cập nhật trường được phép. Đổi mật khẩu kết thúc các phiên khác. Dùng bản chụp cho các giao dịch cũ.

**Dữ liệu liên quan** `accounts`, `sessions`.
