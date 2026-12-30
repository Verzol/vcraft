import { BadgeCheck, MapPin, Phone, Store, Truck } from 'lucide-react';
import { Badge } from '@/components/arc/badge/badge';

export type PublicCertificateLabel = 'SELF_PROVIDED' | 'VERIFIED';

export interface PublicShopImage {
  id: string;
  url: string;
  thumbnailUrl: string | null;
  alt: string;
}

/**
 * What a buyer sees on a shop page. Kept independent of any API shape so UC-07 can preview unsaved
 * form values and UC-08 can render the public `GET /shops/{slug}` response with the same view.
 */
export interface PublicShopData {
  name: string;
  address: string;
  status: 'PREPARING' | 'ACTIVE' | 'PAUSED';
  startedYear: number | null;
  story: string | null;
  publicPhones: string[];
  avatar: PublicShopImage | null;
  photos: PublicShopImage[];
  certificates: {
    id: string;
    title: string;
    verification: PublicCertificateLabel;
    images: PublicShopImage[];
  }[];
  /** Enabled methods only. */
  deliveryOptions: {
    method: 'PICKUP' | 'SHOP_DELIVERY' | 'GHN';
    fee: number;
  }[];
  /** Computed by the server, so the UC-07 preview of unsaved values leaves these two out. */
  isVisitingOpen?: boolean;
  categories?: { id: string; name: string }[];
}

const LABEL: Record<PublicCertificateLabel, string> = {
  SELF_PROVIDED: 'Do xưởng cung cấp',
  VERIFIED: 'BQL đã xác minh',
};

const DELIVERY: Record<PublicShopData['deliveryOptions'][number]['method'], string> = {
  PICKUP: 'Nhận tại xưởng',
  SHOP_DELIVERY: 'Xưởng tự giao',
  GHN: 'Giao Hàng Nhanh',
};

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

function feeText(method: PublicShopData['deliveryOptions'][number]['method'], fee: number) {
  if (method === 'PICKUP') return 'Miễn phí';
  if (method === 'GHN') return 'Phí theo tuyến và cân nặng';
  return fee === 0 ? 'Miễn phí' : `Phí ${vnd(fee)} mỗi đơn`;
}

/* eslint-disable @next/next/no-img-element -- images come from the object store or local previews */

/** Shop page body (UC-08), also used by the UC-07 preview (Alt-07). */
export function ShopPublicView({
  shop,
  actions,
}: {
  shop: PublicShopData;
  /** Buttons for the visitor: under the header on phones, sticky beside the content on desktop. */
  actions?: React.ReactNode;
}) {
  const cover = shop.photos[0];
  return (
    <article className="flex flex-col gap-8">
      <header className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-surface)]">
        <div
          className={`relative bg-[var(--brand-rattan-soft)] ${cover ? 'h-[180px] sm:h-[240px]' : 'h-20'}`}
        >
          {cover && <img src={cover.url} alt={cover.alt} className="h-full w-full object-cover" />}
        </div>
        <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-start sm:px-8">
          <div className="relative -mt-12 flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[var(--bg-surface)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            {shop.avatar ? (
              <img
                src={shop.avatar.thumbnailUrl ?? shop.avatar.url}
                alt={shop.avatar.alt}
                className="h-full w-full object-cover"
              />
            ) : (
              <Store className="h-8 w-8" strokeWidth={1.5} aria-hidden />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 sm:pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[clamp(24px,3vw,32px)] font-bold leading-tight text-[var(--text-primary)]">
                {shop.name || 'Tên xưởng'}
              </h1>
              {shop.status === 'PAUSED' && (
                <Badge tone="warning" size="sm">
                  Tạm ngừng nhận đơn
                </Badge>
              )}
              {shop.isVisitingOpen !== undefined && (
                <Badge tone={shop.isVisitingOpen ? 'success' : 'neutral'} size="sm" dot>
                  {shop.isVisitingOpen ? 'Đang đón khách' : 'Không đón khách'}
                </Badge>
              )}
            </div>
            <p className="flex items-start gap-1.5 text-[14px] text-[var(--text-secondary)]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {shop.address}
            </p>
            {shop.startedYear && (
              <p className="text-[14px] text-[var(--text-muted)]">
                Làm nghề từ năm {shop.startedYear}
              </p>
            )}
            {!!shop.categories?.length && (
              <p className="text-[14px] text-[var(--text-secondary)]">
                <span className="text-[var(--text-muted)]">Làm: </span>
                {shop.categories.map((c) => c.name).join(' · ')}
              </p>
            )}
          </div>
        </div>
      </header>

      {actions && <div className="lg:hidden">{actions}</div>}

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="flex min-w-0 flex-col gap-8">
          <Section title="Câu chuyện xưởng">
            {shop.story ? (
              <p className="whitespace-pre-line text-[15px] leading-relaxed text-[var(--text-primary)]">
                {shop.story}
              </p>
            ) : (
              <p className="text-[14px] text-[var(--text-muted)]">Xưởng chưa viết giới thiệu.</p>
            )}
          </Section>

          {shop.photos.length > 0 && (
            <Section title="Không gian xưởng">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shop.photos.map((p) => (
                  <li key={p.id}>
                    <img
                      src={p.thumbnailUrl ?? p.url}
                      alt={p.alt}
                      className="aspect-[4/3] w-full rounded-[var(--radius-sm)] object-cover"
                    />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {shop.certificates.length > 0 && (
            <Section title="Chứng nhận">
              <ul className="flex flex-col gap-4">
                {shop.certificates.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border)] p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[var(--text-primary)]">{c.title}</p>
                      <Badge
                        tone={c.verification === 'VERIFIED' ? 'success' : 'neutral'}
                        size="sm"
                        icon={
                          c.verification === 'VERIFIED' ? (
                            <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                          ) : undefined
                        }
                      >
                        {LABEL[c.verification]}
                      </Badge>
                    </div>
                    {c.images.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {c.images.map((img) => (
                          <img
                            key={img.id}
                            src={img.thumbnailUrl ?? img.url}
                            alt={img.alt}
                            className="h-20 w-20 rounded-[var(--radius-xs)] border border-[var(--border)] object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          {actions && <div className="hidden lg:block">{actions}</div>}
          <Section title="Liên hệ">
            {shop.publicPhones.length ? (
              <ul className="flex flex-col gap-2">
                {shop.publicPhones.map((phone) => (
                  <li key={phone}>
                    <a
                      href={`tel:${phone}`}
                      className="inline-flex items-center gap-2 text-[15px] text-[var(--text-primary)] underline-offset-4 hover:underline"
                    >
                      <Phone className="h-4 w-4 text-[var(--text-muted)]" aria-hidden />
                      {phone}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-[var(--text-muted)]">Chưa có số liên hệ.</p>
            )}
          </Section>
          <Section title="Phương thức giao">
            {shop.deliveryOptions.length ? (
              <ul className="flex flex-col gap-2">
                {shop.deliveryOptions.map((o) => (
                  <li key={o.method} className="flex items-start gap-2 text-[15px]">
                    <Truck
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden
                    />
                    <span>
                      <span className="text-[var(--text-primary)]">{DELIVERY[o.method]}</span>
                      <span className="block text-[13px] text-[var(--text-muted)]">
                        {feeText(o.method, o.fee)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-[var(--text-muted)]">
                Xưởng chưa bật phương thức giao.
              </p>
            )}
          </Section>
        </aside>
      </div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-[19px] font-semibold text-[var(--text-primary)]">{title}</h2>
      {children}
    </section>
  );
}
