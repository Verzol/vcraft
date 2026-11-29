import { Controller, Get, HttpStatus, Inject, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { IStorageService, STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
  ) {}

  /** Liveness: the process answers. No dependencies, so a DB blip never restarts healthy instances. */
  @Get()
  @ApiOperation({ summary: 'Liveness — tiến trình API còn phản hồi' })
  live() {
    return {
      status: 'ok',
      service: 'vcraft-backend',
      timestamp: new Date().toISOString(),
    };
  }

  /** Readiness: database and object storage reachable. 503 when either is down. */
  @Get('ready')
  @ApiOperation({
    summary: 'Readiness — kiểm tra PostgreSQL và Object Storage',
  })
  async ready(@Res({ passthrough: true }) res: Response) {
    const [database, storage] = await Promise.all([
      this.checkDatabase(),
      this.storage.healthCheck(),
    ]);
    const ok = database && storage;
    if (!ok) res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ok ? 'ok' : 'degraded',
      service: 'vcraft-backend',
      database: database ? 'up' : 'down',
      storage: storage ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDatabase(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
