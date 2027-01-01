---
title: "02 — Triển lãm số — Kiến trúc và giao diện"
code: SRS-02
type: srs
status: official
version: 0.4.0
date: 2026-11-18
---

# 02 — Triển lãm số — Kiến trúc và giao diện

[BRD 0.2.0](../../brd/02-showcase/usecase.md) · [ERD](../../design/erd.md) · [Phụ thuộc liên nhóm](../README.md) · [Đặc tả chức năng](02-feature-description.md) · [Ca nghiệm thu](03-test-cases.md)

API dùng tiền tố `/api/v1`. Backend lấy danh tính từ phiên và kiểm quyền trên đối tượng ở mỗi thao tác. Các lệnh dưới đây mô tả giao diện chính của từng UC.

## UC-06 — Xem trang chủ, giới thiệu làng nghề

`GET /home`

Ghép nội dung làng nghề, dữ liệu triển lãm và ba tin công khai mới nhất. Các liên kết giữ đúng điểm vào RFQ và danh sách tin.

**Dữ liệu liên quan** `shops`, `products`, `articles`.

## UC-07 — Quản lý thông tin gian hàng

NT-UC07-01 chỉ gửi Trưởng BQL và Admin đang hoạt động có quyền Kiểm duyệt & Danh mục.

`GET /seller/shop` · `PATCH /seller/shop` · `POST /seller/shop/change-requests` · `POST /seller/shop/change-requests/{id}/acknowledge` (chi tiết body: [api.md](../../design/api.md))

Lưu riêng dữ liệu chủ hộ và liên hệ công khai. Chuyển tên/địa chỉ cần duyệt sang hàng chờ UC-02. Đổi ảnh chứng nhận thu hồi nhãn.

| Rule | Action |
|---|---|
| Nút Lưu (bước 4–5) | Frontend gọi `PATCH /seller/shop` trước. Chỉ khi tên hoặc địa chỉ khác hiện tại mới gọi tiếp `POST /seller/shop/change-requests`. Nếu lệnh sau lỗi (ví dụ `ERR-UC07-03`), các thay đổi khác vẫn đã lưu và màn hình báo rõ phần chưa gửi (Alt-04) |
| Đổi địa chỉ (Alt-03, UC-25 Alt-11) | Form hiện bản đồ (Leaflet + OSM) để kéo hoặc bấm đặt ghim; yêu cầu bắt buộc kèm tọa độ. Gợi ý ghim theo địa chỉ (geocode) bổ sung ở UC-25 |
| BR-6 | Chỉ tính `PICKUP` và `SHOP_DELIVERY`, vì checkout (UC-31) chưa bán qua GHN. Công tắc GHN tạm khóa trên form |
| Xưởng mới từ UC-02 | Chưa có dòng `delivery_options`; `GET` trả cả 3 phương thức ở trạng thái tắt, `PATCH` upsert theo `(shop_id, method)` |
| BR-1, Alt-06 | Gian hàng luôn tìm theo `owner_id` của phiên, API không nhận `shopId`. `@RequireSeller()` chặn trước tài khoản chưa có quyền bán (`ERR-UC04-03` / `ERR-UC04-04`); tài khoản có quyền bán nhưng không có gian hàng nhận `ERR-UC07-05` |
| Yêu cầu bị từ chối (Alt-08) | `GET` trả `lastRejectedChange` khi quyết định gần nhất là `REJECTED`, không có yêu cầu `PENDING`, chưa có `acknowledged_at` và `decided_at` trong vòng 14 ngày. Form hiện banner kèm lý do, nút **Sửa và gửi lại** (điền giá trị đề nghị vào form) và **Đã hiểu** (gọi `acknowledge`). NT-UC02-05 mở `/seller/shop#shop-change` |
| Người nhận NT-UC07-01 | `findAdminIdsWithPermission(tx, MODERATION_CATALOG)` trong `common/auth/permissions.ts`, chụp lúc phát |

**Dữ liệu liên quan** `shops`, `shop_changes`, `certificates`, `delivery_options`, `assets`.

## UC-08 — Khám phá xưởng

`GET /shops` · `GET /shops/{slugOrId}` · `GET /shops/{slugOrId}/products` (tham số và dữ liệu trả về: [api.md](../../design/api.md) mục 2.3)

Phân trang xưởng công khai. Lọc phân loại từ sản phẩm Hiển thị, tính đón khách như UC-25. Mở đúng xưởng khi gửi RFQ riêng.

| Rule | Action |
|---|---|
| BR-1, Alt-02, Alt-05, Alt-07 | API đọc phiên nếu có. Gian hàng `PREPARING` chỉ trả cho chủ xưởng (`isOwner: true`) và Admin đang hoạt động (`isActiveAdmin()`, `isOwner: false`); người khác nhận `ERR-UC08-01` như gian hàng không tồn tại |
| BR-3 | Lọc bằng sản phẩm `PUBLISHED` thuộc phân loại `PUBLISHED` |
| BR-4, UC-25 BR-4 | `isVisitingOpen()` trong `backend/src/modules/village-map/visiting.ts` là nơi duy nhất tính Đang đón khách. UC-25, UC-26 dùng lại hàm này |
| BR-8 | So tên bằng `f_unaccent(lower(name))`. Ký tự `%`, `_` trong từ khóa được tìm như chữ thường |
| BR-9, BR-12, BR-13 | Frontend giữ từ khóa, bộ lọc và số trang trên URL (`/shops?q=&category=&visiting=1&page=`, `/shops/{slug}?page=`) để nút Quay lại và link chia sẻ đúng trạng thái |
| Bước 5 | Xem trên bản đồ mở `/map?shop={slug}` (UC-26). Gửi yêu cầu báo giá mở `/rfqs/new?targetShopId={id}` (UC-18); Guest qua `/login?next=/shops/{slug}`. Tài khoản quản trị không thấy nút này (UC-04 BR-6) |
| Alt-03 | Lỗi ngoài dự kiến khi tải danh sách trả `ERR-UC08-02`; tham số sai định dạng trả `ERR-SYS-07` |

**Dữ liệu liên quan** `shops`, `products`, `categories`, `certificates`, `delivery_options`, `assets`, `weekly_hours`, `closures`.

## UC-09 — Quản lý sản phẩm

`GET, POST /seller/products` · `GET, PATCH, DELETE /seller/products/{id}` (body và dữ liệu trả về: [api.md](../../design/api.md) mục 2.3)

Kiểm tra chủ xưởng và trạng thái sản phẩm. Chỉ xóa nháp chưa có lô. Tồn theo sản phẩm, đối chiếu UC-31 trước khi cập nhật đồng thời.

| Rule | Action |
|---|---|
| BR-8, Alt-09 | Xưởng luôn tìm theo `owner_id` của phiên. `@RequireSeller()` chặn trước tài khoản chưa có quyền bán (`ERR-UC04-03` / `ERR-UC04-04`). Sản phẩm của xưởng khác hoặc không tồn tại đều trả `ERR-UC09-05` |
| BR-6, Alt-03 | Kiểm đủ thông tin ở mọi lần lưu mà kết quả là `PUBLISHED`. Phân loại đang Ẩn tính là thiếu. Kiểm thông tin trước, phương thức giao sau |
| BR-10, BR-12, Alt-13 | Chỉ tính `PICKUP` và `SHOP_DELIVERY` như UC-07 BR-6. Kiểm khi sản phẩm chuyển thành Có sẵn và Hiển thị. UC-07 và UC-09 cùng khóa dòng `shops` nên không thể vừa tắt hết phương thức giao vừa cho hiển thị |
| BR-13, Alt-14 | `PATCH` khóa dòng `products` (`FOR UPDATE`, cùng khóa với checkout UC-31). Gửi `availableQty` thì kèm `expectedAvailableQty` là số lúc mở form; lệch trả `ERR-SYS-09` với `details.availableQty`. Form chỉ gửi `availableQty` khi Artisan sửa ô này |
| BR-5 | `DELETE` khóa dòng `products` rồi kiểm lô, nên lô tạo cùng lúc không bị mất sản phẩm |
| BR-14 | So tên bằng `f_unaccent(lower(name))` như UC-08 BR-8. Frontend giữ từ khóa, trạng thái và số trang trên URL (`/seller/products?q=&status=&page=`) |
| BR-15 | Slug tạo từ tên, trùng thì thêm `-2`, `-3`… Cấp slug tuần tự bằng advisory lock |
| Số lượng khi lưu nháp | `available_qty` không nhận `NULL`: bản nháp để trống số lượng được lưu là 0 |
| Alt-02 | Ảnh tải trước bằng `POST /assets/upload` với `ownerKind=PRODUCT`, không nhận `ownerId`; chỉ gắn vào sản phẩm khi lưu |
| Gỡ ảnh, xóa sản phẩm Nháp | Chỉ đặt `assets.owner_id = NULL`, không xóa tệp. Job `assets.delete-orphans` dọn sau 24 giờ và giữ ảnh còn trong bản chụp đơn hàng hoặc yêu cầu báo giá |

**Dữ liệu liên quan** `products`, `categories`, `assets`, `lots`, `shops`, `delivery_options`.

## UC-10 — Xem danh sách, tìm kiếm, lọc sản phẩm

`GET /products` · `GET /products/suggestions`

Áp quyền công khai trước tìm, lọc và phân trang. Gợi ý tên sản phẩm. Trả trạng thái và số còn bán tại lúc đọc.

**Dữ liệu liên quan** `products`, `shops`, `categories`.

## UC-11 — Xem chi tiết sản phẩm

`GET /products/{id}`

Trả giá, ảnh và lô được liệt kê. Hành động mua dùng giỏ UC-30, đặt theo mẫu chuyển product_id cho UC-18.

**Dữ liệu liên quan** `products`, `shops`, `lots`.

## UC-12 — Quản lý phân loại

`GET /categories` công khai trả tất cả phân loại đang hiển thị cho bộ lọc UC-08, UC-10 và ô chọn phân loại ở UC-09.

`GET /admin/categories` · `POST /admin/categories` · `PATCH /admin/categories/{id}`

Tham số `id` sai định dạng UUID trả [`422 ERR-SYS-07`](../../design/api.md#1-quy-ước-chung).

Ba thao tác quản trị yêu cầu Trưởng BQL hoặc quyền Kiểm duyệt & Danh mục. Sai quyền trả ERR-UC12-03. Danh sách quản trị phân trang, gồm cả phân loại đã ẩn và số sản phẩm đang hiển thị (`productCount`).

Phân loại mới mặc định hiển thị. Khi thêm hoặc đổi tên, chỉ mục duy nhất trên `LOWER(name)` bảo đảm không trùng tên kể cả khi có hai yêu cầu đồng thời (ERR-UC12-01). Admin có thể đổi thứ tự, ẩn và hiện lại, không xóa. Khi ẩn, backend kiểm tra không còn sản phẩm `PUBLISHED` trong chính câu lệnh cập nhật, sau khi khóa dòng `categories`, nên sản phẩm đang được cho hiển thị cùng lúc (UC-09) cũng được tính; không dựa vào số đếm trên giao diện (ERR-UC12-02). Các liên kết lịch sử được giữ nguyên. Xem [hợp đồng API](../../design/api.md) mục 2.3.

**Dữ liệu liên quan** `categories`, `products`, `lots`, `rfqs`.

## UC-13 — Quản lý trạng thái hoạt động của gian hàng

`POST /seller/shop/status`

Kiểm checklist ngay lúc mở hoặc mở lại, gồm vị trí đã lưu và sản phẩm Hiển thị. Tạm ngừng chặn giao dịch mới theo BRD, vẫn cho xử lý đơn đang có.

**Dữ liệu liên quan** `shops`, `products`, `delivery_options`.
