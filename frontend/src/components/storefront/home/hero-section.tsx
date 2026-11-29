'use client';

import { ArrowRight, Pause, Play } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PHOTOS, PhotoNote } from './photo';
import { cn } from '@/lib/cn';
import { BASE_EASE } from './motion-primitives';
import { homeStyles, tx } from './typography';

type Slide = {
  id: string;
  /** Name under the progress bar. */
  label: string;
  /** Six words at most: the caption is read in passing. */
  title: string;
  /** One short line, twelve words at most. */
  line: string;
  ctaLabel: string;
  href: string;
  photo: { src: string; alt: string };
  position: string;
};

/*
 * Caption copy is kept short and plain on purpose: no numbered eyebrow, no question, no list of three.
 * The left column already says what vCraft is; each slide only names what is in the photo and where to go.
 */
const SLIDES: readonly Slide[] = [
  {
    id: 'workshop',
    label: 'Xưởng làng',
    title: 'Từ tay người đan Phú Vinh',
    line: 'Mua thẳng tại xưởng, nhận ở làng hoặc giao tận nhà.',
    ctaLabel: 'Xem các xưởng',
    href: '/shops',
    photo: PHOTOS.hands,
    position: '58% 48%',
  },
  {
    id: 'lamp',
    label: 'Đèn mây tre',
    title: 'Đèn mây đan mắt cáo',
    line: 'Đèn có mã QR, quét là biết ai đan.',
    ctaLabel: 'Xem đèn',
    href: '/products?category=den-may-tre',
    photo: PHOTOS.lamp,
    position: '50% 42%',
  },
  {
    id: 'tray',
    label: 'Khay và đĩa',
    title: 'Khay trà, đĩa đan viền cuốn',
    line: 'Đan tay, giữ màu mộc của mây tre.',
    ctaLabel: 'Xem khay và đĩa',
    href: '/products?category=khay-dia-dan',
    photo: PHOTOS.tray,
    position: '50% 58%',
  },
  {
    id: 'custom',
    label: 'Đặt làm riêng',
    title: 'Làm theo ý bạn',
    line: 'Kể món bạn cần, các xưởng gửi giá để bạn chọn.',
    ctaLabel: 'Gửi yêu cầu',
    href: '/rfqs/new',
    photo: PHOTOS.basket,
    position: '50% 58%',
  },
];

/** How long each slide stays on desktop (Baymard: 5-7 s for a title and a short line). */
const SLIDE_MS = 6500;
/** Below this width the slideshow does not move by itself: there is no hover to pause it on a phone. */
const AUTOPLAY_QUERY = '(min-width: 1024px)';
/** Horizontal travel, in px, that counts as a swipe. */
const SWIPE_PX = 40;

export function HeroSection() {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const current = SLIDES[active] ?? SLIDES[0]!;

  // Paused by the pause button, while the pointer or focus is on the slideshow, or while the tab is hidden.
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [wide, setWide] = useState(false);
  const autoplay = wide && !reduced;
  const paused = userPaused || hovered || focused || hidden;
  const swipeStart = useRef<number | null>(null);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    const mq = window.matchMedia(AUTOPLAY_QUERY);
    const onMq = () => setWide(mq.matches);
    onMq();
    mq.addEventListener('change', onMq);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      mq.removeEventListener('change', onMq);
    };
  }, []);

  const go = (step: number) => setActive((prev) => (prev + step + SLIDES.length) % SLIDES.length);

  return (
    <section aria-labelledby="hero-next-title" className="bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-[var(--page-max)] px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid items-start gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-8">
          {/* Copy column: always first so mobile 390px shows headline + primary CTA in the first screen */}
          <div className="flex flex-col justify-center gap-8 lg:col-span-5 lg:py-4">
            <div>
              <p
                className={cn(
                  tx('caption-3'),
                  'inline-flex items-center gap-2 uppercase tracking-[0.12em] text-[var(--brand-rattan)]',
                )}
              >
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-jade)]" />
                Làng nghề Phú Vinh · Chương Mỹ, Hà Nội
              </p>
              <h1
                id="hero-next-title"
                className={cn(tx('heading-1'), 'mt-4 max-w-[680px] text-[var(--text-primary)]')}
              >
                Đồ mây tre Phú Vinh,
                <br />
                mua thẳng <span className="whitespace-nowrap text-[var(--brand-bamboo)]">từ xưởng đan</span>
              </h1>
              <p className={cn(tx('body-3'), 'mt-4 max-w-[560px] text-[var(--text-secondary)]')}>
                Đèn, khay, giỏ đan tay từ các xưởng Phú Vinh. Món chưa có sẵn thì nhờ xưởng làm riêng.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Link href="/products" className={cn(homeStyles['btn-primary'], tx('button-md'), 'group')}>
                  Xem sản phẩm
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </Link>
                <Link href="#dat-lam-rieng" className={cn(homeStyles['text-link'], tx('button-md'), 'px-2 py-2')}>
                  Đặt làm riêng
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Slideshow: one large photo. Moves by itself on desktop only; on phones it is swiped or tapped. */}
          <div
            role="region"
            aria-roledescription="trình chiếu"
            aria-label="Giới thiệu làng nghề Phú Vinh"
            className="flex flex-col gap-4 lg:col-span-7"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
            }}
          >
            <figure
              id="hero-slide"
              aria-label={`${active + 1} trên ${SLIDES.length}: ${current.title}`}
              className="relative flex flex-col lg:flex-1"
            >
              <div
                className="relative aspect-[4/5] w-full touch-pan-y overflow-hidden rounded-3xl bg-[var(--bg-subtle)] sm:aspect-[4/3] lg:aspect-auto lg:min-h-[560px] lg:flex-1"
                onPointerDown={(e) => {
                  if (e.pointerType !== 'mouse') swipeStart.current = e.clientX;
                }}
                onPointerUp={(e) => {
                  const start = swipeStart.current;
                  swipeStart.current = null;
                  if (start === null) return;
                  const dx = e.clientX - start;
                  if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1);
                }}
                onPointerCancel={() => {
                  swipeStart.current = null;
                }}
              >
                {/* Cross-fade: the old photo fades out under the new one, which settles from a slight zoom. */}
                <AnimatePresence initial={false}>
                  <motion.div
                    key={current.id}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.06 }}
                    animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ opacity: { duration: reduced ? 0.2 : 0.8, ease: BASE_EASE }, scale: { duration: 1.6, ease: BASE_EASE } }}
                    className="absolute inset-0"
                  >
                    <Image
                      src={current.photo.src}
                      alt={current.photo.alt}
                      fill
                      priority={active === 0}
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      className="object-cover"
                      style={{ objectPosition: current.position }}
                    />
                  </motion.div>
                </AnimatePresence>
                <PhotoNote className="absolute right-4 top-4" />
              </div>

              {/* Caption: under the photo on phones (it would hide half of it), on the photo from sm up. */}
              <figcaption className="mt-4 sm:absolute sm:bottom-4 sm:left-4 sm:mt-0 sm:max-w-[380px] sm:rounded-2xl sm:bg-[color-mix(in_oklab,var(--bg-surface)_95%,transparent)] sm:px-5 sm:py-4 sm:shadow-[var(--shadow-sm)]">
                <div aria-live={autoplay && !paused ? 'off' : 'polite'}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={current.id}
                      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: reduced ? 0.2 : 0.4, ease: BASE_EASE }}
                    >
                      <p className={cn(tx('title-1'), 'text-[var(--text-primary)]')}>{current.title}</p>
                      <p className={cn(tx('body-5'), 'mt-1 text-[var(--text-secondary)]')}>{current.line}</p>
                      <Link href={current.href} className={cn(homeStyles['text-link'], tx('button-sm'), 'mt-2')}>
                        {current.ctaLabel}
                        <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </Link>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </figcaption>
            </figure>

            {/* Progress bars double as the slide picker. On desktop the active bar is the timer. */}
            <div className="flex items-start gap-4">
              <div role="group" aria-label="Chọn ảnh" className="grid flex-1 grid-cols-4 gap-3">
                {SLIDES.map((slide, i) => {
                  const isActive = i === active;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      aria-current={isActive ? 'true' : undefined}
                      aria-controls="hero-slide"
                      onClick={() => setActive(i)}
                      className="group flex min-h-11 flex-col gap-2 rounded-lg pt-1 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-bamboo)]"
                    >
                      <span aria-hidden="true" className="relative block h-0.5 w-full overflow-hidden rounded-full bg-[var(--border-strong)]">
                        {isActive &&
                          (autoplay ? (
                            <span
                              key={`${slide.id}-${active}`}
                              data-paused={paused}
                              onAnimationEnd={() => go(1)}
                              className={cn(homeStyles['hero-progress'], 'absolute inset-0 rounded-full bg-[var(--brand-bamboo)]')}
                              style={{ ['--hero-slide-ms' as string]: `${SLIDE_MS}ms` }}
                            />
                          ) : (
                            <span className="absolute inset-0 rounded-full bg-[var(--brand-bamboo)]" />
                          ))}
                      </span>
                      <span
                        className={cn(
                          tx('caption-4'),
                          'truncate transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                          isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]',
                        )}
                      >
                        {slide.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {autoplay && (
                <button
                  type="button"
                  onClick={() => setUserPaused((v) => !v)}
                  aria-label={userPaused ? 'Chạy tiếp trình chiếu' : 'Tạm dừng trình chiếu'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-bamboo)]"
                >
                  {userPaused ? <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
