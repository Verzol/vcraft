import { NotificationArea, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmitEventInput, OutboxService } from './outbox.service';

function makeInput(overrides: Partial<EmitEventInput> = {}): EmitEventInput {
  return {
    kind: 'RFQ_SUBMITTED',
    subjectType: 'RFQ',
    subjectId: 'rfq-1',
    operationKey: 'rfq:rfq-1:submit',
    actorId: 'buyer-1',
    recipients: [
      {
        userId: 'buyer-1',
        area: NotificationArea.BUYER,
        template: 'NT-UC18-01',
        title: 'Yêu cầu đã gửi',
        body: 'Yêu cầu báo giá đã được gửi.',
      },
      {
        userId: 'artisan-1',
        area: NotificationArea.SELLER,
        template: 'NT-UC18-01',
        title: 'Có yêu cầu báo giá mới',
        body: 'Bạn có một yêu cầu báo giá mới.',
      },
    ],
    ...overrides,
  };
}

function createHarness() {
  const upsert = jest.fn().mockResolvedValue({});
  const transaction = { event: { upsert } } as unknown as Prisma.TransactionClient;
  const prisma = {} as PrismaService;
  const service = new OutboxService(prisma);

  return { service, upsert, transaction };
}

describe('OutboxService', () => {
  it('filters the actor from the recipient snapshot', async () => {
    const { service, upsert, transaction } = createHarness();

    await service.emit(transaction, makeInput());

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          recipientsSnapshot: [expect.objectContaining({ userId: 'artisan-1' })],
        }),
      }),
    );
  });

  it('keeps all recipients when the event has no actor', async () => {
    const { service, upsert, transaction } = createHarness();

    await service.emit(transaction, makeInput({ actorId: null }));

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          recipientsSnapshot: [
            expect.objectContaining({ userId: 'buyer-1' }),
            expect.objectContaining({ userId: 'artisan-1' }),
          ],
        }),
      }),
    );
  });

  it('writes the event without runtime validation of recipient fields', async () => {
    const { service, upsert, transaction } = createHarness();
    const recipients = [
      {
        userId: 'artisan-1',
        area: NotificationArea.SELLER,
        template: undefined,
        title: undefined,
        body: undefined,
      },
    ] as unknown as EmitEventInput['recipients'];

    await service.emit(transaction, makeInput({ actorId: null, recipients }));

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ recipientsSnapshot: recipients }),
      }),
    );
  });
});
