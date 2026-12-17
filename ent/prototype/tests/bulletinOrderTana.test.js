import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderSubjects } from '../src/rules/bulletin.js';

test('ordre du bulletin : matières séparées de Tana à la place des matières combinées de Tamatave', () => {
  const tmv = ['Français', 'Histoire-géographie', 'Anglais', 'Mathématiques', 'Droit et économie', 'MSGN', 'Enseignement de mercatique', 'EPS'];
  const tana = ['EPS', 'Mercatique', 'Management', 'Économie', 'Droit', 'Mathématiques', 'Anglais', 'Français', 'Histoire-géographie'].map((label) => ({ label }));
  assert.deepEqual(orderSubjects(tana, tmv).map((r) => r.label),
    ['Français', 'Histoire-géographie', 'Anglais', 'Mathématiques', 'Droit', 'Économie', 'Management', 'Mercatique', 'EPS']);
  // Tamatave : inchangé
  assert.deepEqual(orderSubjects([...tmv].reverse().map((label) => ({ label })), tmv).map((r) => r.label), tmv);
});

test('ordre de l\'école sans ordre choisi : Droit et économie, puis MSGN, puis mercatique', () => {
  const rows = ['EPS', 'Enseignement de mercatique', 'MSGN', 'Droit et économie', 'Mathématiques'].map((label) => ({ label }));
  assert.deepEqual(orderSubjects(rows, []).map((r) => r.label), ['Mathématiques', 'Droit et économie', 'MSGN', 'Enseignement de mercatique', 'EPS']);
});
