import { Logger } from '@nestjs/common';
import { AccountType, AdminStatus, Asset, PermissionGroup, Prisma } from '@prisma/client';
import sharp from 'sharp';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { SCHEDULED_JOB_KEY, ScheduledJobOptions } from '../jobs/scheduled-job.decorator';
import { AssetAccessPolicy } from './asset-access.policy';
import { AssetsScheduler } from './assets.scheduler';
import { AssetsService, ORPHAN_RETENTION_MS, normalizeFilename } from './assets.service';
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

  it('UC-09: a product image must be an image and cannot name its product', async () => {
    const photo = await image();
    const product = { ...dto, ownerKind: 'PRODUCT' as const };
    for (const [file, body] of [
      [photo, { ...product, ownerId: 'someone-elses-product' }],
      [{ ...photo, mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }, product],
      [{ ...photo, size: 10 * 1024 * 1024 + 1 }, product],
    ] as const) {
      await expect(service.uploadAsset(file, body, actor)).rejects.toMatchObject({
        code: 'ERR-UC09-02',
        status: 422,
      });
    }
    expect(storage.putObject).not.toHaveBeenCalled();
    await expect(service.uploadAsset(photo, product, actor)).resolves.toMatchObject({
      ownerKind: 'PRODUCT',
      ownerId: null,
    });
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

describe('AssetsScheduler', () => {
  it('registers assets.delete-orphans on daily-0200 and delegates to AssetsService', async () => {
    const meta = Reflect.getMetadata(SCHEDULED_JOB_KEY, AssetsScheduler.prototype.deleteOrphans) as
      ScheduledJobOptions | undefined;
    expect(meta).toEqual({ name: 'assets.delete-orphans', schedule: 'daily-0200' });

    const service = {
      deleteOrphans: jest.fn().mockResolvedValue({ deleted: 0, skipped: 0, failed: 0 }),
    };
    const scheduler = new AssetsScheduler(service as never);
    await scheduler.deleteOrphans();
    expect(service.deleteOrphans).toHaveBeenCalledTimes(1);
  });
});

describe('AssetsService.deleteOrphans', () => {
  type FakeAsset = Asset & { locked?: boolean };
  const NOW = new Date('2026-12-28T02:00:00.000Z');
  const OLD = new Date(NOW.getTime() - ORPHAN_RETENTION_MS - 60_000);
  const EXACT_24H = new Date(NOW.getTime() - ORPHAN_RETENTION_MS);
  const RECENT = new Date(NOW.getTime() - ORPHAN_RETENTION_MS + 60_000);

  function createHarness(initial: {
    assets: FakeAsset[];
    orderSnapshots?: Array<Record<string, unknown> | null>;
    rfqSnapshots?: Array<Record<string, unknown> | null>;
    beforeLock?: (id: string, rows: FakeAsset[]) => void;
    beforeDeleteRow?: (id: string) => void;
    skipListingRefCheck?: boolean;
  }) {
    const rows: FakeAsset[] = initial.assets.map((row) => ({ ...row }));
    const orderSnapshots = [...(initial.orderSnapshots ?? [])];
    const rfqSnapshots = [...(initial.rfqSnapshots ?? [])];
    const deletedKeys: Array<{ key: string; visibility: string }> = [];

    const isReferenced = (objectKey: string, thumbnailKey: string | null) => {
      const texts = [...orderSnapshots, ...rfqSnapshots]
        .filter((snap): snap is Record<string, unknown> => snap !== null)
        .map((snap) => JSON.stringify(snap));
      return texts.some(
        (text) =>
          (objectKey !== '' && text.includes(objectKey)) ||
          (thumbnailKey !== null && thumbnailKey !== '' && text.includes(thumbnailKey)),
      );
    };

    const flattenSql = (sql: Prisma.Sql | TemplateStringsArray, rest: unknown[]) => {
      const strings = Array.isArray(sql) ? sql : (sql as Prisma.Sql).strings;
      const rawValues = Array.isArray(sql) ? rest : (sql as Prisma.Sql).values;
      let text = '';
      const values: unknown[] = [];
      const append = (chunk: unknown) => {
        if (chunk && typeof chunk === 'object' && 'strings' in chunk && 'values' in chunk) {
          const inner = chunk as Prisma.Sql;
          for (let j = 0; j < inner.strings.length; j += 1) {
            text += inner.strings[j];
            if (j < inner.values.length) append(inner.values[j]);
          }
        } else {
          values.push(chunk);
          text += '?';
        }
      };
      for (let i = 0; i < strings.length; i += 1) {
        text += strings[i];
        if (i < rawValues.length) append(rawValues[i]);
      }
      return { text, values };
    };

    const queryRaw = jest.fn(async (sql: Prisma.Sql | TemplateStringsArray, ...rest: unknown[]) => {
      const { text, values } = flattenSql(sql, rest);

      if (text.includes('FROM assets a')) {
        const cutoff = new Date(values[0] as string);
        const hasCursor = text.includes('(a.created_at, a.id) >');
        const cursorTime = hasCursor ? new Date(values[1] as string) : null;
        const cursorId = hasCursor ? (values[2] as string) : null;
        const limit = values[values.length - 1] as number;

        return rows
          .filter((row) => row.ownerId === null && row.createdAt.getTime() < cutoff.getTime())
          .filter((row) => {
            if (!cursorTime || !cursorId) return true;
            const diff = row.createdAt.getTime() - cursorTime.getTime();
            return diff > 0 || (diff === 0 && row.id > cursorId);
          })
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
          .slice(0, limit)
          .map((row) => ({
            id: row.id,
            createdAt: row.createdAt.toISOString(),
            referenced:
              !initial.skipListingRefCheck &&
              row.ownerKind === 'PRODUCT' &&
              isReferenced(row.objectKey, row.thumbnailKey),
          }));
      }

      if (text.includes('FOR UPDATE SKIP LOCKED')) {
        const id = values[0] as string;
        const cutoff = new Date(values[1] as string);
        initial.beforeLock?.(id, rows);
        const found = rows.find(
          (row) =>
            row.id === id &&
            row.ownerId === null &&
            row.createdAt.getTime() < cutoff.getTime() &&
            !row.locked,
        );
        return found
          ? [
              {
                id: found.id,
                objectKey: found.objectKey,
                thumbnailKey: found.thumbnailKey,
                ownerKind: found.ownerKind,
              },
            ]
          : [];
      }

      if (text.includes('FROM order_lines ol') && text.includes('AS "referenced"')) {
        const objectKey = values[0] as string;
        const thumbnailKey = (values[2] as string | null) ?? null;
        return [{ referenced: isReferenced(objectKey, thumbnailKey) }];
      }

      throw new Error(`Unexpected raw query in test: ${text}`);
    });

    const assetDelete = jest.fn(async ({ where: { id } }: { where: { id: string } }) => {
      initial.beforeDeleteRow?.(id);
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) throw new Error(`Missing row ${id}`);
      return rows.splice(index, 1)[0];
    });

    const prisma = {
      $queryRaw: queryRaw,
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          $queryRaw: queryRaw,
          asset: { delete: assetDelete },
        }),
      ),
    };

    const storage = {
      deleteObject: jest.fn(async (key: string, visibility: string) => {
        deletedKeys.push({ key, visibility });
      }),
    };

    const service = new AssetsService(prisma as never, storage as never, {} as never);
    return {
      service,
      rows,
      orderSnapshots,
      rfqSnapshots,
      storage,
      prisma,
      deletedKeys,
      assetDelete,
    };
  }

  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('deletes orphans older than 24 h with original + thumbnail in the right public/private bucket', async () => {
    const pub = asset({
      id: '00000000-0000-0000-0000-000000000001',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/a1.jpg',
      thumbnailKey: 'lot_step/a1_thumb.webp',
      createdAt: OLD,
    });
    const priv = asset({
      id: '00000000-0000-0000-0000-000000000002',
      ownerKind: 'APPLICATION',
      ownerId: null,
      objectKey: 'application/a2.jpg',
      thumbnailKey: 'application/a2_thumb.webp',
      createdAt: OLD,
    });
    const { service, rows, deletedKeys } = createHarness({ assets: [pub, priv] });

    const result = await service.deleteOrphans(NOW);

    expect(result).toEqual({ deleted: 2, skipped: 0, failed: 0 });
    expect(rows).toHaveLength(0);
    expect(deletedKeys).toEqual([
      { key: 'lot_step/a1.jpg', visibility: 'public' },
      { key: 'lot_step/a1_thumb.webp', visibility: 'public' },
      { key: 'application/a2.jpg', visibility: 'private' },
      { key: 'application/a2_thumb.webp', visibility: 'private' },
    ]);
  });

  it('keeps attached assets, orphans under 24 h, exact 24 h boundary, concurrently attached, and locked rows', async () => {
    const attached = asset({
      id: '00000000-0000-0000-0000-000000000010',
      ownerKind: 'SHOP',
      ownerId: 'shop-1',
      objectKey: 'shop/old-attached.jpg',
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    });
    const recent = asset({
      id: '00000000-0000-0000-0000-000000000011',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/recent.jpg',
      createdAt: RECENT,
    });
    const exactBoundary = asset({
      id: '00000000-0000-0000-0000-000000000012',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/exact-24h.jpg',
      createdAt: EXACT_24H,
    });
    const racedAttach = asset({
      id: '00000000-0000-0000-0000-000000000013',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/raced.jpg',
      createdAt: OLD,
    });
    const lockedRow = asset({
      id: '00000000-0000-0000-0000-000000000014',
      ownerKind: 'RFQ',
      ownerId: null,
      objectKey: 'rfq/locked.jpg',
      createdAt: OLD,
    });

    const { service, rows, storage } = createHarness({
      assets: [attached, recent, exactBoundary, racedAttach, { ...lockedRow, locked: true }],
      beforeLock: (id, current) => {
        if (id === racedAttach.id) {
          const target = current.find((r) => r.id === id);
          if (target) target.ownerId = 'step-just-attached';
        }
      },
    });

    const result = await service.deleteOrphans(NOW);

    expect(result).toEqual({ deleted: 0, skipped: 2, failed: 0 });
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(rows.map((r) => r.id)).toEqual([
      attached.id,
      recent.id,
      exactBoundary.id,
      racedAttach.id,
      lockedRow.id,
    ]);
  });

  it('keeps DB row on storage error, logs only asset id without PII, continues other assets, and succeeds next run', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const bad = asset({
      id: '00000000-0000-0000-0000-000000000021',
      ownerKind: 'APPLICATION',
      ownerId: null,
      objectKey: 'application/bad.pdf',
      originalFilename: 'CCCD-Nguyen-Van-A-0987654321.pdf',
      uploadedById: 'user-secret-id',
      createdAt: new Date(OLD.getTime() - 2_000),
    });
    const good = asset({
      id: '00000000-0000-0000-0000-000000000022',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/good.jpg',
      thumbnailKey: 'lot_step/good_thumb.webp',
      createdAt: OLD,
    });
    const { service, rows, storage } = createHarness({ assets: [bad, good] });
    storage.deleteObject.mockRejectedValueOnce(new Error('storage timeout'));

    const first = await service.deleteOrphans(NOW, 10, 1);

    expect(first).toEqual({ deleted: 1, skipped: 0, failed: 1 });
    expect(rows.map((r) => r.id)).toEqual([bad.id]);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const warnMsg = String(warnSpy.mock.calls[0][0]);
    expect(warnMsg).toContain(bad.id);
    expect(warnMsg).not.toContain('CCCD-Nguyen-Van-A');
    expect(warnMsg).not.toContain('0987654321');
    expect(warnMsg).not.toContain('user-secret-id');

    const second = await service.deleteOrphans(NOW, 10, 1);

    expect(second).toEqual({ deleted: 1, skipped: 0, failed: 0 });
    expect(rows).toHaveLength(0);
  });

  it('recovers idempotently when DB delete fails after storage delete', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const item = asset({
      id: '00000000-0000-0000-0000-000000000031',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/db-fail.jpg',
      thumbnailKey: 'lot_step/db-fail_thumb.webp',
      createdAt: OLD,
    });
    let failOnce = true;
    const { service, rows, storage } = createHarness({
      assets: [item],
      beforeDeleteRow: () => {
        if (failOnce) {
          failOnce = false;
          throw new Error('db connection dropped');
        }
      },
    });

    const first = await service.deleteOrphans(NOW);
    expect(first).toEqual({ deleted: 0, skipped: 0, failed: 1 });
    expect(rows.map((r) => r.id)).toEqual([item.id]);
    expect(storage.deleteObject).toHaveBeenCalledTimes(2);

    const second = await service.deleteOrphans(NOW);
    expect(second).toEqual({ deleted: 1, skipped: 0, failed: 0 });
    expect(rows).toHaveLength(0);
    expect(storage.deleteObject).toHaveBeenCalledTimes(4);
  });

  it('handles assets without thumbnail, empty runs, and per-run limit', async () => {
    const noThumb = asset({
      id: '00000000-0000-0000-0000-000000000041',
      ownerKind: 'ARTICLE',
      ownerId: null,
      objectKey: 'article/spec.pdf',
      thumbnailKey: null,
      createdAt: new Date(OLD.getTime() - 3_000),
    });
    const second = asset({
      id: '00000000-0000-0000-0000-000000000042',
      ownerKind: 'SHOP',
      ownerId: null,
      objectKey: 'shop/s2.jpg',
      thumbnailKey: 'shop/s2_thumb.webp',
      createdAt: new Date(OLD.getTime() - 2_000),
    });
    const third = asset({
      id: '00000000-0000-0000-0000-000000000043',
      ownerKind: 'SHOP',
      ownerId: null,
      objectKey: 'shop/s3.jpg',
      thumbnailKey: null,
      createdAt: new Date(OLD.getTime() - 1_000),
    });
    const { service, rows, deletedKeys } = createHarness({ assets: [noThumb, second, third] });

    const run1 = await service.deleteOrphans(NOW, 2, 2);
    expect(run1).toEqual({ deleted: 2, skipped: 0, failed: 0 });
    expect(deletedKeys).toEqual([
      { key: 'article/spec.pdf', visibility: 'private' },
      { key: 'shop/s2.jpg', visibility: 'public' },
      { key: 'shop/s2_thumb.webp', visibility: 'public' },
    ]);
    expect(rows.map((r) => r.id)).toEqual([third.id]);

    const run2 = await service.deleteOrphans(NOW, 2, 2);
    expect(run2).toEqual({ deleted: 1, skipped: 0, failed: 0 });
    expect(rows).toHaveLength(0);

    const run3 = await service.deleteOrphans(NOW, 2, 2);
    expect(run3).toEqual({ deleted: 0, skipped: 0, failed: 0 });
  });

  it('skips orphan PRODUCT assets referenced in order_lines or rfqs snapshots without blocking cursor or limit, and deletes unreferenced PRODUCT orphans', async () => {
    const inOrderObject = asset({
      id: '00000000-0000-0000-0000-000000000051',
      ownerKind: 'PRODUCT',
      ownerId: null,
      objectKey: 'product/in-order.jpg',
      thumbnailKey: null,
      createdAt: new Date(OLD.getTime() - 5_000),
    });
    const inRfqObject = asset({
      id: '00000000-0000-0000-0000-000000000052',
      ownerKind: 'PRODUCT',
      ownerId: null,
      objectKey: 'product/in-rfq.jpg',
      thumbnailKey: null,
      createdAt: new Date(OLD.getTime() - 4_000),
    });
    const thumbOnlyInOrder = asset({
      id: '00000000-0000-0000-0000-000000000053',
      ownerKind: 'PRODUCT',
      ownerId: null,
      objectKey: 'product/only-thumb-used.jpg',
      thumbnailKey: 'product/only-thumb-used_thumb.webp',
      createdAt: new Date(OLD.getTime() - 3_000),
    });
    const unreferencedProduct = asset({
      id: '00000000-0000-0000-0000-000000000054',
      ownerKind: 'PRODUCT',
      ownerId: null,
      objectKey: 'product/abandoned.jpg',
      thumbnailKey: 'product/abandoned_thumb.webp',
      createdAt: new Date(OLD.getTime() - 2_000),
    });
    const trailingLotStep = asset({
      id: '00000000-0000-0000-0000-000000000055',
      ownerKind: 'LOT_STEP',
      ownerId: null,
      objectKey: 'lot_step/trailing.jpg',
      thumbnailKey: null,
      createdAt: new Date(OLD.getTime() - 1_000),
    });

    const { service, rows, deletedKeys } = createHarness({
      assets: [inOrderObject, inRfqObject, thumbOnlyInOrder, unreferencedProduct, trailingLotStep],
      orderSnapshots: [
        { name: 'Khay mây', image: 'https://cdn.vcraft.vn/product/in-order.jpg' },
        { name: 'Đèn mây', image: 'https://cdn.vcraft.vn/product/only-thumb-used_thumb.webp' },
      ],
      rfqSnapshots: [{ name: 'Giỏ mẫu', thumbnailUrl: 'https://cdn.vcraft.vn/product/in-rfq.jpg' }],
    });

    // Limit 2 and batchSize 2: 3 skipped PRODUCT rows ahead must NOT consume the limit or stall cursor.
    const result = await service.deleteOrphans(NOW, 2, 2);

    expect(result).toEqual({ deleted: 2, skipped: 3, failed: 0 });
    expect(rows.map((r) => r.id)).toEqual([inOrderObject.id, inRfqObject.id, thumbOnlyInOrder.id]);
    expect(deletedKeys).toEqual([
      { key: 'product/abandoned.jpg', visibility: 'public' },
      { key: 'product/abandoned_thumb.webp', visibility: 'public' },
      { key: 'lot_step/trailing.jpg', visibility: 'public' },
    ]);
  });

  it('re-checks PRODUCT snapshot reference after locking the row', async () => {
    const product = asset({
      id: '00000000-0000-0000-0000-000000000061',
      ownerKind: 'PRODUCT',
      ownerId: null,
      objectKey: 'product/raced-snap.jpg',
      thumbnailKey: 'product/raced-snap_thumb.webp',
      createdAt: OLD,
    });
    const { service, rows, orderSnapshots, storage } = createHarness({
      assets: [product],
      skipListingRefCheck: true,
      beforeLock: () => {
        orderSnapshots.push({
          name: 'Đơn mới',
          image: 'https://cdn.vcraft.vn/product/raced-snap_thumb.webp',
        });
      },
    });

    const result = await service.deleteOrphans(NOW);

    expect(result).toEqual({ deleted: 0, skipped: 1, failed: 0 });
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(rows.map((r) => r.id)).toEqual([product.id]);
  });
});
