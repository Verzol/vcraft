import { ConfigService } from '@nestjs/config';
import { LotState, Prisma } from '@prisma/client';
import QRCode from 'qrcode';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { LotsService } from './lots.service';

// Real PNG encoding via QRCode.toDataURL can exceed Jest's 5s default under heavy CPU load.
const QR_ENCODE_TIMEOUT_MS = 20_000;

const shopId = 'f62f1f95-74ab-4f78-83c0-f70a32f00791';
const id = 'c6016c08-a3b1-4d23-9570-8dc7606974d0';
const categoryId = 'f653a80f-db5a-4560-bbdd-33d87bff49c1';
const productId = '7da79797-a3a8-4bea-adac-395a36bc899d';
const orderId = '56fc4bcc-cc9f-451e-bc04-898a841b99b5';
const fields = { name: 'Lô giỏ mây', startDate: '2026-01-31', quantity: 200 };
const row = {
  ...fields,
  id,
  shopId,
  productId,
  orderId: null,
  categoryId,
  code: 'LO-2026-0012',
  qrToken: 'stable-token',
  shop: { status: 'ACTIVE' },
  startDate: new Date(fields.startDate),
  state: LotState.IN_PROGRESS,
  everCompleted: false,
  reopenedAt: null,
  listOnProduct: true,
  category: { id: categoryId, name: 'Giỏ và làn' },
  steps: [],
  corrections: [],
};

function setup() {
  const tx = {
    $queryRaw: jest
      .fn()
      .mockResolvedValue([{ id, categoryId, state: row.state, productId, orderId: null }]),
    lot: {
      create: jest.fn().mockImplementation(({ data }) => ({ ...row, ...data })),
      update: jest.fn().mockImplementation(({ data }) => ({ ...row, ...data })),
      findFirst: jest.fn().mockResolvedValue(row),
      count: jest.fn().mockResolvedValue(1),
      findMany: jest.fn().mockResolvedValue([row]),
    },
    product: { findMany: jest.fn().mockResolvedValue([]) },
    order: { findMany: jest.fn().mockResolvedValue([]) },
    asset: { findMany: jest.fn().mockResolvedValue([]) },
    lotStep: {
      findFirst: jest.fn().mockResolvedValue({ id, stepDate: new Date(fields.startDate) }),
    },
  };
  const prisma = { ...tx, $transaction: jest.fn((run) => run(tx)) };
  const service = new LotsService(
    prisma as unknown as PrismaService,
    new ConfigService({ PUBLIC_WEB_URL: 'https://vcraft.example/' }),
    {
      getPublicUrl: (key: string) => 'https://assets.example/' + key,
    } as import('../../infrastructure/storage/storage.interface').IStorageService,
  );
  return { tx, service, prisma };
}

describe('UC-14 lots', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    { name: '  ' },
    { name: 'x'.repeat(151) },
    { description: 'x'.repeat(1001) },
    { quantity: 1.5 },
    { quantity: 0 },
    { quantity: 2147483648 },
    { startDate: '2026-02-29' },
    { startDate: '3000-01-01' },
    { startDate: '2026-01-31T12:00:00Z' },
    { productId: undefined },
    { orderId },
    { categoryId },
  ])('rejects invalid create metadata or mixed sources %#', async (override) => {
    const { service, tx } = setup();
    await expect(
      service.create(shopId, { ...fields, productId, ...override }),
    ).rejects.toMatchObject({ code: 'ERR-UC14-01' });
    expect(tx.lot.create).not.toHaveBeenCalled();
  });

  it('requires a category for a custom order', async () => {
    const { service, tx } = setup();
    await expect(service.create(shopId, { ...fields, orderId })).rejects.toMatchObject({
      code: 'ERR-UC14-01',
    });
    expect(tx.lot.create).not.toHaveBeenCalled();
  });

  it.each(['COMPLETED', 'SHIPPED'] as const)('refuses metadata changes on %s', async (state) => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValueOnce([{ ...row, state }]);
    await expect(service.update(shopId, id, { name: 'Khác' })).rejects.toMatchObject({
      code: state === 'SHIPPED' ? 'ERR-UC14-05' : 'ERR-UC14-04',
      status: 409,
    });
    expect(tx.lot.update).not.toHaveBeenCalled();
  });

  it('locks before edit and never changes source, token or code', async () => {
    const { service, tx } = setup();
    await service.update(shopId, id, { name: '  Lô mới ', quantity: 12, listOnProduct: false });
    expect(tx.$queryRaw.mock.calls[0][0].join(' ')).toMatch(/FOR UPDATE/i);
    expect(tx.$queryRaw.mock.calls[0]).toEqual(expect.arrayContaining([shopId, id]));
    expect(tx.lot.update.mock.calls[0][0].data).toEqual({
      name: 'Lô mới',
      quantity: 12,
      listOnProduct: false,
    });
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.lot.update.mock.invocationCallOrder[0],
    );
  });

  it('cannot complete without any steps', async () => {
    const { service, tx } = setup();
    tx.lotStep.findFirst.mockResolvedValueOnce(null);
    await expect(service.transition(shopId, id, 'COMPLETED')).rejects.toMatchObject({
      code: 'ERR-UC14-03',
    });
    expect(tx.lot.update).not.toHaveBeenCalled();
  });

  it.each([
    ['IN_PROGRESS', 'COMPLETED', { state: 'COMPLETED', everCompleted: true }],
    ['COMPLETED', 'IN_PROGRESS', { state: 'IN_PROGRESS', reopenedAt: expect.any(Date) }],
    ['COMPLETED', 'SHIPPED', { state: 'SHIPPED' }],
  ] as const)(
    'locks the lot and allows %s to %s even after an order moves on',
    async (state, next, data) => {
      const { service, tx } = setup();
      tx.$queryRaw.mockResolvedValueOnce([{ ...row, state, productId: null, orderId }]);
      await service.transition(shopId, id, next);
      expect(tx.$queryRaw.mock.calls[0][0].join(' ')).toMatch(/FOR UPDATE/i);
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
      expect(tx.lot.update.mock.calls[0][0].data).toEqual(data);
    },
  );

  it.each([
    ['IN_PROGRESS', 'SHIPPED'],
    ['IN_PROGRESS', 'IN_PROGRESS'],
    ['COMPLETED', 'COMPLETED'],
    ['SHIPPED', 'IN_PROGRESS'],
    ['SHIPPED', 'COMPLETED'],
  ] as const)('rejects %s to %s', async (state, next) => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValueOnce([{ ...row, state }]);
    await expect(service.transition(shopId, id, next)).rejects.toMatchObject({
      code: state === 'SHIPPED' ? 'ERR-UC14-05' : expect.any(String),
    });
    expect(tx.lot.update).not.toHaveBeenCalled();
  });

  it('rejects access outside the current shop for read, edit and state actions', async () => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValue([]);
    tx.lot.findFirst.mockResolvedValue(null);
    const denied = { code: 'ERR-UC14-07', status: 403 };
    await expect(service.detail(shopId, id)).rejects.toMatchObject(denied);
    expect(tx.lot.findFirst.mock.calls[0][0].where).toEqual({ id, shopId });
    await expect(service.update(shopId, id, { quantity: 2 })).rejects.toMatchObject(denied);
    await expect(service.transition(shopId, id, 'COMPLETED')).rejects.toMatchObject(denied);
    expect(tx.lot.update).not.toHaveBeenCalled();
  });

  it('scopes pagination by shop, source and state and stabilises ties', async () => {
    const { service, tx, prisma } = setup();
    const page = await service.list(shopId, {
      page: 2,
      limit: 10,
      productId,
      state: 'IN_PROGRESS',
    });
    expect(tx.lot.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId, productId, state: 'IN_PROGRESS' },
        skip: 10,
        take: 10,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
    expect(tx.lot.count).toHaveBeenCalledWith({
      where: { shopId, productId, state: 'IN_PROGRESS' },
    });
    expect(page).toMatchObject({ page: 2, limit: 10, total: 1, totalPages: 1 });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  });

  it('lists every own product and only eligible custom orders without buyer data', async () => {
    const { service, tx } = setup();
    await service.list(shopId, { includeSources: 'true', source: 'CUSTOM_ORDER' });
    expect(tx.product.findMany.mock.calls[0][0].where).toEqual({ shopId });
    expect(tx.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shopId, kind: 'CUSTOM', state: 'IN_PRODUCTION' },
        select: { id: true, code: true },
      }),
    );
    expect(tx.lot.findMany.mock.calls[0][0].where).toEqual({ shopId, orderId: { not: null } });
  });

  it('does not load source choices unless requested and rejects conflicting filters', async () => {
    const { service, tx } = setup();
    await expect(service.list(shopId, { source: 'PRODUCT' })).resolves.not.toHaveProperty(
      'sources',
    );
    expect(tx.product.findMany).not.toHaveBeenCalled();
    expect(tx.order.findMany).not.toHaveBeenCalled();
    await expect(service.list(shopId, { orderId, productId })).rejects.toMatchObject({
      code: 'ERR-UC14-01',
    });
  });

  it('rejects a missing product category under the shared lock before inserting a lot', async () => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValueOnce([{ categoryId: null }]);
    await expect(service.create(shopId, { ...fields, productId })).rejects.toMatchObject({
      code: 'ERR-UC14-09',
      status: 422,
      message:
        'Sản phẩm chưa có phân loại. Vui lòng bổ sung phân loại cho sản phẩm trước khi tạo lô, hoặc liên hệ BQL nếu chưa có phân loại nào để chọn.',
    });
    expect(tx.$queryRaw.mock.calls[0][0].join(' ')).toContain('FOR SHARE');
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.lot.create).not.toHaveBeenCalled();
  });

  it(
    'uses the newly assigned category on retry for the same draft',
    async () => {
      const { service, tx } = setup();
      const draft = { ...fields, productId };
      tx.$queryRaw
        .mockResolvedValueOnce([{ categoryId: null }])
        .mockResolvedValueOnce([{ categoryId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ last: 0n }]);
      await expect(service.create(shopId, draft)).rejects.toMatchObject({ code: 'ERR-UC14-09' });
      const result = await service.create(shopId, draft);
      expect(tx.lot.create).toHaveBeenCalledTimes(1);
      expect(tx.lot.create.mock.calls[0][0].data).toMatchObject({ productId, categoryId });
      expect(result).toMatchObject({ productId, categoryId });
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it(
    'inherits a hidden product category without requiring a published category',
    async () => {
      const { service, tx } = setup();
      tx.$queryRaw
        .mockResolvedValueOnce([{ categoryId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ last: 0n }]);
      await service.create(shopId, { ...fields, productId });
      for (const [parts] of tx.$queryRaw.mock.calls) {
        expect(parts.join(' ')).not.toMatch(/\bcategories\b|\bPUBLISHED\b/i);
      }
      expect(tx.lot.create.mock.calls[0][0].data).toMatchObject({ productId, categoryId });
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it(
    'creates a classified draft with one persistent token and a real PNG of its URL',
    async () => {
      const { service, tx } = setup();
      const encode = jest.spyOn(QRCode, 'toDataURL');
      tx.$queryRaw
        .mockResolvedValueOnce([{ categoryId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ last: 9999n }]);
      const result = await service.create(shopId, { productId, ...fields });
      const [parts, product, shop] = tx.$queryRaw.mock.calls[0];
      expect(parts.join(' ')).toMatch(/FROM products.*\s+WHERE id=.*shop_id=.*FOR SHARE/);
      expect(parts.join(' ')).not.toContain('visibility');
      expect([product, shop]).toEqual([productId, shopId]);
      expect(tx.$queryRaw.mock.calls[1][0].join(' ')).toContain('pg_advisory_xact_lock');
      expect(tx.lot.create.mock.calls[0][0].data).toMatchObject({
        shopId,
        productId,
        categoryId,
        state: 'IN_PROGRESS',
        quantity: 200,
        code: expect.stringMatching(/^LO-\d{4}-10000$/),
      });
      expect(result.qrToken).toMatch(/^[0-9a-f]{48}$/);
      expect(result.qrUrl).toBe('https://vcraft.example/trace/' + result.qrToken);
      expect(encode).toHaveBeenCalledWith(
        result.qrUrl,
        expect.objectContaining({ type: 'image/png' }),
      );
      expect(result.qrDataUrl).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
      expect(result.startDate).toBe(fields.startDate);
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it('rejects a product from another shop and an ineligible custom order', async () => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValue([]);
    await expect(service.create(shopId, { ...fields, productId })).rejects.toMatchObject({
      code: 'ERR-UC14-02',
    });
    await expect(service.create(shopId, { ...fields, orderId, categoryId })).rejects.toMatchObject({
      code: 'ERR-UC14-02',
    });
    const [parts, order, shop] = tx.$queryRaw.mock.calls[1];
    expect(parts.join(' ')).toContain("kind='CUSTOM' AND state='IN_PRODUCTION' FOR SHARE");
    expect([order, shop]).toEqual([orderId, shopId]);
    expect(tx.lot.create).not.toHaveBeenCalled();
  });

  it(
    'allows several lots per eligible order, using distinct codes and tokens',
    async () => {
      const { service, tx } = setup();
      async function create(last: bigint) {
        tx.$queryRaw
          .mockResolvedValueOnce([{ id: orderId }])
          .mockResolvedValueOnce([{ id: categoryId }])
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([{ last }]);
        return service.create(shopId, { ...fields, orderId, categoryId });
      }
      const first = await create(0n);
      const second = await create(1n);
      expect(first.code).toMatch(/-0001$/);
      expect(second.code).toMatch(/-0002$/);
      expect(first.qrToken).not.toBe(second.qrToken);
      expect(tx.lot.create.mock.calls[1][0].data).toMatchObject({ orderId, categoryId });
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it('rejects a hidden or removed category on an order, but allows retaining its original category', async () => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValueOnce([{ id: orderId }]).mockResolvedValueOnce([]);
    await expect(service.create(shopId, { ...fields, orderId, categoryId })).rejects.toMatchObject({
      code: 'ERR-UC14-08',
    });
    expect(tx.$queryRaw.mock.calls[1][0].join(' ')).toContain("status = 'PUBLISHED' FOR SHARE");
    tx.$queryRaw.mockResolvedValueOnce([{ ...row, productId: null, orderId }]);
    await service.update(shopId, id, { name: 'Tên mới', categoryId });
    expect(tx.lot.update.mock.calls[0][0].data).toEqual({ name: 'Tên mới' });
    tx.$queryRaw
      .mockResolvedValueOnce([{ ...row, productId: null, orderId }])
      .mockResolvedValueOnce([{ id: shopId }]);
    await service.update(shopId, id, { categoryId: shopId });
    expect(tx.lot.update.mock.calls[1][0].data).toEqual({ categoryId: shopId });
  });

  it('prevents category overrides on product lots, invalid dates and empty updates', async () => {
    const { service, tx } = setup();
    for (const change of [{ categoryId }, {}, { quantity: -1 }, { startDate: '2026-02-01' }]) {
      await expect(service.update(shopId, id, change)).rejects.toMatchObject({
        code: 'ERR-UC14-01',
      });
    }
    expect(tx.lot.update).not.toHaveBeenCalled();
  });

  it(
    'commits before encoding, keeps the saved lot on QR failure and retries by reading only',
    async () => {
      const { service, tx, prisma } = setup();
      let committed = false;
      prisma.$transaction.mockImplementationOnce(async (run) => {
        const saved = await run(tx);
        committed = true;
        return saved;
      });
      tx.$queryRaw
        .mockResolvedValueOnce([{ categoryId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ last: 0n }]);
      let wasCommitted = false;
      jest.spyOn(QRCode, 'toDataURL').mockImplementationOnce(() => {
        wasCommitted = committed;
        throw new Error('encoding failed');
      });
      await expect(service.create(shopId, { ...fields, productId })).rejects.toMatchObject({
        code: 'ERR-UC14-06',
        status: 500,
        details: { lot: { id, qrUrl: expect.stringContaining('/trace/'), qrDataUrl: null } },
      });
      expect(wasCommitted).toBe(true);
      const { qrToken } = tx.lot.create.mock.calls[0][0].data;
      tx.lot.findFirst.mockResolvedValueOnce({ ...row, qrToken });
      const result = await service.detail(shopId, id);
      expect(result.qrUrl).toBe('https://vcraft.example/trace/' + qrToken);
      expect(result.qrDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(tx.lot.create).toHaveBeenCalledTimes(1);
      expect(tx.lot.update).not.toHaveBeenCalled();
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it(
    'loads step images for the permitted lot only and retains its category and corrections',
    async () => {
      const { service, tx } = setup();
      const steps = [
        { id, stepDate: row.startDate, title: 'Đan đáy', body: 'Tạo khung', isEdited: true },
      ];
      const corrections = [{ id, stepId: id, body: 'Đính chính' }];
      tx.lot.findFirst.mockResolvedValueOnce({ ...row, steps, corrections });
      tx.asset.findMany.mockResolvedValueOnce([
        { id: 'image-1', ownerId: id, objectKey: 'pic', thumbnailKey: 'thumb' },
      ]);
      const result = await service.detail(shopId, id);
      expect(tx.asset.findMany.mock.calls[0][0].where).toEqual({
        ownerKind: 'LOT_STEP',
        ownerId: { in: [id] },
      });
      expect(tx.lot.findFirst.mock.calls[0][0].select.steps.orderBy).toEqual([
        { stepDate: 'asc' },
        { createdAt: 'asc' },
        { id: 'asc' },
      ]);
      expect(result.steps[0]).toMatchObject({
        isEdited: true,
        images: [
          {
            id: 'image-1',
            url: 'https://assets.example/pic',
            thumbnailUrl: 'https://assets.example/thumb',
          },
        ],
      });
      expect(tx.lot.findFirst.mock.calls[0][0].select.corrections.orderBy).toEqual([
        { createdAt: 'asc' },
        { id: 'asc' },
      ]);
      expect(tx.asset.findMany.mock.calls[0][0].orderBy).toEqual([
        { position: 'asc' },
        { id: 'asc' },
      ]);
      expect(tx.asset.findMany.mock.calls[0][0].select.id).toBe(true);
      expect(result.corrections).toEqual(corrections);
      expect(result.category).toEqual(row.category);
    },
    QR_ENCODE_TIMEOUT_MS,
  );
});

describe('UC-16 lot QR', () => {
  afterEach(() => jest.restoreAllMocks());

  const lot = {
    ...row,
    state: LotState.COMPLETED,
    shop: { name: 'Mây tre Phú Vinh', status: 'ACTIVE' },
    product: { name: 'Giỏ mây đan tay' },
    order: null,
  };

  it(
    'TC-16.1: shares the UC-14 preview and downloads the same PNG for a completed lot',
    async () => {
      const { service, tx } = setup();
      tx.lot.findFirst.mockResolvedValue(lot);
      const preview = await service.detail(shopId, id);
      expect(preview).toMatchObject({ canExport: true, shopStatus: 'ACTIVE' });
      const result = await service.qr(shopId, id, { action: 'download' });
      expect(result).toEqual({
        code: lot.code,
        state: 'COMPLETED',
        quantity: 200,
        shopName: lot.shop.name,
        shopStatus: 'ACTIVE',
        productName: lot.product.name,
        orderCode: null,
        canExport: true,
        qrUrl: 'https://vcraft.example/trace/stable-token',
        qrDataUrl: preview.qrDataUrl,
      });
      expect(result.qrDataUrl).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it(
    'TC-16.2/10: still previews a reopened lot but rechecks state on both exports',
    async () => {
      const { service, tx } = setup();
      tx.lot.findFirst.mockResolvedValueOnce(lot).mockResolvedValue({
        ...lot,
        state: 'IN_PROGRESS',
        everCompleted: true,
      });
      const before = await service.qr(shopId, id, {});
      expect(before.canExport).toBe(true);
      await expect(service.qr(shopId, id, { action: 'view' })).resolves.toMatchObject({
        canExport: false,
        qrUrl: before.qrUrl,
        qrDataUrl: before.qrDataUrl,
      });
      const encode = jest.spyOn(QRCode, 'toDataURL');
      const denied = { code: 'ERR-UC16-01', status: 409 };
      await expect(service.qr(shopId, id, { action: 'download' })).rejects.toMatchObject(denied);
      await expect(service.qr(shopId, id, { action: 'print', count: '1' })).rejects.toMatchObject(
        denied,
      );
      expect(encode).not.toHaveBeenCalled();
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it.each(
    [undefined, '', '0', '1500', '-2', '1.5', '1e2', '0x10', ' 1', ['1', '2']].map((count) => ({
      count,
    })),
  )('TC-16.3: rejects invalid print count %j before encoding', async ({ count }) => {
    const { service, tx } = setup();
    tx.lot.findFirst.mockResolvedValue(lot);
    const encode = jest.spyOn(QRCode, 'toDataURL');
    await expect(service.qr(shopId, id, { action: 'print', count })).rejects.toMatchObject({
      status: 422,
      code: 'ERR-UC16-02',
      details: { errors: ['count'] },
    });
    expect(encode).not.toHaveBeenCalled();
  });

  it('does not let a count on a view request bypass print validation', async () => {
    const { service, tx } = setup();
    tx.lot.findFirst.mockResolvedValue(lot);
    await expect(service.qr(shopId, id, { count: '1' })).rejects.toMatchObject({
      status: 422,
      code: 'ERR-UC16-02',
    });
  });

  it(
    'TC-16.4: maps failed encoding to a retryable error and keeps the saved URL',
    async () => {
      const { service, tx } = setup();
      tx.lot.findFirst.mockResolvedValue(lot);
      jest.spyOn(QRCode, 'toDataURL').mockImplementationOnce(() => {
        throw new Error('encoding failed');
      });
      await expect(service.qr(shopId, id, { action: 'download' })).rejects.toMatchObject({
        status: 500,
        code: 'ERR-UC16-03',
      });
      await expect(service.qr(shopId, id, { action: 'download' })).resolves.toMatchObject({
        qrUrl: 'https://vcraft.example/trace/stable-token',
      });
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it(
    'TC-16.5/11: exposes PREPARING, keeps the lot quantity, and allows smaller print runs',
    async () => {
      const { service, tx } = setup();
      tx.lot.findFirst.mockResolvedValue({
        ...lot,
        shop: { ...lot.shop, status: 'PREPARING' },
        quantity: 1500,
      });
      await expect(service.detail(shopId, id)).resolves.toMatchObject({
        shopStatus: 'PREPARING',
        canExport: true,
        quantity: 1500,
      });
      await expect(service.qr(shopId, id, { action: 'download' })).resolves.toMatchObject({
        shopStatus: 'PREPARING',
        canExport: true,
      });
      await expect(
        service.qr(shopId, id, { action: 'print', count: '500' }),
      ).resolves.toMatchObject({
        quantity: 1500,
        count: 500,
      });
    },
    QR_ENCODE_TIMEOUT_MS,
  );

  it.each(['view', 'download', 'print'] as const)(
    'TC-16.6/12: scopes %s to the session shop before encoding',
    async (action) => {
      const { service, tx } = setup();
      tx.lot.findFirst.mockResolvedValue(null);
      const encode = jest.spyOn(QRCode, 'toDataURL');
      await expect(
        service.qr(shopId, id, { action, count: action === 'print' ? '1' : undefined }),
      ).rejects.toMatchObject({
        status: 403,
        code: 'ERR-UC16-04',
      });
      expect(tx.lot.findFirst.mock.calls[0][0].where).toEqual({ id, shopId });
      expect(encode).not.toHaveBeenCalled();
    },
  );

  it(
    'TC-16.7/8/9: reprints the same URL at both limits with order code and no buyer data',
    async () => {
      const { service, tx } = setup();
      tx.lot.findFirst.mockResolvedValue({
        ...lot,
        state: 'SHIPPED',
        product: null,
        order: { code: 'DH-2026-0014', buyerId: 'private' },
      });
      const encode = jest.spyOn(QRCode, 'toDataURL');
      const first = await service.qr(shopId, id, { action: 'print', count: '1' });
      const last = await service.qr(shopId, id, { action: 'print', count: '1000' });
      expect(first).toMatchObject({
        count: 1,
        code: lot.code,
        productName: null,
        orderCode: 'DH-2026-0014',
        shopName: lot.shop.name,
        canExport: true,
        state: 'SHIPPED',
      });
      expect(last).toEqual({ ...first, count: 1000 });
      expect(encode).toHaveBeenCalledTimes(2);
      expect(encode.mock.calls.map(([url]) => url)).toEqual([first.qrUrl, first.qrUrl]);
      expect(tx.lot.findFirst.mock.calls[0][0].select.order).toEqual({ select: { code: true } });
      expect(JSON.stringify(first)).not.toContain('private');
      expect(tx.lot.update).not.toHaveBeenCalled();
    },
    QR_ENCODE_TIMEOUT_MS,
  );
});
