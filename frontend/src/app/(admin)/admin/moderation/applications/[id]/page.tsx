import type { Metadata } from 'next';
import { ApplicationReview } from '@/components/portal/moderation/application-review';

export const metadata: Metadata = { title: 'Chi tiết hồ sơ · Ban Quản lý' };

/** UC-02 steps 2-7 — Chi tiết hồ sơ, minh chứng, lịch sử và quyết định. */
export default async function ApplicationReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ApplicationReview id={id} />;
}
