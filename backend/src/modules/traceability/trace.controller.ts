import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { TraceService } from './trace.service';

@ApiTags('Traceability')
@Controller('trace')
export class TraceController {
  constructor(private readonly trace: TraceService) {}

  @Get(':qrToken')
  @Public()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Public production history by QR token (UC-17)' })
  detail(@Param('qrToken') qrToken: string) {
    return this.trace.detail(qrToken);
  }
}
