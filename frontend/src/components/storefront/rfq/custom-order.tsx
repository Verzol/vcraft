'use client';

import { ArrowRight, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChipGroup } from '@/components/arc/chip-group/chip-group';
import { DatePicker } from '@/components/arc/date-picker/date-picker';
import { FileDropzone, type FileDropzoneItem } from '@/components/arc/file-dropzone/file-dropzone';
import { NumberField } from '@/components/arc/number-field/number-field';
import { Textarea } from '@/components/arc/textarea/textarea';
import { STORE_CATEGORIES } from '@/lib/catalog-data';
import { RFQ_EXAMPLES, RFQ_PHOTO_ACCEPT, RFQ_PHOTO_MAX, RFQ_PHOTO_MAX_BYTES, saveRfqDraft, takeRfqDraft } from '@/lib/rfq-draft';
import { SectionHead } from '@/components/storefront/section-head';

/**
 * Entry to custom orders (UC-06 → UC-18, "gửi chung" to every workshop in a category).
 * Left: how a quote request works, in the BRD's own steps (UC-18 → UC-19 → UC-20 → UC-24).
 * Right: the first fields of the UC-18 form, photos included (a similar piece, or a logo or pattern
 * to weave or print on it). Delivery, quote deadline and sending need a signed-in buyer, so "Tiếp tục"
 * keeps the draft in the browser (lib/rfq-draft) and opens /rfqs/new.
 * No price or lead time here: workshops quote, the platform has no formula.
 */

const DESCRIPTION_MAX = 2000; // UC-18: Mô tả mẫu cần đặt, length 2000
const QUANTITY_MAX = 1_000_000; // UC-18: Số lượng 1 … 1.000.000

const STEPS = [
  { title: 'Mô tả món cần đặt', body: 'Mẫu, số lượng, ảnh tham khảo và ngày cần hàng. Lưu nháp được, gửi khi đã sẵn sàng.' },
  { title: 'Các xưởng báo giá', body: 'Xưởng làm loại hàng này nhận yêu cầu và báo đơn giá, phí giao, thời gian làm, mức cọc. Báo giá kín, xưởng không thấy giá của nhau.' },
  { title: 'So sánh rồi chọn', body: 'Xếp theo giá hoặc thời gian làm, chấp nhận một báo giá còn hiệu lực. Đặt cọc nếu xưởng yêu cầu.' },
  { title: 'Theo dõi lúc xưởng đan', body: 'Xem nhật ký sản xuất của lô làm cho bạn, từng mốc kèm ảnh, đến khi giao.' },
];

const HINTS = ['Kích thước', 'Chất liệu, màu', 'Kiểu đan', 'Logo, hoa văn', 'Dùng ở đâu'];

/**
 * `onSaved` runs after the draft is kept (default: open /rfqs/new). `restoreDraft` refills the form from a
 * kept draft, used on /rfqs/new so a buyer coming back from sign-in finds what they typed.
 */
export function CustomOrder({ onSaved, restoreDraft = false }: { onSaved?: () => void; restoreDraft?: boolean } = {}) {
  const router = useRouter();
  const [category, setCategory] = useState<string>(STORE_CATEGORIES[0]!.id);
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [neededBy, setNeededBy] = useState<Date>();
  const [photos, setPhotos] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  // Restored photos are handed to the dropzone as rows; the key remounts it once they arrive.
  const [restoredPhotos, setRestoredPhotos] = useState<FileDropzoneItem[]>();

  useEffect(() => {
    if (!restoreDraft) return;
    let cancelled = false;
    void takeRfqDraft().then((draft) => {
      if (cancelled || !draft) return;
      setCategory(draft.categoryId);
      setDescription(draft.description);
      setQuantity(draft.quantity);
      setNeededBy(draft.neededBy ? new Date(draft.neededBy) : undefined);
      setPhotos(draft.photos);
      setRestoredPhotos(
        draft.photos.map((file, i) => ({ id: `restored-${i}`, name: file.name, size: file.size, file, preview: URL.createObjectURL(file) })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [restoreDraft]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Hãy mô tả món bạn cần đặt.');
      return;
    }
    setSaving(true);
    try {
      await saveRfqDraft({
        categoryId: category,
        description: description.trim(),
        quantity,
        neededBy: neededBy?.toISOString(),
        // The dropzone also hands back files it marked too large; those stay out (ERR-UC18-02).
        photos: photos.filter((f) => f.size <= RFQ_PHOTO_MAX_BYTES),
      });
    } finally {
      setSaving(false);
    }
    if (onSaved) onSaved();
    else router.push('/rfqs/new');
  };

  return (
    <section id="dat-lam-rieng" aria-labelledby="custom-title" className="scroll-mt-32 bg-[var(--bg-subtle)]">
      <div className="mx-auto grid max-w-[var(--page-max)] gap-12 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:py-32">
        <div className="lg:col-span-5">
          <SectionHead
            id="custom-title"
            eyebrow="Đặt làm riêng"
            title="Không có sẵn? Đặt xưởng đan theo ý bạn"
            lead="Gửi một yêu cầu cho các xưởng trong làng. Mỗi xưởng tự báo giá và thời gian làm, bạn so sánh rồi chọn."
          />

          <ol className="mt-12">
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative grid grid-cols-[44px_1fr] gap-x-4 pb-8 last:pb-0">
                {i < STEPS.length - 1 && (
                  <span aria-hidden className="absolute left-[21px] top-11 bottom-1 w-px bg-[var(--border-strong)]" />
                )}
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] font-display text-[16px] font-semibold text-[var(--brand-bamboo)]">
                  {i + 1}
                </span>
                <div className="pt-2">
                  <h3 className="font-display text-[18px] font-semibold leading-snug">{step.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--text-secondary)]">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <form
          onSubmit={submit}
          noValidate
          aria-labelledby="custom-form-title"
          className="self-start rounded-[20px] lg:sticky lg:top-36 border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)] sm:p-9 lg:col-span-7"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-5">
            <h3 id="custom-form-title" className="font-display text-[22px] font-semibold">
              Bắt đầu yêu cầu báo giá
            </h3>
            <p className="text-[13.5px] text-[var(--text-muted)]">Bước 1/2</p>
          </div>

          <div className="mt-7 space-y-7">
            <div>
              <p aria-hidden className="mb-2.5 text-[14px] font-medium">
                Loại hàng
              </p>
              <ChipGroup
                label="Loại hàng"
                multiple={false}
                options={STORE_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))}
                value={[category]}
                onValueChange={(v) => v[0] && setCategory(v[0])}
              />
            </div>

            <div>
              <Textarea
                label="Mô tả món cần đặt"
                rows={4}
                maxLength={DESCRIPTION_MAX}
                placeholder={RFQ_EXAMPLES[category]}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(undefined);
                }}
                error={error}
                required
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--text-muted)]">
                <p>
                  Nên ghi:{' '}
                  {HINTS.map((h, i) => (
                    <span key={h}>
                      {i > 0 && ' · '}
                      <span className="text-[var(--text-secondary)]">{h}</span>
                    </span>
                  ))}
                </p>
                <span className="tabular-nums">
                  {description.length}/{DESCRIPTION_MAX}
                </span>
              </div>
            </div>

            <FileDropzone
              key={restoredPhotos ? 'restored' : 'empty'}
              defaultItems={restoredPhotos}
              label="Ảnh mẫu (không bắt buộc)"
              description="Ảnh món tương tự, hoặc logo, hoa văn cần đan hay in lên sản phẩm"
              note={`Tối đa ${RFQ_PHOTO_MAX} ảnh JPG, PNG, WebP · mỗi ảnh đến 10 MB`}
              dropLabel="Thả ảnh vào đây"
              accept={RFQ_PHOTO_ACCEPT}
              maxFiles={RFQ_PHOTO_MAX}
              maxSize={RFQ_PHOTO_MAX_BYTES}
              compactAt={1}
              onFilesChange={setPhotos}
            />

            <div className="grid gap-6 sm:grid-cols-2">
              <NumberField label="Số lượng" value={quantity} onValueChange={setQuantity} min={1} max={QUANTITY_MAX} locale="vi-VN" />
              <DatePicker
                label="Ngày cần hàng (không bắt buộc)"
                value={neededBy}
                onChange={setNeededBy}
                minDate={today}
                placeholder="Chọn ngày"
                locale="vi-VN"
                format={{ day: 'numeric', month: 'numeric', year: 'numeric' }}
              />
            </div>
          </div>

          <div className="mt-9 flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex max-w-[340px] items-start gap-2 text-[13.5px] leading-snug text-[var(--text-muted)]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
              Cách nhận hàng điền ở bước sau. Cần đăng nhập để lưu nháp và gửi, nội dung và ảnh bạn đã thêm được giữ lại.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="group inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 text-[15px] font-semibold text-[var(--cta-fg)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-70"
            >
              Tiếp tục
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
