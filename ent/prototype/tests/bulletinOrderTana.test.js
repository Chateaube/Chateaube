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

test('langues vivantes : LV1 anglais, LV2 espagnol, LV3 malgache, quel que soit l\'ordre des professeurs', async () => {
  const { orderSubjects } = await import('../src/rules/bulletin.js');
  const rows = [{ label: 'Malgache' }, { label: 'Espagnol' }, { label: 'Anglais' }, { label: 'Mathématiques' }];
  assert.deepEqual(orderSubjects(rows).map((r) => r.label), ['Anglais', 'Espagnol', 'Malgache', 'Mathématiques']);
  const lv = [{ label: 'LV3 Malgache' }, { label: 'LV2 Espagnol' }, { label: 'LV1 Anglais' }];
  assert.deepEqual(orderSubjects(lv).map((r) => r.label), ['LV1 Anglais', 'LV2 Espagnol', 'LV3 Malgache']);
});

test('ordre choisi par la Direction : ces matières d\'abord, les autres dans l\'ordre de l\'école', async () => {
  const { orderWithCustom } = await import('../src/rules/bulletin.js');
  const rows = [{ label: 'Anglais' }, { label: 'Espagnol' }, { label: 'Malgache' }, { label: 'Mathématiques' }];
  assert.deepEqual(orderWithCustom(rows, ['Malgache', 'Anglais']).map((r) => r.label), ['Malgache', 'Anglais', 'Espagnol', 'Mathématiques']);
  assert.deepEqual(orderWithCustom(rows, []).map((r) => r.label), ['Anglais', 'Espagnol', 'Malgache', 'Mathématiques']);
});

test('noms de fichiers : site et date ajoutés pour ne pas écraser Tana / Tamatave', async () => {
  const { uniqueName } = await import('../src/fileName.js');
  const n = uniqueName('appreciations-toutes-les-classes.xlsx');
  assert.match(n, /^appreciations-toutes-les-classes-(Tamatave|Tana)-\d{4}-\d{2}-\d{2}\.xlsx$/);
  assert.match(uniqueName('caisse-tamatave-2026-12.csv'), /^caisse-tamatave-2026-12-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(uniqueName('notes-2026-12-19.xlsx').match(/\d{4}-\d{2}-\d{2}/g).length, 1);
});

test('absent à toutes les évaluations : « absent » signalé, une seule note retenue : non', async () => {
  const { absentEverywhere } = await import('../src/rules/grading.js');
  const evs = [{ id: 'a', scale: 20, coef: 1 }, { id: 'b', scale: 20, coef: 1 }];
  assert.equal(absentEverywhere(evs, { a: 'ABS', b: 'ABS' }), true);
  assert.equal(absentEverywhere(evs, { a: 'ABS', b: '12' }), false);
  assert.equal(absentEverywhere(evs, { a: 'ABS0', b: 'ABS' }), false);
  assert.equal(absentEverywhere(evs, {}), false);
  assert.equal(absentEverywhere([], {}), false);
});

test('bulletin : notes du carnet + relecture arrivent bien, et les cases vides sont signalées', async () => {
  const { buildClassBulletins, correctionKey, compCorrectionKey } = await import('../src/rules/onlineBulletins.js');
  const { bulletinGaps } = await import('../src/rules/bulletin.js');
  const st = { cls: '6e', lastName: 'RABE', firstName: 'Aina' };
  const roster = { students: [st], services: { t1: [{ subject: 'Anglais', classes: ['6e'] }, { subject: 'Éducation physique et sportive', classes: ['6e'] }, { subject: 'Maths', classes: ['6e'] }] }, names: { t1: 'Sariaka R' }, firsts: { t1: 'Sariaka' } };
  const k = (m) => `6e|${m}`; const ev = (m) => [{ id: 'x', scale: 20, coef: 1, normalize: true }];
  const carnets = { t1: {
    evaluations: { [k('Anglais')]: ev(), [k('Éducation physique et sportive')]: ev(), [k('Maths')]: ev() },
    grades: { [k('Anglais')]: { 'RABE Aina': { x: '14' } }, [k('Éducation physique et sportive')]: { 'RABE Aina': { x: 'ABS' } }, [k('Maths')]: { 'RABE Aina': {} } },
    comments: { [`${k('Anglais')}:RABE Aina`]: { text: 'Texte du professeur.', validated: true } },
    myComps: { [k('Anglais')]: ['Original 1'] },
  } };
  const corrections = { [correctionKey('t1', k('Anglais'), 'RABE Aina')]: { text: 'Texte relu par la Direction.' }, [compCorrectionKey('t1', k('Anglais'))]: { text: ['Relu 1', 'Relu 2'] } };
  const b = buildClassBulletins({ cls: '6e', students: [st], roster, carnets, corrections })[0];
  const en = b.rows.find((r) => r.label === 'Anglais');
  assert.equal(en.avg, 14); assert.equal(en.appreciation, 'Texte relu par la Direction.'); assert.deepEqual(en.competencies, ['Relu 1', 'Relu 2']);
  assert.equal(b.rows.find((r) => /physique/i.test(r.label)).absent, true);
  const gaps = bulletinGaps([b]);
  assert.equal(gaps.length, 1);
  const byLabel = Object.fromEntries(gaps[0].missing.map((m) => [m.label, m.what]));
  assert.ok(!byLabel['Anglais']);
  assert.deepEqual(byLabel['Maths'], ['moyenne', 'appréciation', 'compétences']);
  assert.ok(!byLabel[Object.keys(byLabel).find((l) => /physique/i.test(l))]?.includes('moyenne'));
  assert.ok(!byLabel[Object.keys(byLabel).find((l) => /physique/i.test(l))]?.includes('compétences'));
});
