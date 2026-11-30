'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import { useEffect, useState, type ReactNode } from 'react';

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
 * Two-column frame shared by /login and /register (UC-03, UC-04): rotating village photo with a
 * short line on the left (wide screens only), the form on the right.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1120px] items-stretch gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-14">
      <AuthShowcase />
      <div className="flex items-center">
        <div className="mx-auto w-full max-w-[420px]">
          <h1 className="font-display text-[28px] font-bold text-[var(--text-primary)]">{title}</h1>
          <p className="mt-1 text-[15px] text-[var(--text-secondary)]">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function AuthShowcase() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % SLIDES.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused]);

  const slide = SLIDES[index];

  return (
    <section
      aria-label="Hình ảnh làng nghề Phú Vinh"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      className="relative hidden min-h-[600px] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--ink-primary)] lg:block"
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
          {/* Slow push-in while the slide is shown; off for reduced motion. */}
          <motion.div
            className="absolute inset-0"
            initial={{ scale: 1 }}
            animate={{ scale: reduce ? 1 : 1.06 }}
            transition={{ duration: (SLIDE_MS + 1100) / 1000, ease: 'linear' }}
          >
            <Image src={slide.image} alt="" fill priority={index === 0} sizes="(min-width: 1024px) 560px, 0px" className="object-cover" />
          </motion.div>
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

        <div className="mt-6 flex gap-2" role="tablist" aria-label="Chọn ảnh">
          {SLIDES.map((s, i) => (
            <button
              key={s.image}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Ảnh ${i + 1}: ${s.source}`}
              onClick={() => setIndex(i)}
              className="group relative h-1 w-10 cursor-pointer overflow-hidden rounded-full bg-white/25"
            >
              {/* The active bar fills over the slide's time, so people see when it will change. */}
              {i === index && (
                <motion.span
                  key={`${index}-${paused}`}
                  className="absolute inset-y-0 left-0 rounded-full bg-white"
                  initial={{ width: paused ? '100%' : '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: paused || reduce ? 0 : SLIDE_MS / 1000, ease: 'linear' }}
                />
              )}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
