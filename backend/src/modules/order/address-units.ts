import units from '../../common/data/vn-admin-units.json';

/** Two-level administrative units in force from 2025-07-01: province, then ward (no district). */
export interface Province {
  code: string;
  name: string;
  wards: [code: string, name: string][];
}

const PROVINCES = units as Province[];
const BY_CODE = new Map(PROVINCES.map((p) => [p.code, p]));

export function listProvinces(): Province[] {
  return PROVINCES;
}

/** Province and ward names for valid codes where the ward belongs to the province; otherwise null. */
export function resolveUnits(provinceCode: string, wardCode: string) {
  const province = BY_CODE.get(provinceCode);
  const ward = province?.wards.find(([code]) => code === wardCode);
  if (!province || !ward) return null;
  return { provinceCode, provinceName: province.name, wardCode, wardName: ward[1] };
}

export function isProvince(code: string) {
  return BY_CODE.has(code);
}
