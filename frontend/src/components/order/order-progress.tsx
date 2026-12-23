'use client';

import { Check, RotateCcw, X } from 'lucide-react';
import type { OrderView } from '@/lib/checkout';
import {
  ACTOR_LABEL,
  doneCount,
  ENDING_ACTIONS,
  formatDate,
  HISTORY_LABEL,
  milestones,
} from '@/lib/orders';

/** Row dots for lists: done milestones filled, the next one ringed, the rest hollow. */
export function MiniTracker({
  state,
  deliveryMethod,
  paymentMethod,
  label,
  meta,
}: {
  state: string;
  deliveryMethod: string;
  paymentMethod: string | null;
  label: string;
  /** Muted text after the label, e.g. "2 giờ trước". */
  meta?: string;
}) {
  const steps = milestones(deliveryMethod, paymentMethod);
  const done = doneCount(state, deliveryMethod, paymentMethod);
  const ended = done === null;
  return (
    <div className="min-w-0">
      <div className="flex items-center" aria-hidden>
        {steps.map((s, i) => {
          const filled = !ended && i < (done ?? 0);
          const next = !ended && i === done;
          return (
            <span key={s.key} className="flex items-center">
              {i > 0 && (
                <span
                  className={`h-[2px] w-5 sm:w-7 ${filled ? 'bg-[var(--brand-bamboo)]' : 'bg-[var(--border)]'}`}
                />
              )}
              <span
                className={`h-2.5 w-2.5 rounded-full border-2 ${
                  ended
                    ? 'border-[var(--border)] bg-[var(--bg-surface)]'
                    : filled
                      ? 'border-[var(--brand-bamboo)] bg-[var(--brand-bamboo)]'
                      : next
                        ? 'border-[var(--brand-bamboo)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border)] bg-[var(--bg-surface)]'
                }`}
              />
            </span>
          );
        })}
      </div>
      <p
        className={`mt-1.5 text-[13px] font-medium ${
          ended
            ? 'text-[var(--status-danger-fg)]'
            : state === 'COMPLETED'
              ? 'text-[var(--status-success-fg)]'
              : 'text-[var(--text-primary)]'
        }`}
      >
        {label}
        {meta && <span className="font-normal text-[var(--text-muted)]"> · {meta}</span>}
      </p>
    </div>
  );
}

type StepStatus = 'done' | 'current' | 'upcoming' | 'ended' | 'refunded';

interface Step {
  key: string;
  label: string;
  status: StepStatus;
  at?: string;
  by?: string;
  note?: string;
}

/** Builds the workflow: milestones from history, the next one as current, endings and refunds. */
function buildSteps(order: OrderView, currentNote: string): Step[] {
  const history = [...order.history].reverse();
  const find = (actions: string[]) => history.find((h) => actions.includes(h.action));
  const ending = history.find((h) => ENDING_ACTIONS.includes(h.action));
  const steps: Step[] = [];
  let open = true;
  for (const m of milestones(order.deliveryMethod, order.paymentMethod)) {
    const hit = find(m.actions);
    if (hit) {
      steps.push({
        key: m.key,
        label: m.label,
        status: 'done',
        at: hit.occurredAt,
        by: ACTOR_LABEL[hit.actor],
      });
    } else if (ending) {
      break;
    } else if (open) {
      steps.push({ key: m.key, label: m.label, status: 'current', note: currentNote });
      open = false;
    } else {
      steps.push({ key: m.key, label: m.label, status: 'upcoming' });
    }
  }
  if (ending) {
    // UC-33 Alt-01: what the workshop kept off sale is part of its cancel.
    const damaged = find(['DAMAGED']);
    steps.push({
      key: 'END',
      label: HISTORY_LABEL[ending.action] ?? ending.action,
      status: 'ended',
      at: ending.occurredAt,
      by: ACTOR_LABEL[ending.actor],
      note:
        [ending.reason && `Lý do: ${ending.reason}`, damaged && `Hàng hư hỏng: ${damaged.reason}`]
          .filter(Boolean)
          .join('\n') || undefined,
    });
  }
  const refunded = find(['REFUNDED']);
  const refundFailed = refunded ? undefined : find(['REFUND_FAILED']);
  if (refundFailed) {
    // UC-33 Alt-10: the order stays cancelled; the money still has to go back by hand.
    steps.push({
      key: 'REFUND_FAILED',
      label: 'Hoàn tiền chưa thành công',
      status: 'ended',
      at: refundFailed.occurredAt,
      by: ACTOR_LABEL.SYSTEM,
    });
  }
  if (refunded) {
    steps.push({
      key: 'REFUND',
      label: 'Đã hoàn tiền',
      status: 'refunded',
      at: refunded.occurredAt,
    });
  }
  return steps;
}

/** UC-32 "Lịch sử trạng thái" as a top-down workflow: where the order is and what comes next. */
export function OrderProgress({ order, currentNote }: { order: OrderView; currentNote: string }) {
  const steps = buildSteps(order, currentNote);
  return (
    <ol className="relative">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && (
              <span
                aria-hidden
                className={`absolute left-[11px] top-7 bottom-1 w-[2px] ${
                  step.status === 'done' ? 'bg-[var(--brand-bamboo)]' : 'bg-[var(--border)]'
                }`}
              />
            )}
            <StepDot status={step.status} />
            <div className="min-w-0 pt-0.5">
              <p
                className={`text-[14.5px] ${
                  step.status === 'upcoming'
                    ? 'text-[var(--text-muted)]'
                    : step.status === 'ended'
                      ? 'font-semibold text-[var(--status-danger-fg)]'
                      : 'font-semibold text-[var(--text-primary)]'
                }`}
              >
                {step.label}
                {step.status === 'current' && (
                  <span className="ml-2 align-middle text-[12px] font-medium text-[var(--brand-bamboo)]">
                    Đang ở bước này
                  </span>
                )}
              </p>
              {step.at && (
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {formatDate(step.at)}
                  {step.by && ` · ${step.by}`}
                </p>
              )}
              {step.note && (
                <p className="mt-0.5 whitespace-pre-line text-[13px] text-[var(--text-secondary)]">
                  {step.note}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function StepDot({ status }: { status: StepStatus }) {
  const base = 'relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full';
  switch (status) {
    case 'done':
      return (
        <span className={`${base} bg-[var(--brand-bamboo)] text-white`}>
          <Check size={14} strokeWidth={2.5} aria-hidden />
        </span>
      );
    case 'current':
      return (
        <span className={`${base} border-2 border-[var(--brand-bamboo)] bg-[var(--bg-surface)]`}>
          <span className="h-2 w-2 rounded-full bg-[var(--brand-bamboo)]" />
        </span>
      );
    case 'ended':
      return (
        <span className={`${base} bg-[var(--status-danger-fg)] text-white`}>
          <X size={14} strokeWidth={2.5} aria-hidden />
        </span>
      );
    case 'refunded':
      return (
        <span className={`${base} bg-[var(--status-success-fg)] text-white`}>
          <RotateCcw size={13} strokeWidth={2.25} aria-hidden />
        </span>
      );
    default:
      return <span className={`${base} border-2 border-[var(--border)] bg-[var(--bg-surface)]`} />;
  }
}
