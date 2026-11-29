import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { AppProviders } from '@/components/providers/app-providers';
import './globals.css';

// Unified typeface across the whole site: clean Vietnamese diacritics and generous x-height.
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'vCraft — Mây tre đan Phú Vinh',
    template: '%s · vCraft Phú Vinh',
  },
  description:
    'Mua đồ mây tre đan trực tiếp từ các xưởng ở làng Phú Vinh, đặt làm theo mẫu riêng và xem lại từng công đoạn qua mã QR.',
};

export const viewport: Viewport = {
  themeColor: '#f8f6f2',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="vi"
      data-arc-density="comfortable"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
