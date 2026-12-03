import Link from 'next/link';
import { WeaveMark } from '@/components/brand/brand-mark';
import { PageEnter } from '@/components/layout/page-enter';
import { StorefrontHeader } from '@/components/layout/storefront-header';
import { CartDrawer } from '@/components/storefront/cart-drawer';
import { WishlistDrawer } from '@/components/storefront/wishlist-drawer';
import { QuickViewModal } from '@/components/storefront/quick-view-modal';
import { StorefrontMascotBot } from '@/components/storefront/storefront-mascot-bot';

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shell="storefront" className="flex min-h-screen flex-col">
      <StorefrontHeader />

      <main className="flex-1">
        <PageEnter>{children}</PageEnter>
      </main>

      <CartDrawer />
      <WishlistDrawer />
      <QuickViewModal />
      <StorefrontMascotBot />

      <footer className="mt-20 bg-[var(--bg-surface)]">
        <div className="nan-rim" aria-hidden="true" />
        <div className="mx-auto max-w-[var(--page-max)] px-4 py-12 sm:px-6">

          <div className="grid gap-8 text-base sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <WeaveMark size={32} />
                <div>
                  <p className="font-display text-lg font-bold text-[var(--text-primary)]">vCraft</p>
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--brand-rattan)]">
                    Mây tre đan Phú Vinh
                  </p>
                </div>
              </div>
              <p className="max-w-sm leading-relaxed text-[var(--text-secondary)]">
                Đồ mây tre đan thủ công mua thẳng từ các hộ xưởng tại làng Phú Vinh, xã Phú Nghĩa,
                huyện Chương Mỹ, Hà Nội.
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1">ZaloPay</span>
                <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1">Thanh toán COD</span>
              </div>
            </div>

            <FooterColumn
              title="Mua sắm"
              links={[
                { label: 'Tất cả sản phẩm', href: '/products' },
                { label: 'Đèn mây tre', href: '/products?category=den-may-tre' },
                { label: 'Khay & Đĩa đan', href: '/products?category=khay-dia-dan' },
                { label: 'Giỏ & Sọt lưu trữ', href: '/products?category=gio-sot-luu-tru' },
              ]}
            />
            <FooterColumn
              title="Dịch vụ"
              links={[
                { label: 'Đặt làm riêng', href: '/rfqs/new' },
                { label: 'Tra cứu mã QR lô hàng', href: '/trace' },
                { label: 'Sản phẩm yêu thích', href: '/wishlist' },
                { label: 'Mở gian hàng của xưởng', href: '/become-seller' },
              ]}
            />
            <FooterColumn
              title="Làng nghề"
              links={[
                { label: 'Danh sách xưởng Phú Vinh', href: '/shops' },
                { label: 'Bản đồ & giờ đón khách', href: '/map' },
                { label: 'Tin tức làng nghề', href: '/news' },
              ]}
            />
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)]">
          <div className="mx-auto flex max-w-[var(--page-max)] flex-col items-center justify-between gap-2 px-4 py-4 text-sm text-[var(--text-muted)] sm:flex-row sm:px-6">
            <p>vCraft · Triển lãm số & Thương mại điện tử Làng nghề Phú Vinh · 2026</p>
            <p>
              <Link href="/terms" className="transition-colors hover:text-[var(--brand-bamboo)]">
                Điều khoản sử dụng
              </Link>
              {' · '}Đan tay tại Chương Mỹ, Hà Nội
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-[var(--brand-rattan)]">
        {title}
      </h3>
      <ul className="mt-3.5 space-y-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-bamboo)]"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
