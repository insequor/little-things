import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatQuantity,
  isQuantityUnit,
  quantityMeasures,
  quantityUnits,
} from '../app/src/quantity.js';

test('convert-units exposes measures and compatible units', () => {
  assert.ok(quantityMeasures().includes('length'));
  assert.ok(quantityUnits('length').some((unit) => unit.abbr === 'km'));
  assert.equal(isQuantityUnit('length', 'km'), true);
  assert.equal(isQuantityUnit('length', 'kg'), false);
});

test('quantity formatting uses singular and plural unit labels', () => {
  assert.equal(formatQuantity({ value: 1, unit: 'km' }), '1 Kilometer');
  assert.equal(formatQuantity({ value: 12.5, unit: 'mi' }), '12.5 Miles');
});
