import { ArrowRight, MapPin, QrCode } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { PHOTOS, PhotoNote } from './photo';
import { STORE_WORKSHOPS } from '@/lib/catalog-data';
import { isRfqId } from '@/lib/rfq-links';
import { cn } from '@/lib/cn';
import { ScrollReveal } from './motion-primitives';
import { SectionHeader } from './section-header';
import { homeStyles, tx } from './typography';

/**
 * "Những hộ xưởng giữ nghề": the page's one large --band-bg block (30 %). It is UC-06's "Xưởng mới mở"
 * block (GET /home/new-shops: avatar, name, newest first), shown as people and places rather than a
 * feature diagram: one featured workshop with a photo, the next ones as rows, then a way to visit and a
 * way into pieces that carry a QR code. Workshop data is sample data until the API exists.
 * The old QR hang tag + batch log band (maker-log.tsx) is no longer on the page.
 */
const [FEATURED, ...OTHERS] = STORE_WORKSHOPS;

function visitLabel(open: boolean) {
  return open ? 'Đón khách tại xưởng' : 'Hiện không đón khách';
}

export function WorkshopsBand() {
  if (!FEATURED) return null;

  return (
    <section
      aria-labelledby="workshops-title"
      className="bg-[var(--band-bg)] text-[var(--band-fg)]"
    >
      <div className="mx-auto max-w-[var(--page-max)] px-4 py-16 sm:px-6 lg:py-24">
        <ScrollReveal>
          <SectionHeader
            id="workshops-title"
            tone="band"
            eyebrow="Các xưởng trong làng"
            title="Những hộ xưởng giữ nghề"
            action={{ href: '/shops', label: 'Xem tất cả xưởng' }}
          />
        </ScrollReveal>

        <ScrollReveal>
          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            {/* Featured workshop: photo, where it is, how long it has worked, whether you can visit. */}
            <article className="overflow-hidden rounded-3xl bg-[var(--bg-surface)] lg:col-span-7">
              <div className="relative aspect-[16/10] bg-[var(--bg-subtle)] lg:aspect-[2/1]">
                <Image
                  src={PHOTOS.hands.src}
                  alt={PHOTOS.hands.alt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover"
                  style={{ objectPosition: '50% 45%' }}
                />
                <PhotoNote className="absolute right-4 top-4" />
              </div>
              <div className="flex flex-col gap-2 p-6 sm:p-8">
                <p
                  className={cn(
                    tx('caption-2'),
                    'inline-flex items-center gap-2',
                    FEATURED.isOpenForVisit
                      ? 'text-[var(--brand-bamboo)]'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-2 w-2 rounded-full',
                      FEATURED.isOpenForVisit
                        ? 'bg-[var(--accent-jade)]'
                        : 'bg-[var(--border-strong)]',
                    )}
                  />
                  {visitLabel(FEATURED.isOpenForVisit)}
                </p>
                <h3 className={cn(tx('heading-5'), 'text-[var(--text-primary)]')}>
                  {FEATURED.shortName}
                </h3>
                <p className={cn(tx('body-5'), 'text-[var(--text-muted)]')}>
                  {FEATURED.address} · {FEATURED.yearsActive} năm làm nghề
                </p>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                  <Link
                    href={`/products?workshop=${FEATURED.id}`}
                    className={cn(homeStyles['text-link'], tx('button-md'), 'group min-h-11')}
                  >
                    Xem hàng của xưởng
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Link>
                  {isRfqId(FEATURED.id) && (
                    <Link
                      href={`/rfqs/new?targetShopId=${FEATURED.id}`}
                      className={cn(homeStyles['text-link'], tx('button-md'), 'min-h-11')}
                    >
                      Gửi yêu cầu báo giá
                    </Link>
                  )}
                  <Link
                    href="/map"
                    className={cn(
                      homeStyles['text-link'],
                      tx('button-md'),
                      'min-h-11 text-[var(--text-secondary)]',
                    )}
                  >
                    Chỉ đường
                  </Link>
                </div>
              </div>
            </article>

            <div className="flex flex-col gap-4 lg:col-span-5">
              <ul className="flex flex-1 flex-col gap-4">
                {OTHERS.map((w) => (
                  <li key={w.id} className="flex flex-1 flex-col">
                    <Link
                      href={`/products?workshop=${w.id}`}
                      className="group flex flex-1 items-center gap-4 rounded-2xl bg-[var(--bg-surface)] p-5 transition-shadow duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[var(--shadow-sm)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-bamboo)]"
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] font-[family-name:var(--home-heading)] text-2xl text-[var(--brand-bamboo)]"
                      >
                        {w.shortName.replace(/^Xưởng\s+/, '').charAt(0)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={cn(tx('title-3'), 'text-[var(--text-primary)]')}>
                          {w.shortName}
                        </span>
                        <span className={cn(tx('body-6'), 'truncate text-[var(--text-muted)]')}>
                          {w.address} · {w.yearsActive} năm làm nghề
                        </span>
                        <span
                          className={cn(
                            tx('caption-2'),
                            w.isOpenForVisit
                              ? 'text-[var(--brand-bamboo)]'
                              : 'text-[var(--text-muted)]',
                          )}
                        >
                          {visitLabel(w.isOpenForVisit)}
                        </span>
                      </span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[var(--brand-bamboo)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                    {isRfqId(w.id) && (
                      <Link
                        href={`/rfqs/new?targetShopId=${w.id}`}
                        className={cn(homeStyles['text-link'], tx('button-md'), 'min-h-11')}
                      >
                        Gửi yêu cầu báo giá
                      </Link>
                    )}
                  </li>
                ))}
              </ul>

              <Link
                href="/map"
                className="flex items-center gap-3 rounded-2xl border border-dashed border-[var(--band-rule)] p-5 text-[var(--band-fg)] transition-colors duration-300 hover:bg-[color-mix(in_oklab,var(--bg-surface)_40%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-bamboo)]"
              >
                <MapPin
                  className="h-5 w-5 shrink-0 text-[var(--band-accent)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className={tx('body-5')}>
                  Ghé làng cuối tuần?{' '}
                  <strong className="font-medium text-[var(--band-accent)]">
                    Mở bản đồ các xưởng
                  </strong>
                </span>
              </Link>
              <Link
                href="/products?qr=1"
                className="flex items-center gap-3 rounded-2xl border border-dashed border-[var(--band-rule)] p-5 text-[var(--band-fg)] transition-colors duration-300 hover:bg-[color-mix(in_oklab,var(--bg-surface)_40%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-bamboo)]"
              >
                <QrCode
                  className="h-5 w-5 shrink-0 text-[var(--band-accent)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className={tx('body-5')}>
                  Món có mã QR, quét là thấy lô đan.{' '}
                  <strong className="font-medium text-[var(--band-accent)]">Xem các món này</strong>
                </span>
              </Link>
            </div>
          </div>
          <p className={cn(tx('caption-5'), 'mt-5 text-[var(--band-muted)]')}>
            Dữ liệu xưởng mẫu, đến khi trang lấy từ các gian hàng đã mở.
          </p>
        </ScrollReveal>
      </div>
    </section>
  );
}
