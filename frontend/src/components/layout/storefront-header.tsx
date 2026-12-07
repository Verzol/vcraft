'use client';

import { Heart, QrCode, Store, Truck } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandLockup } from '@/components/brand/brand-mark';
import { AccountMenu } from '@/components/layout/account-menu';
import { HeaderCartBadge } from '@/components/layout/header-cart-badge';
import { HeaderSearch } from '@/components/layout/header-search';
import { CountBubble, iconButtonClass } from '@/components/layout/icon-button';
import { NotificationBell } from '@/components/layout/notification-bell';
import { useAuth } from '@/components/providers/auth-provider';
import { useStorefront } from '@/components/providers/storefront-provider';
import {
  SELLER_APPLY_PATH,
  SellerSignInDialog,
} from '@/components/storefront/seller/seller-sign-in-dialog';
import { cn } from '@/lib/cn';
import { sellerEntry } from '@/lib/seller-application';

const NAV = [
  { label: 'Sản phẩm', href: '/products' },
  { label: 'Xưởng nghề', href: '/shops' },
  { label: 'Đặt làm riêng', href: '/rfqs/new' },
  { label: 'Bản đồ làng', href: '/map' },
  { label: 'Tin làng nghề', href: '/news' },
];

/** Storefront header with soft announcement strip, warm frosted surface, inline search, wishlist & cart. */
export function StorefrontHeader() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  // UC-01 BR-7: hidden while the session loads so a signed-in seller never sees the guest label flash.
  const seller = loading ? null : sellerEntry(user);
  const sellerActive = pathname === '/become-seller' || pathname.startsWith('/become-seller/');
  const router = useRouter();
  const [signInOpen, setSignInOpen] = useState(false);
  // On the intro page itself the entry starts the application instead of linking to the same page.
  const onSellerEntry = (event: React.MouseEvent) => {
    if (pathname !== '/become-seller') return;
    event.preventDefault();
    if (!user) setSignInOpen(true);
    else if (user.accountType === 'BUYER' && !user.sellerApplicationStatus)
      router.push(SELLER_APPLY_PATH);
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const { wishlistCount, setWishlistOpen } = useStorefront();

  return (
    <div className="sticky top-0 z-40">
      <SellerSignInDialog open={signInOpen} onOpenChange={setSignInOpen} />
      {/* Soft top announcement bar */}
      <div className="bg-[var(--brand-bamboo)] text-[var(--cta-fg)]">
        <div className="mx-auto flex max-w-[var(--page-max)] items-center justify-center gap-4 px-4 py-1 text-[13px] leading-5 sm:justify-between sm:px-6">
          <p className="flex items-center gap-2 font-medium">
            <Truck className="h-3.5 w-3.5 shrink-0 opacity-90" strokeWidth={1.75} />
            <span>Nhận tại xưởng hoặc xưởng giao tận nơi · Thanh toán COD, ZaloPay</span>
          </p>
          <p className="hidden items-center gap-1.5 opacity-90 sm:flex xl:hidden">
            <QrCode className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span>Quét mã QR trên sản phẩm để xem nhật ký lô đan</span>
          </p>
          {/* UC-01 BR-7: selling entry sits in the top strip so it never squeezes the search row. */}
          {seller && (
            <Link
              href={seller.href}
              aria-current={sellerActive ? 'page' : undefined}
              onClick={onSellerEntry}
              className={cn(
                'hidden cursor-pointer items-center gap-1.5 font-semibold underline-offset-4 hover:underline xl:flex',
                sellerActive && 'underline',
              )}
            >
              <Store className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
              {seller.label}
            </Link>
          )}
        </div>
      </div>

      <header className="bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-[var(--page-max)] items-center gap-4 px-4 sm:gap-6 sm:px-6">
          <BrandLockup className="shrink-0" />

          <nav
            aria-label="Điều hướng chính"
            className="hidden shrink-0 items-center gap-0.5 xl:flex"
          >
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative whitespace-nowrap rounded-full px-3.5 py-2 text-base font-medium transition-colors duration-150',
                    active
                      ? 'bg-[var(--brand-bamboo-soft)] font-semibold text-[var(--brand-bamboo)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex min-w-0 items-center gap-2">
            <HeaderSearch />
            {/* Opens the wishlist panel (same shell as the cart); the full list is /wishlist. */}
            <button
              type="button"
              onClick={() => setWishlistOpen(true)}
              aria-label={`Yêu thích, ${wishlistCount} sản phẩm`}
              className={iconButtonClass}
            >
              <Heart
                className={cn(
                  'h-[18px] w-[18px]',
                  wishlistCount > 0 &&
                    'fill-[var(--accent-terracotta)] text-[var(--accent-terracotta)]',
                )}
                strokeWidth={1.6}
              />
              <CountBubble count={wishlistCount} tone="terracotta" />
            </button>
            {user && <NotificationBell />}
            <HeaderCartBadge />
            <AccountMenu />
          </div>
        </div>

        {/* Mobile horizontal pill nav */}
        <nav
          aria-label="Điều hướng di động"
          className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] xl:hidden"
        >
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[var(--brand-bamboo-soft)] font-semibold text-[var(--brand-bamboo)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
                )}
              >
                {item.label}
              </Link>
            );
          })}
          {seller && (
            <Link
              href={seller.href}
              aria-current={sellerActive ? 'page' : undefined}
              onClick={onSellerEntry}
              className="shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold text-[var(--brand-rattan)] xl:hidden"
            >
              {seller.label}
            </Link>
          )}
        </nav>

        <div className="nan-rim" aria-hidden="true" />
      </header>
    </div>
  );
}
