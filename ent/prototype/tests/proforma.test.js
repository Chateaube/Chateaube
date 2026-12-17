import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proformaLines, proformaPeriods, inProformaPeriod, nextProformaNumber, groupTuition, signerTitle } from '../src/rules/proforma.js';

// échéances fictives d'un élève
const items = [
  { key: 'REINSCRIPTION', label: 'Réinscription', amount: 100, due: '2026-09-01', status: 'PAYE' },
  { key: 'ECO-9', label: 'Frais de scolarité septembre 2026', short: 'Septembre 2026', amount: 50, month: 9, due: '2026-09-05', status: 'PAYE' },
  { key: 'ECO-12', label: 'Frais de scolarité décembre 2026', short: 'Décembre 2026', amount: 50, month: 12, due: '2026-12-05', status: 'A_ECHOIR' },
  { key: 'ECO-1', label: 'Frais de scolarité janvier 2027', short: 'Janvier 2027', amount: 50, month: 1, due: '2027-01-05', status: 'A_ECHOIR' },
  { key: 'ECO-4', label: 'Frais de scolarité avril 2027', short: 'Avril 2027', amount: 50, month: 4, due: '2027-04-05', status: 'A_ECHOIR' },
  { key: 'X', label: 'Offert', amount: 0, due: '2026-09-01', status: 'EXONERE' },
];

test('pro forma : lignes de la période, lignes libres, total', () => {
  assert.equal(proformaLines(items, 'ANNEE').total, 300);
  assert.deepEqual(proformaLines(items, 'T1').lines.map((l) => l.key), ['REINSCRIPTION', 'ECO-9']);
  assert.deepEqual(proformaLines(items, 'T2').lines.map((l) => l.key), ['ECO-12', 'ECO-1']);
  assert.deepEqual(proformaLines(items, 'M2027-01').lines.map((l) => l.label), ['Frais de scolarité — Janvier 2027']);
  const r = proformaLines(items, 'T3', [{ label: 'Natation', unit: '10', qty: '20' }, { label: '', unit: 5, qty: 1 }]);
  assert.deepEqual(r.lines.map((l) => [l.label, l.total]), [['Frais de scolarité — Avril 2027', 50], ['Natation', 200]]);
  assert.equal(r.total, 250);
  assert.equal(inProformaPeriod(items[2], 'M2026-12'), true);
});

test('pro forma : périodes et numéros', () => {
  const p = proformaPeriods(2026);
  assert.equal(p.length, 14);
  assert.deepEqual(p[4], ['M2026-09', 'septembre 2026']);
  assert.deepEqual(p.at(-1), ['M2027-06', 'juin 2027']);
  assert.equal(nextProformaNumber([], 'TMV', 2026), 'PF-TMV-26-001');
  assert.equal(nextProformaNumber([{ number: 'PF-TMV-26-004' }, { number: 'PF-TNR-26-009' }], 'TMV', 2026), 'PF-TMV-26-005');
});

test('pro forma : mois de scolarité regroupés sur une ligne', () => {
  const { lines } = proformaLines(items, 'T2', [{ label: 'Tee-shirt', unit: 5, qty: 2 }]);
  const g = groupTuition(lines);
  assert.deepEqual(g.map((l) => [l.label, l.unit, l.qty, l.total]), [['Frais de scolarité (Décembre 2026 / Janvier 2027)', 50, 2, 100], ['Tee-shirt', 5, 2, 10]]);
  const t3 = groupTuition(proformaLines([...items, { key: 'ECO-5', label: 'Frais de scolarité mai 2027', short: 'Mai 2027', amount: 60, month: 5, due: '2027-05-05' }], 'T3').lines);
  assert.deepEqual(t3.map((l) => [l.label, l.unit, l.qty, l.total]), [['Frais de scolarité (Avril / Mai 2027)', 110, 1, 110]]);
});

test('pro forma : intitulé selon la personne qui imprime', () => {
  assert.equal(signerTitle('DIRECTION'), 'La Direction');
  assert.equal(signerTitle('BUREAU', true), 'L\'Économe');
  assert.equal(signerTitle('BUREAU', false), 'Le Secrétariat');
});
