'use client';

import { CalendarDays } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Calendar } from '@/components/arc/calendar/calendar';
import { Input } from '@/components/arc/input/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover';
import { RadioCards } from '@/components/arc/radio-cards/radio-cards';
import { Textarea } from '@/components/arc/textarea/textarea';
import { formatVnd } from '@/lib/catalog-data';
import { Fact } from './quotation-ui';
import type { Invitation } from './seller-quotation';

const numeric = {
  unitPrice: { label: 'Đơn giá (đồng)', min: 1_000, max: 1_000_000_000 },
  shippingFee: { label: 'Phí giao (đồng)', min: 0, max: 50_000_000 },
  leadTime: { label: 'Thời gian hoàn thành (ngày)', min: 1, max: 365 },
  depositDeadlineDays: { label: 'Hạn đặt cọc (ngày)', min: 1, max: 14 },
};

type NumberKey = keyof typeof numeric;
type Field = NumberKey | 'validUntil' | 'depositPercent' | 'terms';
type Errors = Partial<Record<Field, string>>;
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

// The calendar selects local calendar days. Only the response deadline is a UTC instant.
function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function validityRange(now: number) {
  const day = new Date(dateFormat.format(now) + 'T00:00:00');
  const after = (days: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
  return { min: after(1), max: after(90) };
}

const fieldError = 'mt-1 text-[13.5px] text-[var(--status-danger-fg)]';

export function QuoteForm({
  invitation,
  now,
  saving,
  serverFields,
  onEdit,
  onCancel,
  onSend,
}: {
  invitation: Invitation;
  now: number;
  saving: boolean;
  serverFields: string[];
  onEdit: () => void;
  onCancel: () => void;
  onSend: (body: Record<string, unknown>) => void;
}) {
  const {
    rfq,
    quotes: [previous],
  } = invitation;
  const pickup = rfq.deliveryMethod === 'PICKUP';
  const [values, setValues] = useState({
    unitPrice: String(previous?.unitPrice ?? ''),
    shippingFee: String(previous?.shippingFee ?? (pickup ? 0 : '')),
    leadTime: String(previous?.leadTime ?? ''),
    depositDeadlineDays: String(previous?.depositDeadlineDays ?? 3),
    depositPercent: String(previous?.depositPercent ?? ''),
    terms: previous?.terms ?? '',
  });
  const [validUntil, setValidUntil] = useState<Date>();
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<NumberKey, boolean>>>({});
  const { min, max } = validityRange(now);
  const deposit = Number(values.depositPercent);
  const { unitPrice, shippingFee } = values;
  const errors: Errors = {};
  for (const key of Object.keys(numeric) as NumberKey[]) {
    if (key === 'depositDeadlineDays' && !deposit) continue;
    const range = numeric[key];
    const n = Number(values[key]);
    if (!/^\d+$/.test(values[key]) || n < range.min || n > range.max) {
      errors[key] =
        `Nhập số nguyên từ ${range.min.toLocaleString('vi-VN')} đến ${range.max.toLocaleString('vi-VN')}.`;
    }
  }
  if (pickup && Number(shippingFee) !== 0)
    errors.shippingFee = 'Phí giao phải bằng 0 khi nhận tại xưởng.';
  if (!['0', '30', '50'].includes(values.depositPercent)) errors.depositPercent = 'Chọn tỷ lệ cọc.';
  if (!validUntil || validUntil < min || validUntil > max)
    errors.validUntil = 'Chọn ngày từ ngày mai đến 90 ngày tới.';

  const amount =
    errors.unitPrice || errors.shippingFee
      ? null
      : Number(unitPrice) * rfq.quantity + Number(shippingFee);
  // The total fits safely in a JS number, but multiplying by 50 may exceed MAX_SAFE_INTEGER.
  const depositDue =
    amount === null || errors.depositPercent
      ? null
      : Number((BigInt(amount) * BigInt(deposit) + 50n) / 100n);
  const earlier = validUntil && dateKey(validUntil) < dateFormat.format(new Date(rfq.deadline));
  function error(key: Field) {
    if (serverFields.includes(key)) return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.';
    return submitted || (key in numeric && touched[key as NumberKey]) ? errors[key] : undefined;
  }
  function numberField(key: NumberKey) {
    return (
      <Input
        id={key}
        name={key}
        label={numeric[key].label}
        inputMode="numeric"
        required
        readOnly={pickup && key === 'shippingFee'}
        value={values[key]}
        error={error(key)}
        onBlur={() => {
          if (values[key]) setTouched({ ...touched, [key]: true });
        }}
        onChange={(event) => setValues({ ...values, [key]: event.target.value })}
      />
    );
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (!validUntil || Object.keys(errors).length) {
      const form = event.currentTarget;
      requestAnimationFrame(() =>
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    onSend({
      revision: previous?.revision,
      unitPrice: Number(values.unitPrice),
      shippingFee: Number(values.shippingFee),
      leadTime: Number(values.leadTime),
      depositPercent: deposit,
      depositDeadlineDays: deposit ? Number(values.depositDeadlineDays) : undefined,
      validUntil: dateKey(validUntil),
      terms: values.terms.trim() || undefined,
    });
  }

  return (
    <form noValidate onSubmit={submit} onChangeCapture={onEdit} className="space-y-4">
      <h2 className="text-base font-semibold">
        {previous ? 'Cập nhật báo giá' : 'Báo giá cho khách'}
      </h2>
      <p className="text-[var(--text-secondary)]">
        Áp dụng cho toàn bộ {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}. Thời gian hoàn thành
        tính từ khi khách chấp nhận.
      </p>
      <fieldset disabled={saving} className="grid min-w-0 gap-4">
        {numberField('unitPrice')}
        {numberField('shippingFee')}
        {numberField('leadTime')}
        <div>
          <p id="depositLabel" className="mb-2 font-medium">
            Tỷ lệ cọc
          </p>
          <RadioCards
            name="depositPercent"
            aria-labelledby="depositLabel"
            required
            disabled={saving}
            aria-invalid={!!error('depositPercent')}
            tabIndex={-1}
            options={['0', '30', '50'].map((value) => ({ value, label: value + '%' }))}
            minColumnWidth={88}
            value={values.depositPercent}
            onValueChange={(value) => {
              onEdit();
              setValues({ ...values, depositPercent: value });
            }}
          />
          {error('depositPercent') && (
            <p role="alert" className={fieldError}>
              {error('depositPercent')}
            </p>
          )}
        </div>
        {deposit > 0 && numberField('depositDeadlineDays')}
        <div>
          <label htmlFor="validUntil" className="mb-2 block font-medium">
            Hiệu lực đến ngày
          </label>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              id="validUntil"
              type="button"
              aria-invalid={!!error('validUntil')}
              className="flex h-11 w-full items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-3"
            >
              <CalendarDays size={17} aria-hidden />
              {validUntil ? validUntil.toLocaleDateString('vi-VN') : 'Chọn ngày hết hiệu lực'}
            </PopoverTrigger>
            <PopoverContent aria-label="Chọn ngày hết hiệu lực" className="w-[330px]">
              <Calendar
                locale="vi-VN"
                minDate={min}
                maxDate={max}
                value={validUntil}
                onChange={(date) => {
                  onEdit();
                  setValidUntil(date);
                  setOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
          {error('validUntil') && (
            <p role="alert" className={fieldError}>
              {error('validUntil')}
            </p>
          )}
        </div>
        {earlier && (
          <Alert
            tone="warning"
            title="Báo giá sẽ hết hiệu lực trước khi yêu cầu đóng nhận báo giá"
          />
        )}
        <Textarea
          label="Ghi chú (không bắt buộc)"
          name="terms"
          rows={3}
          maxLength={500}
          placeholder="Chất liệu, quy cách, điều kiện..."
          value={values.terms}
          error={error('terms')}
          onChange={(event) => setValues({ ...values, terms: event.target.value })}
        />
      </fieldset>
      <div
        className="space-y-2 rounded-[var(--radius-sm)] bg-[var(--bg-warm-tint)] p-3"
        aria-live="polite"
      >
        <Fact label="Tổng giá trị">{amount === null ? '—' : formatVnd(amount)}</Fact>
        <Fact label="Số tiền cọc">{depositDue === null ? '—' : formatVnd(depositDue)}</Fact>
      </div>
      {submitted && !!Object.keys(errors).length && (
        <p role="alert" className={fieldError}>
          Thông tin báo giá chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>
          Quay lại
        </Button>
        <Button type="submit" loading={saving}>
          Gửi báo giá
        </Button>
      </div>
    </form>
  );
}
