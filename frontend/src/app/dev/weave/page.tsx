'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BrandLockup } from '@/components/brand/brand-mark';
import { cn } from '@/lib/cn';

interface WeaveProposal {
  id: string;
  name: string;
  tag: string;
  summary: string;
  rimStyle: React.CSSProperties;
  stripStyle: React.CSSProperties;
  surfaceTextureStyle: React.CSSProperties;
}

const WEAVE_PROPOSALS: WeaveProposal[] = [
  {
    id: 'A',
    name: 'Mẫu A — Sóng Tơ Mây Monoline (Interlaced Silk Wave)',
    tag: 'Khuyên dùng · Đang áp dụng mặc định trên web',
    summary:
      'Hai sợi tơ mây mảnh 1.1px (Xanh Tre pha nhạt & Vàng Champagne) đan lượn sóng liên tục trên nền trong suốt. Nhìn xa thanh thoát như một đường viền mảnh hiện đại, nhìn gần thấy hai sợi mây xoắn nhẹ rất tinh tế.',
    rimStyle: {
      height: '6px',
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='6' viewBox='0 0 32 6' fill='none'%3E%3Cpath d='M0 3Q8 0.7 16 3T32 3' stroke='%232D5A43' stroke-opacity='0.26' stroke-width='1.15'/%3E%3Cpath d='M0 3Q8 5.3 16 3T32 3' stroke='%23C69453' stroke-opacity='0.38' stroke-width='1.15'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'repeat-x',
      backgroundSize: '32px 6px',
    },
    stripStyle: {
      width: '22px',
      height: '3px',
      borderRadius: '999px',
      background: 'linear-gradient(90deg, #2D5A43, #D2A266)',
    },
    surfaceTextureStyle: {
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='24' viewBox='0 0 48 24' fill='none'%3E%3Cpath d='M0 12Q12 6 24 12T48 12' stroke='%232D5A43' stroke-opacity='0.055' stroke-width='1'/%3E%3Cpath d='M0 12Q12 18 24 12T48 12' stroke='%23B88648' stroke-opacity='0.07' stroke-width='1'/%3E%3C/svg%3E")`,
      backgroundSize: '48px 24px',
    },
  },
  {
    id: 'B',
    name: 'Mẫu B — Vân Mắt Cáo Dập Chìm (Whispering Hex Lattice)',
    tag: 'Sang trọng kiểu Boutique Resort / Loewe Craft',
    summary:
      'Họa tiết đan mắt cáo lục giác đặc sản Phú Vinh nhưng vẽ bằng nét đơn sắc siêu mảnh (opacity 14%), tạo hiệu ứng như giấy mỹ thuật dập chìm (blind deboss) chứ không tô mảng màu nâu vàng.',
    rimStyle: {
      height: '8px',
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='8' viewBox='0 0 20 8' fill='none'%3E%3Cpath d='M0 4L5 1H15L20 4L15 7H5L0 4Z' stroke='%239C8265' stroke-opacity='0.28' stroke-width='0.9'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'repeat-x',
      backgroundSize: '20px 8px',
    },
    stripStyle: {
      width: '20px',
      height: '6px',
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='6' viewBox='0 0 20 6' fill='none'%3E%3Cpath d='M1 3L4 1H9L12 3L9 5H4L1 3ZM11 3L14 1H19L16 5H14L11 3Z' stroke='%232D5A43' stroke-width='1.1'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'no-repeat',
    },
    surfaceTextureStyle: {
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='16' viewBox='0 0 28 16' fill='none'%3E%3Cpath d='M0 8L7 1H21L28 8L21 15H7L0 8Z' stroke='%238A6E4E' stroke-opacity='0.065' stroke-width='0.9'/%3E%3C/svg%3E")`,
      backgroundSize: '28px 16px',
    },
  },
  {
    id: 'C',
    name: 'Mẫu C — Mũi Khâu Cạp Vành Tối Giản (Nordic / Muji Stitch)',
    tag: 'Tối giản · Sạch & Thoáng mắt kiểu Nhật',
    summary:
      'Đường chỉ khâu thủ công mảnh ngắt nhịp nhẹ nhàng kèm chấm nút nhỏ màu Tre già. Đậm tinh thần Muji / Kinfolk — giữ lại hơi thở đồ làm tay nhưng gần như vô hình để tôn sản phẩm.',
    rimStyle: {
      height: '5px',
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='5' viewBox='0 0 24 5' fill='none'%3E%3Cline x1='2' y1='2.5' x2='15' y2='2.5' stroke='%23B9A68E' stroke-opacity='0.55' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='20' cy='2.5' r='1.1' fill='%232D5A43' fill-opacity='0.4'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'repeat-x',
      backgroundSize: '24px 5px',
    },
    stripStyle: {
      width: '18px',
      height: '3px',
      borderRadius: '999px',
      backgroundColor: '#2D5A43',
    },
    surfaceTextureStyle: {
      backgroundImage: `radial-gradient(#9C8972 0.65px, transparent 0.65px)`,
      backgroundSize: '18px 18px',
      opacity: 0.9,
    },
  },
  {
    id: 'D',
    name: 'Mẫu D — Xương Cá Linen Tone-sur-Tone (Micro Herringbone)',
    tag: 'Ấm áp · Mềm như vải đan mịn',
    summary:
      'Vân đan xương cá chữ V siêu mảnh đồng tông màu nền kem cát (chênh sáng chỉ 6%), tạo cảm giác bề mặt có chất liệu tự nhiên mềm mại trên màn hình độ phân giải cao.',
    rimStyle: {
      height: '6px',
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='6' viewBox='0 0 12 6' fill='none'%3E%3Cpath d='M0 5L6 1L12 5' stroke='%23B89E7C' stroke-opacity='0.36' stroke-width='1.1' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'repeat-x',
      backgroundSize: '12px 6px',
    },
    stripStyle: {
      width: '22px',
      height: '4px',
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='4' viewBox='0 0 12 4' fill='none'%3E%3Cpath d='M1 3.2L4 0.8L7 3.2L10 0.8' stroke='%232D5A43' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'repeat-x',
    },
    surfaceTextureStyle: {
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='12' viewBox='0 0 20 12' fill='none'%3E%3Cpath d='M0 9L10 3L20 9' stroke='%239A8265' stroke-opacity='0.06' stroke-width='1'/%3E%3C/svg%3E")`,
      backgroundSize: '20px 12px',
    },
  },
  {
    id: 'E',
    name: 'Mẫu E — Đường Chân Trời Ánh Nắng (Pure Soft Horizon · Không vân lặp)',
    tag: 'Hiện đại 100% · Chuẩn Apple / Shopify',
    summary:
      'Bỏ hoàn toàn mọi vân lặp: chỉ giữ một đường chuyển sắc 1.5px mượt từ Kem ấm sang Xanh Tre dịu rồi tan dần về hai mép. Cực kỳ sang, sạch tuyệt đối.',
    rimStyle: {
      height: '1.5px',
      background:
        'linear-gradient(90deg, transparent 0%, rgba(210,162,102,0.35) 22%, rgba(45,90,67,0.42) 50%, rgba(210,162,102,0.35) 78%, transparent 100%)',
    },
    stripStyle: {
      width: '24px',
      height: '2.5px',
      borderRadius: '999px',
      background: 'linear-gradient(90deg, #2D5A43, rgba(45,90,67,0.15))',
    },
    surfaceTextureStyle: {
      background: 'linear-gradient(135deg, #FAF8F4 0%, #F3EFE6 100%)',
    },
  },
];

export default function WeaveProposalsPage() {
  const [selectedId, setSelectedId] = useState('A');
  const active = WEAVE_PROPOSALS.find((p) => p.id === selectedId) ?? WEAVE_PROPOSALS[0];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-[1160px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
              <span aria-hidden="true" style={active.stripStyle} />
              Craft Texture & Edge System
            </p>
            <h1 className="mt-2 font-display text-[28px] font-bold text-[var(--text-primary)] sm:text-[34px]">
              5 Mẫu Đường Viền & Vân Nền Tinh Tế Mới
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Thay thế dải nan caro nâu-vàng cũ bằng phong cách mảnh, thoáng, tone-sur-tone hiện đại.
              Bấm chọn từng mẫu để xem trực tiếp trên khung mô phỏng Header & Banner bên dưới!
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-full bg-[var(--brand-bamboo-soft)] px-5 text-sm font-semibold text-[var(--brand-bamboo)] transition-colors hover:bg-[var(--brand-bamboo)] hover:text-white"
          >
            ← Về trang chủ
          </Link>
        </div>

        {/* Live Interactive Header + Hero Surface Preview */}
        <div className="mt-8 overflow-hidden rounded-[26px] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] ring-1 ring-[var(--border)]">
          {/* Simulated Header */}
          <div className="bg-[var(--bg-canvas)]/95 px-6 py-4">
            <div className="flex items-center justify-between">
              <BrandLockup />
              <div className="hidden items-center gap-2 sm:flex">
                <span className="rounded-full bg-[var(--brand-bamboo-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-bamboo)]">
                  Sản phẩm
                </span>
                <span className="px-3 py-1.5 text-xs text-[var(--text-secondary)]">Xưởng nghề</span>
                <span className="px-3 py-1.5 text-xs text-[var(--text-secondary)]">Đặt làm riêng</span>
              </div>
              <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-muted)]">
                Đang thử: {active.name.split('—')[0]}
              </span>
            </div>
          </div>

          {/* THE RIM UNDER HEADER */}
          <div style={active.rimStyle} />

          {/* Simulated Subtle Textured Banner Surface */}
          <div className="p-7 sm:p-10" style={active.surfaceTextureStyle}>
            <div className="max-w-xl rounded-[20px] bg-[var(--bg-surface)]/92 p-6 shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)] backdrop-blur-xs">
              <p className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
                <span aria-hidden="true" style={active.stripStyle} />
                Bộ sưu tập Phú Vinh
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[var(--text-primary)]">
                {active.name}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {active.summary}
              </p>
            </div>
          </div>
        </div>

        {/* 5 Selector Cards */}
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {WEAVE_PROPOSALS.map((item) => {
            const isSelected = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  'flex flex-col rounded-[22px] bg-[var(--bg-surface)] p-5 text-left transition-all',
                  isSelected
                    ? 'shadow-[var(--shadow-md)] ring-2 ring-[var(--brand-bamboo)]'
                    : 'shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)] hover:ring-[var(--border-strong)]',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block rounded-full bg-[var(--brand-bamboo-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--brand-bamboo)]">
                      {item.tag}
                    </span>
                    <h3 className="mt-2 font-display text-lg font-bold text-[var(--text-primary)]">
                      {item.name}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                      isSelected
                        ? 'bg-[var(--brand-bamboo)] text-white'
                        : 'bg-[var(--bg-subtle)] text-transparent',
                    )}
                  >
                    <Check className="h-4 w-4" />
                  </span>
                </div>

                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.summary}
                </p>

                {/* Close-up rim preview bar */}
                <div className="mt-4 w-full rounded-[14px] bg-[var(--bg-canvas)] p-4 ring-1 ring-[var(--border-subtle)]">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Đường viền dưới Header (.nan-rim)
                  </p>
                  <div className="w-full" style={item.rimStyle} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
