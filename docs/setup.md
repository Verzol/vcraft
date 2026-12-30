# Setup — môi trường Dev

> Windows, macOS, Linux · khoảng 10 phút · quy ước code ở [conventions.md](conventions.md)

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| [Node.js](https://nodejs.org/) | 22+ | `node -v` |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | Mới nhất | Mở app, thấy **Engine running**. Windows: bật **Use WSL 2 based engine**. |
| [Git](https://git-scm.com/) | Mới nhất | `git --version` |

Không cần cài PostgreSQL hay MinIO: Docker chạy giúp.

## 2. Setup

| Step | Action | Check |
|---|---|---|
| 1 | `git clone https://github.com/Verzol/vcraft.git` rồi `cd vcraft` | Có thư mục `vcraft` |
| 2 | Mở Docker Desktop | **Engine running** |
| 3 | `npm run setup` | Dòng **vCraft is ready.** |
| 4 | `npm run dev` | API báo `listening on http://localhost:3001/api/v1`, Web chạy ở cổng 3000 |
| 5 | Mở <http://localhost:3000/login>, đăng nhập bằng một [tài khoản mẫu](#3-seed-accounts) | Đã đăng nhập |

Lỗi ở bước nào: chạy `npm run doctor`, rồi xem [Troubleshooting](#5-troubleshooting).

`npm run setup` chạy lại bao nhiêu lần cũng an toàn: không ghi đè `.env`, không xóa dữ liệu. Lệnh này tự tạo file `.env`, bật Docker, cài thư viện, chạy migration và nạp dữ liệu mẫu.

## 3. Seed accounts

Email là **`<vai trò>@vcraft.vn`**. Mật khẩu chung: **`Vcraft@2026`**. Đăng nhập ở <http://localhost:3000/login>. Ở dev có thể bỏ qua mật khẩu: vào <http://localhost:3000/dev/login> và bấm **Sign in**.

| Email | Role | Use for |
|---|---|---|
| `admin@vcraft.vn` | Trưởng BQL (`SUPER_ADMIN`) | Mọi màn hình quản trị, UC-34 |
| `moderator@vcraft.vn` | Admin · kiểm duyệt | UC-02, UC-12 |
| `news@vcraft.vn` | Admin · tin tức | UC-27 |
| `monitor@vcraft.vn` | Admin · giám sát | UC-35 |
| `admin.locked@vcraft.vn` | Admin · đã khóa | UC-04 Alt-10 (`ERR-UC04-07`), UC-34 |
| `artisan@vcraft.vn` | Artisan · xưởng đang hoạt động | Kênh Xưởng, sản phẩm, lô QR |
| `artisan2@vcraft.vn` … `artisan5@vcraft.vn` | Artisan · 4 xưởng đang hoạt động khác | Tìm kiếm, bộ lọc, bản đồ, gửi yêu cầu cho nhiều xưởng |
| `artisan.new@vcraft.vn` | Artisan · xưởng đang chuẩn bị | Checklist mở xưởng (UC-13) |
| `artisan.paused@vcraft.vn` | Artisan · xưởng tạm ngừng | Gian hàng tạm ngừng |
| `buyer@vcraft.vn`, `buyer2@vcraft.vn` | Buyer | Mua hàng, RFQ, quyền giữa 2 người mua |
| `buyer.pending@vcraft.vn` | Buyer · hồ sơ bán hàng chờ duyệt | UC-02, UC-04 Alt-05 (`ERR-UC04-04`) |

Gọi API bằng Swagger: `POST /api/v1/dev/login` với `{"email": "buyer@vcraft.vn"}`, copy `token`, bấm **Authorize**, dán vào ô Bearer.

### Seed catalog (UC-08, UC-10)

7 xưởng (5 đang hoạt động) và 104 sản phẩm thuộc 5 phân loại, có sản phẩm hết hàng và chỉ đặt riêng. Dữ liệu nằm ở `backend/prisma/seed-catalog.ts`.

| Rules | Detail |
|---|---|
| Chạy lại `npm run db:seed` | Chỉ thêm sản phẩm còn thiếu, không ghi đè sản phẩm đã sửa |
| Ảnh sản phẩm | Hình minh họa vẽ sẵn, nạp lên MinIO hoặc Google Cloud Storage theo `STORAGE_DRIVER` |
| Ảnh xưởng | Ảnh minh họa trong `backend/prisma/seed-images/`, chỉ thêm cho xưởng mẫu chưa có ảnh; nguồn và giấy phép ở [README](../backend/prisma/seed-images/README.md) |

### Seed orders (UC-32, UC-33)

Đơn mua hàng của `buyer@vcraft.vn` tại xưởng của `artisan@vcraft.vn`, mã `MH-2025-01xx` để không trùng mã đơn thật. Mỗi lần `npm run db:seed` xóa các đơn này, trả lại số lượng đã giữ rồi tạo lại với mốc thời gian tính từ lúc chạy.

| Code | State | Delivery | Use for |
|---|---|---|---|
| `MH-2025-0101` | Chờ xác nhận, có ghi chú | Xưởng tự giao | Xác nhận, Bắt đầu giao, Đã giao; hoặc Từ chối |
| `MH-2025-0102` | Chờ xác nhận | Nhận tại xưởng | Xác nhận rồi Đã bàn giao tại xưởng |
| `MH-2025-0103` | Chờ xác nhận, đã quá hạn | Nhận tại xưởng | Job `order.expire-unconfirmed` hủy đơn (job chạy mỗi 15 phút) |
| `MH-2025-0104` | Đang chuẩn bị | Xưởng tự giao | Bắt đầu giao |
| `MH-2025-0105` | Đang chuẩn bị | Nhận tại xưởng | Bắt đầu giao bị chặn (`ERR-UC32-03`), Đã bàn giao |
| `MH-2025-0106` | Đang giao | Xưởng tự giao | Đã giao khi chưa tích đã thu tiền (`ERR-UC32-04`) |
| `MH-2025-0107` | Đã giao 1 ngày | Nhận tại xưởng | Buyer bấm Đã nhận hàng |
| `MH-2025-0108` | Đã giao 8 ngày | Xưởng tự giao | Job `order.auto-complete` hoàn tất đơn |
| `MH-2025-0109` | Hoàn tất | Nhận tại xưởng | Lịch sử đủ bước |
| `MH-2025-0110` | Bị từ chối | Xưởng tự giao | Lý do từ chối, Mua lại |
| `MH-2025-0111` | Đã hủy (quá 3 ngày) | Nhận tại xưởng | Lý do hủy, Mua lại |
| `MH-2025-0112` | Chờ xác nhận, của `buyer2@vcraft.vn` | Nhận tại xưởng | `buyer@vcraft.vn` mở đơn này bị chặn (`ERR-UC32-05`) |
| `MH-2025-0113` | Đang chuẩn bị, 3 khay trà và 1 đèn | Xưởng tự giao | Xưởng hủy, giảm số lượng trả về để ghi hàng hư hỏng (UC-33 Alt-01) |
| `MH-2025-0114` | Chờ xác nhận, đã thanh toán ZaloPay | Nhận tại xưởng | Buyer hủy, có hoàn tiền (UC-33 Main Flow) |
| `MH-2025-0115` | Đang chuẩn bị, đã thanh toán ZaloPay | Xưởng tự giao | Xưởng hủy, có hoàn tiền (UC-33 Alt-01) |

Đơn `0114`, `0115` có giao dịch thanh toán giả (`SEED2025011x`). Với `PAYMENT_DRIVER=mock` hoàn tiền thành công sau job `order.send-refunds`; đặt `MOCK_REFUND=fail` (thử lại rồi thất bại) hoặc `MOCK_REFUND=permanent` (thất bại ngay) để xem banner hoàn tiền. Với `PAYMENT_DRIVER=zalopay` cổng không biết giao dịch này nên hoàn tiền dừng ngay ở `FAILED` (banner ERR-UC33-08); muốn thử hoàn tiền thì đặt và trả một đơn mới qua ZaloPay sandbox rồi hủy, với `ZALOPAY_REFUND_MODE=mock` vì sandbox chặn API hoàn tiền ([vendor/README.md](design/vendor/README.md#not-covered-by-the-spec)).

Chạy job ngay không cần chờ: `curl -X POST http://localhost:3001/api/v1/internal/jobs/run/<tên-job>`.

### Seed deposit quotes (UC-20, UC-33)

Yêu cầu báo giá của `buyer@vcraft.vn` đã có báo giá từ xưởng của `artisan@vcraft.vn`. Mỗi lần `npm run db:seed` xóa các yêu cầu này cùng đơn và lô tạo từ chúng, rồi tạo lại.

| Code | Quote | Use for |
|---|---|---|
| `YC-2025-0101` | 1.700.000 đồng, cọc 30%, hạn cọc 3 ngày | Chấp nhận, đặt cọc, xưởng bắt đầu sản xuất |
| `YC-2025-0102` | 1.800.000 đồng, cọc 50%, hạn cọc 3 ngày | Đóng cổng rồi thanh toán lại; lùi `deposit_due_at` rồi chạy job `order.expire-deposits` để đơn tự hủy |

### Seed moderation (UC-02 Alt-05, Alt-06)

Mỗi lần `npm run db:seed` đặt lại tên, địa chỉ, ghim của 2 xưởng mẫu và tạo lại dữ liệu dưới. Mở bằng `moderator@vcraft.vn` ở `/admin/moderation`.

| Data | State | Use for |
|---|---|---|
| Xưởng Mây Tre Đan Phú Vinh Gia Truyền: đổi địa chỉ sang Xóm Đình kèm ghim mới | Chờ duyệt | Duyệt (địa chỉ và ghim đổi cùng lúc) hoặc Từ chối |
| Xưởng Đan Lục Bình Hùng Phát: đổi tên | Chờ duyệt | Duyệt hoặc Từ chối, lý do 10–500 ký tự |
| Xưởng Mây Tre Đan Phú Vinh Gia Truyền: đổi tên có năm 1990 | Bị từ chối | Lịch sử "Yêu cầu trước của xưởng" |
| 3 chứng nhận của Xưởng Mây Tre Đan Phú Vinh Gia Truyền, mỗi cái 1 ảnh trong MinIO | 2 Do xưởng cung cấp, 1 BQL đã xác minh | Xác minh (Alt-06) |

## 4. URLs & commands

| URL | Use for |
|---|---|
| <http://localhost:3000> | Web: storefront, `/seller`, `/admin` |
| <http://localhost:3000/login> | Đăng nhập (UC-04) |
| <http://localhost:3000/dev/login> | Đăng nhập nhanh không cần mật khẩu (chỉ dev) |
| <http://localhost:3000/dev/ui> | Xem bộ component |
| `/dev/mock-pay` | Cổng thanh toán giả lập khi `PAYMENT_DRIVER=mock`: đặt đơn ZaloPay sẽ mở trang này để chọn thành công, thất bại hoặc đóng trang (UC-31) |
| `/admin/demo` | Trưởng BQL (`admin@vcraft.vn`) bật chế độ demo rồi tua một đơn đến hạn ([chi tiết](srs/09-portal/01-architecture.md#công-cụ-demo)) |
| <http://localhost:3001/api/docs> | Swagger |
| <http://localhost:3001/api/v1/health/ready> | Kiểm tra API, DB, Storage |
| <http://localhost:9001> | MinIO Console (`vcraft_minio` / `vcraft_minio_password`) |

| Task | Command |
|---|---|
| Chạy Backend + Frontend | `npm run dev` |
| Chạy một bên | `npm run dev:api` · `npm run dev:web` |
| Bật / tắt Docker | `npm run infra:up` · `npm run infra:down` |
| Sau `git pull` có migration mới | `npm run db:deploy` rồi `npm run db:generate` (tạo lại Prisma Client theo `schema.prisma` mới) |
| Xóa DB, nạp lại dữ liệu mẫu | `npm run db:reset` |
| Xem dữ liệu | `npm run db:studio` |
| Kiểm tra trước khi mở PR | `npm run check` |
| Chẩn đoán lỗi | `npm run doctor` |
| Xóa sạch dữ liệu Docker | `npm run infra:destroy` rồi `npm run setup` |
| Dùng ZaloPay sandbox thay cổng giả lập | Trong `backend/.env`: `PAYMENT_DRIVER=zalopay`, điền `ZALOPAY_APP_ID`, `ZALOPAY_KEY1`, `ZALOPAY_KEY2` (lấy theo [vendor/README.md](design/vendor/README.md#not-covered-by-the-spec)), đặt `ZALOPAY_REFUND_MODE=mock` để giả lập riêng bước hoàn tiền, rồi chạy lại API. App demo 554 chỉ cho quét QR bằng app ZaloPay Sandbox trên điện thoại, không nhận thẻ test. Ở máy local ZaloPay không gọi được webhook vào `localhost`; kết quả được tra với cổng khi quay lại trang đơn, khi bấm Kiểm tra lại kết quả và mỗi phút |

## 5. Troubleshooting

| Error | Fix |
|---|---|
| `Docker is not running` | Mở Docker Desktop, đợi **Engine running**, chạy lại `npm run setup`. |
| `port is already allocated`, cổng `5432` bị chiếm | Đổi `POSTGRES_PORT=5433` trong `.env` **và** cổng trong `DATABASE_URL` của `backend/.env`, rồi `npm run infra:up`. |
| Cổng `9000` / `9001` bị chiếm | Đổi `MINIO_PORT`, `MINIO_CONSOLE_PORT` trong `.env` và `MINIO_PORT`, `STORAGE_PUBLIC_BASE_URL` trong `backend/.env`. |
| Web báo **500** khi gọi `/api/v1/...` | API chưa chạy. Chạy `npm run dev` (hoặc `npm run dev:api`). |
| `Invalid environment configuration` | `backend/.env` thiếu biến. So với `backend/.env.example`. |
| `P1001: Can't reach database server` | `npm run infra:up`, rồi `npm run doctor`. |
| Prisma báo drift hoặc đòi reset | `npm run db:reset` (mất dữ liệu dev). |
| API báo thiếu cột sau khi pull | `npm run db:deploy`. |
| Typecheck báo thuộc tính không tồn tại trên model Prisma sau khi pull | `npm run db:generate`. |
| Sau khi pull, `npm run doctor` báo `node_modules out of date`, hoặc web lỗi lạ sau khi nâng phiên bản | Tắt `npm run dev`, rồi `npm run setup` (cài lại đúng phiên bản trong `package-lock.json`). |
| `/dev/login` còn email `xuong.*` | DB tạo trước khi đổi email mẫu. `npm run db:seed` chuyển các xưởng mẫu sang tài khoản `artisan*@vcraft.vn`, không cần reset; tài khoản `xuong.*` cũ còn lại nhưng không có xưởng. Muốn sạch hẳn: `npm run db:reset` (mất dữ liệu dev). |
| `/login` báo sai quá nhiều lần (`ERR-UC04-02`) | Email bị khóa 15 phút sau 5 lần sai. Đợi, hoặc vào `/dev/login`. |
| `/dev/login` báo "Dev login is off" | Thêm `DEV_LOGIN_ENABLED=true` vào `backend/.env`, khởi động lại API. |
| Ảnh upload xong không hiện | `docker compose run --rm minio-init` |
| Windows: hot reload chậm | Để repo ở ổ cục bộ (ví dụ `D:\vcraft`), không để trong OneDrive. Thêm thư mục repo vào exclusion của Windows Defender (PowerShell chạy quyền admin: `Add-MpPreference -ExclusionPath "D:\vcraft"`). |
| Lần đầu mở mỗi trang mất khoảng 1 giây ở dev | Bình thường: dev chỉ biên dịch route khi mở lần đầu; Turbopack lưu cache trong `frontend/.next` nên lần khởi động sau nhanh hơn. Xem tốc độ thật: tắt `npm run dev`, rồi `npm --prefix frontend run build && npm --prefix frontend start` (hai lệnh dùng chung `.next`). |

Vẫn lỗi: chụp kết quả `npm run doctor` gửi nhóm.
