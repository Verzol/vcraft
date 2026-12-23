import { CalendarDays } from 'lucide-react';
import { Badge } from '@/components/arc/badge/badge';
import { TracePhoto, type TraceImage } from './trace-photo';

const states = {
  IN_PROGRESS: { title: 'Đang thực hiện', tone: 'info' },
  COMPLETED: { title: 'Hoàn thành', tone: 'success' },
  SHIPPED: { title: 'Đã xuất xưởng', tone: 'neutral' },
} as const;

export type JournalLotState = keyof typeof states;
export type JournalEntries = {
  steps: {
    stepDate: string;
    title: string;
    body: string;
    isEdited: boolean;
    images: TraceImage[];
  }[];
  corrections: { body: string; createdAt: string }[];
};

const dateOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
} as const;
export const journalDay = new Intl.DateTimeFormat('vi-VN', dateOptions);
const timestamp = new Intl.DateTimeFormat('vi-VN', {
  ...dateOptions,
  hour: '2-digit',
  minute: '2-digit',
});
const muted = 'text-sm text-[var(--text-secondary)]';
const paragraph = 'whitespace-pre-line leading-relaxed text-[var(--text-secondary)]';

export const emptyJournalMessage = 'Xưởng chưa cập nhật nhật ký sản xuất';

export function LotStateBadge({ state }: { state: JournalLotState }) {
  return (
    <Badge tone={states[state].tone} dot>
      {states[state].title}
    </Badge>
  );
}

export function JournalSteps({
  steps,
  nested = false,
}: Pick<JournalEntries, 'steps'> & { nested?: boolean }) {
  const Title = nested ? 'h4' : 'h3';
  return !steps.length ? (
    <p className="mt-4 text-[var(--text-secondary)]">{emptyJournalMessage}</p>
  ) : (
    <ol className="mt-6 space-y-8">
      {steps.map((step, index) => (
        <li key={index} className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <time
              dateTime={step.stepDate}
              className="flex items-center gap-2 text-sm font-semibold tabular-nums text-[var(--brand-bamboo)]"
            >
              <CalendarDays size={16} aria-hidden="true" />{' '}
              {journalDay.format(new Date(step.stepDate))}
            </time>
            {step.isEdited && <Badge tone="neutral">đã chỉnh sửa</Badge>}
          </div>
          <Title className="text-xl font-semibold">{step.title}</Title>
          <p className={paragraph}>{step.body}</p>
          {step.images.map((image, i) => (
            <TracePhoto key={image.url} image={image} label={step.title + ' · Ảnh ' + (i + 1)} />
          ))}
        </li>
      ))}
    </ol>
  );
}

export function JournalCorrections({
  corrections,
  nested = false,
}: Pick<JournalEntries, 'corrections'> & { nested?: boolean }) {
  if (!corrections.length) return null;
  const Heading = nested ? 'h3' : 'h2';
  return (
    <section
      aria-labelledby="corrections-heading"
      className="space-y-4 border-t border-[var(--border-strong)] pt-6"
    >
      <Heading id="corrections-heading" className="text-xl font-semibold">
        Ghi chú đính chính
      </Heading>
      {corrections.map(({ createdAt, body }, index) => (
        <div key={index}>
          <time dateTime={createdAt} className={muted}>
            {timestamp.format(new Date(createdAt))}
          </time>
          <p className="mt-1 whitespace-pre-line leading-relaxed">{body}</p>
        </div>
      ))}
    </section>
  );
}
