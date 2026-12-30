import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache, Suspense } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { LoadingState } from '@/components/layout/loading-state';
import { Breadcrumbs } from '@/components/storefront/breadcrumbs';
import { ShopActions } from '@/components/storefront/shop/shop-actions';
import { ShopProducts } from '@/components/storefront/shop/shop-products';
import { ShopPublicView } from '@/components/storefront/shop/shop-public-view';
import { RetryTrace } from '@/components/storefront/trace/retry-trace';
import { ApiError, apiFetch } from '@/lib/api-client';
import { SHOP_UNAVAILABLE, shopHref, type ShopDetail, type ShopImage } from '@/lib/shops';

type Props = { params: Promise<{ slug: string }> };

/** Once per request for the page and its metadata. `null`: could not be loaded, worth a retry. */
const loadShop = cache(async (slug: string): Promise<ShopDetail | null> => {
  try {
    return await apiFetch<ShopDetail>(`/shops/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      // The owner and admins may preview a shop that is not open yet (Alt-05, Alt-07).
      headers: { cookie: (await cookies()).toString() },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === SHOP_UNAVAILABLE) notFound();
    return null;
  }
});

async function shopFrom(params: Props['params']) {
  const { slug } = await params;
  // Dot segments would be resolved away and reach another endpoint.
  if (slug === '.' || slug === '..') notFound();
  return { slug, shop: await loadShop(slug) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shop } = await shopFrom(params);
  if (!shop) return { title: 'Xưởng nghề Phú Vinh' };
  return {
    title: shop.name,
    description: shop.story?.slice(0, 160) || `${shop.name}, ${shop.address}`,
    alternates: { canonical: shopHref(shop.slug) },
    ...(shop.status === 'PREPARING' ? { robots: { index: false } } : {}),
  };
}

const withAlt = (image: ShopImage, alt: string) => ({ ...image, alt });

/** UC-08 steps 4-5. */
export default async function ShopPage({ params }: Props) {
  const { slug, shop } = await shopFrom(params);
  if (!shop) return <RetryTrace />;
  // BR-6: an address by id moves to the readable one.
  if (slug !== shop.slug) redirect(shopHref(shop.slug));

  return (
    <div className="mx-auto flex max-w-[var(--page-max)] flex-col gap-6 px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { label: 'Trang chủ', href: '/' },
          { label: 'Xưởng nghề', href: '/shops' },
          { label: shop.name },
        ]}
      />
      {shop.status === 'PREPARING' && (
        <Alert tone="info" title="Gian hàng chưa mở, người mua chưa xem được" />
      )}
      {shop.status === 'PAUSED' && (
        <Alert tone="warning" title="Xưởng đang tạm ngừng nhận giao dịch mới" />
      )}
      <ShopPublicView
        shop={{
          ...shop,
          avatar: shop.avatar && withAlt(shop.avatar, `Ảnh đại diện ${shop.name}`),
          photos: shop.photos.map((p, i) => withAlt(p, `Ảnh xưởng ${i + 1}`)),
          certificates: shop.certificates.map((c) => ({
            ...c,
            images: c.images.map((image) => withAlt(image, c.title)),
          })),
        }}
        actions={
          <ShopActions
            shop={{ id: shop.id, slug: shop.slug, status: shop.status, isOwner: shop.isOwner }}
          />
        }
      />
      <Suspense fallback={<LoadingState size="inline" label="Đang tải sản phẩm..." />}>
        <ShopProducts slug={shop.slug} />
      </Suspense>
    </div>
  );
}
