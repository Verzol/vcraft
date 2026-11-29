import { Bucket, Storage } from '@google-cloud/storage';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'stream';
import { IStorageService, StorageVisibility, UploadObjectInput } from './storage.interface';

/**
 * Production storage (Google Cloud Storage).
 * Authenticates with Application Default Credentials — on Cloud Run that is the service's
 * attached service account, so no key file or HMAC secret exists anywhere.
 * The public bucket uses uniform bucket-level access with `allUsers: objectViewer`.
 */
@Injectable()
export class GcsStorageService implements IStorageService {
  private readonly publicBucket: Bucket;
  private readonly privateBucket: Bucket;
  private readonly publicBaseUrl: string;

  constructor(config: ConfigService) {
    const storage = new Storage();
    this.publicBucket = storage.bucket(config.getOrThrow<string>('GCS_PUBLIC_BUCKET'));
    this.privateBucket = storage.bucket(config.getOrThrow<string>('GCS_PRIVATE_BUCKET'));
    this.publicBaseUrl = config.getOrThrow<string>('STORAGE_PUBLIC_BASE_URL');
  }

  private bucketFor(visibility: StorageVisibility): Bucket {
    return visibility === 'public' ? this.publicBucket : this.privateBucket;
  }

  async putObject(input: UploadObjectInput): Promise<void> {
    await this.bucketFor(input.visibility)
      .file(input.key)
      .save(input.body, {
        resumable: false,
        contentType: input.contentType,
        metadata: {
          cacheControl:
            input.visibility === 'public'
              ? 'public, max-age=31536000, immutable'
              : 'private, no-store',
        },
      });
  }

  async getObjectStream(key: string, visibility: StorageVisibility): Promise<Readable> {
    return this.bucketFor(visibility).file(key).createReadStream();
  }

  async deleteObject(key: string, visibility: StorageVisibility): Promise<void> {
    await this.bucketFor(visibility).file(key).delete({ ignoreNotFound: true });
  }

  getPublicUrl(key: string): string {
    return `${this.publicBaseUrl.replace(/\/$/, '')}/${key}`;
  }

  async healthCheck(): Promise<boolean> {
    try {
      const [exists] = await this.privateBucket.exists();
      return exists;
    } catch {
      return false;
    }
  }
}
