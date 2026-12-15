---
title: "08 — Mua hàng có sẵn — Kiến trúc và giao diện"
code: SRS-08
type: srs
status: official
version: 0.4.2
date: 2026-11-18
---

# 08 — Mua hàng có sẵn — Kiến trúc và giao diện

[BRD 0.2.0](../../brd/08-order/usecase.md) · [ERD](../../design/erd.md) · [Phụ thuộc liên nhóm](../README.md) · [Đặc tả chức năng](02-feature-description.md) · [Ca nghiệm thu](03-test-cases.md)

API dùng tiền tố `/api`. Backend lấy danh tính từ phiên và kiểm quyền trên đối tượng ở mỗi thao tác. Các lệnh dưới đây mô tả giao diện chính của từng UC.

## UC-30 — Quản lý giỏ hàng

`GET /cart` · `POST /cart/preview` · `POST /cart/items` · `PUT, DELETE /cart/items/{productId}` · `POST /cart/merge`

Giỏ Guest lưu ở trình duyệt; giá và tình trạng tính lại bằng `/cart/preview`, không lưu ở backend. Giỏ Buyer lưu ở `cart_items`, gộp giỏ Guest khi đăng nhập hoặc đăng ký. Gộp theo sản phẩm, giới hạn bằng số còn bán. Nhóm theo xưởng và tách món không khả dụng kèm lý do. Mỗi thao tác trả lại cả giỏ để giao diện cập nhật không tải lại trang. Chi tiết request: [api.md §2.9](../../design/api.md#29-nhóm-08-order-uc-30--uc-33).

**Dữ liệu liên quan** `cart_items`, `products`, `shops`.

## UC-31 — Checkout: giao hàng, thanh toán, tạo đơn

`POST /checkout/preview` · `POST /checkout` · `GET /orders/{id}` · `POST /orders/{id}/payment-retry` · `GET /orders/{id}/payment-status` · `POST /payments/webhooks/{provider}` · `GET /address-units`

Giữ hàng nguyên tử cho đúng một xưởng: khóa `products` theo thứ tự id, trừ số còn bán, chốt giá và tạo đơn trong một giao dịch. Mã đơn `MH-năm-số` cấp tuần tự bằng khóa advisory. Gửi trùng `Idempotency-Key` trả lại đơn đã tạo. COD vào Chờ xác nhận, online vào Chờ thanh toán 15 phút. Chỉ ghi nhận thanh toán khi webhook có chữ ký hợp lệ hoặc tra trạng thái với cổng; job `order.cancel-unpaid-online` chạy mỗi phút, tra cổng rồi hủy đơn quá hạn và hoàn số lượng. Cổng gọi qua `PAYMENT_GATEWAY`: `PAYMENT_DRIVER=zalopay` dùng ZaloPay sandbox (spec và cách ký MAC: [vendor/README.md](../../design/vendor/README.md)); ở dev `PAYMENT_DRIVER=mock` mở trang `/dev/mock-pay`. Địa chỉ nhận dùng danh mục 2 cấp (tỉnh, phường/xã) trả từ `GET /address-units`. GHN (Should) chưa làm. Chi tiết request: [api.md §2.9](../../design/api.md#29-nhóm-08-order-uc-30--uc-33).

**Dữ liệu liên quan** `orders`, `order_lines`, `order_events`, `cart_items`, `products`, `delivery_options`, `payment_attempts`, `events`.

## UC-32 — Quản lý đơn mua hàng

Tra cứu toàn sàn thuộc UC-35. Admin không được chuyển trạng thái đơn.

`GET /orders/{id}` · `POST /orders/{id}/transitions`

Kiểm quyền Buyer/xưởng từng bước. Xử lý nhận tại xưởng và giao hàng theo luồng khác nhau. Tác vụ hết hạn kiểm tra lại trạng thái.

**Dữ liệu liên quan** `orders`, `order_lines`, `order_events`, `payment_attempts`, `events`.

## UC-33 — Hủy đơn hàng (đơn mua và đơn đặt riêng)

UC-35 đọc thanh toán, yêu cầu hủy và hoàn tiền từ cùng nguồn. Mỗi đơn tồn đọng chỉ đếm một lần bất kể số lần thử hoàn.

`POST /orders/{id}/cancel` · `POST /orders/{id}/cancel-requests`

Phân nhánh theo loại đơn, bên yêu cầu, trạng thái và cọc đã thu. Hoàn tồn đơn mua đúng lượng được trả. Callback muộn chỉ hoàn tiền, không khôi phục đơn.

**Dữ liệu liên quan** `orders`, `cancel_requests`, `refunds`, `payment_attempts`, `products`, `order_lines`, `order_events`, `events`.
