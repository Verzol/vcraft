import { INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AdminApplicationsController } from '../../modules/account/admin-applications.controller';
import {
  AdminCertificatesController,
  AdminShopChangesController,
} from '../../modules/account/admin-moderation.controller';
import { CartController } from '../../modules/order/cart.controller';
import { CartService } from '../../modules/order/cart.service';
import { AdminAccountsController } from '../../modules/portal/admin-accounts.controller';
import { AdminCategoriesController } from '../../modules/showcase/categories.controller';
import { GlobalHttpExceptionFilter } from '../filters/http-exception.filter';

describe('UUID route parameters', () => {
  let app: INestApplication;
  let url: string;
  const detail = jest.fn();
  const setQuantity = jest.fn();
  const remove = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        AdminApplicationsController,
        AdminShopChangesController,
        AdminCertificatesController,
        AdminAccountsController,
        AdminCategoriesController,
        CartController,
      ],
      providers: [{ provide: CartService, useValue: { setQuantity, remove } }],
    })
      .useMocker(() => ({ detail }))
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });

  beforeEach(() => {
    detail.mockReset();
    setQuantity.mockClear();
    remove.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['GET', 'applications/bad'],
    ['POST', 'applications/bad/decisions'],
    ['GET', 'shop-changes/bad'],
    ['POST', 'shop-changes/bad/decisions'],
    ['POST', 'certificates/bad/verify'],
    ['PATCH', 'admins/bad'],
    ['POST', 'admins/bad/lock'],
    ['POST', 'admins/bad/reset-password'],
    ['PATCH', 'categories/bad'],
  ])('%s /admin/%s reports a malformed id', async (method, path) => {
    const response = await fetch(`${url}/admin/${path}`, { method });
    const body = await response.json();
    expect(response.status).toBe(422);
    expect(body).toMatchObject({
      code: 'ERR-SYS-07',
      details: { errors: [expect.stringMatching(/^id /)] },
    });
  });

  it.each(['d42dcbf0-6a0e-4936-a20b-1e1a56a7806g', 'd42dcbf06a0e4936a20b1e1a56a7806e'])(
    'rejects malformed application ID %s before calling the service',
    async (id) => {
      detail.mockClear();
      const response = await fetch(`${url}/admin/applications/${id}`);
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({
        code: 'ERR-SYS-07',
        details: { errors: [expect.stringMatching(/^id /)] },
      });
      expect(detail).not.toHaveBeenCalled();
    },
  );

  it('passes a valid UUID unchanged to the service and preserves its 404', async () => {
    const id = 'd42dcbf0-6a0e-4936-a20b-1e1a56a7806e';
    detail.mockRejectedValueOnce(new NotFoundException());
    const response = await fetch(`${url}/admin/applications/${id}`);
    expect(detail).toHaveBeenCalledWith(id);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'ERR-SYS-06' });
  });

  it('returns application details for a valid UUID v4', async () => {
    const id = 'd42dcbf0-6a0e-4936-a20b-1e1a56a7806e';
    const application = { id };
    detail.mockResolvedValueOnce(application);

    const response = await fetch(`${url}/admin/applications/${id}`);

    expect(detail).toHaveBeenCalledTimes(1);
    expect(detail).toHaveBeenCalledWith(id);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(application);
  });

  it('returns 404 for PUT /cart/items/:productId with a malformed UUID', async () => {
    const response = await fetch(`${url}/cart/items/bad`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: 2 }),
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'ERR-SYS-06' });
    expect(setQuantity).not.toHaveBeenCalled();
  });

  it('preserves the explicit 404 for malformed cart product IDs', async () => {
    const response = await fetch(`${url}/cart/items/bad`, { method: 'DELETE' });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'ERR-SYS-06' });
    expect(remove).not.toHaveBeenCalled();
  });
});
