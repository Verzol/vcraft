# Design System — vCraft (Phú Vinh × Arc UI)

> **Trạng thái:** Chính thức (2026-11-26, cập nhật chủ đề mây tre đan 2026-11-28) · **Tham chiếu nền tảng:** [Arc UI (`uiarc.dev`)](https://uiarc.dev/docs/introduction) · **Xem trực tiếp:** <http://localhost:3000/dev/ui> (chỉ ở môi trường dev) · **Thư viện component (file HTML độc lập):** [components.html](components.html)
> **Liên quan:** [Kiến trúc tổng thể](architecture.md) · [Danh mục mã lỗi](error-codes.md) · [Đề bài — Tiêu chí Giao diện (20%)](../overview/problem-statement.md)

---

## 1. Triết lý thiết kế: Tối giản, Tiết chế & Tôn ảnh thủ công

Thiết kế bám sát tinh thần của **Arc UI (`uiarc.dev`)** và **shadcn/ui** (lưới sạch, tương phản rõ, viền `1px` chuẩn xác, chuyển động mượt vừa đủ), kết hợp bảng màu **“Nứa”** (chốt 2026-11-29) theo tỷ lệ **60% giấy nứa · 30% lá tre non · 10% lá sen / xanh trúc**:

- **Ảnh thật làm trung tâm, giao diện lùi lại:** Không dùng nền loang màu, không họa tiết rối, không bo tròn quá đà hay icon màu mè. Nền giấy nứa (`#F2F3E8`) và thẻ trắng ngà (`#FBFBF5`) giữ cho màu vàng ấm của mây tre trong ảnh nổi lên trên nền xanh nhạt.
- **Một hệ chữ hiện đại, chuẩn dấu tiếng Việt:** Thống nhất một bộ chữ **`Be Vietnam Pro`** (`400`, `500`, `600`, `700`, subset `vietnamese`) cho cả tiêu đề, giá tiền và nội dung toàn site + `JetBrains Mono` cho mã định danh/tọa độ. Bật `data-arc-density="comfortable"` trên `<html>` để chữ thoáng, rõ mắt. Không dùng serif cách điệu dễ gãy dấu.
- **Một dấu hiệu nhận diện duy nhất — dải nan:** dải nan mảnh (đường gợn dưới header, vạch tre già → mây mật) đánh dấu “bạn đang ở đây” (vành dưới header, tab đang chọn, mục sidebar đang mở). Mọi thứ khác giữ tĩnh và tiết chế. Xem [mục 9](#9-dải-nan--dấu-hiệu-nhận-diện).
- **Một bộ icon duy nhất:** 100% sử dụng **`Lucide Icons`** (`lucide-react`), nét đều `1.5px`, kích thước chuẩn `16px` / `18px` / `20px`. Tuyệt đối không dùng emoji trong giao diện sản phẩm.
- **Sở hữu toàn bộ mã nguồn qua `foundation.css`:** Mọi component đọc biến CSS semantic. **Chỉ có giao diện sáng**; theme tối đã bỏ (2026-11-29), không thêm lại khi chưa có quyết định mới.

---

## 2. Hệ thống Màu sắc (Semantic Color Tokens)

Bảng màu đặt tên theo cây nứa và lá: lấy cảm hứng từ màu tre trong bảng màu truyền thống Trung Hoa (荷叶绿 lá sen `#1A6840`, 竹绿 xanh trúc `#1BA784`, 墨绿 mực lá) và trang Căn cứ gấu trúc Thành Đô. Không dùng màu nâu cho khối lớn hay chữ.

### 2.1 60% — Nền & bề mặt (giấy nứa)

| Token CSS | Giá trị | Vai trò sử dụng |
|---|---|---|
| `--bg-canvas` | `#F2F3E8` *(Giấy nứa)* | Nền trang tổng thể |
| `--bg-surface` | `#FBFBF5` | Thẻ sản phẩm, thẻ xưởng, bảng, khung form, menu |
| `--bg-subtle` | `#E4E9D6` | Nền khối phụ, header bảng, thanh tab, skeleton, khối “Đặt làm riêng” |
| `--bg-hover` | `#DAE1C9` | Hover của dòng bảng, mục menu, nút phụ |
| `--bg-warm-tint` | `#F6F7EE` | Chân khối xưởng trong giỏ hàng |

### 2.2 30% — Khối lớn (lá tre non)

| Token CSS | Giá trị | Vai trò sử dụng |
|---|---|---|
| `--band-bg` / `--band-fg` | `#CFE0C3` / `#1A3B2E` | **Một khối lớn màu sáng mỗi trang** (trang chủ: các xưởng trong làng). Không dùng khối tối |
| `--band-muted` / `--band-rule` | `#3F5A47` / `#B3C9A5` | Chữ phụ và đường kẻ trong khối |
| `--band-accent` | `#1A6840` | Mục đang chọn trong khối |

### 2.3 10% — Hành động & điểm nhấn (lá sen, xanh trúc)

| Token CSS | Giá trị | Vai trò sử dụng |
|---|---|---|
| `--cta-bg` / `--cta-hover` / `--cta-fg` | `#1A6840` *(Lá sen)* / `#145332` / `#FBFBF5` | **Nút chính**, thanh thông báo trên header |
| `--brand-bamboo` / `--brand-bamboo-soft` | `#1A6840` / `#E1EEDC` | Link, mục đang chọn, focus, trạng thái *Đang đón khách*, avatar chữ cái (nền soft, chữ bamboo) |
| `--accent-jade` | `#1BA784` *(Xanh trúc 竹绿)* | Điểm nhấn trang trí (dải nan, chấm đánh dấu). Không dùng cho chữ |
| `--brand-rattan` / `--brand-rattan-soft` | `#7A6A1E` *(Nứa khô)* / `#EEEDD6` | Nhãn *Đặt làm riêng*, eyebrow, icon xưởng |
| `--rattan-honey` / `--rattan-straw` / `--rattan-shade` | `#D2A266` / `#E9D3A8` / `#A26C33` | **Chỉ để tả chất liệu** mây (bản vẽ, ô màu “Hun mật ong”) |
| `--accent-terracotta` | `#B85634` | Tim yêu thích, nhãn giảm giá |

### 2.4 Chữ & đường viền

| Token CSS | Giá trị | Dùng cho |
|---|---|---|
| `--text-primary` / `--ink-primary` | `#1A3B2E` *(Mực lá 墨绿)* | Tiêu đề, tên sản phẩm, giá, nội dung chính |
| `--text-secondary` | `#4A5E52` | Mô tả phụ, thông tin xưởng |
| `--text-muted` | `#5F6E62` | Thời gian, placeholder, nhãn phụ (AA trên giấy nứa) |
| `--border` / `--border-subtle` / `--border-strong` | `#DEE2CF` / `#E9ECDD` / `#C8CFB4` | Viền card, bảng; viền input và nút phụ |

### 2.5 Màu trạng thái nghiệp vụ (Semantic Status)

| Trạng thái | Text / Icon | Nền Badge | Viền | Áp dụng trong vCraft |
|---|---|---|---|---|
| **Success** | `#1F6442` | `#EDF6F0` | `#CBE6D5` | *Đang hoạt động*, *Đang đón khách*, *Đã thanh toán*, *Hoàn tất*, *Đã xuất xưởng* |
| **Warning** | `#9A580C` | `#FEF6E7` | `#F4D9A6` | *Chờ xác nhận (72h)*, *Chờ thanh toán (15p)*, *Chờ đặt cọc*, *Đang xử lý hoàn tiền* |
| **Danger** | `#B42318` | `#FEF1F0` | `#F6C8C4` | *Đã hủy*, *Bị từ chối*, *Hết hạn*, *Hoàn tiền FAILED*, *Đã khóa* |
| **Info** | `#1E4E8C` | `#EFF5FC` | `#C7DCF5` | *Đang sản xuất*, *Đang giao*, *Tin nội bộ* |
| **Neutral** | `#57534E` | `#F2EFE9` | `#E2DCD2` | *Nháp*, *Ẩn*, *Tạm ngừng*, *Không đón khách*, *Đã đóng* |

---

## 3. Typography & Iconography

| Vai trò | Font chữ | Weight & Tracking | Ứng dụng |
|---|---|---|---|
| **Heading / Display & Giá tiền** | `Be Vietnam Pro` | `600`, `700` · `-0.02em` (`tabular-nums` cho giá) | Hero, tiêu đề trang, tên xưởng/SP và **giá tiền VND** (`285.000 ₫`, `42.500.000 ₫`) — sắc nét, gọn, thẳng cột trong bảng |
| **Body & UI** | `Be Vietnam Pro` | `400`, `500`, `600` | Nội dung đọc, menu, nút bấm, form, bảng dữ liệu, thông báo — đồng nhất một họ chữ toàn trang |
| **Mã định danh & Tọa độ** | `JetBrains Mono` | `400`, `500` (`tabular-nums`) | Chỉ dùng cho mã kỹ thuật (`MH-2026-0042`, `DR-`, `YC-`, `LO-`), tọa độ bản đồ và đồng hồ đếm ngược 15p — **không dùng cho giá tiền** |
| **Icon hệ thống** | `Lucide Icons` | Stroke `1.5px` | Toàn bộ icon (tìm kiếm, giỏ hàng, chuông, bản đồ, QR, cảnh báo). Không dùng emoji |

### Thang cỡ chữ chuẩn (Tailwind Type Scale + `data-arc-density="comfortable"`)

- `heading-1`: `text-4xl` → `text-5xl` → `text-6xl` (`36px / 48px / 60px`) / line-height `1.12` — Hero Trang chủ (UC-06)
- `heading-2`: `text-3xl` → `text-4xl` → `text-5xl` (`30px / 36px / 48px`) / `1.12` — Tiêu đề khối lớn
- `heading-3`: `text-2xl` → `text-3xl` → `text-4xl` (`24px / 30px / 36px`) / `1.12` — Tiêu đề mục
- `title-1` / `title-2`: `text-xl` (`20px`) / `text-lg` (`18px`) — Tên danh mục, tên bài viết, tiêu đề thẻ nổi bật
- `body-7` (Lead): `text-lg` (`18px`) / `28px` — Đoạn dẫn Hero & khối nổi bật
- `body-1..3`: `text-base` (`16px`) / `24px` — Nội dung đọc, mô tả, menu điều hướng, nút chính
- `body-4..6` / `caption-1..2`: `text-sm` (`14px`) / `20px` — Bảng dữ liệu, eyebrow, nhãn phụ, chú thích
- `caption-3..5`: `text-xs` (`12px`) / `16px` — Badge, nhãn nhỏ tối thiểu (không dùng cỡ nhỏ hơn `12px`)

Trang chủ dùng đúng cùng bộ chữ `Be Vietnam Pro` và hệ named text styles (`heading-1` … `caption-5`) trong `components/storefront/home/home.module.css`.

---

## 4. Bo góc, Khoảng cách & Chuyển động (Arc UI Patterns)

- **Khoảng cách (Spacing):** Hệ lưới `4px` (`4, 8, 12, 16, 20, 24, 32, 48, 76px`). Container Storefront tối đa `1360px`, đặt bằng biến `--page-max` (dùng `max-w-[var(--page-max)]`, không viết số cứng); cột đọc tin tức (UC-28) & trang QR (UC-17) tối đa `720px`.
- **Con trỏ chuột:** mọi thứ bấm được (link, nút, tab, mục menu, chip lọc, checkbox, switch) hiện con trỏ bàn tay; thứ đang bị tắt hiện `not-allowed`. Quy tắc chung nằm trong `src/app/globals.css`, không cần thêm `cursor-pointer` từng chỗ.
- **Bo góc tiết chế:**
  - `--radius-xs: 6px` (Badge, Tag, Checkbox)
  - `--radius-sm: 10px` (Button, Input, Dropdown item)
  - `--radius-md: 14px` (Card sản phẩm, Dropdown menu, Popover thông báo, Bảng)
  - `--radius-lg: 20px` (Hero banner, Modal)
- **Dropdown & Notification Center chuẩn Arc UI (`@uiarc/dropdown-menu`):**
  - Mở mượt với hiệu ứng spring `scale(0.97) translateY(-6px) → scale(1) translateY(0)` và thanh nền trượt (**gliding hover highlight**) lướt theo từng mục khi di chuột.
  - **Kiểu “Gọn” (chốt 2026-11-28), dùng chung cho dropdown và menu tài khoản:** dòng `38–40px`, chữ `14.5px`, icon đơn sắc `18px`, khung bo `--radius-lg`, thanh trượt nền `--bg-subtle`. Nút mở dropdown cao `40px`.
  - Lựa chọn hiện tại (thứ tự sắp xếp, chế độ xem) truyền `selected: true`: chữ đậm vừa + dấu tích Tre già bên phải.
  - Mục xóa/hủy truyền `destructive: true` và `separatorBefore: true`: chữ và icon đỏ, thanh trượt nền đỏ nhạt, đứng cuối sau đường kẻ.
  - Sắp xếp/lọc mở từ mép trái (`align="start"`); menu thao tác của dòng bảng mở từ mép phải (mặc định).
  - **Trung tâm thông báo (UC-29)** — `components/layout/notification-bell.tsx`, dữ liệu qua `hooks/use-notifications.ts`:
    - Chuông có số chưa đọc màu Mây hun; lắc nhẹ một lần khi có thông báo mới (tắt khi người dùng chọn giảm chuyển động).
    - Kiểu “Gọn” như menu tài khoản: khung rộng `360px`, cao tối đa `520px` (điện thoại: full ngang), 10 thông báo mới nhất. Đầu khung: tiêu đề 15px, “x mới”, nút `Đọc hết`.
    - Chip lọc: `Tất cả`, `Chưa đọc`, và theo khu vực `Mua hàng / Bán hàng` khi tài khoản có hơn một khu vực (Artisan). Admin chỉ nhận nhãn `Quản trị` (BR-8).
    - Nhóm theo ngày `Hôm nay / Hôm qua / Trước đó` (giờ UTC+7). Mỗi dòng: icon đơn sắc 18px tô màu theo loại đối tượng (đơn mua sẵn = Tre già, đơn đặt riêng & báo giá = Mây hun, hồ sơ = Info, gian hàng = Tre già, tin = trung tính), tiêu đề 14px (đậm khi chưa đọc), 2 dòng nội dung 13px, nhãn khu vực có màu, thời gian tương đối, mã đối tượng (`MH-…`, `YC-…`, `DR-…`) và chấm chưa đọc Mây hun. Không tô nền dòng chưa đọc.
    - Mở khung không đánh dấu đã đọc; bấm vào dòng mới đánh dấu và đi tới đúng màn hình đích (`notificationHref` trong `lib/notifications.ts`).
    - Làm mới mỗi 60 giây và khi quay lại tab. Khi API UC-29 chưa có (trả `404`) ở môi trường dev, khung hiện dữ liệu mẫu và ghi “Dữ liệu mẫu · chờ API UC-29” ở chân.
- **Bảng dữ liệu quản trị (Portal Data Table):** dùng `table-layout: fixed` với độ rộng cột mặc định gọn, có tay kéo chỉnh độ rộng ở mép phải header (nhấp đúp đặt lại). Nút sao chép trong ô (Email, SĐT, mã đơn/lô) ẩn mặc định và chỉ hiện khi rê chuột vào ô, focus bằng bàn phím hoặc trên màn hình cảm ứng; khi bấm đổi icon sang dấu tích xanh tại chỗ (không bắn toast). Xem mẫu chạy thử ở [components.html#bang-du-lieu](components.html).
- **Đổ bóng siêu nhẹ:**
  - Bóng đổ pha màu khói nâu (`rgba(43, 33, 25, …)`), không dùng xám trung tính.
  - `--shadow-xs`: `0 1px 2px rgba(43, 33, 25, 0.05)`
  - `--shadow-sm`: `0 2px 8px -2px rgba(43, 33, 25, 0.08), 0 1px 2px rgba(43, 33, 25, 0.04)`
  - `--shadow-md`: `0 14px 32px -8px rgba(43, 33, 25, 0.16), 0 2px 6px rgba(43, 33, 25, 0.05)` (Popover, Modal)
- **Chuyển động & Chuyển trang 3 lớp (Calm Motion):** `160ms–220ms cubic-bezier(0.22, 1, 0.36, 1)` cho hover/popover/tab; tôn trọng `prefers-reduced-motion`.
  - **Lớp 1 (`0ms`):** `RouteProgressBar` (`components/layout/route-progress-bar.tsx`) chạy dải nan `2.5px` (`--nan-weave`) ở đỉnh viewport ngay khi bấm link nội bộ.
  - **Lớp 2 (`160ms`):** `PageEnter` (`components/layout/page-enter.tsx`) bọc `{children}` trong `<main>` của `PortalShell` và `StorefrontLayout`, chỉ chạy `translateY 4px → 0` bằng CSS (`.page-enter` trong `globals.css`). Không làm mờ dần (`opacity`), để trang mới đọc được ngay từ khung hình đầu; header và sidebar giữ đứng yên.
  - **Lớp 3 (Trạng thái chờ dùng chung):** `<LoadingState size="screen|section|inline" />` (`components/layout/loading-state.tsx`) — vòng xoay mảnh màu lá sen (`--brand-bamboo`) kèm nhãn ngắn, dùng thống nhất cho kiểm tra quyền (`AuthGate`/`SellerGate`/`AdminGate`), `loading.tsx` của cả 3 khu vực và tải dữ liệu lần đầu trong bảng/thẻ. Khi đổi tab trong cùng trang (như `AccountProfilePage`), giữ cố định chiều cao khung ngoài để chân trang không giật.

---

## 5. Kiến trúc Component (`Arc UI` + Domain)

Không dùng các control mặc định thô của trình duyệt (`<input type="date">`, `<select>`). Toàn bộ UI dùng chung 1 bộ component:

- **`src/components/arc/*` (Arc UI, mã nguồn chép vào repo qua `shadcn` CLI, đã cài sẵn):** `button`, `tabs`, `segmented-control`, `dropdown-menu`, `user-menu`, `popover`, `avatar`, `toast-stack`, `select`, `combobox`, `chip-group`, `date-picker` (+ `calendar`), `number-field`, `money-input`, `phone-input`, `input`, `textarea`, `search-field`, `switch`, `checkbox`, `radio-cards`, `badge`, `card`, `alert`, `empty-state`, `skeleton`, `dialog`, `bottom-sheet`, `timeline`, `file-dropzone`.
- **`src/components/brand/*`:** `WeaveMark`, `BrandLockup` (logo dải nan).
- **`src/components/layout/*`:** `StorefrontHeader`, `PortalShell` (Seller & Admin), `AccountMenu`, `NotificationBell` và các slot dùng chung.
- **`src/components/domain/*`** (mỗi người tự thêm): `ProductCard`, `WorkshopCard`, `VisitingHoursWidget`, `TraceTimeline`, `QuoteCompareTable`, `StatsOverview`.

### 5.1 Chủ đề Arc UI cho vCraft

Arc chỉ đọc biến CSS ngữ nghĩa của riêng nó (`--background`, `--surface`, `--accent`, `--radius-control`…). Thứ tự nạp trong `src/app/globals.css`:

1. `components/arc/foundation.css` — mặc định của Arc.
2. `styles/foundation.css` — token vCraft (bảng ở mục 2).
3. `styles/arc-theme.css` — trỏ toàn bộ token Arc về token vCraft: `--accent` = Lá sen (switch, checkbox, focus), nút `primary` = Lá sen, `--tone-amber` = Nứa khô, bo góc `10 / 14 / 20px`, font `Be Vietnam Pro`.
4. `styles/weave.css` — tiện ích dải nan.

Đổi màu hay bo góc thì sửa token, **không sửa file trong `components/arc/`**.

### 5.2 Thêm hoặc cập nhật component Arc

```bash
cd frontend
npx shadcn@latest add @uiarc/<tên>      # ví dụ @uiarc/pagination
```

- Sau khi thêm: chạy `npm run typecheck`. Arc có thể cần `lucide-react` bản mới.
- Arc viết sẵn chữ tiếng Anh mặc định (`placeholder="Select a date"`, `label="Add files"`…). Luôn truyền chữ tiếng Việt qua props.
- Các chỗ vCraft đã sửa trong mã Arc (đều đánh dấu `vCraft:`), cần giữ lại khi cài đè: `tabs/tabs.module.css` (dải nan dưới tab đang chọn), `timeline/timeline.tsx` (chữ “Hôm nay”, “x phút trước”), `avatar/*` và `user-menu/*` (chữ viết tắt 2 ký tự Họ + Tên qua `lib/avatar-style.ts` — “Nguyễn Văn Vinh” → “NV”; 4 gradient trầm tự nhiên theo hash tên, chữ trắng ngà `#FBFBF5`, căn giữa quang học bằng `text-box-trim: trim-both; text-box-edge: cap alphabetic`), `user-menu/*` (chữ tiếng Việt, `current` cho mục đang ở, cỡ chữ kiểu “Gọn” ở cuối file CSS), `dropdown-menu/*` (`selected` có dấu tích, `align`, `ariaLabel`, cỡ chữ kiểu “Gọn” ở cuối file CSS), `toast-stack/*` (vị trí `top-right`/`top-center` xếp chồng từ trên xuống, biến `--toast-right`, kiểu gọn: icon màu không có ô nền, nhãn “Đóng thông báo”).
- **Menu tài khoản** (`components/layout/account-menu.tsx`) dùng Arc `UserMenu` với kiểu “Gọn”: nút avatar 44px (avatar 38px, viền Tre già khi mở); khung `272px`; phần đầu avatar 40px, họ tên font tiêu đề 15px, nhãn vai trò dạng chip viền Mây mật, email; lối tắt theo vai trò dòng 40px (Artisan: Kênh Xưởng, Đơn mua của tôi, Yêu cầu báo giá, Sản phẩm yêu thích, Tài khoản của tôi; Admin: Trang quản trị, Tài khoản của tôi); mục của khu vực đang ở in đậm (`current`, `aria-current="page"`); `Đăng xuất` ở cuối, chỉ đỏ khi rê chuột/chọn, hiện vòng quay đến khi đăng xuất xong. Dưới `640px` mở thành bottom sheet, dòng 50px. Không bật chuyển giao diện sáng/tối (`showTheme={false}`). Storefront chỉ hiện avatar, Seller/Admin hiện avatar + tên (`<AccountMenu showName />`).
- Xem và thử trực tiếp cả hai menu ở `/dev/ui`, mục “Menu tài khoản & dropdown”.
- **Giỏ hàng (UC-30)** — ba lớp, mỗi lớp một việc (tham khảo Tiki, Shopee, Shopify):
  - **Thêm vào giỏ** → thẻ nhỏ thả xuống từ icon giỏ (`layout/header-cart-badge.tsx`), rộng `340px`: ảnh, tên, `giá × số lượng`, xưởng và số món/tạm tính của xưởng đó trong giỏ, hai nút `Xem giỏ hàng (n)` (mở ngăn giỏ) và `Thanh toán` (sang `/cart`). Người mua ở lại trang; thẻ tự đóng sau 5 giây, không đóng khi đang rê chuột hoặc focus. Icon giỏ nảy nhẹ. **Không tự mở ngăn giỏ khi thêm.**
  - **Ngăn giỏ** (`storefront/cart-drawer.tsx`, rộng `420px`) chỉ mở khi người mua bấm icon giỏ hoặc `Xem giỏ hàng`: món nhóm theo xưởng, đổi số lượng, xóa, nhóm Không khả dụng, nút `Xem giỏ hàng & thanh toán`.
  - **Trang `/cart`** (`storefront/cart-page.tsx`): mỗi xưởng một khối có ô chọn tất cả (có trạng thái chọn một phần), ô chọn từng món, cột Đơn giá / Số lượng / Thành tiền từ `md`, chân khối `Tạm tính (k món)` + `Mua hàng` (mỗi lần một xưởng, BR-4); nhóm Không khả dụng ở cuối kèm lý do; cột phải giải thích cách mua (mỗi đơn một xưởng, phí giao tính ở bước thanh toán, COD/ZaloPay, thêm giỏ chưa giữ hàng).
  - **Kiểm duyệt** (`/admin/moderation`, `components/portal/moderation/`): tiêu đề "Kiểm duyệt", `Tabs` chọn loại (Hồ sơ bán hàng · Đổi thông tin xưởng · Chứng nhận của xưởng, lưu ở `?type=`), dưới mỗi loại một `SegmentedControl` trạng thái có số đếm. Đổi thông tin xưởng: bảng 3 cột Trường · Hiện tại · Đề nghị, ô đề nghị có thay đổi tô nền `--status-warning-bg`, ghim hiện `MapPinPreview` (slot của UC-25/26) kèm tọa độ và link Google Maps; Duyệt và Từ chối đều mở `Dialog`. Chứng nhận: lưới thẻ ảnh; bấm mở `Dialog` rộng `min(880px, 94vw)` xem ảnh lớn rồi Xác minh. `Dialog` đặt độ rộng bằng `width`, nên muốn hộp rộng hơn dùng `!w-[…]`, không dùng `max-w`.
  - **Trang `/checkout`** (`storefront/checkout/checkout-page.tsx`): cột trái là một khối chia 2 phần đánh số: `1 Giao hàng` (phương thức giao, địa chỉ xưởng khi nhận tại xưởng, người nhận) và `2 Thanh toán` (2 thẻ `RadioCards` cạnh nhau, ghi chú cho xưởng thu gọn thành link `+ Thêm ghi chú cho xưởng`). Xưởng chỉ có một phương thức giao thì hiện một dòng, không hiện ô chọn. Cột phải sticky: tên xưởng, danh sách món, tiền hàng, phí giao, tổng và nút `Đặt hàng`. Thẻ ZaloPay dùng logo chính thức `public/brand/zalopay.svg` (lấy từ zalopay.vn), không vẽ lại hay đổi màu.
  - **Đơn hàng** (`components/order/order-list.tsx`, `order-detail.tsx`, `order-progress.tsx`, dùng chung cho `/orders` của người mua và `/seller/orders` của xưởng):
    - **Danh sách:** luôn rộng hết vùng nội dung; các cột co giãn theo tỉ lệ, chỉ khoảng cách bên trong thay đổi. Tiêu đề trang bên trái, ô "Tìm đơn" bên phải cùng hàng (mã đơn, sản phẩm, người nhận hoặc xưởng; phần khớp được tô đậm trong dòng); bên dưới một hàng `ChipGroup` chọn một (dưới `lg` đổi thành `Select` + ô tìm). Từ `lg` danh sách là bảng gọn 5 cột có hàng tiêu đề: Sản phẩm (ảnh, tên món đầu +n, mã và ngày đặt) · Người nhận hoặc Xưởng · Giao hàng (kèm khu vực, icon ghi chú) · Thanh toán (cách và trạng thái) · Tiến trình (`MiniTracker`: chấm đã qua tô đặc, chấm tiếp theo viền, đơn bị từ chối hoặc hủy thì chấm xám và nhãn đỏ, kèm "… trước") · Tổng tiền (kèm hạn xác nhận của xưởng, dưới 24 giờ thì đỏ). Mỗi ô 2 hàng chữ, hàng phụ màu muted. Dưới `lg` mỗi đơn thành thẻ xếp dọc, tên món tối đa 2 dòng.
    - **Chi tiết:** cột trái một khối chia phần (món, giao hàng và thanh toán). Cột phải sticky "Tiến trình đơn hàng": workflow dọc theo các mốc Đặt hàng → (Thanh toán) → Xưởng xác nhận → (Bắt đầu giao) → Đã giao / Bàn giao tại xưởng → Hoàn tất, mốc đã qua có giờ và người làm, mốc hiện tại ghi "Đang ở bước này" và việc đang chờ, mốc kết thúc sớm màu đỏ kèm lý do; bên dưới là nút của bước tiếp theo. Trên mobile khối này đứng trước chi tiết.
    - **Xác nhận:** mọi thao tác đổi trạng thái mở `Dialog` nói rõ hệ quả trước khi gửi; đơn COD tích "Đã thu đủ {số tiền} tiền mặt" ngay trong hộp Đã giao. Từ chối mở `Dialog` nhập lý do (10–500 ký tự).
    - **Hủy đơn** (UC-33, `order-cancel-slot.tsx`): nút ghost "Hủy đơn" dưới nút của bước tiếp theo, chỉ hiện khi `canCancel`. `Dialog` nêu tổng thanh toán, việc trả hàng và việc hoàn tiền trong một khối viền; Buyer có ô lý do không bắt buộc, xưởng có ô lý do bắt buộc và danh sách món với `NumberField` "Trả về" (0 đến số đã đặt, mặc định đủ), món có hàng hỏng hiện "Hư hỏng n" màu đỏ. Nút xác nhận `danger` "Xác nhận hủy". Banner hoàn tiền ở đầu trang: đang xử lý (info), đã hoàn (success), thất bại (danger, kèm mã đơn).
    - **Hủy đơn đặt riêng** (UC-33, `custom-order-cancel.tsx`): `CustomOrderCancelButton` là nút ghost "Hủy đơn", hoặc "Yêu cầu hủy đơn" khi Buyer xem đơn Đang sản xuất. `CustomOrderCancelNotice` đặt dưới tiêu đề đơn: yêu cầu đang chờ (Buyer: info và nút Rút yêu cầu hủy; xưởng: warning và hai nút Đồng ý hủy, Từ chối), lý do bị từ chối, cọc được giữ, tình trạng hoàn cọc. Hộp Đồng ý của đơn đã đặt cọc có `RadioCards` Giữ cọc (mặc định) hoặc Hoàn cọc.
  - Số lượng: nút `−` dừng ở 1 (bỏ món dùng nút xóa), ô số gõ được, kiểm tra khi rời ô: vượt số còn bán thì hạ về số còn bán và báo `ERR-UC30-01` ngay dòng đó; còn ≤ 5 thì hiện “Chỉ còn n sản phẩm”.
  - Xóa món (ngăn giỏ và `/cart`): **không dùng toast**. Dòng món thu lại thành một dòng mỏng ngay chỗ cũ: `✓ Đã xóa <tên món>` và nút chữ `Hoàn tác` (`UndoRow` trong `storefront/cart-line.tsx`). Dòng này giữ 5 giây (`UNDO_MS`) hoặc đến khi đóng ngăn; bấm `Hoàn tác` thì món quay lại đúng chỗ cũ. Xóa món cuối cùng thì dòng `Hoàn tác` nằm trên khung giỏ trống.
  - Icon giỏ đếm **số dòng món** (từ 100 hiện “99+”). Admin không thấy icon giỏ (BR-9).
  - Không có biến thể màu/kích thước (BRD 02), không có miễn phí vận chuyển chung (phí giao do từng xưởng đặt, UC-07/UC-31), chỉ COD và ZaloPay.
- **Yêu thích** (ngoài phạm vi MVP1 theo BRD 02, chỉ lưu trên trình duyệt):
  - Bấm tim trên thẻ sản phẩm hoặc xem nhanh: toast `Đã lưu vào yêu thích`; bỏ lưu là toast có `Hoàn tác` 5 giây. Mới lưu đứng đầu danh sách.
  - Bỏ lưu trong ngăn Yêu thích: không dùng toast; dòng `✓ Đã bỏ <tên>` và `Hoàn tác` nằm ngay chỗ cũ, giống xóa món trong giỏ.
  - Bấm tim trên header mở **ngăn Yêu thích** (`storefront/wishlist-drawer.tsx`), cùng khung với ngăn giỏ (`storefront/side-drawer.tsx`). Mỗi dòng: ảnh, xưởng, tên (bấm để xem nhanh), giá, tim đỏ để bỏ lưu và một nút theo tình trạng: `Thêm vào giỏ` · `Trong giỏ (n)` (bấm mở ngăn giỏ) · `Đặt làm riêng` (sản phẩm chỉ nhận đặt riêng) · `Hết hàng`. Thêm từ ngăn này không hiện thẻ ở icon giỏ (nút tự đổi trạng thái).
  - Chân ngăn: `Xem trang yêu thích` → `/wishlist`, lưới thẻ sản phẩm giống trang danh mục.
- `src/components/arc/**` không chạy ESLint (mã vendor), vẫn được kiểm tra kiểu.
- **Đăng nhập, đăng ký** (UC-03, UC-04), chốt 2026-11-30, dựa trên khối `signup-form` của Arc:
  - Layout nhóm route `app/(storefront)/(auth)/` (`AuthLayout` trong `components/account/auth-shell.tsx`): màn từ `lg` chia hai cột, trái là ảnh làng nghề bo góc `--radius-lg`, cao cố định `600px`, dính khi cuộn; phải là thẻ form rộng tối đa `420px`, cột cao tối thiểu bằng ảnh và căn giữa theo chiều dọc. Màn hẹp hơn chỉ hiện form.
  - Ảnh tự đổi sau 6 giây, chuyển mờ dần kèm phóng chậm; câu trích chữ trắng trên nền phủ màu `--ink-primary`. Dưới câu trích là bộ điều khiển trình chiếu dùng chung (chấm, tạm dừng, ‹ ›). Rê chuột vào thì dừng. Bật giảm chuyển động thì bỏ hiệu ứng phóng.
  - Một thẻ `AuthCard` (`components/account/auth-card.tsx`) chứa cả hai form. Bấm `Đăng ký` / `Đăng nhập` trong thẻ thì đổi URL bằng `history.pushState` (giữ `?next=`, nút Quay lại của trình duyệt vẫn dùng được), form mới trượt ngang kèm mờ nhẹ (đăng ký vào từ phải, đăng nhập vào từ trái) và thẻ co giãn chiều cao theo lò xo. Bật giảm chuyển động thì chỉ mờ dần.
  - Tiêu đề và câu phụ có đường kẻ mảnh `--border` bên dưới. Các ô cách nhau `14px`. Nút chính dùng màu hành động của khu mua hàng `--cta-bg`, chữ `15px` đậm. Ô đồng ý điều khoản thẳng mép trái với các ô nhập.
  - Kiểm tra form (áp dụng cho mọi form): ô có nội dung thì báo lỗi khi người dùng rời ô; ô trống chỉ báo khi bấm gửi; lỗi đã hiện thì cập nhật theo từng phím. Bấm gửi thì kiểm tra tất cả và đưa con trỏ vào ô sai đầu tiên. Lỗi dùng dòng lỗi có sẵn của `Input` Arc (mở ra mượt). Ô mật khẩu khi đăng ký có một dòng cố định bên dưới: lúc thường là danh sách điều kiện tự tích (`8–64 ký tự` · `Có chữ` · `Có số`), khi sai thì đổi sang câu lỗi ERR-UC03-02. Lỗi không gắn với ô nào (sai email hoặc mật khẩu, lỗi hệ thống) mở ra ngay trên nút gửi.
  - Header của khách chỉ có một nút `Đăng nhập`; khách đổi sang đăng ký trong thẻ. Chân trang có link `Điều khoản sử dụng` (`/terms`).
- **Điều khiển trình chiếu ảnh** (`components/storefront/slide-controls.tsx`, chốt 2026-11-30): dùng chung cho hero trang chủ và khung đăng nhập, đăng ký. Nằm trên ảnh, màu trắng trên mép tối: các chấm (chấm đang hiện dài `28px`, chấm khác `6px`, vùng bấm `24px`) và nút tròn viền mảnh `36px` (tạm dừng khi ảnh tự chuyển, ‹ ảnh trước, › ảnh sau). Chấm đang hiện tự tô đầy trong thời gian của ảnh, tô xong thì sang ảnh sau. Điện thoại ẩn nút ‹ ›, khách vuốt ảnh.
- **Toast** (thông báo nổi sau một thao tác) — chốt 2026-11-28: **góc trên phải, ngay dưới header** (`<ToastStack position="top-right" />` trong `providers/app-providers.tsx`). Khoảng cách từ đỉnh màn hình là biến `--toast-top` trong `app/globals.css` (Storefront `120px`, Kênh Xưởng/Trang quản trị `76px`); trang nào có header khác chiều cao thì sửa biến này, không sửa Arc.
  - Kiểu gọn (chốt 2026-11-29): thẻ trắng rộng `320px`, một dòng cao khoảng `42px`. Icon `18px` không có ô nền, màu theo loại: `success` Tre già (✓), `error` đỏ (✕), `warning` Mây hun (⚠), `info` xanh (i). Tiêu đề `14px` đậm vừa (500), mô tả `13px`; nút hành động (ví dụ `Hoàn tác`) viền và chữ Tre già, nằm cùng dòng với tiêu đề (chỉ xuống dòng khi toast hẹp dưới `17rem`).
  - Khi ngăn bên phải (giỏ hàng, yêu thích) đang mở: toast có từ trước bị tắt; toast mới không che nội dung ngăn. Màn từ `900px` trở lên: toast nằm bên trái ngăn (biến `--toast-right`). Màn hẹp hơn: toast nằm trên cùng, phủ dòng tiêu đề của ngăn (`--toast-top: 12px`). `SideDrawer` gắn `data-drawer-open` lên `<html>`; quy tắc nằm trong `app/globals.css`.
  - Toast mới trượt từ trên xuống, toast cũ lấp ló bên dưới; rê chuột hoặc `Alt+T` để mở cả chồng. Tự tắt sau 2,5 giây (lỗi và cảnh báo lâu hơn 1,6 lần, tức 4 giây; toast có nút hành động như `Hoàn tác` truyền `duration: 5000`). Vuốt sang phải để tắt.
  - Gọi `useToastStack().toast({ type, title, description?, action?, duration? })`. Thêm vào giỏ **không** dùng toast (có thẻ riêng ở icon giỏ). Thao tác trong một danh sách (xóa món trong giỏ, bỏ lưu trong ngăn Yêu thích) cũng không dùng toast mà báo ngay tại dòng đó.

### Quy ước hiển thị 4 kiểu Phản hồi & Lỗi (Đồng bộ [error-codes.md](error-codes.md) & Arc UI)

1. **`Inline`:** Chữ đỏ `--danger` (`13.5px`) ngay dưới ô input lỗi hoặc khối thử lại gọn tại vùng tải lỗi.
2. **`Toast Stack` (chuẩn `@uiarc/toast-stack`, đặt giữa phía dưới):** Trượt lên từ cạnh dưới màn hình, hỗ trợ xếp lớp & xòe quạt khi di chuột (Tuck & Fan-out), morph `loading → success` (`350ms`), nút hành động ngắn (`Xem giỏ`, `Hoàn tác`, `Tải lại`), và thời lượng tự đóng phân tách rõ theo mức độ (tự dừng đếm khi di chuột vào):
   - **Thao tác thường / Thành công (`ok`):** **`1.8s`** — gọn nhanh, không cản mắt.
   - **Cảnh báo (`warn`):** **`3.5s`**.
   - **Mã lỗi nghiệp vụ / hệ thống (`err` — `ERR-UC*`, `ERR-SYS*`):** **`6.0s`** (để lâu hơn hẳn để người dùng kịp đọc rõ mã lỗi và bấm nút xử lý, kèm nút đóng chủ động).
3. **`Banner` (Alert neo ngữ cảnh):** Thanh cảnh báo đặt ngay đầu trang chi tiết đơn / checkout (không đẩy Header của Landing Page), **không tự biến mất** — dùng cho đếm ngược 15 phút thanh toán (`ERR-UC31-05`), hoàn tiền đang thử lại (`ERR-UC33-06`) hoặc hoàn tiền `FAILED` (`ERR-UC33-08`).
4. **`Trang lỗi`:** Empty state tối giản cho `403`/`404` kèm nút quay lại trang hợp lệ.

---

## 6. Ba Layout Shell của Ứng dụng

1. **Storefront Shell (Khu mua hàng):** Header 1 hàng gọn (Logo vCraft, 5 mục điều hướng chính, ô tìm kiếm, Giỏ hàng, Chuông thông báo, Tài khoản / Kênh người bán) + Footer.
2. **Seller Portal Shell (Kênh người bán):** Sidebar trái `240px` + Header trạng thái gian hàng (UC-13) + vùng nội dung quản lý sản phẩm, lô QR, báo giá, đơn hàng.
3. **Admin Portal Shell (Trang quản trị):** Sidebar trái động theo `admin_grants` (UC-34) + vùng giám sát giao dịch (UC-35), kiểm duyệt (UC-02), danh mục (UC-12), tin tức (UC-27).

---

## 7. Quy tắc Responsive (Mobile-First & Đa thiết bị)

### 7.1 Breakpoints chuẩn (Tailwind CSS)

| Breakpoint | Kích thước | Bố cục lưới & Padding container |
|---|---|---|
| **Mobile (`default`)** | `< 640px` | 1 cột (`padding: 16px`); lưới sản phẩm 2 cột nhỏ hoặc 1 cột lớn; Hero tối giản nút full-width |
| **Tablet dọc (`sm` / `md`)** | `640px – 1023px` | 2 cột (`padding: 20px`); Sidebar Portal thu thành Drawer trượt trái |
| **Desktop (`lg`)** | `1024px – 1279px` | 3 cột sản phẩm, 2 cột đối chiếu, Sidebar Portal cố định `256px` |
| **Wide (`xl`)** | `≥ 1280px` | Container tối đa `1360px` (`--page-max`) căn giữa (`padding: 24px`), lưới thống kê 4 cột |

### 7.2 Quy tắc chuyển đổi hành vi trên Mobile (`< 768px`)

1. **Điều hướng & Dropdown (Arc UI Mobile Adaptation):**
   - Header Storefront gom các mục menu vào nút Drawer; `User Menu` và `Select` dài chuyển sang **Bottom Sheet** trượt từ dưới lên để dễ bấm bằng ngón cái.
   - `Top-Center Toast Stack` giữ `width: calc(100vw - 24px)` ở `top: 72px`, không bị tràn mép màn hình.
2. **Kích thước vùng chạm (Touch Targets) & Form:**
   - Mọi nút bấm, mục dropdown, ô ngày trong Calendar và nút stepper `− / +` tối thiểu **`40px–44px`** chiều cao.
   - Mọi `<input>` trên mobile giữ **`font-size ≥ 16px`** để ngăn trình duyệt iOS tự động zoom khi focus.
3. **Trang QR Truy xuất nguồn gốc (UC-17 — Ưu tiên Mobile tuyệt đối):**
   - Thiết kế cột đơn `max-width: 720px`, ảnh mốc sản xuất hiển thị lớn toàn chiều ngang (`aspect-ratio: 4/3`), lazy-load từng mốc và hỗ trợ chạm mở Lightbox toàn màn hình.
4. **Bảng dữ liệu (UC-20, UC-32, UC-35):**
   - Bảng so sánh báo giá (UC-20) hỗ trợ cuộn ngang mượt kèm ghim cột tên xưởng bên trái (sticky first column) trên mobile; danh sách đơn hàng/hồ sơ chuyển sang dạng **Stacked Card** khi `< 768px`.
5. **Bản đồ làng nghề (UC-25, UC-26):**
   - Trên mobile, bản đồ chiếm `calc(100dvh - 68px)`, popup thông tin xưởng khi bấm pin mở dạng **Bottom Sheet** trượt lên thay vì popup nhỏ đè lên bản đồ.

---

## 8. Năm mẫu Page Layout chuẩn cho toàn bộ 35 UC

Cả 3 thành viên bám đúng 5 khung bố cục dưới đây để mọi màn hình trong dự án đồng nhất tuyệt đối:

| Mẫu Layout | Cấu trúc khung (Desktop → Mobile) | Áp dụng cho các UC |
|---|---|---|
| **L1 — Exhibition Landing** | `max-w-[var(--page-max)]` (1360px) · Hero ảnh tự chuyển → Danh mục + sản phẩm mới → Khối lớn màu lá tre non (30%) → Dải đặt làm riêng → Tin ngắn → Footer | `UC-06` (Trang chủ) |
| **L2 — Catalog & Filter Grid** | `max-w-[var(--page-max)]` (1360px) · Header trang + Thanh tìm kiếm/Chip lọc/Sort dropdown → Lưới 3 cột (`lg`) / 2 cột (`md`) / 1–2 cột (`sm`) → Load-more / Pagination | `UC-08` (DS Xưởng), `UC-10` (DS Sản phẩm), `UC-28` (DS Tin tức) |
| **L3 — Detail & Sticky Action (7/5)** | `max-w-[var(--page-max)]` (1360px) · Cột trái `7/12` (Gallery / DS món / Timeline) + Cột phải `5/12` **Sticky Action Box** (Giá, tồn, nút Mua/RFQ/Thanh toán). Mobile xếp dọc + thanh hành động ghim đáy | `UC-08` (Chi tiết xưởng), `UC-11` (Chi tiết SP), `UC-30` (Giỏ), `UC-31` (Checkout), `UC-20` (So sánh BG), `UC-22`/`UC-32`/`UC-33` (Chi tiết đơn) |
| **L4 — Mobile-First Reading** | Cột đơn `max-w-[720px]` căn giữa · Ảnh lớn toàn chiều ngang, timeline / bài đọc sạch không sidebar | `UC-17` (Trang QR), `UC-24` (Nhật ký SX đơn DR), `UC-28` (Chi tiết tin) |
| **L5 — Portal Workspace & Map** | Sidebar trái `256px` (Mobile → Drawer) + Vùng làm việc `max-w-[1040px]` (KPI Cards / Filter / Table / Form 2 cột). Riêng Bản đồ dùng full-viewport `calc(100dvh - 68px)` + Floating Filter + Bottom Sheet | `UC-01..05`, `UC-07`, `UC-09`, `UC-12..16`, `UC-18..19`, `UC-21`, `UC-25..27`, `UC-29`, `UC-34..35` |

**Trang chủ (L1) — bản 2026-11-29 (2), 4 khối** (`app/(storefront)/page.tsx`, các khối trong `components/storefront/home/`). Thứ tự theo hành trình của khách: biết trang bán gì, lướt hàng, so theo túi tiền, tin người làm, rồi lối thứ hai để mua (đặt làm riêng). Chữ ngắn và thường: không eyebrow đánh số, không câu hỏi làm tiêu đề, không liệt kê ba ý; storefront nói "mã QR", không nói "tem QR".

1. **Hero** (`hero-section.tsx`): chữ bên trái (tiêu đề, một câu, nút "Xem sản phẩm" + link "Đặt làm riêng" tới `#dat-lam-rieng`); bên phải một ảnh lớn và **câu trích đặt thẳng trên ảnh** (chốt 2026-11-30, không dùng thẻ nền trắng): một câu tối đa 14 chữ, chữ trắng `26px` font display, dưới là một link chữ trắng (mũi tên →, không dùng ↗). Nửa dưới ảnh phủ dải tối `--ink-primary` để chữ luôn đọc được. Góc dưới bên phải ảnh là bộ điều khiển trình chiếu dùng chung (chấm, tạm dừng, ‹ ›; xem mục Điều khiển trình chiếu ảnh). **Desktop (≥ 1024px) tự chuyển mỗi 6,5 giây**, chấm đang hiện là bộ hẹn giờ; dừng khi rê chuột hoặc focus vào khu ảnh, khi tab bị ẩn, hoặc bấm nút tạm dừng (WCAG 2.2.2). **Dưới 1024px và khi bật giảm chuyển động: không tự chuyển**, khách vuốt ảnh hoặc chạm chấm; trên điện thoại câu trích và link nằm dưới ảnh, chữ màu thường, không phủ tối ảnh.
2. **Mua theo loại hàng + Vừa rời xưởng + Chọn theo tầm giá** (`shop-entry.tsx`, `price-rail.tsx`): hàng 5 ô danh mục ảnh dọc 4:5 (vuốt ngang trên điện thoại), mỗi ô mở `/products?category=…`. Dưới là 4 sản phẩm mới nhất (UC-06): mỗi loại hàng một món, không hai thẻ trùng ảnh. Hàng thứ hai "Chọn theo tầm giá" dùng đúng `PRICE_PRESETS` của trang sản phẩm (chỉ hiện mức có hàng): 3 món rẻ trước + ô "Xem tất cả món trong tầm này" mở `/products?price=<id>`; điện thoại vuốt ngang. Thẻ trên trang chủ là `ProductCard plain`: không sao đánh giá, không % giảm, không nhãn trên ảnh (dữ liệu chưa có nguồn); "Có mã QR" đặt cạnh tên xưởng.
3. **Những hộ xưởng giữ nghề** (`workshops-band.tsx`, UC-06 "Xưởng mới mở", `GET /home/new-shops`): **khối lớn màu lá tre non duy nhất** (30%). Trái: một xưởng nổi bật (ảnh, có đón khách không, tên, địa chỉ, số năm làm nghề, "Xem hàng của xưởng" + "Chỉ đường"). Phải: các xưởng tiếp theo (chữ cái đầu làm ảnh đại diện tạm), rồi link bản đồ `/map` và link "món có mã QR" `/products?qr=1`. Không bịa câu chuyện xưởng: chỉ hiện `story` khi xưởng đã viết. Đang dùng dữ liệu xưởng mẫu và ghi rõ. Khối tem QR + nhật ký lô cũ (`maker-log.tsx`) không còn trên trang chủ; nhật ký lô xem ở trang QR (UC-17).
4. **Đặt làm riêng** (`custom-order-strip.tsx`, `id="dat-lam-rieng"`): **hai ô ngắn trên trang chủ**: chọn loại hàng (chip) và "Bạn cần đặt món gì?" (ví dụ trong ô đổi theo loại, `RFQ_EXAMPLES`). Nút **"Tiếp tục"** (không bao giờ "Gửi") giữ nháp trong trình duyệt (`lib/rfq-draft.ts`) rồi mở `/rfqs/new`, form đủ của UC-18 điền lại loại hàng và mô tả; ghi rõ "Chưa gửi cho xưởng nào". Ảnh mẫu 0–5 ảnh JPG/PNG/WebP ≤ 10 MB, số lượng, ngày cần hàng, cách nhận và hạn báo giá chỉ ở `/rfqs/new`. Nháp: chữ trong `sessionStorage`, ảnh trong IndexedDB, đọc một lần rồi xóa, quá 1 ngày thì bỏ. **Không hiện giá hay thời gian ước tính**: giá do xưởng báo (UC-19).

**Tin làng nghề** (`village-notes-compact.tsx`, UC-06 + UC-28) chỉ hiện khi đã có bài công khai thật; không hiện bài mẫu.

Không đặt trên trang chủ: khối lợi ích, quy trình mua hàng có sẵn, câu khẩu hiệu chạy chữ, hỏi đáp (để ở trang trợ giúp), kêu gọi cuối trang (footer đã làm), đăng ký nhận tin (ngoài MVP1).

Quy tắc cho trang chủ: mỗi khối một ý và một tiêu đề lớn; không lớp phủ tối trên ảnh; nền phẳng (không loang màu, không kẻ ô); chỉ dùng tiếng Việt; **không đưa số liệu, đánh giá, lời khen hay ưu đãi không có nguồn**; ảnh chưa phải ảnh thật ở Phú Vinh phải ghi "Ảnh minh họa".

> **Lưu ý về phạm vi MVP1:** Màu theo tỷ lệ **60% giấy nứa · 30% lá tre non · 10% lá sen / xanh trúc**, chữ chính đạt WCAG AA trở lên. Chỉ làm giao diện sáng.

---

## 9. Dải nan — dấu hiệu nhận diện

Dải nan (bản 2026-11-29, theo chọn của nhóm): hai đường sóng mảnh đan vào nhau làm vành (`--nan-rim-wave`, SVG) và một vạch gradient tre già → mây mật làm điểm đánh dấu (`--nan-weave`). Bản cũ kiểu ô đan nong mốt nâu đã thay. Đây là thứ duy nhất trên giao diện mang tính trang trí; mọi phần khác để ảnh sản phẩm thật nói thay.

| Lớp CSS | Dùng ở đâu | Ý nghĩa |
|---|---|---|
| `.nan-rim` (cao 6px, đường gợn + viền mảnh) | Dưới header Storefront, trên footer, cạnh dưới ảnh hero | Như vành cạp của chiếc rổ: viền giữ dáng cho trang |
| `.nan-strip` (20 × 3px, gradient) | Dưới mục điều hướng và tab đang chọn | “Bạn đang ở đây” |
| `.nan-strip-vertical` | Bên trái mục sidebar đang mở (Seller, Admin) | “Bạn đang ở đây” |

Không dùng dải nan làm nền thẻ, nền nút, đường kẻ phân cách thông thường hay họa tiết lấp chỗ trống. Logo `WeaveMark` là một miếng đan 3 × 3 theo cùng quy tắc.
