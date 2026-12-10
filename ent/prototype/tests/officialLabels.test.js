import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officialLabel, partsFor, missingParts } from '../src/rules/officialLabels.js';
import { minEvaluationsFor } from '../src/rules/grading.js';

test('intitulés officiels du bulletin', () => {
  assert.equal(officialLabel('Économie', 'Terminale STMG'), 'Droit et économie');
  assert.equal(officialLabel('Économie', '1re STMG'), 'Économie');
  assert.equal(officialLabel('Anglais', '1re STMG'), 'Langue vivante A : anglais (dont ETLV)');
  assert.equal(officialLabel('Anglais', 'Terminale Générale'), 'Langue vivante A : anglais');
  assert.equal(officialLabel('Anglais', '6e'), 'LV1 Anglais');
  assert.equal(officialLabel('Espagnol', '2de'), 'Langue vivante B : espagnol');
  assert.equal(officialLabel('Management, sciences de gestion et numérique', 'Terminale STMG'), 'Management, sciences de gestion et numérique : mercatique');
  assert.equal(officialLabel('Français', '3e'), 'Français');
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
