'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MascotBotDemo } from '@/components/storefront/mascot-bot-demo';

interface LogoProposal {
  id: string;
  name: string;
  badge: string;
  file: string;
  description: string;
  bestFor: string;
  isMascot?: boolean;
}

const MASCOT_PROPOSALS: LogoProposal[] = [
  {
    id: '09',
    name: 'Cú Mây Nghệ Nhân (Woven Owl Mascot)',
    badge: 'Đề xuất số 1 · Linh vật + Trợ lý thông thái',
    file: '/brand/proposals/logo-9-owl-weaver.svg',
    description:
      'Chú cú mèo Phú Vinh với đôi tai mầm tre tạo dáng chữ V, hàng mày nan mây hình chữ V vàng mật ong, bụng đan nong mốt và đôi mắt tròn long lanh cực kỳ có hồn. Vừa sang khi đứng cạnh chữ vCraft, vừa sống động khi làm Bot tư vấn.',
    bestFor: 'Làm cả Web Icon, Logo thương hiệu lẫn Con Bot hướng dẫn viên thông thái (kiểu Duolingo bản làng nghề Việt).',
    isMascot: true,
  },
  {
    id: '12',
    name: 'Bé Giỏ Mây — Na Nan Bot (Basket Sprite)',
    badge: 'Độc đáo nhất · Sinh ra để làm Bot',
    file: '/brand/proposals/logo-12-basket-bot.svg',
    description:
      'Chiếc giỏ mây cạp vành biết cười với màn hình mặt ấm áp bên trong, hai quai mây như tai nghe và chồi măng tre chữ V trên đỉnh đầu như ăng-ten. Nhìn một lần là nhớ ngay sản phẩm mây tre + công nghệ số.',
    bestFor: 'Kết hợp hoàn hảo giữa truyền thống đan lát và tính năng công nghệ (truy xuất QR, trợ lý AI/thông tin).',
    isMascot: true,
  },
  {
    id: '10',
    name: 'Gấu Măng Nón Mây (Bamboo Panda)',
    badge: 'Đáng yêu · Dễ mến nhất trên sàn TMĐT',
    file: '/brand/proposals/logo-10-bamboo-panda.svg',
    description:
      'Gấu trúc gắn liền với cây tre, đội chiếc nón mây Phú Vinh đan chéo có mầm lá chữ V, cổ đeo huy hiệu V nhỏ. Độ tương phản kem – xanh tre đậm giúp thu nhỏ về favicon 16px vẫn cực kỳ rõ khuôn mặt.',
    bestFor: 'Tạo cảm giác thân thiện, mềm mại, dễ gần với khách mua sắm gia đình & quà tặng.',
    isMascot: true,
  },
  {
    id: '11',
    name: 'Sẻ Đan Tổ (Rattan Weaver Bird)',
    badge: 'Chất thơ Việt Nam · Nghệ nhân dệt tổ',
    file: '/brand/proposals/logo-11-weaver-bird.svg',
    description:
      'Lấy cảm hứng từ loài chim dòng dọc chuyên tự đan từng sợi cỏ thành chiếc tổ bền chặt giống đôi tay nghệ nhân Phú Vinh. Dáng tròn mũm mĩm màu đất nung ấm, đội nón mây và khép cánh lá tre xanh.',
    bestFor: 'Kể câu chuyện làng nghề Việt Nam mộc mạc, duyên dáng và không đụng hàng bất kỳ sàn nào.',
    isMascot: true,
  },
];

const GEOMETRIC_PROPOSALS: LogoProposal[] = [
  {
    id: '06',
    name: 'Nút Mắt Cáo Vô Cực (Hexagonal Weave Knot)',
    badge: 'Biểu tượng hình học · Mắt cáo Phú Vinh',
    file: '/brand/proposals/logo-6-hex-knot.svg',
    description:
      'Ba dải nan Tre – Mây – Đất nung đan khóa vô cực theo cấu trúc mắt cáo lục giác.',
    bestFor: 'Nếu muốn dùng logo hình học thuần túy đi kèm 1 linh vật Bot riêng ở góc trang.',
  },
  {
    id: '05',
    name: 'Nan Gấp Lập Thể (Folded V-Ribbon)',
    badge: 'Chữ V 3D Origami',
    file: '/brand/proposals/logo-5-folded-v.svg',
    description:
      'Chữ V gấp lập thể từ 3 sắc độ Tre già – Đất nung – Mây mật không khung hộp.',
    bestFor: 'Nhận diện chữ V tối giản, hiện đại.',
  },
];

function ProposalCard({
  item,
  onTryBot,
}: {
  item: LogoProposal;
  onTryBot?: (id: string) => void;
}) {
  return (
    <section className="flex flex-col rounded-[24px] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)] ring-1 ring-[var(--border-subtle)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span
            className={
              item.isMascot
                ? 'inline-block rounded-full bg-[var(--accent-terracotta-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-terracotta)]'
                : 'inline-block rounded-full bg-[var(--brand-bamboo-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-bamboo)]'
            }
          >
            Mẫu {item.id} · {item.badge}
          </span>
          <h3 className="mt-2.5 font-display text-xl font-bold text-[var(--text-primary)]">
            {item.name}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {item.isMascot && onTryBot && (
            <button
              type="button"
              onClick={() => onTryBot(item.id)}
              className="rounded-full bg-[var(--brand-bamboo)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-bamboo-strong)]"
            >
              Thử làm Bot
            </button>
          )}
          <a
            href={item.file}
            download
            className="rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            Tải .SVG
          </a>
        </div>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{item.description}</p>

      {/* Big Character Showcase + Scale Test */}
      <div className="mt-5 grid gap-3 sm:grid-cols-[1.05fr_1fr]">
        <div className="flex items-center justify-between rounded-[18px] bg-[var(--bg-canvas)] p-4 ring-1 ring-[var(--border-subtle)]">
          <div className="flex items-end gap-3.5">
            <img src={item.file} alt={item.name} width={84} height={84} className="h-[84px] w-[84px]" />
            <img src={item.file} alt="" width={36} height={36} className="h-9 w-9" />
            <img src={item.file} alt="" width={18} height={18} className="h-[18px] w-[18px]" />
          </div>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">84 / 36 / 18px</span>
        </div>

        {/* Browser tab mockup */}
        <div className="flex flex-col justify-center rounded-[18px] bg-[var(--bg-subtle)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Trên Tab Trình Duyệt
          </p>
          <div className="mt-2.5 inline-flex items-center gap-2 self-start rounded-t-[10px] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] shadow-xs">
            <img src={item.file} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate">vCraft · Phú Vinh</span>
          </div>
        </div>
      </div>

      {/* Light & Dark Web Header Lockup Preview */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-[18px] bg-[var(--bg-canvas)] px-4 py-3.5 ring-1 ring-[var(--border-subtle)]">
          <img src={item.file} alt="" width={44} height={44} className="h-11 w-11" />
          <div className="leading-none">
            <p className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              vCraft
            </p>
            <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
              Phú Vinh
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-[18px] bg-[var(--band-bg)] px-4 py-3.5">
          <img src={item.file} alt="" width={44} height={44} className="h-11 w-11" />
          <div className="leading-none">
            <p className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--band-fg)]">
              vCraft
            </p>
            <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--rattan-honey)]">
              Phú Vinh
            </p>
          </div>
        </div>
      </div>

      <p className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
        <strong className="text-[var(--text-secondary)]">Điểm mạnh:</strong> {item.bestFor}
      </p>
    </section>
  );
}

export default function LogoProposalsPage() {
  const [selectedBotId, setSelectedBotId] = useState('09');

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 pb-28 pt-10 sm:px-6">
      <div className="mx-auto max-w-[1160px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
              <span aria-hidden="true" className="nan-strip" />
              Mascot & Assistant Bot Identity
            </p>
            <h1 className="mt-2 font-display text-[30px] font-bold text-[var(--text-primary)] sm:text-[36px]">
              Bộ Linh Vật (Mascot) kiêm Trợ Lý Bot cho vCraft
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Thiết kế nhân vật có hồn riêng để vừa làm Web Icon / Logo trên Header, vừa làm Con Bot
              tương tác nổi ở góc phải màn hình.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-full bg-[var(--brand-bamboo-soft)] px-5 text-sm font-semibold text-[var(--brand-bamboo)] transition-colors hover:bg-[var(--brand-bamboo)] hover:text-white"
          >
            ← Về trang chủ
          </Link>
        </div>

        {/* Interactive Mascot Bot Playground */}
        <MascotBotDemo selectedId={selectedBotId} onSelect={setSelectedBotId} />

        {/* Mascot Proposals */}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {MASCOT_PROPOSALS.map((item) => (
            <ProposalCard key={item.id} item={item} onTryBot={setSelectedBotId} />
          ))}
        </div>

        {/* Optional pairing note + top 2 geometric marks */}
        <div className="mt-14">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Hoặc kết hợp: Logo hình học trên Header + Linh vật làm Bot ở góc dưới
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Anh có thể dùng 1 linh vật cho tất cả (như Duolingo), hoặc dùng biểu tượng trên Header và để Linh vật chuyên làm Bot tư vấn.
          </p>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            {GEOMETRIC_PROPOSALS.map((item) => (
              <ProposalCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
