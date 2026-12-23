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
