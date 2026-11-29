'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, HelpCircle, MapPin, QrCode, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { WeaveMark } from '@/components/brand/brand-mark';

const FAQ_CHIPS = [
  {
    id: 'care',
    question: 'Bảo quản đồ mây tre thế nào?',
    answer:
      'Để đồ mây tre ở nơi khô thoáng, tránh nắng gắt và nước đọng. Lau bằng khăn ẩm vắt kỹ rồi để khô tự nhiên; mùa nồm nên kê cao, cách tường.',
  },
  {
    id: 'custom',
    question: 'Đặt làm kích thước riêng mất bao lâu?',
    answer:
      'Bạn gửi kích thước và ảnh mẫu ở mục "Đặt làm riêng". Các xưởng trong làng sẽ gửi báo giá kèm thời gian làm để bạn so sánh rồi chọn.',
  },
  {
    id: 'ship',
    question: 'Phí vận chuyển & thanh toán?',
    answer:
      'Phí giao do từng xưởng đặt và hiện ở bước thanh toán; nhiều xưởng cho nhận tại xưởng. Bạn trả tiền khi nhận hàng (COD) hoặc qua ZaloPay.',
  },
];

const SHORTCUTS = [
  {
    icon: Sparkles,
    title: 'Xem mẫu bán chạy sẵn có',
    sub: 'Đèn mây, khay trà, giỏ đan giao ngay',
    href: '/products',
  },
  {
    icon: QrCode,
    title: 'Tra cứu mã QR nguồn gốc lô',
    sub: 'Xem ngày chẻ nan, hun khói từng chiếc',
    href: '/trace',
  },
  {
    icon: MapPin,
    title: 'Xưởng đang mở cửa đón khách',
    sub: 'Bản đồ làng nghề Phú Vinh trực tiếp',
    href: '/map',
  },
];

export function StorefrontMascotBot() {
  const [open, setOpen] = useState(false);
  const [activeFaqId, setActiveFaqId] = useState<string | null>(null);

  const activeFaq = FAQ_CHIPS.find((f) => f.id === activeFaqId);

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="mb-3 w-[332px] overflow-hidden rounded-[24px] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] ring-1 ring-[var(--border)] sm:w-[364px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-[var(--brand-bamboo)] px-4 py-3.5 text-[var(--cta-fg)]">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--cta-fg)] p-0.5 shadow-xs">
                  <WeaveMark size={38} />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-sm font-bold">Gấu Măng Phú Vinh</h3>
                    <span className="h-2 w-2 rounded-full bg-[#7be495]" title="Đang trực tuyến" />
                  </div>
                  <p className="text-[11.5px] opacity-85">Trợ lý tư vấn đồ mây tre đan</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng trợ lý Gấu Măng"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="max-h-[70vh] overflow-y-auto p-4">
              <div className="rounded-[18px] rounded-tl-[6px] bg-[var(--bg-subtle)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--text-primary)]">
                {activeFaq ? (
                  <>
                    <p className="font-semibold text-[var(--brand-bamboo)]">{activeFaq.question}</p>
                    <p className="mt-1 text-[var(--text-secondary)]">{activeFaq.answer}</p>
                  </>
                ) : (
                  'Chào bạn ghé làng Phú Vinh! Mình là Gấu Măng — bấm chọn câu hỏi nhanh bên dưới hoặc khám phá các xưởng đan nhé!'
                )}
              </div>

              {/* Instant Q&A pills */}
              <div className="mt-3">
                <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  <HelpCircle className="h-3 w-3" />
                  Hỏi nhanh Gấu Măng
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {FAQ_CHIPS.map((faq) => {
                    const selected = activeFaqId === faq.id;
                    return (
                      <button
                        key={faq.id}
                        type="button"
                        onClick={() => setActiveFaqId(selected ? null : faq.id)}
                        className={
                          selected
                            ? 'rounded-full bg-[var(--brand-bamboo)] px-3 py-1.5 text-left text-xs font-medium text-white transition-colors'
                            : 'rounded-full bg-[var(--bg-warm-tint)] px-3 py-1.5 text-left text-xs font-medium text-[var(--text-secondary)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--brand-bamboo-soft)] hover:text-[var(--brand-bamboo)]'
                        }
                      >
                        {faq.question}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Navigation shortcuts */}
              <div className="mt-3.5 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                {SHORTCUTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="group flex items-center gap-3 rounded-[14px] bg-[var(--bg-warm-tint)] p-2.5 ring-1 ring-[var(--border-subtle)] transition-all hover:bg-[var(--brand-bamboo-soft)]/60 hover:ring-[var(--brand-bamboo)]/30"
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-bamboo-soft)] text-[var(--brand-bamboo)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-bamboo)]">
                          {item.title}
                        </p>
                        <p className="truncate text-[11.5px] text-[var(--text-muted)]">{item.sub}</p>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--brand-bamboo)]" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Panda Mascot Button */}
      <div className="group flex items-center gap-2.5">
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="hidden rounded-full bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] transition-all hover:text-[var(--brand-bamboo)] sm:inline-flex"
          >
            Hỏi Gấu Măng
          </button>
        )}

        <motion.button
          type="button"
          onClick={() => setOpen((v) => !v)}
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          whileHover={{ scale: 1.08, rotate: -4 }}
          whileTap={{ scale: 0.95 }}
          aria-label="Mở trợ lý Gấu Măng Phú Vinh"
          className="relative flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-md)] ring-2 ring-[var(--brand-bamboo)]/25"
        >
          <WeaveMark size={52} />
          <span className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-[#2eb85c] ring-2 ring-white" />
        </motion.button>
      </div>
    </div>
  );
}
