import type { JournalEntries, JournalLotState } from '../trace/production-journal';

export type OrderJournalLot = JournalEntries & {
  id: string;
  name: string;
  categoryName: string;
  startDate: string;
  quantity: number;
  state: JournalLotState;
};

export function selectedJournalLot<T extends { id: string }>(
  lots: T[],
  selectedId: string | null,
): T | undefined {
  return lots.find((lot) => lot.id === selectedId) ?? lots[0];
}
