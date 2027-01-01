import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Asset, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { Readable } from 'stream';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  IStorageService,
  STORAGE_SERVICE,
  StorageVisibility,
} from '../../infrastructure/storage/storage.interface';
import { invalidImages, logbookDenied } from '../traceability/logbook-rules';
import { AssetAccessPolicy } from './asset-access.policy';
import {
  EXTENSION_BY_MIME,
  IMAGE_MIMES,
  MAX_ASSET_BYTES,
  PRIVATE_OWNER_KINDS,
} from './asset.constants';
import { UploadAssetDto } from './dto/upload-asset.dto';
import { contentMatchesMime } from './file-signature';

const THUMBNAIL_WIDTH = 640;
export const ORPHAN_RETENTION_MS = 24 * 60 * 60 * 1000;
export const ORPHAN_BATCH_SIZE = 100;
export const ORPHAN_MAX_PER_RUN = 200;
const ORPHAN_MAX_RUN_MS = 8 * 60 * 1000;
const ORPHAN_TX_OPTIONS = { maxWait: 5_000, timeout: 15_000 };

export interface OrphanCleanupResult {
  deleted: number;
  skipped: number;
  failed: number;
}

interface OrphanCandidateRow {
  id: string;
  createdAt: string;
  referenced: boolean;
}

interface LockedOrphanRow {
  id: string;
  objectKey: string;
  thumbnailKey: string | null;
  ownerKind: string;
}

export interface AssetView {
  id: string;
  originalFilename: string;
  mime: string;
  size: number;
  ownerKind: string;
  ownerId: string | null;
  purpose: string;
  position: number;
  url: string;
  thumbnailUrl: string | null;
}

@Injectable()
export class AssetsService {
  private readonly logger = new Logger(AssetsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
    private readonly accessPolicy: AssetAccessPolicy,
  ) {}

  async uploadAsset(
    file: Express.Multer.File | undefined,
    dto: UploadAssetDto,
    uploader: AuthenticatedUser,
  ): Promise<AssetView> {
    // UC-18: only the locked draft operation may attach samples. Accepting a raw
    // owner ID here would let an uploader alter another buyer's submitted RFQ.
    if (dto.ownerKind === 'RFQ') {
      if (uploader.accountType !== 'BUYER' && uploader.accountType !== 'ARTISAN') {
        throw new BusinessException(
          'ERR-UC18-07',
          'Bạn không có quyền thực hiện thao tác này.',
          HttpStatus.FORBIDDEN,
        );
      }
      if (
        dto.ownerId ||
        dto.purpose !== 'SAMPLE' ||
        !file ||
        file.size <= 0 ||
        file.size > MAX_ASSET_BYTES ||
        !IMAGE_MIMES.has(file.mimetype) ||
        !contentMatchesMime(file.buffer, file.mimetype)
      ) {
        throw new BusinessException(
          'ERR-UC18-02',
          'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 5 ảnh.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }
    // A lot step's gallery may only be linked inside the locked UC-15 write.
    if (dto.ownerKind === 'LOT_STEP') {
      if (uploader.accountType !== 'ARTISAN' || !uploader.shopId) throw logbookDenied();
      if (
        dto.ownerId !== undefined ||
        dto.purpose !== 'GALLERY' ||
        !file ||
        file.size <= 0 ||
        file.size > MAX_ASSET_BYTES ||
        !IMAGE_MIMES.has(file.mimetype) ||
        !contentMatchesMime(file.buffer, file.mimetype)
      )
        throw invalidImages();
    }
    // UC-09 Alt-02, BR-8: a product image is only attached when its own workshop saves the product.
    if (
      dto.ownerKind === 'PRODUCT' &&
      (dto.ownerId !== undefined ||
        !file ||
        file.size <= 0 ||
        file.size > MAX_ASSET_BYTES ||
        !IMAGE_MIMES.has(file.mimetype) ||
        !contentMatchesMime(file.buffer, file.mimetype))
    ) {
      throw new BusinessException(
        'ERR-UC09-02',
        'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 10 ảnh.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    // UC-01 Alt-04: seller application proofs and workshop photos accept JPG/PNG/WebP only.
    if (
      dto.ownerKind === 'APPLICATION' &&
      (!file ||
        file.size <= 0 ||
        file.size > MAX_ASSET_BYTES ||
        !IMAGE_MIMES.has(file.mimetype) ||
        !contentMatchesMime(file.buffer, file.mimetype))
    ) {
      throw new BusinessException(
        'ERR-UC01-03',
        'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (!file || file.size <= 0 || file.size > MAX_ASSET_BYTES) {
      throw new BusinessException(
        SysError.INVALID_FILE,
        'Tệp tải lên phải có dung lượng từ 1 byte đến tối đa 10 MB.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (!contentMatchesMime(file.buffer, file.mimetype)) {
      throw new BusinessException(
        SysError.INVALID_FILE,
        'Định dạng tệp không được hỗ trợ hoặc nội dung không khớp với loại tệp.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const isImage = IMAGE_MIMES.has(file.mimetype);
    const visibility = visibilityOf(dto.ownerKind);
    const baseKey = `${dto.ownerKind.toLowerCase()}/${randomUUID()}`;
    const objectKey = `${baseKey}.${EXTENSION_BY_MIME[file.mimetype]}`;

    let body = file.buffer;
    let thumbnail: Buffer | null = null;
    if (isImage) {
      try {
        ({ body, thumbnail } = await this.processImage(file));
      } catch (error) {
        if (dto.ownerKind === 'LOT_STEP' && error instanceof BusinessException)
          throw invalidImages();
        throw error;
      }
      if (dto.ownerKind === 'LOT_STEP' && body.length > MAX_ASSET_BYTES) throw invalidImages();
    }

    await this.storage.putObject({
      key: objectKey,
      body,
      contentType: file.mimetype,
      visibility,
    });
    const thumbnailKey = thumbnail ? `${baseKey}_thumb.webp` : null;
    if (thumbnail && thumbnailKey) {
      await this.storage.putObject({
        key: thumbnailKey,
        body: thumbnail,
        contentType: 'image/webp',
        visibility,
      });
    }

    const asset = await this.prisma.asset.create({
      data: {
        objectKey,
        thumbnailKey,
        originalFilename: normalizeFilename(file.originalname).slice(0, 255),
        mime: file.mimetype,
        size: body.length,
        ownerKind: dto.ownerKind,
        ownerId: dto.ownerId ?? null,
        purpose: dto.purpose,
        position: dto.position ?? 0,
        uploadedById: uploader.id,
      },
    });

    return this.toView(asset);
  }

  /** Returns the stream only when `user` may read the asset; otherwise 404 so ids cannot be probed. */
  async openForRead(
    id: string,
    variant: string | undefined,
    user: AuthenticatedUser | null,
  ): Promise<{ asset: Asset; mime: string; stream: Readable }> {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset || !(await this.accessPolicy.canRead(asset, user))) {
      throw notFound();
    }

    const wantsThumb = variant === 'thumb' && !!asset.thumbnailKey;
    const key = wantsThumb ? asset.thumbnailKey! : asset.objectKey;
    try {
      const stream = await this.storage.getObjectStream(key, visibilityOf(asset.ownerKind));
      return { asset, mime: wantsThumb ? 'image/webp' : asset.mime, stream };
    } catch (err) {
      this.logger.warn(`Object ${key} for asset ${id} is missing: ${(err as Error).message}`);
      throw notFound();
    }
  }

  /**
   * Copies an asset's object (and thumbnail) to a new owner, moving it between the private and public
   * buckets when needed, e.g. workshop photos from a seller application to the new shop (UC-02 BR-4).
   */
  async copyToOwner(
    asset: Asset,
    target: { ownerKind: string; ownerId: string; purpose: string; position: number },
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<Asset> {
    const from = visibilityOf(asset.ownerKind);
    const to = visibilityOf(target.ownerKind);
    const baseKey = `${target.ownerKind.toLowerCase()}/${randomUUID()}`;
    const objectKey = `${baseKey}.${asset.objectKey.split('.').pop()}`;
    await this.storage.putObject({
      key: objectKey,
      body: await readAll(await this.storage.getObjectStream(asset.objectKey, from)),
      contentType: asset.mime,
      visibility: to,
    });
    let thumbnailKey: string | null = null;
    if (asset.thumbnailKey) {
      thumbnailKey = `${baseKey}_thumb.webp`;
      await this.storage.putObject({
        key: thumbnailKey,
        body: await readAll(await this.storage.getObjectStream(asset.thumbnailKey, from)),
        contentType: 'image/webp',
        visibility: to,
      });
    }
    return tx.asset.create({
      data: {
        objectKey,
        thumbnailKey,
        originalFilename: asset.originalFilename,
        mime: asset.mime,
        size: asset.size,
        ownerKind: target.ownerKind,
        ownerId: target.ownerId,
        purpose: target.purpose,
        position: target.position,
        uploadedById: asset.uploadedById,
      },
    });
  }

  toView(asset: Asset): AssetView {
    const isPublic = visibilityOf(asset.ownerKind) === 'public';
    const contentUrl = `/api/v1/assets/${asset.id}/content`;
    return {
      id: asset.id,
      originalFilename: asset.originalFilename,
      mime: asset.mime,
      size: asset.size,
      ownerKind: asset.ownerKind,
      ownerId: asset.ownerId,
      purpose: asset.purpose,
      position: asset.position,
      url: isPublic ? this.storage.getPublicUrl(asset.objectKey) : contentUrl,
      thumbnailUrl: asset.thumbnailKey
        ? isPublic
          ? this.storage.getPublicUrl(asset.thumbnailKey)
          : `${contentUrl}?variant=thumb`
        : null,
    };
  }

  /**
   * Deletes unattached assets (`owner_id IS NULL`) whose `created_at` is strictly older than 24 h.
   * Each candidate is locked individually (`FOR UPDATE SKIP LOCKED`) and removed from storage before
   * deleting its DB row so concurrent attaches cannot lose files and storage failures retry later.
   * Orphan `PRODUCT` assets whose key still appears in `order_lines.product_snapshot` or
   * `rfqs.sample_product_snapshot` are kept without consuming the per-run deletion budget.
   */
  async deleteOrphans(
    now = new Date(),
    maxPerRun = ORPHAN_MAX_PER_RUN,
    batchSize = ORPHAN_BATCH_SIZE,
  ): Promise<OrphanCleanupResult> {
    const cutoff = new Date(now.getTime() - ORPHAN_RETENTION_MS);
    const startedAt = Date.now();
    const result: OrphanCleanupResult = { deleted: 0, skipped: 0, failed: 0 };
    let attempted = 0;
    let cursor: { createdAt: string; id: string } | null = null;

    while (attempted < maxPerRun && Date.now() - startedAt < ORPHAN_MAX_RUN_MS) {
      const candidates = await this.listOrphanCandidates(cutoff, cursor, batchSize);
      if (candidates.length === 0) break;

      for (const candidate of candidates) {
        if (attempted >= maxPerRun || Date.now() - startedAt >= ORPHAN_MAX_RUN_MS) break;
        cursor = { createdAt: candidate.createdAt, id: candidate.id };

        if (candidate.referenced) {
          result.skipped += 1;
          continue;
        }

        try {
          const outcome = await this.deleteSingleOrphan(candidate.id, cutoff);
          if (outcome === 'deleted') {
            result.deleted += 1;
            attempted += 1;
          } else {
            result.skipped += 1;
          }
        } catch (err) {
          result.failed += 1;
          attempted += 1;
          this.logger.warn(
            `Failed to delete orphan asset ${candidate.id}: ${err instanceof Error ? err.message : 'unknown error'}`,
          );
        }
      }

      if (candidates.length < batchSize) break;
    }

    this.logger.log(
      `Orphan asset cleanup finished: deleted=${result.deleted}, skipped=${result.skipped}, failed=${result.failed}`,
    );
    return result;
  }

  private listOrphanCandidates(
    cutoff: Date,
    cursor: { createdAt: string; id: string } | null,
    batchSize: number,
  ): Promise<OrphanCandidateRow[]> {
    const cursorFilter = cursor
      ? Prisma.sql`AND (a.created_at, a.id) > (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
      : Prisma.empty;
    return this.prisma.$queryRaw<OrphanCandidateRow[]>`
      SELECT
        a.id,
        a.created_at::text AS "createdAt",
        (
          a.owner_kind = 'PRODUCT'
          AND (
            EXISTS (
              SELECT 1
              FROM order_lines ol
              WHERE ol.product_snapshot IS NOT NULL
                AND (
                  (a.object_key <> '' AND strpos(ol.product_snapshot::text, a.object_key) > 0)
                  OR (
                    a.thumbnail_key IS NOT NULL
                    AND a.thumbnail_key <> ''
                    AND strpos(ol.product_snapshot::text, a.thumbnail_key) > 0
                  )
                )
            )
            OR EXISTS (
              SELECT 1
              FROM rfqs r
              WHERE r.sample_product_snapshot IS NOT NULL
                AND (
                  (a.object_key <> '' AND strpos(r.sample_product_snapshot::text, a.object_key) > 0)
                  OR (
                    a.thumbnail_key IS NOT NULL
                    AND a.thumbnail_key <> ''
                    AND strpos(r.sample_product_snapshot::text, a.thumbnail_key) > 0
                  )
                )
            )
          )
        ) AS "referenced"
      FROM assets a
      WHERE a.owner_id IS NULL
        AND a.created_at < ${cutoff.toISOString()}::timestamptz
        ${cursorFilter}
      ORDER BY a.created_at ASC, a.id ASC
      LIMIT ${batchSize}
    `;
  }

  private deleteSingleOrphan(id: string, cutoff: Date): Promise<'deleted' | 'skipped'> {
    return this.prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<LockedOrphanRow[]>`
        SELECT
          id,
          object_key AS "objectKey",
          thumbnail_key AS "thumbnailKey",
          owner_kind AS "ownerKind"
        FROM assets
        WHERE id = ${id}::uuid
          AND owner_id IS NULL
          AND created_at < ${cutoff.toISOString()}::timestamptz
        FOR UPDATE SKIP LOCKED
      `;
      if (!locked) return 'skipped';

      if (locked.ownerKind === 'PRODUCT' && (await this.isReferencedBySnapshot(tx, locked))) {
        return 'skipped';
      }

      const visibility = visibilityOf(locked.ownerKind);
      await this.storage.deleteObject(locked.objectKey, visibility);
      if (locked.thumbnailKey) {
        await this.storage.deleteObject(locked.thumbnailKey, visibility);
      }
      await tx.asset.delete({ where: { id: locked.id } });
      return 'deleted';
    }, ORPHAN_TX_OPTIONS);
  }

  private async isReferencedBySnapshot(
    tx: Prisma.TransactionClient,
    asset: Pick<LockedOrphanRow, 'objectKey' | 'thumbnailKey'>,
  ): Promise<boolean> {
    const [row] = await tx.$queryRaw<Array<{ referenced: boolean }>>`
      SELECT (
        EXISTS (
          SELECT 1
          FROM order_lines ol
          WHERE ol.product_snapshot IS NOT NULL
            AND (
              (${asset.objectKey}::text <> '' AND strpos(ol.product_snapshot::text, ${asset.objectKey}::text) > 0)
              OR (
                ${asset.thumbnailKey}::text IS NOT NULL
                AND ${asset.thumbnailKey}::text <> ''
                AND strpos(ol.product_snapshot::text, ${asset.thumbnailKey}::text) > 0
              )
            )
        )
        OR EXISTS (
          SELECT 1
          FROM rfqs r
          WHERE r.sample_product_snapshot IS NOT NULL
            AND (
              (${asset.objectKey}::text <> '' AND strpos(r.sample_product_snapshot::text, ${asset.objectKey}::text) > 0)
              OR (
                ${asset.thumbnailKey}::text IS NOT NULL
                AND ${asset.thumbnailKey}::text <> ''
                AND strpos(r.sample_product_snapshot::text, ${asset.thumbnailKey}::text) > 0
              )
            )
        )
      ) AS "referenced"
    `;
    return row?.referenced === true;
  }

  /**
   * Re-encodes the original in its own format (applies EXIF rotation and drops metadata such as
   * GPS coordinates from artisans' phone photos) and builds a 640 px WebP thumbnail.
   */
  private async processImage(file: Express.Multer.File) {
    try {
      const source = sharp(file.buffer, { failOn: 'error' }).rotate();
      const body =
        file.mimetype === 'image/png'
          ? await source.clone().png().toBuffer()
          : file.mimetype === 'image/webp'
            ? await source.clone().webp({ quality: 90 }).toBuffer()
            : await source.clone().jpeg({ quality: 90, mozjpeg: true }).toBuffer();
      const thumbnail = await source
        .clone()
        .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      return { body, thumbnail };
    } catch {
      throw new BusinessException(
        SysError.INVALID_FILE,
        'Không đọc được ảnh, tệp có thể bị hỏng.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }
}

/**
 * Multer (busboy) decodes multipart filenames as latin1, which turns "Hồ sơ.pdf" into mojibake.
 * Re-decode as UTF-8 when that yields valid text; keep the original otherwise.
 */
const REPLACEMENT_CHAR = String.fromCharCode(0xfffd);
// Control characters, path separators.
// eslint-disable-next-line no-control-regex
const UNSAFE_FILENAME_CHARS = /[\x00-\x1f\x7f/\\]/g;

export function normalizeFilename(name: string): string {
  const utf8 = Buffer.from(name, 'latin1').toString('utf8');
  const cleaned = (utf8.includes(REPLACEMENT_CHAR) ? name : utf8)
    .replace(UNSAFE_FILENAME_CHARS, '_')
    .trim();
  return cleaned || 'file';
}

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function visibilityOf(ownerKind: string): StorageVisibility {
  return PRIVATE_OWNER_KINDS.has(ownerKind) ? 'private' : 'public';
}

function notFound() {
  return new BusinessException(
    SysError.NOT_FOUND,
    'Không tìm thấy tệp đính kèm.',
    HttpStatus.NOT_FOUND,
  );
}
