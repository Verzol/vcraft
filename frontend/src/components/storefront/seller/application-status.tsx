'use client';

import { Alert } from '@/components/arc/alert/alert';
import { Badge, type BadgeTone } from '@/components/arc/badge/badge';
import { CtaLink } from './cta-link';
import { formatDate, type SellerApplication } from '@/lib/seller-application';

const STATUS: Record<
  Exclude<SellerApplication['status'], 'DRAFT'>,
  { label: string; tone: BadgeTone; lead: string }
> = {
  PENDING: {
    label: 'Chờ duyệt',
    tone: 'info',
    lead: 'Ban quản lý làng nghề đang đối chiếu minh chứng của bạn. Trong lúc chờ, hồ sơ không sửa được.',
  },
  NEEDS_REVISION: {
    label: 'Cần chỉnh sửa',
    tone: 'warning',
    lead: 'Ban quản lý cần bạn bổ sung hoặc sửa một số thông tin rồi gửi lại.',
  },
  REJECTED: {
    label: 'Bị từ chối',
    tone: 'danger',
    lead: 'Hồ sơ không được duyệt và không gửi lại được.',
  },
  APPROVED: {
    label: 'Đã duyệt',
    tone: 'success',
    lead: 'Tài khoản của bạn đã có quyền bán. Hãy chuẩn bị gian hàng rồi tự mở khi sẵn sàng.',
  },
};

const NEXT_STEPS = [
  'Ban quản lý đối chiếu minh chứng và thông tin xưởng.',
  'Bạn nhận thông báo kết quả trong chuông thông báo.',
  'Khi được duyệt, gian hàng ở trạng thái Đang chuẩn bị, điền sẵn thông tin từ hồ sơ.',
  'Bạn hoàn thiện gian hàng và tự mở khi đủ điều kiện.',
];

/** UC-01 step 8 and Alt-07 step 1: the page a buyer sees once the application was sent. */
export function ApplicationStatus({ application }: { application: SellerApplication }) {
  if (application.status === 'DRAFT') return null;
  const status = STATUS[application.status];

  return (
    <section
      aria-labelledby="application-status"
      className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)]"
    >
      <div className="flex flex-col gap-4 px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <h2
            id="application-status"
            className="font-display text-2xl font-bold text-[var(--text-primary)]"
          >
            Trạng thái hồ sơ
          </h2>
          <Badge tone={status.tone} size="md" dot>
            {status.label}
          </Badge>
        </div>
        <p className="max-w-[640px] leading-relaxed text-[var(--text-secondary)]">{status.lead}</p>

        {application.decisionReason && (
          <Alert
            tone={application.status === 'REJECTED' ? 'danger' : 'warning'}
            title={application.status === 'REJECTED' ? 'Lý do từ chối' : 'Nội dung cần chỉnh sửa'}
          >
            {application.decisionReason}
          </Alert>
        )}

        <dl className="grid gap-x-8 gap-y-3 border-t border-[var(--border-subtle)] pt-4 text-[15px] sm:grid-cols-[180px_1fr]">
          <dt className="text-[var(--text-muted)]">Tên xưởng</dt>
          <dd className="font-medium text-[var(--text-primary)]">{application.shopName}</dd>
          <dt className="text-[var(--text-muted)]">Ngày gửi</dt>
          <dd className="text-[var(--text-primary)]">{formatDate(application.submittedAt)}</dd>
          {application.revision > 1 && (
            <>
              <dt className="text-[var(--text-muted)]">Lần gửi</dt>
              <dd className="text-[var(--text-primary)]">Lần {application.revision}</dd>
            </>
          )}
        </dl>

        {application.status === 'PENDING' && (
          <div className="border-t border-[var(--border-subtle)] pt-4">
            <h3 className="font-semibold text-[var(--text-primary)]">Các bước tiếp theo</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] text-[var(--text-secondary)]">
              {NEXT_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        )}

        {application.status !== 'APPROVED' && (
          <p className="text-[14px] text-[var(--text-muted)]">
            Bạn vẫn mua hàng bình thường trong lúc này.
          </p>
        )}

        {application.status === 'NEEDS_REVISION' && (
          <CtaLink href="/become-seller/apply" label="Chỉnh sửa và gửi lại" />
        )}
        {application.status === 'APPROVED' && <CtaLink href="/seller" label="Vào Kênh người bán" />}
      </div>
    </section>
  );
}
