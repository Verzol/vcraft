'use client';

import { ArrowRight, Check, ClipboardList, QrCode, ShieldCheck, Store } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { PhotoNote, PHOTOS } from '@/components/storefront/home/photo';
import { SectionHeader } from '@/components/storefront/home/section-header';
import { homeStyles, tx } from '@/components/storefront/home/typography';
import { isAdmin } from '@/lib/auth-redirect';
import { cn } from '@/lib/cn';
import { getSellerApplication, type SellerApplication } from '@/lib/seller-application';
import { ApplicationStatus } from './application-status';
import { CtaLink } from './cta-link';
import { SELLER_APPLY_PATH, SellerSignInDialog } from './seller-sign-in-dialog';

const APPLY = SELLER_APPLY_PATH;

const BENEFITS = [
  {
    icon: Store,
    title: 'Gian hàng riêng của xưởng',
    body: 'Giới thiệu câu chuyện, ảnh xưởng và sản phẩm với khách trong và ngoài làng.',
  },
  {
    icon: ClipboardList,
    title: 'Nhận đơn và yêu cầu đặt làm riêng',
    body: 'Bán sản phẩm có sẵn, nhận yêu cầu báo giá cho đơn số lượng lớn.',
  },
  {
    icon: QrCode,
    title: 'Nguồn gốc rõ ràng',
    body: 'Mỗi lô hàng có mã QR và nhật ký sản xuất, khách biết hàng làm tại Phú Vinh.',
  },
];

/** Hero mosaic: product photos only; the home hero opens on the weaving hands, so this page looks different. */
const MOSAIC = [{ photo: PHOTOS.basket }, { photo: PHOTOS.lamp }, { photo: PHOTOS.tray }];

const STEPS = [
  {
    title: 'Gửi hồ sơ',
    body: 'Thông tin xưởng, số điện thoại liên hệ và ảnh minh chứng hộ làng nghề.',
  },
  {
    title: 'Ban quản lý duyệt',
    body: 'Ban quản lý làng nghề đối chiếu minh chứng và báo kết quả cho bạn.',
  },
  {
    title: 'Chuẩn bị gian hàng',
    body: 'Gian hàng được tạo sẵn từ hồ sơ. Bạn thêm sản phẩm, ảnh và cách giao hàng.',
  },
  {
    title: 'Mở gian hàng',
    body: 'Bạn tự mở gian hàng khi đã đủ thông tin, không cần duyệt lần hai.',
  },
];

const DOCUMENTS = [
  'Giấy xác nhận hộ làm nghề của thôn hoặc xã',
  'Chứng nhận nghệ nhân, giấy khen hoặc giấy tờ tương đương (nếu có)',
  'Ảnh xưởng, khu làm việc hoặc sản phẩm (không bắt buộc)',
];

/** UC-01 step 1: selling intro for Guest and Buyer; the status page once an application was sent (step 8). */
export function BecomeSeller() {
  const { user, loading } = useAuth();
  const [fetched, setFetched] = useState<SellerApplication | null>();
  // Only a signed-in non-admin has an application to load; guests and admins see no status.
  const needsFetch = !loading && !!user && !isAdmin(user);
  const application = needsFetch ? fetched : null;

  useEffect(() => {
    if (!needsFetch) return;
    let active = true;
    getSellerApplication()
      .then((state) => active && setFetched(state.application))
      .catch(() => active && setFetched(null));
    return () => {
      active = false;
    };
  }, [needsFetch, user?.id]);

  if (loading || application === undefined) return <LoadingState size="section" />;

  if (user && isAdmin(user)) {
    return (
      <Shell>
        <p className="text-[var(--text-secondary)]">
          Tài khoản quản trị không mua và không bán hàng.
        </p>
      </Shell>
    );
  }

  if (application && application.status !== 'DRAFT') {
    return (
      <Shell>
        <h1 className="sr-only">Trạng thái hồ sơ bán hàng</h1>
        <ApplicationStatus application={application} />
      </Shell>
    );
  }

  const hasDraft = application?.status === 'DRAFT';
  const start = <StartAction signedIn={!!user} hasDraft={hasDraft} />;

  return (
    <div className={homeStyles['page-root']}>
      {/* Hero on the bamboo band with a product mosaic, so it reads as a different page from the home hero. */}
      <section aria-labelledby="seller-hero" className="bg-[var(--band-bg)] text-[var(--band-fg)]">
        <div className="mx-auto grid max-w-[var(--page-max)] items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-16">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <p
              className={cn(
                tx('caption-3'),
                'inline-flex items-center gap-2 uppercase tracking-[0.12em] text-[var(--band-muted)]',
              )}
            >
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-[var(--band-accent)]" />
              Dành cho hộ làm nghề · Phú Vinh
            </p>
            <h1 id="seller-hero" className={cn(tx('heading-1'), 'text-[var(--band-fg)]')}>
              Bán hàng cùng vCraft
            </h1>
            <p className={cn(tx('body-3'), 'max-w-[520px] text-[var(--band-muted)]')}>
              Mở gian hàng cho xưởng mây tre của bạn. Ban quản lý làng nghề duyệt từng hồ sơ để chỉ
              hàng làm trong làng Phú Vinh được bán trên vCraft.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {start}
              <Link
                href="#steps"
                className={cn(homeStyles['text-link'], tx('button-md'), 'cursor-pointer px-2 py-2')}
              >
                Xem 4 bước
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              </Link>
            </div>
          </div>
          <div className="grid h-[360px] grid-cols-2 grid-rows-2 gap-4 sm:h-[440px] lg:col-span-7">
            {MOSAIC.map((m, i) => (
              <figure
                key={m.photo.src}
                className={cn(
                  'relative overflow-hidden rounded-3xl bg-[var(--bg-subtle)]',
                  i === 0 && 'row-span-2',
                )}
              >
                <Image
                  src={m.photo.src}
                  alt={m.photo.alt}
                  fill
                  priority={i === 0}
                  sizes="(max-width: 1024px) 50vw, 30vw"
                  className="object-cover"
                />
                {i === 0 && <PhotoNote className="absolute left-4 top-4" />}
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits: three icon cards; no photos so the page never repeats an image. */}
      <section aria-labelledby="benefits">
        <div className="mx-auto max-w-[var(--page-max)] px-4 py-16 sm:px-6 lg:py-20">
          <SectionHeader id="benefits" eyebrow="Vì sao bán trên vCraft" title="Lợi ích khi bán" />
          <ul className="mt-10 grid gap-6 sm:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <li
                key={title}
                className="rounded-3xl border border-[var(--border)] bg-[var(--bg-surface)]"
              >
                <div className="flex flex-col gap-3 p-6 sm:p-8">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-bamboo-soft)]">
                    <Icon
                      className="h-5 w-5 text-[var(--brand-bamboo)]"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                  </span>
                  <p className={cn(tx('title-3'), 'text-[var(--text-primary)]')}>{title}</p>
                  <p className={cn(tx('body-5'), 'text-[var(--text-secondary)]')}>{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Steps: a ruled list like the maker log, on a white surface between the canvas sections. */}
      <section
        id="steps"
        aria-labelledby="steps-title"
        className="scroll-mt-28 bg-[var(--bg-surface)]"
      >
        <div className="mx-auto grid max-w-[var(--page-max)] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-5">
            <SectionHeader
              id="steps-title"
              eyebrow="Quy trình"
              title="Bốn bước để mở gian hàng"
              lead="Ban quản lý chỉ duyệt hồ sơ một lần. Sau đó bạn tự chuẩn bị và tự mở gian hàng."
            />
          </div>
          <ol className="lg:col-span-7">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className="grid grid-cols-[48px_1fr] gap-4 border-t border-[var(--border)] py-6 last:border-b"
              >
                <span className={cn(tx('heading-4'), 'tabular-nums text-[var(--brand-bamboo)]')}>
                  {i + 1}
                </span>
                <div>
                  <p className={cn(tx('title-3'), 'text-[var(--text-primary)]')}>{s.title}</p>
                  <p className={cn(tx('body-4'), 'mt-1 text-[var(--text-secondary)]')}>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Documents and the closing call to action. */}
      <section aria-labelledby="documents">
        <div className="mx-auto max-w-[var(--page-max)] px-4 pt-16 sm:px-6 lg:pt-20">
          <div className="grid overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--bg-surface)] lg:grid-cols-12">
            <div className="p-6 sm:p-10 lg:col-span-7">
              <h2 id="documents" className={cn(tx('heading-3'), 'text-[var(--text-primary)]')}>
                Giấy tờ cần chuẩn bị
              </h2>
              <ul className="mt-6 flex flex-col gap-3">
                {DOCUMENTS.map((d) => (
                  <li
                    key={d}
                    className={cn(
                      tx('body-4'),
                      'flex items-start gap-3 text-[var(--text-primary)]',
                    )}
                  >
                    <Check
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--brand-bamboo)]"
                      strokeWidth={2}
                      aria-hidden
                    />
                    {d}
                  </li>
                ))}
              </ul>
              <p
                className={cn(
                  tx('body-5'),
                  'mt-6 flex items-start gap-3 text-[var(--text-secondary)]',
                )}
              >
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-bamboo)]"
                  strokeWidth={1.75}
                  aria-hidden
                />
                Ảnh chụp rõ, định dạng JPG, PNG hoặc WebP, mỗi ảnh tối đa 10 MB. Minh chứng chỉ Ban
                quản lý xem.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-4 border-t border-[var(--border)] p-6 sm:p-10 lg:col-span-5 lg:border-l lg:border-t-0">
              <p className={cn(tx('title-2'), 'text-[var(--text-primary)]')}>
                {hasDraft ? 'Hồ sơ của bạn đang chờ gửi' : 'Sẵn sàng gửi hồ sơ?'}
              </p>
              <p className={cn(tx('body-5'), 'text-[var(--text-secondary)]')}>
                Hồ sơ được lưu nháp tự động. Bạn vẫn mua hàng bình thường trong lúc chờ duyệt.
              </p>
              {start}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/** UC-01 Alt-01: a guest picks sign-in or sign-up and comes back to the form. */
function StartAction({ signedIn, hasDraft }: { signedIn: boolean; hasDraft: boolean }) {
  if (signedIn) {
    return (
      <CtaLink
        href={APPLY}
        label={hasDraft ? 'Tiếp tục hồ sơ đang soạn' : 'Bắt đầu đăng ký bán hàng'}
      />
    );
  }
  return <GuestStart />;
}

/** UC-01 Alt-01: the guest gets a sign-in / sign-up dialog and returns to the form afterwards. */
function GuestStart() {
  return (
    <SellerSignInDialog
      trigger={
        <button
          type="button"
          className={cn(
            homeStyles['btn-primary'],
            tx('button-md'),
            'group w-fit cursor-pointer px-5 py-3',
          )}
        >
          Bắt đầu đăng ký bán hàng
          <ArrowRight
            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
            strokeWidth={2}
            aria-hidden
          />
        </button>
      }
    />
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className={homeStyles['page-root']}>
      <div className="mx-auto flex max-w-[var(--page-max)] flex-col gap-10 px-4 py-12 sm:px-6">
        {children}
      </div>
    </div>
  );
}
