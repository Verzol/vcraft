import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { PhotoNote } from './photo';
import { ProductCard } from '@/components/storefront/product-card';
import { STORE_CATEGORIES, STORE_PRODUCTS, type StoreProduct } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';
import { ScrollReveal } from './motion-primitives';
import { PriceRail } from './price-rail';
import { SectionHeader } from './section-header';
import { tx } from './typography';

/**
 * Newest ready pieces (UC-06). Until the API exists, "Mới" marks the newest. At most one per category, so the
 * row shows the range (Baymard: shoppers assume a shop lacks what its home page doesn't show), and never two
 * cards with the same photo, which reads as a duplicate listing.
 */
function pickNewest(count: number) {
  const ready = STORE_PRODUCTS.filter((p) => p.kind === 'READY');
  const ordered = [...ready.filter((p) => p.badges.includes('Mới')), ...ready.filter((p) => !p.badges.includes('Mới'))];
  const categories = new Set<string>();
  const images = new Set<string>();
  const picked: StoreProduct[] = [];
  for (const p of ordered) {
    if (picked.length === count) break;
    if (categories.has(p.categoryId) || images.has(p.image)) continue;
    categories.add(p.categoryId);
    images.add(p.image);
    picked.push(p);
  }
  // Fewer categories than slots: fill with the rest, still without repeating a photo where possible.
  for (const p of ordered) {
    if (picked.length === count) break;
    if (!picked.includes(p) && !images.has(p.image)) {
      images.add(p.image);
      picked.push(p);
    }
  }
  for (const p of ordered) {
    if (picked.length === count) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked;
}

const NEWEST = pickNewest(4);

/**
 * The way into the shop, right under the hero, as on most shop home pages: one row of category tiles
 * with photos, one row of the newest pieces, then a second row picked by price (a different reason to shop,
 * so the two rows don't repeat each other).
 */
export function ShopEntry() {
  return (
    <section aria-labelledby="shop-entry-title" className="bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-[var(--page-max)] px-4 py-16 sm:px-6 lg:py-20">
        <h2 id="shop-entry-title" className="sr-only">
          Mua theo loại hàng
        </h2>
        <ScrollReveal>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0">
            {STORE_CATEGORIES.map((c, i) => (
              <li key={c.id} className="w-[42vw] shrink-0 snap-start sm:w-auto">
                <Link
                  href={`/products?category=${c.slug}`}
                  className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-bamboo)]"
                >
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-2xl bg-[var(--bg-subtle)]">
                    <Image
                      src={c.image}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 42vw, 20vw"
                      className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                    />
                    {i === 0 && <PhotoNote className="absolute left-2 top-2" />}
                  </span>
                  <span className={cn(tx('title-2'), 'mt-3 flex items-center justify-between gap-2 text-[var(--text-primary)]')}>
                    {c.name}
                    <ArrowRight
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[var(--brand-bamboo)]"
                      strokeWidth={1.75}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </ScrollReveal>

        <ScrollReveal>
          <SectionHeader
            id="newest-title"
            eyebrow="Mới lên kệ"
            title="Vừa rời xưởng"
            action={{ href: '/products', label: 'Xem tất cả sản phẩm' }}
            className="mt-16 lg:mt-20"
          />
          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {NEWEST.map((product) => (
              <ProductCard key={product.id} product={product} plain />
            ))}
          </div>
        </ScrollReveal>
        <ScrollReveal>
          <PriceRail className="mt-16" />
        </ScrollReveal>
      </div>
    </section>
  );
}
