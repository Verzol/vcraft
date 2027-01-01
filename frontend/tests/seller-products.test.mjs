import assert from 'node:assert/strict';
import test from 'node:test';
import {
  serverFieldErrors,
  toInput,
  validateProduct,
} from '../src/components/seller/products/product-model.ts';

const values = {
  kind: 'READY',
  name: ' Giỏ mây ',
  categoryId: '',
  description: '',
  price: 250000,
  qty: '10',
  weightGram: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
};

test('a draft needs a name only; numbers are checked when present', () => {
  assert.deepEqual(validateProduct({ ...values, price: null, qty: '' }), {});
  assert.deepEqual(validateProduct({ ...values, qty: '0' }), {});
  const errors = validateProduct({ ...values, name: ' ', price: 0, qty: '9999999999', widthCm: '0' });
  assert.deepEqual(Object.keys(errors).sort(), ['availableQty', 'name', 'price', 'widthCm']);
});

test('the quantity is sent only when it was edited, with the number the form opened with', () => {
  const saved = { kind: 'READY', availableQty: 10 };
  assert.equal('availableQty' in toInput(values, [], saved), false);
  const edited = toInput({ ...values, qty: '15' }, [], saved);
  assert.equal(edited.availableQty, 15);
  assert.equal(edited.expectedAvailableQty, 10);
  assert.equal(toInput({ ...values, qty: '' }, [], saved).availableQty, null);
  assert.equal(toInput(values, [], null).availableQty, 10);
  assert.equal(toInput(values, [], { kind: 'CUSTOM_ONLY', availableQty: 0 }).availableQty, 10);
});

test('a custom-only product carries no price, stock or package size', () => {
  assert.deepEqual(toInput({ ...values, kind: 'CUSTOM_ONLY' }, ['a'], null), {
    name: 'Giỏ mây',
    kind: 'CUSTOM_ONLY',
    categoryId: null,
    description: null,
    imageAssetIds: ['a'],
  });
});

test('marks fields from ERR-UC09-01 and ERR-UC09-03', () => {
  assert.deepEqual(Object.keys(serverFieldErrors({ fields: { price: 'invalid' } })), ['price']);
  assert.deepEqual(Object.keys(serverFieldErrors({ missing: ['images', 'dimensions'] })), [
    'imageAssetIds',
    'lengthCm',
    'widthCm',
    'heightCm',
  ]);
  assert.deepEqual(serverFieldErrors(undefined), {});
});
