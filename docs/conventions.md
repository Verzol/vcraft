# Coding conventions

> Cài môi trường: [setup.md](setup.md). Nhánh, PR, CI: [design/ci-cd.md](design/ci-cd.md).

## 0. Rules

| Rule | Action |
|---|---|
| **Docs là nguồn chuẩn** | Đổi code làm docs sai thì sửa docs trong cùng PR. Đổi gì sửa file nào: [README.md](README.md#docs-là-nguồn-chuẩn-source-of-truth). |
| **File dùng chung** (`schema.prisma`, `app.module.ts`, `package.json`, layout shell) | Ai cũng sửa được. Báo cả nhóm trước, ghi rõ thay đổi trong mô tả PR. |

## 1. Database schema change

| Step | Action |
|---|---|
| 1 | `git pull` nhánh `main` mới nhất. |
| 2 | Sửa `backend/prisma/schema.prisma`, chạy `npm run db:migrate -- --name ten-thay-doi`. |
| 3 | Mở `migration.sql` vừa sinh. Thấy `DROP INDEX "uq_..."`, `DROP INDEX "idx_..._search"` hoặc dòng xóa `chk_lots_single_source` thì **xóa các dòng đó** (ràng buộc viết tay, Prisma không mô tả được). |
| 4 | Cập nhật [data-dictionary.md](design/data-dictionary.md) và [erd.md](design/erd.md). PR chỉ gồm schema + migration + docs. |
| 5 | Báo cả nhóm, mở PR. |

- Không sửa migration đã merge vào `main`. Conflict ở migration: xóa thư mục migration của mình, rebase `main`, làm lại bước 2.
- CI chạy lại toàn bộ migration trên DB trống và báo lỗi nếu `schema.prisma` lệch migration.

## 2. Backend

| Task | How |
|---|---|
| Thêm API | Controller + service trong module của nhóm mình (`backend/src/modules/<module>/`). Module đã đăng ký sẵn trong `app.module.ts`. |
| Đăng nhập & phân quyền | Mặc định cần đăng nhập. Công khai: `@Public()`. Công khai nhưng đọc phiên: `@OptionalAuth()`. Phân quyền: `@RequireSeller()` (chưa có hồ sơ: `ERR-UC04-03`; hồ sơ chưa duyệt: `ERR-UC04-04`), `@RequireAdminPermissions(PermissionGroup.NEWS)`, `@RequireSuperAdmin()`. Frontend: layout Kênh Xưởng và Trang quản trị đã bọc `SellerGate` / `AdminGate`. |
| Lỗi nghiệp vụ | `throw new BusinessException('ERR-UCxx-yy', 'Thông điệp', HttpStatus.CONFLICT)`, mã lấy từ [error-codes.md](design/error-codes.md). Validation, 404, trùng khóa tự đổi sang `ERR-SYS-*`. |
| UUID trên đường dẫn | Dùng `@UuidParam('id')` để trả [`422 ERR-SYS-07`](design/error-codes.md) kèm tên trường trong `details.errors` khi UUID sai định dạng. Giữ cách xử lý riêng nếu đặc tả yêu cầu trả 404 hoặc mã lỗi của UC. |
| Thông báo | Gọi [`OutboxService.emit(tx, {...})`](design/architecture.md#31-transactional-outbox-uc-29) **trong cùng transaction** với thay đổi nghiệp vụ. Truyền `actorId` của người thao tác để loại họ khỏi danh sách nhận. Truyền `actorId: null` cho webhook, kết quả tra lại từ cổng thanh toán (kể cả khi Buyer yêu cầu kiểm tra) và job định kỳ. |
| Tác vụ định kỳ | File `*.scheduler.ts` trong module, gắn `@ScheduledJob({ name: '...', schedule: 'every-minute' })`. Job chạy lại nhiều lần vẫn phải đúng. Chạy thử: `curl -X POST http://localhost:3001/api/v1/internal/jobs/run/<tên-job>`. |
| Thanh toán | Inject `PAYMENT_GATEWAY`. Dev dùng `MockPaymentGateway` (cách giả lập webhook: chú thích trong `backend/src/modules/payment/mock-payment.gateway.ts`). |
| Tệp | Upload `POST /api/v1/assets/upload`. Tệp `APPLICATION`, `ARTICLE`, `RFQ` là riêng tư, đọc qua `GET /api/v1/assets/{id}/content`; quyền đọc ở `backend/src/modules/assets/asset-access.policy.ts`. Tệp phải được gắn `ownerId` trong 24 giờ kể từ lúc tải, nếu không sẽ bị job `assets.delete-orphans` xóa (lưu ý với ảnh `INLINE` của bài viết UC-27, UC-28). Riêng ảnh `PRODUCT` còn xuất hiện trong `order_lines.product_snapshot` hoặc `rfqs.sample_product_snapshot` vẫn được giữ, nên UC-09 chỉ cần đặt `owner_id = NULL` khi gỡ ảnh. |
| Thời gian | DB lưu UTC (`timestamptz`). Đổi sang `Asia/Ho_Chi_Minh` ở Backend khi tính hạn, gom theo ngày, hiển thị. SQL thô: `AT TIME ZONE 'Asia/Ho_Chi_Minh'`. |

## 3. Frontend

| Task | How |
|---|---|
| Gọi API | `apiFetch('/duong-dan')` trong `src/lib/api-client.ts`. Truyền plain object cho `body` (hàm tự `JSON.stringify`, trừ `FormData`). Trình duyệt gọi `/api/v1/...` cùng origin, Next.js chuyển sang Backend. |
| Bảo vệ route & loading xác thực | Không tự viết `useEffect` kiểm tra đăng nhập rời rạc. Dùng 3 guard dùng chung trong `src/components/account/area-gate.tsx`: `AuthGate` (trang cần đăng nhập ở Storefront; truyền `disallowAdmin` cho trang mua/bán như `/orders`, `/rfqs`, `/become-seller`, `/checkout`), `SellerGate` (đã bọc sẵn ở `(seller)/layout.tsx`), `AdminGate` (đã bọc sẵn ở `(admin)/layout.tsx`). Cả 3 dùng chung `<LoadingState />`. |
| Điều hướng theo quyền | Dùng `canAccessPath()`, `afterLoginPath()`, `defaultHomeFor()` trong `src/lib/auth-redirect.ts` (nguồn chuẩn duy nhất). Khi đăng nhập/đăng xuất, gọi `notifyAuthChanged()` từ `auth-provider.tsx` để các tab đang mở tự đồng bộ phiên. |
| Chuyển cảnh & Loading | Dùng chung một component `<LoadingState size="screen\|section\|inline" label="..." />` (`src/components/layout/loading-state.tsx`) cho mọi trạng thái chờ (kiểm tra quyền, `loading.tsx`, tải dữ liệu lần đầu). Thanh tiến trình `RouteProgressBar` (`AppProviders`) và `PageEnter` (`PortalShell` & `StorefrontLayout`) đã bật sẵn toàn site. Khi lọc/phân trang trong bảng, giữ dữ liệu cũ + làm mờ nhẹ `opacity-55`. |
| Giao diện | Token trong `src/styles/foundation.css`, component trong `src/components/arc/`, theo [design-system.md](design/design-system.md). |
| Slot dùng chung | Chỉ import và đặt vào trang: `AddToCartSlot`, `OrderCancelSlot`, `CustomOrderCancelButton`, `CustomOrderCancelNotice`, `HeaderCartBadge` (Minh) · `HeaderSearch`, `MapPinPreview` (Chi) · `NotificationBell` (Hưng). |

## 4. Payment webhook test (UC-31, UC-33)

| Step | Action |
|---|---|
| 1 | Mở tunnel HTTPS vào cổng 3001: `cloudflared tunnel --url http://localhost:3001` hoặc `ngrok http 3001`. |
| 2 | Khai báo URL tunnel làm callback trong tài khoản ZaloPay sandbox. |

Các UC khác dùng `PAYMENT_DRIVER=mock`.
