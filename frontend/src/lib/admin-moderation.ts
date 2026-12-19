/** UC-02 Alt-05, Alt-06: workshop change requests and certificates for /admin/moderation. */
import { apiFetch } from './api-client';
import { buildAreaUrl } from './area-url';
import type { ApplicationImage } from './seller-application';

export type ModerationType = 'applications' | 'shop-changes' | 'certificates';

export const MODERATION_TYPES: { value: ModerationType; label: string }[] = [
  { value: 'applications', label: 'Hồ sơ bán hàng' },
  { value: 'shop-changes', label: 'Đổi thông tin xưởng' },
  { value: 'certificates', label: 'Chứng nhận của xưởng' },
];

export type ChangeStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ChangeKind = 'NAME' | 'ADDRESS';

export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
};
export const CHANGE_KIND_LABEL: Record<ChangeKind, string> = {
  NAME: 'Tên xưởng',
  ADDRESS: 'Địa chỉ',
};

export interface ShopFields {
  name: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface ShopChangeItem {
  id: string;
  status: ChangeStatus;
  kinds: ChangeKind[];
  shop: { id: string; name: string; slug: string };
  owner: { fullName: string; email: string };
  createdAt: string;
  decidedAt: string | null;
}

export interface ShopChangeDetail extends ShopChangeItem {
  current: ShopFields;
  proposed: ShopFields;
  reason: string | null;
  reviewer: { fullName: string } | null;
  history: ShopChangeDetail[];
}

export type Verification = 'SELF_PROVIDED' | 'VERIFIED';
export const VERIFICATION_LABEL: Record<Verification, string> = {
  SELF_PROVIDED: 'Do xưởng cung cấp',
  VERIFIED: 'BQL đã xác minh',
};

export interface CertificateItem {
  id: string;
  title: string;
  verification: Verification;
  version: number;
  shop: { id: string; name: string; slug: string };
  verifier: { fullName: string } | null;
  verifiedAt: string | null;
  updatedAt: string;
  images: ApplicationImage[];
}

export const shopChangeHref = (id: string) =>
  buildAreaUrl('ADMIN', `/moderation/shop-changes/${id}`);
export const moderationHref = (type: ModerationType) =>
  buildAreaUrl('ADMIN', type === 'applications' ? '/moderation' : `/moderation?type=${type}`);

export const listShopChanges = (status: ChangeStatus) =>
  apiFetch<{ items: ShopChangeItem[]; counts: Partial<Record<ChangeStatus, number>> }>(
    `/admin/shop-changes?status=${status}`,
  );

export const getShopChange = (id: string) =>
  apiFetch<ShopChangeDetail>(`/admin/shop-changes/${id}`);

export const decideShopChange = (id: string, decision: 'APPROVE' | 'REJECT', reason?: string) =>
  apiFetch<ShopChangeDetail>(`/admin/shop-changes/${id}/decisions`, {
    method: 'POST',
    body: { decision, ...(reason !== undefined ? { reason } : {}) },
  });

export const listCertificates = (verification: Verification) =>
  apiFetch<{ items: CertificateItem[]; counts: Partial<Record<Verification, number>> }>(
    `/admin/certificates?verification=${verification}`,
  );

export const verifyCertificate = (id: string, version: number) =>
  apiFetch<{ id: string; verification: Verification }>(`/admin/certificates/${id}/verify`, {
    method: 'POST',
    body: { version },
  });

/** Google Maps link for a pin, until the shared map preview (UC-25/26) draws one. */
export const mapsHref = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
