import test from 'node:test';
import assert from 'node:assert/strict';
import { guardianPeople, findParent, withChild } from '../src/rules/parentAccounts.js';

test('comptes parents : responsables, compte déjà créé (frères et sœurs), enfants', () => {
  const st = { guardians: [{ firstName: 'Hery', lastName: 'ESSAI', email: 'Hery@Exemple.MG', relation: 'Père' }, { name: 'ESSAI Lova Mia' }, { name: '' }, { firstName: 'Trois', lastName: 'X' }] };
  const g = guardianPeople(st);
  assert.equal(g.length, 2);
  assert.deepEqual(g[0], { first: 'Hery', last: 'ESSAI', email: 'hery@exemple.mg', relation: 'Père' });
  assert.deepEqual([g[1].first, g[1].last], ['Lova Mia', 'ESSAI']);
  const parents = [{ id: 'p1', first_name: 'Lova Mia', last_name: 'ESSAI', email: 'x@sans-email.invalid' }, { id: 'p2', first_name: 'Autre', last_name: 'NOM', email: 'hery@exemple.mg' }];
  assert.equal(findParent(parents, g[0]).id, 'p2'); // même e-mail
  assert.equal(findParent(parents, g[1]).id, 'p1'); // même nom
  assert.equal(findParent(parents, { first: 'Zz', last: 'Yy', email: '' }), null);
  assert.deepEqual(withChild(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(withChild(['a', 'b'], 'a', false), ['b']);
  assert.deepEqual(withChild(['a'], 'a'), ['a']);
});
