import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardianEmails, absencesByStudent } from '../src/rules/parentMail.js';

test('e-mails aux parents : adresses de la fiche, absences récentes regroupées par élève', () => {
  const profiles = [{ lastName: 'ESSAI', firstName: 'Camille', cls: '2de', guardians: [{ email: 'Mere@Exemple.com' }, { email: 'pas une adresse' }, { email: 'pere@exemple.com' }, { email: 'autre@exemple.com' }] }];
  assert.deepEqual(guardianEmails('essai  camille', profiles), { emails: ['mere@exemple.com', 'pere@exemple.com'], cls: '2de' });
  assert.deepEqual(guardianEmails('INCONNU', profiles), { emails: [], cls: '' });
  const rows = [
    { id: 'a1', date: '2026-12-17', student: 'ESSAI Camille', kind: 'ABSENCE', slot: 'Journée' },
    { id: 'a2', date: '2026-12-16', student: 'ESSAI Camille', kind: 'RETARD', slot: '07h10 (+10 min)', justified: true },
    { id: 'a3', date: '2026-12-01', student: 'ESSAI Camille', kind: 'ABSENCE' }, // trop ancien
    { id: 'a4', date: '2026-12-17', student: 'AUTRE Élève', kind: 'ABSENCE', paper: true }, // relevé papier
    { id: 'a5', date: '2026-12-17', student: 'AUTRE Élève', kind: 'OBJET' },
  ];
  const g = absencesByStudent(rows, '2026-12-17');
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].items.map((x) => x.id), ['a1', 'a2']);
  assert.equal(g[0].items[1].justified, true);
});
