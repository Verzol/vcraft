import { resolveUnits } from './address-units';
import { validateRecipient } from './checkout.service';
import { RecipientDto } from './dto/checkout.dto';

const recipient = (patch: Partial<Record<keyof RecipientDto, unknown>> = {}) =>
  ({
    fullName: ' Nguyễn Văn A ',
    phone: '0912345678',
    provinceCode: '01',
    wardCode: '00004',
    addressDetail: 'Số 12, ngõ 5',
    ...patch,
  }) as RecipientDto;

const fieldOf = (fn: () => unknown) => {
  try {
    fn();
    return 'ok';
  } catch (e) {
    const err = e as { code: string; details: { field: string } };
    return `${err.code}:${err.details.field}`;
  }
};

describe('UC-31 recipient (Data Fields, Alt-06)', () => {
  it('TC-31.1: keeps a trimmed name and resolves province and ward names for delivery', () => {
    expect(validateRecipient(recipient(), 'SHOP_DELIVERY')).toEqual({
      fullName: 'Nguyễn Văn A',
      phone: '0912345678',
      provinceCode: '01',
      provinceName: 'Thành phố Hà Nội',
      wardCode: '00004',
      wardName: 'Phường Ba Đình',
      addressDetail: 'Số 12, ngõ 5',
    });
  });

  it('TC-31.2: pickup needs no address and stores none', () => {
    expect(
      validateRecipient(recipient({ provinceCode: undefined, wardCode: 'x' }), 'PICKUP'),
    ).toEqual({
      fullName: 'Nguyễn Văn A',
      phone: '0912345678',
    });
  });

  it.each([
    [{ fullName: '   ' }, 'fullName'],
    [{ fullName: 'A'.repeat(101) }, 'fullName'],
    [{ phone: '091234567' }, 'phone'],
    [{ phone: '8412345678' }, 'phone'],
    [{ phone: 912345678 }, 'phone'],
    [{ provinceCode: '' }, 'provinceCode'],
    [{ wardCode: '99999' }, 'wardCode'],
    [{ provinceCode: '79', wardCode: '00004' }, 'wardCode'],
    [{ addressDetail: 'Số 1' }, 'addressDetail'],
    [{ addressDetail: 'x'.repeat(256) }, 'addressDetail'],
  ])('TC-31.12: %p is refused with ERR-UC31-02 on %s', (patch, field) => {
    expect(fieldOf(() => validateRecipient(recipient(patch), 'SHOP_DELIVERY'))).toBe(
      `ERR-UC31-02:${field}`,
    );
  });

  it('address units are the two-level list in force from 2025-07-01', () => {
    expect(resolveUnits('01', '10030')?.wardName).toBe('Xã Phú Nghĩa');
    expect(resolveUnits('01', 'nope')).toBeNull();
  });
});
