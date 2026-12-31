import test from 'node:test';
import assert from 'node:assert/strict';
import { entryDateTime, entryFileName, localDateTimeInput } from '../app/src/entry-date.js';

test('UTC filenames order timestamps and support half-open period ranges', () => {
  const instants = [
    '2026-12-31T23:59:59.999Z',
    '2027-01-01T00:00:00.000Z',
    '2027-01-31T23:59:59.999Z',
    '2027-02-01T00:00:00.000Z',
  ];
  const files = instants.map((time) => entryFileName(time));
  assert.deepEqual([...files].reverse().sort(), files);
  assert.deepEqual(files.filter((file) => file >= entryFileName(instants[1]) && file < entryFileName(instants[3])), files.slice(1, 3));
  assert.equal(entryFileName('2027-01-01T02:00:00+02:00'), files[1]);
  assert.equal(entryFileName(instants[1], 2), '2027-01-01T00-00-00.000Z~2.json');
  assert.throws(() => entryDateTime('invalid'), /valid date and time/);
});

test('local input round-trips the UTC instant including milliseconds', () => {
  const date = new Date('2026-12-31T14:30:25.123Z');
  assert.equal(new Date(localDateTimeInput(date)).toISOString(), date.toISOString());
});

test('local day, week, and month boundaries can select UTC filenames', () => {
  for (const [start, end] of [
    [new Date(2027, 0, 1), new Date(2027, 0, 2)],
    [new Date(2026, 11, 28), new Date(2027, 0, 4)],
    [new Date(2027, 0, 1), new Date(2027, 1, 1)],
    [new Date(2027, 2, 14), new Date(2027, 2, 15)],
  ]) {
    const lower = entryFileName(start.toISOString());
    const upper = entryFileName(end.toISOString());
    const names = [
      entryFileName(new Date(start.getTime() - 1).toISOString()),
      entryFileName(start.toISOString()),
      entryFileName(start.toISOString(), 2),
      entryFileName(new Date(end.getTime() - 1).toISOString()),
      entryFileName(end.toISOString()),
    ];
    assert.deepEqual(names.filter((name) => name >= lower && name < upper), names.slice(1, 4));
  }
});
