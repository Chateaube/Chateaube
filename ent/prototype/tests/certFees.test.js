import test from 'node:test';
import assert from 'node:assert/strict';
import { lateTuition, mustRefuse, refusalText } from '../src/rules/certFees.js';

test('certificat : 1 mois de retard on signe, 2 mois on refuse (motif proposé)', () => {
  assert.equal(lateTuition(null), null);
  const one = lateTuition({ overdue: 100, late: [{ short: 'Novembre' }] });
  assert.equal(mustRefuse(one), false);
  const two = lateTuition({ overdue: 200, late: [{ short: 'Novembre' }, { label: 'Décembre' }] });
  assert.deepEqual(two.months, ['novembre', 'décembre']);
  assert.equal(mustRefuse(two), true);
  assert.match(refusalText(two), /novembre, décembre/);
  assert.ok(refusalText(two).length <= 200);
});

test('fiche de l\'élève : drapeau dès 2 mois, depuis le premier mois impayé', async () => {
  const { feesFlag, sinceText } = await import('../src/rules/certFees.js');
  assert.equal(feesFlag({ late: [{ short: 'Nov', due: '2026-11-05' }] }), null);
  assert.deepEqual(feesFlag({ late: [{ short: 'Déc', due: '2026-12-05' }, { short: 'Nov', due: '2026-11-05' }] }), { since: '2026-11-05', months: 2 });
  assert.equal(sinceText('2026-11-05'), '5 novembre 2026');
});
