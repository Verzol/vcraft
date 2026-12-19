'use client';

import { ArrowLeft, Check, Store, Truck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Combobox } from '@/components/arc/combobox/combobox';
import { loadProvinces, VN_PHONE, type Province } from '@/lib/checkout';
import { Button } from '@/components/arc/button/button';
import { FileDropzone } from '@/components/arc/file-dropzone/file-dropzone';
import { Input } from '@/components/arc/input/input';
import { RadioCards } from '@/components/arc/radio-cards/radio-cards';
import { Select } from '@/components/arc/select/select';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { apiFetch, ApiError, SESSION_EXPIRED_EVENT } from '@/lib/api-client';
import { STORE_CATEGORIES } from '@/lib/catalog-data';
import {
  RFQ_EXAMPLES,
  RFQ_PHOTO_ACCEPT,
  RFQ_PHOTO_MAX,
  RFQ_PHOTO_MAX_BYTES,
  saveRfqDraft,
  takeRfqDraft,
  type RfqDraft,
  type RfqDeliveryInput,
} from '@/lib/rfq-draft';
import {
  dayVN,
  sourceNames,
  validDeadline,
  type Asset,
  type BuyerRfq,
  type NamedItem,
  type Recipients,
} from './buyer-model';
import {
  AccessError,
  Confirm,
  Fact,
  heading,
  hint,
  linkStyle,
  LoadState,
  panel,
  SampleProduct,
  useBuyerData,
  useClock,
} from './buyer-ui';

interface FormProps {
  draft?: BuyerRfq;
  sampleProductId?: string;
  targetShopId?: string;
  onSent?: () => void;
}

const photoError = 'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 5 ảnh.';
const dateError =
  'Hạn phải từ ngày mai đến tối đa 30 ngày kể từ ngày gửi. Yêu cầu gửi chung cần chọn hạn nhận báo giá.';
const requiredError = 'Thông tin yêu cầu chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.';
const fieldError = 'mt-2 text-[13.5px] text-[var(--danger)]';

async function uploadPhoto(file: File) {
  const body = new FormData();
  body.set('ownerKind', 'RFQ');
  body.set('purpose', 'SAMPLE');
  body.set('file', file);
  return apiFetch<Asset>('/assets/upload', { method: 'POST', body });
}

function invalidPhoto(file: File) {
  return (
    !RFQ_PHOTO_ACCEPT.split(',').includes(file.type) ||
    file.size > RFQ_PHOTO_MAX_BYTES ||
    file.size === 0
  );
}

/** The home strip stores a local draft. Server drafts and deep links must not consume it. */
export function CustomOrder(props: FormProps) {
  const { user } = useAuth();
  const { draft, sampleProductId, targetShopId } = props;
  const scope = [user?.id, draft?.id, sampleProductId, targetShopId].join(':');
  const [restored, setRestored] = useState<RfqDraft | null>();
  const categories = useBuyerData<NamedItem[]>('/categories');
  useEffect(() => {
    let active = true;
    async function restore() {
      const backup = await takeRfqDraft(scope);
      if (backup || draft || targetShopId || sampleProductId) return backup;
      return takeRfqDraft();
    }
    void restore()
      .catch(() => null)
      .then((value) => {
        if (active) setRestored(value);
      });
    return () => {
      active = false;
    };
  }, [scope, draft, targetShopId, sampleProductId]);
  if (restored === undefined) return <LoadingState size="section" label="Đang mở yêu cầu" />;
  return (
    <RfqForm
      {...props}
      scope={scope}
      restored={restored}
      categories={categories.data ?? []}
      categoryError={categories.error}
      reloadCategories={categories.reload}
    />
  );
}

function RfqForm({
  draft,
  sampleProductId,
  targetShopId,
  onSent,
  scope,
  restored,
  categories,
  categoryError,
  reloadCategories,
}: FormProps & {
  scope: string;
  restored: RfqDraft | null;
  categories: NamedItem[];
  categoryError?: ApiError;
  reloadCategories: () => void;
}) {
  const router = useRouter();
  const { toast } = useToastStack();
  const now = useClock();
  const productId = sampleProductId ?? draft?.sampleProductId;
  const shopId = targetShopId ?? draft?.targetShopId;
  const [source, setSource] = useState<BuyerRfq['source']>(
    restored?.broadcast
      ? 'BROADCAST_CATEGORY'
      : (draft?.source ??
          (productId ? 'FROM_PRODUCT' : shopId ? 'DIRECT_SHOP' : 'BROADCAST_CATEGORY')),
  );
  const broadcast = source === 'BROADCAST_CATEGORY';
  const initialCategory = restored?.categoryId ?? draft?.categoryId;
  const example = STORE_CATEGORIES.find((c) => c.id === initialCategory);
  const [choice, setCategoryId] = useState<string>();
  const categoryId =
    choice ??
    categories.find((c) => c.id === initialCategory || c.name === example?.name)?.id ??
    '';
  const [specifications, setSpecifications] = useState(
    restored?.description ?? draft?.specifications ?? '',
  );
  const [quantity, setQuantity] = useState(
    restored?.quantityText ?? String(restored?.quantity ?? draft?.quantity ?? 1),
  );
  const [unit, setUnit] = useState(restored?.unit ?? draft?.unit ?? 'chiếc');
  const [desiredDate, setDesiredDate] = useState(() =>
    restored
      ? restored.neededBy
        ? dayVN(restored.neededBy)
        : ''
      : draft?.desiredDate
        ? dayVN(draft.desiredDate)
        : '',
  );
  const [deadline, setDeadline] = useState(
    restored?.deadline ?? (draft?.deadline ? dayVN(draft.deadline) : ''),
  );
  const { user } = useAuth();
  const [delivery, setDelivery] = useState(
    restored?.deliveryMethod ?? draft?.deliveryMethod ?? 'PICKUP',
  );
  const [address, setAddress] = useState<RfqDeliveryInput>(() => {
    const saved = restored?.recipient ?? draft?.recipientSnapshot;
    return {
      provinceCode: saved?.provinceCode ?? '',
      wardCode: saved?.wardCode ?? '',
      addressDetail: saved?.addressDetail ?? '',
      phone: saved?.phone ?? user?.phone ?? '',
    };
  });
  const [provinces, setProvinces] = useState<Province[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryUnits, setRetryUnits] = useState(0);
  const delivers = delivery === 'SHOP_DELIVERY';
  useEffect(() => {
    if (!delivers || provinces) return;
    let active = true;
    void loadProvinces().then(
      (items) => {
        if (active) setProvinces(items);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [delivers, provinces, retryUnits]);
  const province = provinces?.find((p) => p.code === address.provinceCode);
  const [photos, setPhotos] = useState<File[]>(restored?.photos ?? []);
  const [assets, setAssets] = useState(
    () =>
      draft?.assets.filter(
        (a) => !restored?.retainedAssetIds || restored.retainedAssetIds.includes(a.id),
      ) ?? [],
  );
  const [confirmBroadcast, setConfirmBroadcast] = useState(false);
  const [savedId, setSavedId] = useState(draft?.id);
  const [deleting, setDeleting] = useState(false);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState<'DRAFT' | 'SENT' | 'DELETE'>();
  const [problem, setProblem] = useState('');
  const [photoProblem, setPhotoProblem] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const uploads = useRef(new Map<File, string>());
  const pending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const query = new URLSearchParams();
  if (broadcast && categoryId) query.set('categoryId', categoryId);
  if (source === 'FROM_PRODUCT' && productId) query.set('sampleProductId', productId);
  if (source === 'DIRECT_SHOP' && shopId) query.set('targetShopId', shopId);
  const eligible = useBuyerData<Recipients>(
    '/rfqs/eligible-shops' + (query.size ? '?' + query : ''),
  );
  const recipients = eligible.loading ? undefined : eligible.data;
  const unavailable =
    !broadcast &&
    (eligible.error?.code === 'ERR-UC18-04' || !query.size || recipients?.shops.length === 0);
  const noShops =
    !unavailable && (recipients?.shops.length === 0 || eligible.error?.code === 'ERR-UC18-05');
  const needsConsent = recipients?.fallbackRequired && !confirmBroadcast;
  const sample = recipients?.sampleProductSnapshot ?? draft?.sampleProductSnapshot;
  const blocked = !recipients || unavailable || noShops || needsConsent;

  // SessionExpiryWatcher handles redirection. Keep this particular buyer's edits through sign-in.
  useEffect(() => {
    function backup() {
      void saveRfqDraft(
        {
          description: specifications,
          quantity: Number(quantity),
          quantityText: quantity,
          unit,
          neededBy: desiredDate,
          deadline,
          categoryId,
          photos,
          broadcast,
          deliveryMethod: delivery,
          ...(delivers ? { recipient: address } : {}),
          retainedAssetIds: assets.map((a) => a.id),
        },
        scope,
      ).catch(() => undefined);
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, backup);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, backup);
  }, [
    specifications,
    quantity,
    unit,
    desiredDate,
    deadline,
    categoryId,
    photos,
    broadcast,
    assets,
    delivery,
    delivers,
    address,
    scope,
  ]);

  function check(field: string, value: string, sending = true) {
    if (
      field === 'quantity' &&
      (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 1_000_000)
    )
      return 'Nhập số nguyên từ 1 đến 1.000.000.';
    if (delivers && (sending || value)) {
      if (field === 'provinceCode' && !provinces?.some((p) => p.code === value))
        return 'Chọn tỉnh/thành phố.';
      if (field === 'wardCode' && !province?.wards.some(([code]) => code === value))
        return 'Chọn phường/xã thuộc tỉnh/thành phố đã chọn.';
      if (field === 'addressDetail' && (!value.trim() || Array.from(value.trim()).length > 150))
        return 'Nhập địa chỉ chi tiết từ 1 đến 150 ký tự.';
      if (field === 'phone' && !VN_PHONE.test(value.trim()))
        return 'Nhập số điện thoại Việt Nam gồm 10 chữ số.';
    }
    if (!sending) return '';
    if (field === 'specifications' && !value.trim()) return 'Hãy mô tả món bạn cần đặt.';
    if (field === 'unit' && !value.trim()) return 'Hãy nhập đơn vị, ví dụ: chiếc hoặc bộ.';
    if (field === 'desiredDate' && value && value < dayVN(now))
      return 'Ngày cần hàng không được ở quá khứ.';
    if (field === 'deadline' && (broadcast || value) && !validDeadline(value, now))
      return dateError;
    if (field === 'categoryId' && broadcast && !value)
      return 'Hãy chọn một phân loại đang hiển thị.';
    return '';
  }

  function field(name: string, value: string, set: (value: string) => void) {
    return {
      name,
      value,
      error: errors[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const next = event.target.value;
        set(next);
        setProblem('');
        if (errors[name]) setErrors({ ...errors, [name]: check(name, next) });
      },
      onBlur: () => {
        if (value) setErrors((prev) => ({ ...prev, [name]: check(name, value) }));
      },
    };
  }

  function showInvalid(next: Record<string, string>) {
    setErrors(next);
    requestAnimationFrame(() =>
      form.current
        ?.querySelector<HTMLElement>('[data-field-error="true"] button,[aria-invalid="true"]')
        ?.focus(),
    );
  }

  function checkPhotos(files: FileList | null) {
    if (!files) return;
    setPhotoProblem(
      Array.from(files).some(invalidPhoto) ||
        files.length + photos.length + assets.length > RFQ_PHOTO_MAX
        ? photoError
        : '',
    );
  }

  async function save(status: 'SENT' | 'DRAFT' | 'DELETE') {
    if (pending.current || (status === 'SENT' && blocked)) return;
    setProblem('');
    if (status !== 'DELETE') {
      const fields = {
        categoryId,
        specifications,
        quantity,
        unit,
        desiredDate,
        deadline,
        ...(delivers ? address : {}),
      };
      const invalid = Object.fromEntries(
        Object.entries(fields).map(([key, value]) => [key, check(key, value, status === 'SENT')]),
      );
      if (Object.values(invalid).some(Boolean)) {
        showInvalid(invalid);
        setProblem(requiredError);
        return;
      }
      if (photos.some(invalidPhoto) || assets.length + photos.length > RFQ_PHOTO_MAX) {
        setPhotoProblem(photoError);
        form.current?.querySelector<HTMLElement>('[data-samples] button')?.focus();
        return;
      }
    }
    pending.current = true;
    setBusy(status);
    try {
      if (status === 'DELETE') {
        await apiFetch(`/rfqs/${savedId}`, { method: 'DELETE' });
        toast({ type: 'success', title: 'Đã xóa nháp' });
        router.replace('/rfqs');
        return;
      }
      const ids = assets.map((a) => a.id);
      for (const photo of photos) {
        let id = uploads.current.get(photo);
        if (!id) {
          id = (await uploadPhoto(photo)).id;
          uploads.current.set(photo, id);
        }
        ids.push(id);
      }
      const saved = await apiFetch<{ id: string }>(savedId ? `/rfqs/${savedId}` : '/rfqs', {
        method: savedId ? 'PATCH' : 'POST',
        body: {
          status,
          source,
          specifications: specifications.trim(),
          quantity: Number(quantity),
          unit: unit.trim(),
          deliveryMethod: delivery,
          recipientSnapshot: delivers ? address : null,
          desiredDate: desiredDate || null,
          deadline: deadline || null,
          categoryId: broadcast ? categoryId || null : null,
          targetShopId: source === 'DIRECT_SHOP' ? shopId : null,
          sampleProductId: source === 'FROM_PRODUCT' ? productId : null,
          sampleAssetIds: ids,
          confirmBroadcast: !!(broadcast && recipients?.fallbackRequired && confirmBroadcast),
        },
      });
      setSavedId(saved.id);
      toast({
        type: 'success',
        title: status === 'DRAFT' ? 'Đã lưu nháp' : 'Đã gửi yêu cầu báo giá',
      });
      if (status === 'DRAFT') router.replace('/rfqs');
      else if (onSent) onSent();
      else router.replace(`/rfqs/${saved.id}`);
    } catch (error) {
      setDeleting(false);
      if (error instanceof ApiError) {
        if (error.status === 401) return;
        if (error.status === 403) {
          setDenied(true);
          return;
        }
        if (error.code === 'ERR-UC18-02') {
          setPhotoProblem(photoError);
          return;
        }
        if (error.code === 'ERR-UC18-03') {
          showInvalid({ deadline: dateError });
          return;
        }
        if (error.code === 'ERR-UC18-01' && Array.isArray(error.details?.errors)) {
          const names = error.details.errors.map((value: string) => value.split(' ')[0]);
          // A category or its last matching shop may have disappeared during the preview.
          if (names.includes('categoryId') || names.includes('confirmBroadcast')) {
            setConfirmBroadcast(false);
            if (names.includes('categoryId')) {
              setCategoryId('');
              reloadCategories();
            }
            eligible.reload();
          }
          showInvalid(
            Object.fromEntries(names.map((name) => [name, 'Vui lòng kiểm tra lại trường này.'])),
          );
        }
        if (error.code === 'ERR-UC18-04' || error.code === 'ERR-UC18-05') {
          if (typeof error.details?.draftId === 'string') setSavedId(error.details.draftId);
          setConfirmBroadcast(false);
          eligible.reload();
        }
        if (error.status === 409)
          toast({ type: 'error', title: error.message, description: error.code, duration: 6000 });
        setProblem(error.message);
      } else {
        setProblem('Chưa rõ kết quả. Hãy kiểm tra danh sách yêu cầu trước khi thử lại.');
      }
    } finally {
      setBusy(undefined);
      pending.current = false;
    }
  }

  if (denied) return <AccessError />;

  return (
    <>
      <Link className={linkStyle} href="/rfqs">
        <ArrowLeft size={17} /> Yêu cầu báo giá của tôi
      </Link>
      <header>
        <p className="text-sm font-medium text-[var(--brand-rattan)]">
          {draft ? 'Nháp · ' + draft.code : 'Đặt làm riêng'}
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">Gửi yêu cầu báo giá</h1>
        <p className={hint + ' mt-2'}>
          Bạn có thể so sánh báo giá trước khi chọn xưởng. Gửi yêu cầu chưa phải là đặt hàng.
        </p>
      </header>
      <form
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save('SENT');
        }}
      >
        <fieldset
          disabled={!!busy}
          className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(20rem,1fr)]"
        >
          <div className="min-w-0 space-y-5">
            <section className={panel + ' space-y-5'}>
              <h2 className={heading}>{sourceNames[source]}</h2>
              {broadcast ? (
                <div data-field-error={!!errors.categoryId}>
                  {categoryError ? (
                    <LoadState error={categoryError} reload={reloadCategories} />
                  ) : (
                    <Select
                      label="Phân loại"
                      value={categoryId}
                      options={categories.map((c) => ({ label: c.name, value: c.id }))}
                      placeholder="Chọn phân loại"
                      onValueChange={(id) => {
                        setCategoryId(id);
                        setConfirmBroadcast(false);
                        setErrors({ ...errors, categoryId: '' });
                        setProblem('');
                      }}
                    />
                  )}
                  {example && !categoryId && (
                    <p className={hint + ' mt-2'}>
                      Bạn đã chọn “{example.name}” ở trang chủ. Hãy chọn phân loại phù hợp trong
                      danh sách.
                    </p>
                  )}
                  {errors.categoryId && (
                    <p role="alert" className={fieldError}>
                      {errors.categoryId}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  {sample && source === 'FROM_PRODUCT' && <SampleProduct sample={sample} />}
                  {unavailable ? (
                    <Alert title="Xưởng này hiện không nhận yêu cầu báo giá." tone="warning">
                      Bạn có thể gửi chung theo phân loại hoặc lưu nháp. (ERR-UC18-04)
                    </Alert>
                  ) : (
                    <p>{recipients?.shops[0]?.name ?? draft?.shopName}</p>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSource('BROADCAST_CATEGORY');
                      setCategoryId('');
                      setConfirmBroadcast(false);
                      setProblem('');
                    }}
                  >
                    Gửi chung theo phân loại
                  </Button>
                </>
              )}
              {eligible.loading ? (
                <LoadingState size="inline" label="Đang tìm xưởng nhận" />
              ) : noShops ? (
                <Alert tone="warning" title="Hiện chưa có xưởng nào đang nhận yêu cầu báo giá.">
                  Bạn có thể lưu nháp và gửi lại sau. (ERR-UC18-05)
                </Alert>
              ) : eligible.error && !unavailable ? (
                <LoadState error={eligible.error} reload={eligible.reload} />
              ) : broadcast && categoryId && recipients ? (
                <div aria-live="polite">
                  {needsConsent ? (
                    <div className="space-y-3">
                      <Alert
                        tone="warning"
                        title="Chưa có xưởng thuộc phân loại này. Gửi tới tất cả xưởng đang nhận yêu cầu?"
                      >
                        Yêu cầu sẽ đến cả những xưởng không làm sản phẩm thuộc phân loại này.
                      </Alert>
                      <div className="flex flex-wrap gap-3">
                        <Button type="button" variant="secondary" onClick={() => setCategoryId('')}>
                          Chọn phân loại khác
                        </Button>
                        <Button type="button" onClick={() => setConfirmBroadcast(true)}>
                          Đồng ý
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="mb-2 font-medium">Xưởng nhận ({recipients.shops.length})</p>
                      <ul className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                        {recipients.shops.map((shop) => (
                          <li
                            key={shop.id}
                            className="flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                          >
                            <Check size={15} className="shrink-0 text-[var(--brand-bamboo)]" />
                            {shop.name}
                          </li>
                        ))}
                      </ul>
                      {recipients.fallbackRequired && (
                        <p className={hint + ' mt-2'}>
                          Gửi tới tất cả xưởng đang nhận yêu cầu, kể cả xưởng khác phân loại.
                        </p>
                      )}
                    </>
                  )}
                </div>
              ) : null}
            </section>
            <section className={panel + ' space-y-5'}>
              <h2 className={heading}>Món bạn cần đặt</h2>
              <Textarea
                label="Mô tả mẫu cần đặt"
                rows={4}
                required
                maxLength={2000}
                placeholder={RFQ_EXAMPLES[example?.id ?? 'cat-tray']}
                description="Gợi ý: kích thước, chất liệu, màu sắc và kiểu đan."
                {...field('specifications', specifications, setSpecifications)}
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Số lượng"
                  inputMode="numeric"
                  required
                  {...field('quantity', quantity, setQuantity)}
                />
                <Input label="Đơn vị" required maxLength={30} {...field('unit', unit, setUnit)} />
              </div>
              <Input
                type="date"
                label="Ngày cần hàng (không bắt buộc)"
                min={dayVN(now)}
                {...field('desiredDate', desiredDate, setDesiredDate)}
              />
              <div
                data-samples
                onChangeCapture={(e) => {
                  if (e.target instanceof HTMLInputElement) checkPhotos(e.target.files);
                }}
                onDropCapture={(e) => checkPhotos(e.dataTransfer.files)}
              >
                {assets.length > 0 && (
                  <ul className="mb-3 flex flex-wrap gap-3">
                    {assets.map((asset, index) => (
                      <li key={asset.id} className="grid justify-items-center gap-1">
                        <a href={asset.url} target="_blank" rel="noreferrer">
                          <Image
                            unoptimized
                            width={96}
                            height={96}
                            className="size-24 rounded-[var(--radius-sm)] object-cover"
                            src={asset.thumbnailUrl ?? asset.url}
                            alt={`Ảnh mẫu ${index + 1}`}
                          />
                        </a>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Gỡ ảnh mẫu ${index + 1}`}
                          onClick={() => {
                            setAssets((prev) => prev.filter((a) => a.id !== asset.id));
                            setPhotoProblem('');
                          }}
                        >
                          Gỡ ảnh
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {assets.length < RFQ_PHOTO_MAX && (
                  <FileDropzone
                    label="Ảnh mẫu (không bắt buộc)"
                    description="Thả ảnh vào đây hoặc chọn từ máy"
                    note="Tối đa 5 ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB"
                    compactAt={1}
                    accept={RFQ_PHOTO_ACCEPT}
                    maxSize={RFQ_PHOTO_MAX_BYTES}
                    maxFiles={RFQ_PHOTO_MAX - assets.length}
                    defaultItems={photos.map((f, i) => ({
                      id: 'local-' + i,
                      name: f.name,
                      size: f.size,
                      file: f,
                    }))}
                    onFilesChange={setPhotos}
                    onRemove={() => setPhotoProblem('')}
                  />
                )}
                {(photoProblem || photos.some(invalidPhoto)) && (
                  <p className={fieldError} role="alert">
                    {photoError} (ERR-UC18-02)
                  </p>
                )}
              </div>
            </section>
          </div>
          <aside className={panel + ' space-y-5'}>
            <h2 className={heading}>Nhận hàng và thời hạn</h2>
            <RadioCards
              aria-label="Hình thức nhận hàng"
              layout="list"
              value={delivery}
              onValueChange={(value) => {
                setDelivery(value === 'SHOP_DELIVERY' ? value : 'PICKUP');
                setProblem('');
              }}
              options={[
                {
                  value: 'PICKUP',
                  label: 'Nhận tại xưởng',
                  icon: <Store size={19} />,
                  description: 'Không mất phí giao hàng.',
                },
                {
                  value: 'SHOP_DELIVERY',
                  label: 'Giao tận nơi',
                  icon: <Truck size={19} />,
                  description: 'Xưởng báo phí giao theo khu vực của bạn.',
                },
              ]}
            />
            {delivers && (
              <div className="space-y-4">
                <p className={hint}>
                  Xưởng chỉ thấy tỉnh/thành và phường/xã để tính phí giao. Chỉ xưởng bạn chọn mới
                  thấy địa chỉ chi tiết và liên hệ sau khi bạn chấp nhận báo giá.
                </p>
                {loadFailed && !provinces && (
                  <div role="alert">
                    Chưa tải được danh mục địa chỉ.{' '}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLoadFailed(false);
                        setRetryUnits((v) => v + 1);
                      }}
                    >
                      Thử lại
                    </Button>
                  </div>
                )}
                <div>
                  <Combobox
                    label="Tỉnh/Thành phố"
                    placeholder="Chọn tỉnh/thành phố"
                    emptyMessage="Không tìm thấy tỉnh/thành phố"
                    options={(provinces ?? []).map((p) => ({ value: p.code, label: p.name }))}
                    value={address.provinceCode}
                    disabled={!provinces}
                    aria-invalid={!!errors.provinceCode}
                    onValueChange={(provinceCode) => {
                      setAddress((a) => ({ ...a, provinceCode, wardCode: '' }));
                      setErrors((e) => ({ ...e, provinceCode: '', wardCode: '' }));
                    }}
                  />
                  {errors.provinceCode && (
                    <p role="alert" className={fieldError}>
                      {errors.provinceCode}
                    </p>
                  )}
                </div>
                <div>
                  <Combobox
                    key={address.provinceCode}
                    label="Phường/Xã"
                    placeholder={province ? 'Chọn phường/xã' : 'Chọn tỉnh/thành phố trước'}
                    emptyMessage="Không tìm thấy phường/xã"
                    options={(province?.wards ?? []).map(([value, label]) => ({ value, label }))}
                    value={address.wardCode}
                    disabled={!province}
                    aria-invalid={!!errors.wardCode}
                    onValueChange={(wardCode) => {
                      setAddress((a) => ({ ...a, wardCode }));
                      setErrors((e) => ({ ...e, wardCode: '' }));
                    }}
                  />
                  {errors.wardCode && (
                    <p role="alert" className={fieldError}>
                      {errors.wardCode}
                    </p>
                  )}
                </div>
                <Input
                  label="Địa chỉ chi tiết"
                  autoComplete="street-address"
                  maxLength={150}
                  placeholder="Số nhà, tên đường"
                  {...field('addressDetail', address.addressDetail, (addressDetail) =>
                    setAddress((a) => ({ ...a, addressDetail })),
                  )}
                />
                <Input
                  label="Số điện thoại người nhận"
                  type="tel"
                  autoComplete="tel-national"
                  maxLength={10}
                  {...field('phone', address.phone, (phone) =>
                    setAddress((a) => ({ ...a, phone })),
                  )}
                />
              </div>
            )}
            <Input
              type="date"
              label={broadcast ? 'Hạn nhận báo giá' : 'Hạn phản hồi'}
              required={broadcast}
              min={dayVN(now, 1)}
              max={dayVN(now, 30)}
              {...field('deadline', deadline, setDeadline)}
              description={
                !broadcast && !deadline
                  ? 'Hạn phản hồi: 3 ngày kể từ ngày gửi.'
                  : 'Từ ngày mai đến 30 ngày tới, hết lúc 23:59 (giờ Việt Nam).'
              }
            />
            <dl className="space-y-3 border-t border-[var(--border)] pt-5">
              <Fact name="Số lượng">
                {quantity} {unit}
              </Fact>
              <Fact name="Xưởng nhận">
                {!recipients || needsConsent || unavailable || (broadcast && !categoryId)
                  ? 'Chưa chọn'
                  : recipients.shops.length}
              </Fact>
            </dl>
            <p className={hint}>
              Sau khi gửi, bạn không thể sửa nội dung. Mỗi xưởng chỉ thấy báo giá của mình.
            </p>
            {problem && (
              <p className={fieldError} role="alert">
                {problem}
              </p>
            )}
            <div className="grid gap-3">
              <Button
                type="submit"
                size="lg"
                loading={busy === 'SENT'}
                disabled={!!blocked || !!busy}
              >
                Gửi yêu cầu
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={busy === 'DRAFT'}
                onClick={() => void save('DRAFT')}
              >
                Lưu nháp
              </Button>
              {savedId && (
                <Button type="button" variant="ghost" onClick={() => setDeleting(true)}>
                  Xóa nháp
                </Button>
              )}
            </div>
          </aside>
        </fieldset>
      </form>
      {deleting && (
        <Confirm
          title="Xóa nháp?"
          description="Bạn sẽ không thể lấy lại nội dung nháp này."
          confirmLabel="Xác nhận xóa"
          danger
          busy={!!busy}
          onClose={() => setDeleting(false)}
          onConfirm={() => void save('DELETE')}
        />
      )}
    </>
  );
}
