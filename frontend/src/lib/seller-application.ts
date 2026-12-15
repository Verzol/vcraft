/** UC-01 seller application: API calls, field rules and status copy shared by /become-seller pages. */
import type { CurrentUserProfile } from '@/components/providers/auth-provider';
import { apiFetch } from './api-client';

export type SellerApplicationStatus =
  'DRAFT' | 'PENDING' | 'NEEDS_REVISION' | 'APPROVED' | 'REJECTED';

export interface ApplicationImage {
  id: string;
  originalFilename: string;
  size: number;
  url: string;
  thumbnailUrl: string | null;
}

export interface SellerApplication {
  id: string;
  status: SellerApplicationStatus;
  revision: number;
  shopName: string | null;
  proposedAddress: string | null;
  startedYear: number | null;
  privatePhone: string | null;
  intro: string | null;
  decisionReason: string | null;
  createdAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
  proofs: ApplicationImage[];
  photos: ApplicationImage[];
}

export interface SellerApplicationState {
  account: { fullName: string; email: string; phone: string | null };
  application: SellerApplication | null;
}

export interface SellerApplicationInput {
  shopName?: string;
  proposedAddress?: string;
  startedYear?: number | null;
  privatePhone?: string;
  intro?: string;
  proofAssetIds?: string[];
  photoAssetIds?: string[];
}

/** UC-01 Data Fields. */
export const LIMITS = {
  shopName: 150,
  proposedAddress: 200,
  privatePhone: 10,
  intro: 500,
  proofs: 5,
  photos: 10,
  imageBytes: 10 * 1024 * 1024,
} as const;
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
export const MIN_STARTED_YEAR = 1900;

export const ERR = {
  ALREADY_SUBMITTED: 'ERR-UC01-01',
  MISSING_PROOF: 'ERR-UC01-02',
  INVALID_IMAGE: 'ERR-UC01-03',
  INVALID_INFO: 'ERR-UC01-04',
} as const;

export const MESSAGES = {
  [ERR.ALREADY_SUBMITTED]: 'Bạn đã có hồ sơ bán hàng. Mỗi tài khoản chỉ được gửi một hồ sơ.',
  [ERR.MISSING_PROOF]: 'Vui lòng tải lên ít nhất một giấy tờ minh chứng hộ làng nghề.',
  [ERR.INVALID_IMAGE]: 'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB.',
  [ERR.INVALID_INFO]: 'Vui lòng kiểm tra lại các trường được đánh dấu.',
} as const;

export const getSellerApplication = () =>
  apiFetch<SellerApplicationState>('/me/seller-applications');

export const saveSellerDraft = (input: SellerApplicationInput) =>
  apiFetch<{ application: SellerApplication }>('/me/seller-applications/draft', {
    method: 'PUT',
    body: input,
  });

export const submitSellerApplication = (input: SellerApplicationInput) =>
  apiFetch<{ application: SellerApplication }>('/me/seller-applications', {
    method: 'POST',
    body: input,
  });

/** Uploads one proof or workshop photo; the draft save afterwards attaches it to the application. */
export async function uploadApplicationImage(
  file: File,
  purpose: 'PROOF' | 'GALLERY',
  signal?: AbortSignal,
) {
  const form = new FormData();
  form.append('file', file);
  form.append('ownerKind', 'APPLICATION');
  form.append('purpose', purpose);
  return apiFetch<ApplicationImage>('/assets/upload', {
    method: 'POST',
    body: form,
    signal,
  });
}

export type FieldErrors = Partial<
  Record<'shopName' | 'proposedAddress' | 'privatePhone' | 'startedYear', string>
>;

/** Same rules as SellerApplicationService.submitFields, with the inline copy for each field. */
export function validateInfo(v: {
  shopName: string;
  proposedAddress: string;
  privatePhone: string;
  startedYear: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (!v.shopName.trim()) errors.shopName = 'Nhập tên xưởng.';
  if (!v.proposedAddress.trim()) errors.proposedAddress = 'Nhập địa chỉ xưởng trong làng.';
  const phone = v.privatePhone.trim();
  if (!phone) errors.privatePhone = 'Nhập số điện thoại liên hệ.';
  else if (!/^0\d{9}$/.test(phone))
    errors.privatePhone = 'Số di động Việt Nam gồm 10 chữ số, bắt đầu bằng 0.';
  const year = v.startedYear.trim();
  if (year) {
    const n = Number(year);
    if (!/^\d{4}$/.test(year) || n < MIN_STARTED_YEAR || n > new Date().getFullYear()) {
      errors.startedYear = `Năm từ ${MIN_STARTED_YEAR} đến ${new Date().getFullYear()}.`;
    }
  }
  return errors;
}

/** Server field codes (`required` / `invalid`) mapped to the same inline copy. */
export function serverFieldErrors(fields: Record<string, string> | undefined): FieldErrors {
  if (!fields) return {};
  return validateInfo({
    shopName: fields.shopName ? '' : 'x',
    proposedAddress: fields.proposedAddress ? '' : 'x',
    privatePhone:
      fields.privatePhone === 'required' ? '' : fields.privatePhone ? '1' : '0123456789',
    startedYear: fields.startedYear ? '1' : '',
  });
}

export function formatDate(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** UC-01 BR-7: the header entry to selling, named after where the account is; none for Admin. */
export function sellerEntry(
  user: Pick<
    CurrentUserProfile,
    'accountType' | 'shopId' | 'sellerApplicationStatus' | 'hasSellerDraft'
  > | null,
): { label: string; href: string } | null {
  if (!user) return { label: 'Bán hàng cùng vCraft', href: '/become-seller' };
  if (user.accountType === 'ADMIN' || user.accountType === 'SUPER_ADMIN') return null;
  if (user.accountType === 'ARTISAN' && user.shopId)
    return { label: 'Kênh người bán', href: '/seller' };
  if (user.sellerApplicationStatus) return { label: 'Trạng thái hồ sơ', href: '/become-seller' };
  if (user.hasSellerDraft) return { label: 'Tiếp tục hồ sơ', href: '/become-seller' };
  return { label: 'Bán hàng cùng vCraft', href: '/become-seller' };
}
