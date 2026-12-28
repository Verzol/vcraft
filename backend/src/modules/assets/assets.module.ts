import { Module } from '@nestjs/common';
import { AssetAccessPolicy } from './asset-access.policy';
import { AssetsController } from './assets.controller';
import { AssetsScheduler } from './assets.scheduler';
import { AssetsService } from './assets.service';

@Module({
  controllers: [AssetsController],
  providers: [AssetsService, AssetAccessPolicy, AssetsScheduler],
  exports: [AssetsService],
})
export class AssetsModule {}
