'use client';

import type { ReactNode } from 'react';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog';
import { CtaLink } from './cta-link';

export const SELLER_APPLY_PATH = '/become-seller/apply';

/**
 * UC-01 Alt-01: a guest who starts a seller application picks sign-in or sign-up, then comes back
 * to the form. Pass `trigger` for a button, or control it with `open` / `onOpenChange`.
 */
export function SellerSignInDialog({
  trigger,
  open,
  onOpenChange,
}: {
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const next = encodeURIComponent(SELLER_APPLY_PATH);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        title="Cần có tài khoản để gửi hồ sơ bán hàng"
        description="Đăng nhập hoặc tạo tài khoản mua hàng. Xong bước này bạn quay lại đúng form hồ sơ."
      >
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          {/* DialogClose: the header dialog lives in the layout, so it must close itself before navigating. */}
          <DialogClose asChild>
            <CtaLink
              href={`/register?next=${next}`}
              label="Tạo tài khoản"
              variant="secondary"
              arrow={false}
            />
          </DialogClose>
          <DialogClose asChild>
            <CtaLink href={`/login?next=${next}`} label="Đăng nhập" />
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
