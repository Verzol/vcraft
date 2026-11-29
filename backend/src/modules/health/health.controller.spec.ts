import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const queryRaw = jest.fn();
  const storageHealth = jest.fn();
  const res = { status: jest.fn() };
  let controller: HealthController;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: { $queryRaw: queryRaw } },
        { provide: STORAGE_SERVICE, useValue: { healthCheck: storageHealth } },
      ],
    }).compile();
    controller = module.get(HealthController);
  });

  it('liveness needs no dependency', () => {
    expect(controller.live().status).toBe('ok');
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('readiness is ok when database and storage are up', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    storageHealth.mockResolvedValue(true);
    const result = await controller.ready(res as never);
    expect(result).toMatchObject({
      status: 'ok',
      database: 'up',
      storage: 'up',
    });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('readiness returns 503 when the database is down', async () => {
    queryRaw.mockRejectedValue(new Error('connection refused'));
    storageHealth.mockResolvedValue(true);
    const result = await controller.ready(res as never);
    expect(result).toMatchObject({ status: 'degraded', database: 'down' });
    expect(res.status).toHaveBeenCalledWith(503);
  });
});
