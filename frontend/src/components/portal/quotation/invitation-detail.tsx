'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Select } from '@/components/arc/select/select';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { ApiError, apiFetch } from '@/lib/api-client';
import { formatDate } from '@/lib/orders';
import {
  BackLink,
  heading,
  History,
  linkStyle,
  LoadFeedback,
  panel,
  QuoteSummary,
  RequestSummary,
  ResponseBadges,
} from './quotation-ui';
import { QuoteForm } from './quote-form';
import {
  declineLabels,
  invitationPath,
  isUpdatePending,
  orderPath,
  rfqLabels,
  useClock,
  useSellerData,
  type Invitation,
} from './seller-quotation';

export function InvitationDetail({ id }: { id: string }) {
  const result = useSellerData<Invitation>(`${invitationPath}/${encodeURIComponent(id)}`);
  if (!result.data || result.loading) return <LoadFeedback {...result} />;
  return <InvitationView invitation={result.data} reload={result.reload} deny={result.deny} />;
}

type Decision = 'decline' | 'decline-update' | 'quotes';

function InvitationView({
  invitation,
  reload,
  deny,
}: {
  invitation: Invitation;
  reload: () => void;
  deny: () => void;
}) {
  const { toast } = useToastStack();
  const now = useClock();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [error, setError] = useState('');
  const { rfq, status, quotes, declineReason, declineNote } = invitation;
  const [latest, ...earlier] = quotes;
  const update = isUpdatePending(invitation, now);
  const accepting =
    ['SENT', 'RECEIVING_QUOTES'].includes(rfq.status) && Date.parse(rfq.deadline) > now;
  const canRespond = status !== 'DECLINED' && (accepting || update);
  const newQuote = status === 'PENDING';
  const paused = invitation.shopStatus !== 'ACTIVE';
  const declining = decision === 'decline';
  const won = latest?.status === 'ACCEPTED';
  const quoteLabel = newQuote ? 'Gửi báo giá' : update ? 'Cập nhật giá' : 'Cập nhật báo giá';

  function clearErrors() {
    setInvalid([]);
    setError('');
  }
  function choose(next: Decision | null) {
    if (saving) return;
    clearErrors();
    setDecision(next);
  }

  async function send(body: Record<string, unknown>) {
    if (!decision || saving) return;
    clearErrors();
    setSaving(true);
    try {
      await apiFetch(`${invitationPath}/${invitation.id}/${decision}`, { method: 'POST', body });
      toast({
        type: 'success',
        title:
          decision === 'quotes'
            ? newQuote
              ? 'Đã gửi báo giá'
              : 'Đã cập nhật báo giá'
            : declining
              ? 'Đã từ chối yêu cầu'
              : 'Đã từ chối cập nhật giá',
      });
      reload();
    } catch (err) {
      if (err instanceof ApiError && [403, 404].includes(err.status)) return deny();
      if (err instanceof ApiError && err.status === 422) {
        const details = err.details?.errors;
        if (Array.isArray(details)) setInvalid(details.map((issue) => String(issue).split(' ')[0]));
        setError(err.message);
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        );
      } else {
        const title =
          err instanceof ApiError ? err.message : 'Không gửi được phản hồi. Vui lòng thử lại.';
        toast({ type: 'error', title, duration: 6000 });
        setError(title);
      }
    } finally {
      setSaving(false);
    }
  }

  function decline() {
    if (declining && !reason) {
      setInvalid(['declineReason']);
      document.getElementById('declineReason')?.focus();
      return;
    }
    if (declining && reason === 'OTHER' && !note.trim()) {
      setInvalid(['declineNote']);
      document.getElementById('declineNote')?.focus();
      return;
    }
    void send(declining ? { declineReason: reason, declineNote: note.trim() || undefined } : {});
  }

  return (
    <div className="mx-auto max-w-[1040px] space-y-4 text-sm text-[var(--text-primary)] [overflow-wrap:anywhere]">
      <BackLink href={invitationPath}>Yêu cầu báo giá</BackLink>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={heading}>{rfq.code}</h1>
        <ResponseBadges item={invitation} now={now} />
      </header>
      {update && (
        <Alert tone="warning" title="Khách yêu cầu cập nhật giá">
          Hạn trả lời: {formatDate(invitation.updateDeadline!)}. Vui lòng chọn lại ngày hết hiệu lực
          khi cập nhật.
        </Alert>
      )}
      {rfq.status === 'CANCELLED' && status === 'QUOTED' && rfq.cancelReason && (
        <Alert tone="info" title="Khách đã hủy yêu cầu">
          {rfq.cancelReason}
        </Alert>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <RequestSummary rfq={rfq} won={won} />
        <div className="min-w-0 space-y-4 lg:row-span-2">
          {decision === 'quotes' ? (
            <section className={panel}>
              <QuoteForm
                invitation={invitation}
                now={now}
                saving={saving}
                serverFields={invalid}
                onEdit={clearErrors}
                onCancel={() => choose(null)}
                onSend={send}
              />
              {error && (
                <div className="mt-3">
                  <Alert tone="danger" title={error} />
                </div>
              )}
            </section>
          ) : (
            <section className={panel + ' space-y-4'}>
              {latest ? (
                <QuoteSummary quote={latest} now={now} />
              ) : declineReason ? (
                <div className="space-y-2">
                  <h2 className="font-semibold">Lý do không nhận</h2>
                  <p>{declineLabels[declineReason]}</p>
                  {declineNote && <p className="whitespace-pre-wrap">{declineNote}</p>}
                </div>
              ) : (
                <div className="space-y-2">
                  <h2 className="font-semibold">Phản hồi của xưởng</h2>
                  <p className="text-[var(--text-secondary)]">
                    {canRespond
                      ? 'Báo giá cho toàn bộ số lượng hoặc cho khách biết lý do nếu xưởng không nhận được đơn này.'
                      : 'Yêu cầu này đã đóng nhận báo giá.'}
                  </p>
                </div>
              )}
              {won && rfq.orderId && (
                <Link className={linkStyle} href={`${orderPath}/${rfq.orderId}`}>
                  Xem đơn đặt riêng →
                </Link>
              )}
              {canRespond && paused && (
                <Alert
                  tone="warning"
                  title="Gian hàng đang tạm ngừng nên không thể gửi hoặc cập nhật báo giá."
                />
              )}
              {canRespond && (
                <div className="flex flex-wrap gap-2">
                  {!paused && <Button onClick={() => choose('quotes')}>{quoteLabel}</Button>}
                  {(newQuote || update) && (
                    <Button
                      variant="secondary"
                      onClick={() => choose(update ? 'decline-update' : 'decline')}
                    >
                      {update ? 'Từ chối cập nhật' : 'Không nhận'}
                    </Button>
                  )}
                </div>
              )}
            </section>
          )}
          {!!earlier.length && (
            <details className={panel}>
              <summary className="cursor-pointer font-medium">
                Các phiên bản trước ({earlier.length})
              </summary>
              {earlier.map((quote) => (
                <div key={quote.id} className="mt-4 border-t border-[var(--border)] pt-4">
                  <QuoteSummary quote={quote} now={now} />
                </div>
              ))}
            </details>
          )}
        </div>
        <History
          events={rfq.events ?? []}
          labels={won ? rfqLabels : { ...rfqLabels, ACCEPTED: 'Đã đóng' }}
        />
      </div>
      <Dialog
        open={declining || decision === 'decline-update'}
        onOpenChange={(value) => {
          if (!value) choose(null);
        }}
      >
        <DialogContent
          title={declining ? 'Không nhận yêu cầu?' : 'Từ chối cập nhật giá?'}
          description={
            declining
              ? 'Sau khi xác nhận, xưởng không thể gửi báo giá cho yêu cầu này.'
              : 'Báo giá hiện tại sẽ giữ trạng thái hết hiệu lực.'
          }
        >
          <div className="space-y-4">
            {declining && (
              <>
                <Select
                  label="Lý do không nhận"
                  id="declineReason"
                  value={reason}
                  disabled={saving}
                  placeholder="Chọn lý do"
                  onValueChange={(value) => {
                    setReason(value);
                    clearErrors();
                  }}
                  options={Object.entries(declineLabels).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
                {invalid.includes('declineReason') && (
                  <p role="alert" className="text-[var(--status-danger-fg)]">
                    Chọn lý do không nhận.
                  </p>
                )}
                <Textarea
                  id="declineNote"
                  label={reason === 'OTHER' ? 'Ghi chú lý do' : 'Ghi chú (không bắt buộc)'}
                  value={note}
                  required={reason === 'OTHER'}
                  disabled={saving}
                  maxLength={300}
                  onChange={(event) => {
                    setNote(event.target.value);
                    clearErrors();
                  }}
                  error={
                    invalid.includes('declineNote') ? 'Vui lòng nhập lý do không nhận.' : undefined
                  }
                />
              </>
            )}
            {error && <Alert title={error} tone="danger" />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={saving} onClick={() => choose(null)}>
                Quay lại
              </Button>
              <Button variant="danger" loading={saving} onClick={decline}>
                {declining ? 'Xác nhận không nhận' : 'Xác nhận từ chối'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
