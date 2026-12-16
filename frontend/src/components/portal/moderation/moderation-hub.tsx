'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs';
import { MODERATION_TYPES, moderationHref, type ModerationType } from '@/lib/admin-moderation';
import { ApplicationsList } from './applications-list';
import { CertificatesList } from './certificates-list';
import { ShopChangesList } from './shop-changes-list';

/** UC-02 step 1 and Data Fields "Bộ lọc loại": one page for the three kinds of moderation. */
export function ModerationHub() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('type');
  const type: ModerationType = MODERATION_TYPES.some((t) => t.value === raw)
    ? (raw as ModerationType)
    : 'applications';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Kiểm duyệt
        </h1>
        <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
          Duyệt hồ sơ bán hàng, yêu cầu đổi tên hoặc địa chỉ xưởng, và xác minh chứng nhận xưởng
          đăng trên gian hàng.
        </p>
      </div>
      <Tabs
        value={type}
        onValueChange={(v) =>
          router.replace(moderationHref(v as ModerationType), { scroll: false })
        }
      >
        <TabsList aria-label="Loại kiểm duyệt">
          {MODERATION_TYPES.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {type === 'applications' && <ApplicationsList />}
      {type === 'shop-changes' && <ShopChangesList />}
      {type === 'certificates' && <CertificatesList />}
    </div>
  );
}
