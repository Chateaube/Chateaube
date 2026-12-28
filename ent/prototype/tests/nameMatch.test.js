import test from 'node:test';
import assert from 'node:assert/strict';
import { closest } from '../src/rules/nameMatch.js';

test('noms écrits autrement : proposé si un seul élève ressemble, sinon à choisir', () => {
  const list = ['ESSAIRIVO YANNIS MAEL', 'ESSAIRIVO MATHIAS', 'TESTINE BENOIT'];
  assert.equal(closest('ESSAIRIVO Yanis', list).best, 'ESSAIRIVO YANNIS MAEL');
  assert.equal(closest('ESSAIRIVO', list).best, '');
  assert.equal(closest('AUTRE Nom', list).best, '');
  assert.equal(closest('TESTINE', list).sorted[0], 'TESTINE BENOIT');
});
