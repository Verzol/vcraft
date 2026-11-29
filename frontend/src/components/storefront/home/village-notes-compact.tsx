import { cn } from '@/lib/cn';
import { ScrollReveal } from './motion-primitives';
import { tx } from './typography';

/**
 * Village news (UC-06), kept short: three headlines with one line each, no photos. These are sample
 * articles until the news module (UC-28) ships, so they say so and do not link anywhere yet.
 */
const NOTES = [
  { tag: 'Hướng dẫn', title: 'Đọc mã QR trên đồ mây tre', line: 'Quét mã để xem lô đan, xưởng làm và từng công đoạn có ngày, có ảnh.' },
  { tag: 'Bảo quản', title: 'Giữ đồ mây tre bền qua mùa nồm', line: 'Lau bằng khăn khô, để nơi thoáng, tránh nắng gắt chiếu lâu.' },
  { tag: 'Làng nghề', title: 'Mắt cáo, nong mốt, xoắn ốc khác nhau thế nào', line: 'Mắt cáo thoáng sáng hợp làm chao đèn; nong mốt và xoắn ốc cho mặt đan dày.' },
];

export function VillageNotesCompact() {
  return (
    <section aria-labelledby="notes-title" className="bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-[var(--page-max)] px-4 pb-20 pt-4 sm:px-6 lg:pb-24">
        <ScrollReveal>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="notes-title" className={cn(tx('heading-5'), 'text-[var(--text-primary)]')}>
              Chuyện nghề ở Phú Vinh
            </h2>
            <p className={cn(tx('caption-2'), 'text-[var(--text-muted)]')}>Bài mẫu, trang tin đang được làm</p>
          </div>
          <ul className="mt-6 grid gap-x-8 sm:grid-cols-3">
            {NOTES.map((n) => (
              <li key={n.title} className="border-t border-[var(--border-strong)] py-5">
                <p className={cn(tx('body-4'), 'uppercase tracking-[0.12em] text-[var(--brand-rattan)]')}>{n.tag}</p>
                <h3 className={cn(tx('title-1'), 'mt-2 text-[var(--text-primary)]')}>{n.title}</h3>
                <p className={cn(tx('body-3'), 'mt-1.5 text-[var(--text-secondary)]')}>{n.line}</p>
              </li>
            ))}
          </ul>
        </ScrollReveal>
      </div>
    </section>
  );
}
