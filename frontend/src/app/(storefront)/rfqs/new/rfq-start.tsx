'use client';

import { useRouter } from 'next/navigation';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { useAuth } from '@/components/providers/auth-provider';
import { CustomOrder } from '@/components/storefront/rfq/custom-order';

/**
 * Step 1 of the quote request (UC-18) on its own page. Step 2 (delivery, quote deadline, send) is not
 * built yet, so "Tiếp tục" keeps the draft and says what happens next instead of going nowhere.
 */
export function RfqStart() {
  const { user } = useAuth();
  const { toast } = useToastStack();
  const router = useRouter();
  const loginHref = process.env.NODE_ENV === 'production' ? '/login' : '/dev/login';

  const onSaved = () => {
    if (!user) {
      toast({
        type: 'info',
        title: 'Đã giữ yêu cầu của bạn',
        description: 'Đăng nhập để lưu nháp và gửi cho các xưởng.',
        duration: 7000,
        action: { label: 'Đăng nhập', onClick: () => router.push(loginHref) },
      });
      return;
    }
    toast({
      type: 'info',
      title: 'Đã giữ yêu cầu của bạn',
      description: 'Bước 2 (cách nhận hàng, hạn báo giá, gửi) đang được làm.',
    });
  };

  return <CustomOrder onSaved={onSaved} restoreDraft />;
}
