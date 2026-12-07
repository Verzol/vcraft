'use client';

import { useEffect, useState } from 'react';
import { LoadingState } from '@/components/layout/loading-state';
import { useAuth } from '@/components/providers/auth-provider';
import { isAdmin } from '@/lib/auth-redirect';
import { getSellerApplication, type SellerApplication } from '@/lib/seller-application';
import { ApplicationStatus } from './application-status';
import { CtaLink } from './cta-link';

const APPLY = '/become-seller/apply';

const BENEFITS = [
  {
    title: 'Gian hàng riêng của xưởng',
    body: 'Giới thiệu câu chuyện, ảnh xưởng và sản phẩm với khách trong và ngoài làng.',
  },
  {
    title: 'Nhận đơn và yêu cầu đặt làm riêng',
    body: 'Bán sản phẩm có sẵn, nhận yêu cầu báo giá cho đơn số lượng lớn.',
  },
  {
    title: 'Nguồn gốc rõ ràng',
    body: 'Mỗi lô hàng có mã QR và nhật ký sản xuất, khách biết hàng làm tại Phú Vinh.',
  },
];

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

  return (
    <Shell>
      <header className="max-w-[760px]">
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-rattan)]">
          Bán hàng cùng vCraft
        </p>
        <h1 className="mt-3 font-display text-[clamp(32px,4.2vw,48px)] font-bold leading-[1.08] tracking-[-0.02em] text-[var(--text-primary)]">
          Mở gian hàng cho xưởng mây tre của bạn
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-[var(--text-secondary)]">
          Dành cho các hộ làm nghề tại làng Phú Vinh. Ban quản lý làng nghề duyệt từng hồ sơ để chỉ
          hàng làm trong làng được bán trên vCraft.
        </p>
        <div className="mt-6">
          <StartAction signedIn={!!user} hasDraft={hasDraft} />
        </div>
      </header>

      <section aria-labelledby="benefits" className="border-t border-[var(--border-subtle)] pt-8">
        <h2 id="benefits" className="font-display text-xl font-bold text-[var(--text-primary)]">
          Lợi ích khi bán
        </h2>
        <ul className="mt-4 grid gap-6 sm:grid-cols-3">
          {BENEFITS.map((b) => (
            <li key={b.title}>
              <p className="font-semibold text-[var(--text-primary)]">{b.title}</p>
              <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps" className="border-t border-[var(--border-subtle)] pt-8">
        <h2 id="steps" className="font-display text-xl font-bold text-[var(--text-primary)]">
          Các bước
        </h2>
        <ol className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <p className="font-display text-2xl font-bold tabular-nums text-[var(--brand-rattan)]">
                {i + 1}
              </p>
              <p className="mt-1 font-semibold text-[var(--text-primary)]">{s.title}</p>
              <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="documents" className="border-t border-[var(--border-subtle)] pt-8">
        <h2 id="documents" className="font-display text-xl font-bold text-[var(--text-primary)]">
          Giấy tờ cần chuẩn bị
        </h2>
        <ul className="mt-4 list-disc space-y-1.5 pl-5 leading-relaxed text-[var(--text-secondary)]">
          {DOCUMENTS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] text-[var(--text-muted)]">
          Ảnh chụp rõ, định dạng JPG, PNG hoặc WebP, mỗi ảnh tối đa 10 MB. Minh chứng chỉ Ban quản
          lý xem.
        </p>
      </section>
    </Shell>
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

function GuestStart() {
  const [asked, setAsked] = useState(false);
  const next = encodeURIComponent(APPLY);
  if (!asked) {
    return (
      <button
        type="button"
        onClick={() => setAsked(true)}
        className="inline-flex h-11 cursor-pointer items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-5 text-[15px] font-semibold text-[var(--cta-fg)] transition-colors hover:bg-[var(--cta-hover)]"
      >
        Bắt đầu đăng ký bán hàng
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium text-[var(--text-primary)]">
        Cần có tài khoản để gửi hồ sơ bán hàng.
      </p>
      <div className="flex flex-wrap gap-3">
        <CtaLink href={`/login?next=${next}`} label="Đăng nhập" />
        <CtaLink
          href={`/register?next=${next}`}
          label="Đăng ký"
          variant="secondary"
          arrow={false}
        />
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[var(--page-max)] flex-col gap-10 px-4 py-12 sm:px-6">
      {children}
    </div>
  );
}
