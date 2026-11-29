'use client';

import { ArrowRight, MapPin } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo } from 'react';
import { STORE_WORKSHOPS } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';
import { BASE_EASE, ScrollReveal } from './motion-primitives';
import { homeStyles, tx } from './typography';

/**
 * "Ai đan, đan thế nào": the page's one large --band-bg block (30 %). vCraft's own angle, told with
 * real objects instead of UI cards: the paper hang tag that comes on the piece (left) and the batch log
 * the QR opens (right), written like a workshop ledger. Merges the old QR band and workshop cards.
 * The batch is a sample, labelled as such; the QR is drawn, not a working code.
 */
const WORKSHOP = STORE_WORKSHOPS[0]!;
const BATCH = { code: 'PV-2026-0412', product: 'Đèn thả đan mắt cáo D40' };

const STEPS = [
  { date: '12/11', title: 'Chọn mây, chọn tre', note: 'Chọn sợi mây già, dẻo và đều màu.', photo: '/images/home/product-basket.webp', pos: '50% 70%' },
  { date: '14/11', title: 'Chẻ nan, phơi nắng', note: 'Chẻ nan đều bản, phơi cho sợi săn lại.', photo: '/images/home/hero-weaving.webp', pos: '25% 60%' },
  { date: '16/11', title: 'Hun khói rơm', note: 'Hun nan để lên màu mật ong, đỡ ẩm mốc.', photo: '/images/home/product-tray.webp', pos: '50% 45%' },
  { date: '19/11', title: 'Đan thân, cạp vành', note: 'Đan mắt cáo, cạp vành để miệng đèn giữ dáng tròn.', photo: '/images/home/hero-weaving.webp', pos: '60% 45%' },
  { date: '21/11', title: 'Gắn tem, xuất xưởng', note: 'Kiểm lại từng chiếc rồi gắn mã QR của lô.', photo: '/images/home/product-lamp.webp', pos: '50% 45%' },
] as const;

/** A drawn QR look-alike: three finder squares and a fixed pseudo-random fill (same on server and client). */
function QrGlyph({ size = 132 }: { size?: number }) {
  const n = 21;
  const cells = useMemo(() => {
    let seed = 412;
    const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
    const out: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && rand() > 0.52) out.push([x, y]);
    return out;
  }, []);
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="var(--bg-surface)" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="currentColor" />
    </g>
  );
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" aria-hidden="true" className="text-[var(--ink-primary)]">
      {cells.map(([x, y]) => (
        <rect key={`${x}.${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
      ))}
      {finder(0, 0)}
      {finder(n - 7, 0)}
      {finder(0, n - 7)}
    </svg>
  );
}

/** The paper hang tag on a rattan string, as it hangs on the piece. Swings once when it comes into view. */
function HangTag() {
  const reduced = useReducedMotion();
  return (
    <div className="relative mx-auto w-[260px] pt-14 sm:w-[280px]">
      {/* String */}
      <svg aria-hidden="true" className="absolute left-1/2 top-0 h-16 w-24 -translate-x-1/2" viewBox="0 0 96 64" fill="none">
        <path d="M48 0 C 40 22, 56 34, 48 58" stroke="var(--rattan-shade)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <motion.div
        initial={reduced ? false : { rotate: -9 }}
        whileInView={reduced ? undefined : { rotate: [-9, 4, -3, 1.5, -1] }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 1.8, ease: BASE_EASE }}
        style={{ transformOrigin: '50% -12px' }}
        className="relative rounded-[18px] bg-[var(--bg-surface)] px-6 pb-6 pt-9 shadow-[0_24px_40px_-24px_rgba(26,59,46,0.45)]"
      >
        {/* Eyelet */}
        <span aria-hidden="true" className="absolute left-1/2 top-3 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-[var(--rattan-honey)] bg-[var(--band-bg)]" />
        <p className={cn(tx('body-4'), 'text-center uppercase tracking-[0.16em] text-[var(--brand-rattan)]')}>vCraft · Phú Vinh</p>
        <div className="mt-4 flex justify-center">
          <QrGlyph />
        </div>
        <dl className={cn(tx('caption-2'), 'mt-5 space-y-1.5 border-t border-dashed border-[var(--border-strong)] pt-4 text-[var(--text-secondary)]')}>
          <div className="flex justify-between gap-3">
            <dt>Lô</dt>
            <dd className={cn(homeStyles.tabular, 'font-medium text-[var(--text-primary)]')}>{BATCH.code}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>Món</dt>
            <dd className="text-right text-[var(--text-primary)]">{BATCH.product}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>Xưởng</dt>
            <dd className="text-right text-[var(--text-primary)]">{WORKSHOP.shortName}</dd>
          </div>
        </dl>
      </motion.div>
      <p className={cn(tx('caption-2'), 'mt-4 text-center text-[var(--band-muted)]')}>Tem và lô mẫu để minh họa</p>
    </div>
  );
}

export function MakerLog() {
  return (
    <section aria-labelledby="maker-log-title" className="bg-[var(--band-bg)] text-[var(--band-fg)]">
      <div className="mx-auto grid max-w-[var(--page-max)] items-center gap-14 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:py-24">
        <div className="lg:col-span-5">
          <HangTag />
        </div>

        <div className="lg:col-span-7">
          <ScrollReveal>
            <p className={cn(tx('body-4'), 'uppercase tracking-[0.14em] text-[var(--band-muted)]')}>Tem QR · nhật ký lô</p>
            <h2 id="maker-log-title" className={cn(tx('heading-2'), 'mt-3 max-w-[620px]')}>
              Quét tem, thấy ai đan và đan thế nào
            </h2>
            <p className={cn(tx('body-7'), 'mt-4 max-w-[560px] text-[var(--band-muted)]')}>
              Món làm theo lô có mã QR. Xưởng ghi từng công đoạn của lô, có ngày và ảnh, nên bạn biết món đồ trong tay đi qua những đâu.
            </p>

            {/* The log, written like a ledger: date, rule, step. */}
            <ol className="mt-10 border-t border-[var(--band-rule)]">
              {STEPS.map((s, i) => {
                const last = i === STEPS.length - 1;
                return (
                  <li key={s.title} className="grid grid-cols-[56px_1fr_48px] items-center gap-4 border-b border-[var(--band-rule)] py-3.5 sm:grid-cols-[64px_1fr_56px]">
                    <span className={cn(tx('caption-1'), homeStyles.tabular, last ? 'text-[var(--band-accent)]' : 'text-[var(--band-muted)]')}>{s.date}</span>
                    <span className="min-w-0">
                      <span className={cn(tx('title-2'), 'block', last && 'text-[var(--band-accent)]')}>{s.title}</span>
                      <span className={cn(tx('body-3'), 'block truncate text-[var(--band-muted)]')}>{s.note}</span>
                    </span>
                    <span className="relative block h-12 w-12 overflow-hidden rounded-lg sm:h-14 sm:w-14">
                      <Image src={s.photo} alt="" fill sizes="56px" className="object-cover" style={{ objectPosition: s.pos }} />
                    </span>
                  </li>
                );
              })}
            </ol>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
              <p className={cn(tx('body-2'), 'flex items-center gap-2')}>
                <MapPin className="h-4 w-4 shrink-0 text-[var(--band-accent)]" strokeWidth={1.75} aria-hidden="true" />
                {WORKSHOP.shortName} · {WORKSHOP.address}
              </p>
              <Link href="/shops" className={cn(tx('button-md'), 'group inline-flex items-center gap-1.5 text-[var(--band-accent)] underline-offset-4 hover:underline')}>
                Xem các xưởng trong làng
                <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
            <p className={cn(tx('caption-2'), 'mt-3 text-[var(--band-muted)]')}>Ảnh trong nhật ký là ảnh minh họa</p>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
