import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, formatDurationParts, parseDuration } from '../app/src/duration.js';

test('duration format accepts hours, minutes, seconds, and optional milliseconds', () => {
  assert.equal(formatDuration('1:02:03'), '01:02:03');
  assert.equal(formatDuration('01:02:03.5'), '01:02:03.500');
  assert.equal(formatDuration('25:00:00'), '25:00:00');
  assert.equal(parseDuration('01:02:03.250'), 3723250);
});

test('duration format rejects invalid clock values', () => {
  for (const value of ['', '1:60:00', '01:02', '01:02:60', '01:02:03.1234', 'minutes']) {
    assert.equal(formatDuration(value), null);
  }
});

test('duration parts default empty inputs to zero and normalize milliseconds', () => {
  assert.equal(formatDurationParts('', '', '', ''), '00:00:00');
  assert.equal(formatDurationParts('2', '', '7', '5'), '02:00:07.005');
  assert.equal(formatDurationParts('25', '12', '30', '12'), '25:12:30.012');
});

test('duration parts reject non-numeric and out-of-range values', () => {
  assert.equal(formatDurationParts('1h', '0', '0', '0'), null);
  assert.equal(formatDurationParts('1', '60', '0', '0'), null);
  assert.equal(formatDurationParts('1', '0', '60', '0'), null);
  assert.equal(formatDurationParts('1', '0', '0', '1000'), null);
});
