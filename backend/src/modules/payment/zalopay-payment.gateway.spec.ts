import { ConfigService } from '@nestjs/config';
import { hmac, vnDatePrefix, ZaloPayPaymentGateway } from './zalopay-payment.gateway';

const env: Record<string, string> = {
  ZALOPAY_APP_ID: '2553',
  ZALOPAY_KEY1: 'test-key-1',
  ZALOPAY_KEY2: 'test-key-2',
  ZALOPAY_ENDPOINT: 'https://zp.test/v2',
  PUBLIC_WEB_URL: 'http://localhost:3000',
};
const config = {
  get: (k: string, d?: unknown) => env[k] ?? d,
  getOrThrow: (k: string) => env[k],
} as unknown as ConfigService;

function setup(responses: unknown[], extra: Record<string, string> = {}) {
  const calls: { url: string; body: Record<string, string> }[] = [];
  const fetchMock = jest.fn((url: string, init: { body: URLSearchParams }) => {
    calls.push({ url, body: Object.fromEntries(init.body) });
    return Promise.resolve({ ok: true, json: () => Promise.resolve(responses.shift()) });
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  const cfg = { ...config, get: (k: string, d?: unknown) => extra[k] ?? env[k] ?? d };
  return { gateway: new ZaloPayPaymentGateway(cfg as unknown as ConfigService), calls };
}

const refundInput = {
  idempotencyKey: 'pay-1:cancel',
  paymentReference: 'r1',
  amount: 450000n,
  reason: 'Hủy đơn',
};

describe('ZaloPayPaymentGateway (UC-31 BR-6)', () => {
  it('vnDatePrefix uses Vietnam time', () => {
    expect(vnDatePrefix(new Date('2026-12-11T17:30:00Z'))).toBe('261212');
    expect(vnDatePrefix(new Date('2026-12-11T16:59:00Z'))).toBe('261211');
  });

  it('create signs app_id|app_trans_id|app_user|amount|app_time|embed_data|item with key1', async () => {
    const { gateway, calls } = setup([
      { return_code: 1, order_url: 'https://sb.zalopay/pay', zp_trans_token: 't' },
    ]);
    const res = await gateway.createPayment({
      reference: '2612122026001001',
      amount: 450000n,
      description: 'vCraft - Thanh toán đơn hàng MH-2026-0001',
      returnUrl: '/checkout/result/o1',
      expiresAt: new Date(Date.now() + 15 * 60000),
    });
    expect(res.payUrl).toBe('https://sb.zalopay/pay');
    const b = calls[0].body;
    expect(calls[0].url).toBe('https://zp.test/v2/create');
    expect(b.app_trans_id).toBe('2612122026001001');
    expect(b.amount).toBe('450000');
    expect(JSON.parse(b.embed_data)).toEqual({
      redirecturl: 'http://localhost:3000/checkout/result/o1',
    });
    expect(b.expire_duration_seconds).toBeUndefined();
    const input = [
      b.app_id,
      b.app_trans_id,
      b.app_user,
      b.amount,
      b.app_time,
      b.embed_data,
      b.item,
    ].join('|');
    expect(b.mac).toBe(hmac('test-key-1', input));
  });

  it('create failure throws so the order shows ERR-UC31-06', async () => {
    const { gateway } = setup([{ return_code: 2, sub_return_code: -401, return_message: 'bad' }]);
    await expect(
      gateway.createPayment({
        reference: 'r',
        amount: 1n,
        description: 'd',
        returnUrl: '/',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('ZaloPay create failed');
  });

  it('callback is accepted only with a key2 MAC over data', async () => {
    const { gateway } = setup([]);
    const data = JSON.stringify({
      app_trans_id: '2612122026001001',
      amount: 450000,
      zp_trans_id: 99,
    });
    const ok = await gateway.parseWebhook({ data, mac: hmac('test-key-2', data), type: 1 });
    expect(ok).toMatchObject({
      reference: '2612122026001001',
      status: 'SUCCEEDED',
      amount: 450000n,
      providerRef: '99',
    });
    expect(ok!.acknowledgement).toEqual({ return_code: 1, return_message: 'success' });
    expect(await gateway.parseWebhook({ data, mac: hmac('test-key-1', data) })).toBeNull();
    expect(await gateway.parseWebhook({ data: 'x', mac: 'y' })).toBeNull();
    expect(gateway.webhookRejection).toEqual({ return_code: -1, return_message: 'mac not equal' });
  });

  it.each([
    [{ return_code: 1 }, 'SUCCEEDED'],
    [{ return_code: 3, is_processing: true }, 'PENDING'],
    [{ return_code: 2, sub_return_code: -329 }, 'FAILED'],
    [{ return_code: 2, sub_return_code: -322 }, 'EXPIRED'],
    [{ return_code: 2, sub_return_code: -54, is_processing: true }, 'EXPIRED'],
    [{ return_code: 2, is_processing: true }, 'PENDING'],
  ])('query %p maps to %s; MAC is app_id|app_trans_id|key1', async (response, status) => {
    const { gateway, calls } = setup([response]);
    expect(await gateway.queryStatus('2612122026001001')).toBe(status);
    expect(calls[0].body.mac).toBe(hmac('test-key-1', '2553|2612122026001001|test-key-1'));
  });

  it('refund looks up zp_trans_id, then signs app_id|zp_trans_id|amount|description|timestamp', async () => {
    const { gateway, calls } = setup([
      { return_code: 1, zp_trans_id: 777 },
      { return_code: 1, refund_id: 5 },
      { return_code: 1 },
    ]);
    const res = await gateway.refund({
      idempotencyKey: 'pay-1:cancel',
      paymentReference: 'r1',
      amount: 450000n,
      reason: 'Hủy đơn',
    });
    expect(res.state).toBe('SUCCEEDED');
    const b = calls[1].body;
    expect(b.m_refund_id).toMatch(/^\d{6}_2553_\d+$/);
    expect(b.mac).toBe(
      hmac('test-key-1', [b.app_id, b.zp_trans_id, b.amount, b.description, b.timestamp].join('|')),
    );
    expect(b.zp_trans_id).toBe('777');
  });

  it.each([
    [{ return_code: 1 }, 'SUCCEEDED'],
    [{ return_code: 3 }, 'PENDING'],
    [{ return_code: 2 }, 'FAILED'],
    [{ return_code: -1 }, 'PENDING'],
  ])('an accepted refund takes its result from query_refund: %p is %s', async (looked, state) => {
    const { gateway, calls } = setup([
      { return_code: 1, zp_trans_id: 777 },
      { return_code: 1 },
      looked,
    ]);
    const res = await gateway.refund(refundInput);
    expect(res.state).toBe(state);
    expect(calls[2].url).toBe('https://zp.test/v2/query_refund');
    expect(res.providerRef).toBe(calls[1].body.m_refund_id);
  });

  it('ZALOPAY_REFUND_MODE=mock simulates the refund of a paid transaction without calling /refund', async () => {
    const { gateway, calls } = setup([{ return_code: 1, zp_trans_id: 777 }], {
      ZALOPAY_REFUND_MODE: 'mock',
    });
    const res = await gateway.refund(refundInput);
    expect(res.state).toBe('SUCCEEDED');
    expect(res.providerRef).toMatch(/^MOCK-REFUND-\d+$/);
    expect(calls.map((c) => c.url)).toEqual(['https://zp.test/v2/query']);
  });

  it('ZALOPAY_REFUND_MODE=mock still refuses a payment ZaloPay never received', async () => {
    const { gateway } = setup([{ return_code: 2 }], { ZALOPAY_REFUND_MODE: 'mock' });
    expect(await gateway.refund(refundInput)).toMatchObject({ state: 'FAILED', permanent: true });
  });

  it('refund of a payment ZaloPay reports as failed stops for good (UC-33 BR-11)', async () => {
    const { gateway } = setup([{ return_code: 2 }]);
    const res = await gateway.refund({
      idempotencyKey: 'pay-1:cancel',
      paymentReference: 'r1',
      amount: 450000n,
      reason: 'Hủy đơn',
    });
    expect(res).toMatchObject({ state: 'FAILED', permanent: true });
  });

  it.each([
    [1, 'SUCCEEDED'],
    [3, 'PENDING'],
    [2, 'FAILED'],
  ])(
    'query_refund return_code %p maps to %s; MAC is app_id|m_refund_id|timestamp',
    async (rc, state) => {
      const { gateway, calls } = setup([{ return_code: rc }]);
      expect(await gateway.queryRefund('261216_2553_123')).toBe(state);
      const b = calls[0].body;
      expect(calls[0].url).toBe('https://zp.test/v2/query_refund');
      expect(b.mac).toBe(hmac('test-key-1', `2553|261216_2553_123|${b.timestamp}`));
    },
  );

  it('a /refund call that times out is kept as PENDING with its m_refund_id', async () => {
    const { gateway } = setup([{ return_code: 1, zp_trans_id: 777 }]);
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockImplementationOnce(fetchMock.getMockImplementation()!);
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error('timeout')));
    const res = await gateway.refund({
      idempotencyKey: 'pay-1:cancel',
      paymentReference: 'r1',
      amount: 450000n,
      reason: 'Hủy đơn',
    });
    expect(res.state).toBe('PENDING');
    expect(res.providerRef).toMatch(/^\d{6}_2553_\d+$/);
  });

  it('query_refund errors other than a failed refund throw, so nothing is resent', async () => {
    const { gateway } = setup([{ return_code: -1, return_message: 'mac invalid' }]);
    await expect(gateway.queryRefund('261216_2553_123')).rejects.toThrow('query_refund error -1');
  });
});
