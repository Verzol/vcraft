'use client';

import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Textarea } from '@/components/arc/textarea/textarea';
import { STORE_CATEGORIES } from '@/lib/catalog-data';
import { cn } from '@/lib/cn';
import { RFQ_EXAMPLES, saveRfqDraft } from '@/lib/rfq-draft';
import { ScrollReveal } from './motion-primitives';
import { homeStyles, tx } from './typography';

const DESCRIPTION_MAX = 2000; // UC-18: Mô tả mẫu cần đặt, length 2000

/**
 * Custom orders on the home page: a two-field starter, not the whole UC-18 form. The buyer picks a kind of
 * piece and says what they need; "Tiếp tục" keeps that as a browser draft (lib/rfq-draft) and opens
 * /rfqs/new, which fills it back in. Photos, quantity, date, delivery and sending stay on that page, which
 * needs a signed-in buyer. Nothing is sent from here, and the button never says "Gửi".
 * Anchor kept as #dat-lam-rieng for links from the header and hero.
 */
export function CustomOrderStrip() {
  const router = useRouter();
  const [category, setCategory] = useState<string>(STORE_CATEGORIES[0]!.id);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveRfqDraft({ categoryId: category, description: description.trim(), quantity: 1, photos: [] });
    } finally {
      setSaving(false);
    }
    router.push('/rfqs/new');
  };

  return (
    <section id="dat-lam-rieng" aria-labelledby="custom-strip-title" className="scroll-mt-32 bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-[var(--page-max)] px-4 py-16 sm:px-6 lg:py-24">
        <ScrollReveal>
          <div className="grid items-center gap-10 rounded-3xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-10 lg:grid-cols-12 lg:gap-12 lg:p-12">
            <div className="lg:col-span-5">
              <p className={cn(tx('caption-3'), 'uppercase tracking-[0.14em] text-[var(--brand-rattan)]')}>Đặt làm riêng</p>
              <h2 id="custom-strip-title" className={cn(tx('heading-3'), 'mt-3 text-[var(--text-primary)]')}>
                Món chưa có sẵn,
                <br />
                nhờ xưởng làm riêng
              </h2>
              <p className={cn(tx('body-3'), 'mt-4 max-w-[440px] text-[var(--text-secondary)]')}>
                Kể món bạn cần. Các xưởng trong làng báo giá, bạn so sánh rồi chọn.
              </p>
              <ol className={cn(tx('body-5'), 'mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--text-muted)]')}>
                {['Mô tả món', 'Xưởng báo giá', 'Bạn chọn xưởng'].map((step, i) => (
                  <li key={step} className="inline-flex items-center gap-3">
                    {i > 0 && <span aria-hidden="true" className="h-px w-4 bg-[var(--border-strong)]" />}
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <form onSubmit={submit} className="flex flex-col gap-5 lg:col-span-7">
              <fieldset>
                <legend className={cn(tx('button-sm'), 'mb-2.5 text-[var(--text-primary)]')}>
                  Loại hàng
                </legend>
                <div className="flex flex-wrap gap-2">
                  {STORE_CATEGORIES.map((c) => {
                    const on = c.id === category;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setCategory(c.id)}
                        className={cn(
                          tx('button-sm'),
                          'min-h-10 rounded-full border px-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-bamboo)]',
                          on
                            ? 'border-[var(--brand-bamboo)] bg-[var(--brand-bamboo)] text-white'
                            : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--brand-bamboo)] hover:text-[var(--brand-bamboo)]',
                        )}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <Textarea
                label="Bạn cần đặt món gì?"
                rows={3}
                maxLength={DESCRIPTION_MAX}
                placeholder={RFQ_EXAMPLES[category]}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <button type="submit" disabled={saving} className={cn(homeStyles['btn-primary'], tx('button-md'), 'group')}>
                  Tiếp tục
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>
                <p className={cn(tx('caption-5'), 'text-[var(--text-muted)]')}>
                  Chưa gửi cho xưởng nào. Ảnh mẫu, số lượng và ngày cần điền ở bước sau.
                </p>
              </div>
            </form>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
