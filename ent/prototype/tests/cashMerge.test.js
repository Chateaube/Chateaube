import test from 'node:test';
import assert from 'node:assert/strict';
import { sameOperation, withoutRepeated, pieceOf } from '../src/rules/cashMerge.js';

test('reprises de caisse : même pièce remplacée, le reste gardé', () => {
  const rep = { id: 'rep-PAY-0001', date: '2026-10-01', amount: 100, student: 'ESSAI A', method: 'Espèces — reçu n° PAY-0001' };
  const edu = { id: 'edu-9', date: '2026-10-01', amount: 100, student: 'ESSAI A', method: 'reçu PAY-0001' };
  const twin = { ...edu, id: 'edu-10', method: 'reçu PAY-0002' }; // même élève, jour et montant, autre reçu : deux paiements
  assert.equal(pieceOf(rep), 'PAY-0001');
  assert.equal(sameOperation(rep, edu), true); assert.equal(sameOperation(rep, twin), false);
  const old = [rep, { id: 'tpl-SOR-0003', ref: 'SOR-0003', date: '2026-10-02', amount: 5, label: 'Craies' }, { id: 'x1', date: '2026-10-01', amount: 100, label: 'saisi dans l\'ENT' }];
  assert.deepEqual(withoutRepeated(old, [edu]).map((x) => x.id), ['tpl-SOR-0003', 'x1']);
  assert.equal(sameOperation({ id: 'tpl-2', date: 'd', amount: 5, label: 'Achat craies' }, { id: 'edu-4', date: 'd', amount: 5, label: 'Achat  Craies' }), true);
});
