import test from 'node:test';
import assert from 'node:assert/strict';
import { weekCalls, callRows, callsDone, marksOf } from '../src/rules/onlineCall.js';

const timetable = [
  { id: 's1', weekday: 1, start: '07:00', end: '09:00', cls: '2de', subject: 'Mathématiques', teacherId: 'X', room: 'Salle 3' },
  { id: 's2', weekday: 3, start: '10:00', end: '11:00', cls: '2de', subject: 'Mathématiques', teacherId: 'X', room: 'Salle 3' },
  { id: 's3', weekday: 1, start: '09:00', end: '10:00', cls: '2de', subject: 'Anglais', teacherId: 'Y' },
];
const services = [{ cls: '2de', subject: 'Mathématiques', students: ['ESSAI Un', 'ESSAI Deux'] }];

test('appel en ligne : séances de la semaine du professeur seulement', () => {
  const { sessions, rosters } = weekCalls({ timetable, services, date: '2026-10-14' });
  assert.deepEqual(sessions.map((s) => s.id), ['2026-10-12|s1', '2026-10-14|s2']);
  assert.equal(sessions[0].room, 'Salle 3');
  assert.deepEqual(rosters['2026-10-12|s1'], ['ESSAI Un', 'ESSAI Deux']);
});

test('appel en ligne : lignes APPEL, correction sans toucher aux lignes reprises', () => {
  const s = { id: '2026-10-12|s1', date: '2026-10-12', start: '07:00', end: '09:00', cls: '2de', subject: 'Mathématiques' };
  const other = { id: 'v1', student: 'ESSAI Trois', kind: 'ABSENCE', source: 'BILLET' };
  let list = callRows([other], s, { 'ESSAI Un': { status: 'A' }, 'ESSAI Deux': { status: 'R', minutes: 5 } }, 'M. Essai');
  assert.equal(list.length, 3);
  const a = list.find((r) => r.student === 'ESSAI Un');
  assert.equal(a.kind, 'ABSENCE'); assert.equal(a.source, 'APPEL'); assert.equal(a.justified, false); assert.equal(a.call, s.id);
  assert.equal(list.find((r) => r.student === 'ESSAI Deux').slot, '07h00 (+5 min)');
  // retard de plus de 10 min : absence
  assert.equal(callRows([], s, { 'ESSAI Un': { status: 'R', minutes: 20 } }, 'x')[0].kind, 'ABSENCE');
  // la vie scolaire a justifié l'absence ; correction : tout le monde présent
  list = list.map((r) => (r.student === 'ESSAI Un' ? { ...r, justified: true, reason: 'Maladie' } : r));
  list = callRows(list, s, {}, 'M. Essai');
  assert.deepEqual(list.map((r) => r.student).sort(), ['ESSAI Trois', 'ESSAI Un']);
  assert.deepEqual(marksOf(list, s.id), { 'ESSAI Un': { status: 'A' } });
});

test('appel en ligne : appel fait sur un autre appareil', () => {
  assert.deepEqual([...callsDone([{ kind: 'APPEL', ref: 'a|1' }, { kind: 'OUBLI' }])], ['a|1']);
});
