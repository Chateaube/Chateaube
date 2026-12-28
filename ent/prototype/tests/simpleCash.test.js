import test from 'node:test';
import assert from 'node:assert/strict';
import { simpleMonth, lastDate } from '../src/rules/simpleCash.js';
import { toTransactions } from '../src/rules/treasury.js';

test('caisse en bref : entré, sorti, différence, sans compter deux fois', () => {
  const tx = toTransactions({
    cash: [
      { id: 'a', date: '2026-12-01', dir: 'IN', nature: 'Encaissement famille', amount: 500 },
      { id: 'b', date: '2026-12-02', dir: 'OUT', nature: 'Dépôt en banque', amount: 300 },
      { id: 'c', date: '2026-12-03', dir: 'OUT', nature: 'Dépense de fonctionnement', amount: 100, expenseId: 'e' },
    ],
    expenses: [{ id: 'e', label: 'Craies', category: 'Fournitures', amount: 100, status: 'PAYE', date: '2026-12-03' }, { id: 'f', category: 'Autre', amount: 9, status: 'EN_ATTENTE', due: '2026-12-30' }],
  });
  const v = simpleMonth(tx, '2026-12', { 'x-e': 'Craies' });
  assert.deepEqual([v.in, v.out, v.left, v.rows.length], [500, 100, 400, 2]);
  const y = simpleMonth([...tx, { id: 'p', type: 'DEPENSE', status: 'PAYE', category: 'Prélèvements de la Direction', amount: 50, date: '2026-11-01' }], '', {}, [{ date: '2026-12-02', nature: 'Dépôt en banque', amount: 300 }]);
  assert.deepEqual([y.in, y.out, y.draw, y.bank, y.result, y.left], [500, 100, 50, 300, 400, 50]); // année : solde après prélèvements et banque
  assert.equal(v.rows[0].label, 'Craies');
  assert.equal(lastDate(tx, 'RECETTE'), '2026-12-01');
});
