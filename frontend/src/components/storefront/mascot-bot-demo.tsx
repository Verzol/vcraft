'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, MapPin, QrCode, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { cn } from '@/lib/cn';

export interface MascotOption {
  id: string;
  name: string;
  botName: string;
  greeting: string;
  file: string;
}

export const MASCOT_OPTIONS: MascotOption[] = [
  {
    id: '09',
    name: 'Cú Mây Nghệ Nhân',
    botName: 'Cú Mây Phú Vinh',
    greeting: 'Chào anh! Em là Cú Mây — trợ lý làng nghề Phú Vinh. Anh muốn tìm đèn mây, đặt đan riêng hay kiểm tra mã QR ạ?',
    file: '/brand/proposals/logo-9-owl-weaver.svg',
  },
  {
    id: '12',
    name: 'Bé Giỏ Mây (Na Nan Bot)',
    botName: 'Bé Na Nan',
    greeting: 'Xin chào! Mình là Bé Na Nan — chiếc giỏ mây biết nói từ xưởng Phú Vinh. Bấm chọn thông tin bạn cần xem ngay nhé!',
    file: '/brand/proposals/logo-12-basket-bot.svg',
  },
  {
    id: '10',
    name: 'Gấu Măng Nón Mây',
    botName: 'Gấu Măng Tre',
    greeting: 'Chào bạn ghé làng! Gấu Măng gợi ý nhanh các mẫu khay trà, đèn mây đang sẵn hàng tại xưởng hôm nay nhé!',
    file: '/brand/proposals/logo-10-bamboo-panda.svg',
  },
  {
    id: '11',
    name: 'Sẻ Đan Tổ',
    botName: 'Sẻ Nghệ Nhân',
    greeting: 'Chíp chíp! Sẻ Đan Tổ dẫn bạn đi xem 30+ hộ xưởng Phú Vinh đang mở cửa đón khách và nhận đặt mẫu riêng!',
    file: '/brand/proposals/logo-11-weaver-bird.svg',
  },
];

const QUICK_ACTIONS = [
  {
    icon: Sparkles,
    title: 'Gợi ý đèn & giỏ mây bán chạy',
    sub: 'Lọc sẵn mẫu đánh giá 4.9★ giao ngay',
    href: '/products',
  },
  {
    icon: QrCode,
    title: 'Tra cứu mã QR nguồn gốc lô đan',
    sub: 'Xem ảnh chẻ nan, hun khói từng công đoạn',
    href: '/trace',
  },
  {
    icon: MapPin,
    title: 'Xưởng nào đang mở cửa đón khách?',
    sub: 'Xem bản đồ làng Phú Vinh trực tiếp',
    href: '/map',
  },
];

export function MascotBotDemo({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const active = MASCOT_OPTIONS.find((m) => m.id === selectedId) ?? MASCOT_OPTIONS[0];

  return (
    <>
      {/* Selector strip in page */}
      <div className="mt-6 rounded-[24px] bg-[var(--brand-bamboo-soft)]/70 p-5 ring-1 ring-[var(--brand-bamboo)]/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--brand-bamboo)]">
              Demo Tương Tác Trực Tiếp (Góc phải màn hình)
            </p>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Chọn thử 1 trong 4 linh vật bên dưới để đổi hình dáng <strong>Con Bot Trợ Lý</strong> ở góc dưới bên phải và bấm thử vào nó:
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {MASCOT_OPTIONS.map((m) => {
              const isSelected = m.id === active.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelect(m.id);
                    setOpen(true);
                  }}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
                    isSelected
                      ? 'bg-[var(--brand-bamboo)] text-white shadow-[var(--shadow-cta)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]',
                  )}
                >
                  <img src={m.file} alt="" width={20} height={20} className="h-5 w-5" />
                  Mẫu {m.id}: {m.botName}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating Mascot Bot Widget at bottom-right */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
        <AnimatePresence>
          {open && (
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className="mb-3 w-[330px] overflow-hidden rounded-[24px] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] ring-1 ring-[var(--border)] sm:w-[356px]"
            >
              {/* Warm header with mascot */}
              <div className="flex items-center justify-between bg-[var(--brand-bamboo)] px-4 py-3.5 text-[#fffdf8]">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 p-1 shadow-xs">
                    <img src={active.file} alt={active.botName} width={38} height={38} className="h-9 w-9" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display text-sm font-bold">{active.botName}</h3>
                      <span className="h-2 w-2 rounded-full bg-[#7be495]" title="Đang trực tuyến" />
                    </div>
                    <p className="text-[11.5px] opacity-85">Trợ lý Làng nghề Phú Vinh</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Thu gọn trợ lý"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Greeting bubble */}
              <div className="p-4">
                <div className="rounded-[18px] rounded-tl-[6px] bg-[var(--bg-subtle)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--text-primary)]">
                  {active.greeting}
                </div>

                {/* Quick interactive info cards */}
                <div className="mt-3 space-y-2">
                  {QUICK_ACTIONS.map((act) => {
                    const Icon = act.icon;
                    return (
                      <Link
                        key={act.title}
                        href={act.href}
                        className="group flex items-center gap-3 rounded-[14px] bg-[var(--bg-warm-tint)] p-2.5 ring-1 ring-[var(--border-subtle)] transition-all hover:bg-[var(--brand-bamboo-soft)]/60 hover:ring-[var(--brand-bamboo)]/30"
                      >
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-bamboo-soft)] text-[var(--brand-bamboo)]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-bamboo)]">
                            {act.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--text-muted)]">{act.sub}</p>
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

        {/* Clickable Mascot Launcher Button */}
        <div className="flex items-center gap-2.5">
          {!open && (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              onClick={() => setOpen(true)}
              className="rounded-full bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)] transition-colors hover:text-[var(--brand-bamboo)]"
            >
              Hỏi {active.botName} 👋
            </motion.button>
          )}

          <motion.button
            type="button"
            onClick={() => setOpen((v) => !v)}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.95 }}
            aria-label={`Mở trợ lý ${active.botName}`}
            className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-md)] ring-2 ring-[var(--brand-bamboo)]/25"
          >
            <img src={active.file} alt={active.botName} width={52} height={52} className="h-13 w-13" />
            <span className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-[#2eb85c] ring-2 ring-white" />
          </motion.button>
        </div>
      </div>
    </>
  );
}
