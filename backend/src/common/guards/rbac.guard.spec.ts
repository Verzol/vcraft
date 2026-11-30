import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountType, ApplicationStatus } from '@prisma/client';
import { AuthenticatedUser, REQUIRE_SELLER_KEY } from '../decorators/auth.decorators';
import { BusinessException } from '../exceptions/business.exception';
import { RbacGuard } from './rbac.guard';

const buyer = (overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser => ({
  id: 'u-1',
  email: 'buyer@vcraft.vn',
  fullName: 'Buyer',
  accountType: AccountType.BUYER,
  adminStatus: null,
  adminGrants: [],
  shopId: null,
  sellerApplicationStatus: null,
  sessionId: 's-1',
  ...overrides,
});

/** Runs the guard on a @RequireSeller() route and returns the error code, or 'OK'. */
function sellerRouteCode(user: AuthenticatedUser): string {
  const reflector = {
    getAllAndOverride: (key: string) => (key === REQUIRE_SELLER_KEY ? true : undefined),
  } as unknown as Reflector;
  const context = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
  try {
    new RbacGuard(reflector).canActivate(context);
    return 'OK';
  } catch (err) {
    return (err as BusinessException).code;
  }
}

describe('RbacGuard seller routes (UC-04 Alt-04, Alt-05)', () => {
  it('TC-4.5: buyer without an application gets ERR-UC04-03', () => {
    expect(sellerRouteCode(buyer())).toBe('ERR-UC04-03');
  });

  it.each([
    ApplicationStatus.PENDING,
    ApplicationStatus.NEEDS_REVISION,
    ApplicationStatus.REJECTED,
  ])('TC-4.6: buyer with a %s application gets ERR-UC04-04', (status) => {
    expect(sellerRouteCode(buyer({ sellerApplicationStatus: status }))).toBe('ERR-UC04-04');
  });

  it('approved artisan with a shop passes', () => {
    const artisan = buyer({
      accountType: AccountType.ARTISAN,
      shopId: 'shop-1',
      sellerApplicationStatus: ApplicationStatus.APPROVED,
    });
    expect(sellerRouteCode(artisan)).toBe('OK');
  });
});
