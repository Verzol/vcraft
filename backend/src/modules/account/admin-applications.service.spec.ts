import { AccountType, AdminStatus, ApplicationStatus, PermissionGroup } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { slugify } from '../../common/utils/slug';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { AdminApplicationsService } from './admin-applications.service';

const moderator: AuthenticatedUser = {
  id: 'mod-1',
  email: 'moderator@vcraft.vn',
  fullName: 'Kiểm Duyệt',
  accountType: AccountType.ADMIN,
  adminStatus: AdminStatus.ACTIVE,
  adminGrants: [PermissionGroup.MODERATION_CATALOG],
  shopId: null,
  sellerApplicationStatus: null,
  sessionId: 's-1',
};

const pending = (over: Record<string, unknown> = {}) => ({
  id: 'app-1',
  accountId: 'buyer-1',
  revision: 2,
  status: ApplicationStatus.PENDING,
  shopName: 'Xưởng Mây Tre Đức Thành',
  proposedAddress: 'Thôn Phú Vinh',
  privatePhone: '0912345678',
  startedYear: 1990,
  intro: 'Ba đời làm mây tre.',
  decisionReason: null,
  reviewerId: null,
  createdAt: new Date(),
  submittedAt: new Date(),
  decidedAt: null,
  ...over,
});

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(BusinessException);
  await promise.catch((err: BusinessException) => expect(err.code).toBe(code));
}

describe('slugify', () => {
  it('drops Vietnamese marks and đ', () => {
    expect(slugify('Xưởng Mây Tre Đức Thành!')).toBe('xuong-may-tre-duc-thanh');
    expect(slugify('  --  ')).toBe('');
  });
});

describe('AdminApplicationsService (UC-02)', () => {
  let service: AdminApplicationsService;
  let db: Record<string, Record<string, jest.Mock>> & { $transaction: jest.Mock };
  let outbox: { emit: jest.Mock };
  let assets: { toView: jest.Mock; copyToOwner: jest.Mock };

  beforeEach(() => {
    db = {
      application: {
        findUnique: jest.fn().mockResolvedValue(pending()),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      applicationEvent: { create: jest.fn() },
      account: { update: jest.fn() },
      shop: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'shop-1' }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      asset: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(),
    } as never;
    db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
    outbox = { emit: jest.fn() };
    assets = { toView: jest.fn((a) => ({ id: a.id })), copyToOwner: jest.fn() };
    service = new AdminApplicationsService(
      db as unknown as PrismaService,
      outbox as unknown as OutboxService,
      assets as unknown as AssetsService,
    );
    // detail() after the decision reads the row again with includes.
    db.application.findUnique.mockImplementation(({ include }) =>
      Promise.resolve(
        include ? { ...pending(), account: {}, reviewer: null, events: [] } : pending(),
      ),
    );
  });

  it('TC-2.1: approve grants seller, creates a PREPARING shop prefilled from the application, notifies NT-UC02-01', async () => {
    db.asset.findMany.mockImplementation(({ where }) =>
      Promise.resolve(where.purpose === 'GALLERY' ? [{ id: 'ph-1', position: 0 }] : []),
    );

    await service.decide('app-1', moderator, { decision: 'APPROVE' });

    expect(db.application.updateMany).toHaveBeenCalledWith({
      where: { id: 'app-1', status: ApplicationStatus.PENDING },
      data: expect.objectContaining({
        status: ApplicationStatus.APPROVED,
        reviewerId: 'mod-1',
        decisionReason: null,
      }),
    });
    expect(db.account.update).toHaveBeenCalledWith({
      where: { id: 'buyer-1' },
      data: { accountType: AccountType.ARTISAN },
    });
    expect(db.shop.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ownerId: 'buyer-1',
        applicationId: 'app-1',
        name: 'Xưởng Mây Tre Đức Thành',
        slug: 'xuong-may-tre-duc-thanh',
        address: 'Thôn Phú Vinh',
        startedYear: 1990,
        story: 'Ba đời làm mây tre.',
        status: 'PREPARING',
      }),
    });
    expect(db.applicationEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'APPROVED',
        revision: 2,
        actorId: 'mod-1',
        reason: null,
      }),
    });
    const event = outbox.emit.mock.calls[0][1];
    expect(event.operationKey).toBe('application:app-1:decision:2');
    expect(event.recipients).toEqual([
      expect.objectContaining({ userId: 'buyer-1', template: 'NT-UC02-01', area: 'BUYER' }),
    ]);
    expect(assets.copyToOwner).toHaveBeenCalledWith(
      { id: 'ph-1', position: 0 },
      { ownerKind: 'SHOP', ownerId: 'shop-1', purpose: 'GALLERY', position: 0 },
    );
  });

  it('BR-4: a taken slug gets a numeric suffix', async () => {
    db.shop.findUnique
      .mockResolvedValueOnce({ id: 'other' })
      .mockResolvedValueOnce({ id: 'other-2' })
      .mockResolvedValueOnce(null);
    await service.decide('app-1', moderator, { decision: 'APPROVE' });
    expect(db.shop.create.mock.calls[0][0].data.slug).toBe('xuong-may-tre-duc-thanh-3');
  });

  it('TC-2.2: request revision stores the trimmed reason and notifies NT-UC02-02 without granting seller', async () => {
    await service.decide('app-1', moderator, {
      decision: 'REQUEST_REVISION',
      reason: '  Ảnh giấy xác nhận bị mờ.  ',
    });
    expect(db.application.updateMany.mock.calls[0][0].data).toMatchObject({
      status: ApplicationStatus.NEEDS_REVISION,
      decisionReason: 'Ảnh giấy xác nhận bị mờ.',
    });
    expect(db.account.update).not.toHaveBeenCalled();
    expect(db.shop.create).not.toHaveBeenCalled();
    expect(outbox.emit.mock.calls[0][1].recipients[0]).toMatchObject({
      template: 'NT-UC02-02',
      body: 'Hồ sơ của xưởng Xưởng Mây Tre Đức Thành cần chỉnh sửa: Ảnh giấy xác nhận bị mờ.',
    });
  });

  it('TC-2.3: reject hard keeps the buyer and notifies NT-UC02-03', async () => {
    await service.decide('app-1', moderator, {
      decision: 'REJECT',
      reason: 'Không phải hộ trong làng.',
    });
    expect(db.application.updateMany.mock.calls[0][0].data.status).toBe(ApplicationStatus.REJECTED);
    expect(db.account.update).not.toHaveBeenCalled();
    expect(outbox.emit.mock.calls[0][1].recipients[0].template).toBe('NT-UC02-03');
  });

  it('TC-2.4: missing, short or over-long reason is ERR-UC02-01 and nothing changes', async () => {
    for (const reason of [undefined, '   ', 'Quá ngắn', 'x'.repeat(501)]) {
      await expectCode(
        service.decide('app-1', moderator, { decision: 'REJECT', reason }),
        'ERR-UC02-01',
      );
    }
    expect(db.application.updateMany).not.toHaveBeenCalled();
  });

  it('TC-2.5: a decision on an application already handled is ERR-UC02-02 (first decision wins)', async () => {
    db.application.updateMany.mockResolvedValue({ count: 0 });
    await expectCode(service.decide('app-1', moderator, { decision: 'APPROVE' }), 'ERR-UC02-02');
    expect(db.shop.create).not.toHaveBeenCalled();
    expect(outbox.emit).not.toHaveBeenCalled();
  });

  it('a missing or draft application is 404', async () => {
    db.application.findUnique.mockResolvedValue(pending({ status: ApplicationStatus.DRAFT }));
    await expectCode(service.decide('app-1', moderator, { decision: 'APPROVE' }), 'ERR-SYS-06');
    db.application.findUnique.mockResolvedValue(null);
    await expectCode(service.detail('app-1'), 'ERR-SYS-06');
  });

  it('a failed photo copy does not undo the approval', async () => {
    db.asset.findMany.mockImplementation(({ where }) =>
      Promise.resolve(where.purpose === 'GALLERY' ? [{ id: 'ph-1', position: 0 }] : []),
    );
    assets.copyToOwner.mockRejectedValue(new Error('storage down'));
    await expect(
      service.decide('app-1', moderator, { decision: 'APPROVE' }),
    ).resolves.toBeDefined();
  });
});
