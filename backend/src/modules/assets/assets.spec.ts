import { AccountType, AdminStatus, Asset, PermissionGroup } from '@prisma/client';
import sharp from 'sharp';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { AssetAccessPolicy } from './asset-access.policy';
import { AssetsService, normalizeFilename } from './assets.service';
import { contentMatchesMime, detectFamily } from './file-signature';

const user = (overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser => ({
  id: 'u-1',
  email: 'u@vcraft.vn',
  fullName: 'U',
  accountType: AccountType.BUYER,
  adminStatus: null,
  adminGrants: [],
  shopId: null,
  sellerApplicationStatus: null,
  sessionId: 's-1',
  ...overrides,
});

const asset = (overrides: Partial<Asset> = {}): Asset => ({
  id: 'a-1',
  objectKey: 'k',
  thumbnailKey: null,
  originalFilename: 'f.pdf',
  mime: 'application/pdf',
  size: 10,
  ownerKind: 'APPLICATION',
  ownerId: 'app-1',
  purpose: 'PROOF',
  position: 0,
  uploadedById: 'someone-else',
  createdAt: new Date(),
  ...overrides,
});

describe('file signatures', () => {
  it('recognises real file types', () => {
    expect(detectFamily(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(detectFamily(Buffer.from('%PDF-1.7'))).toBe('pdf');
    expect(detectFamily(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
  });

  it('rejects content that does not match the declared MIME type', () => {
    expect(contentMatchesMime(Buffer.from('<html>'), 'image/jpeg')).toBe(false);
    expect(contentMatchesMime(Buffer.from('%PDF-1.4'), 'image/png')).toBe(false);
    expect(contentMatchesMime(Buffer.from('%PDF-1.4'), 'text/html')).toBe(false);
    expect(contentMatchesMime(Buffer.from('%PDF-1.4'), 'application/pdf')).toBe(true);
  });
});

describe('normalizeFilename', () => {
  it('repairs UTF-8 names that Multer decoded as latin1', () => {
    const mangled = Buffer.from('Hồ sơ CCCD.pdf', 'utf8').toString('latin1');
    expect(normalizeFilename(mangled)).toBe('Hồ sơ CCCD.pdf');
  });

  it('strips path separators and control characters', () => {
    expect(normalizeFilename('../../etc/passwd')).toBe('.._.._etc_passwd');
  });
});

describe('AssetAccessPolicy', () => {
  const prisma = {
    application: { findUnique: jest.fn() },
    article: { findUnique: jest.fn() },
    rfq: { findUnique: jest.fn() },
    invitation: { findUnique: jest.fn() },
  };
  const policy = new AssetAccessPolicy(prisma as never);

  beforeEach(() => jest.resetAllMocks());

  it('serves public kinds to anyone', async () => {
    await expect(policy.canRead(asset({ ownerKind: 'PRODUCT' }), null)).resolves.toBe(true);
  });

  it('denies private files to anonymous visitors', async () => {
    await expect(policy.canRead(asset(), null)).resolves.toBe(false);
  });

  it('lets the uploader read an unattached private file, nobody else', async () => {
    const draft = asset({ ownerId: null, uploadedById: 'u-1' });
    await expect(policy.canRead(draft, user())).resolves.toBe(true);
    await expect(policy.canRead(draft, user({ id: 'u-2' }))).resolves.toBe(false);
  });

  it('application proofs: applicant and moderators only', async () => {
    prisma.application.findUnique.mockResolvedValue({ accountId: 'u-1' });
    await expect(policy.canRead(asset(), user())).resolves.toBe(true);
    await expect(policy.canRead(asset(), user({ id: 'u-9' }))).resolves.toBe(false);

    const moderator = user({
      id: 'admin-1',
      accountType: AccountType.ADMIN,
      adminStatus: AdminStatus.ACTIVE,
      adminGrants: [PermissionGroup.MODERATION_CATALOG],
    });
    await expect(policy.canRead(asset(), moderator)).resolves.toBe(true);
    await expect(
      policy.canRead(asset(), {
        ...moderator,
        adminStatus: AdminStatus.LOCKED,
      }),
    ).resolves.toBe(false);
  });

  it('articles: public when published, internal for artisans, drafts for NEWS admins', async () => {
    const file = asset({ ownerKind: 'ARTICLE', ownerId: 'art-1' });
    prisma.article.findUnique.mockResolvedValueOnce({
      state: 'PUBLISHED',
      audience: 'PUBLIC',
    });
    await expect(policy.canRead(file, null)).resolves.toBe(true);

    prisma.article.findUnique.mockResolvedValueOnce({
      state: 'PUBLISHED',
      audience: 'INTERNAL',
    });
    await expect(policy.canRead(file, user())).resolves.toBe(false);
    prisma.article.findUnique.mockResolvedValueOnce({
      state: 'PUBLISHED',
      audience: 'INTERNAL',
    });
    await expect(
      policy.canRead(file, user({ accountType: AccountType.ARTISAN, shopId: 'shop-1' })),
    ).resolves.toBe(true);

    prisma.article.findUnique.mockResolvedValueOnce({
      state: 'DRAFT',
      audience: 'PUBLIC',
    });
    await expect(policy.canRead(file, null)).resolves.toBe(false);
  });

  it('RFQ samples: buyer and invited shops only', async () => {
    const file = asset({ ownerKind: 'RFQ', ownerId: 'rfq-1' });
    prisma.rfq.findUnique.mockResolvedValue({ buyerId: 'u-1' });
    await expect(policy.canRead(file, user())).resolves.toBe(true);

    prisma.invitation.findUnique.mockResolvedValueOnce({ id: 'inv-1' });
    await expect(
      policy.canRead(
        file,
        user({
          id: 'artisan',
          accountType: AccountType.ARTISAN,
          shopId: 'shop-1',
        }),
      ),
    ).resolves.toBe(true);
    prisma.invitation.findUnique.mockResolvedValueOnce(null);
    await expect(
      policy.canRead(
        file,
        user({
          id: 'artisan',
          accountType: AccountType.ARTISAN,
          shopId: 'shop-2',
        }),
      ),
    ).resolves.toBe(false);
  });
});

describe('AssetsService.uploadAsset (UC-01 Alt-04)', () => {
  const storage = { putObject: jest.fn() };
  const service = new AssetsService({} as never, storage as never, {} as never);
  const file = (mimetype: string, buffer: Buffer) =>
    ({ mimetype, buffer, size: buffer.length, originalname: 'x' }) as Express.Multer.File;

  it('accepts only JPG, PNG or WebP for seller applications (ERR-UC01-03)', async () => {
    await expect(
      service.uploadAsset(
        file('application/pdf', Buffer.from('%PDF-1.4')),
        { ownerKind: 'APPLICATION', purpose: 'PROOF' },
        user(),
      ),
    ).rejects.toMatchObject({ code: 'ERR-UC01-03' });
    expect(storage.putObject).not.toHaveBeenCalled();
  });
});

describe('UC-15 lot step uploads', () => {
  const actor = user({ accountType: 'ARTISAN', shopId: 'shop' });
  const dto = { ownerKind: 'LOT_STEP', purpose: 'GALLERY' } as const;
  const create = jest.fn();
  const storage = { putObject: jest.fn(), getPublicUrl: (key: string) => '/public/' + key };
  const service = new AssetsService({ asset: { create } } as never, storage as never, {} as never);
  const image = async () => {
    const buffer = await sharp({
      create: { width: 800, height: 600, channels: 3, background: 'white' },
    })
      .png()
      .toBuffer();
    return {
      mimetype: 'image/png',
      buffer,
      size: buffer.length,
      originalname: 'step.png',
    } as Express.Multer.File;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockImplementation(({ data }) => ({ id: 'photo', ...data }));
  });

  it('stores an unattached public asset and its actual 640px WebP thumbnail', async () => {
    const result = await service.uploadAsset(await image(), dto, actor);
    expect(result).toMatchObject({
      ownerId: null,
      thumbnailUrl: expect.stringMatching(/_thumb\.webp$/),
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ uploadedById: actor.id, ...dto, ownerId: null }),
    });
    expect(storage.putObject).toHaveBeenCalledTimes(2);
    const thumbnail = storage.putObject.mock.calls[1][0];
    expect(thumbnail).toMatchObject({ visibility: 'public', contentType: 'image/webp' });
    await expect(sharp(thumbnail.body).metadata()).resolves.toMatchObject({
      width: 640,
      height: 480,
      format: 'webp',
    });
  });

  it('requires an artisan and never accepts a direct owner link outside the locked save', async () => {
    const photo = await image();
    await expect(service.uploadAsset(photo, dto, user())).rejects.toMatchObject({
      code: 'ERR-UC15-06',
      status: 403,
    });
    await expect(
      service.uploadAsset(photo, { ...dto, ownerId: 'step' }, actor),
    ).rejects.toMatchObject({ code: 'ERR-UC15-03' });
    await expect(
      service.uploadAsset(photo, { ...dto, purpose: 'ATTACHMENT' }, actor),
    ).rejects.toMatchObject({ code: 'ERR-UC15-03' });
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it('rejects documents, mismatched bytes, malformed and oversized images before writing', async () => {
    const photo = await image();
    for (const change of [
      { mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
      { mimetype: 'image/jpeg' },
      { buffer: photo.buffer.subarray(0, 10) },
      { size: 10 * 1024 * 1024 + 1 },
    ]) {
      await expect(service.uploadAsset({ ...photo, ...change }, dto, actor)).rejects.toMatchObject({
        code: 'ERR-UC15-03',
        status: 422,
      });
    }
    expect(storage.putObject).not.toHaveBeenCalled();
  });
});
