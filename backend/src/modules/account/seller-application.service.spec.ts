import { AccountType, ApplicationStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { SellerApplicationService } from './seller-application.service';

const buyer: AuthenticatedUser = {
  id: 'acc-1',
  email: 'buyer@vcraft.vn',
  fullName: 'Nguyễn Văn Vinh',
  accountType: AccountType.BUYER,
  adminStatus: null,
  adminGrants: [],
  shopId: null,
  sellerApplicationStatus: null,
  sessionId: 'ses-1',
};

const PROOF_ID = '11111111-1111-4111-8111-111111111111';
const PHOTO_ID = '22222222-2222-4222-8222-222222222222';

const validForm = {
  shopName: ' Xưởng mây tre Bình An ',
  proposedAddress: 'Thôn Phú Vinh, Chương Mỹ, Hà Nội',
  privatePhone: '0912345678',
  startedYear: 1985,
  intro: 'Ba đời làm mây tre.',
  proofAssetIds: [PROOF_ID],
  photoAssetIds: [PHOTO_ID],
};

const row = (over: Record<string, unknown> = {}) => ({
  id: 'app-1',
  accountId: 'acc-1',
  revision: 1,
  status: ApplicationStatus.DRAFT,
  shopName: null,
  proposedAddress: null,
  privatePhone: null,
  startedYear: null,
  intro: null,
  decisionReason: null,
  reviewerId: null,
  createdAt: new Date(),
  submittedAt: null,
  decidedAt: null,
  ...over,
});

const image = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  ownerKind: 'APPLICATION',
  ownerId: null,
  uploadedById: 'acc-1',
  mime: 'image/jpeg',
  purpose: 'PROOF',
  ...over,
});

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(BusinessException);
  await promise.catch((err: BusinessException) => expect(err.code).toBe(code));
}

describe('SellerApplicationService (UC-01)', () => {
  let service: SellerApplicationService;
  let db: {
    application: Record<string, jest.Mock>;
    asset: Record<string, jest.Mock>;
    account: Record<string, jest.Mock>;
    applicationEvent: Record<string, jest.Mock>;
    $transaction: jest.Mock;
  };
  let outbox: { emit: jest.Mock };

  beforeEach(() => {
    db = {
      application: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(row()),
        update: jest.fn().mockResolvedValue(row()),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(row({ status: ApplicationStatus.PENDING })),
      },
      asset: {
        findMany: jest
          .fn()
          .mockImplementation(({ where }) =>
            where.id ? Promise.resolve([image(PROOF_ID), image(PHOTO_ID)]) : Promise.resolve([]),
          ),
        updateMany: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
      },
      account: {
        findMany: jest.fn().mockResolvedValue([{ id: 'super-1' }, { id: 'mod-1' }]),
        findUniqueOrThrow: jest.fn(),
      },
      applicationEvent: { create: jest.fn() },
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
    outbox = { emit: jest.fn() };
    const assets = { toView: jest.fn((a) => ({ id: a.id })) };
    service = new SellerApplicationService(
      db as unknown as PrismaService,
      outbox as unknown as OutboxService,
      assets as unknown as AssetsService,
    );
  });

  it('TC-1.1: first submit creates the application as PENDING and notifies moderators (NT-UC01-01)', async () => {
    await service.submit(buyer, validForm);

    expect(db.application.create).toHaveBeenCalled();
    expect(db.asset.update).toHaveBeenCalledWith({
      where: { id: PROOF_ID },
      data: { ownerId: 'app-1', purpose: 'PROOF', position: 0 },
    });
    expect(db.application.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ApplicationStatus.PENDING,
          revision: 1,
          shopName: 'Xưởng mây tre Bình An',
        }),
      }),
    );
    expect(db.applicationEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'SUBMITTED', revision: 1, toStatus: 'PENDING' }),
    });
    const event = outbox.emit.mock.calls[0][1];
    expect(event.kind).toBe('APPLICATION_SUBMITTED');
    expect(event.operationKey).toBe('application:app-1:submit:1');
    expect(event.recipients).toHaveLength(2);
    expect(event.recipients[0]).toMatchObject({
      template: 'NT-UC01-01',
      area: 'ADMIN',
      body: 'Xưởng Xưởng mây tre Bình An vừa gửi hồ sơ bán hàng và đang chờ duyệt.',
    });
  });

  it('TC-1.3: a PENDING, APPROVED or REJECTED application blocks a new one (ERR-UC01-01)', async () => {
    for (const status of [
      ApplicationStatus.PENDING,
      ApplicationStatus.APPROVED,
      ApplicationStatus.REJECTED,
    ]) {
      db.application.findFirst.mockResolvedValue(row({ status }));
      await expectCode(service.submit(buyer, validForm), 'ERR-UC01-01');
      await expectCode(service.submit(buyer, {}), 'ERR-UC01-01');
      await expectCode(service.saveDraft(buyer, { shopName: 'x' }), 'ERR-UC01-01');
    }
    expect(outbox.emit).not.toHaveBeenCalled();
  });

  it('TC-1.3: an artisan cannot send a second application (ERR-UC01-01)', async () => {
    await expectCode(
      service.submit({ ...buyer, accountType: AccountType.ARTISAN }, validForm),
      'ERR-UC01-01',
    );
  });

  it('TC-1.4: submit without any proof is rejected (ERR-UC01-02)', async () => {
    db.asset.count.mockResolvedValue(0);
    await expectCode(service.submit(buyer, { ...validForm, proofAssetIds: [] }), 'ERR-UC01-02');
    expect(outbox.emit).not.toHaveBeenCalled();
  });

  it('TC-1.5: an asset that is not an image or belongs to someone else is refused (ERR-UC01-03)', async () => {
    db.asset.findMany.mockResolvedValue([
      image(PROOF_ID, { mime: 'application/pdf' }),
      image(PHOTO_ID),
    ]);
    await expectCode(service.submit(buyer, validForm), 'ERR-UC01-03');

    db.asset.findMany.mockResolvedValue([
      image(PROOF_ID, { uploadedById: 'other' }),
      image(PHOTO_ID),
    ]);
    await expectCode(service.saveDraft(buyer, validForm), 'ERR-UC01-03');
  });

  it('TC-1.6: reports every invalid field at once (ERR-UC01-04)', async () => {
    const promise = service.submit(buyer, {
      ...validForm,
      shopName: '  ',
      privatePhone: '12345',
      startedYear: 1800,
    });
    await expectCode(promise, 'ERR-UC01-04');
    await promise.catch((err: BusinessException) =>
      expect(err.details).toEqual({
        fields: { shopName: 'required', privatePhone: 'invalid', startedYear: 'invalid' },
      }),
    );
    expect(db.application.create).not.toHaveBeenCalled();
  });

  it('TC-1.7: saving a draft keeps partial data and notifies nobody', async () => {
    await service.saveDraft(buyer, { shopName: 'Xưởng A', privatePhone: '091' });

    expect(db.application.create).toHaveBeenCalledWith({
      data: {
        accountId: 'acc-1',
        status: ApplicationStatus.DRAFT,
        revision: 1,
        shopName: 'Xưởng A',
        privatePhone: '091',
      },
    });
    expect(outbox.emit).not.toHaveBeenCalled();
  });

  it('TC-1.8: resubmitting a NEEDS_REVISION application reuses the row with revision + 1 (NT-UC01-02)', async () => {
    db.application.findFirst.mockResolvedValue(
      row({ status: ApplicationStatus.NEEDS_REVISION, revision: 1, decisionReason: 'Ảnh mờ quá.' }),
    );

    await service.submit(buyer, validForm);

    expect(db.application.create).not.toHaveBeenCalled();
    expect(db.application.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: ApplicationStatus.PENDING, revision: 2 }),
      }),
    );
    const event = outbox.emit.mock.calls[0][1];
    expect(event.kind).toBe('APPLICATION_RESUBMITTED');
    expect(event.operationKey).toBe('application:app-1:submit:2');
    expect(event.recipients[0].template).toBe('NT-UC01-02');
  });

  it('BR-2: a concurrent submit that already moved the row to PENDING loses (ERR-UC01-01)', async () => {
    db.application.findFirst.mockResolvedValue(row());
    db.application.updateMany.mockResolvedValue({ count: 0 });
    await expectCode(service.submit(buyer, validForm), 'ERR-UC01-01');
  });

  it('admins cannot send an application (ERR-SYS-05)', async () => {
    await expectCode(
      service.submit({ ...buyer, accountType: AccountType.ADMIN }, validForm),
      'ERR-SYS-05',
    );
  });
});
