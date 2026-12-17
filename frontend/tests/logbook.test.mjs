import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validSelection,
  validateField,
  resolveImages,
  alreadyApplied,
  lockMessage,
} from '../src/components/portal/lots/logbook.ts';

const date = '2025-05-01';
const values = { title: 'Cắt mây', body: 'Cắt theo khuôn', stepDate: date };
const present = { id: '1', preview: '/thumb/1' };
const picked = (name) => ({
  file: new File(['test'], name, { type: 'image/jpeg' }),
  preview: name,
});
const lot = { steps: [], corrections: [{ id: 'old', body: 'Tre' }] };

test('rejects empty text, length overflow and invalid dates without truncating values', () => {
  assert.ok(validateField('title', '  ', date));
  assert.ok(validateField('title', 'a'.repeat(101), date));
  assert.ok(validateField('body', 'a'.repeat(1001), date));
  assert.ok(validateField('body', 'a\0', date));
  assert.ok(validateField('stepDate', '2025-04-30', date));
  assert.ok(validateField('stepDate', '2025-06-31', date));
  assert.ok(validateField('stepDate', '3000-01-01', date));
  assert.equal(validateField('body', 'a'.repeat(1000), date), '');
  assert.equal(validateField('stepDate', date, date), '');
});

test('accepts only nonempty JPG, PNG, WebP up to the inclusive size and gallery limits', () => {
  const photo = { type: 'image/png', size: 10 * 1024 * 1024 };
  assert.ok(validSelection(7, [photo, { ...photo, type: 'image/webp' }, picked('a').file]));
  assert.equal(validSelection(10, [photo]), false);
  assert.equal(validSelection(0, [{ ...photo, type: 'application/pdf' }]), false);
  assert.equal(validSelection(0, [{ ...photo, size: photo.size + 1 }]), false);
  assert.equal(validSelection(0, [{ ...photo, size: 0 }]), false);
});

test('retry keeps the existing gallery order and does not upload a successful photo twice', async () => {
  const photos = [present, picked('a'), picked('b')];
  const cache = new WeakMap();
  const calls = [];
  const upload = async (file) => {
    calls.push(file.name);
    if (calls.length === 2) throw new Error('offline');
    return file.name;
  };
  await assert.rejects(resolveImages(photos, cache, upload), /offline/);
  assert.deepEqual(await resolveImages(photos, cache, upload), ['1', 'a', 'b']);
  assert.deepEqual(calls, ['a', 'b', 'b']);
});

test('a lost response is reconciled against new matching entries, not an old identical correction', () => {
  const added = { ...lot, corrections: [...lot.corrections, { id: 'new', body: 'Tre' }] };
  const note = { kind: 'correction' };
  assert.equal(alreadyApplied(lot, lot, note, { body: 'Tre' }), false);
  assert.equal(alreadyApplied(lot, added, note, { body: 'Tre' }), true);
  const step = { ...values, id: 's', images: [present] };
  const now = { ...lot, steps: [step] };
  assert.equal(alreadyApplied(lot, now, { kind: 'create' }, { ...values, imageIds: ['1'] }), true);
  assert.equal(alreadyApplied(lot, now, { kind: 'create' }, { ...values, imageIds: ['2'] }), false);
  assert.equal(alreadyApplied(now, lot, { kind: 'delete', step }), true);
  assert.equal(alreadyApplied(now, now, { kind: 'edit', step }, { body: 'Mới' }), false);
});

test('locked actions explain how to reopen, correct or update a step directly', () => {
  for (const kind of ['create', 'edit', 'delete']) {
    assert.equal(lockMessage('IN_PROGRESS', kind), '');
    assert.match(lockMessage('COMPLETED', kind), /mở lại/);
    assert.match(lockMessage('SHIPPED', kind), /ghi chú đính chính/);
  }
  assert.match(lockMessage('IN_PROGRESS', 'correction'), /sửa trực tiếp/);
  assert.match(lockMessage('COMPLETED', 'correction'), /mở lại/);
  assert.equal(lockMessage('SHIPPED', 'correction'), '');
});
