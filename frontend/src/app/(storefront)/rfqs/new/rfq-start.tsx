'use client';

import { AccessError } from '@/components/storefront/rfq/buyer-ui';
import { CustomOrder } from '@/components/storefront/rfq/custom-order';
import { isRfqId } from '@/lib/rfq-links';

export function RfqStart({
  targetShopId,
  sampleProductId,
}: {
  targetShopId?: string | string[];
  sampleProductId?: string | string[];
}) {
  if (
    Array.isArray(targetShopId) ||
    Array.isArray(sampleProductId) ||
    (targetShopId !== undefined && !isRfqId(targetShopId)) ||
    (sampleProductId !== undefined && !isRfqId(sampleProductId)) ||
    (targetShopId && sampleProductId)
  )
    return <AccessError />;
  return (
    <CustomOrder
      key={targetShopId ?? sampleProductId ?? 'broadcast'}
      targetShopId={targetShopId}
      sampleProductId={sampleProductId}
    />
  );
}
