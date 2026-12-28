import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('bas des e-mails : mêmes coordonnées que le site (siteBrand.js), Tamatave et Tana', () => {
  const fn = fs.readFileSync(new URL('../../supabase/functions/comptes/index.ts', import.meta.url), 'utf8');
  const brand = fs.readFileSync(new URL('../src/siteBrand.js', import.meta.url), 'utf8');
  const all = [...brand.matchAll(/(address|phone|mail): '([^']+)'/g)].map((m) => m[2]);
  assert.equal(all.length, 6);
  all.forEach((v) => assert.ok(fn.includes(`'${v}'`), v));
});
