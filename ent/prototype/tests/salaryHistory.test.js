import test from 'node:test';
import assert from 'node:assert/strict';
import { salaryEntries, salaryTable, guessPerson } from '../src/rules/salaryHistory.js';
import { relabel, keepEdits, composeLabel } from '../src/rules/labels.js';
import { withoutTwins, uniqueIds } from '../src/rules/cashMerge.js';

const staff = [{ id: 'p1', name: 'ESSAI Camille' }, { id: 'p2', name: 'TEST Dominique' }, { id: 'p3', name: 'TEST Claude' }];
test('paies versées : proposées d\'après le libellé, jamais devinées si deux agents sont possibles', () => {
  assert.equal(guessPerson('Salaire Mme Essai', staff).staffId, 'p1');
  assert.equal(guessPerson('Avance TEST', staff), null);
  assert.deepEqual(guessPerson('Salaire portier', staff), { staffId: null, person: 'Portier' });
  const x = (id, label, amount, date, more) => ({ id, label, amount, date, status: 'PAYE', category: 'Salaires et avances', ...more });
  const t = salaryTable(salaryEntries({ staff, expenses: [x('a', 'Salaire Essai', 100, '2026-09-30'), x('b', 'Avance', 10, '2026-10-05', { person: 'ESSAI Camille', staffId: 'p1', payMonth: '2026-09' }), x('c', 'Avance TEST', 7, '2026-10-06'), x('d', 'x', 5, '2026-10-06', { status: 'ANNULE' })],
    movements: [{ id: 's1', dir: 'OUT', nature: 'Salaires', label: 'Salaire de décembre — ESSAI Camille', amount: 50, date: '2026-12-20' }] }));
  assert.equal(t.people.length, 1); assert.deepEqual(t.people[0].byMonth, { '2026-09': 110, '2026-12': 50 });
  assert.equal(t.loose.length, 1); assert.equal(t.total, 167);
  const [k, l] = salaryEntries({ staff: [], expenses: [x('a', 'Salaire Mme Zed septembre', 1, '2026-09-30', { person: 'ZED Alix' }), x('b', 'Salaire Mme Zed du 30/10', 1, '2026-10-30')] });
  assert.equal(k.guessed, false); assert.deepEqual([l.person, l.guessed], ['ZED Alix', true]);
});
test('libellé complété : origine et n° de pièce gardés, même après un nouvel import', () => {
  assert.equal(composeLabel({ what: 'Légalisation CNI', person: ' ', reason: 'dossier' }), 'Légalisation CNI — dossier');
  const old = { id: 'tpl-SOR-0009', ref: '', label: 'CNI légalisé (SOR-0009)', amount: 7, date: '2026-12-18', category: 'Autre' };
  const e = relabel(old, { what: 'Légalisation CNI', person: 'ESSAI', category: 'Prélèvements de la Direction' }, { by: 'D', at: 't' });
  assert.equal(e.ref, 'SOR-0009'); assert.equal(e.originalLabel, old.label);
  const [f] = keepEdits([{ id: 'edu-3', ref: 'SOR-0009', label: 'CNI légalisé', amount: 7, date: '2026-12-18', category: 'Autre' }], [e]);
  assert.deepEqual([f.id, f.label, f.category], ['edu-3', 'Légalisation CNI — ESSAI', 'Prélèvements de la Direction']);
  const z = relabel({ id: 'tpl-1', label: 'Achat', amount: 1, date: 'd' }, { what: 'Craies' });
  assert.equal(keepEdits([{ id: 'edu-8', label: 'achat', amount: 1, date: 'd' }], [{ ...z, editedAt: 't' }])[0].label, 'Craies');
});
test('même reçu deux fois dans un fichier : une fois ; même n° pour deux élèves : les deux, sans se remplacer', () => {
  const m = (student, n) => ({ id: `rep-${n}`, method: `reçu n° ${n}`, student, date: 'd', amount: 5, label: `Écolage — ${student}` });
  const r = withoutTwins([m('A', 'PAY-0001'), m('A', 'PAY-0001'), m('B', 'PAY-0001'), m('A', 'PAY-0002')]);
  assert.equal(r.twins.length, 1);
  assert.deepEqual(uniqueIds(r.kept).map((x) => x.id), ['rep-PAY-0001', 'rep-PAY-0001-2', 'rep-PAY-0002']);
});
