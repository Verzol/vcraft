'use client';

import { useState } from 'react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Select } from '@/components/arc/select/select';
import { formatVnd } from '@/lib/catalog-data';
import { formatDate } from '@/lib/orders';
import {
  compareInvitations,
  labels,
  quoteActions,
  updatePending,
  type BuyerRfq,
  type Invitation,
} from './buyer-model';
import { heading, hint, panel, PriceFacts } from './buyer-ui';

export function QuoteComparison({
  rfq,
  now,
  busy,
  onAccept,
  onUpdate,
}: {
  rfq: BuyerRfq;
  now: number;
  busy: boolean;
  onAccept: (invitation: Invitation) => void;
  onUpdate: (id: string) => void;
}) {
  const [sort, setSort] = useState<'amount' | 'leadTime'>('amount');
  return (
    <section id="bao-gia" className={panel + ' scroll-mt-32'}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className={heading}>So sánh báo giá</h2>
          <p className={hint + ' mt-1'}>
            {rfq.quoteCount
              ? `${rfq.quoteCount} báo giá · ${rfq.invitations.length} xưởng nhận`
              : 'Chưa có xưởng nào báo giá'}
          </p>
        </div>
        {rfq.quoteCount > 0 && (
          <div className="w-full sm:max-w-64">
            <Select
              label="Sắp xếp theo"
              value={sort}
              options={[
                { value: 'amount', label: 'Tổng giá từ thấp đến cao' },
                { value: 'leadTime', label: 'Thời gian làm nhanh nhất' },
              ]}
              onValueChange={(value) => setSort(value === 'amount' ? 'amount' : 'leadTime')}
            />
          </div>
        )}
      </div>
      <table className="mt-5 block w-full table-fixed text-left text-sm md:table">
        <caption className="sr-only">Báo giá và phản hồi từng xưởng</caption>
        <thead className="hidden text-[var(--text-secondary)] md:table-header-group">
          <tr>
            {['Xưởng nhận', 'Giá cho toàn bộ số lượng', 'Thời gian và điều khoản', 'Phản hồi'].map(
              (name) => (
                <th key={name} className="pb-3 pr-3 font-medium" scope="col">
                  {name}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {compareInvitations(rfq.invitations, sort).map((invitation) => {
            const actions = quoteActions(rfq, invitation, now);
            const quote = actions?.quote;
            return (
              <tr
                key={invitation.id}
                className="block border-t border-[var(--border)] py-5 align-top md:table-row"
              >
                <th
                  className="block space-y-2 text-left font-normal md:table-cell md:py-5 md:pr-4"
                  scope="row"
                >
                  <p className="text-base font-semibold">{invitation.shopName}</p>
                  <Badge>{labels[invitation.status]}</Badge>
                  {quote && <p className={hint}>Phiên bản {quote.revision}</p>}
                  {invitation.quotes.length > 1 && (
                    <details>
                      <summary className="cursor-pointer font-medium text-[var(--brand-bamboo)]">
                        Phiên bản trước
                      </summary>
                      {invitation.quotes.slice(1).map((old) => (
                        <div key={old.id} className="mt-4 space-y-3">
                          <p className="font-semibold">
                            Bản {old.revision} ·{' '}
                            {old.status === 'EXPIRED' ? 'Hết hiệu lực' : labels[old.status]}
                          </p>
                          <PriceFacts quote={old} />
                        </div>
                      ))}
                    </details>
                  )}
                </th>
                {quote && actions ? (
                  <>
                    <td className="mt-4 block space-y-1 md:table-cell md:py-5 md:pr-4">
                      <p className="text-base font-semibold tabular-nums text-[var(--brand-bamboo)]">
                        {formatVnd(quote.amount)}
                      </p>
                      <p>Đơn giá: {formatVnd(quote.unitPrice)}</p>
                      <p>Phí giao: {formatVnd(quote.shippingFee)}</p>
                      <p>
                        Cọc {quote.depositPercent}%: {formatVnd(quote.depositDue)}
                      </p>
                      {!!quote.depositDeadlineDays && (
                        <p>Hạn cọc: {quote.depositDeadlineDays} ngày</p>
                      )}
                    </td>
                    <td className="mt-3 block space-y-1 md:table-cell md:py-5 md:pr-4">
                      <p>Hoàn thành: {quote.leadTime} ngày</p>
                      <p>Hiệu lực đến {formatDate(quote.validUntil)}</p>
                      {quote.terms && (
                        <p className="whitespace-pre-wrap text-[var(--text-secondary)]">
                          {quote.terms}
                        </p>
                      )}
                    </td>
                    <td className="mt-4 block space-y-3 md:table-cell md:py-5">
                      <Badge
                        tone={actions.expired ? 'warning' : actions.valid ? 'success' : 'neutral'}
                      >
                        {actions.expired ? 'Hết hiệu lực' : labels[quote.status]}
                      </Badge>
                      {(actions.valid || actions.expired) && (
                        <div>
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy || !actions.canAccept}
                            onClick={() => onAccept(invitation)}
                          >
                            Chấp nhận báo giá
                          </Button>
                        </div>
                      )}
                      {actions.valid && !actions.canAccept && (
                        <p className={hint}>
                          {rfq.deliveryMethod !== 'PICKUP'
                            ? 'Chưa hỗ trợ chốt đơn giao tận nơi.'
                            : 'Chưa hỗ trợ thanh toán cọc. Bạn chưa thể chấp nhận báo giá này.'}
                        </p>
                      )}
                      {actions.canUpdate && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => onUpdate(quote.id)}
                        >
                          Yêu cầu cập nhật giá
                        </Button>
                      )}
                      {updatePending(invitation, now) && (
                        <p className={hint}>
                          Đang chờ xưởng cập nhật giá
                          {invitation.updateDeadline
                            ? ' đến ' + formatDate(invitation.updateDeadline)
                            : ''}
                          .
                        </p>
                      )}
                      {actions.expired && invitation.updateRequestStatus === 'REJECTED' && (
                        <p className={hint}>Xưởng đã từ chối cập nhật giá.</p>
                      )}
                      {actions.expired &&
                        (invitation.updateRequestStatus === 'EXPIRED' ||
                          (invitation.updateRequestStatus === 'PENDING' &&
                            !updatePending(invitation, now))) && (
                          <p className={hint}>Đã hết hạn trả lời cập nhật giá.</p>
                        )}
                    </td>
                  </>
                ) : (
                  <td
                    colSpan={3}
                    className="mt-2 block text-[var(--text-secondary)] md:table-cell md:py-5"
                  >
                    {invitation.declineReason && <p>{labels[invitation.declineReason]}</p>}
                    {invitation.declineNote && <p>{invitation.declineNote}</p>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
