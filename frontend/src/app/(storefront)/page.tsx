import { CustomOrderStrip } from '@/components/storefront/home/custom-order-strip';
import { HeroSection } from '@/components/storefront/home/hero-section';
import { ShopEntry } from '@/components/storefront/home/shop-entry';
import { homeStyles } from '@/components/storefront/home/typography';
import { WorkshopsBand } from '@/components/storefront/home/workshops-band';
import { cn } from '@/lib/cn';

/**
 * Home (UC-06), in the order a shopper reads it:
 * 1. Hero: copy and two ways in; one large photo with a short caption (moves by itself on desktop only).
 * 2. Category tiles, the newest pieces (UC-06), then a second row picked by price.
 * 3. The workshops (UC-06 "Xưởng mới mở"): the page's one 30 % band.
 * 4. Custom orders: a two-field starter that hands a draft to /rfqs/new (UC-18).
 * Village news (VillageNotesCompact) comes back once UC-28 has real public posts; samples are not shown.
 * Photos are placeholders marked "Ảnh minh họa" until the team shoots in Phú Vinh.
 */
export default function HomePage() {
  return (
    <div className={cn(homeStyles['page-root'], 'overflow-x-clip')}>
      <HeroSection />
      <ShopEntry />
      <WorkshopsBand />
      <CustomOrderStrip />
    </div>
  );
}
