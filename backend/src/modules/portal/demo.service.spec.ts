import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { JobsService } from '../jobs/jobs.service';
import { DEMO_SESSION_MS, DemoService } from './demo.service';

const HOUR = 3_600_000;
const later = () => new Date(Date.now() + 48 * HOUR);

function setup(patch: Record<string, unknown> = {}, demoUntil: Date | null = later()) {
  const account = { demoUntil };
  const order: Record<string, unknown> = {
    id: 'o1',
    code: 'MH-2026-0001',
    kind: 'READY',
    state: 'PENDING_CONFIRM',
    paymentState: 'UNPAID',
    depositDue: 0n,
    paymentDueAt: null,
    confirmDueAt: null,
    depositDueAt: null,
    deliveredAt: null,
    shop: { name: 'Xưởng' },
    buyer: { fullName: 'Nguyễn Minh An' },
    paymentAttempts: [],
    ...patch,
  };
  const prisma = {
    account: {
      findUniqueOrThrow: jest.fn(() => Promise.resolve(account)),
      update: jest.fn(({ data }) => Promise.resolve(Object.assign(account, data))),
    },
    order: {
      findUnique: jest.fn(({ where }) => Promise.resolve(where.code === order.code ? order : null)),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    refund: { updateMany: jest.fn(() => Promise.resolve({ count: 1 })) },
  };
  const jobs = { runJob: jest.fn((job: string) => Promise.resolve({ job, status: 'ok' })) };
  const service = new DemoService(
    prisma as unknown as PrismaService,
    jobs as unknown as JobsService,
  );
  service.retryDelayMs = 0;
  return { service, prisma, jobs, order };
}

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string }) => e.code,
  );

describe('DemoService', () => {
  it.each([
    [
      'payment',
      { state: 'PENDING_PAYMENT', paymentDueAt: later() },
      'paymentDueAt',
      'order.cancel-unpaid-online',
    ],
    [
      'confirmation',
      { state: 'PENDING_CONFIRM', confirmDueAt: later() },
      'confirmDueAt',
      'order.expire-unconfirmed',
    ],
    [
      'deposit',
      { kind: 'CUSTOM', state: 'PENDING_PRODUCTION', depositDue: 10n, depositDueAt: later() },
      'depositDueAt',
      'order.expire-deposits',
    ],
  ])(
    'moves only this order past its %s deadline, then runs the job',
    async (_l, patch, field, job) => {
      const { service, prisma, jobs } = setup(patch);
      await service.fastForward(' mh-2026-0001 ', 'admin');
      const [[call]] = prisma.order.updateMany.mock.calls as unknown as [
        [{ where: unknown; data: Record<string, Date> }],
      ];
      expect(call.where).toEqual({ id: 'o1', state: patch.state });
      expect(Object.keys(call.data)).toEqual([field]);
      expect(call.data[field].getTime()).toBeLessThan(Date.now());
      expect(jobs.runJob.mock.calls.map(([j]) => j)).toEqual([job, 'outbox.dispatch']);
    },
  );

  it.each([
    ['READY', 'order.auto-complete'],
    ['CUSTOM', 'quotation.auto-complete'],
  ])('a delivered %s order looks delivered 7 days ago', async (kind, job) => {
    const { service, prisma, jobs } = setup({ kind, state: 'DELIVERED', deliveredAt: new Date() });
    await service.fastForward('MH-2026-0001', 'admin');
    const [[call]] = prisma.order.updateMany.mock.calls as unknown as [
      [{ data: { deliveredAt: Date } }],
    ];
    expect(Date.now() - call.data.deliveredAt.getTime()).toBeGreaterThan(7 * 24 * HOUR);
    expect(jobs.runJob).toHaveBeenCalledWith(job);
  });

  it('a closed order with a waiting refund sends the refund now', async () => {
    const refund = { id: 'r1', state: 'PENDING', nextRetryAt: later(), createdAt: new Date() };
    const { service, prisma, jobs } = setup({
      state: 'CANCELLED',
      paymentAttempts: [{ refunds: [refund] }],
    });
    await service.fastForward('MH-2026-0001', 'admin');
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
    expect(prisma.refund.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { payment: { orderId: 'o1' }, state: 'PENDING' } }),
    );
    expect(jobs.runJob).toHaveBeenCalledWith('order.send-refunds');
  });

  it('asks again while the timer is running the same job', async () => {
    const { service, jobs } = setup({ confirmDueAt: later() });
    jobs.runJob.mockResolvedValueOnce({ job: 'x', status: 'skipped' });
    await service.fastForward('MH-2026-0001', 'admin');
    expect(jobs.runJob).toHaveBeenCalledTimes(3);
  });

  it('refuses an order with nothing to skip, and an unknown code', async () => {
    const { service, jobs } = setup({ state: 'COMPLETED' });
    expect((await service.find('MH-2026-0001', 'admin')).deadline).toBeNull();
    expect(await codeOf(service.fastForward('MH-2026-0001', 'admin'))).toBe('ERR-SYS-09');
    expect(await codeOf(service.find('MH-2026-9999', 'admin'))).toBe('ERR-SYS-06');
    expect(jobs.runJob).not.toHaveBeenCalled();
  });

  it.each([
    ['never turned on', null],
    ['expired', new Date(Date.now() - 1000)],
  ])('does nothing while demo mode is off (%s)', async (_l, demoUntil) => {
    const { service, prisma } = setup({ confirmDueAt: later() }, demoUntil);
    expect(await service.status('admin')).toEqual({ enabled: false, until: null });
    expect(await codeOf(service.find('MH-2026-0001', 'admin'))).toBe('ERR-SYS-09');
    expect(await codeOf(service.fastForward('MH-2026-0001', 'admin'))).toBe('ERR-SYS-09');
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
  });

  it('turns on for 4 hours, and off at once', async () => {
    const { service } = setup({}, null);
    const on = await service.setEnabled('admin', true);
    expect(on.enabled).toBe(true);
    expect(new Date(on.until!).getTime() - Date.now()).toBeGreaterThan(DEMO_SESSION_MS - 5000);
    expect(await service.setEnabled('admin', false)).toEqual({ enabled: false, until: null });
  });
});
