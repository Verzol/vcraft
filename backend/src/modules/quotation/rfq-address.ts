import { listProvinces, resolveUnits } from '../order/address-units';

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Only accept codes from the buyer. Names come from the shared checkout catalogue. */
export function deliveryAddress(value: unknown, required: boolean, errors: string[]) {
  const fields = object(value);
  if (value != null && !fields) errors.push('recipientSnapshot');
  function field(key: string, valid: (s: string) => boolean) {
    const raw = fields?.[key];
    const s = typeof raw === 'string' ? raw.trim() : '';
    if (
      (raw != null && typeof raw !== 'string') ||
      (s ? !valid(s) || s.includes('\0') : required)
    ) {
      errors.push(key);
    }
    return s;
  }
  const provinceCode = field('provinceCode', (code) =>
    listProvinces().some((p) => p.code === code),
  );
  const wardCode = field('wardCode', (code) => !!resolveUnits(provinceCode, code));
  const phone = field('phone', (s) => /^0\d{9}$/.test(s));
  const addressDetail = field('addressDetail', (s) => Array.from(s).length <= 150);
  const region = resolveUnits(provinceCode, wardCode);
  return {
    provinceCode,
    wardCode,
    addressDetail,
    phone,
    provinceName:
      region?.provinceName ?? listProvinces().find((p) => p.code === provinceCode)?.name ?? '',
    wardName: region?.wardName ?? '',
  };
}

/** Do not re-resolve names on acceptance: the buyer's submitted address is an immutable snapshot. */
export function savedDelivery(value: unknown) {
  const o = object(value);
  if (!o) return null;
  const { fullName, phone, provinceCode, provinceName, wardCode, wardName, addressDetail } = o;
  if (
    typeof fullName !== 'string' ||
    !fullName ||
    typeof phone !== 'string' ||
    !phone ||
    typeof provinceCode !== 'string' ||
    !provinceCode ||
    typeof provinceName !== 'string' ||
    !provinceName ||
    typeof wardCode !== 'string' ||
    !wardCode ||
    typeof wardName !== 'string' ||
    !wardName ||
    typeof addressDetail !== 'string' ||
    !addressDetail
  )
    return null;
  return { fullName, phone, provinceCode, provinceName, wardCode, wardName, addressDetail };
}

/** Losing and undecided shops only need the region to calculate their own delivery fee. */
export function sellerAddress(value: unknown) {
  const o = object(value);
  return o && typeof o.provinceName === 'string' && typeof o.wardName === 'string'
    ? { provinceName: o.provinceName, wardName: o.wardName }
    : null;
}
