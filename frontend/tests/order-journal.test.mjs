import test from 'node:test';
import assert from 'node:assert/strict';
import { selectedJournalLot } from '../src/components/storefront/rfq/order-journal-model.ts';

const first = { id: 'lot-a', name: 'Lô đan' };
const second = { id: 'lot-b', name: 'Lô đan' };

test('TC-24.1 | show the first returned lot until the buyer chooses another', () => {
  assert.equal(selectedJournalLot([first, second], null), first);
});

test('TC-24.2 | keep the chosen lot by id, even when names match or rows reorder', () => {
  assert.equal(selectedJournalLot([second, first], first.id), first);
  assert.equal(selectedJournalLot([first, second], second.id), second);
});

test('TC-24.3 | never retain a lot that is no longer in the response', () => {
  assert.equal(selectedJournalLot([first], second.id), first);
  assert.equal(selectedJournalLot([], second.id), undefined);
});
