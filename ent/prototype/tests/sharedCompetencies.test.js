import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedClasses } from '../src/rules/sharedCompetencies.js';

test('mêmes compétences Générale / STMG : anglais, espagnol, EMC et EPS seulement, même année', () => {
  const all = (subject) => ['2de', '1re Générale', '1re STMG', 'Terminale Générale', 'Terminale STMG'].map((cls) => ({ id: `${cls}|${subject}`, cls, subject }));
  const of = (subject, cls) => { const l = all(subject); return sharedClasses(l.find((x) => x.cls === cls), l).map((x) => x.cls); };
  assert.deepEqual(of('Anglais', 'Terminale STMG'), ['Terminale Générale']);
  assert.deepEqual(of('Espagnol', '1re Générale'), ['1re STMG']);
  assert.deepEqual(of('Anglais', '2de'), []);
  for (const s of ['EMC', 'Enseignement moral et civique', 'EPS', 'Éducation physique et sportive']) assert.deepEqual(of(s, '1re STMG'), ['1re Générale'], s);
  for (const s of ['Philosophie', 'Français', 'Histoire-géographie', 'Mathématiques', 'Enseignement scientifique']) for (const c of ['1re STMG', 'Terminale STMG', 'Terminale Générale']) assert.deepEqual(of(s, c), [], `${s} ${c}`);
});
