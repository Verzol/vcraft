# Đặc tả API dùng chung vCraft

> Trạng thái: chính thức (đồng bộ 2026-11-26) — bổ sung đầy đủ các endpoint đọc, ghi, upload, webhook và quy ước dùng chung cho toàn bộ 9 module ([SRS README](../srs/README.md), [ERD](erd.md), [Từ điển dữ liệu chi tiết](data-dictionary.md), [Danh mục mã lỗi](error-codes.md)).

## 1. Quy ước chung

- **Nguồn sự thật cho Field & DTO:** Tên trường JSON (`camelCase`), kiểu dữ liệu, độ dài, tập Enum và quy tắc ẩn/hiện trường nhạy cảm tuân theo [data-dictionary.md](data-dictionary.md). Khi bất kỳ thành viên nào thêm/sửa trường hoặc payload API, bắt buộc cập nhật đồng thời `data-dictionary.md` và `api.md` (hoặc file OpenAPI khi có code) trong cùng PR.

- **Base URL:** `/api/v1` (mọi đường dẫn bên dưới là đường dẫn tương đối sau `/api/v1`).
- **Xác thực & Phiên:** Phiên lưu server-side (`sessions`, HttpOnly Cookie hoặc Bearer token) hỗ trợ thu hồi tức thì (UC-04, UC-05, UC-34). Các API công khai hỗ trợ đọc phiên tùy chọn (optional auth) để phục vụ xem trước gian hàng `Đang chuẩn bị` (UC-08, UC-26) và ẩn nút tự mua/tự gửi RFQ.
- **Phân quyền (RBAC):** Mọi API `/admin/*` đọc quyền hiện hành từ `accounts.admin_status` và `admin_grants` trên từng request (không tin JWT claim tĩnh). Mọi API `/seller/*` kiểm tra quyền bán và `shops.owner_id === current_user_id`.
- **Định dạng lỗi chuẩn (JSON)** (chi tiết toàn bộ 157 mã lỗi & HTTP status xem tại [error-codes.md](error-codes.md)):

```json
{
  "code": "ERR-UCxx-yy",
  "message": "Thông điệp hiển thị cho người dùng",
  "details": {}
}
```

- **Mã HTTP chuẩn:** `200` (OK), `201` (Created), `204` (No Content), `301` (redirect slug chuẩn hóa, chỉ áp dụng khi tài nguyên thuộc phạm vi xem), `401` (chưa đăng nhập / hết phiên `ERR-UC04-05`), `403` (thiếu quyền), `404` (không tìm thấy hoặc ngoài phạm vi công khai), `409` (xung đột phiên bản / trạng thái đã thay đổi / khóa đồng thời), `422` (dữ liệu không hợp lệ).
- **UUID trên đường dẫn quản trị (UC-02, UC-12, UC-34)** — Khi `id` sai định dạng UUID, API trả `422 ERR-SYS-07` với tên trường `id` trong `details.errors`. UUID hợp lệ nhưng không tìm thấy bản ghi vẫn theo quy định của từng endpoint.
- **Chống gửi lặp (Idempotency):** Các thao tác tạo đơn (`POST /checkout`, `POST /rfqs/{id}/accept`) và hoàn tiền bắt buộc truyền header `Idempotency-Key`.
- **Khóa lạc quan (Optimistic Locking):** Các thao tác sửa/duyệt có cạnh tranh (`certificates`, `articles`, `shops` trạng thái) truyền `version` hiện tại; lệch phiên bản trả `409`.
- **Phân trang:**
  - Danh sách quản trị/lọc: `?page=1&limit=20` trả `{ items, page, limit, total, totalPages }`.
  - Danh sách tải thêm (Sản phẩm UC-10, Thông báo UC-29): `?cursor=...&limit=12` (hoặc `20`) trả `{ items, nextCursor, hasMore }`.
- **Tệp & Ảnh (`assets`):**
  - Ảnh công khai (xưởng, sản phẩm, mốc QR, tin công khai) trả URL gốc + `thumbnailUrl`.
  - Ảnh/tệp nhạy cảm (minh chứng hồ sơ UC-01/02, ảnh & tệp của tin Nháp/Ẩn/Nội bộ UC-27/28) **không dùng URL công khai tĩnh**, bắt buộc truy cập qua `GET /assets/{id}/content` (kiểm tra phiên & quyền hoặc cấp signed URL ngắn hạn).

## 2. Danh sách endpoint theo nhóm chức năng

### 2.1 Hạ tầng Media dùng chung

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `POST` | `/assets/upload` | Buyer, Artisan, Admin | Upload ảnh (tự sinh thumbnail) hoặc tệp đính kèm, validate MIME/size thực tế ở backend. `ownerKind=APPLICATION` chỉ nhận JPG/PNG/WebP, sai trả `ERR-UC01-03`. Ảnh `PRODUCT` chỉ nhận JPG/PNG/WebP và không nhận `ownerId`, sai trả `ERR-UC09-02`. Ảnh `LOT_STEP` chỉ tải tạm bởi Artisan, theo mục 2.4 | Dùng chung |
| `GET` | `/assets/{id}/content` | Theo chủ thể | Tải ảnh/tệp có kiểm tra phiên & phạm vi (minh chứng hồ sơ, ảnh mẫu RFQ, tệp tin nội bộ/nháp/ẩn) | UC-01, 02, 18, 19, 21, 27, 28 |

### 2.2 Nhóm `01-account` (UC-01 → UC-05)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `POST` | `/auth/register` | Guest | Đăng ký tài khoản mua hàng, tự đăng nhập và gộp giỏ Guest | UC-03 |
| `POST` | `/auth/login` | Guest | Đăng nhập (kiểm tra khóa 5 lần sai/15p), tạo phiên, gộp giỏ Guest; trả hồ sơ giống `GET /me` | UC-04 |
| `POST` | `/auth/google` | Guest | Đăng nhập bằng Google OAuth (mức Should) | UC-04 |
| `POST` | `/auth/logout` | Đã đăng nhập | Đăng xuất, thu hồi phiên hiện tại | UC-04 |
| `GET` | `/me` | Đã đăng nhập | Lấy hồ sơ hiện tại, vai trò, trạng thái hồ sơ bán hàng (`sellerApplicationStatus`: lần gửi gần nhất, bỏ qua `DRAFT`, `null` nếu chưa gửi), `hasSellerDraft` (có bản nháp chưa gửi, dùng cho tên mục ở đầu trang UC-01 BR-7) và nhóm quyền Admin | UC-01, 04, 05 |
| `PATCH` | `/me` | Đã đăng nhập | Cập nhật họ tên, số điện thoại | UC-05 |
| `POST` | `/me/password` | Đã đăng nhập | Đổi mật khẩu và thu hồi mọi phiên khác | UC-05 |
| `GET` | `/me/seller-applications` | Buyer, Artisan | Trả `{ account: { fullName, email, phone }, application }`. `application` là hồ sơ duy nhất của tài khoản (kể cả `DRAFT`) kèm `proofs[]`, `photos[]`; `null` nếu chưa có. `decisionReason` chỉ trả khi `NEEDS_REVISION` hoặc `REJECTED` | UC-01 |
| `PUT` | `/me/seller-applications/draft` | Buyer | Lưu bản nháp (Alt-06): body như `POST`, mọi trường tùy chọn, không kiểm tra bắt buộc, không đổi trạng thái, không thông báo. Chỉ khi hồ sơ `DRAFT` hoặc `NEEDS_REVISION`; còn lại `ERR-UC01-01` | UC-01 |
| `POST` | `/me/seller-applications` | Buyer | Nộp mới hoặc nộp lại. Body: `shopName`, `proposedAddress`, `privatePhone`, `startedYear?`, `intro?`, `proofAssetIds[]` (1–5), `photoAssetIds[]` (0–10). Ảnh tải trước bằng `POST /assets/upload` với `ownerKind=APPLICATION` (`purpose` `PROOF` hoặc `GALLERY`). Chuyển sang `PENDING`; nộp lại sau `NEEDS_REVISION` tăng `revision`, phát `NT-UC01-01`/`02`. Lỗi: `ERR-UC01-01`..`04` (`ERR-UC01-04` trả `details.fields`) | UC-01 |
| `GET` | `/admin/applications` | Admin (`MODERATION_CATALOG`) | Query `status` (`PENDING` mặc định, `NEEDS_REVISION`, `APPROVED`, `REJECTED`), `page`, `limit` (≤ 50). `PENDING` sắp `submitted_at` sớm nhất trước; trạng thái khác sắp `decided_at` mới nhất trước. Trả `items[]` (kèm `revision`, `isResubmission`), `counts` theo trạng thái, `total`, `totalPages` | UC-02 |
| `GET` | `/admin/applications/{id}` | Admin (`MODERATION_CATALOG`) | Chi tiết hồ sơ: người nộp, `proofs[]` (ảnh riêng tư), `photos[]`, `shop` (khi đã duyệt), `history[]` từ `application_events` (`action`, `revision`, `reason`, `actor`, `occurredAt`). Hồ sơ `DRAFT` hoặc không tồn tại trả 404 | UC-02 |
| `POST` | `/admin/applications/{id}/decisions` | Admin (`MODERATION_CATALOG`) | Body `decision` (`APPROVE` \| `REQUEST_REVISION` \| `REJECT`), `reason` (10–500 ký tự sau khi bỏ khoảng trắng, bắt buộc trừ `APPROVE`, sai trả `ERR-UC02-01`). Chỉ áp dụng khi hồ sơ còn `PENDING`, nếu không trả `ERR-UC02-02` (409). Duyệt: tài khoản thành Artisan, tạo `shops` `PREPARING` điền sẵn tên, slug, địa chỉ, năm, giới thiệu trong cùng giao dịch; sau đó sao chép ảnh xưởng sang gian hàng. Ghi `application_events`, phát `NT-UC02-01`/`02`/`03`. Trả chi tiết như `GET` | UC-02 |
| `GET` | `/admin/shop-changes` | Admin (`MODERATION_CATALOG`) | Query `status` (`PENDING` mặc định, `APPROVED`, `REJECTED`). `PENDING` sắp `created_at` sớm nhất trước, trạng thái khác theo `decided_at` mới nhất. Trả `items[]` (`kinds`: `NAME` \| `ADDRESS`, `shop`, `owner`, `createdAt`, `decidedAt`) và `counts` theo trạng thái | UC-02 |
| `GET` | `/admin/shop-changes/{id}` | Admin (`MODERATION_CATALOG`) | `current` và `proposed` (`name`, `address`, `latitude`, `longitude`; trường không đổi là `null` trong `proposed`), `reason`, `reviewer`, `history[]` các yêu cầu trước của cùng xưởng | UC-02 |
| `POST` | `/admin/shop-changes/{id}/decisions` | Admin (`MODERATION_CATALOG`) | Body `decision` (`APPROVE` \| `REJECT`), `reason` (10–500 ký tự, bắt buộc khi `REJECT`, sai trả `ERR-UC02-01`). Duyệt cập nhật tên, địa chỉ và tọa độ ghim của xưởng trong một transaction (`slug` giữ nguyên); yêu cầu không còn `PENDING` trả `ERR-UC02-02`. Phát `NT-UC02-04`/`05` cho chủ xưởng | UC-02 |
| `GET` | `/admin/certificates` | Admin (`MODERATION_CATALOG`) | Query `verification` (`SELF_PROVIDED` mặc định, `VERIFIED`). Trả `items[]` (`title`, `version`, `shop`, `images[]`, `verifier`, `verifiedAt`, `updatedAt`) và `counts` | UC-02 |
| `POST` | `/admin/certificates/{id}/verify` | Admin (`MODERATION_CATALOG`) | Body `version` Admin đang xem. Chỉ gắn `VERIFIED` khi `version` còn khớp và chứng nhận còn `SELF_PROVIDED`, không thì trả `ERR-UC02-02` (AC-12). Không phát thông báo | UC-02 |

### 2.3 Nhóm `02-showcase` (UC-06 → UC-13)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/home/categories` | Public | Khối 1 trang chủ: phân loại đang hiển thị (tải độc lập theo UC-06 BR-3) | UC-06 |
| `GET` | `/home/new-shops` | Public | Khối 2 trang chủ: xưởng mới mở (xếp theo `first_opened_at DESC`) | UC-06 |
| `GET` | `/home/latest-products` | Public | Khối 3 trang chủ: sản phẩm mới nhất (`created_at DESC`) | UC-06 |
| `GET` | `/home/public-news` | Public | Khối 4 trang chủ: tin tức công khai mới nhất | UC-06 |
| `GET` | `/categories` | Public | Danh sách phân loại đang hiển thị | UC-12 |
| `GET` | `/admin/categories` | Admin (`MODERATION_CATALOG`) | Danh sách quản trị phân loại kèm số sản phẩm đang hiển thị | UC-12 |
| `POST` | `/admin/categories` | Admin (`MODERATION_CATALOG`) | Tạo phân loại mới (unique tên không phân biệt hoa thường) | UC-12 |
| `PATCH` | `/admin/categories/{id}` | Admin (`MODERATION_CATALOG`) | Sửa tên, thứ tự hoặc Ẩn/Hiện lại phân loại | UC-12 |
| `GET` | `/seller/shop` | Artisan | Lấy thông tin gian hàng, ảnh (`avatar`, `photos[]`), `certificates[]` (kèm `images[]`, `verification`, `version`), đủ 3 `deliveryOptions[]` (chưa có dòng thì trả `enabled: false`), `hasListedReadyProducts` (gợi ý BR-6), `pendingChange` (yêu cầu đổi `PENDING` hoặc `null`), `lastRejectedChange` (`{ id, proposedName, proposedAddress, proposedLatitude, proposedLongitude, reason, decidedAt }` hoặc `null`, xem UC-07 Alt-08). Tài khoản không có gian hàng trả `ERR-UC07-05` | UC-07 |
| `PATCH` | `/seller/shop` | Artisan | Body (bỏ trường nào thì giữ nguyên trường đó; gửi danh sách thì thay cả danh sách): `story?`, `startedYear?`, `publicPhones[]?` (0–3), `avatarAssetId?` (`null` gỡ ảnh), `photoAssetIds[]?` (0–10), `certificates[]?` (`{ id?, title, assetIds[1–3] }`, tối đa 5; thiếu `id` là thêm mới, không gửi là xóa), `deliveryOptions[]?` (`{ method, enabled, fee? }`, `fee` chỉ cho `SHOP_DELIVERY`). Ảnh tải trước bằng `POST /assets/upload`: `ownerKind=SHOP` (`purpose` `AVATAR` hoặc `GALLERY`), `ownerKind=CERTIFICATE` (`purpose=GALLERY`). Một giao dịch: lỗi thì không lưu gì. Sửa tên hoặc thay ảnh chứng nhận thì về `SELF_PROVIDED` và tăng `version` (BR-9). Upsert 3 dòng `delivery_options`. Lỗi: `ERR-UC07-01` (`details.fields`), `02`, `04`, `05`. Trả như `GET` | UC-07 |
| `POST` | `/seller/shop/change-requests` | Artisan | Body `proposedName?`, `proposedAddress?`, `proposedLatitude?`, `proposedLongitude?` (tọa độ bắt buộc khi đổi địa chỉ, UC-25 Alt-11). Tạo `shop_changes` `PENDING` và phát `NT-UC07-01` (`target_type=SHOP`, `target_id` = id yêu cầu đổi, mở chi tiết ở UC-02 Alt-05) trong cùng giao dịch; tên, địa chỉ và ghim công khai giữ nguyên tới khi UC-02 duyệt. Không đổi gì so với hiện tại trả `ERR-UC07-01` (`unchanged`); đang có yêu cầu `PENDING` trả `ERR-UC07-03` (409). Trả như `GET` | UC-07 |
| `POST` | `/seller/shop/change-requests/{id}/acknowledge` | Artisan | Ghi `acknowledged_at` để ẩn thông báo yêu cầu đổi bị từ chối trên mọi thiết bị (Alt-08). Gọi lại không lỗi. Yêu cầu không thuộc gian hàng của mình hoặc không ở `REJECTED` trả `ERR-UC07-05`. Trả như `GET` | UC-07 |
| `GET` | `/seller/shop/checklist` | Artisan | Kiểm tra 7 tiêu chí đủ điều kiện mở / mở lại gian hàng | UC-13 |
| `POST` | `/seller/shop/status` | Artisan | Mở gian hàng (`PREPARING → ACTIVE`, ghi `first_opened_at`), Tạm ngừng hoặc Mở lại | UC-13 |
| `GET` | `/shops` | Public | Khám phá xưởng `ACTIVE`, `PAUSED`. Query `q?` (≤ 100 ký tự, không phân biệt hoa thường và dấu), `categoryId?` (UUID), `visiting?` (`true` chỉ lấy xưởng đang đón khách), `page` (mặc định 1), `limit` (mặc định 12, ≤ 50). Sắp `first_opened_at` mới nhất trước. Trả `{ items, page, limit, total, totalPages }`; mỗi `items[]`: `id`, `slug`, `name`, `status`, `summary` (phần đầu câu chuyện, ≤ 160 ký tự, hoặc `null`), `cover` (ảnh xưởng đầu tiên, không có thì ảnh đại diện; `{ id, url, thumbnailUrl }` hoặc `null`), `isVisitingOpen`. Lỗi: `ERR-UC08-02`, tham số sai `ERR-SYS-07` | UC-08 |
| `GET` | `/shops/{slugOrId}` | Public / Owner, Admin | Chi tiết gian hàng (chủ xưởng và Admin xem trước được khi `PREPARING`). Trả `id`, `slug`, `name`, `address`, `status`, `startedYear`, `story`, `publicPhones[]`, `avatar`, `photos[]`, `certificates[]` (`id`, `title`, `verification`, `images[]`), `deliveryOptions[]` (chỉ phương thức đang bật: `method`, `fee`), `isVisitingOpen`, `isOwner`, `categories[]` (`id`, `name`). Ảnh có dạng `{ id, url, thumbnailUrl }`. Lỗi: `ERR-UC08-01` | UC-08 |
| `GET` | `/shops/{slugOrId}/products` | Public / Owner, Admin | Sản phẩm `PUBLISHED` của gian hàng, mới nhất trước. Query `page` (mặc định 1), `limit` (mặc định 12, ≤ 50). Trả `{ items, page, limit, total, totalPages }`; mỗi `items[]`: `id`, `slug`, `name`, `kind`, `price`, `availableQty`, `image` (`{ id, url, thumbnailUrl }` hoặc `null`). Quyền xem và lỗi như `GET /shops/{slugOrId}` | UC-08 |
| `GET` | `/seller/products` | Artisan | Danh sách sản phẩm của xưởng, mới tạo trước. Query `q?` (≤ 100 ký tự, không phân biệt hoa thường và dấu), `visibility?` (`DRAFT`, `PUBLISHED`, `HIDDEN`), `page` (mặc định 1), `limit` (mặc định 20, ≤ 50). Trả `{ items, page, limit, total, totalPages, shopStatus }`; mỗi `items[]`: `id`, `slug`, `name`, `kind`, `price`, `availableQty`, `visibility`, `category` (`{ id, name }` hoặc `null`), `image` (`{ id, url, thumbnailUrl }` hoặc `null`) | UC-09 |
| `GET` | `/seller/products/{id}` | Artisan | Chi tiết sản phẩm để chỉnh sửa (bảng Quản lý sản phẩm bên dưới) | UC-09 |
| `POST` | `/seller/products` | Artisan | Tạo sản phẩm Nháp (mặc định, `categoryId` tùy chọn) hoặc Hiển thị. `201`, trả như `GET` chi tiết | UC-09 |
| `PATCH` | `/seller/products/{id}` | Artisan | Sửa sản phẩm, đổi loại, tồn kho, chuyển trạng thái `DRAFT → PUBLISHED ↔ HIDDEN`. Trả như `GET` chi tiết | UC-09 |
| `DELETE` | `/seller/products/{id}` | Artisan | Xóa sản phẩm Nháp chưa từng Hiển thị và chưa có lô (`204`); còn lại trả `ERR-UC09-04` | UC-09 |
| `GET` | `/products` | Public | Danh sách, tìm kiếm không dấu, lọc đa tiêu chí, load-more 12 SP | UC-10 |
| `GET` | `/products/suggest` | Public | Gợi ý tự động tên sản phẩm (tối đa 8 gợi ý) | UC-10 |
| `GET` | `/products/{slugOrId}` | Public / Owner | Chi tiết sản phẩm kèm gallery và danh sách lô công khai | UC-11 |

**Quản lý sản phẩm (UC-09).** Áp dụng cho `/seller/products`.

| Part | Content |
|---|---|
| Body của `POST`, `PATCH` | `name`, `kind` (bắt buộc khi `POST`), `categoryId?`, `description?`, `price?`, `availableQty?`, `weightGram?`, `lengthCm?`, `widthCm?`, `heightCm?`, `imageAssetIds[]?` (0–10, theo thứ tự hiển thị), `visibility?`. `PATCH`: bỏ trường nào thì giữ nguyên trường đó, gửi `null` để xóa giá trị, gửi `imageAssetIds` thì thay cả danh sách |
| `expectedAvailableQty` | Chỉ ở `PATCH`. Bắt buộc khi gửi `availableQty` cho sản phẩm đang là `READY`: số lượng lúc mở form. Khác tồn hiện tại trả `409 ERR-SYS-09` với `details.availableQty` là số mới |
| `kind = CUSTOM_ONLY` | Bỏ qua và xóa `price`, `availableQty`, cân nặng, kích thước (BR-11) |
| Ảnh | Tải trước bằng `POST /assets/upload` với `ownerKind=PRODUCT`, `purpose=GALLERY` |
| Response chi tiết | `id`, `slug`, `name`, `kind`, `categoryId`, `category` (`{ id, name, status }` hoặc `null`), `description`, `price`, `availableQty`, `weightGram`, `lengthCm`, `widthCm`, `heightCm`, `visibility`, `everPublished`, `images[]`, `shopStatus`, `createdAt` |
| Lỗi | `ERR-UC09-01` (`details.fields`), `02`, `03` (`details.missing[]`: `category`, `description`, `images`, `price`, `availableQty`, `weightGram`, `dimensions`), `04`, `05`, `07`, `08`, `ERR-SYS-09`. Một giao dịch: lỗi thì không lưu gì |

**Phân loại (UC-12).** Cả hai danh sách xếp tăng dần theo `sortOrder`, rồi `name` và `id` khi trùng thứ tự.

- `GET /categories`: mảng phân loại `PUBLISHED` gồm `id`, `name`, `status`, `sortOrder`. Dùng cho bộ lọc và ô chọn phân loại; không trả số sản phẩm.
- `GET /admin/categories`: phân trang theo mục 1 (`page` từ 1, `limit` từ 1 đến 50, mặc định 20), gồm cả `HIDDEN`. Mỗi phần tử có thêm `productCount`, chỉ đếm sản phẩm `PUBLISHED` thuộc phân loại đó.
- `POST /admin/categories` nhận `{ name }`, tạo ở trạng thái `PUBLISHED` với `sortOrder` bằng 0. `PATCH /admin/categories/{id}` nhận ít nhất một trong `name`, `sortOrder` (số nguyên 32 bit), `status` (`PUBLISHED` hoặc `HIDDEN`). Hai thao tác trả phân loại đã lưu, không kèm `productCount`.
- Tên sau khi bỏ khoảng trắng hai đầu phải dài 1–100 ký tự và không trùng, không phân biệt hoa thường, kể cả với phân loại ẩn (`422 ERR-UC12-01`). Không thể ẩn nếu còn sản phẩm hiển thị (`409 ERR-UC12-02`). Người đã đăng nhập nhưng không có quyền quản lý phân loại nhận `403 ERR-UC12-03`.

### 2.4 Nhóm `03-traceability` (UC-14 → UC-17)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/seller/lots` | Artisan | Danh sách lô sản xuất của xưởng (lọc theo nguồn SP/đơn DR, trạng thái) | UC-14 |
| `GET` | `/seller/lots/{id}` | Artisan | Chi tiết lô, các mốc nhật ký và ghi chú đính chính | UC-14 |
| `POST` | `/seller/lots` | Artisan | Tạo lô sản xuất (đơn DR bắt buộc `Đang sản xuất`), tự sinh `code` và `qr_token` | UC-14 |
| `PATCH` | `/seller/lots/{id}` | Artisan | Sửa thông tin lô (khi còn `Đang thực hiện`), bật/tắt `list_on_product` | UC-14 |
| `POST` | `/seller/lots/{id}/state` | Artisan | Chuyển trạng thái `IN_PROGRESS ↔ COMPLETED → SHIPPED` (row-lock `lots`) | UC-14 |
| `POST` | `/seller/lots/{id}/steps` | Artisan | Thêm mốc nhật ký sản xuất kèm 1–10 ảnh | UC-15 |
| `PATCH` | `/seller/lots/{id}/steps/{stepId}` | Artisan | Sửa mốc (đánh dấu `is_edited = true` nếu `ever_completed = true`) | UC-15 |
| `DELETE` | `/seller/lots/{id}/steps/{stepId}` | Artisan | Xóa mốc (khi lô đang `IN_PROGRESS`) | UC-15 |
| `POST` | `/seller/lots/{id}/corrections` | Artisan | Thêm ghi chú đính chính bất biến ở mức lô | UC-15 |
| `GET` | `/seller/lots/{id}/qr` | Artisan | Xem mã QR; chỉ tải PNG hoặc in 1–1000 tem khi lô `COMPLETED` hoặc `SHIPPED` | UC-16 |
| `GET` | `/trace/{qrToken}` | Public | Trang truy xuất nguồn gốc công khai (DTO riêng chống lộ Buyer/đơn DR) | UC-17 |

#### UC-14 — Rules

Mọi thao tác dùng xưởng của Artisan trong phiên. Không nhận `shopId` từ client. Chi tiết trường và giới hạn theo [từ điển dữ liệu](data-dictionary.md#bảng-lots); điều kiện và lỗi theo [UC-14](../brd/03-traceability/usecase.md#uc-14--quản-lý-lô-sản-xuất-tự-sinh-qr).

| Action | Request | Response |
|---|---|---|
| Danh sách | `page` từ 1, `limit` 1–50 (mặc định 20), `state?` (LotState), `source?` (`PRODUCT` hoặc `CUSTOM_ORDER`), `productId?` hoặc `orderId?` (UUID, không kết hợp hai nguồn) | Phân trang theo mục 1, `createdAt DESC, id DESC`. Với `includeSources=true`, thêm `sources` để chọn nguồn khi tạo lô |
| Tạo lô | `name`, `quantity`, `startDate`, `description?` và đúng một trong hai: `productId` hoặc `orderId` kèm `categoryId` | `201`, cùng DTO với chi tiết lô. Không nhận mã, token hoặc trạng thái do client đặt |
| Chi tiết | `id` của lô | `200`, thông tin lô, nhật ký, đính chính và QR xem trước |
| Sửa lô | Ít nhất một trong `name`, `quantity`, `startDate`, `description`, `categoryId` (đơn đặt riêng), `listOnProduct` (sản phẩm). Chỉ khi `IN_PROGRESS` | `200`, bản tóm tắt kèm `description` và `listOnProduct`; không đổi nguồn hoặc QR |
| Chuyển trạng thái | `{ state }` là trạng thái đích, theo sơ đồ ở bảng trên | `200`, `{ id, state, everCompleted, reopenedAt }` |

- `ERR-UC14-01` (422): `details.errors` là danh sách tên trường sai. Phân loại lô đặt riêng lấy từ `GET /categories`; chỉ kiểm trạng thái hiển thị khi chọn mới hoặc đổi phân loại.
- `ERR-UC14-06` (500): lưu lô thành công nhưng chưa mã hóa được QR. `details.lot` chứa chi tiết lô, `qrUrl` không đổi và `qrDataUrl: null`. Sinh lại bằng `GET /seller/lots/{id}`, **không** gửi lại `POST`. Tải và in tem thuộc UC-16.
- `ERR-UC14-09` (422): `POST /seller/lots` không tạo lô khi sản phẩm chưa có phân loại. Với `sources.products[].category` bằng `null`, form báo lỗi ngay và không gửi. Phân loại đã bị Ẩn vẫn được kế thừa.

#### UC-15 — Nhật ký sản xuất và đính chính

[Quy tắc UC-15](../brd/03-traceability/usecase.md#uc-15--ghi-nhật-ký-sản-xuất-ghi-chú-đính-chính). Các thao tác dưới đây dùng tiền tố `/seller/lots/{id}`. Lấy xưởng từ phiên, kiểm tra mốc thuộc đúng lô. Khóa hàng lô như UC-14 trước khi kiểm tra trạng thái và ghi.

| Action | Request | Response |
|---|---|---|
| `POST /steps` | `stepDate` (YYYY-MM-DD), `title`, `body`, `imageIds` | `201 { id }` của mốc |
| `PATCH /steps/{stepId}` | Ít nhất một trường như khi tạo. Bỏ qua trường không gửi. Nếu có `imageIds` thì gửi toàn bộ danh sách cần giữ theo thứ tự mới | `200 { id }` của mốc |
| `DELETE /steps/{stepId}` | Không có body | `204`, gỡ liên kết ảnh khi xóa mốc |
| `POST /corrections` | Chỉ `body` (1–1.000 ký tự sau khi cắt khoảng trắng hai đầu) | `201 { id }` của ghi chú ở mức lô, không sửa hoặc xóa |

- Ảnh: mỗi lần `POST /assets/upload` gửi một `file` JPG/PNG/WebP tối đa 10 MB, `ownerKind=LOT_STEP`, `purpose=GALLERY`, **không gửi** `ownerId`. Backend sinh ảnh thu nhỏ WebP tối đa 640 px chiều rộng. `imageIds` gồm 1–10 UUID khác nhau của ảnh do chính Artisan tải lên, chưa gắn hoặc thuộc mốc đang sửa.
- Chỉ ghi mốc ở `IN_PROGRESS`. Ngày mốc từ ngày bắt đầu lô đến hôm nay (giờ Việt Nam). `title` dài 1–100, `body` dài 1–1.000 ký tự sau khi cắt khoảng trắng hai đầu. Backend đặt `isEdited` theo `everCompleted` khi thêm hoặc sửa. Chỉ ghi đính chính ở `SHIPPED`; không nhận `stepId`.
- Sau khi ghi, lấy lại `GET /seller/lots/{id}` để hiển thị theo [DTO chủ xưởng](data-dictionary.md#bảng-lots). Thời điểm ghi do hệ thống cấp. Mốc xếp theo `stepDate, createdAt, id` tăng dần, ghi chú theo `createdAt, id` tăng dần.
- [Lỗi UC-15](error-codes.md): `422` cho trường sai (`ERR-UC15-01`, `details.errors` liệt kê tên trường), thiếu ảnh (`02`), ảnh không hợp lệ (`03`); `409` cho mốc đã khóa (`04` hoặc `08`) hoặc đính chính trước khi xuất xưởng (`07`); `403` ngoài quyền (`06`); `500` khi không lưu được (`05`). Frontend hiển thị `ERR-UC15-03` khi lớp tải ảnh từ chối tệp quá lớn (`ERR-SYS-08` hoặc HTTP 413).

#### UC-16 — Rules

[`GET /seller/lots/{id}/qr`](../srs/03-traceability/01-architecture.md#uc-16--xem-tải-in-qr) dùng `id` (UUID) và xưởng trong phiên, không nhận `shopId`. Điều kiện theo [UC-16](../brd/03-traceability/usecase.md#uc-16--xem-tải-in-qr).

| Action | Request (query) | Response (200, JSON) |
|---|---|---|
| Xem | `action=view` (mặc định) | Mã QR và thông tin lô ở mọi trạng thái |
| Tải PNG | `action=download` | Cùng dữ liệu sau khi kiểm lại trạng thái; lưu ảnh từ `qrDataUrl` |
| In | `action=print&count=200` | Cùng dữ liệu và `count` (số nguyên 1–1000, bắt buộc khi in). Trình duyệt lặp một mẫu theo số tem |

| Field | Format | Rules |
|---|---|---|
| `qrUrl`, `qrDataUrl` | URL, PNG dạng `data:image/png;base64,…` | Mã hóa `{PUBLIC_WEB_URL}/trace/{qrToken}` theo token đã lưu. Không tạo token mới khi in lại |
| `code`, `quantity`, `state` | Chuỗi, số nguyên, LotState | Mã lô, số lượng mặc định trên hộp thoại in và trạng thái hiện tại. Nếu số lượng vượt 1000, chọn số tem hợp lệ cho mỗi lần in |
| `productName`, `orderCode` | Chuỗi hoặc `null` | Một trong hai có giá trị, theo nguồn lô. Không trả thông tin người mua |
| `shopName`, `shopStatus` | Chuỗi, ShopStatus | Tên xưởng trên bản in. Chỉ `PREPARING` hiện cảnh báo Alt-04, không chặn tải/in |
| `canExport` | Boolean | `true` khi `COMPLETED` hoặc `SHIPPED`. Chi tiết lô UC-14 cũng trả `canExport` và `shopStatus` để dùng ngay với ảnh xem trước |

Lỗi theo [bảng mã](error-codes.md#33-nhóm-03-traceability-uc-14--uc-17): `ERR-UC16-04` (403) nếu không có quyền bán hoặc không tìm được lô trong xưởng; `ERR-UC16-01` (409) khi tải/in lô đang thực hiện; `ERR-UC16-02` (422, `details.errors: ["count"]`) nếu thiếu/sai số tem khi in hoặc truyền `count` ngoài thao tác in; `ERR-UC16-03` (500) nếu mã hóa ảnh thất bại. UUID, `action` hoặc trường truy vấn không hợp lệ trả `ERR-SYS-07` (422).

#### UC-17 — Truy xuất nguồn gốc

`GET /trace/{qrToken}` công khai, không cần phiên, không có query hay body. Tra đúng token trên [mã QR của lô](../brd/03-traceability/usecase.md#uc-17--xem-nguồn-gốc-qua-qr), không tra theo mã lô. Trang mua hàng dùng cùng đường dẫn, không có tiền tố `/api/v1`.

| HTTP | Response                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200  | [DTO công khai](data-dictionary.md#bảng-lots) gồm `code`, `state`, `startDate`, `quantity`, `reopenedAt`, `source`, `shop`, `steps[]`, `corrections[]`. Không dùng DTO chủ xưởng |
| 404  | `ERR-UC17-01` nếu token không khớp; `ERR-UC17-02` nếu gian hàng còn `PREPARING`. Chỉ trả `code`, `message`, không trả dữ liệu lô                                                 |
| 500  | `ERR-UC17-03` nếu không đọc được dữ liệu. Khi tải lỗi, trang cho thử lại cùng URL                                                                                                |

Gian hàng `ACTIVE` hoặc `PAUSED` vẫn có link `/shops/{slug}`. Chỉ tạo link `/products/{slug}` khi sản phẩm `PUBLISHED` ([UC-09 BR-2](../brd/02-showcase/usecase.md#uc-09--quản-lý-sản-phẩm)). `listOnProduct` chỉ chi phối danh sách ở UC-11, không chặn truy xuất.

### 2.5 Nhóm `04-quotation` (UC-18 → UC-24)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/rfqs/eligible-shops` | Buyer | Xem trước xưởng nhận theo sản phẩm, gian hàng hoặc phân loại; loại xưởng của Buyer | UC-18 |
| `POST` | `/rfqs` | Buyer | Tạo nháp hoặc gửi RFQ | UC-18 |
| `PATCH` | `/rfqs/{id}` | Buyer | Sửa bản nháp RFQ hoặc gửi bản nháp | UC-18 |
| `DELETE` | `/rfqs/{id}` | Buyer | Xóa bản nháp RFQ | UC-18 |
| `POST` | `/rfqs/{id}/extend` | Buyer | Gia hạn nhận báo giá (tối đa 1 lần) | UC-18 |
| `POST` | `/rfqs/{id}/clone` | Buyer | Nhân bản nháp từ RFQ đã đóng/hủy | UC-18 |
| `POST` | `/rfqs/{id}/cancel` | Buyer | Hủy RFQ trước khi chấp nhận (khóa `rfqs`, đóng báo giá) | UC-23 |
| `GET` | `/rfqs` | Buyer | Danh sách RFQ của Buyer | UC-21 |
| `GET` | `/rfqs/{id}` | Buyer | Chi tiết RFQ, bảng so sánh báo giá và lịch sử `rfq_events` | UC-20, 21 |
| `POST` | `/rfqs/{id}/accept` | Buyer | Chấp nhận báo giá, tạo đơn DR; chỉ có hạn và link thanh toán khi cọc > 0% | UC-20 |
| `POST` | `/quotes/{id}/request-update` | Buyer | Gửi Yêu cầu cập nhật giá cho báo giá hết hiệu lực (hạn 3 ngày) | UC-20 |
| `GET` | `/seller/invitations` | Artisan | Danh sách lời mời RFQ của xưởng | UC-21 |
| `GET` | `/seller/invitations/{id}` | Artisan | Chi tiết lời mời (che PII Buyer trước khi chốt) và các phiên bản báo giá của xưởng | UC-19, 21 |
| `POST` | `/seller/invitations/{id}/quotes` | Artisan | Gửi mới hoặc cập nhật phiên bản báo giá (xưởng tự đặt `deposit_deadline_days` 1–14 ngày khi cọc > 0%) | UC-19 |
| `POST` | `/seller/invitations/{id}/decline` | Artisan | Từ chối nhận RFQ kèm lý do | UC-19 |
| `POST` | `/seller/invitations/{id}/decline-update` | Artisan | Từ chối Yêu cầu cập nhật giá của Buyer | UC-19 |
| `GET` | `/custom-orders` | Buyer, Artisan | Danh sách đơn đặt riêng theo vai trò (`?role=buyer\|seller`) | UC-21 |
| `GET` | `/custom-orders/{id}` | Buyer, Artisan | Chi tiết đơn đặt riêng, thanh toán cọc và lịch sử | UC-21 |
| `POST` | `/custom-orders/{id}/deposit-retry` | Buyer | Tạo lại giao dịch cọc ZaloPay trong hạn `deposit_due_at` | UC-20 |
| `GET` | `/custom-orders/{id}/deposit-status` | Buyer | Tra kết quả đặt cọc với cổng rồi trả chi tiết đơn, dùng khi quay về từ cổng | UC-20 |
| `POST` | `/custom-orders/{id}/transitions` | Artisan, Buyer | Chuyển trạng thái sản xuất/giao hàng/xác nhận nhận hàng | UC-22 |
| `POST` | `/custom-orders/{id}/collect-balance` | Artisan | Xác nhận đã thu phần tiền còn lại (hợp lệ cả sau khi Hoàn tất) | UC-22 |
| `GET` | `/custom-orders/{id}/lots` | Người đặt (Buyer hoặc Artisan) | Xem danh sách lô và nhật ký sản xuất của đơn đặt riêng của mình | UC-24 |

#### 2.5.1 RFQ (UC-18, UC-23)

Giới hạn trường, giá trị enum và phạm vi đọc theo [từ điển dữ liệu](data-dictionary.md#34-nhóm-04-quotation-yêu-cầu-báo-giá-lời-mời-báo-giá).

| Action | Request | Response |
|---|---|---|
| Xem trước xưởng | `GET /rfqs/eligible-shops` với `sampleProductId`, `targetShopId` hoặc `categoryId` theo nguồn | `{ shops: [{ id, name }], fallbackRequired, sampleProductSnapshot? }` |
| Tải từng ảnh mẫu | `POST /assets/upload` multipart: `file`, `ownerKind=RFQ`, `purpose=SAMPLE`, không truyền `ownerId` | Dùng `id` trong `sampleAssetIds`; đọc ảnh riêng tư qua `url`, `thumbnailUrl` có kiểm quyền |
| Lưu nháp hoặc gửi | `POST /rfqs` hoặc `PATCH /rfqs/{id}` với nội dung bên dưới | `201` (POST) hoặc `200` (PATCH), `{ id, code, status }` |
| Xóa nháp | `DELETE /rfqs/{id}` | `204`, không có body |
| Gia hạn, nhân bản, hủy | `POST` tương ứng `/extend` với `{ deadline }`, `/clone` với `{}`, `/cancel` với `{ cancelReason? }` trên RFQ | `201 { id, code, status }` của yêu cầu sau thao tác; nhân bản trả nháp mới |

- Body: `{ status?, source?, targetShopId?, sampleProductId?, categoryId?, specifications?, quantity?, unit?, desiredDate?, deliveryMethod?, recipientSnapshot?, deadline?, sampleAssetIds?, confirmBroadcast? }`. Cần `source` khi tạo. Chọn `DRAFT` để lưu một phần, `SENT` để kiểm tra đủ trường và gửi. PATCH giữ các trường không truyền của nháp cùng nguồn. Không sửa nội dung sau khi gửi.
- Khi `deliveryMethod=SHOP_DELIVERY`, `recipientSnapshot` nhận `{ provinceCode, wardCode, addressDetail, phone }`. Chọn mã theo `GET /address-units` của checkout; phường/xã phải thuộc tỉnh đã chọn, địa chỉ chi tiết 1–150 ký tự, số điện thoại di động Việt Nam 10 chữ số. Backend lấy tên khu vực từ danh mục và họ tên từ tài khoản Buyer. Nháp được lưu thiếu trường; khi gửi, thiếu/sai trả `422 ERR-UC18-01` với `details.errors`. `PICKUP` không lưu địa chỉ giao.
- `FROM_PRODUCT` dùng `sampleProductId`; `DIRECT_SHOP` dùng `targetShopId`; `BROADCAST_CATEGORY` dùng `categoryId`. Khi `fallbackRequired=true`, chỉ gửi cho toàn bộ xưởng đủ điều kiện nếu Buyer xác nhận `confirmBroadcast=true`. Máy chủ xác định lại nơi nhận, không nhận danh sách xưởng từ client. Hết xưởng khi gửi chung: `409 ERR-UC18-05`, `details.draftId` trỏ đến nháp được giữ lại.
- Ngày nhập `desiredDate`, `deadline`, `validUntil` dùng `YYYY-MM-DD`. Hai hạn tính đến hết 23:59 giờ Việt Nam, trả về mốc ISO-8601 UTC. Hạn trả lời cập nhật giá và hạn cọc là mốc tính từ thời điểm phát sinh, không làm tròn đến cuối ngày.

#### 2.5.2 Quote (UC-19, UC-20)

| Action | Request | Check |
|---|---|---|
| Gửi hoặc cập nhật báo giá | `POST /seller/invitations/{id}/quotes` với `{ revision?, unitPrice, shippingFee, leadTime, depositPercent, depositDeadlineDays?, validUntil, terms? }` | Lần đầu bỏ `revision`; khi cập nhật gửi phiên bản đang xem. Máy chủ sinh phiên bản tiếp theo, tính `amount` và `depositDue` bằng VND nguyên |
| Không nhận | `POST /seller/invitations/{id}/decline` với `{ declineReason, declineNote? }` | `OTHER` bắt buộc ghi chú |
| Yêu cầu cập nhật giá | `POST /quotes/{id}/request-update` với `{}` | Dùng ID báo giá đã hết hiệu lực; xem `updateRequestStatus`, `updateDeadline` trên lời mời |
| Từ chối cập nhật | `POST /seller/invitations/{id}/decline-update` với `{}` | Dùng ID lời mời, không đổi từ Đã báo giá sang Không nhận |

Các lệnh của xưởng trả `201` kèm chi tiết lời mời sau thay đổi, như `GET /seller/invitations/{id}`. Yêu cầu cập nhật của Buyer trả `201 { id, updateRequestStatus: "PENDING", updateDeadline }` với `id` là ID lời mời.

#### 2.5.3 Custom order (UC-20, UC-22)

- `POST /rfqs/{id}/accept`: header `Idempotency-Key` bắt buộc (8–100 ký tự), body `{ quoteId, revision }`. Thành công `201 { orderId, code, state, depositDue, depositDueAt, payUrl, paymentError }`. Cọc > 0%: chuyển Buyer sang `payUrl`; không mở được cổng thì đơn vẫn được tạo, `payUrl=null` và `paymentError={ code: "ERR-UC20-04", message }`. Cọc 0%: `PENDING_PRODUCTION`, `depositDue=0`, `depositDueAt=null`, `payUrl=null`, `paymentError=null`. Cùng Buyer, khóa và nội dung trả lại đơn đã ghi; dùng lại khóa với RFQ, báo giá hoặc phiên bản khác trả `409 ERR-SYS-03`. Thiếu hoặc sai độ dài khóa: `400 ERR-SYS-01`.
- `POST /custom-orders/{id}/deposit-retry`: không tạo lại đơn, không dời hạn cọc. Tra giao dịch cũ với cổng trước, rồi trả `200 { payUrl }`; `payUrl=null` khi giao dịch cũ đã thành công. Đơn không đủ điều kiện trả `409 ERR-UC20-07`; không mở được cổng trả `502 ERR-UC20-04`.
- `GET /custom-orders/{id}/deposit-status`: chỉ Buyer của đơn. Tra giao dịch đang mở với cổng, trả như `GET /custom-orders/{id}`. Cổng chuyển Buyer về `/custom-orders/{id}?deposit=return`.
- `POST /custom-orders/{id}/transitions`: `{ state, shippingNote?, balanceCollected? }`. Xưởng gửi `IN_PRODUCTION`, `SHIPPING` (có thể kèm `shippingNote`; bỏ bước này nếu `PICKUP`), `DELIVERED` (bắt buộc `balanceCollected` là boolean). Buyer gửi `COMPLETED`.
- `POST /custom-orders/{id}/collect-balance`: `{}`. Xưởng xác nhận đã thu sau khi giao, kể cả đơn đã hoàn tất. Hai thao tác cập nhật đơn trả `200 { id, state, paymentState }`.

#### 2.5.4 Query (UC-21)

Danh sách dùng `page` từ 1, `q` tìm mã (tối đa 20 ký tự), `tab` lọc theo bảng. Trả `{ items, page, limit: 10, total, totalPages }`, mới nhất trước. Chi tiết không tồn tại hoặc ngoài phạm vi đọc trả `404 ERR-UC21-01`.

| GET | Tab | Chi tiết |
|---|---|---|
| `/rfqs` | `ALL`, `DRAFT`, `PROCESSING` (Đã gửi hoặc Đang nhận báo giá), `ACCEPTED`, `CANCELLED`, `EXPIRED` | `/rfqs/{id}`: nội dung RFQ, `assets`, `events`, `invitations[]` kèm phản hồi và `quotes[]` theo phiên bản mới nhất trước, `orderId` và `orderState` khi đã chốt |
| `/seller/invitations` | `ALL`, `PENDING`, `QUOTED`, `DECLINED`, `CLOSED` | `/seller/invitations/{id}`: lời mời, `rfq` đã lọc, `shopStatus`, `quotes` chỉ của xưởng. Khi mở thông báo, có thể tra bằng ID RFQ trong phạm vi xưởng hiện tại; dùng ID lời mời để ghi |
| `/custom-orders?role=buyer` hoặc `?role=seller` | `ALL` hoặc một `CustomOrderState` | `/custom-orders/{id}`: thông tin đơn, `role`, `recipientSnapshot`, `deliverySnapshot`, `shippingNote`, `deliveredAt`, `balanceCollectedAt`, `rfq` và `quote` lúc chốt, `events` (kèm `reason`), `canCancel`, `canRequestCancel`, `cancelRequest` (yêu cầu hủy gần nhất) và `refund` (`state`, `amount`, chỉ khi đơn đã hủy) theo UC-33 |

- Mỗi mục trong danh sách RFQ hoặc lời mời dùng cùng cấu trúc với chi tiết tương ứng. `CLOSED` là bộ lọc, không phải trạng thái lời mời. Xưởng có yêu cầu cập nhật giá còn hạn vẫn thấy mục này trong `QUOTED` kể cả khi RFQ đã hết hạn.
- Với `SHOP_DELIVERY`, `rfq.recipientSnapshot` trên danh sách, chi tiết và phản hồi thao tác lời mời chỉ gồm `{ provinceName, wardName }`. Sau khi Buyer chấp nhận, chỉ xưởng có đơn được xem đủ `{ fullName, phone, provinceCode, provinceName, wardCode, wardName, addressDetail }`; xưởng được mời khác vẫn nhận bản đã che. Thông báo không chứa địa chỉ hoặc liên hệ.
- Mỗi đơn trong danh sách trả `{ id, code, state, paymentState, shopName, deliveryMethod, amount, depositDue, depositDueAt, createdAt, rfqCode, quantity, unit }`. Không có thông tin liên hệ. `role` bắt buộc khi lấy danh sách; với chi tiết, máy chủ xác định `role` từ quan hệ với đơn.

#### 2.5.5 Nhật ký sản xuất của đơn đặt riêng (UC-24)

- `GET /custom-orders/{id}/lots` (cookie phiên đăng nhập, không có body/query). Chỉ người đặt đơn `CUSTOM` (`order.buyerId`) được đọc, dù tài khoản là Buyer hay Artisan đặt hàng ở xưởng khác. Artisan của xưởng nhận đơn không có quyền chỉ vì trùng `shopId`; Admin cũng bị từ chối. Trả `200 { lots: [...] }`; không phân trang, không lọc theo trạng thái đơn/lô, kể cả đơn đã hủy và lô đang thực hiện. Danh sách rỗng là `{ lots: [] }`.
- Mỗi lô chỉ gồm `{ id, name, categoryName, quantity, startDate, state, steps, corrections }`. Dùng `id` để chọn lô; thứ tự lô theo ngày bắt đầu rồi ID tăng dần. `startDate` và `stepDate` dạng `YYYY-MM-DD`; `state` là `IN_PROGRESS`, `COMPLETED` hoặc `SHIPPED`.
- `steps[]`: `{ stepDate, title, body, isEdited, images: [{ url, thumbnailUrl }] }` theo ngày mốc, thời điểm tạo, rồi ID tăng dần; ảnh theo vị trí, `thumbnailUrl` có thể `null`. `corrections[]`: `{ body, createdAt }` của lô đã xuất xưởng theo thời điểm tăng dần (ISO 8601 có múi giờ). Mảng rỗng khi không có dữ liệu. Không trả token QR, ID mốc/ảnh, khóa lưu trữ, Buyer hay xưởng.
- Chưa đăng nhập: `401` theo quy ước chung. UUID sai cú pháp: `422 ERR-SYS-07`, trường `id` trong `details.errors`. Với UUID hợp lệ, không phân biệt đơn không tồn tại, không phải đơn đặt riêng hay ngoài quyền: cùng `403 ERR-UC24-01`, không truy vấn lô. Giữ nguyên nguyên tắc không tiết lộ sự tồn tại của UC-21, dùng mã 403 riêng của UC-24 thay vì 404 của màn chi tiết. Lỗi đọc dữ liệu: `500 ERR-UC24-02`.

### 2.6 Nhóm `05-village-map` (UC-25 → UC-26)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/seller/shop/visiting` | Artisan | Lấy tọa độ hiện tại, trạng thái khóa ghim (`shop_changes`), lịch tuần, lịch tắt, ghi chú | UC-25 |
| `GET` | `/seller/shop/geocode` | Artisan | Gợi ý tọa độ `(lat, lng)` theo địa chỉ chữ qua dịch vụ geocoding backend | UC-25 |
| `PUT` | `/seller/shop/location` | Artisan | Lưu tọa độ ghim (bị chặn `ERR-UC25-07` khi đang có yêu cầu đổi địa chỉ `PENDING`) | UC-25 |
| `PUT` | `/seller/shop/visiting-hours` | Artisan | Lưu chế độ đón khách, lịch tuần (`enabled` + giờ) và tối đa 20 lịch tắt | UC-25 |
| `GET` | `/map/pins` | Public / Owner | Danh sách pin xưởng đã mở (kèm pin xem trước nếu chủ xưởng `PREPARING` đang đăng nhập) | UC-26 |
| `GET` | `/map/pins/{shopId}` | Public / Owner | Popup chi tiết xưởng, ảnh đại diện, dòng trạng thái giờ hiện tại và lịch 7 ngày (UTC+7) | UC-26 |

### 2.7 Nhóm `06-news` (UC-27 → UC-28)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/admin/articles` | Admin (`NEWS`) | Danh sách tin tức quản trị (lọc trạng thái/loại/phạm vi, 20 tin/trang) | UC-27 |
| `GET` | `/admin/articles/{id}` | Admin (`NEWS`) | Chi tiết tin để sửa | UC-27 |
| `POST` | `/admin/articles` | Admin (`NEWS`) | Tạo tin Nháp hoặc Đăng ngay (sanitize HTML, phát `NT-UC27-01` lần đăng đầu) | UC-27 |
| `PATCH` | `/admin/articles/{id}` | Admin (`NEWS`) | Sửa nội dung hoặc chuyển trạng thái `DRAFT → PUBLISHED ↔ HIDDEN` (kiểm tra `version`) | UC-27 |
| `DELETE` | `/admin/articles/{id}` | Admin (`NEWS`) | Xóa tin ở trạng thái `DRAFT` | UC-27 |
| `GET` | `/news` | Public | Danh sách tin công khai (Khu mua hàng) | UC-28 |
| `GET` | `/news/{slugAndId}` | Public | Chi tiết tin công khai (301 redirect slug nếu hợp lệ; `ERR-UC28-01` nếu ngoài phạm vi) | UC-28 |
| `GET` | `/seller/news` | Artisan | Danh sách tin công khai + nội bộ (Kênh người bán) | UC-28 |
| `GET` | `/seller/news/{slugAndId}` | Artisan | Chi tiết tin công khai/nội bộ kèm link tải tệp đính kèm có xác thực | UC-28 |

### 2.8 Nhóm `07-notification` (UC-29)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/me/notifications/unread-count` | Đã đăng nhập | Trả `{ count }` (số dòng `readAt IS NULL` của tài khoản đang đăng nhập; dùng cho polling 60 giây). Lỗi hệ thống trả `ERR-UC29-01` (500) | UC-29 |
| `GET` | `/me/notifications` | Đã đăng nhập | Query `cursor?` (UUID của bản ghi cuối trang trước `nextCursor`; bỏ trống hoặc chỉ gồm khoảng trắng thì lấy trang đầu; giá trị khác sai định dạng UUID trả `ERR-SYS-07` 422; UUID không tồn tại hoặc của tài khoản khác trả trang rỗng `{ items: [], nextCursor: null, hasMore: false }`), `limit?` (`1..20`, mặc định `20`), `filter?` (`all` mặc định \| `unread`). Xếp `createdAt DESC, id DESC`, phạm vi `userId` hiện tại. Trả `{ items, nextCursor, hasMore }`; mỗi phần tử chỉ gồm `id`, `template`, `area`, `targetType`, `targetId`, `title`, `body`, `readAt`, `createdAt`. Lỗi hệ thống trả `ERR-UC29-01` (500) | UC-29 |
| `GET` | `/me/notifications/{id}` | Đã đăng nhập | Mở trực tiếp một thông báo, trả đúng 1 phần tử (`id`, `template`, `area`, `targetType`, `targetId`, `title`, `body`, `readAt`, `createdAt`). Không tồn tại, thuộc tài khoản khác hoặc `id` không phải UUID đều trả cùng `ERR-UC29-03` (404), không đổi trạng thái. Lỗi hệ thống trả `ERR-UC29-01` (500) | UC-29 |
| `POST` | `/me/notifications/{id}/read` | Đã đăng nhập | Đánh dấu đã đọc (`200`, idempotent: chỉ ghi `readAt = now()` khi đang `null`), trả phần tử sau cập nhật (`id`, `template`, `area`, `targetType`, `targetId`, `title`, `body`, `readAt`, `createdAt`). Không tồn tại, thuộc tài khoản khác hoặc `id` không phải UUID đều trả cùng `ERR-UC29-03` (404), không tác động dòng khác | UC-29 |
| `POST` | `/me/notifications/read-all` | Đã đăng nhập | Đánh dấu tất cả thông báo chưa đọc của tài khoản (`readAt IS NULL`, kể cả dòng chưa tải) là đã đọc trong một lệnh cập nhật (`200`), trả `{ updated }`. Lỗi DB trả `ERR-UC29-02` (500), không đổi trạng thái | UC-29 |

### 2.9 Nhóm `08-order` (UC-30 → UC-33)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/cart` | Buyer, Artisan | Giỏ hàng: `groups[]` (mỗi xưởng `shop` + `items[]`), `unavailable[]` (kèm `unavailableReason`), `lineCount`. Mỗi dòng: `productId`, `slug`, `name`, `price` và `availableQty` hiện tại, `quantity`, `image`, `shop`, `adjusted` (số lượng vừa hạ về số còn bán và được lưu, hiển thị `ERR-UC30-01`). Admin trả `ERR-UC30-05` | UC-30 |
| `POST` | `/cart/preview` | Public | Tính giỏ Guest lưu trên trình duyệt. Body `items[]` (`productId`, `quantity`, tối đa 200 dòng). Trả cùng dạng `GET /cart`, giữ thứ tự gửi lên, bỏ sản phẩm không tồn tại hoặc dòng sai số lượng, không lưu gì | UC-30 |
| `POST` | `/cart/items` | Buyer, Artisan | Body `productId`, `quantity?` (mặc định 1). Cộng thêm vào món, không vượt số còn bán: đã đủ hoặc bị hạ trả `ERR-UC30-01` (409, `details.available`, `details.quantity`). Sản phẩm không thêm được trả `ERR-UC30-03` (`details.reason`). Trả giỏ như `GET /cart` | UC-30 |
| `PUT` | `/cart/items/{productId}` | Buyer, Artisan | Body `quantity`. Số nguyên từ 1, sai trả `ERR-UC30-02` (giữ số cũ); lớn hơn số còn bán thì lưu bằng số còn bán và trả `ERR-UC30-01`. Món không có trong giỏ trả 404 | UC-30 |
| `DELETE` | `/cart/items/{productId}` | Buyer, Artisan | Xóa món khỏi giỏ (không có thì bỏ qua). Trả giỏ như `GET /cart` | UC-30 |
| `POST` | `/cart/merge` | Buyer, Artisan | Gộp giỏ Guest khi đăng nhập hoặc đăng ký. Body như `/cart/preview`. Món trùng cộng số lượng, không vượt số còn bán; món của xưởng mình hoặc không khả dụng vẫn giữ. Trả giỏ kèm `adjusted` (có món bị hạ số lượng) | UC-30 |
| `GET` | `/address-units` | Public | Danh mục hành chính 2 cấp từ 01/07/2025: `provinces[]` (`code`, `name`, `wards[[code, name]]`) | UC-31 |
| `POST` | `/checkout/preview` | Buyer, Artisan | Body `productIds[]` (món đã chọn của một xưởng trong giỏ). Trả `shop` (kèm địa chỉ), `items[]` (giá và số lượng hiện tại), `subtotal`, `deliveryOptions[]` (`method`, `fee` của phương thức xưởng đang bật; GHN chưa có), `buyer` (họ tên, SĐT điền sẵn). Món vướng trả `ERR-UC31-01` (`details.items`) | UC-31 |
| `POST` | `/checkout` | Buyer, Artisan | Header `Idempotency-Key`. Body `productIds[]`, `deliveryMethod` (`PICKUP` \| `SHOP_DELIVERY`), `shippingFee` và `prices[]` Buyer đang thấy, `paymentMethod` (`COD` \| `ZALOPAY`), `recipient` (`fullName`, `phone`; thêm `provinceCode`, `wardCode`, `addressDetail` khi giao tận nơi), `note?`. Khóa `products` theo thứ tự id, trừ tồn nguyên tử, tạo đơn `MH-năm-số`, bỏ món khỏi giỏ. Lỗi: `ERR-UC31-01`..`04` (`03` trả `details.options`, `04` trả `details.items` giá mới). 201 trả `order`, `payUrl` (ZaloPay) và `paymentError` (`ERR-UC31-06` khi cổng không mở được giao dịch, đơn vẫn Chờ thanh toán). Gửi trùng key trả lại đơn cũ | UC-31 |
| `POST` | `/orders/{id}/payment-retry` | Buyer | Tra giao dịch cũ với cổng trước; đã thành công thì trả `payUrl: null`, chưa thì tạo giao dịch mới trong hạn 15 phút (hạn không đổi). Đơn không còn Chờ thanh toán hoặc quá hạn trả `ERR-UC31-09`; cổng lỗi trả `ERR-UC31-06` | UC-31 |
| `GET` | `/orders/{id}/payment-status` | Buyer | Tra trạng thái giao dịch đang mở với cổng, áp dụng kết quả và trả đơn (`payment.status`, `minutesLeft`) | UC-31 |
| `POST` | `/payments/webhooks/{provider}` | Payment Gateway | Webhook callback ZaloPay/VNPay (xác minh chữ ký & số tiền, idempotent, tự hoàn nếu đến muộn). `provider` khớp `PAYMENT_DRIVER` (`mock` \| `zalopay`). ZaloPay: body `{ data, mac, type }`, MAC HMAC-SHA256 bằng key2 trên `data`; trả `{ return_code: 1 }` khi hợp lệ, `{ return_code: -1 }` khi sai chữ ký. Spec ZaloPay: [vendor/zalopay-openapi.yaml](vendor/README.md) | UC-31, 20, 33 |
| `GET` | `/orders` | Buyer, Artisan | Query `role` (`buyer` \| `seller`, bắt buộc), `state` (1 trong 8 trạng thái), `q` (tối đa 50 ký tự, khớp một phần, không phân biệt hoa thường và dấu qua `f_unaccent`: mã đơn, tên sản phẩm trong `order_lines.product_snapshot`; `seller` thêm tên và số điện thoại người nhận, `buyer` thêm tên xưởng), `cursor` (id đơn cuối trang trước). Mới nhất trước, 20 đơn mỗi trang, trả `items[]` (`code`, `createdAt`, `itemCount`, `amount`, `deliveryMethod`, `paymentMethod`, `state`, `paymentState`, `confirmDueAt` khi Chờ xác nhận, `shop`, `firstItem` (`name`, `image` theo bản chụp), `otherItemCount`, `updatedAt` = thời điểm bước lịch sử gần nhất; riêng `role=seller` thêm `recipientName`, `area` (phường, tỉnh khi xưởng tự giao) và `hasNote`) và `nextCursor`. Admin, hoặc `seller` khi tài khoản không có xưởng, trả `ERR-UC32-05` | UC-32 |
| `GET` | `/orders/{id}` | Buyer, Artisan | Chi tiết đơn cho Buyer chủ đơn hoặc xưởng của đơn; người khác trả `ERR-UC32-05` (404, không lộ đơn có tồn tại). Món theo bản chụp lúc đặt, `slug` là `null` khi sản phẩm không còn công khai. Kèm `history[]` từ `order_events` (mới nhất trước, `actor` = `BUYER` \| `SHOP` \| `SYSTEM`), `refund` (`state`, `amount`) khi có hoàn tiền, `role` và `allowedActions[]` của người xem | UC-31, 32 |
| `POST` | `/orders/{id}/transitions` | Artisan, Buyer | Body `action`: xưởng dùng `CONFIRM`, `REJECT` (kèm `reason` 10–500 ký tự, sai trả `ERR-UC32-02`), `START_DELIVERY` (không dùng cho Nhận tại xưởng), `MARK_DELIVERED` (đơn COD kèm `cashCollected: true`, thiếu trả `ERR-UC32-04`); Buyer dùng `CONFIRM_RECEIVED`. `fromState` là trạng thái người dùng đang thấy; khác trạng thái hiện tại trả `ERR-UC32-01`. Sai thứ tự trả `ERR-UC32-03` (`details.from`, `details.to`); thao tác của bên kia trả `ERR-UC32-05`. Từ chối hoàn số lượng và xếp hàng hoàn tiền nếu đã thanh toán online. Trả đơn như `GET /orders/{id}` | UC-32 |
| `POST` | `/orders/{id}/cancel` | Buyer, Artisan | Hủy trực tiếp. Đơn MH: Buyer hủy `PENDING_PAYMENT` hoặc `PENDING_CONFIRM`, xưởng hủy `PREPARING`; khác thì `ERR-UC33-01` (`details.state`). Body `fromState` (khác trạng thái hiện tại trả `ERR-UC33-02`), `reason` (xưởng bắt buộc, Buyer không bắt buộc; nếu có thì 10–500 ký tự, sai trả `ERR-UC33-03`), `lines: [{ lineId, restockQty }]` chỉ khi xưởng hủy (số nguyên 0..số lượng đặt, sai trả `ERR-UC33-07` kèm `details.lineId`; món không gửi được trả đủ). Không phải Buyer hay xưởng của đơn, kể cả Admin: `ERR-UC33-05` (404). Đơn đã thanh toán online thì xếp hàng hoàn tiền. Trả đơn như `GET /orders/{id}` (có `canCancel`, `lines[].id`, `lines[].damagedQty`). Đơn DR: hai bên hủy `PENDING_PRODUCTION`, chỉ xưởng hủy `IN_PRODUCTION`; cọc đã trả được hoàn đủ, yêu cầu hủy đang chờ tự đóng, không dùng `lines`, trả `{ id, state, paymentState }` | UC-33 |
| `POST` | `/orders/{id}/cancel-requests` | Buyer | Body `reason` (10–500 ký tự, sai trả `ERR-UC33-03`). Gửi yêu cầu hủy đơn DR `IN_PRODUCTION`, trạng thái khác trả `ERR-UC33-01`; đang có yêu cầu chờ trả `ERR-UC33-04`. Trả `201 { id, state }` | UC-33 |
| `POST` | `/orders/{id}/cancel-requests/{reqId}/withdraw` | Buyer | Rút yêu cầu hủy đang chờ xưởng. Yêu cầu đã được xử lý trả `ERR-UC33-02`. Trả `{ id, state }` | UC-33 |
| `POST` | `/orders/{id}/cancel-requests/{reqId}/resolve` | Artisan | Body `decision` (`APPROVE` \| `REJECT`). Đồng ý: đơn `CANCELLED`, `depositHandling` (`KEEP` \| `REFUND`, mặc định `KEEP`) chỉ áp dụng khi đơn đã đặt cọc. Từ chối: bắt buộc `reason` (10–500 ký tự). Yêu cầu đã được xử lý trả `ERR-UC33-02`. Trả `{ id, state }` | UC-33 |

### 2.10 Nhóm `09-portal` (UC-34 → UC-35)

| Method | Path | Vai trò | Mô tả | UC |
|---|---|---|---|---|
| `GET` | `/admin/admins` | Super Admin | Danh sách tài khoản Admin, nhóm quyền và trạng thái `ACTIVE`/`LOCKED` (lọc `?status=`, `?permissionGroup=`, `?q=` theo tên/email/SĐT; phân trang `?page=&limit=`) | UC-34 |
| `POST` | `/admin/admins` | Super Admin | Tạo tài khoản Admin mới kèm ít nhất 1 nhóm quyền (yêu cầu `actorPassword` xác nhận của Trưởng BQL) | UC-34 |
| `PATCH` | `/admin/admins/{id}` | Super Admin | Sửa họ tên, SĐT và thay tập nhóm quyền trong cùng giao dịch (yêu cầu `actorPassword`) | UC-34 |
| `POST` | `/admin/admins/{id}/lock` | Super Admin | Khóa/Mở khóa Admin (`reason` tùy chọn tối đa 300 ký tự khi khóa, yêu cầu `actorPassword`; khóa thu hồi toàn bộ phiên tức thì) | UC-34 |
| `POST` | `/admin/admins/{id}/reset-password` | Super Admin | Đặt lại mật khẩu Admin (yêu cầu `actorPassword`) và thu hồi toàn bộ phiên | UC-34 |
| `GET` | `/admin/monitor/summary` | Admin (`TRANSACTION_MONITORING`) | 7 chỉ số theo kỳ (UTC+7) + tồn đọng chờ hoàn tiền toàn lịch sử (từ bảng `refunds`) | UC-35 |
| `GET` | `/admin/monitor/shops` | Admin (`TRANSACTION_MONITORING`) | Danh sách xưởng đã duyệt cho dropdown bộ lọc | UC-35 |
| `GET` | `/admin/monitor/{kind}` | Admin (`TRANSACTION_MONITORING`) | Danh sách chỉ đọc theo tab (`ready-orders` \| `custom-orders` \| `rfqs`), lọc trạng thái/thanh toán/xưởng/mã | UC-35 |
| `GET` | `/admin/monitor/{kind}/{id}` | Admin (`TRANSACTION_MONITORING`) | Chi tiết chỉ đọc kèm liên kết chéo YC ↔ DR ↔ Lô/QR ↔ Thanh toán/Hoàn tiền (`FAILED`) | UC-35 |
| `GET` | `/admin/demo` | Super Admin | Chế độ demo: `{ enabled, until }` | VCR-41 |
| `PUT` | `/admin/demo` | Super Admin | Bật hoặc tắt chế độ demo (`{ enabled }`); khi bật tự tắt sau 4 giờ | VCR-41 |
| `GET` | `/admin/demo/orders/{code}` | Super Admin | Trạng thái và hạn đang chờ của một đơn: `deadline = { type, dueAt }`, `type` = `PAYMENT` \| `CONFIRM` \| `DEPOSIT` \| `AUTO_COMPLETE` \| `REFUND`; `null` khi không còn hạn. Chế độ demo tắt trả `409 ERR-SYS-09`; không có đơn trả `404 ERR-SYS-06` | VCR-41 |
| `POST` | `/admin/demo/orders/{code}/fast-forward` | Super Admin | Đưa hạn của riêng đơn đó về quá khứ rồi chạy job tương ứng, trả `{ before, after }`. Chế độ demo tắt hoặc không còn hạn trả `409 ERR-SYS-09` | VCR-41 |
