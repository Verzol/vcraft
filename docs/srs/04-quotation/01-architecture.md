---
title: "04 — Đặt hàng riêng — Kiến trúc và giao diện"
code: SRS-04
type: srs
status: official
version: 0.4.3
date: 2026-12-23
---

# 04 — Đặt hàng riêng — Kiến trúc và giao diện

[BRD 0.3.1](../../brd/04-quotation/usecase.md) · [ERD](../../design/erd.md) · [Phụ thuộc liên nhóm](../README.md) · [Đặc tả chức năng](02-feature-description.md) · [Ca nghiệm thu](03-test-cases.md)

## Overview

Các đường dẫn dùng tiền tố `/api/v1`. Xem [hợp đồng request/response](../../design/api.md#25-nhóm-04-quotation-uc-18--uc-24) và [DTO lọc dữ liệu](../../design/data-dictionary.md#4-dto-lọc-dữ-liệu-nhạy-cảm). Backend lấy danh tính từ phiên và kiểm quyền trên từng đối tượng. Chọn góc nhìn bán không cấp quyền xem dữ liệu xưởng khác.

Các thao tác ghi trên cùng yêu cầu, kể cả tác vụ định kỳ, khóa dòng `rfqs` trước khi kiểm tra trạng thái và phiên bản. Cập nhật đơn DR khóa dòng `orders` loại `CUSTOM`. Ghi thay đổi, lịch sử và [sự kiện thông báo](../../design/architecture.md#31-transactional-outbox-uc-29) trong cùng giao dịch. Tác vụ hệ thống không gán người thực hiện là Buyer hay xưởng.

## Dependencies

Địa chỉ sử dụng danh mục của checkout; thanh toán cọc dùng dịch vụ thanh toán của nhóm 08-order.

- **UC-18, UC-19, UC-21:** `SHOP_DELIVERY` dùng danh mục `GET /address-units` của checkout. Backend kiểm cặp mã, lưu tên từ danh mục và trả `422 ERR-UC18-01` nếu thông tin giao nhận thiếu hoặc sai khi gửi. `PICKUP` không cần địa chỉ giao. Danh sách, chi tiết và phản hồi thao tác của xưởng chỉ trả tên tỉnh/thành và phường/xã, trừ xưởng trúng sau khi chấp nhận. Thông báo không mang địa chỉ hay thông tin liên hệ.
- **UC-20, UC-33:** Sau khi ghi đơn, `CustomOrdersService` gọi `OrderPaymentService.startDeposit(orderId)` (export từ `OrderModule`) để mở giao dịch `DEPOSIT` và lấy `payUrl`. Nhóm 04 kiểm Buyer chủ đơn; nhóm 08 kiểm trạng thái, hạn cọc, xử lý webhook, tự hủy quá hạn và hoàn cọc đến muộn. Xem [Thu cọc đơn đặt riêng](../08-order/01-architecture.md#thu-cọc-đơn-đặt-riêng-uc-20-uc-33-alt-20). Chấp nhận cọc 0% không qua cổng.

## UC-18 — Tạo, lưu nháp, xóa nháp và gửi yêu cầu báo giá

Admin chỉ tra cứu RFQ đã gửi qua UC-35.

`GET /rfqs/eligible-shops` · `POST /assets/upload` · `POST /rfqs` · `PATCH, DELETE /rfqs/{id}` · `POST /rfqs/{id}/extend` · `POST /rfqs/{id}/clone`

Lưu hoặc gửi theo `status` trên POST/PATCH. Khi gửi, kiểm lại danh sách xưởng đủ điều kiện theo nguồn, chốt lời mời và bản chụp sản phẩm mẫu. Ghi `first_sent_at` đúng một lần, không đổi khi gia hạn. Tác vụ `quotation.check-deadlines` kiểm tra mỗi 15 phút, tách hạn RFQ, hiệu lực từng phiên bản báo giá và hạn trả lời cập nhật giá. Các lệnh ghi kiểm tra hạn tại thời điểm thao tác, không chờ tác vụ định kỳ.

**Dữ liệu liên quan** `rfqs`, `rfq_events`, `invitations`, `shops`, `categories`, `products`, `assets`, `events`.

## UC-19 — Tiếp nhận yêu cầu, gửi báo giá hoặc không nhận

`POST /seller/invitations/{id}/quotes` · `POST /seller/invitations/{id}/decline` · `POST /seller/invitations/{id}/decline-update`

Kiểm quyền đúng xưởng nhận. Lưu phiên bản kế tiếp, tính tiền hàng, phí giao và cọc theo báo giá. Hạn hiệu lực thuộc phiên bản. Hạn trả lời yêu cầu cập nhật giá thuộc lời mời, có thể muộn hơn hạn phản hồi của RFQ.

**Dữ liệu liên quan** `invitations`, `quotes`, `rfqs`, `events`.

## UC-20 — So sánh và chấp nhận báo giá

Quyền Giám sát giao dịch chỉ cho đọc qua UC-35. Chấp nhận báo giá vẫn thuộc Buyer.

`GET /rfqs/{id}` · `POST /quotes/{id}/request-update` · `POST /rfqs/{id}/accept` · `POST /custom-orders/{id}/deposit-retry` · `GET /custom-orders/{id}/deposit-status`

Buyer xác nhận phiên bản còn hiệu lực kèm `Idempotency-Key`. Khóa cùng RFQ với UC-23. Tạo một đơn DR ngay lúc chấp nhận, chụp yêu cầu và báo giá trên dòng đơn, đóng lựa chọn còn lại. Không trừ tồn sản phẩm mẫu. Thanh toán cọc là bước sau khi tạo đơn, theo [hợp đồng liên nhóm](../README.md#giao-diện-dùng-chung) và [phân công với nhóm 08](#dependencies).

**Dữ liệu liên quan** `rfqs`, `invitations`, `quotes`, `orders`, `order_lines`, `payment_attempts`, `events`.

## UC-21 — Xem yêu cầu, báo giá và đơn đặt riêng

UC-35 dùng giao diện đọc riêng cho quản trị. Quyền xem tất cả phiên bản báo giá ở đó không mở rộng quyền của xưởng tại UC-21.

`GET /rfqs` · `GET /rfqs/{id}` · `GET /seller/invitations` · `GET /seller/invitations/{id}` · `GET /custom-orders` · `GET /custom-orders/{id}`

Xưởng chỉ đọc lời mời và giá của mình. Khi mở thông báo UC-29 về RFQ, tra lời mời theo cặp `(rfq_id, shop_id)` của xưởng đang đăng nhập. Chỉ Buyer chủ đơn hoặc xưởng trúng đọc được đơn và bản chụp liên hệ.

**Dữ liệu liên quan** `rfqs`, `invitations`, `quotes`, `orders`.

## UC-22 — Cập nhật và theo dõi đơn đặt riêng

`POST /custom-orders/{id}/transitions` · `POST /custom-orders/{id}/collect-balance`

Chặn bắt đầu nếu còn thiếu cọc. Ghi tiến độ, xác nhận thu phần còn lại và mốc giao. Buyer xác nhận đã nhận hoặc tác vụ `quotation.auto-complete` hoàn tất sau 7 ngày tính từ `delivered_at`. Hoàn tất không tự đổi trạng thái thanh toán. Dùng UC-33 cho hủy hoặc hoàn cọc.

**Dữ liệu liên quan** `orders`, `payment_attempts`, `order_events`, `events`.

## UC-23 — Hủy yêu cầu báo giá trước khi chấp nhận

`POST /rfqs/{id}/cancel`

Khóa yêu cầu, kiểm tra chủ sở hữu và chưa chấp nhận. Đóng báo giá và yêu cầu cập nhật giá đang chờ. Chỉ xưởng đã báo giá nhận thông báo hủy. Yêu cầu đã có đơn chuyển xử lý hủy theo UC-33.

**Dữ liệu liên quan** `rfqs`, `invitations`, `quotes`, `events`.

## UC-24 — Xem nhật ký sản xuất của đơn đặt riêng

`GET /custom-orders/{id}/lots`

Theo [hợp đồng API §2.5.5](../../design/api.md#255-nhật-ký-sản-xuất-của-đơn-đặt-riêng-uc-24), dùng `requireBuyer` như UC-21 để loại tài khoản quản trị; cả Buyer lẫn Artisan phải là người đặt. Tra theo ID đơn, loại `CUSTOM` và `buyerId` của người đăng nhập, không xét `shopId`. Không có kết quả: trả cùng `403 ERR-UC24-01` như khi không có quyền, chưa đọc lô. Trong cùng snapshot, đọc toàn bộ lô, mốc, đính chính và một lượt ảnh theo các ID mốc; không dùng DTO chủ xưởng hoặc tra đơn/RFQ ở UC-17.

**Dữ liệu liên quan** `orders`, `lots`, `lot_steps`, `corrections`.
