---
title: "08 — Mua hàng có sẵn — Kiến trúc và giao diện"
code: SRS-08
type: srs
status: official
version: 0.4.3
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

`GET /orders` · `GET /orders/{id}` · `POST /orders/{id}/transitions`

| Phần | Cách làm |
|---|---|
| Quyền | Đơn chỉ trả cho Buyer chủ đơn hoặc xưởng của đơn; người khác nhận `ERR-UC32-05` (BR-10). Buyer chỉ dùng `CONFIRM_RECEIVED`, xưởng dùng các thao tác còn lại (BR-2) |
| Chuyển trạng thái | Một bảng thao tác theo trạng thái (BR-1, BR-5) dùng chung cho nút trên màn hình (`allowedActions`) và kiểm tra ở backend. Khóa dòng đơn (`SELECT … FOR UPDATE`) rồi mới đọc trạng thái, nên hai thao tác cùng lúc không chồng nhau (Alt-07) |
| Từ chối, tự hủy | Cùng transaction: đổi trạng thái, hoàn số lượng (`order_lines.restocked_qty`), tạo dòng `refunds` nếu đơn đã thanh toán online, ghi `order_events`, phát thông báo qua outbox |
| Hoàn tiền | `RefundService` (UC-33 Alt-08, Alt-10): job `order.send-refunds` mỗi phút gọi cổng với `idempotency_key` = `payment_id:reason`. Hoàn tiền đã gửi trước đó (có `provider_ref`) được tra bằng `queryRefund` trước, chỉ gửi lại khi cổng báo thất bại. Lỗi tạm thời thử lại sau 1p → 5p → 15p → 1h → 6h; hết lượt hoặc lỗi vĩnh viễn (`permanent`) thì `FAILED`. Cổng báo đang xử lý (`PENDING`) thì không tính là thất bại: hết lượt vẫn tra lại mỗi 6h. Gọi `/refund` bị timeout thì giữ `m_refund_id` làm `provider_ref` để lần sau tra trước. ZaloPay sandbox chặn `/refund`, nên khi demo đặt `ZALOPAY_REFUND_MODE=mock` để giả lập riêng bước này. Khi `FAILED` ghi `order_events` `REFUND_FAILED` và gửi NT-UC33-11. Chỉ khi cổng xác nhận, đơn đã đóng và không còn giao dịch thành công nào chưa hoàn mới chuyển `payment_state = REFUNDED`. Giao dịch đã có lệnh hoàn không được chọn lại |
| Job | `order.expire-unconfirmed` (15 phút): Chờ xác nhận quá `confirm_due_at` thì hủy (Alt-03). `order.auto-complete` (02:00): Đã giao quá 7 ngày thì Hoàn tất (Alt-04). Mỗi job kiểm tra lại trạng thái và hạn trên dòng đơn trước khi đổi |

**Dữ liệu liên quan** `orders`, `order_lines`, `order_events`, `payment_attempts`, `events`.

## Thu cọc đơn đặt riêng (UC-20, UC-33 Alt-20)

| Phần | Cách làm |
|---|---|
| Mở giao dịch | `OrderPaymentService.startDeposit(orderId)`: tra giao dịch cũ với cổng trước, rồi tạo `payment_attempts` `DEPOSIT` với `amount = deposit_due`, `expires_at = deposit_due_at`. Trả `null` khi cọc đã được thanh toán. Đơn không còn Chờ sản xuất và Chưa thanh toán, hoặc quá hạn: `ERR-UC20-07` |
| Bấm thanh toán cùng lúc | Áp dụng cho cả đơn mua (`startPayment`) và cọc. Khóa dòng đơn (`SELECT … FOR UPDATE`), kiểm tra lại trạng thái và hạn, đếm số lần rồi ghi `payment_attempts` trong một transaction; commit xong mới gọi cổng. Mỗi yêu cầu nhận một `payUrl` với mã giao dịch riêng. Trả cả hai thì khoản thứ hai được hoàn với lý do `LATE_PAYMENT` |
| Mã giao dịch | `yyMMdd` + chữ số của mã đơn + số lần. Đơn DR thêm số `9` trước mã đơn, vì `MH-2026-0001` và `DR-2026-0001` có cùng chữ số |
| Nhận kết quả | Chung webhook và `apply`, rẽ nhánh theo `purpose`. Cọc thành công: đơn giữ Chờ sản xuất, `payment_state = DEPOSIT_PAID`, ghi `order_events` `DEPOSIT_PAID`, gửi NT-UC20-05. Kết quả trùng chỉ áp dụng một lần; sai số tiền thì bỏ qua |
| Quá hạn | Job `order.expire-deposits` (mỗi phút): tra cổng trước, còn chưa thanh toán và quá `deposit_due_at` thì hủy đơn, ghi `DEPOSIT_EXPIRED`, gửi NT-UC33-10 cho hai bên. Không cộng tồn kho |
| Cọc đến muộn | Đơn vẫn Đã hủy, `payment_state = DEPOSIT_PAID` cho đến khi hoàn xong, hoàn đúng giao dịch đó với lý do `LATE_PAYMENT` |

## UC-33 — Hủy đơn hàng (đơn mua và đơn đặt riêng)

UC-35 đọc thanh toán, yêu cầu hủy và hoàn tiền từ cùng nguồn. Mỗi đơn tồn đọng chỉ đếm một lần bất kể số lần thử hoàn.

`POST /orders/{id}/cancel` · `POST /orders/{id}/cancel-requests` · `POST /orders/{id}/cancel-requests/{reqId}/withdraw` · `POST /orders/{id}/cancel-requests/{reqId}/resolve`

Phân nhánh theo loại đơn, bên yêu cầu, trạng thái và cọc đã thu. Hoàn tồn đơn mua đúng lượng được trả. Callback muộn chỉ hoàn tiền, không khôi phục đơn.

| Phần | Cách làm |
|---|---|
| Phạm vi | Đơn mua hàng (Main Flow, Alt-01, Alt-02, Alt-08 đến Alt-10, Alt-13 đến Alt-19) trong `OrderCancelService`. Đơn đặt riêng (Alt-03 đến Alt-07, Alt-11) trong `CustomOrderCancelService`; `cancel` tự chuyển theo loại đơn. Quy tắc và mã lỗi chung ở `order-cancel-rules.ts`. Alt-20 xem [Thu cọc đơn đặt riêng](#thu-cọc-đơn-đặt-riêng-uc-20-uc-33-alt-20) |
| Quyền | `canCancel(order, role)` dùng chung cho nút "Hủy đơn" và backend (BR-1). Người ngoài đơn và Admin nhận `ERR-UC33-05` dạng 404 như UC-32, để không lộ đơn có tồn tại |
| Khóa | Khóa dòng đơn (`SELECT … FOR UPDATE`), kiểm tra `fromState` (`ERR-UC33-02`) rồi trạng thái (`ERR-UC33-01`), nên hủy và xác nhận cùng lúc chỉ một thao tác thắng (BR-12) |
| Hoàn số lượng | Buyer hủy trả đủ (`restockOrder`). Xưởng hủy chỉ cộng `restockQty` từng dòng vào `products.available_qty`, `order_lines.restocked_qty` giữ số đã trả; phần hư hỏng ghi một dòng `order_events` `DAMAGED` (ví dụ "Giỏ mây đan hoa cúc: 1") |
| Thanh toán | Chờ thanh toán: tra cổng trước (`refresh`); cổng đã nhận tiền thì đơn sang Chờ xác nhận và lần hủy này trả `ERR-UC33-02`. Còn lại giao dịch đang mở chuyển `EXPIRED`. Tiền về muộn (Alt-09): đơn đã hủy chuyển `payment_state = PAID`, ghi `order_events` `LATE_PAYMENT`, hoàn đúng giao dịch đó; thanh toán thứ hai của đơn còn hiệu lực cũng được hoàn nhưng đơn giữ `PAID`. Webhook khóa dòng đơn trước như các luồng hủy để không deadlock. Đã thanh toán online: tạo `refunds` lý do `BUYER_CANCELLED` hoặc `SHOP_CANCELLED` trong cùng transaction |
| Đơn đặt riêng | Tra cổng trước khi hủy để cọc vừa trả cũng được hoàn. Cọc đã trả thì tạo `refunds` cho toàn bộ cọc; không đổi tồn kho và lô (BR-8). `GET /custom-orders/{id}` trả sẵn `canCancel`, `canRequestCancel`, `cancelRequest`, `refund` |
| Yêu cầu hủy | Kiểm tra trên dòng đơn đã khóa; index duy nhất giữ tối đa một yêu cầu đang chờ (BR-6). Xưởng đồng ý: Giữ cọc thì `payment_state` giữ `DEPOSIT_PAID`, Hoàn cọc thì tạo `refunds` lý do `REQUEST_APPROVED`. Đơn sang Đang giao, Đã giao hoặc bị xưởng hủy thì yêu cầu thành `AUTO_CLOSED` (Alt-12), UC-22 gọi `closeCancelRequests` trong cùng transaction |
| Thông báo | Buyer hủy đơn Chờ xác nhận: NT-UC33-01 cho xưởng. Buyer hủy đơn Chờ thanh toán: không báo xưởng. Xưởng hủy: NT-UC33-02 cho Buyer, có câu hoàn tiền khi đã thanh toán online |
| Giao diện | `OrderCancelSlot` (đơn mua) đặt trong khối nút của chi tiết đơn và ở trang kết quả thanh toán khi đơn Chờ thanh toán (UC-31 Alt-03); banner hoàn tiền theo `refund.state`: `PENDING` hiện ERR-UC33-06, `FAILED` hiện ERR-UC33-08. Đơn đặt riêng dùng `CustomOrderCancelButton` và `CustomOrderCancelNotice` ở trang chi tiết của Buyer và xưởng |

**Dữ liệu liên quan** `orders`, `cancel_requests`, `refunds`, `payment_attempts`, `products`, `order_lines`, `order_events`, `events`.
