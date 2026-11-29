import { Readable } from 'stream';

export type StorageVisibility = 'public' | 'private';

export interface UploadObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
  visibility: StorageVisibility;
}

/**
 * Port for object storage. Implementations: MinioStorageService (local), GcsStorageService (prod),
 * selected by STORAGE_DRIVER. Feature code depends only on this interface via STORAGE_SERVICE.
 */
export interface IStorageService {
  putObject(input: UploadObjectInput): Promise<void>;
  getObjectStream(key: string, visibility: StorageVisibility): Promise<Readable>;
  deleteObject(key: string, visibility: StorageVisibility): Promise<void>;
  getPublicUrl(key: string): string;
  /** True when the private bucket is reachable; used by the readiness probe. */
  healthCheck(): Promise<boolean>;
}

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');
