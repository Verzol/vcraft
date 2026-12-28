import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';
import { AssetsService } from './assets.service';

/** Background jobs of the assets module. */
@Injectable()
export class AssetsScheduler {
  constructor(private readonly assets: AssetsService) {}

  /** Removes unattached uploads older than 24 hours (UC-17 / data-dictionary `assets`). */
  @ScheduledJob({ name: 'assets.delete-orphans', schedule: 'daily-0200' })
  async deleteOrphans() {
    await this.assets.deleteOrphans();
  }
}
