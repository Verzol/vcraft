# vCraft — Execution Plan (2 Phase)

| | |
|---|---|
| **Team** | Giang Tuấn Minh (Tech Lead) · Lê Chi · Hưng Phan |
| **Scope** | 35 UC (`UC-01` → `UC-35`) · 121 API |
| **Tracker** | Jira `VCR`: [Board](https://vcraft-uet.atlassian.net/jira/software/c/projects/VCR/boards/4?groupBy=story) · [Backlog](https://vcraft-uet.atlassian.net/jira/software/c/projects/VCR/boards/4/backlog) · [Timeline](https://vcraft-uet.atlassian.net/jira/software/c/projects/VCR/boards/4/timeline) |
| **Contract** | [api.md](design/api.md) · [error-codes.md](design/error-codes.md) · [srs/README.md](srs/README.md) (luồng liên nhóm) |

## 1. Overview

![Plan overview: Step, Mode, PIC, Total UC](assets/plan-overview.drawio.svg)
<!-- alt: vCraft plan overview. Step 1.1 Foundation is waterfall (Minh, 4 UC); Step 1.2 Phase 1 (16 UC) and Phase 2 (15 UC + deploy) run agile in parallel across Minh, Chi and Hưng; who own 10, 12 and 13 use cases. | edit in draw.io -->

## 2. Summary by PIC

| PIC | Step 1.1 | Step 1.2 | Phase 2 | Total UC | Jira |
|---|---|---|---|---|---|
| **Giang Tuấn Minh** | Foundation, UC-03, 04, 05, 34 | UC-01, 02 + review PR | UC-30, 31, 32, 33 + Deploy | **10** | [Tickets](https://vcraft-uet.atlassian.net/jira/software/c/projects/VCR/list?jql=project%20%3D%20VCR%20AND%20labels%20%3D%20owner-tuan-minh%20ORDER%20BY%20key%20ASC) |
| **Lê Chi** | Ảnh mẫu, kịch bản test | UC-07, 08, 09, 10, 11, 13, 25, 26 | UC-06, 27, 28, 35 + QA/E2E | **12** | [Tickets](https://vcraft-uet.atlassian.net/jira/software/c/projects/VCR/list?jql=project%20%3D%20VCR%20AND%20labels%20%3D%20owner-le-chi%20ORDER%20BY%20key%20ASC) |
| **Hưng Phan** | Template `NT-UC*`, kịch bản test | UC-12, 14, 15, 16, 17, 29 | UC-18 → 24 | **13** | [Tickets](https://vcraft-uet.atlassian.net/jira/software/c/projects/VCR/list?jql=project%20%3D%20VCR%20AND%20labels%20%3D%20owner-hung-phan%20ORDER%20BY%20key%20ASC) |
| **Total** | 4 | 16 | 15 | **35** | |

## 3. Steps to do

### Step 1.1 — Foundation · Waterfall · PIC: Minh

| # | Item | Description (ref) | Jira |
|---|---|---|---|
| 1 | Infra | Docker (Postgres + MinIO), NestJS `/api/v1`, Swagger ([architecture.md](design/architecture.md)) | [VCR-3](https://vcraft-uet.atlassian.net/browse/VCR-3) |
| 2 | Database | `schema.prisma` đầy đủ, migration, seed mọi vai trò ([erd.md](design/erd.md) · [data-dictionary.md](design/data-dictionary.md)) | [VCR-3](https://vcraft-uet.atlassian.net/browse/VCR-3) |
| 3 | Backend core | Error filter, idempotency, `MediaModule`, `OutboxService`, `MockPaymentGateway`, 10 module nghiệp vụ đăng ký sẵn ([error-codes.md](design/error-codes.md)) | [VCR-3](https://vcraft-uet.atlassian.net/browse/VCR-3) |
| 4 | Frontend base | Next.js, `foundation.css`, 3 layout shell + slot rỗng ([design-system.md](design/design-system.md)) | [VCR-3](https://vcraft-uet.atlassian.net/browse/VCR-3) |
| 5 | [UC-03](brd/01-account/usecase.md#uc-03--đăng-ký-tài-khoản-mua-hàng) | Đăng ký tài khoản mua hàng | [VCR-17](https://vcraft-uet.atlassian.net/browse/VCR-17) |
| 6 | [UC-04](brd/01-account/usecase.md#uc-04--đăng-nhập-đăng-xuất) | Đăng nhập, đăng xuất | [VCR-18](https://vcraft-uet.atlassian.net/browse/VCR-18) |
| 7 | [UC-05](brd/01-account/usecase.md#uc-05--quản-lý-thông-tin-tài-khoản) | Quản lý thông tin tài khoản | [VCR-19](https://vcraft-uet.atlassian.net/browse/VCR-19) |
| 8 | [UC-34](brd/09-portal/usecase.md#uc-34--quản-lý-tài-khoản-và-phân-quyền-quản-trị-viên) | Quản lý tài khoản và phân quyền quản trị viên | [VCR-20](https://vcraft-uet.atlassian.net/browse/VCR-20) |

### Step 1.2 — Phase 1 · Agile (song song)

| PIC | UC | Use case (BRD) | Jira |
|---|---|---|---|
| Minh | [UC-01](brd/01-account/usecase.md#uc-01--đăng-ký-bán-hàng-bằng-tài-khoản-hiện-có) | Đăng ký bán hàng bằng tài khoản hiện có | [VCR-21](https://vcraft-uet.atlassian.net/browse/VCR-21) |
| Minh | [UC-02](brd/01-account/usecase.md#uc-02--kiểm-duyệt-hồ-sơ-bán-hàng) | Kiểm duyệt hồ sơ bán hàng | [VCR-22](https://vcraft-uet.atlassian.net/browse/VCR-22) |
| Chi | [UC-07](brd/02-showcase/usecase.md#uc-07--quản-lý-thông-tin-gian-hàng) | Quản lý thông tin gian hàng | [VCR-23](https://vcraft-uet.atlassian.net/browse/VCR-23) |
| Chi | [UC-09](brd/02-showcase/usecase.md#uc-09--quản-lý-sản-phẩm) | Quản lý sản phẩm | [VCR-24](https://vcraft-uet.atlassian.net/browse/VCR-24) |
| Chi | [UC-13](brd/02-showcase/usecase.md#uc-13--quản-lý-trạng-thái-hoạt-động-của-gian-hàng) | Quản lý trạng thái hoạt động của gian hàng | [VCR-25](https://vcraft-uet.atlassian.net/browse/VCR-25) |
| Chi | [UC-25](brd/05-village-map/usecase.md#uc-25--quản-lý-vị-trí-và-lịch-đón-khách) | Quản lý vị trí và lịch đón khách | [VCR-26](https://vcraft-uet.atlassian.net/browse/VCR-26) |
| Chi | [UC-26](brd/05-village-map/usecase.md#uc-26--khám-phá-xưởng-trên-bản-đồ) | Khám phá xưởng trên bản đồ | [VCR-27](https://vcraft-uet.atlassian.net/browse/VCR-27) |
| Chi | [UC-08](brd/02-showcase/usecase.md#uc-08--khám-phá-xưởng) | Khám phá xưởng | [VCR-28](https://vcraft-uet.atlassian.net/browse/VCR-28) |
| Chi | [UC-10](brd/02-showcase/usecase.md#uc-10--xem-danh-sách-tìm-kiếm-lọc-sản-phẩm) | Xem danh sách, tìm kiếm, lọc sản phẩm | [VCR-29](https://vcraft-uet.atlassian.net/browse/VCR-29) |
| Chi | [UC-11](brd/02-showcase/usecase.md#uc-11--xem-chi-tiết-sản-phẩm) | Xem chi tiết sản phẩm | [VCR-30](https://vcraft-uet.atlassian.net/browse/VCR-30) |
| Hưng | [UC-12](brd/02-showcase/usecase.md#uc-12--quản-lý-phân-loại) | Quản lý phân loại | [VCR-31](https://vcraft-uet.atlassian.net/browse/VCR-31) |
| Hưng | [UC-29](brd/07-notification/usecase.md#uc-29--chuông-thông-báo-số-chưa-đọc-mở-đúng-đối-tượng) | Chuông thông báo, số chưa đọc, mở đúng đối tượng | [VCR-32](https://vcraft-uet.atlassian.net/browse/VCR-32) |
| Hưng | [UC-14](brd/03-traceability/usecase.md#uc-14--quản-lý-lô-sản-xuất-tự-sinh-qr) | Quản lý lô sản xuất, tự sinh QR | [VCR-33](https://vcraft-uet.atlassian.net/browse/VCR-33) |
| Hưng | [UC-15](brd/03-traceability/usecase.md#uc-15--ghi-nhật-ký-sản-xuất-ghi-chú-đính-chính) | Ghi nhật ký sản xuất, ghi chú đính chính | [VCR-34](https://vcraft-uet.atlassian.net/browse/VCR-34) |
| Hưng | [UC-16](brd/03-traceability/usecase.md#uc-16--xem-tải-in-qr) | Xem, tải, in QR | [VCR-35](https://vcraft-uet.atlassian.net/browse/VCR-35) |
| Hưng | [UC-17](brd/03-traceability/usecase.md#uc-17--xem-nguồn-gốc-qua-qr) | Xem nguồn gốc qua QR | [VCR-36](https://vcraft-uet.atlassian.net/browse/VCR-36) |

### Phase 2 · Agile (song song)

| PIC | UC | Use case (BRD) | Jira |
|---|---|---|---|
| Minh | [UC-30](brd/08-order/usecase.md#uc-30--quản-lý-giỏ-hàng) | Quản lý giỏ hàng | [VCR-37](https://vcraft-uet.atlassian.net/browse/VCR-37) |
| Minh | [UC-31](brd/08-order/usecase.md#uc-31--checkout-giao-hàng-thanh-toán-tạo-đơn) | Checkout: giao hàng, thanh toán, tạo đơn | [VCR-38](https://vcraft-uet.atlassian.net/browse/VCR-38) |
| Minh | [UC-32](brd/08-order/usecase.md#uc-32--quản-lý-đơn-mua-hàng) | Quản lý đơn mua hàng | [VCR-39](https://vcraft-uet.atlassian.net/browse/VCR-39) |
| Minh | [UC-33](brd/08-order/usecase.md#uc-33--hủy-đơn-hàng-đơn-mua-và-đơn-đặt-riêng) | Hủy đơn hàng (đơn mua và đơn đặt riêng) | [VCR-40](https://vcraft-uet.atlassian.net/browse/VCR-40) |
| Minh | — | Deploy Cloud Run + Cloud SQL + GCS ([ci-cd.md](design/ci-cd.md)) | [VCR-41](https://vcraft-uet.atlassian.net/browse/VCR-41) |
| Chi | [UC-27](brd/06-news/usecase.md#uc-27--quản-lý-tin-tức) | Quản lý tin tức | [VCR-42](https://vcraft-uet.atlassian.net/browse/VCR-42) |
| Chi | [UC-28](brd/06-news/usecase.md#uc-28--đọc-tin-tức) | Đọc tin tức | [VCR-43](https://vcraft-uet.atlassian.net/browse/VCR-43) |
| Chi | [UC-06](brd/02-showcase/usecase.md#uc-06--xem-trang-chủ-giới-thiệu-làng-nghề) | Xem trang chủ, giới thiệu làng nghề | [VCR-44](https://vcraft-uet.atlassian.net/browse/VCR-44) |
| Chi | [UC-35](brd/09-portal/usecase.md#uc-35--theo-dõi-và-thống-kê-giao-dịch-đơn-hàng-toàn-hệ-thống) | Theo dõi và thống kê giao dịch, đơn hàng toàn hệ thống | [VCR-45](https://vcraft-uet.atlassian.net/browse/VCR-45) |
| Chi | — | QA: responsive `< 768px` + 12 ca test liên nhóm ([srs/README.md](srs/README.md)) | [VCR-46](https://vcraft-uet.atlassian.net/browse/VCR-46) |
| Hưng | [UC-18](brd/04-quotation/usecase.md#uc-18--tạo-lưu-nháp-xóa-nháp-và-gửi-yêu-cầu-báo-giá) | Tạo, lưu nháp, xóa nháp và gửi yêu cầu báo giá | [VCR-47](https://vcraft-uet.atlassian.net/browse/VCR-47) |
| Hưng | [UC-19](brd/04-quotation/usecase.md#uc-19--tiếp-nhận-yêu-cầu-gửi-báo-giá-hoặc-không-nhận) | Tiếp nhận yêu cầu, gửi báo giá hoặc không nhận | [VCR-48](https://vcraft-uet.atlassian.net/browse/VCR-48) |
| Hưng | [UC-20](brd/04-quotation/usecase.md#uc-20--so-sánh-và-chấp-nhận-báo-giá) | So sánh và chấp nhận báo giá | [VCR-49](https://vcraft-uet.atlassian.net/browse/VCR-49) |
| Hưng | [UC-21](brd/04-quotation/usecase.md#uc-21--xem-yêu-cầu-báo-giá-và-đơn-đặt-riêng) | Xem yêu cầu, báo giá và đơn đặt riêng | [VCR-50](https://vcraft-uet.atlassian.net/browse/VCR-50) |
| Hưng | [UC-22](brd/04-quotation/usecase.md#uc-22--cập-nhật-và-theo-dõi-đơn-đặt-riêng) | Cập nhật và theo dõi đơn đặt riêng | [VCR-51](https://vcraft-uet.atlassian.net/browse/VCR-51) |
| Hưng | [UC-23](brd/04-quotation/usecase.md#uc-23--hủy-yêu-cầu-báo-giá-trước-khi-chấp-nhận) | Hủy yêu cầu báo giá trước khi chấp nhận | [VCR-52](https://vcraft-uet.atlassian.net/browse/VCR-52) |
| Hưng | [UC-24](brd/04-quotation/usecase.md#uc-24--xem-nhật-ký-sản-xuất-của-đơn-đặt-riêng) | Xem nhật ký sản xuất của đơn đặt riêng | [VCR-53](https://vcraft-uet.atlassian.net/browse/VCR-53) |

## 4. Dependencies

| Need | From (PIC · UC) | Workaround while waiting |
|---|---|---|
| Login, guard, phân quyền | Minh · UC-03, 04, 34 | `POST /api/v1/dev/login` + tài khoản seed |
| Xưởng `PREPARING` / `ACTIVE` / `PAUSED` | Minh · UC-02 | Có sẵn trong seed |
| Gửi thông báo | Hưng · UC-29 | Gọi `OutboxService.emit()` ngay; worker đọc sau |
| Lô gắn đơn đặt riêng | Hưng · UC-14 | Đơn DR `IN_PRODUCTION` mẫu trong seed |
| Thanh toán cọc | Minh · UC-31 (ZaloPay) | `OrderPaymentService.startDeposit` + `MockPaymentGateway` |
| Nút thêm giỏ trên trang sản phẩm | Minh · UC-30 | Chi đặt sẵn `<AddToCartSlot />` |
| Hủy đơn / hoàn cọc trên đơn đặt riêng | Minh · UC-33 | `<CustomOrderCancelButton />`, `<CustomOrderCancelNotice />` |

## 5. Rules

| Area | Rule |
|---|---|
| Docs | `docs/` là nguồn chuẩn. Đổi code làm docs sai thì sửa docs trong cùng PR ([quy tắc](README.md#docs-là-nguồn-chuẩn-source-of-truth)). |
| `schema.prisma`, `app.module.ts`, `package.json`, layout shell | Ai cũng sửa được. Báo cả nhóm trước, ghi rõ thay đổi trong mô tả PR. |
| Migration | Rebase `main` trước khi tạo. Không sửa migration đã merge. |
| Code chèn vào trang người khác | Slot component riêng thư mục (`components/order/*Slot.tsx`); chủ trang chỉ import. |
| Cron | Mỗi người một file: `order.scheduler.ts` (Minh) · `quotation.scheduler.ts`, `outbox.dispatcher.ts` (Hưng). |
| API, mã lỗi, UI | Theo [api.md](design/api.md) · [error-codes.md](design/error-codes.md) · [design-system.md](design/design-system.md). |
