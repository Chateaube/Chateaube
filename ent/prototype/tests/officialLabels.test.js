import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officialLabel, partsFor, missingParts, missingCompParts, withCompPart, compPart } from '../src/rules/officialLabels.js';
import { minEvaluationsFor } from '../src/rules/grading.js';

test('intitulés officiels du bulletin', () => {
  assert.equal(officialLabel('Économie', 'Terminale STMG'), 'Droit et économie');
  assert.equal(officialLabel('Économie', '1re STMG'), 'Économie');
  assert.equal(officialLabel('Anglais', '1re STMG'), 'Langue vivante A : anglais (dont ETLV)');
  assert.equal(officialLabel('Anglais', 'Terminale Générale'), 'Langue vivante A : anglais');
  assert.equal(officialLabel('Anglais', '6e'), 'LV1 Anglais');
  assert.equal(officialLabel('Espagnol', '2de'), 'Langue vivante B : espagnol');
  assert.equal(officialLabel('Management, sciences de gestion et numérique', 'Terminale STMG'), 'Spécialité management, sciences de gestion et numérique');
  assert.equal(officialLabel('Français', '3e'), 'Français');
  assert.equal(officialLabel('Mandarin', '5e'), 'LV3 Mandarin');
});

test('Droit et économie : 4 devoirs de droit et 4 d\'économie ; anglais STMG : une note d\'ETLV', () => {
  const de = { subject: 'Économie', cls: 'Terminale STMG' };
  assert.equal(minEvaluationsFor(de, 4, 'T2'), 8);
  assert.equal(minEvaluationsFor(de, 4, 'T1'), 4);
  const evs = [...Array(4)].map(() => ({ part: 'DROIT' })).concat([{ part: 'ECO' }]);
  assert.deepEqual(missingParts(de, evs).map((p) => [p.id, p.have]), [['ECO', 1]]);
  const en = { subject: 'Anglais', cls: '1re STMG' };
  assert.equal(missingParts(en, [{}, {}]).length, 1);
  assert.equal(missingParts(en, [{ part: 'ETLV' }]).length, 0);
  assert.deepEqual(partsFor({ subject: 'Anglais', cls: '2de' }), []);
});

test('Droit et économie : compétences de droit ET d\'économie', () => {
  const de = { subject: 'Économie', cls: 'Terminale STMG' };
  assert.deepEqual(missingCompParts(de, ['Droit : Qualifier une situation']).map((p) => p.id), ['ECO']);
  assert.equal(missingCompParts(de, ['Droit : a', 'Économie : b']).length, 0);
  const c = withCompPart('Économie : Analyser un document', 'DROIT');
  assert.equal(c, 'Droit : Analyser un document'); assert.equal(compPart(c), 'DROIT');
  assert.equal(missingCompParts({ subject: 'Anglais', cls: '1re STMG' }, []).length, 0);
});

test('relevé : absences reliées aux cours de la classe', async () => {
  const { coursesAt, releveLife } = await import('../src/rules/studentLife.js');
  const { releveEntries } = await import('../src/rules/absenceReleve.js');
  const tt = [{ cls: '4e', subject: 'Maths', weekday: 1, start: '07:00', end: '09:00' }, { cls: '4e', subject: 'SVT', weekday: 1, start: '13:30', end: '15:30' }];
  assert.deepEqual(coursesAt(tt, '4e', '2026-10-12', { part: 'Matin' }), ['Maths 7h–9h']); // lundi
  assert.deepEqual(coursesAt(tt, '4e', '2026-10-12', { hours: [['14:00', '15:00']] }), ['SVT 13h30–15h30']);
  const [e] = releveEntries([{ who: 'X', type: 'Absence', part: 'Après-midi', source: 'Ticket BVS', remark: 'Élève Y 13h30-15h30', from: 46307, to: 46307, counted: true }]);
  assert.equal(e.date, '2026-10-12'); assert.equal(e.justified, true); assert.deepEqual(e.hours, [['13:30', '15:30']]); assert.equal('remark' in e, false);
  const [l] = releveLife('A', { releve: { A: [{ ...e, cls: '4e' }] }, timetable: tt });
  assert.equal(l.slot, 'Après-midi · SVT 13h30–15h30');
});

test('malgache (Tana) : LV3 au collège, langue vivante C au lycée, compte dans la moyenne', async () => {
  const { inGeneral } = await import('../src/rules/grading.js');
  assert.equal(officialLabel('Malgache', '4e'), 'LV3 Malgache');
  assert.equal(officialLabel('Malagasy', '6e'), 'LV3 Malgache');
  assert.equal(officialLabel('Malgache', '1ère STMG'), 'Langue vivante C : malgache');
  assert.equal(officialLabel('Malgache', 'Terminale G'), 'Langue vivante C : malgache');
  assert.equal(inGeneral('Malgache'), true);
  assert.equal(inGeneral('Mandarin'), false);
});
