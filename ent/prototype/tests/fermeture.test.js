import test from 'node:test';
import assert from 'node:assert/strict';
import { annonce, dateLongue } from '../src/rules/fermeture.js';

test('réaménagement : date annoncée en toutes lettres', () => {
  assert.equal(dateLongue('2027-01-04'), 'lundi 4 janvier 2027');
  assert.equal(dateLongue('2027-03-01'), 'lundi 1er mars 2027');
  assert.equal(annonce('2027-01-04', '2026-12-30'), 'De retour le lundi 4 janvier 2027');
});
test('réaménagement : sans date ou date passée, aucune date fausse', () => {
  assert.equal(annonce(null, '2026-12-30'), 'De retour très bientôt');
  assert.equal(annonce('2026-12-29', '2026-12-30'), 'De retour très bientôt');
  assert.equal(annonce('2026-12-30', '2026-12-30'), 'De retour aujourd\'hui');
});
