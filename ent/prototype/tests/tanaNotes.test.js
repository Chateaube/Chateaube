import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFicheTitle, tanaTeacherId, parseComps, buildTanaNotes } from '../src/rules/tanaNotes.js';
import { servicesFor } from '../src/online/roster.js';

// fiches fictives au format de l'ENT (feuille de notes + feuille d'appréciations)
const notes = (cls, subject, teacher, people, marks) => [
  [`Fiche de notes — ${cls} · ${subject} · ${teacher} · 1er trimestre`], ['Codes…'], [`Code fiche : ${cls}| — ne pas modifier`],
  ['Devoir', '', '1', '2'], ['', 'Date (JJ/MM)', '27/11/2026', '28/11/2026'], ['', 'Intitulé', 'DS 1', 'DS 2'], ['', 'Type (DS, oral…)', '', ''],
  ['', 'Coefficient', '1', '2'], ['', 'Noté sur', '20', '20'], ['N°', 'Élève'],
  ...people.map((p, i) => ['', p, ...(marks[i] ?? [])]),
];
const app = (cls, people, texts, comps = 'Compétences travaillées ce trimestre : 1. Lire un texte.  2. Rédiger.') => [
  ['Appréciations'], [''], [''], [''], [comps], [`Code appréciations : ${cls}| — ne pas modifier`], ['N°', 'Élève', 'Appréciation'],
  ...people.map((p, i) => ['', p, texts[i] ?? '']),
];
const students = [
  { cls: '2de', lastName: 'EXEMPLE', firstName: 'Aïna', specialties: [] },
  { cls: '2de', lastName: 'MODELE', firstName: 'Toky', specialties: [] },
  { cls: '1re Générale', lastName: 'ESSAI', firstName: 'Lova', specialties: [] },
  { cls: '1re Générale', lastName: 'TEST', firstName: 'Fara', specialties: ['MATHS'] },
];

test('titre, compte et compétences des fiches de Tana', () => {
  assert.deepEqual(parseFicheTitle('Fiche de notes — 2de · Anglais · Mme Exemple · 1er trimestre'), { cls: '2de', subject: 'Anglais', teacher: 'Mme Exemple' });
  assert.deepEqual(parseFicheTitle('', 'Tana T1 - 1re Générale - EMC.xlsx'), { cls: '1re Générale', subject: 'EMC', teacher: '' });
  assert.equal(tanaTeacherId('Mme Éléa Exemple'), 'tana-mme-elea-exemple');
  assert.deepEqual(parseComps('Compétences travaillées ce trimestre : 1. Lire.  2. Écrire un récit.'), ['Lire', 'Écrire un récit']);
  assert.deepEqual(parseComps('Compétences travaillées (3 à 5) : 1. ____  2. ____'), []);
});

test('import des fiches de Tana : carnets, classes, spécialités, sans rien remplacer', () => {
  const fiches = [
    { fileName: 'a.xlsx', notes: notes('2de', 'Anglais', 'Mme Exemple', ['EXEMPLE Aina', 'MODELE  Toky'], [['12', '14'], ['ABS', '9,5']]), app: app('2de', ['EXEMPLE Aina', 'MODELE Toky'], ['Bon trimestre.', '']) },
    { fileName: 'b.xlsx', notes: notes('1re Générale', 'Spécialité SVT', 'M. Modèle', ['ESSAI Lova'], [['15']]), app: app('1re Générale', ['ESSAI Lova'], ['Très bien.']) },
    { fileName: 'c.xlsx', notes: notes('3e', 'Maths', 'M. X', ['INCONNU Paul'], [['10']]), app: [] },
  ];
  const r = buildTanaNotes({ fiches, students });
  assert.equal(r.report.fiches, 2);
  assert.equal(r.report.errors.length, 1); // classe 3e absente de l'import
  const t = tanaTeacherId('Mme Exemple');
  const c = r.carnets[t];
  assert.equal(c.evaluations['2de|Anglais'].length, 2);
  assert.equal(c.grades['2de|Anglais']['EXEMPLE Aïna'][c.evaluations['2de|Anglais'][0].id], '12'); // nom de l'import (accent)
  assert.equal(c.comments['2de|Anglais:EXEMPLE Aïna'].text, 'Bon trimestre.');
  assert.equal(c.comments['2de|Anglais:MODELE Toky'], undefined);
  assert.deepEqual(c.myComps['2de|Anglais'], ['Lire un texte', 'Rédiger']);
  assert.equal(c.validated['2de|Anglais'], true);
  assert.equal(r.roster.names[t], 'Mme Exemple');
  // spécialité : seul l'élève de la fiche la suit
  assert.deepEqual(r.roster.students.find((s) => s.lastName === 'ESSAI').specialties, ['SVT']);
  assert.deepEqual(servicesFor(r.roster, tanaTeacherId('M. Modèle'))[0].students, ['ESSAI Lova']);
  // deuxième import avec une note déjà changée et une appréciation déjà écrite : rien n'est remplacé
  const first = c.evaluations['2de|Anglais'][0].id;
  const edited = structuredClone(r.carnets);
  edited[t].grades['2de|Anglais']['EXEMPLE Aïna'][first] = '13';
  edited[t].comments['2de|Anglais:EXEMPLE Aïna'] = { text: 'Corrigée.', validated: true };
  const again = buildTanaNotes({ fiches, students, roster: r.roster, carnets: edited });
  assert.equal(again.report.evaluations, 0);
  assert.equal(again.report.grades, 0);
  assert.equal(again.carnets[t].grades['2de|Anglais']['EXEMPLE Aïna'][first], '13');
  assert.equal(again.carnets[t].comments['2de|Anglais:EXEMPLE Aïna'].text, 'Corrigée.');
});

test('fiches des professeurs de Tana reliées aux carnets', async () => {
  const { buildTanaFiches } = await import('../src/rules/tanaNotes.js');
  const roster = { names: { 'tana-mme-aina': 'Mme Aina', 'tana-technologie': 'Technologie' }, services: { 'tana-mme-aina': [{ subject: 'Anglais', classes: ['2de'] }], 'tana-technologie': [{ subject: 'Technologie', classes: ['6e', '5e'] }] } };
  const assignments = [{ name: 'EXEMPLE Lova', subjects: ['Management'], classes: ['1re STMG'] }, { name: 'MODELE Aina Fara', subjects: ['Anglais'], classes: ['2de'] }, { name: 'Nomena', subjects: ['Technologie'], classes: ['6e', '5e'] }];
  const r = buildTanaFiches({ assignments, roster, fiches: { 'tana-mme-aina': { last: 'GARDÉE' } } });
  assert.equal(r.total, 2); // ligne d'exemple ignorée
  assert.equal(r.matched, 2);
  assert.equal(r.fiches['tana-mme-aina'].last, 'GARDÉE'); // jamais remplacée
  assert.equal(r.fiches['tana-technologie'].usual, 'Nomena'); // rapprochée par ses classes
  assert.equal(r.added, 1);
});

test('compétences réécrites après un premier import : correction de la Direction, carnet inchangé', () => {
  const people = ['EXEMPLE Aina'];
  const first = buildTanaNotes({ fiches: [{ fileName: 'a.xlsx', notes: notes('2de', 'Anglais', 'Mme Exemple', people, [['12']]), app: app('2de', people, ['Bien.']) }], students });
  const fiche2 = { fileName: 'a.xlsx', notes: notes('2de', 'Anglais', 'Mme Exemple', people, [['12']]), app: app('2de', people, ['Bien.'], 'Compétences travaillées ce trimestre : 1. Comprendre un document.  2. Argumenter.') };
  const t = tanaTeacherId('Mme Exemple');
  const again = buildTanaNotes({ fiches: [fiche2], students, roster: first.roster, carnets: first.carnets });
  assert.deepEqual(again.carnets[t].myComps['2de|Anglais'], ['Lire un texte', 'Rédiger']);
  assert.deepEqual(again.corrections[`comp|${t}|2de|Anglais`].text, ['Comprendre un document', 'Argumenter']);
  assert.equal(again.report.compsFixed, 1);
  const third = buildTanaNotes({ fiches: [fiche2], students, roster: first.roster, carnets: first.carnets, corrections: again.corrections });
  assert.equal(third.report.compsFixed, 0); // déjà corrigé : rien de nouveau
});
