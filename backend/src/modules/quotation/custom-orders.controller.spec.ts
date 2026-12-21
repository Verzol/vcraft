import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { IdempotencyInterceptor } from '../../common/interceptors/idempotency.interceptor';
import { CustomOrdersController } from './custom-orders.controller';
import { CustomOrdersService } from './custom-orders.service';
import { OrderJournalService } from './order-journal.service';

describe('UC-20–24 custom order HTTP contract', () => {
  const id = 'd7e8c145-f147-4a30-9275-8331cab98458';
  const quoteId = '009f7056-7887-4aca-9ba2-e2870c6aee4e';
  const buyer = { id: 'buyer', accountType: 'BUYER' };
  const service = {
    accept: jest.fn().mockResolvedValue({ orderId: id }),
    detail: jest.fn(),
    list: jest.fn().mockResolvedValue({ items: [] }),
    transition: jest.fn().mockResolvedValue({ id }),
  };
  const journal = { read: jest.fn().mockResolvedValue({ lots: [] }) };
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CustomOrdersController],
      providers: [
        { provide: CustomOrdersService, useValue: service },
        { provide: OrderJournalService, useValue: journal },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.assign(req, { user: buyer });
      next();
    });
    app.useGlobalInterceptors(new IdempotencyInterceptor(new Reflector()));
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.listen(0, '127.0.0.1');
    base = (await app.getUrl()) + '/api/v1';
  });

  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => jest.clearAllMocks());

  async function request(path: string, body?: unknown, key?: string) {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        Connection: 'close',
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  it('requires the idempotency header before accepting and passes the validated key to the service', async () => {
    const body = { quoteId, revision: 2 };
    const path = '/rfqs/' + id + '/accept';
    await expect(request(path, body)).resolves.toMatchObject({
      status: 400,
      body: { code: 'ERR-SYS-01' },
    });
    expect(service.accept).not.toHaveBeenCalled();
    await expect(request(path, body, 'vcraft-accept-1')).resolves.toEqual({
      status: 201,
      body: { orderId: id },
    });
    expect(service.accept).toHaveBeenCalledWith(buyer, id, body, 'vcraft-accept-1');
  });

  it('rejects a client-supplied price or invalid revision before touching the RFQ', async () => {
    for (const body of [
      { quoteId, revision: 0 },
      { quoteId, revision: 1, amount: 1 },
    ]) {
      await expect(
        request('/rfqs/' + id + '/accept', body, 'vcraft-accept-1'),
      ).resolves.toMatchObject({ status: 422, body: { code: 'ERR-SYS-07' } });
    }
    expect(service.accept).not.toHaveBeenCalled();
  });

  it('normalizes page numbers and conceals malformed custom order IDs', async () => {
    await expect(request('/custom-orders?role=seller&page=2')).resolves.toMatchObject({
      status: 200,
    });
    expect(service.list).toHaveBeenCalledWith(buyer, { role: 'seller', page: 2 });
    await expect(request('/custom-orders/not-an-id')).resolves.toMatchObject({
      status: 404,
      body: { code: 'ERR-UC21-01' },
    });
    expect(service.detail).not.toHaveBeenCalled();
  });

  it('routes the owner and a valid order UUID to the read-only journal', async () => {
    await expect(request('/custom-orders/' + id + '/lots')).resolves.toEqual({
      status: 200,
      body: { lots: [] },
    });
    expect(journal.read).toHaveBeenCalledWith(buyer, id);
  });

  it('rejects a malformed journal order ID before service access', async () => {
    await expect(request('/custom-orders/not-an-id/lots')).resolves.toMatchObject({
      status: 422,
      body: { code: 'ERR-SYS-07', details: { errors: [expect.stringContaining('id')] } },
    });
    expect(journal.read).not.toHaveBeenCalled();
  });

  it('requires an explicit Boolean for delivery, never coercing a string to true', async () => {
    const path = '/custom-orders/' + id + '/transitions';
    for (const balanceCollected of [undefined, null, 'false', 0]) {
      await expect(request(path, { state: 'DELIVERED', balanceCollected })).resolves.toMatchObject({
        status: 422,
        body: { code: 'ERR-SYS-07' },
      });
    }
    expect(service.transition).not.toHaveBeenCalled();
    await expect(
      request(path, { state: 'DELIVERED', balanceCollected: false }),
    ).resolves.toMatchObject({ status: 200 });
    expect(service.transition).toHaveBeenCalledWith(buyer, id, {
      state: 'DELIVERED',
      balanceCollected: false,
    });
  });
});
