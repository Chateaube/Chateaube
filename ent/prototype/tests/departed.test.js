// Professeur parti en cours d'année : ses notes restent sur les bulletins, son remplaçant travaille normalement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRoster, rosterDiff } from '../src/rules/rosterCompute.js';
import { buildClassBulletins } from '../src/rules/onlineBulletins.js';
import { buildClassNotes } from '../src/rules/studentNotes.js';
import { buildCouncil } from '../src/rules/onlineCouncil.js';
import { servicesFor, writerOf } from '../src/online/roster.js';

const K = '6e|Histoire-Géographie'; const N = 'ESSAI Camille';
const students = [{ id: 'a', cls: '6e', lastName: 'ESSAI', firstName: 'Camille' }];
const svc = [{ subject: 'Histoire-Géographie', classes: ['6e'] }];
const old = { id: 'old', name: 'Basile Frêne', first: 'M. Basile' }; const neu = { id: 'neu', name: 'Rose Iris', first: 'Mme Rose', line: 'IRIS Rose', prof: true };
const carnet = (note, text) => ({ evaluations: { [K]: [{ id: 'e', scale: 20, coef: 1 }] }, grades: { [K]: { [N]: { e: String(note) } } }, comments: { [`${K}:${N}`]: { text } }, validated: { [K]: true } });
const before = computeRoster({ staff: [{ ...old, line: 'FRÊNE Basile', prof: true }], students, fiches: { old: { services: svc } } }).roster;
const gone = computeRoster({ staff: [], students, fiches: { old: { services: svc } }, prev: before, departed: [old] }).roster;
const both = computeRoster({ staff: [neu], students, fiches: { old: { services: svc }, neu: { services: svc } }, prev: gone, departed: [old] }).roster;
const claims = { old: { [`app:${K}`]: { at: '2026-11-01' } } };
const row = (roster, carnets) => buildClassBulletins({ cls: '6e', students, roster: { ...roster, claims }, carnets })[0].rows;

test('compte désactivé : aucune classe retirée, notes et appréciation gardées au bulletin', () => {
  assert.deepEqual(rosterDiff(before, gone).removedClasses, []); assert.equal(rosterDiff(before, gone).same, false);
  const [r] = row(gone, { old: carnet(14, 'Bien.') }); assert.equal(r.avg, 14); assert.equal(r.appreciation, 'Bien.');
  assert.equal(computeRoster({ staff: [], students, prev: gone, departed: [old] }).roster.left.old, true); // stable d'un envoi à l'autre
});

test('remplaçant : 1er trimestre à l\'ancien, 2e trimestre au nouveau, jamais deux lignes', () => {
  const t1 = row(both, { old: carnet(14, 'Bien.') }); assert.equal(t1.length, 1); assert.equal(t1[0].avg, 14); assert.equal(t1[0].appreciation, 'Bien.'); assert.ok(!/Rose/.test(t1[0].teacher));
  const t2 = row(both, { old: {}, neu: carnet(9, 'Courage.') }); assert.equal(t2.length, 1); assert.equal(t2[0].avg, 9); assert.equal(t2[0].appreciation, 'Courage.'); assert.ok(!/Basile/.test(t2[0].teacher));
  const mid = row(both, { old: carnet(14, ''), neu: carnet(10, 'Courage.') }); assert.equal(mid.length, 1); assert.equal(mid[0].avg, 12); assert.equal(mid[0].appreciation, 'Courage.');
  const notes = buildClassNotes({ cls: '6e', students, roster: both, carnets: { old: carnet(14, '') }, onlyValidated: true }); assert.equal(notes[N].subjects.length, 1);
  assert.equal(buildCouncil({ cls: '6e', roster: both, carnets: { old: {}, neu: carnet(9, '') } }).entries.length, 1);
});

test('le remplaçant n\'est pas en classe partagée et écrit l\'appréciation ; une personne réactivée redevient normale', () => {
  const [s] = servicesFor({ ...both, claims }, 'neu'); assert.equal(s.common, undefined); assert.equal(s.noAppreciation, undefined); assert.equal(writerOf({ ...both, claims }, K), null);
  const back = computeRoster({ staff: [{ ...old, line: 'FRÊNE Basile', prof: true }], students, fiches: { old: { services: svc } }, prev: gone }).roster; assert.equal(back.left, undefined);
});
