import Link from 'next/link';
import { Badge } from '@/components/arc/badge/badge';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { ApiError } from '@/lib/api-client';
import { PRODUCTS_PATH, VISIBILITY_LABEL, VISIBILITY_TONE } from '@/lib/seller-products';
import type { ProductVisibility } from './product-model';

export const primaryLink =
  'inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-4 text-sm font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]';

export function VisibilityBadge({ visibility }: { visibility: ProductVisibility }) {
  return (
    <Badge tone={VISIBILITY_TONE[visibility]} dot size="sm">
      {VISIBILITY_LABEL[visibility]}
    </Badge>
  );
}

/** Alt-09: ERR-UC09-05 is a page of its own. */
export function ProductDenied() {
  return (
    <EmptyState
      title="Bạn không có quyền thực hiện thao tác này."
      description="Sản phẩm không thuộc xưởng của bạn hoặc không còn tồn tại."
      action={
        <Link href={PRODUCTS_PATH} className={primaryLink}>
          Về danh sách sản phẩm
        </Link>
      }
    />
  );
}

export function errorText(cause: unknown) {
  return cause instanceof ApiError ? cause.message : 'Không thể kết nối. Vui lòng thử lại.';
}
