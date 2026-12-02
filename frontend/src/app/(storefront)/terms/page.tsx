import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng',
  description: 'Điều khoản sử dụng bản demo vCraft, đồ án môn học INT3306.',
};

type Section = { title: string; body: string[]; list?: string[] };

/** Short terms for the course demo (UC-03 Data Fields, BRD 01-account G-07). */
const SECTIONS: Section[] = [
  {
    title: 'Phạm vi',
    body: [
      'Điều khoản này áp dụng cho khách xem trang, người mua, xưởng làm nghề và quản trị viên trên vCraft. Nền tảng mô phỏng triển lãm số, mua hàng có sẵn, đặt làm riêng và truy xuất nguồn gốc. Vì là bản demo, vCraft không thu phí sàn, không xuất hóa đơn và không giao dịch tiền thật.',
    ],
  },
  {
    title: 'Tài khoản',
    body: [
      'Mỗi email chỉ tạo một tài khoản, không phân biệt chữ hoa hay thường. Tài khoản mới luôn là người mua; quản trị viên không mua và không bán.',
      'Hệ thống chưa xác thực email khi đăng ký nên tài khoản dùng được ngay. Phiên bản này chưa hỗ trợ đổi email, khôi phục mật khẩu hay xóa tài khoản. Bạn có thể sửa họ tên, số điện thoại và đổi mật khẩu; đổi mật khẩu sẽ kết thúc các phiên đăng nhập khác. Nếu nhập sai mật khẩu 5 lần liên tiếp cho cùng một email, hệ thống tạm dừng đăng nhập trong 15 phút. Bạn tự bảo mật mật khẩu của mình.',
    ],
  },
  {
    title: 'Mua hàng và thanh toán',
    body: [
      'Thêm sản phẩm vào giỏ không giữ hàng; hệ thống chỉ trừ số còn bán khi bạn đặt đơn. Mỗi đơn hàng thuộc đúng một xưởng, không gộp nhiều xưởng trong một lần thanh toán. Xưởng không mua được sản phẩm của chính mình.',
      'Bạn có thể thanh toán khi nhận hàng (COD) hoặc trực tuyến qua ZaloPay môi trường thử nghiệm. Đơn trực tuyến tự hủy sau 15 phút nếu chưa thanh toán; đơn chờ xác nhận tự hủy sau 3 ngày nếu xưởng chưa phản hồi.',
      'Đơn đã tạo không sửa được; muốn đổi, bạn hủy và đặt lại. Khi đơn bị hủy hoặc bị từ chối, hệ thống hoàn số lượng và hoàn tiền nếu đã thanh toán trực tuyến. Xưởng tự chọn cách giao hàng; bản demo chưa hỗ trợ đổi trả hay giải quyết tranh chấp.',
    ],
  },
  {
    title: 'Đặt làm riêng',
    body: [
      'Người mua có thể gửi yêu cầu báo giá cho một xưởng hoặc gửi chung nhiều xưởng theo phân loại. Báo giá là kín: người mua thấy mọi báo giá nhận được, mỗi xưởng chỉ thấy báo giá của mình.',
      'Khi bạn chấp nhận một báo giá còn hiệu lực, hệ thống tạo đơn đặt riêng cho xưởng đó. Xưởng chọn mức cọc 0%, 30% hoặc 50% để bạn trả trực tuyến khi chốt; phần còn lại trả khi nhận hàng. Muốn hủy khi xưởng đang sản xuất, bạn gửi yêu cầu để xưởng quyết định.',
    ],
  },
  {
    title: 'Bán hàng trên vCraft',
    body: [
      'Người mua muốn bán hàng cần gửi hồ sơ kèm minh chứng hộ làm nghề. Quyền bán chỉ mở sau khi Ban quản lý làng nghề duyệt hồ sơ. Trong lúc chờ duyệt hoặc khi bị từ chối, tài khoản vẫn mua hàng bình thường.',
      'Sau khi được duyệt, xưởng tự mở gian hàng, cập nhật sản phẩm, cách giao và xử lý đơn hàng. Yêu cầu đổi tên hoặc địa chỉ xưởng cần Ban quản lý duyệt. Chứng nhận xưởng đăng có nhãn "Do xưởng cung cấp" và chuyển thành "BQL đã xác minh" sau khi Ban quản lý kiểm tra; nếu đổi ảnh, nhãn quay về như ban đầu.',
    ],
  },
  {
    title: 'Nội dung và nguồn gốc sản phẩm',
    body: [
      'Xưởng tạo lô sản xuất, ghi nhật ký công đoạn kèm ảnh và in mã QR dùng chung cho cả lô. Ai quét mã QR cũng xem được quy trình mà không cần đăng nhập. Khi lô đã xuất xưởng, nhật ký được khóa; xưởng chỉ thêm được ghi chú đính chính.',
      'Xưởng tự chịu trách nhiệm về độ chính xác của mô tả, hình ảnh và nhật ký đã ghi. Hệ thống không tự kiểm chứng quá trình sản xuất thực tế.',
    ],
  },
  {
    title: 'Hành vi bị cấm',
    body: ['Khi dùng vCraft, bạn không được:'],
    list: [
      'Giả mạo tài khoản, nộp giấy tờ sai sự thật hoặc mạo danh xưởng khác.',
      'Đăng nội dung, hình ảnh trái pháp luật hoặc xâm phạm quyền của người khác.',
      'Ghi sai nguồn gốc hoặc dùng mã QR của lô này cho sản phẩm của lô khác.',
      'Truy cập trái phép Trang quản trị, Kênh người bán hoặc làm gián đoạn hệ thống.',
    ],
  },
  {
    title: 'Dữ liệu cá nhân',
    body: [
      'vCraft chỉ lưu thông tin cơ bản cho bản demo: họ tên, email, số điện thoại, địa chỉ giao hàng và hồ sơ xưởng. Vui lòng không nhập dữ liệu nhạy cảm, thông tin tài chính thật hay mật khẩu bạn dùng ở nơi khác. Dữ liệu có thể bị xóa hoặc đặt lại khi kiểm thử.',
    ],
  },
  {
    title: 'Giới hạn trách nhiệm',
    body: [
      'vCraft là bản demo môn học, không có giá trị pháp lý như một sàn thương mại điện tử thật. Ban quản lý làng nghề chỉ duyệt hồ sơ xưởng và theo dõi tổng quan, không can thiệp vào giao dịch. Nhóm phát triển không chịu trách nhiệm về thiệt hại hay mất dữ liệu khi dùng thử.',
    ],
  },
  {
    title: 'Thay đổi điều khoản',
    body: [
      'Điều khoản này có thể thay đổi theo tiến độ đồ án. Ngày cập nhật mới nhất ghi ở đầu trang. Tiếp tục dùng vCraft nghĩa là bạn đồng ý với bản cập nhật đó.',
    ],
  },
  {
    title: 'Liên hệ',
    body: ['Mọi thắc mắc hoặc góp ý về bản demo này, vui lòng liên hệ nhóm phát triển đồ án.'],
  },
];

/** Điều khoản sử dụng — linked from the sign-up form (UC-03) and the footer. */
export default function Page() {
  return (
    <article className="mx-auto max-w-[720px] px-4 py-12 sm:px-6">
      <h1 className="font-display text-[32px] font-bold text-[var(--text-primary)]">Điều khoản sử dụng</h1>
      <p className="mt-1 text-[14px] text-[var(--text-muted)]">Cập nhật: 30/11/2026</p>

      <p className="mt-6 border-l-2 border-[var(--brand-rattan)] pl-4 text-[15.5px] leading-relaxed text-[var(--text-secondary)]">
        vCraft là sàn trưng bày và mua bán đồ mây tre đan làng nghề Phú Vinh. Đây là bản demo của đồ án môn học
        INT3306 (Trường Đại học Công nghệ, ĐHQGHN), không phải sản phẩm thật. Mọi dữ liệu và giao dịch chỉ phục vụ
        học tập. Khi dùng vCraft, bạn đồng ý với các điều khoản dưới đây.
      </p>

      <ol className="mt-10 space-y-8">
        {SECTIONS.map((section, i) => (
          <li key={section.title}>
            <h2 className="font-display text-[19px] font-semibold text-[var(--text-primary)]">
              {i + 1}. {section.title}
            </h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="mt-2.5 text-[15.5px] leading-relaxed text-[var(--text-secondary)]">
                {paragraph}
              </p>
            ))}
            {section.list && (
              <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-[15.5px] leading-relaxed text-[var(--text-secondary)]">
                {section.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </article>
  );
}
