/** UC-02 moderation: API calls, types and labels for /admin/moderation. */
import { apiFetch } from './api-client';
import type { ApplicationImage, SellerApplicationStatus } from './seller-application';

export type ReviewStatus = Exclude<SellerApplicationStatus, 'DRAFT'>;
export type Decision = 'APPROVE' | 'REQUEST_REVISION' | 'REJECT';

export interface ApplicationListItem {
  id: string;
  status: ReviewStatus;
  shopName: string | null;
  applicant: { fullName: string; email: string };
  revision: number;
  isResubmission: boolean;
  submittedAt: string | null;
  decidedAt: string | null;
}

export interface ApplicationList {
  items: ApplicationListItem[];
  counts: Partial<Record<ReviewStatus, number>>;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface HistoryEntry {
  id: string;
  action: 'SUBMITTED' | 'RESUBMITTED' | ReviewStatus;
  revision: number;
  reason: string | null;
  actor: { fullName: string } | null;
  occurredAt: string;
}

export interface ApplicationDetail {
  id: string;
  status: ReviewStatus;
  revision: number;
  shopName: string | null;
  proposedAddress: string | null;
  startedYear: number | null;
  privatePhone: string | null;
  intro: string | null;
  decisionReason: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  reviewer: { fullName: string } | null;
  applicant: { id: string; fullName: string; email: string; phone: string | null };
  proofs: ApplicationImage[];
  photos: ApplicationImage[];
  shop: { id: string; slug: string; status: string } | null;
  history: HistoryEntry[];
}

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: 'Chờ duyệt',
  NEEDS_REVISION: 'Cần chỉnh sửa',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
};

export const STATUS_TONE: Record<ReviewStatus, 'info' | 'warning' | 'success' | 'danger'> = {
  PENDING: 'info',
  NEEDS_REVISION: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

export const HISTORY_LABEL: Record<HistoryEntry['action'], string> = {
  SUBMITTED: 'gửi hồ sơ',
  RESUBMITTED: 'gửi lại hồ sơ',
  PENDING: 'gửi hồ sơ',
  APPROVED: 'duyệt hồ sơ',
  NEEDS_REVISION: 'yêu cầu chỉnh sửa',
  REJECTED: 'từ chối hẳn',
};

export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const ERR_INVALID_REASON = 'ERR-UC02-01';
export const ERR_ALREADY_HANDLED = 'ERR-UC02-02';

export const listApplications = (status: ReviewStatus, page = 1) =>
  apiFetch<ApplicationList>(`/admin/applications?status=${status}&page=${page}&limit=20`);

export const getApplication = (id: string) =>
  apiFetch<ApplicationDetail>(`/admin/applications/${id}`);

export const decideApplication = (id: string, decision: Decision, reason?: string) =>
  apiFetch<ApplicationDetail>(`/admin/applications/${id}/decisions`, {
    method: 'POST',
    body: { decision, ...(reason !== undefined ? { reason } : {}) },
  });

export function formatDateTime(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
