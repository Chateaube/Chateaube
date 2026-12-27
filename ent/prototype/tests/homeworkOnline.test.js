import test from 'node:test';
import assert from 'node:assert/strict';
import { homeworkView, homeworkKey } from '../src/online/homework.js';

test('cahier en ligne : travail à faire trié par date, séances récentes', () => {
  const list = [
    { id: 'a', subject: 'Maths', date: '2026-10-12', done: 'x', todo: 'Ex 1', due: '2026-10-15' },
    { id: 'b', subject: 'Français', date: '2026-10-13', done: 'y', todo: 'Lire', due: '2026-10-14' },
    { id: 'c', subject: 'SVT', date: '2026-10-05', done: 'z', todo: 'Vieux', due: '2026-10-08' },
    { id: 'd', subject: 'Anglais', date: '2026-10-20', done: 'futur' },
  ];
  const v = homeworkView(list, '2026-10-13');
  assert.deepEqual(v.todo.map((e) => e.id), ['b', 'a']);
  assert.deepEqual(v.recent.map((e) => e.id), ['b', 'a', 'c']);
  assert.equal(homeworkKey('1re STMG'), 'devoirs:1re STMG');
});
