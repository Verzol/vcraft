import { ExecutionContext, HttpStatus, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { AccountType, AdminStatus, PermissionGroup } from '@prisma/client';
import { AuthenticatedUser, IS_PUBLIC_KEY } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { AuthError } from '../../common/exceptions/error-codes';
import { RbacGuard } from '../../common/guards/rbac.guard';
import {
  AdminCategoriesController,
  CategoriesController,
  CategoryAccessFilter,
} from './categories.controller';

const reflector = new Reflector();
const guard = new RbacGuard(reflector);
const filter = new CategoryAccessFilter();

function access(
  handler: 'list' | 'create' | 'update',
  accountType: AccountType,
  adminGrants: PermissionGroup[] = [],
) {
  const user: Partial<AuthenticatedUser> = {
    accountType,
    adminStatus: AdminStatus.ACTIVE,
    adminGrants,
  };
  const context = {
    getHandler: () => AdminCategoriesController.prototype[handler],
    getClass: () => AdminCategoriesController,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
  try {
    return guard.canActivate(context);
  } catch (error) {
    return filter.toErrorResponse(error);
  }
}

describe('UC-12 route permissions', () => {
  it('keeps the published list public and exposes no delete operation (AC-08/09)', () => {
    expect(reflector.get(IS_PUBLIC_KEY, CategoriesController.prototype.list)).toBe(true);
    for (const controller of [CategoriesController, AdminCategoriesController]) {
      const methods = Object.getOwnPropertyNames(controller.prototype)
        .filter((key) => key !== 'constructor')
        .map((key) => Reflect.getMetadata(METHOD_METADATA, Reflect.get(controller.prototype, key)));
      expect(methods).not.toContain(RequestMethod.DELETE);
    }
  });

  it.each(['list', 'create', 'update'] as const)(
    'restricts %s to catalog admins (AC-07)',
    (handler) => {
      expect(access(handler, AccountType.SUPER_ADMIN)).toBe(true);
      expect(access(handler, AccountType.ADMIN, [PermissionGroup.MODERATION_CATALOG])).toBe(true);
      for (const type of [AccountType.BUYER, AccountType.ARTISAN, AccountType.ADMIN]) {
        expect(access(handler, type, [PermissionGroup.NEWS])).toEqual({
          status: 403,
          body: { code: 'ERR-UC12-03', message: 'Bạn không có quyền thực hiện thao tác này.' },
        });
      }
    },
  );

  it('preserves authentication failures instead of masking them with a UC-12 denial', () => {
    const expired = new BusinessException(
      AuthError.SESSION_EXPIRED,
      'Hết phiên.',
      HttpStatus.UNAUTHORIZED,
    );
    expect(filter.toErrorResponse(expired)).toMatchObject({
      status: 401,
      body: { code: AuthError.SESSION_EXPIRED },
    });
  });
});
