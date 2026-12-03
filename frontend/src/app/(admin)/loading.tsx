import { LoadingState } from '@/components/layout/loading-state';

export default function AdminLoading() {
  return <LoadingState size="section" label="Đang tải..." delayMs={180} />;
}
