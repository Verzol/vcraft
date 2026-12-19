'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Input } from '@/components/arc/input/input';
import { Select } from '@/components/arc/select/select';
import { Switch } from '@/components/arc/switch/switch';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  dateText,
  errorText,
  lotSource,
  lotsPath,
  qrFailure,
  type Category,
  type LotDetail,
  type Sources,
} from './lot-ui';

const invalid = 'Thông tin lô chưa hợp lệ. Vui lòng kiểm tra các trường báo lỗi.';
const unavailable =
  'Chưa có phân loại phù hợp để chọn. Vui lòng chọn phân loại gần nhất hoặc liên hệ BQL để thêm phân loại.';
const missingProductCategory =
  'Sản phẩm chưa có phân loại. Vui lòng bổ sung phân loại cho sản phẩm trước khi tạo lô, hoặc liên hệ BQL nếu chưa có phân loại nào để chọn.';
const visibility = { DRAFT: 'Nháp', PUBLISHED: 'Hiển thị', HIDDEN: 'Ẩn' };
const noMatch = 'no-match';
const orderPrefix = 'order:';
const fieldOrder = [
  'source',
  'categoryId',
  'name',
  'quantity',
  'startDate',
  'description',
] as const;
type Field = (typeof fieldOrder)[number];
type Errors = Partial<Record<Field, string>>;
type FormProps = {
  lot?: LotDetail;
  sources?: Sources;
  onSaved: (id: string) => void;
  onClose: () => void;
  onDenied: (error: ApiError) => void;
};

function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
}

function validate(field: Field, value: string, earliest?: string) {
  const trimmed = value.trim();
  switch (field) {
    case 'source':
      return !value ? 'Chọn sản phẩm hoặc đơn đặt riêng của xưởng.' : '';
    case 'categoryId':
      return !value ? 'Chọn phân loại cho lô đặt riêng.' : value === noMatch ? unavailable : '';
    case 'name':
      return !trimmed || trimmed.includes('\0') || Array.from(trimmed).length > 150
        ? 'Nhập tên lô từ 1 đến 150 ký tự.'
        : '';
    case 'quantity':
      return !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 2147483647
        ? 'Nhập số nguyên từ 1 đến 2.147.483.647.'
        : '';
    case 'startDate': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') || value > today())
        return 'Chọn ngày bắt đầu không sau hôm nay.';
      if (earliest && value > earliest)
        return 'Ngày bắt đầu không được sau mốc đầu tiên (' + dateText(earliest) + ').';
      return '';
    }
    case 'description':
      return trimmed.includes('\0') || Array.from(trimmed).length > 1000
        ? 'Mô tả không quá 1.000 ký tự.'
        : '';
  }
}

export function LotForm({ lot, sources, onClose, onSaved, onDenied }: FormProps) {
  const { toast } = useToastStack();
  const [values, setValues] = useState({
    source: '',
    categoryId: lot?.categoryId ?? '',
    name: lot?.name ?? '',
    quantity: lot ? String(lot.quantity) : '',
    startDate: lot?.startDate ?? today(),
    description: lot?.description ?? '',
  });
  const [listed, setListed] = useState(lot?.listOnProduct ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<LotDetail>();
  const [categories, setCategories] = useState<Category[]>();
  const [categoryError, setCategoryError] = useState('');
  const [revision, setRevision] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const isOrder = lot ? !!lot.orderId : values.source.startsWith(orderPrefix);
  const product = sources?.products.find((item) => item.id === values.source);
  const sourceError = product?.category === null ? missingProductCategory : errors.source;
  const earliest = lot?.steps[0]?.stepDate;
  const empty = isOrder && categories?.length === 0 && !lot;
  const submitBlocked =
    (!!product && !!sourceError) || empty || (isOrder && (!categories || !!categoryError));
  const sourceOptions = [
    ...(sources?.products.map((item) => ({
      value: item.id,
      label: `${item.name} · ${visibility[item.visibility]}`,
    })) ?? []),
    ...(sources?.orders.map((order) => ({
      value: orderPrefix + order.id,
      label: 'Đơn đặt riêng · ' + order.code,
    })) ?? []),
  ];
  const currentHidden =
    !!lot && isOrder && !!categories && !categories.some((item) => item.id === lot.categoryId);
  const categoryOptions = [
    ...(currentHidden
      ? [{ value: lot.categoryId, label: lot.category.name + ' · Đang dùng (đã ẩn)' }]
      : []),
    ...(categories?.map((item) => ({ value: item.id, label: item.name })) ?? []),
    ...(categories?.length ? [{ value: noMatch, label: 'Không có phân loại phù hợp' }] : []),
  ];

  useEffect(() => {
    if (!isOrder) return;
    const ctrl = new AbortController();
    const { signal } = ctrl;
    apiFetch<Category[]>('/categories', { signal, cache: 'no-store' })
      .then((items) => {
        if (!signal.aborted) {
          setCategories(items);
          setCategoryError('');
        }
      })
      .catch((cause) => {
        if (!signal.aborted) setCategoryError(errorText(cause));
      });
    return () => ctrl.abort();
  }, [isOrder, revision]);

  function setField(field: Field, value: string) {
    setValues((current) => ({
      ...current,
      [field]: value,
      ...(field === 'source' ? { categoryId: '' } : {}),
    }));
    setErrors((current) => ({
      ...current,
      [field]: current[field] || value === noMatch ? validate(field, value, earliest) : undefined,
      ...(field === 'source' ? { categoryId: undefined } : {}),
    }));
    setFormError('');
  }
  function control(field: Field) {
    return {
      id: 'lot-' + field,
      disabled: saving,
      value: values[field],
      error: errors[field] || undefined,
      onChange: (event: { target: { value: string } }) => setField(field, event.target.value),
      onBlur: () => {
        if (values[field] && !errors[field])
          setErrors((current) => ({
            ...current,
            [field]: validate(field, values[field], earliest),
          }));
      },
    };
  }
  function report(next: Errors, text: string) {
    setErrors(next);
    setFormError(text);
    const first = fieldOrder.find((field) => next[field]);
    if (first)
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('#lot-' + first)?.focus(),
      );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || saved || submitBlocked) return;
    const next: Errors = {};
    for (const field of fieldOrder) {
      if ((field === 'source' && lot) || (field === 'categoryId' && !isOrder)) continue;
      const error = validate(field, values[field], earliest);
      if (error) next[field] = error;
    }
    if (Object.keys(next).length) return report(next, invalid);
    const metadata = {
      name: values.name.trim(),
      quantity: Number(values.quantity),
      startDate: values.startDate,
      description: values.description.trim() || null,
      ...(isOrder ? { categoryId: values.categoryId } : {}),
      ...(lot?.productId ? { listOnProduct: listed } : {}),
    };
    const body = lot
      ? Object.fromEntries(
          Object.entries(metadata).filter(([key, value]) => lot[key as keyof LotDetail] !== value),
        )
      : {
          ...metadata,
          ...(isOrder
            ? { orderId: values.source.slice(orderPrefix.length) }
            : { productId: values.source }),
        };
    if (lot && !Object.keys(body).length) return onClose();
    setSaving(true);
    setFormError('');
    try {
      const result = await apiFetch<{ id: string }>(lot ? lotsPath + '/' + lot.id : lotsPath, {
        method: lot ? 'PATCH' : 'POST',
        body,
      });
      toast({ type: 'success', title: lot ? 'Đã lưu thông tin lô' : 'Đã tạo lô sản xuất' });
      onSaved(result.id);
    } catch (cause) {
      const created = qrFailure(cause);
      if (created && !lot) {
        setSaved(created);
        toast({ type: 'error', title: errorText(cause), duration: 6000 });
      } else if (cause instanceof ApiError) {
        if (cause.status === 403 || cause.status === 404) return onDenied(cause);
        if (lot && cause.status === 409) {
          toast({ type: 'error', title: cause.message, duration: 6000 });
          return onSaved(lot.id);
        }
        if (cause.code === 'ERR-UC14-02') return report({ source: cause.message }, '');
        if (cause.code === 'ERR-UC14-09') return report({ source: missingProductCategory }, '');
        if (cause.code === 'ERR-UC14-08') {
          setRevision((v) => v + 1);
          setValues((current) => ({ ...current, categoryId: '' }));
          return report({ categoryId: unavailable }, '');
        }
        const fields = cause.details?.errors;
        if (Array.isArray(fields)) {
          const mapped: Errors = {};
          for (const field of fieldOrder) if (fields.includes(field)) mapped[field] = cause.message;
          if (fields.includes('orderId') || fields.includes('productId'))
            mapped.source = cause.message;
          return report(mapped, Object.keys(mapped).length ? '' : cause.message);
        }
        setFormError(cause.message);
      } else setFormError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open || saving) return;
        if (saved) onSaved(saved.id);
        else onClose();
      }}
    >
      {saved ? (
        <DialogContent
          title={`Đã tạo lô ${saved.code}`}
          description="Lô đã được lưu. Không cần tạo lại."
        >
          <div className="space-y-4">
            <p className="break-all text-sm">{saved.qrUrl}</p>
            <Alert tone="warning" title="Chưa sinh mã QR thành công. Vui lòng thử lại." />
            <Button onClick={() => onSaved(saved.id)}>Sinh lại QR</Button>
          </div>
        </DialogContent>
      ) : (
        <DialogContent
          className="!w-[min(560px,94vw)]"
          title={lot ? 'Sửa thông tin lô' : 'Tạo lô sản xuất'}
          description={
            lot
              ? `${lot.code} · ${lotSource(lot)}`
              : 'Chọn một nguồn cho lô. Không thể đổi nguồn sau khi tạo.'
          }
        >
          <form noValidate ref={formRef} onSubmit={save} className="space-y-4">
            {!lot && (
              <div>
                <Select
                  id="lot-source"
                  label="Đối tượng của lô"
                  required
                  disabled={saving}
                  options={sourceOptions}
                  placeholder="Chọn sản phẩm hoặc đơn đặt riêng"
                  value={values.source}
                  onValueChange={(value) => setField('source', value)}
                  description={
                    product?.category && !sourceError
                      ? 'Phân loại: ' + product.category.name
                      : !product
                        ? 'Chỉ những đơn đặt riêng đang sản xuất mới tạo được lô.'
                        : undefined
                  }
                />
                {sourceError && <FieldError text={sourceError} />}
              </div>
            )}
            {isOrder && (
              <div>
                {categoryError ? (
                  <Alert tone="danger" title={categoryError}>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setCategoryError('');
                        setRevision((v) => v + 1);
                      }}
                    >
                      Thử lại
                    </Button>
                  </Alert>
                ) : !categories ? (
                  <LoadingState size="inline" label="Đang tải phân loại..." />
                ) : (
                  <Select
                    id="lot-categoryId"
                    label="Phân loại"
                    required
                    placeholder="Chọn phân loại"
                    disabled={saving || empty}
                    options={categoryOptions}
                    value={values.categoryId}
                    onValueChange={(value) => setField('categoryId', value)}
                  />
                )}
                {(empty || errors.categoryId) && (
                  <FieldError text={empty ? unavailable : errors.categoryId!} />
                )}
              </div>
            )}
            <Input
              {...control('name')}
              label="Tên lô"
              required
              placeholder="Ví dụ: Lô giỏ mây tháng 11"
              description="Tên và mô tả sẽ hiển thị công khai. Không nhập thông tin cá nhân của người mua."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                {...control('quantity')}
                label="Số lượng trong lô"
                required
                inputMode="numeric"
                placeholder="Ví dụ: 200"
              />
              <Input
                {...control('startDate')}
                label="Ngày bắt đầu"
                required
                type="date"
                max={earliest ?? today()}
              />
            </div>
            <Textarea
              {...control('description')}
              label="Mô tả lô (không bắt buộc)"
              rows={3}
              description="Tối đa 1.000 ký tự."
            />
            {lot?.productId && (
              <Switch
                label="Hiển thị lô trên trang sản phẩm"
                checked={listed}
                disabled={saving}
                onCheckedChange={setListed}
              />
            )}
            {formError && <Alert tone="danger" title={formError} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
                Hủy
              </Button>
              <Button type="submit" loading={saving} disabled={submitBlocked}>
                {lot ? 'Lưu' : 'Tạo lô'}
              </Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function FieldError({ text }: { text: string }) {
  return (
    <p role="alert" className="mt-1.5 text-[13.5px] text-[var(--danger)]">
      {text}
    </p>
  );
}
