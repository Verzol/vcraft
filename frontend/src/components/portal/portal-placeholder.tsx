import { Construction } from 'lucide-react';
import { EmptyState } from '@/components/arc/empty-state/empty-state';

/** Shared placeholder for portal sidebar routes whose use case is scheduled in Step 1.2 / Phase 2. */
export function PortalPlaceholder({
  title,
  description,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="mt-1 text-[14px] text-[var(--text-secondary)]">{description}</p>
      </div>
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-surface)]">
        <EmptyState
          icon={<Construction size={20} strokeWidth={1.5} />}
          title={emptyTitle}
          description={emptyDescription}
        />
      </div>
    </div>
  );
}
