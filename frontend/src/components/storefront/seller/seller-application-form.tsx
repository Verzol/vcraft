'use client';

import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import {
  FileDropzone,
  type FileDropzoneItem,
  type FileDropzoneUpload,
} from '@/components/arc/file-dropzone/file-dropzone';
import { Input } from '@/components/arc/input/input';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import {
  ERR,
  getSellerApplication,
  IMAGE_ACCEPT,
  LIMITS,
  MESSAGES,
  saveSellerDraft,
  serverFieldErrors,
  submitSellerApplication,
  uploadApplicationImage,
  validateInfo,
  type ApplicationImage,
  type FieldErrors,
  type SellerApplicationInput,
  type SellerApplicationState,
} from '@/lib/seller-application';
import { ApplicationStatus } from './application-status';

const STEPS = ['Thông tin xưởng', 'Minh chứng và ảnh xưởng', 'Xem lại và gửi'] as const;
const AUTOSAVE_MS = 1200;
const READ_ONLY = 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]';
const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

type Info = {
  shopName: string;
  proposedAddress: string;
  startedYear: string;
  privatePhone: string;
  intro: string;
};
type Image = { assetId: string; name: string; size: number; preview?: string };
type Kind = 'PROOF' | 'GALLERY';

function infoFrom(state: SellerApplicationState): Info {
  const a = state.application;
  return {
    shopName: a?.shopName ?? '',
    proposedAddress: a?.proposedAddress ?? '',
    startedYear: a?.startedYear ? String(a.startedYear) : '',
    privatePhone: a?.privatePhone ?? state.account.phone ?? '',
    intro: a?.intro ?? '',
  };
}

const imagesFrom = (list: ApplicationImage[] | undefined): Image[] =>
  (list ?? []).map((img) => ({
    assetId: img.id,
    name: img.originalFilename,
    size: img.size,
    preview: img.thumbnailUrl ?? img.url,
  }));

/** Rows for a dropzone that mounts again on step 2: id is the asset id, preview the session-checked thumbnail. */
const dropzoneItems = (list: Image[]): FileDropzoneItem[] =>
  list.map((img) => ({
    id: img.assetId,
    name: img.name,
    size: img.size,
    status: 'uploaded',
    preview: img.preview,
  }));

/** UC-01 steps 2-7, Alt-02..07: the seller application form with draft autosave. */
export function SellerApplicationForm() {
  const [state, setState] = useState<SellerApplicationState | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    getSellerApplication()
      .then(setState)
      .catch((err: unknown) =>
        setLoadError(
          err instanceof ApiError ? err.message : 'Không tải được hồ sơ. Vui lòng thử lại.',
        ),
      );
  }, []);

  if (loadError)
    return (
      <Shell>
        <Alert tone="danger" title={loadError} />
      </Shell>
    );
  if (!state) return <LoadingState size="section" />;

  const status = state.application?.status;
  // Alt-02: a sent application (not Cần chỉnh sửa) never reopens the form, even by direct link.
  if (status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED') {
    return (
      <Shell>
        <Alert tone="warning" title={MESSAGES[ERR.ALREADY_SUBMITTED]} />
        <ApplicationStatus application={state.application!} />
      </Shell>
    );
  }

  return <Form initial={state} />;
}

function Form({ initial }: { initial: SellerApplicationState }) {
  const router = useRouter();
  const { refresh } = useAuth();
  const { toast } = useToastStack();
  const application = initial.application;
  const revising = application?.status === 'NEEDS_REVISION';

  const [step, setStep] = useState(0);
  const [info, setInfo] = useState<Info>(() => infoFrom(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [proofs, setProofs] = useState<Image[]>(() => imagesFrom(application?.proofs));
  const [photos, setPhotos] = useState<Image[]>(() => imagesFrom(application?.photos));
  const [uploading, setUploading] = useState(0);
  const [formError, setFormError] = useState('');
  const [imageError, setImageError] = useState('');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Dropzone row id → asset id, for rows uploaded in this visit (restored rows use the asset id).
  const rowAsset = useRef(new Map<string, string>());
  const dirty = useRef(false);
  const latest = useRef({ info, proofs, photos });
  useEffect(() => {
    latest.current = { info, proofs, photos };
  }, [info, proofs, photos]);

  const payload = useCallback((): SellerApplicationInput => {
    const { info: i, proofs: p, photos: g } = latest.current;
    const year = i.startedYear.trim();
    return {
      shopName: i.shopName,
      proposedAddress: i.proposedAddress,
      privatePhone: i.privatePhone,
      intro: i.intro,
      startedYear: /^\d{1,4}$/.test(year) ? Number(year) : null,
      proofAssetIds: p.map((x) => x.assetId),
      photoAssetIds: g.map((x) => x.assetId),
    };
  }, []);

  /** Alt-06: keeps what was typed and uploaded as a draft; failures stay silent and retry on the next change. */
  const saveDraft = useCallback(async () => {
    dirty.current = false;
    try {
      await saveSellerDraft(payload());
      setSavedAt(new Date());
    } catch (err) {
      if (err instanceof ApiError && err.code === ERR.ALREADY_SUBMITTED)
        router.replace('/become-seller');
      else dirty.current = true;
    }
  }, [payload, router]);

  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(() => void saveDraft(), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [info, proofs, photos, saveDraft]);

  const edit = (field: keyof Info, value: string) => {
    dirty.current = true;
    setInfo((cur) => ({ ...cur, [field]: value }));
    if (errors[field as keyof FieldErrors]) setErrors((cur) => ({ ...cur, [field]: undefined }));
    setFormError('');
  };

  const uploadImage = async (kind: Kind, item: FileDropzoneItem, signal: AbortSignal) => {
    if (!item.file) return;
    setUploading((n) => n + 1);
    try {
      const asset = await uploadApplicationImage(item.file, kind, signal);
      rowAsset.current.set(item.id, asset.id);
      const image = {
        assetId: asset.id,
        name: item.name,
        size: item.size,
        preview: asset.thumbnailUrl ?? asset.url,
      };
      dirty.current = true;
      (kind === 'PROOF' ? setProofs : setPhotos)((cur) => [...cur, image]);
      setImageError('');
      setFormError('');
    } catch (err) {
      // Alt-04: the row fails with ERR-UC01-03, other images stay.
      throw new Error(
        err instanceof ApiError && err.code === ERR.INVALID_IMAGE
          ? MESSAGES[ERR.INVALID_IMAGE]
          : 'Tải lên không được. Thử lại.',
      );
    } finally {
      setUploading((n) => n - 1);
    }
  };
  const uploadProof: FileDropzoneUpload = (item, { signal }) => uploadImage('PROOF', item, signal);
  const uploadPhoto: FileDropzoneUpload = (item, { signal }) =>
    uploadImage('GALLERY', item, signal);

  const removeImage = (kind: Kind, item: FileDropzoneItem) => {
    const assetId = rowAsset.current.get(item.id) ?? item.id;
    dirty.current = true;
    (kind === 'PROOF' ? setProofs : setPhotos)((cur) => cur.filter((x) => x.assetId !== assetId));
  };

  const goTo = async (target: number) => {
    if (target > 0 && step === 0) {
      const found = validateInfo(info);
      if (Object.keys(found).length) {
        setErrors(found);
        setFormError(MESSAGES[ERR.INVALID_INFO]);
        toTop();
        return;
      }
    }
    if (target > 1 && step === 1 && proofs.length === 0) {
      setImageError(MESSAGES[ERR.MISSING_PROOF]);
      toTop();
      return;
    }
    // Await so images are attached before the review step loads their session-checked thumbnails.
    if (dirty.current) await saveDraft();
    setFormError('');
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async () => {
    const found = validateInfo(info);
    if (Object.keys(found).length) {
      setErrors(found);
      setFormError(MESSAGES[ERR.INVALID_INFO]);
      setStep(0);
      return;
    }
    if (proofs.length === 0) {
      setImageError(MESSAGES[ERR.MISSING_PROOF]);
      toTop();
      setStep(1);
      return;
    }
    setSubmitting(true);
    try {
      await submitSellerApplication(payload());
      dirty.current = false;
      await refresh();
      toast({
        type: 'success',
        title: revising ? 'Đã gửi lại hồ sơ' : 'Đã gửi hồ sơ bán hàng',
      });
      router.replace('/become-seller');
    } catch (err) {
      setSubmitting(false);
      toTop();
      if (!(err instanceof ApiError)) {
        setFormError('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
        return;
      }
      if (err.code === ERR.ALREADY_SUBMITTED) {
        router.replace('/become-seller');
      } else if (err.code === ERR.INVALID_INFO) {
        setErrors(serverFieldErrors(err.details?.fields as Record<string, string> | undefined));
        setFormError(err.message);
        setStep(0);
      } else if (err.code === ERR.MISSING_PROOF || err.code === ERR.INVALID_IMAGE) {
        setImageError(err.message);
        setStep(1);
      } else {
        setFormError(err.message);
      }
    }
  };

  return (
    <Shell>
      <header className="flex flex-col gap-2">
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-rattan)]">
          Hồ sơ bán hàng
        </p>
        <h1 className="font-display text-[clamp(28px,3.4vw,40px)] font-bold leading-[1.1] text-[var(--text-primary)]">
          {revising ? 'Chỉnh sửa và gửi lại hồ sơ' : 'Đăng ký bán hàng'}
        </h1>
        <p className="text-[14px] text-[var(--text-muted)]" aria-live="polite">
          {savedAt
            ? `Đã lưu nháp lúc ${savedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
            : 'Hồ sơ được lưu nháp tự động trong lúc bạn nhập.'}
        </p>
      </header>

      {revising && application?.decisionReason && (
        <Alert tone="warning" title="Nội dung cần chỉnh sửa">
          {application.decisionReason}
        </Alert>
      )}

      <Stepper step={step} onSelect={(i) => i < step && void goTo(i)} />

      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)]">
        <div className="flex flex-col gap-6 px-6 py-6 sm:px-8">
          {formError && <Alert tone="danger" title={formError} />}

          {step === 0 && (
            <>
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <Input
                  label="Họ tên chủ hộ"
                  value={initial.account.fullName}
                  className={READ_ONLY}
                  readOnly
                  description="Sửa ở Tài khoản của tôi."
                />
                <Input
                  label="Email"
                  value={initial.account.email}
                  className={READ_ONLY}
                  readOnly
                  description="Chỉ Ban quản lý xem."
                />
              </div>
              <Input
                label="Tên xưởng"
                value={info.shopName}
                maxLength={LIMITS.shopName}
                placeholder="Xưởng mây tre Bình An"
                error={errors.shopName}
                onChange={(e) => edit('shopName', e.target.value)}
              />
              <Input
                label="Địa chỉ trong làng"
                value={info.proposedAddress}
                maxLength={LIMITS.proposedAddress}
                placeholder="Thôn Phú Vinh, Chương Mỹ, Hà Nội"
                error={errors.proposedAddress}
                onChange={(e) => edit('proposedAddress', e.target.value)}
              />
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <Input
                  label="Số điện thoại liên hệ"
                  type="tel"
                  inputMode="numeric"
                  maxLength={LIMITS.privatePhone}
                  value={info.privatePhone}
                  placeholder="0912345678"
                  description="Chỉ Ban quản lý xem, không hiện trên gian hàng."
                  error={errors.privatePhone}
                  onChange={(e) => edit('privatePhone', e.target.value.replace(/\D/g, ''))}
                />
                <Input
                  label="Năm bắt đầu làm nghề (không bắt buộc)"
                  inputMode="numeric"
                  maxLength={4}
                  value={info.startedYear}
                  placeholder="1985"
                  error={errors.startedYear}
                  onChange={(e) => edit('startedYear', e.target.value.replace(/\D/g, ''))}
                />
              </div>
              <Textarea
                label="Giới thiệu ngắn về xưởng (không bắt buộc)"
                value={info.intro}
                maxLength={LIMITS.intro}
                rows={4}
                description={`${info.intro.length}/${LIMITS.intro} · Được điền sẵn vào gian hàng khi hồ sơ được duyệt.`}
                onChange={(e) => edit('intro', e.target.value)}
              />
            </>
          )}

          {step === 1 && (
            <>
              {imageError && <Alert tone="danger" title={imageError} />}
              <FileDropzone
                label="Minh chứng hộ làng nghề"
                description="Giấy xác nhận của thôn, chứng nhận nghệ nhân hoặc giấy tờ tương đương"
                note={`1 đến ${LIMITS.proofs} ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB · chỉ Ban quản lý xem`}
                dropLabel="Thả ảnh vào đây"
                accept={IMAGE_ACCEPT}
                maxFiles={LIMITS.proofs}
                maxSize={LIMITS.imageBytes}
                compactAt={1}
                defaultItems={dropzoneItems(proofs)}
                onUpload={uploadProof}
                onRemove={(item) => removeImage('PROOF', item)}
              />
              <FileDropzone
                label="Ảnh xưởng (không bắt buộc)"
                description="Khu làm việc, sản phẩm. Ảnh được điền sẵn vào gian hàng khi hồ sơ được duyệt"
                note={`Tối đa ${LIMITS.photos} ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB`}
                dropLabel="Thả ảnh vào đây"
                accept={IMAGE_ACCEPT}
                maxFiles={LIMITS.photos}
                maxSize={LIMITS.imageBytes}
                compactAt={1}
                defaultItems={dropzoneItems(photos)}
                onUpload={uploadPhoto}
                onRemove={(item) => removeImage('GALLERY', item)}
              />
            </>
          )}

          {step === 2 && (
            <Review account={initial.account} info={info} proofs={proofs} photos={photos} />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-6 py-4 sm:px-8">
          <div>
            {step > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => void goTo(step - 1)}
                disabled={submitting}
              >
                Quay lại
              </Button>
            )}
          </div>
          {step < 2 ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => void goTo(step + 1)}
              disabled={uploading > 0}
            >
              Tiếp tục
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={submit}
              loading={submitting}
              disabled={uploading > 0}
            >
              {revising ? 'Gửi lại hồ sơ' : 'Gửi hồ sơ'}
            </Button>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Stepper({ step, onSelect }: { step: number; onSelect: (i: number) => void }) {
  return (
    <ol className="flex flex-wrap gap-x-8 gap-y-2" aria-label="Các bước của hồ sơ">
      {STEPS.map((label, i) => {
        const done = i < step;
        return (
          <li key={label}>
            <button
              type="button"
              onClick={() => onSelect(i)}
              disabled={!done}
              aria-current={i === step ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 text-[15px]',
                done
                  ? 'cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  : 'cursor-default',
                i === step
                  ? 'font-semibold text-[var(--text-primary)]'
                  : !done && 'text-[var(--text-muted)]',
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full border text-[13px] tabular-nums',
                  i === step && 'border-[var(--cta-bg)] bg-[var(--cta-bg)] text-[var(--cta-fg)]',
                  done && 'border-[var(--cta-bg)] text-[var(--cta-bg)]',
                  !done && i !== step && 'border-[var(--border)]',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Review({
  account,
  info,
  proofs,
  photos,
}: {
  account: SellerApplicationState['account'];
  info: Info;
  proofs: Image[];
  photos: Image[];
}) {
  const rows: [string, string][] = [
    ['Họ tên chủ hộ', account.fullName],
    ['Email', account.email],
    ['Tên xưởng', info.shopName],
    ['Địa chỉ trong làng', info.proposedAddress],
    ['Số điện thoại liên hệ', info.privatePhone],
    ['Năm bắt đầu làm nghề', info.startedYear || 'Không ghi'],
    ['Giới thiệu ngắn', info.intro || 'Không ghi'],
  ];
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-x-8 gap-y-3 text-[15px] sm:grid-cols-[200px_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-[var(--text-muted)]">{label}</dt>
            <dd className="whitespace-pre-line text-[var(--text-primary)]">{value}</dd>
          </div>
        ))}
      </dl>
      <ImageStrip title={`Minh chứng (${proofs.length})`} images={proofs} />
      <ImageStrip title={`Ảnh xưởng (${photos.length})`} images={photos} />
      <p className="text-[14px] text-[var(--text-muted)]">
        Sau khi gửi, hồ sơ không sửa được cho đến khi Ban quản lý xử lý. Bạn vẫn mua hàng bình
        thường.
      </p>
    </div>
  );
}

function ImageStrip({ title, images }: { title: string; images: Image[] }) {
  return (
    <div className="border-t border-[var(--border-subtle)] pt-4">
      <p className="font-semibold text-[var(--text-primary)]">{title}</p>
      {images.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-3">
          {images.map((img) => (
            <li key={img.assetId}>
              {img.preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- private images come from the session-checked content route or object URLs
                <img
                  src={img.preview}
                  alt={img.name}
                  className="h-24 w-24 rounded-[var(--radius-sm)] border border-[var(--border)] object-cover"
                />
              ) : (
                <span className="text-[14px] text-[var(--text-secondary)]">{img.name}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[14px] text-[var(--text-muted)]">Chưa có ảnh.</p>
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[880px] flex-col gap-6 px-4 py-12 sm:px-6">{children}</div>
  );
}
