import type { Metadata } from 'next';
import { RfqStart } from './rfq-start';

export const metadata: Metadata = {
  title: 'Gửi yêu cầu báo giá',
  description: 'Mô tả món mây tre cần đặt làm riêng, các xưởng ở Phú Vinh báo giá để bạn so sánh rồi chọn.',
};

/** UC-18: create a quote request. Step 1 here; the home page links in from "Đặt làm riêng". */
export default function NewRfqPage() {
  return (
    <>
      <h1 className="sr-only">Gửi yêu cầu báo giá</h1>
      <RfqStart />
    </>
  );
}
