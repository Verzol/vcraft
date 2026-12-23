import { HttpStatus } from '@nestjs/common';
import { BusinessException } from '../../common/exceptions/business.exception';

const forbidden = 'Bạn không có quyền thực hiện thao tác này.';

const codes = {
  '18-01': [422, 'Thông tin yêu cầu chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.'],
  '18-02': [422, 'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 5 ảnh.'],
  '18-03': [
    422,
    'Hạn phải từ ngày mai đến tối đa 30 ngày kể từ ngày gửi. Yêu cầu gửi chung cần chọn hạn nhận báo giá.',
  ],
  '18-04': [
    409,
    'Xưởng này hiện không nhận yêu cầu báo giá. Bạn có thể gửi chung theo phân loại hoặc lưu nháp.',
  ],
  '18-05': [
    409,
    'Hiện chưa có xưởng nào đang nhận yêu cầu báo giá. Yêu cầu được lưu nháp, bạn có thể gửi lại sau.',
  ],
  '18-06': [409, 'Không thể gia hạn yêu cầu này. Bạn có thể tạo yêu cầu mới từ yêu cầu này.'],
  '18-07': [403, forbidden],
  '19-01': [422, 'Thông tin báo giá chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.'],
  '19-02': [409, 'Yêu cầu này đã đóng nhận báo giá nên không thể gửi hoặc cập nhật báo giá.'],
  '19-03': [
    409,
    'Gian hàng đang tạm ngừng nên không thể gửi hoặc cập nhật báo giá. Bạn vẫn có thể từ chối yêu cầu.',
  ],
  '19-04': [
    409,
    'Bạn đã phản hồi yêu cầu này nên không thể phản hồi lại. Nếu đã báo giá, hãy dùng Cập nhật báo giá.',
  ],
  '19-05': [403, forbidden],
  '19-06': [409, 'Yêu cầu cập nhật giá này đã đóng nên không thể cập nhật giá.'],
  '20-01': [409, 'Báo giá này đã hết hiệu lực. Bạn có thể yêu cầu xưởng cập nhật giá.'],
  '20-02': [
    409,
    'Xưởng vừa cập nhật báo giá này. Vui lòng xem lại phiên bản mới trước khi chấp nhận.',
  ],
  '20-03': [409, 'Yêu cầu này đã được chốt hoặc đã đóng nên không thể chấp nhận báo giá.'],
  '20-04': [
    502,
    'Chưa thanh toán được tiền cọc. Đơn đã được tạo, bạn có thể thanh toán lại trong chi tiết đơn.',
  ],
  '20-05': [403, forbidden],
  '20-06': [409, 'Không thể yêu cầu cập nhật giá cho báo giá này.'],
  '20-07': [
    409,
    'Không thể thanh toán lại tiền cọc vì đơn đã quá hạn thanh toán, đã đặt cọc hoặc đã bị hủy.',
  ],
  '21-01': [404, 'Không tìm thấy nội dung này hoặc bạn không có quyền xem.'],
  '21-02': [500, 'Chưa tải được dữ liệu. Vui lòng thử lại.'],
  '22-01': [409, 'Không thể chuyển đơn sang trạng thái này ở bước hiện tại.'],
  '22-02': [409, 'Buyer chưa thanh toán tiền cọc nên chưa thể bắt đầu sản xuất.'],
  '22-03': [409, 'Đơn đã hoàn tất hoặc đã hủy nên không thể thay đổi.'],
  '22-04': [403, forbidden],
  '23-01': [
    409,
    'Bạn đã chấp nhận một báo giá cho yêu cầu này. Nếu muốn hủy, vui lòng hủy đơn đặt riêng.',
  ],
  '23-02': [409, 'Yêu cầu này đã hết hạn hoặc đã được hủy.'],
  '23-03': [403, forbidden],
  '24-01': [403, 'Bạn không có quyền xem nhật ký của đơn này.'],
  '24-02': [500, 'Chưa tải được nhật ký sản xuất. Vui lòng thử lại.'],
} as const;

export type RfqErrorCode = keyof typeof codes;

export function fail(code: RfqErrorCode, details?: Record<string, unknown>): never {
  const [status, message] = codes[code];
  throw new BusinessException(`ERR-UC${code}`, message, status satisfies HttpStatus, details);
}

export function invalid(code: '18-01' | '18-02' | '18-03' | '19-01', ...fields: string[]): never {
  return fail(code, { errors: fields.map((field) => `${field} không hợp lệ.`) });
}
