import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderSubjects } from '../src/rules/bulletin.js';
import { bulletinLabel, mergeMercatique } from '../src/rules/officialLabels.js';

const rows = (...labels) => labels.map((label) => ({ label }));
// ancien ordre enregistré (réglage de la Direction) : EPS avant les spécialités, Philosophie après les autres
const STALE = ['Français', 'Histoire-géographie', 'Anglais', 'Mathématiques', 'EPS', 'Philosophie', 'Droit et économie', 'MSGN', 'Enseignement de mercatique'];

test('Terminale STMG Tamatave : Philosophie en tête, spécialités avant l\'EPS, même avec un ancien ordre enregistré', () => {
  const r = rows('EPS', 'Enseignement de mercatique', 'MSGN', 'Droit et économie', 'Mathématiques', 'Anglais', 'Histoire-géographie', 'Philosophie');
  const want = ['Philosophie', 'Histoire-géographie', 'Anglais', 'Mathématiques', 'Droit et économie', 'MSGN', 'Enseignement de mercatique', 'EPS'];
  assert.deepEqual(orderSubjects(r, STALE).map((x) => x.label), want);
  assert.deepEqual(orderSubjects(r, []).map((x) => x.label), want);
});

test('Terminale STMG Tana : matières séparées dans l\'ordre Droit, Économie, Management, Mercatique, puis EPS', () => {
  const r = rows('EPS', 'Mercatique', 'Management', 'Économie', 'Droit', 'Mathématiques', 'Anglais', 'Philosophie', 'Histoire-géographie');
  assert.deepEqual(orderSubjects(r, STALE).map((x) => x.label),
    ['Philosophie', 'Histoire-géographie', 'Anglais', 'Mathématiques', 'Droit', 'Économie', 'Management', 'Mercatique', 'EPS']);
});

test('Autres classes : Français en tête, Philosophie jamais avant le Français', () => {
  assert.deepEqual(orderSubjects(rows('EPS', 'Mathématiques', 'Philosophie', 'Français'), []).map((x) => x.label), ['Français', 'Philosophie', 'Mathématiques', 'EPS']);
});

test('intitulés du bulletin, Terminale STMG à Tamatave', () => {
  const c = 'Terminale STMG';
  assert.equal(bulletinLabel('Économie', c, 'TMV'), 'Spécialité Droit et Économie');
  assert.equal(bulletinLabel('Management, sciences de gestion et numérique', c, 'TMV'), 'Spécialité Management, sciences de gestion et numérique : enseignement spécifique Mercatique');
  const g = mergeMercatique({ 'Management, sciences de gestion et numérique': [{ tid: 'a' }], Mercatique: [{ tid: 'b' }], Anglais: [] }, c, 'TMV');
  assert.deepEqual(Object.keys(g), ['Management, sciences de gestion et numérique', 'Anglais']);
  assert.equal(g['Management, sciences de gestion et numérique'].length, 2);
  assert.ok(Object.keys(mergeMercatique({ MSGN: [], Mercatique: [] }, c, 'TANA')).includes('Mercatique')); // Tana : deux lignes
  assert.equal(bulletinLabel('Anglais', c, 'TMV'), 'Langue vivante A : anglais (dont ETLV)'); // ETLV rattachée à l'anglais
});

test('intitulés du bulletin, Terminale STMG à Tana : quatre lignes, ETLV avec la spécialité', () => {
  const c = 'Terminale STMG';
  assert.equal(bulletinLabel('Droit', c, 'TANA'), 'Spécialité Droit');
  assert.equal(bulletinLabel('Économie', c, 'TANA'), 'et Économie');
  assert.equal(bulletinLabel('Management', c, 'TANA'), 'Spécialité Management, sciences de gestion et numérique (dont ETLV)');
  assert.equal(bulletinLabel('Management, sciences de gestion et numérique', c, 'TANA'), 'Spécialité Management, sciences de gestion et numérique (dont ETLV)');
  assert.equal(bulletinLabel('Mercatique', c, 'TANA'), 'Enseignement spécifique Mercatique');
  assert.equal(bulletinLabel('Anglais', c, 'TANA'), 'Langue vivante A : anglais'); // pas d'ETLV côté anglais à Tana
});

test('autres classes : intitulés inchangés', () => {
  assert.equal(bulletinLabel('Économie', 'Terminale Générale', 'TANA'), 'Économie');
  assert.equal(bulletinLabel('Français', '3e', 'TMV'), 'Français');
});

test('Première STMG, Tana et Tamatave : quatre spécialités, Droit et Économie en deux lignes, ETLV avec le SGN à Tana', () => {
  for (const site of ['TMV', 'TANA']) {
    assert.equal(bulletinLabel('Droit', '1re STMG', site), 'Spécialité Droit');
    assert.equal(bulletinLabel('Économie', '1re STMG', site), 'et Économie');
    assert.equal(bulletinLabel('Management', '1re STMG', site), 'Spécialité Management');
  }
  assert.equal(bulletinLabel('Sciences de gestion et numérique', '1re STMG', 'TANA'), 'Spécialité Sciences de gestion et numérique (dont ETLV)');
  assert.equal(bulletinLabel('Sciences de gestion et numérique', '1re STMG', 'TMV'), 'Spécialité Sciences de gestion et numérique');
  assert.equal(bulletinLabel('Anglais', '1re STMG', 'TMV'), 'Langue vivante A : anglais (dont ETLV)');
  assert.equal(bulletinLabel('Anglais', '1re STMG', 'TANA'), 'Langue vivante A : anglais');
});
