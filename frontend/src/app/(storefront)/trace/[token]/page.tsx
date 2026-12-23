import { QrCode, Store } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { RetryTrace } from '@/components/storefront/trace/retry-trace';
import { TraceView, type PublicTrace } from '@/components/storefront/trace/trace-view';
import { ApiError, apiFetch } from '@/lib/api-client';

export const metadata = { title: 'Nguồn gốc sản phẩm' };

function UnknownLot() {
  return (
    <EmptyState
      icon={<QrCode size={20} />}
      title="Không tìm thấy lô này."
      description="Vui lòng kiểm tra lại mã QR."
      action={
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-[var(--cta-bg)] px-5 font-medium text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
        >
          Về trang chủ
        </Link>
      }
    />
  );
}

export default async function TracePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!token || token === '.' || token === '..' || token.length > 64) return <UnknownLot />;

  let trace: PublicTrace;
  try {
    trace = await apiFetch<PublicTrace>('/trace/' + encodeURIComponent(token), {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'ERR-UC17-01') return <UnknownLot />;
    if (error instanceof ApiError && error.code === 'ERR-UC17-02') {
      return (
        <EmptyState
          icon={<Store size={20} />}
          title="Xưởng đang chuẩn bị."
          description="Thông tin nguồn gốc sẽ hiển thị sau khi xưởng mở gian hàng."
        />
      );
    }
    return <RetryTrace />;
  }

  return trace ? <TraceView trace={trace} /> : <RetryTrace />;
}
