import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passport } from '../src/rules/discipline.js';

test('colle retirée de l\'historique : elle revient dans « À donner »', () => {
  const s = 'ESSAI Camille';
  const attendance = ['2026-09-11', '2026-10-05', '2026-11-18'].map((date, i) => ({ id: `r${i}`, student: s, kind: 'RETARD', date }));
  const before = passport(s, { attendance, forgets: [], colles: [] }, { today: '2026-12-17' }).toGive;
  assert.equal(before.length, 1);
  const g = before[0];
  const done = [{ id: 'c1', student: s, kind: 'COLLE', cause: g.cause, term: g.term, reason: g.reason, hours: 1, status: 'FAITE' }];
  assert.equal(passport(s, { attendance, forgets: [], colles: done }, { today: '2026-12-17' }).toGive.length, 0);
  assert.equal(passport(s, { attendance, forgets: [], colles: [] }, { today: '2026-12-17' }).toGive.length, 1);
});
