import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Lock rows in deterministic ID order using SELECT ... FOR UPDATE
   * to prevent deadlocks during concurrent checkout / quote acceptance / lot updates.
   */
  async lockRowsByIds(
    tx: Prisma.TransactionClient,
    tableName: 'products' | 'orders' | 'rfqs' | 'lots' | 'applications' | 'shop_changes',
    ids: string[],
  ): Promise<void> {
    if (!ids.length) return;
    const sortedUniqueIds = Array.from(new Set(ids)).sort();
    await tx.$queryRawUnsafe(
      `SELECT id FROM "${tableName}" WHERE id = ANY($1::uuid[]) ORDER BY id ASC FOR UPDATE`,
      sortedUniqueIds,
    );
  }
}
