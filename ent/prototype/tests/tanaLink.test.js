import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relinkRoster, mergeCarnets, unlinkedTeachers } from '../src/rules/tanaLink.js';
import { buildTanaNotes } from '../src/rules/tanaNotes.js';

const roster = {
  students: [{ cls: '2de', lastName: 'ESSAI', firstName: 'Camille' }],
  services: { 'tana-m-exemple': [{ subject: 'Mathématiques', classes: ['2de'] }], u9: [{ subject: 'SNT', classes: ['2de'] }] },
  names: { 'tana-m-exemple': 'M. Exemple', u9: 'Mme Autre' },
  owners: { '2de|Mathématiques': 'tana-m-exemple' }, writers: {}, reopen: { 'tana-m-exemple': ['T1'] },
};

test('Tana : relier un professeur des fiches à son compte', () => {
  assert.deepEqual(unlinkedTeachers(roster).map((t) => t.id), ['tana-m-exemple']);
  const r = relinkRoster(roster, 'tana-m-exemple', 'u1');
  assert.deepEqual(r.services.u1, [{ subject: 'Mathématiques', classes: ['2de'] }]);
  assert.equal(r.services['tana-m-exemple'], undefined);
  assert.equal(r.names.u1, 'M. Exemple');
  assert.equal(r.owners['2de|Mathématiques'], 'u1');
  assert.deepEqual(r.reopen, { u1: ['T1'] });
  assert.deepEqual(r.links, { 'tana-m-exemple': 'u1' });
  assert.deepEqual(r.services.u9, roster.services.u9); // les autres ne bougent pas
  assert.deepEqual(unlinkedTeachers(r), []);
});

test('Tana : carnet copié sur le compte, jamais écrasé', () => {
  const from = { evaluations: { '2de|Mathématiques': [{ id: 'e1' }] }, grades: { '2de|Mathématiques': { 'ESSAI Camille': { e1: 12 } } } };
  assert.deepEqual(mergeCarnets(from, {}), from);
  const to = { evaluations: { '2de|SNT': [{ id: 'e2' }] } };
  assert.deepEqual(Object.keys(mergeCarnets(from, to).evaluations).sort(), ['2de|Mathématiques', '2de|SNT']);
  assert.equal(mergeCarnets(from, { evaluations: { '2de|Mathématiques': [{ id: 'autre' }] } }), null);
});

test('Tana : une fiche importée après le lien va sur le compte', () => {
  const linked = relinkRoster(roster, 'tana-m-exemple', 'u1');
  const fiche = { fileName: 'f.xlsx', notes: [['Fiche de notes — 2de · Mathématiques · M. Exemple · 1er trimestre'], ['N°', 'Élève'], [1, 'ESSAI Camille']], app: [] };
  const out = buildTanaNotes({ fiches: [fiche], students: roster.students, roster: linked, carnets: {}, corrections: {} });
  assert.deepEqual(out.report.errors, []);
  assert.ok(!out.roster.services['tana-m-exemple'], JSON.stringify(Object.keys(out.roster.services)));
  assert.deepEqual(Object.keys(out.carnets), ['u1']);
  assert.deepEqual(out.roster.links, { 'tana-m-exemple': 'u1' });
});
