import { Module } from '@nestjs/common';
import { AssetAccessPolicy } from './asset-access.policy';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';

@Module({
  controllers: [AssetsController],
  providers: [AssetsService, AssetAccessPolicy],
  exports: [AssetsService],
})
export class AssetsModule {}
