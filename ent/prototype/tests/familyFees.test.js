import test from 'node:test';
import assert from 'node:assert/strict';
import { familyStatement, statementView } from '../src/rules/familyFees.js';

test('frais montrés aux parents : payé, à régulariser, à venir', () => {
  const st = familyStatement([
    { key: 'ECO-10', short: 'Octobre 2026', label: 'x', amount: 100, due: '2026-10-05', status: 'PAYE' },
    { key: 'ECO-11', short: 'Novembre 2026', label: 'x', amount: 100, due: '2026-11-05', status: 'ECHU' },
    { key: 'ECO-01', short: 'Janvier 2027', label: 'x', amount: 100, due: '2027-01-05', status: 'A_ECHOIR' },
    { key: 'EXO', label: 'Offert', amount: 0, due: '2026-09-01', status: 'EXONERE' },
  ], { 'ECO-10': '2026-10-03' }, '2026-12-15');
  assert.equal(st.lines.length, 3);
  const v = statementView(st, '2026-12-28');
  assert.equal(v.paid[0].paidOn, '2026-10-03');
  assert.deepEqual([v.late.length, v.next.length], [1, 1]);
  assert.deepEqual(v.totals, { paid: 100, late: 100, next: 100 });
  assert.equal(statementView(st, '2027-01-06').late.length, 2);
});
