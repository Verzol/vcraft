import { ArrowRight, CalendarDays, QrCode, Store } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/arc/avatar/avatar';
import { Badge } from '@/components/arc/badge/badge';
import { TracePhoto, type TraceImage } from './trace-photo';

const states = {
  IN_PROGRESS: { title: 'Đang thực hiện', tone: 'info' },
  COMPLETED: { title: 'Hoàn thành', tone: 'success' },
  SHIPPED: { title: 'Đã xuất xưởng', tone: 'neutral' },
} as const;

export type PublicTrace = {
  code: string;
  state: keyof typeof states;
  startDate: string;
  quantity: number;
  reopenedAt: string | null;
  source:
    | { kind: 'PRODUCT'; name: string; slug: string | null }
    | { kind: 'CUSTOM_ORDER'; name: string; categoryName: string };
  shop: { name: string; slug: string; story: string | null; avatar: TraceImage | null };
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
const day = new Intl.DateTimeFormat('vi-VN', dateOptions);
const timestamp = new Intl.DateTimeFormat('vi-VN', {
  ...dateOptions,
  hour: '2-digit',
  minute: '2-digit',
});
const muted = 'text-sm text-[var(--text-secondary)]';
const paragraph = 'whitespace-pre-line leading-relaxed text-[var(--text-secondary)]';
const link =
  'inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--brand-bamboo)] hover:underline';

function LotHeader({ trace }: { trace: PublicTrace }) {
  const { source, shop, state, startDate, code, quantity } = trace;
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium text-[var(--brand-bamboo)]">
          <QrCode size={18} aria-hidden="true" /> Nguồn gốc sản phẩm
        </p>
        <Badge tone={states[state].tone} dot>
          {states[state].title}
        </Badge>
      </div>
      <div className="space-y-2">
        {source.kind === 'CUSTOM_ORDER' && (
          <p className="font-medium text-[var(--brand-rattan)]">Sản xuất theo đơn đặt riêng</p>
        )}
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
          {source.name}
        </h1>
        {source.kind === 'CUSTOM_ORDER' && (
          <p className={muted}>Phân loại: {source.categoryName}</p>
        )}
        <p className="flex items-start gap-2 text-[var(--text-secondary)]">
          <Store className="mt-1 shrink-0" size={16} aria-hidden="true" /> {shop.name}
        </p>
      </div>
      <dl className="grid grid-cols-[auto_auto_auto] justify-between gap-3 border-y border-[var(--border-strong)] py-4">
        <div>
          <dt className={muted}>Mã lô</dt>
          <dd className="mt-1 font-mono text-sm font-medium sm:text-base">{code}</dd>
        </div>
        <div>
          <dt className={muted}>Ngày bắt đầu</dt>
          <dd className="mt-1 font-medium tabular-nums">
            <time dateTime={startDate}>{day.format(new Date(startDate))}</time>
          </dd>
        </div>
        <div>
          <dt className={muted}>Số lượng</dt>
          <dd className="mt-1 font-medium tabular-nums">{quantity.toLocaleString('vi-VN')}</dd>
        </div>
      </dl>
      {state === 'IN_PROGRESS' && (
        <p className="rounded-[var(--radius-sm)] bg-[var(--status-info-bg)] p-3 text-sm text-[var(--status-info-fg)]">
          Lô đang thực hiện, nhật ký có thể được cập nhật thêm
        </p>
      )}
    </header>
  );
}

function Journal({ steps, reopenedAt }: Pick<PublicTrace, 'steps' | 'reopenedAt'>) {
  return (
    <section aria-labelledby="journal-heading">
      <h2 id="journal-heading" className="text-2xl font-semibold tracking-tight">
        Nhật ký sản xuất
      </h2>
      {reopenedAt && (
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Nhật ký được cập nhật lại ngày{' '}
          <time dateTime={reopenedAt}>{day.format(new Date(reopenedAt))}</time>
        </p>
      )}
      {!steps.length ? (
        <p className="mt-4 text-[var(--text-secondary)]">Xưởng chưa cập nhật nhật ký sản xuất</p>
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
                  {day.format(new Date(step.stepDate))}
                </time>
                {step.isEdited && <Badge tone="neutral">đã chỉnh sửa</Badge>}
              </div>
              <h3 className="text-xl font-semibold">{step.title}</h3>
              <p className={paragraph}>{step.body}</p>
              {step.images.map((image, i) => (
                <TracePhoto
                  key={image.url}
                  image={image}
                  label={step.title + ' · Ảnh ' + (i + 1)}
                />
              ))}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function TraceView({ trace }: { trace: PublicTrace }) {
  const { source, shop, corrections } = trace;
  return (
    <article className="mx-auto max-w-[720px] space-y-8 px-4 pt-6 text-[var(--text-primary)] [overflow-wrap:anywhere] sm:px-5 sm:pt-10">
      <LotHeader trace={trace} />
      <Journal steps={trace.steps} reopenedAt={trace.reopenedAt} />
      {corrections.length > 0 && (
        <section
          aria-labelledby="corrections-heading"
          className="space-y-4 border-t border-[var(--border-strong)] pt-6"
        >
          <h2 id="corrections-heading" className="text-xl font-semibold">
            Ghi chú đính chính
          </h2>
          {corrections.map(({ createdAt, body }, index) => (
            <div key={index}>
              <time dateTime={createdAt} className={muted}>
                {timestamp.format(new Date(createdAt))}
              </time>
              <p className="mt-1 whitespace-pre-line leading-relaxed">{body}</p>
            </div>
          ))}
        </section>
      )}
      <section
        aria-labelledby="shop-heading"
        className="space-y-4 rounded-[var(--radius-md)] bg-[var(--band-bg)] p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <Avatar
            size="lg"
            name={shop.name}
            src={shop.avatar?.thumbnailUrl ?? shop.avatar?.url}
            className="shrink-0"
          />
          <h2 id="shop-heading" className="text-xl font-semibold">
            {shop.name}
          </h2>
        </div>
        {shop.story && (
          <p className="whitespace-pre-line leading-relaxed text-[var(--band-muted)]">
            {shop.story}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href={'/shops/' + encodeURIComponent(shop.slug)} className={link}>
            Xem gian hàng <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {source.kind === 'PRODUCT' &&
            (source.slug ? (
              <Link href={'/products/' + encodeURIComponent(source.slug)} className={link}>
                Xem sản phẩm <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <p className="text-sm text-[var(--band-muted)]">Sản phẩm hiện không bán</p>
            ))}
        </div>
      </section>
    </article>
  );
}
