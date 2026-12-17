import { assertTransition, assertCollectable } from './custom-order-rules';
import type { CustomOrderTransitionDto } from './dto/custom-orders.dto';

const pending = {
  state: 'PENDING_PRODUCTION',
  paymentState: 'UNPAID',
  depositDue: 0n,
  deliveryMethod: 'PICKUP',
  balanceCollectedAt: null,
} as const;

describe('UC-22 custom order rules', () => {
  it('allows the shop to start only after a required deposit has been paid', () => {
    const command = { state: 'IN_PRODUCTION' } as const;
    expect(() => assertTransition(pending, command)).not.toThrow();
    const withDeposit = { ...pending, depositDue: 12750000n };
    expect(() => assertTransition(withDeposit, command)).toThrow(
      expect.objectContaining({ code: 'ERR-UC22-02' }),
    );
    expect(() =>
      assertTransition({ ...withDeposit, paymentState: 'DEPOSIT_PAID' }, command),
    ).not.toThrow();
  });

  it.each([
    ['PENDING_PRODUCTION', 'DELIVERED', 'PICKUP'],
    ['IN_PRODUCTION', 'SHIPPING', 'PICKUP'],
    ['IN_PRODUCTION', 'DELIVERED', 'SHOP_DELIVERY'],
    ['SHIPPING', 'IN_PRODUCTION', 'SHOP_DELIVERY'],
    ['SHIPPING', 'COMPLETED', 'SHOP_DELIVERY'],
    ['DELIVERED', 'DELIVERED', 'PICKUP'],
  ] as const)('blocks %s to %s for %s', (from, state, deliveryMethod) => {
    expect(() =>
      assertTransition(
        { ...pending, state: from, deliveryMethod },
        { state, ...(state === 'DELIVERED' ? { balanceCollected: false } : {}) },
      ),
    ).toThrow(expect.objectContaining({ code: 'ERR-UC22-01' }));
  });

  it.each(['COMPLETED', 'CANCELLED'])('cannot change the state of a %s order', (state) => {
    expect(() => assertTransition({ ...pending, state }, { state: 'IN_PRODUCTION' })).toThrow(
      expect.objectContaining({ code: 'ERR-UC22-03' }),
    );
  });

  it.each<CustomOrderTransitionDto>([
    { state: 'DELIVERED' },
    { state: 'DELIVERED', balanceCollected: false, shippingNote: 'Note' },
    { state: 'SHIPPING', balanceCollected: true },
    { state: 'COMPLETED', balanceCollected: false },
  ])('rejects missing collection choice or fields for another state: %p', (dto) => {
    const current = dto.state === 'COMPLETED' ? 'DELIVERED' : 'IN_PRODUCTION';
    const deliveryMethod = dto.state === 'SHIPPING' ? 'SHOP_DELIVERY' : 'PICKUP';
    expect(() => assertTransition({ ...pending, state: current, deliveryMethod }, dto)).toThrow(
      expect.objectContaining({ code: 'ERR-SYS-07' }),
    );
  });

  it('allows collecting a balance once, even after completion, but not before delivery or after cancellation', () => {
    expect(() => assertCollectable(pending)).toThrow(
      expect.objectContaining({ code: 'ERR-UC22-01' }),
    );
    expect(() => assertCollectable({ ...pending, state: 'CANCELLED' })).toThrow(
      expect.objectContaining({ code: 'ERR-UC22-03' }),
    );
    for (const state of ['DELIVERED', 'COMPLETED']) {
      expect(() => assertCollectable({ ...pending, state })).not.toThrow();
      expect(() =>
        assertCollectable({
          ...pending,
          state,
          balanceCollectedAt: new Date(),
          paymentState: 'PAID',
        }),
      ).toThrow();
    }
  });
});
