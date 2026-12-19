import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { InvitationsService } from './invitations.service';
import { RfqEvents } from './rfq-events';
import { RfqReadService } from './rfq-read.service';
import { InvitationsController, RfqController } from './rfq.controller';
import { RfqService } from './rfq.service';

describe('UC-18/19/21/23 HTTP contract', () => {
  const id = 'd7e8c145-f147-4a30-9275-8331cab98458';
  const shopId = '009f7056-7887-4aca-9ba2-e2870c6aee4e';
  const users = {
    buyer: { id: 'buyer', accountType: 'BUYER' },
    seller: { id: 'owner', accountType: 'ARTISAN', shopId },
    admin: { id: 'admin', accountType: 'ADMIN' },
  };
  const tx = {
    rfq: { findFirst: jest.fn(), count: jest.fn(), findMany: jest.fn() },
    shop: { findMany: jest.fn() },
    invitation: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    quote: { create: jest.fn() },
  };
  const db = { $transaction: jest.fn((work) => work(tx)), lockRowsByIds: jest.fn() };
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [RfqController, InvitationsController],
      providers: [
        RfqService,
        RfqReadService,
        RfqEvents,
        InvitationsService,
        { provide: PrismaService, useValue: db },
        { provide: AssetsService, useValue: {} },
        { provide: OutboxService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.assign(req, { user: users[req.header('x-test-user') as keyof typeof users] });
      next();
    });
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.listen(0, '127.0.0.1');
    base = (await app.getUrl()) + '/api/v1';
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    tx.rfq.findFirst.mockResolvedValue(null);
    tx.invitation.findFirst.mockResolvedValue(null);
  });

  async function call(path: string, actor: keyof typeof users = 'buyer', body?: unknown) {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'x-test-user': actor, Connection: 'close' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  it('resolves the static eligible-shops route ahead of the dynamic ID and strips account IDs', async () => {
    tx.shop.findMany.mockResolvedValueOnce([{ id: shopId, name: 'Mây', ownerId: 'private' }]);
    await expect(call('/rfqs/eligible-shops')).resolves.toEqual({
      status: 200,
      body: {
        shops: [{ id: shopId, name: 'Mây' }],
        sampleProductSnapshot: null,
        fallbackRequired: false,
      },
    });
    expect(tx.shop.findMany.mock.calls[0][0].where).toMatchObject({
      status: 'ACTIVE',
      acceptsRequests: true,
      ownerId: { not: 'buyer' },
    });
  });

  it('paginates the buyer’s processing requests only, validating tab, code and page', async () => {
    tx.rfq.count.mockResolvedValueOnce(16);
    tx.rfq.findMany.mockResolvedValueOnce([]);
    await expect(call('/rfqs?page=2&tab=PROCESSING&q=YC-2026')).resolves.toMatchObject({
      status: 200,
      body: { items: [], page: 2, limit: 10, total: 16, totalPages: 2 },
    });
    expect(tx.rfq.findMany.mock.calls[0][0]).toMatchObject({
      where: {
        buyerId: 'buyer',
        status: { in: ['SENT', 'RECEIVING_QUOTES'] },
        code: { contains: 'YC-2026' },
      },
      skip: 10,
      take: 10,
    });
    for (const query of ['page=0', 'tab=PENDING', 'q=' + 'a'.repeat(21)]) {
      await expect(call('/rfqs?' + query)).resolves.toMatchObject({
        status: 422,
        body: { code: 'ERR-SYS-07' },
      });
    }
    expect(tx.rfq.findMany).toHaveBeenCalledTimes(1);
  });

  it('keeps an expired RFQ with a pending update in the invited workshop’s QUOTED tab', async () => {
    tx.invitation.findMany.mockResolvedValueOnce([]);
    tx.invitation.count.mockResolvedValueOnce(0);
    await expect(call('/seller/invitations?tab=QUOTED', 'seller')).resolves.toMatchObject({
      status: 200,
    });
    expect(tx.invitation.findMany.mock.calls[0][0].where).toMatchObject({
      shopId,
      AND: [
        {},
        {
          status: 'QUOTED',
          OR: expect.arrayContaining([
            expect.objectContaining({
              rfq: { status: 'EXPIRED' },
              updateRequestStatus: 'PENDING',
              updateDeadline: { gt: expect.any(Date) },
            }),
          ]),
        },
      ],
    });
  });

  it('returns the same opaque 404 for admin, outsider and malformed detail URLs, even through a notification link', async () => {
    for (const [path, actor] of [
      ['/rfqs/' + id, 'buyer'],
      ['/rfqs/' + id, 'admin'],
      ['/rfqs/invalid', 'buyer'],
      ['/seller/invitations/' + id, 'seller'],
      ['/seller/invitations/' + id, 'buyer'],
    ] as const) {
      await expect(call(path, actor)).resolves.toMatchObject({
        status: 404,
        body: { code: 'ERR-UC21-01' },
      });
    }
    expect(tx.rfq.findFirst.mock.calls[0][0].where).toEqual({ id, buyerId: 'buyer' });
    expect(tx.invitation.findFirst.mock.calls[0][0].where).toEqual({
      shopId,
      OR: [{ id }, { rfqId: id }],
    });
  });

  it('surfaces read failures without disclosing the database error', async () => {
    tx.rfq.findFirst.mockRejectedValueOnce(new Error('internal private detail'));
    const result = await call('/rfqs/' + id);
    expect(result).toMatchObject({ status: 500, body: { code: 'ERR-UC21-02' } });
    expect(JSON.stringify(result.body)).not.toContain('internal private detail');
  });

  it('uses domain validation for pickup and prevents a seller from quoting only part of the batch', async () => {
    await expect(
      call('/rfqs', 'buyer', {
        status: 'SENT',
        source: 'DIRECT_SHOP',
        targetShopId: shopId,
        deliveryMethod: 'PICKUP',
        quantity: 0,
        unit: 'chiếc',
        specifications: 'Mây',
      }),
    ).resolves.toMatchObject({
      status: 422,
      body: { code: 'ERR-UC18-01', details: { errors: [expect.stringContaining('quantity')] } },
    });
    await expect(
      call('/seller/invitations/' + id + '/quotes', 'seller', { quantity: 1 }),
    ).resolves.toMatchObject({
      status: 422,
      body: { code: 'ERR-SYS-07' },
    });
    expect(tx.quote.create).not.toHaveBeenCalled();
  });

  it('does not let admins mutate buyer or artisan records', async () => {
    for (const [path, code] of [
      ['/rfqs', 'ERR-UC18-07'],
      ['/rfqs/' + id + '/cancel', 'ERR-UC23-03'],
      ['/seller/invitations/' + id + '/quotes', 'ERR-UC19-05'],
      ['/quotes/' + id + '/request-update', 'ERR-UC20-05'],
    ]) {
      await expect(call(path, 'admin', {})).resolves.toMatchObject({ status: 403, body: { code } });
    }
    expect(db.lockRowsByIds).not.toHaveBeenCalled();
  });
});
