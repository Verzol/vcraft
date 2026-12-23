import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  OptionalAuth,
} from '../../common/decorators/auth.decorators';
import { MAX_ASSET_BYTES } from './asset.constants';
import { AssetsService, AssetView } from './assets.service';
import { UploadAssetDto } from './dto/upload-asset.dto';

@ApiTags('Assets')
@Controller('assets')
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Post('upload')
  @ApiOperation({
    summary: 'Upload ảnh (tự sinh thumbnail WebP) hoặc tệp đính kèm',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadAssetDto })
  // Busboy signals truncation on equality. Buffer at most one extra byte so
  // an image of exactly 10 MiB reaches the service's inclusive size check.
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ASSET_BYTES + 1, files: 1 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadAssetDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AssetView> {
    return this.assetsService.uploadAsset(file, dto, user);
  }

  @Get(':id/content')
  @OptionalAuth()
  @ApiOperation({ summary: 'Tải ảnh/tệp có kiểm tra phiên & quyền truy cập' })
  @ApiQuery({ name: 'variant', required: false, enum: ['thumb'] })
  async getContent(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND }))
    id: string,
    @Query('variant') variant: string | undefined,
    @CurrentUser() user: AuthenticatedUser | null,
    @Res() res: Response,
  ): Promise<void> {
    const { asset, mime, stream } = await this.assetsService.openForRead(id, variant, user);
    const isImage = mime.startsWith('image/');
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    // RFC 6266 / 5987: ASCII fallback + UTF-8 name so Vietnamese file names survive every browser.
    const asciiName = asset.originalFilename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    res.setHeader(
      'Content-Disposition',
      `${isImage ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(asset.originalFilename)}`,
    );
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  }
}
