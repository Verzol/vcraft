import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import { Readable } from 'stream';
import { IStorageService, StorageVisibility, UploadObjectInput } from './storage.interface';

/**
 * Local-development storage (MinIO, S3-compatible).
 * Buckets and the public-read policy are created by the `minio-init` service in
 * docker-compose.yml, not here: the app only reads and writes objects, exactly as in production.
 */
@Injectable()
export class MinioStorageService implements IStorageService {
  private readonly client: Client;
  private readonly publicBucket: string;
  private readonly privateBucket: string;
  private readonly publicBaseUrl: string;

  constructor(config: ConfigService) {
    this.client = new Client({
      endPoint: config.getOrThrow<string>('MINIO_ENDPOINT'),
      port: Number(config.get('MINIO_PORT', 9000)),
      useSSL: config.get<boolean>('MINIO_USE_SSL', false) === true,
      accessKey: config.getOrThrow<string>('MINIO_ACCESS_KEY'),
      secretKey: config.getOrThrow<string>('MINIO_SECRET_KEY'),
    });
    this.publicBucket = config.get<string>('MINIO_PUBLIC_BUCKET', 'vcraft-public');
    this.privateBucket = config.get<string>('MINIO_PRIVATE_BUCKET', 'vcraft-private');
    this.publicBaseUrl = config.getOrThrow<string>('STORAGE_PUBLIC_BASE_URL');
  }

  private bucketFor(visibility: StorageVisibility): string {
    return visibility === 'public' ? this.publicBucket : this.privateBucket;
  }

  async putObject(input: UploadObjectInput): Promise<void> {
    await this.client.putObject(
      this.bucketFor(input.visibility),
      input.key,
      input.body,
      input.body.length,
      { 'Content-Type': input.contentType },
    );
  }

  async getObjectStream(key: string, visibility: StorageVisibility): Promise<Readable> {
    return this.client.getObject(this.bucketFor(visibility), key);
  }

  async deleteObject(key: string, visibility: StorageVisibility): Promise<void> {
    await this.client.removeObject(this.bucketFor(visibility), key);
  }

  getPublicUrl(key: string): string {
    return `${this.publicBaseUrl.replace(/\/$/, '')}/${key}`;
  }

  async healthCheck(): Promise<boolean> {
    try {
      return await this.client.bucketExists(this.privateBucket);
    } catch {
      return false;
    }
  }
}
