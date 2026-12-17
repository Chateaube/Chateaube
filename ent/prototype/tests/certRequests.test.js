import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCertRequest } from '../src/online/certRequests.js';

test('demande de certificat : contenu limité, statut NOUVELLE, adresse seulement par e-mail', () => {
  const me = { lastName: 'EXEMPLE', firstName: 'Alex', cls: '1re Générale', notes: { secret: 1 } };
  const a = newCertRequest({ me, delivery: 'PAPIER', email: 'x@y.mg', now: 't' });
  assert.deepEqual(a, { type: 'CERTIFICAT', status: 'NOUVELLE', createdAt: 't', lastName: 'EXEMPLE', firstName: 'Alex', cls: '1re Générale', delivery: 'PAPIER', email: '', reason: '' });
  const b = newCertRequest({ me, delivery: 'EMAIL', email: ' parent@exemple.com ', reason: 'visa'.repeat(100) });
  assert.equal(b.email, 'parent@exemple.com');
  assert.equal(b.reason.length, 200);
  assert.equal(newCertRequest({ me, delivery: 'AUTRE' }).delivery, 'PAPIER');
});
