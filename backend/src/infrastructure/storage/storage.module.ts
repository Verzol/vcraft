import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GcsStorageService } from './gcs-storage.service';
import { MinioStorageService } from './minio-storage.service';
import { STORAGE_SERVICE } from './storage.interface';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_SERVICE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('STORAGE_DRIVER') === 'gcs'
          ? new GcsStorageService(config)
          : new MinioStorageService(config),
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
