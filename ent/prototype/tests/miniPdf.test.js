import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTTF, textWidth, wrap, pdfString, makePage, buildPdf } from '../src/pdf/miniPdf.js';

const font = (f) => parseTTF(new Uint8Array(readFileSync(new URL(`../../fonts/${f}`, import.meta.url))));
const R = font('Poppins-Regular.ttf'); const B = font('Poppins-Bold.ttf');

test('PDF : police Poppins lue, accents en WinAnsi, chaînes échappées', () => {
  assert.equal(R.widths.length, 224);
  assert.ok(textWidth(B, 'CERTIFICAT', 10) > textWidth(R, 'CERTIFICAT', 10));
  assert.equal(pdfString('é (a) \\ ’'), '(\\351 \\(a\\) \\\\ \\222)');
  assert.ok(wrap(R, 'mot '.repeat(60).trim(), 9, 200).length > 3);
});

test('PDF : fichier complet, lisible (en-tête, table, fin)', async () => {
  const fonts = { R, B }; const p = makePage(fonts);
  p.text(40, 40, 'Tamatave, le 17 décembre 2026', { width: 500, align: 'right' });
  p.paragraph(40, 80, "est régulièrement inscrite au sein de notre établissement pour l'année scolaire 2026 – 2027.", { width: 200 });
  const pdf = new TextDecoder('latin1').decode(await buildPdf(p, fonts, {}, { title: 'Essai' }));
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.match(pdf, /\/Subtype \/TrueType \/BaseFont \/Poppins-Bold/);
  assert.match(pdf, /startxref\n\d+\n%%EOF\n$/);
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
});
