import test from 'node:test';
import assert from 'node:assert/strict';
import {
  businessInstant,
  businessLocal,
  businessDate,
} from '../apps/web/src/lib/crm-time.ts';
test('business local times round-trip with an explicit timezone', () => {
  assert.equal(
    businessInstant('2030-01-01T10:00', 'Asia/Karachi'),
    '2030-01-01T05:00:00.000Z',
  );
  assert.equal(
    businessLocal('2030-01-01T05:00:00Z', 'Asia/Karachi'),
    '2030-01-01T10:00',
  );
  assert.equal(
    businessDate('2030-01-01T23:30:00Z', 'Asia/Karachi'),
    '2030-01-02',
  );
});
test('missing and ambiguous daylight-saving times are rejected', () => {
  assert.throws(
    () => businessInstant('2026-03-08T02:30', 'America/New_York'),
    /missing or ambiguous/,
  );
  assert.throws(
    () => businessInstant('2026-11-01T01:30', 'America/New_York'),
    /missing or ambiguous/,
  );
  assert.equal(
    businessInstant('2026-03-08T03:30', 'America/New_York'),
    '2026-03-08T07:30:00.000Z',
  );
});
test('malformed local calendar inputs are rejected', () => {
  for (const value of ['2030-02-31T10:00', 'bad', '2030-01-01'])
    assert.throws(() => businessInstant(value, 'Asia/Karachi'));
});
