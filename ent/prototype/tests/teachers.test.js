import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTable, parseAssignments, teacherCount, byTeacher } from '../src/rules/importer.js';

test('un professeur sur plusieurs lignes (plusieurs matières) compte pour une personne', () => {
  const rows = parseTable('Nom\tMatière\tClasse\nMamy\tDroit, Économie\t1re STMG, Terminale STMG\nMamy\tManagement\t1re STMG\nHery\tAnglais\t3e').rows;
  const a = parseAssignments(rows);
  assert.equal(a.length, 3);
  assert.equal(teacherCount(a), 2);
  const g = byTeacher(a);
  assert.deepEqual(g.map((t) => [t.name, t.lines.length]), [['Mamy', 2], ['Hery', 1]]);
  assert.deepEqual(g[0].lines[0].subjects, ['Droit', 'Économie']);
});
