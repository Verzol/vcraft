import { ConfigService } from '@nestjs/config';
import { AccountType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { BusinessException } from '../../common/exceptions/business.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ProfileService } from './profile.service';

describe('ProfileService (UC-05)', () => {
  let service: ProfileService;
  let prisma: {
    account: { findUnique: jest.Mock; update: jest.Mock };
    session: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };

  const baseAccount = {
    id: 'acc-1',
    email: 'buyer@vcraft.vn',
    fullName: 'Nguyễn Văn Vinh',
    phone: '0912345678',
    accountType: AccountType.BUYER,
    adminStatus: null,
    adminGrants: [],
    shop: null,
    applications: [],
  };

  const config = {
    get: (_key: string, fallback: unknown) => (_key === 'BCRYPT_ROUNDS' ? 4 : fallback),
  } as unknown as ConfigService;

  beforeEach(() => {
    prisma = {
      account: { findUnique: jest.fn(), update: jest.fn() },
      session: { updateMany: jest.fn() },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    service = new ProfileService(prisma as unknown as PrismaService, config);
  });

  describe('updateProfile', () => {
    it('TC-5.1, TC-5.6: updates trimmed fullName and valid 10-digit phone without touching email', async () => {
      prisma.account.update.mockResolvedValue({
        ...baseAccount,
        fullName: 'Trần Minh Anh',
        phone: '0987654321',
      });
      prisma.account.findUnique.mockResolvedValue({
        ...baseAccount,
        fullName: 'Trần Minh Anh',
        phone: '0987654321',
      });

      const result = await service.updateProfile('acc-1', {
        fullName: '  Trần Minh Anh  ',
        phone: ' 0987654321 ',
      });

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'acc-1' },
        data: { fullName: 'Trần Minh Anh', phone: '0987654321' },
      });
      expect(result.fullName).toBe('Trần Minh Anh');
      expect(result.phone).toBe('0987654321');
      expect(result.email).toBe('buyer@vcraft.vn');
    });

    it('TC-5.10: allows clearing phone to null (optional for Admin and others)', async () => {
      prisma.account.update.mockResolvedValue({
        ...baseAccount,
        fullName: 'Cán bộ Kiểm duyệt',
        phone: null,
      });
      prisma.account.findUnique.mockResolvedValue({
        ...baseAccount,
        accountType: AccountType.ADMIN,
        fullName: 'Cán bộ Kiểm duyệt',
        phone: null,
      });

      const result = await service.updateProfile('acc-1', {
        fullName: 'Cán bộ Kiểm duyệt',
        phone: '   ',
      });

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'acc-1' },
        data: { fullName: 'Cán bộ Kiểm duyệt', phone: null },
      });
      expect(result.phone).toBeNull();
    });

    it('preserves existing phone when phone field is omitted', async () => {
      prisma.account.update.mockResolvedValue({ ...baseAccount, fullName: 'Tên mới' });
      prisma.account.findUnique.mockResolvedValue({ ...baseAccount, fullName: 'Tên mới' });

      await service.updateProfile('acc-1', { fullName: 'Tên mới' });

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'acc-1' },
        data: { fullName: 'Tên mới' },
      });
    });

    it.each([
      ['empty name', { fullName: '   ', phone: '0912345678' }, 'fullName'],
      ['name over 100 chars', { fullName: 'a'.repeat(101), phone: '0912345678' }, 'fullName'],
      ['9-digit phone', { fullName: 'Nguyễn Văn Vinh', phone: '091234567' }, 'phone'],
      ['11-digit phone', { fullName: 'Nguyễn Văn Vinh', phone: '09123456789' }, 'phone'],
      ['phone not starting with 0', { fullName: 'Nguyễn Văn Vinh', phone: '8412345678' }, 'phone'],
      ['non-numeric phone', { fullName: 'Nguyễn Văn Vinh', phone: '091234567a' }, 'phone'],
    ])(
      'TC-5.3: rejects %s with ERR-UC05-01 and leaves account untouched',
      async (_label, input, field) => {
        await expect(service.updateProfile('acc-1', input)).rejects.toMatchObject({
          code: 'ERR-UC05-01',
          details: { field },
        });
        expect(prisma.account.update).not.toHaveBeenCalled();
      },
    );
  });

  describe('changePassword', () => {
    const currentHash = bcrypt.hashSync('MatKhauCu1', 4);

    it('TC-5.2, TC-5.9: updates passwordHash and revokes all other sessions while keeping current session', async () => {
      prisma.account.findUnique.mockResolvedValue({ id: 'acc-1', passwordHash: currentHash });
      prisma.account.update.mockResolvedValue({ id: 'acc-1' });
      prisma.session.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.changePassword('acc-1', 'sess-current', {
        currentPassword: 'MatKhauCu1',
        newPassword: 'MatKhauMoi2',
        confirmPassword: 'MatKhauMoi2',
      });

      expect(result).toEqual({ ok: true });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);

      const updateArg = prisma.account.update.mock.calls[0][0];
      expect(updateArg.where).toEqual({ id: 'acc-1' });
      expect(updateArg.data.failedLoginAttempts).toBe(0);
      expect(updateArg.data.lockedUntil).toBeNull();
      expect(bcrypt.compareSync('MatKhauMoi2', updateArg.data.passwordHash)).toBe(true);

      const sessionArg = prisma.session.updateMany.mock.calls[0][0];
      expect(sessionArg.where).toEqual({
        accountId: 'acc-1',
        revokedAt: null,
        id: { not: 'sess-current' },
      });
      expect(sessionArg.data.revokedAt).toBeInstanceOf(Date);
    });

    it('TC-5.4: rejects wrong current password with ERR-UC05-02', async () => {
      prisma.account.findUnique.mockResolvedValue({ id: 'acc-1', passwordHash: currentHash });

      await expect(
        service.changePassword('acc-1', 'sess-current', {
          currentPassword: 'SaiMatKhau1',
          newPassword: 'MatKhauMoi2',
          confirmPassword: 'MatKhauMoi2',
        }),
      ).rejects.toMatchObject({
        code: 'ERR-UC05-02',
        details: { field: 'currentPassword' },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('TC-5.4: rejects account without local passwordHash with ERR-UC05-02', async () => {
      prisma.account.findUnique.mockResolvedValue({ id: 'acc-1', passwordHash: null });

      await expect(
        service.changePassword('acc-1', 'sess-current', {
          currentPassword: 'MatKhauCu1',
          newPassword: 'MatKhauMoi2',
          confirmPassword: 'MatKhauMoi2',
        }),
      ).rejects.toBeInstanceOf(BusinessException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it.each([
      ['too short', 'Abc123', 'Abc123', 'newPassword'],
      ['missing digit', 'KhongCoSo', 'KhongCoSo', 'newPassword'],
      ['missing letter', '12345678', '12345678', 'newPassword'],
      ['over 64 chars', `${'a'.repeat(64)}1`, `${'a'.repeat(64)}1`, 'newPassword'],
      ['confirm mismatch', 'MatKhauMoi2', 'MatKhauKhac3', 'confirmPassword'],
    ])(
      'TC-5.5: rejects invalid new password (%s) with ERR-UC05-03',
      async (_label, newPassword, confirmPassword, field) => {
        prisma.account.findUnique.mockResolvedValue({ id: 'acc-1', passwordHash: currentHash });

        await expect(
          service.changePassword('acc-1', 'sess-current', {
            currentPassword: 'MatKhauCu1',
            newPassword,
            confirmPassword,
          }),
        ).rejects.toMatchObject({
          code: 'ERR-UC05-03',
          details: { field },
        });
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );
  });
});
