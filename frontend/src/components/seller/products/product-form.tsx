'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { FileDropzone, type FileDropzoneUpload } from '@/components/arc/file-dropzone/file-dropzone';
import { Input } from '@/components/arc/input/input';
import { MoneyInput } from '@/components/arc/money-input/money-input';
import { RadioCards } from '@/components/arc/radio-cards/radio-cards';
import { Select } from '@/components/arc/select/select';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { ApiError } from '@/lib/api-client';
import {
  createProduct,
  DELIVERY_HREF,
  ERR,
  getSellerProduct,
  IMAGE_ACCEPT,
  KIND_LABEL,
  MESSAGES,
  PRODUCTS_PATH,
  updateProduct,
  uploadProductImage,
  type SellerProduct,
} from '@/lib/seller-products';
import { listCategories } from '@/lib/shops';
import {
  LIMITS,
  serverFieldErrors,
  toInput,
  validateProduct,
  type FieldErrors,
  type ProductKind,
  type ProductValues,
  type ProductVisibility,
} from './product-model';
import { errorText, ProductDenied, VisibilityBadge } from './product-ui';

const numberText = (n: number | null) => (n === null ? '' : String(n));

const EMPTY: ProductValues = {
  kind: 'READY',
  name: '',
  categoryId: '',
  description: '',
  price: null,
  qty: '',
  weightGram: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
};
const NO_STOCK = { price: null, qty: '', weightGram: '', lengthCm: '', widthCm: '', heightCm: '' };

const valuesFrom = (p: SellerProduct): ProductValues => ({
  kind: p.kind,
  name: p.name,
  categoryId: p.categoryId ?? '',
  description: p.description ?? '',
  price: p.price,
  qty: p.kind === 'READY' ? String(p.availableQty) : '',
  weightGram: numberText(p.weightGram),
  lengthCm: numberText(p.lengthCm),
  widthCm: numberText(p.widthCm),
  heightCm: numberText(p.heightCm),
});

/** UC-09 Alt-04: loads the product, then opens the form. */
export function EditProduct({ id }: { id: string }) {
  const [product, setProduct] = useState<SellerProduct | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    getSellerProduct(id, request.signal)
      .then((next) => {
        setError(null);
        setProduct(next);
      })
      .catch((cause: unknown) => {
        if (!request.signal.aborted) setError(cause);
      });
    return () => request.abort();
  }, [id, attempt]);

  // A malformed id in the address bar (422) is the same as a product that is not there.
  if (error instanceof ApiError && [403, 422].includes(error.status)) return <ProductDenied />;
  if (error) {
    return (
      <Alert tone="danger" title={errorText(error)}>
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Thử lại
        </Button>
      </Alert>
    );
  }
  if (!product) return <LoadingState size="section" />;
  return <ProductForm initial={product} />;
}

/** Steps 2-6, Alt-01 to Alt-04 and Alt-10 to Alt-14. Without `initial` it creates a product. */
export function ProductForm({ initial }: { initial?: SellerProduct }) {
  const router = useRouter();
  const { toast } = useToastStack();
  const [saved, setSaved] = useState<SellerProduct | null>(initial ?? null);
  const [values, setValues] = useState<ProductValues>(() => (initial ? valuesFrom(initial) : EMPTY));
  // One slot per dropzone row, in row order; `assetId` stays null until the upload lands.
  const [images, setImages] = useState<{ rowId: string; assetId: string | null }[]>(() =>
    (initial?.images ?? []).map((img) => ({ rowId: img.id, assetId: img.id })),
  );
  const [categories, setCategories] = useState<{ id: string; name: string }[] | null>(null);
  const [categoriesFailed, setCategoriesFailed] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<{ title: string; code?: string } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState<ProductVisibility | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    listCategories(request.signal)
      .then(setCategories)
      .catch(() => {
        if (!request.signal.aborted) setCategoriesFailed(true);
      });
    return () => request.abort();
  }, []);

  const clearErrors = (...keys: string[]) => {
    setErrors((cur) => Object.fromEntries(Object.entries(cur).filter(([k]) => !keys.includes(k))));
    setFormError(null);
  };
  const set = (patch: Partial<ProductValues>, ...fields: string[]) => {
    setValues((cur) => ({ ...cur, ...patch }));
    clearErrors(...fields);
  };
  const digits = (text: string) => text.replace(/\D/g, '').slice(0, 10);

  const upload: FileDropzoneUpload = async (item, { signal }) => {
    if (!item.file) return;
    setUploading((n) => n + 1);
    setImages((cur) =>
      cur.some((i) => i.rowId === item.id) ? cur : [...cur, { rowId: item.id, assetId: null }],
    );
    try {
      const asset = await uploadProductImage(item.file, signal);
      setImages((cur) =>
        cur.map((i) => (i.rowId === item.id ? { rowId: item.id, assetId: asset.id } : i)),
      );
      clearErrors('imageAssetIds');
    } catch (err) {
      // Alt-02: this row fails, the other images stay.
      throw new Error(
        err instanceof ApiError && [ERR.INVALID_IMAGE, 'ERR-SYS-08'].includes(err.code)
          ? MESSAGES[ERR.INVALID_IMAGE]
          : 'Tải lên không được. Thử lại.',
      );
    } finally {
      setUploading((n) => n - 1);
    }
  };

  const fail = (title: string, fields: FieldErrors = {}, code?: string) => {
    setErrors(fields);
    setFormError({ title, code });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (visibility: ProductVisibility) => {
    const found = validateProduct(values);
    if (Object.keys(found).length) return fail(MESSAGES[ERR.INVALID_INFO], found);

    const assetIds = images.flatMap((i) => (i.assetId ? [i.assetId] : []));
    const input = { ...toInput(values, assetIds, saved), visibility };
    setSaving(visibility);
    try {
      const next = saved ? await updateProduct(saved.id, input) : await createProduct(input);
      const listedNow = visibility === 'PUBLISHED' && saved?.visibility !== 'PUBLISHED';
      toast({
        type: 'success',
        title: listedNow ? 'Sản phẩm đã hiển thị' : 'Đã lưu sản phẩm',
        description:
          listedNow && next.shopStatus === 'PREPARING'
            ? 'Sản phẩm sẽ công khai khi bạn mở gian hàng.'
            : next.name,
      });
      if (listedNow) return router.push(PRODUCTS_PATH); // step 7
      if (!saved) return router.replace(`${PRODUCTS_PATH}/${next.id}`);
      setSaved(next);
      setValues(valuesFrom(next));
      setErrors({});
      setFormError(null);
    } catch (err) {
      if (!(err instanceof ApiError)) return fail(errorText(err));
      if (err.code === ERR.FORBIDDEN) return setDenied(true);
      const stock = err.details?.availableQty;
      if (err.code === ERR.STOCK_CHANGED && saved && typeof stock === 'number') {
        // Alt-14: show the current number, keep everything else that was typed.
        setSaved({ ...saved, availableQty: stock });
        setValues((cur) => ({ ...cur, qty: String(stock) }));
        return fail(err.message, {
          availableQty: `Tồn kho vừa đổi, hiện còn ${stock}. Kiểm tra lại số lượng rồi lưu.`,
        });
      }
      fail(err.message, serverFieldErrors(err.details), err.code);
    } finally {
      setSaving(null);
    }
  };

  if (denied) return <ProductDenied />;

  const visibility = saved?.visibility ?? 'DRAFT';
  const ready = values.kind === 'READY';
  const kindLocked = !!saved?.everPublished && saved.kind === 'READY'; // BR-10
  const noCategory = categories?.length === 0;
  const current = saved?.category;
  const categoryOptions = (categories ?? []).map((c) => ({ value: c.id, label: c.name }));
  if (current && !categoryOptions.some((o) => o.value === current.id)) {
    const note = current.status === 'HIDDEN' ? ' (đang ẩn)' : '';
    categoryOptions.unshift({ value: current.id, label: `${current.name}${note}` });
  }
  const disabled = saving !== null || uploading > 0;

  return (
    <div className="flex flex-col gap-6 pb-24">
      <header>
        <Link
          href={PRODUCTS_PATH}
          className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-[var(--brand-bamboo)] underline-offset-4 hover:underline"
        >
          <ArrowLeft size={16} aria-hidden /> Danh sách sản phẩm
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {saved ? saved.name : 'Thêm sản phẩm'}
          </h1>
          {saved && <VisibilityBadge visibility={visibility} />}
        </div>
      </header>

      {formError && (
        <Alert tone="danger" title={formError.title}>
          {formError.code === ERR.NO_DELIVERY && (
            <Link
              href={DELIVERY_HREF}
              className="font-semibold underline underline-offset-4"
              target="_blank"
            >
              Mở Phương thức giao (tab mới)
            </Link>
          )}
        </Alert>
      )}

      <Card title="Loại sản phẩm">
        <RadioCards
          aria-label="Loại sản phẩm"
          value={values.kind}
          onValueChange={(kind) =>
            set(
              // Alt-11: switching to custom only drops what was typed for a ready product.
              { kind: kind as ProductKind, ...(kind === 'CUSTOM_ONLY' ? NO_STOCK : {}) },
              'kind',
              'price',
              'availableQty',
              'weightGram',
              'lengthCm',
              'widthCm',
              'heightCm',
            )
          }
          minColumnWidth={240}
          options={[
            {
              value: 'READY',
              label: KIND_LABEL.READY,
              description: 'Có giá và số lượng, người mua thêm vào giỏ được.',
            },
            {
              value: 'CUSTOM_ONLY',
              label: KIND_LABEL.CUSTOM_ONLY,
              description: 'Không có giá; người mua gửi yêu cầu báo giá.',
              disabled: kindLocked,
              disabledReason: MESSAGES[ERR.KIND_LOCKED],
            },
          ]}
        />
      </Card>

      <Card title="Thông tin sản phẩm">
        <Input
          label="Tên sản phẩm"
          value={values.name}
          maxLength={LIMITS.name}
          placeholder="Ví dụ: Giỏ mây đan hoa cúc"
          error={errors.name}
          onChange={(e) => set({ name: e.target.value }, 'name')}
        />
        <div className="flex flex-col gap-2 sm:max-w-[420px]">
          <Select
            label="Phân loại"
            placeholder="Chọn phân loại"
            description="Cần có khi cho hiển thị."
            options={categoryOptions}
            value={values.categoryId}
            disabled={categoryOptions.length === 0}
            onValueChange={(categoryId) => set({ categoryId }, 'categoryId')}
          />
          {noCategory && <FieldNote>{MESSAGES[ERR.NO_CATEGORY]}</FieldNote>}
          {categoriesFailed && (
            <FieldNote>Không tải được phân loại. Tải lại trang để thử lại.</FieldNote>
          )}
          {errors.categoryId && !noCategory && <FieldNote>{errors.categoryId}</FieldNote>}
        </div>
        <Textarea
          label="Mô tả"
          value={values.description}
          maxLength={LIMITS.description}
          rows={6}
          error={errors.description}
          description={`${values.description.length}/${LIMITS.description} · Cần có khi cho hiển thị.`}
          onChange={(e) => set({ description: e.target.value }, 'description')}
        />
      </Card>

      <Card title="Ảnh sản phẩm">
        <FileDropzone
          label="Thêm ảnh"
          description="Ảnh đầu tiên hiện trong danh sách. Cần ít nhất 1 ảnh khi cho hiển thị."
          note={`Tối đa ${LIMITS.images} ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB`}
          dropLabel="Thả ảnh vào đây"
          accept={IMAGE_ACCEPT}
          multiple
          maxFiles={LIMITS.images}
          maxSize={LIMITS.imageBytes}
          compactAt={1}
          defaultItems={(initial?.images ?? []).map((img) => ({
            id: img.id,
            name: img.originalFilename,
            size: img.size,
            status: 'uploaded' as const,
            preview: img.thumbnailUrl ?? img.url,
          }))}
          onUpload={upload}
          onRemove={(item) => {
            setImages((cur) => cur.filter((i) => i.rowId !== item.id));
            clearErrors('imageAssetIds');
          }}
        />
        {errors.imageAssetIds && <FieldNote>{errors.imageAssetIds}</FieldNote>}
      </Card>

      {ready && (
        <Card
          title="Giá và tồn kho"
          description="Cân nặng và kích thước đóng gói cần có khi gian hàng bật Giao Hàng Nhanh (GHN)."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <MoneyInput
              label="Giá"
              value={values.price}
              currency="VND"
              currencies={['VND']}
              locale="vi-VN"
              step={1000}
              quickAdd={[]}
              error={errors.price}
              onValueChange={(price) => set({ price }, 'price')}
            />
            <Input
              label="Số lượng còn bán"
              inputMode="numeric"
              value={values.qty}
              placeholder="Ví dụ: 10"
              description="Bằng 0 là hết hàng."
              error={errors.availableQty}
              onChange={(e) => set({ qty: digits(e.target.value) }, 'availableQty')}
            />
          </div>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            {(
              [
                ['weightGram', 'Cân nặng (gram)'],
                ['lengthCm', 'Dài (cm)'],
                ['widthCm', 'Rộng (cm)'],
                ['heightCm', 'Cao (cm)'],
              ] as const
            ).map(([field, label]) => (
              <Input
                key={field}
                label={label}
                inputMode="numeric"
                value={values[field]}
                error={errors[field]}
                onChange={(e) => set({ [field]: digits(e.target.value) }, field)}
              />
            ))}
          </div>
        </Card>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 sm:mx-0 sm:rounded-[var(--radius-md)] sm:border">
        {uploading > 0 && (
          <p role="status" className="mr-auto text-[14px] text-[var(--text-muted)]">
            Đang tải ảnh lên…
          </p>
        )}
        {visibility !== 'PUBLISHED' && (
          <Button
            variant="secondary"
            onClick={() => save(visibility)}
            loading={saving === visibility}
            disabled={disabled}
          >
            {visibility === 'DRAFT' ? 'Lưu nháp' : 'Lưu'}
          </Button>
        )}
        <Button
          onClick={() => save('PUBLISHED')}
          loading={saving === 'PUBLISHED'}
          disabled={disabled}
        >
          {visibility === 'DRAFT'
            ? 'Cho hiển thị'
            : visibility === 'HIDDEN'
              ? 'Lưu và hiển thị lại'
              : 'Lưu'}
        </Button>
      </div>
    </div>
  );
}

function FieldNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[13px] text-[var(--status-danger-fg)]" role="alert">
      {children}
    </p>
  );
}

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-6 sm:px-7">
      <div>
        <h2 className="font-display text-[18px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}
