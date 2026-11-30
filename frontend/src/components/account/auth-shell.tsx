'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import { SlideControls } from '@/components/storefront/slide-controls';
import styles from './auth-shell.module.css';

/** Village photos with one line each; the panel moves to the next one every SLIDE_MS. */
const SLIDES = [
  {
    image: '/images/home/hero-weaving.webp',
    quote: 'Mỗi chiếc giỏ là vài ngày đan tay của một nghệ nhân Phú Vinh.',
    source: 'Làng nghề Phú Vinh, Chương Mỹ',
  },
  {
    image: '/images/home/product-lamp.webp',
    quote: 'Quét mã QR để biết chiếc đèn được đan ở xưởng nào, qua những công đoạn nào.',
    source: 'Truy xuất nguồn gốc',
  },
  {
    image: '/images/home/product-tray.webp',
    quote: 'Cần kích thước riêng? Gửi yêu cầu, các xưởng báo giá trực tiếp cho bạn.',
    source: 'Đặt làm riêng',
  },
  {
    image: '/images/home/product-basket.webp',
    quote: 'Mua thẳng từ hộ xưởng, không qua trung gian.',
    source: 'Mua tận xưởng',
  },
] as const;

const SLIDE_MS = 6000;
const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Frame of the (auth) route group, shared by /login and /register (UC-03, UC-04): the photo panel on the
 * left, the AuthCard on the right. Switching between the two forms happens inside AuthCard (pushState),
 * so nothing here re-renders. The panel has a fixed height; the form column
 * is top-aligned so a height change only moves the card's bottom edge, never its top.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1120px] items-start gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-10">
      <AuthShowcase />
      <div className="mx-auto w-full max-w-[420px] lg:pt-10">{children}</div>
    </div>
  );
}

function AuthShowcase() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [stopped, setStopped] = useState(false);

  const slide = SLIDES[index];

  return (
    <section
      id="auth-slide"
      aria-label="Hình ảnh làng nghề Phú Vinh"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="relative hidden h-[600px] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--ink-primary)] lg:sticky lg:top-[136px] lg:block"
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={slide.image}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 1.1, ease: EASE }}
        >
          {/* Slow push-in while the slide is shown (CSS, so it runs off the main thread). */}
          <div
            className={`absolute inset-0 ${styles.pushIn}`}
            style={{ animationDuration: `${SLIDE_MS + 1100}ms` }}
          >
            <Image src={slide.image} alt="" fill priority={index === 0} sizes="(min-width: 1024px) 560px, 0px" className="object-cover" />
          </div>
        </motion.div>
      </AnimatePresence>

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_top,color-mix(in_oklab,var(--ink-primary)_82%,transparent)_0%,color-mix(in_oklab,var(--ink-primary)_30%,transparent)_45%,transparent_70%)]"
      />

      <div className="absolute inset-x-0 bottom-0 p-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.figure
            key={slide.quote}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <blockquote className="max-w-[440px] font-display text-[24px] font-semibold leading-snug text-white">
              “{slide.quote}”
            </blockquote>
            <figcaption className="mt-3 text-[14px] font-medium text-white/75">{slide.source}</figcaption>
          </motion.figure>
        </AnimatePresence>

        {/* Same controls as the home hero; the active dot is the timer. */}
        <SlideControls
          labels={SLIDES.map((s) => s.source)}
          active={index}
          onSelect={setIndex}
          autoplay={!reduce}
          paused={hovered || stopped}
          stopped={stopped}
          durationMs={SLIDE_MS}
          onTimerEnd={() => setIndex((i) => (i + 1) % SLIDES.length)}
          onTogglePause={() => setStopped((v) => !v)}
          controlsId="auth-slide"
          className="mt-6"
        />
      </div>
    </section>
  );
}
