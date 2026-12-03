import { LoadingState } from '@/components/layout/loading-state';

export default function StorefrontLoading() {
  return <LoadingState size="section" label="Đang tải..." delayMs={180} />;
}
