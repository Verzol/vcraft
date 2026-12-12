'use client';

import { notFound, useSearchParams } from 'next/navigation';
import { Suspense, useState, useSyncExternalStore } from 'react';
import { apiFetch } from '@/lib/api-client';
import { formatVnd } from '@/lib/catalog-data';

/**
 * DEVELOPMENT ONLY: stands in for the gateway page while PAYMENT_DRIVER=mock (UC-31 Alt-02).
 * Sends the signed mock webhook, then returns to the shop like ZaloPay would. In production builds this is a 404.
 */
export default function MockPayPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <Suspense>
      <MockPay />
    </Suspense>
  );
}

function MockPay() {
  const params = useSearchParams();
  const reference = params.get('reference') ?? '';
  const amount = params.get('amount') ?? '0';
  const back = params.get('return') ?? '/';
  const [busy, setBusy] = useState(false);
  // Buttons stay disabled until hydrated, so an early click is never lost.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const off = busy || !hydrated;

  const finish = async (status: 'SUCCEEDED' | 'FAILED' | null) => {
    setBusy(true);
    if (status) {
      await apiFetch('/payments/webhooks/mock', {
        method: 'POST',
        headers: { 'x-mock-signature': 'vcraft-dev' },
        body: { reference, status, amount },
      }).catch(() => undefined);
    }
    window.location.assign(back.startsWith('/') ? back : '/');
  };

  const button =
    'h-11 w-full cursor-pointer rounded-lg px-4 text-[14.5px] font-medium disabled:cursor-wait disabled:opacity-60';
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#eef3fb] p-6">
      <div className="w-full max-w-[400px] rounded-2xl bg-white p-6 shadow-lg">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#0068ff]">
          Cổng thanh toán giả lập
        </p>
        <h1 className="mt-1 text-[22px] font-bold text-slate-900">{formatVnd(Number(amount))}</h1>
        <p className="mt-1 text-[13.5px] text-slate-500">Giao dịch {reference}</p>
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            disabled={off}
            onClick={() => void finish('SUCCEEDED')}
            className={`${button} bg-[#0068ff] text-white hover:bg-[#0057d6]`}
          >
            Thanh toán thành công
          </button>
          <button
            type="button"
            disabled={off}
            onClick={() => void finish('FAILED')}
            className={`${button} bg-slate-100 text-slate-800 hover:bg-slate-200`}
          >
            Thanh toán thất bại / Hủy tại cổng
          </button>
          <button
            type="button"
            disabled={off}
            onClick={() => void finish(null)}
            className={`${button} text-slate-600 hover:bg-slate-50`}
          >
            Đóng trang, chưa có kết quả
          </button>
        </div>
        <p className="mt-5 text-[12px] leading-relaxed text-slate-400">
          Chỉ có ở môi trường dev (PAYMENT_DRIVER=mock). Không có tiền thật.
        </p>
      </div>
    </main>
  );
}
