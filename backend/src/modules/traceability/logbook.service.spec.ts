import { LotState } from '@prisma/client';
import { MAX_ASSET_BYTES } from '../assets/asset.constants';
import { LogbookService } from './logbook.service';

const actor = { id: 'artisan', accountType: 'ARTISAN', shopId: 'workshop' } as const;
const lotId = 'lot';
const stepId = 'step';
const first = 'c211d90a-96d5-4d95-9a03-5b54f9cf07b3';
const second = '3a9c3087-3605-40bc-b815-2cc1ca7d908f';
const step = {
  title: 'Đan thân giỏ',
  stepDate: '2025-01-12',
  body: 'Đan hai lớp',
  imageIds: [first],
};
const current = {
  id: stepId,
  title: step.title,
  stepDate: new Date(step.stepDate),
  body: step.body,
};
const note = { body: '  Dùng mây tự nhiên.  ' };

function setup(state: LotState = 'IN_PROGRESS', everCompleted = false) {
  const lot = { id: lotId, state, everCompleted, startDate: new Date('2025-01-10') };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([lot]),
    lotStep: {
      create: jest.fn().mockResolvedValue({ id: stepId }),
      update: jest.fn().mockResolvedValue({ id: stepId }),
      delete: jest.fn().mockResolvedValue({ id: stepId }),
      findFirst: jest.fn().mockResolvedValue(current),
    },
    asset: {
      count: jest.fn().mockResolvedValue(1),
      findMany: jest.fn().mockResolvedValue([{ id: first }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    correction: { create: jest.fn().mockResolvedValue({ id: 'correction' }) },
  };
  const prisma = { $transaction: jest.fn((run) => run(tx)) };
  const service = new LogbookService(prisma as never);
  const writes = [
    () => service.createStep(actor, lotId, step),
    () => service.updateStep(actor, lotId, stepId, { body: 'Mô tả mới' }),
    () => service.deleteStep(actor, lotId, stepId),
    () => service.addCorrection(actor, lotId, note),
  ];
  function expectNoWrites() {
    for (const method of [
      tx.lotStep.create,
      tx.lotStep.update,
      tx.lotStep.delete,
      tx.asset.updateMany,
      tx.correction.create,
    ]) {
      expect(method).not.toHaveBeenCalled();
    }
  }
  return { tx, prisma, service, writes, expectNoWrites };
}

describe('UC-15 logbook', () => {
  it.each([false, true])(
    'adds and edits with the everCompleted flag %s read under the UC-14 lock',
    async (everCompleted) => {
      const { service, tx, prisma } = setup('IN_PROGRESS', everCompleted);
      await expect(
        service.createStep(actor, lotId, { ...step, title: '  Đan thân giỏ  ' }),
      ).resolves.toEqual({ id: stepId });
      expect(tx.lotStep.create).toHaveBeenCalledWith({
        data: {
          lotId,
          title: step.title,
          stepDate: new Date(step.stepDate),
          body: step.body,
          isEdited: everCompleted,
        },
        select: { id: true },
      });
      await service.updateStep(actor, lotId, stepId, { body: '  Mô tả mới  ' });
      expect(tx.lotStep.update).toHaveBeenCalledWith({
        where: { id: stepId, lotId },
        data: { body: 'Mô tả mới', isEdited: everCompleted },
        select: { id: true },
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(2);
      for (const [parts, id, shop] of tx.$queryRaw.mock.calls) {
        expect(parts.join(' ')).toMatch(
          /start_date.*ever_completed[\s\S]*FROM lots WHERE id.*shop_id.*FOR UPDATE/i,
        );
        expect([id, shop]).toEqual([lotId, actor.shopId]);
      }
      expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        tx.asset.findMany.mock.invocationCallOrder[0],
      );
      expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
        tx.lotStep.findFirst.mock.invocationCallOrder[0],
      );
    },
  );

  it.each([
    { title: '  ', body: '', stepDate: '2025-01-09' },
    { title: 'x'.repeat(101), body: 'x'.repeat(1001), stepDate: '2025-02-29' },
    { title: null, body: 23, stepDate: '3000-02-01' },
    { title: 'a\0', body: 'b\0', stepDate: '2025-01-10T00:00:00Z' },
  ])('reports every invalid field and does not write %#', async (bad) => {
    const { service, expectNoWrites } = setup();
    for (const operation of [
      service.createStep(actor, lotId, { ...step, ...bad } as typeof step),
      service.updateStep(actor, lotId, stepId, bad as typeof step),
    ]) {
      await expect(operation).rejects.toMatchObject({
        code: 'ERR-UC15-01',
        status: 422,
        details: { errors: expect.arrayContaining(['title', 'body', 'stepDate']) },
      });
    }
    expectNoWrites();
  });

  it('uses the Vietnam calendar, including the exact start date and today', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2025-01-11T17:00:00Z'));
    try {
      const { service } = setup();
      await service.createStep(actor, lotId, {
        ...step,
        stepDate: '2025-01-10',
        title: 'Ấ'.repeat(100),
        body: 'a'.repeat(1000),
      });
      await service.createStep(actor, lotId, step);
      await expect(
        service.updateStep(actor, lotId, stepId, { stepDate: '2025-01-13' }),
      ).rejects.toMatchObject({ code: 'ERR-UC15-01' });
      await expect(service.updateStep(actor, lotId, stepId, {})).rejects.toMatchObject({
        code: 'ERR-UC15-01',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    [undefined, 'ERR-UC15-02'],
    [[], 'ERR-UC15-02'],
    [[first, first.toUpperCase()], 'ERR-UC15-03'],
    [['bad-id'], 'ERR-UC15-03'],
    [
      Array.from({ length: 11 }, (_, i) => first.slice(0, -2) + String(i).padStart(2, '0')),
      'ERR-UC15-03',
    ],
    ['not-an-array', 'ERR-UC15-03'],
  ] as const)('rejects missing, duplicate or invalid photo ids %#', async (imageIds, code) => {
    const { service, expectNoWrites } = setup();
    await expect(
      service.createStep(actor, lotId, { ...step, imageIds: imageIds as string[] }),
    ).rejects.toMatchObject({ code, status: 422 });
    if (imageIds !== undefined)
      await expect(
        service.updateStep(actor, lotId, stepId, { imageIds: imageIds as string[] }),
      ).rejects.toMatchObject({ code, status: 422 });
    expectNoWrites();
  });

  it('restricts claims to ready images uploaded by this artisan and never accepts partial matches', async () => {
    const { service, tx, expectNoWrites } = setup();
    await expect(
      service.createStep(actor, lotId, { ...step, imageIds: [first, second] }),
    ).rejects.toMatchObject({ code: 'ERR-UC15-03' });
    expect(tx.asset.findMany.mock.calls[0][0].where).toMatchObject({
      id: { in: [first, second] },
      ownerKind: 'LOT_STEP',
      ownerId: null,
      purpose: 'GALLERY',
      uploadedById: actor.id,
      thumbnailKey: { not: null },
      mime: { in: ['image/jpeg', 'image/png', 'image/webp'] },
      size: { gte: 1, lte: MAX_ASSET_BYTES },
    });
    expectNoWrites();
  });

  it('keeps photo order, releases removed photos and claims only available uploads or this step’s photos', async () => {
    const { service, tx } = setup();
    tx.asset.findMany.mockResolvedValue([{ id: second }, { id: first }]);
    await service.updateStep(actor, lotId, stepId, { imageIds: [first, second] });
    const scope = {
      ownerKind: 'LOT_STEP',
      uploadedById: actor.id,
      OR: [{ ownerId: null }, { ownerId: stepId }],
    };
    expect(tx.asset.findMany.mock.calls[0][0].where).toMatchObject(scope);
    for (const [position, id] of [first, second].entries()) {
      expect(tx.asset.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ ...scope, id }),
        data: { ownerId: stepId, position },
      });
    }
    expect(tx.asset.updateMany).toHaveBeenCalledWith({
      where: { ownerKind: 'LOT_STEP', ownerId: stepId, id: { notIn: [first, second] } },
      data: { ownerId: null },
    });
  });

  it('aborts the same transaction if another lot claimed a photo in the meantime', async () => {
    const { service, tx, prisma } = setup();
    tx.asset.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.createStep(actor, lotId, step)).rejects.toMatchObject({
      code: 'ERR-UC15-03',
    });
    expect(tx.asset.updateMany.mock.calls[0][0].where).toMatchObject({ id: first, ownerId: null });
    await expect(prisma.$transaction.mock.results[0].value).rejects.toMatchObject({
      code: 'ERR-UC15-03',
    });
  });

  it.each(['COMPLETED', 'SHIPPED'] as const)(
    'blocks all three step writes on %s',
    async (state) => {
      const { writes, expectNoWrites } = setup(state, true);
      for (const write of writes.slice(0, 3)) {
        await expect(write()).rejects.toMatchObject({
          code: state === 'COMPLETED' ? 'ERR-UC15-04' : 'ERR-UC15-08',
          status: 409,
        });
      }
      expectNoWrites();
    },
  );

  it('rejects a missing owned lot on all writes and scopes the step lookup to that lot', async () => {
    const { writes, tx, expectNoWrites } = setup();
    tx.$queryRaw.mockResolvedValue([]);
    for (const write of writes)
      await expect(write()).rejects.toMatchObject({ code: 'ERR-UC15-06', status: 403 });
    tx.$queryRaw.mockResolvedValue([{ state: 'IN_PROGRESS', id: lotId }]);
    tx.lotStep.findFirst.mockResolvedValue(null);
    for (const write of writes.slice(1, 3))
      await expect(write()).rejects.toMatchObject({ code: 'ERR-UC15-06', status: 403 });
    expect(tx.lotStep.findFirst.mock.calls[0][0].where).toEqual({ id: stepId, lotId });
    expectNoWrites();
  });

  it('detaches only that step’s photos and deletes only its own row under the lot lock', async () => {
    const { service, tx, prisma } = setup();
    await service.deleteStep(actor, lotId, stepId);
    expect(tx.asset.updateMany).toHaveBeenCalledWith({
      where: { ownerKind: 'LOT_STEP', ownerId: stepId },
      data: { ownerId: null },
    });
    expect(tx.lotStep.delete.mock.calls[0][0].where).toEqual({ id: stepId, lotId });
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.lotStep.delete.mock.invocationCallOrder[0],
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it.each(['IN_PROGRESS', 'COMPLETED'] as const)(
    'no correction before shipping: %s',
    async (state) => {
      const { writes, expectNoWrites } = setup(state);
      await expect(writes[3]()).rejects.toMatchObject({ code: 'ERR-UC15-07', status: 409 });
      expectNoWrites();
    },
  );

  it('appends only a trimmed, timestamped-by-DB correction at lot level', async () => {
    const { service, tx } = setup('SHIPPED', true);
    for (const body of ['', '  ', 'x'.repeat(1001), 'a\0']) {
      await expect(service.addCorrection(actor, lotId, { body })).rejects.toMatchObject({
        code: 'ERR-UC15-01',
        details: { errors: ['body'] },
      });
    }
    await service.addCorrection(actor, lotId, note);
    expect(tx.correction.create).toHaveBeenCalledTimes(1);
    expect(tx.correction.create).toHaveBeenCalledWith({
      data: { lotId, body: note.body.trim() },
      select: { id: true },
    });
    expect(tx.lotStep.update).not.toHaveBeenCalled();
    expect(tx.asset.updateMany).not.toHaveBeenCalled();
    expect(tx.$queryRaw.mock.invocationCallOrder.at(-1)).toBeLessThan(
      tx.correction.create.mock.invocationCallOrder[0],
    );
  });

  it('returns a safe save error after transaction failure', async () => {
    const { service, tx } = setup();
    tx.lotStep.create.mockRejectedValue(new Error('unavailable'));
    await expect(service.createStep(actor, lotId, step)).rejects.toMatchObject({
      code: 'ERR-UC15-05',
      status: 500,
    });
    expect(tx.asset.updateMany).not.toHaveBeenCalled();
  });
});
