import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ticketHalves, ticketRow, countedFor } from '../src/rules/absenceTicket.js';

test('billet d\'absence : demi-journées (mercredi sans après-midi, week-end non compté)', () => {
  assert.equal(ticketHalves({ from: '2026-12-07' }), 2); // lundi entier
  assert.equal(ticketHalves({ from: '2026-12-09' }), 1); // mercredi
  assert.equal(ticketHalves({ from: '2026-12-07', fromH: '13:30' }), 1); // lundi après-midi
  assert.equal(ticketHalves({ from: '2026-12-07', toH: '11:00' }), 1); // lundi matin
  assert.equal(ticketHalves({ from: '2026-12-11', to: '2026-12-14' }), 4); // vendredi → lundi
});

test('billet : décision du CPE et totaux du bulletin', () => {
  const a = ticketRow({ kind: 'ABSENCE', student: 'X', from: '2026-12-07', verdict: 'VALABLE', ticket: '12' }, { by: 'CPE', at: '' });
  assert.equal(a.justified, true); assert.equal(a.halves, 2); assert.equal(a.source, 'BILLET');
  const r = ticketRow({ kind: 'RETARD', student: 'X', date: '2026-12-08', minutes: 20, verdict: 'ABUSIVE' }, { by: 'CPE', at: '' });
  assert.equal(r.overLimit, true); assert.equal(r.justified, false);
  const l = ticketRow({ kind: 'RETARD', caught: true, student: 'X', date: '2026-12-08', minutes: 5 }, { by: 'CPE', at: '' });
  assert.equal(l.source, 'CONSTAT');
  assert.deepEqual(countedFor('X', [a, r, l], { start: '2026-11-28', stop: '2027-03-19' }), { justified: 2, unjustified: 1, late: 1 });
});
