// Petit fabricant de PDF, sans bibliothèque : une page A4, du texte avec une police TrueType intégrée
// (Poppins, comme à l'écran), des images JPEG et le mode « produit » (tampon et signature posés sur le texte
// sans le cacher). Suffisant pour un certificat ; rien n'est envoyé ailleurs.

// Windows-1252 (WinAnsi) : octets 128-159 → caractères
const W1252 = { 0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x2c6, 0x89: 0x2030, 0x8a: 0x160, 0x8b: 0x2039, 0x8c: 0x152, 0x8e: 0x17d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x2dc, 0x99: 0x2122, 0x9a: 0x161, 0x9b: 0x203a, 0x9c: 0x153, 0x9e: 0x17e, 0x9f: 0x178 };
const UNI_TO_BYTE = Object.fromEntries(Object.entries(W1252).map(([b, u]) => [u, Number(b)]));
const codeOf = (u) => (u >= 32 && u < 127) || (u >= 160 && u <= 255) ? u : UNI_TO_BYTE[u] ?? (u === 0x202f ? 160 : 63); // inconnu → « ? »
const uniOf = (b) => (b >= 128 && b < 160 ? W1252[b] ?? 0 : b);

/** Lit ce qu'il faut d'une police TrueType : chasse des caractères WinAnsi, métriques. */
export function parseTTF(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = v.getUint16(4); const t = {};
  for (let i = 0; i < n; i++) { const o = 12 + i * 16; t[String.fromCharCode(...bytes.subarray(o, o + 4))] = v.getUint32(o + 8); }
  for (const k of ['head', 'hhea', 'hmtx', 'cmap', 'OS/2', 'post']) if (t[k] === undefined) throw new Error(`police incomplète (${k})`);
  const upm = v.getUint16(t.head + 18);
  const bbox = [v.getInt16(t.head + 36), v.getInt16(t.head + 38), v.getInt16(t.head + 40), v.getInt16(t.head + 42)];
  const nMetrics = v.getUint16(t.hhea + 34);
  const adv = (g) => v.getUint16(t.hmtx + 4 * Math.min(g, nMetrics - 1));
  // cmap : table Windows Unicode (3,1), format 4
  let sub = null;
  for (let i = 0, c = v.getUint16(t.cmap + 2); i < c; i++) {
    const o = t.cmap + 4 + i * 8;
    if (v.getUint16(o) === 3 && v.getUint16(o + 2) === 1) sub = t.cmap + v.getUint32(o + 4);
  }
  if (sub === null || v.getUint16(sub) !== 4) throw new Error('police sans table Unicode');
  const seg = v.getUint16(sub + 6) / 2; const ends = sub + 14; const starts = ends + seg * 2 + 2; const deltas = starts + seg * 2; const ranges = deltas + seg * 2;
  const glyph = (u) => {
    for (let i = 0; i < seg; i++) {
      if (u > v.getUint16(ends + i * 2)) continue;
      const s = v.getUint16(starts + i * 2); if (u < s) return 0;
      const d = v.getInt16(deltas + i * 2); const r = v.getUint16(ranges + i * 2);
      if (!r) return (u + d) & 0xffff;
      const g = v.getUint16(ranges + i * 2 + r + (u - s) * 2);
      return g ? (g + d) & 0xffff : 0;
    }
    return 0;
  };
  const widths = []; for (let b = 32; b <= 255; b++) widths.push(Math.round((adv(glyph(uniOf(b))) * 1000) / upm));
  const s = (x) => Math.round((x * 1000) / upm);
  return {
    bytes, widths,
    ascent: s(v.getInt16(t['OS/2'] + 68)), descent: s(v.getInt16(t['OS/2'] + 70)),
    capHeight: v.getUint16(t['OS/2']) >= 2 ? s(v.getInt16(t['OS/2'] + 88)) : s(v.getInt16(t['OS/2'] + 68)),
    bbox: bbox.map(s), italic: v.getInt32(t.post + 4) / 65536,
  };
}

/** Largeur d'un texte (points) dans une police lue par parseTTF. */
export const textWidth = (font, text, size) => [...String(text)].reduce((w, ch) => w + (font.widths[codeOf(ch.codePointAt(0)) - 32] ?? 500), 0) * size / 1000;

/** Coupe un texte en lignes d'au plus maxWidth points. */
export function wrap(font, text, size, maxWidth) {
  const lines = []; let line = '';
  for (const word of String(text).split(/ +/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(font, next, size) > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const enc = new TextEncoder();
const latin = (str) => Uint8Array.from([...str].map((c) => c.charCodeAt(0) & 0xff));
/** Chaîne PDF « ( … ) » en WinAnsi, caractères spéciaux échappés. */
export function pdfString(text) {
  let out = '(';
  for (const ch of String(text)) {
    const b = codeOf(ch.codePointAt(0));
    out += b === 40 || b === 41 || b === 92 ? `\\${String.fromCharCode(b)}` : b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : String.fromCharCode(b);
  }
  return `${out})`;
}

/**
 * Page A4 en points (origine en haut à gauche, pour simplifier) :
 *  page.text(x, y, texte, { font: 'R'|'B', size, color: [r,g,b], align: 'left'|'center'|'right', width, wordSpacing })
 *  page.image(nom, x, y, l, h, { multiply })
 * fonts : { R: parseTTF(...), B: parseTTF(...) } ; images : { nom: { jpeg: Uint8Array, w, h } }.
 */
export function makePage(fonts) {
  const H = 841.89; const ops = []; const used = new Set();
  const f2 = (n) => Number(n.toFixed(2));
  return {
    W: 595.28, H, ops, used,
    text(x, y, text, { font = 'R', size = 10, color = [0, 0, 0], align = 'left', width = 0, wordSpacing = 0 } = {}) {
      const w = textWidth(fonts[font], text, size) + wordSpacing * (String(text).split(' ').length - 1);
      const x0 = align === 'center' ? x + (width - w) / 2 : align === 'right' ? x + width - w : x;
      ops.push(`BT ${color.map(f2).join(' ')} rg /F${font} ${f2(size)} Tf ${f2(wordSpacing)} Tw ${f2(x0)} ${f2(H - y)} Td ${pdfString(text)} Tj ET`);
    },
    /** Paragraphe justifié (dernière ligne à gauche) ; renvoie la hauteur occupée. */
    paragraph(x, y, text, { width, size = 10, leading = 1.375, font = 'R', justify = true, color } = {}) {
      const lines = wrap(fonts[font], text, size, width);
      lines.forEach((l, i) => {
        const gaps = l.split(' ').length - 1;
        const ws = justify && i < lines.length - 1 && gaps ? (width - textWidth(fonts[font], l, size)) / gaps : 0;
        this.text(x, y + size + i * size * leading, l, { font, size, wordSpacing: ws, color });
      });
      return lines.length * size * leading;
    },
    measure: (text, { width, size = 10, font = 'R' } = {}) => wrap(fonts[font], text, size, width).length,
    width: (text, size = 10, font = 'R') => textWidth(fonts[font], text, size),
    image(name, x, y, w, h, { multiply = false } = {}) {
      used.add(name);
      ops.push(`q ${multiply ? '/GSm gs ' : ''}${f2(w)} 0 0 ${f2(h)} ${f2(x)} ${f2(H - y - h)} cm /Im${name} Do Q`);
    },
  };
}

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Assemble le fichier PDF (Uint8Array). */
export async function buildPdf(page, fonts, images = {}, { title = '' } = {}) {
  const objs = []; // [num] = Uint8Array[] (morceaux)
  const add = (parts) => { objs.push(parts); return objs.length; };
  const stream = async (dict, data, compress = true) => {
    const z = compress ? await deflate(data) : null;
    const body = z ?? data;
    return [enc.encode(`<< ${dict}${z ? ' /Filter /FlateDecode' : ''} /Length ${body.length} >>\nstream\n`), body, enc.encode('\nendstream')];
  };
  const fontRefs = {};
  for (const [k, f] of Object.entries(fonts)) {
    const file = add(await stream(`/Length1 ${f.bytes.length}`, f.bytes));
    const name = `Poppins${k === 'B' ? '-Bold' : ''}`;
    const desc = add([enc.encode(`<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${f.bbox.join(' ')}] /ItalicAngle ${f.italic} /Ascent ${f.ascent} /Descent ${f.descent} /CapHeight ${f.capHeight} /StemV ${k === 'B' ? 140 : 80} /FontFile2 ${file} 0 R >>`)]);
    fontRefs[k] = add([enc.encode(`<< /Type /Font /Subtype /TrueType /BaseFont /${name} /FirstChar 32 /LastChar 255 /Widths [${f.widths.join(' ')}] /Encoding /WinAnsiEncoding /FontDescriptor ${desc} 0 R >>`)]);
  }
  const imgRefs = {};
  for (const name of page.used) {
    const im = images[name]; if (!im) throw new Error(`image manquante : ${name}`);
    imgRefs[name] = add(await stream(`/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, im.jpeg, false));
  }
  // le filtre DCTDecode est déjà dans le dictionnaire : pas de compression en plus
  const gs = add([enc.encode('<< /Type /ExtGState /BM /Multiply >>')]);
  const content = add(await stream('', latin(page.ops.join('\n'))));
  const pagesNum = objs.length + 2;
  const res = `/Font << ${Object.entries(fontRefs).map(([k, n]) => `/F${k} ${n} 0 R`).join(' ')} >> /XObject << ${Object.entries(imgRefs).map(([k, n]) => `/Im${k} ${n} 0 R`).join(' ')} >> /ExtGState << /GSm ${gs} 0 R >>`;
  const pageNum = add([enc.encode(`<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${page.W} ${page.H}] /Resources << ${res} >> /Contents ${content} 0 R >>`)]);
  add([enc.encode(`<< /Type /Pages /Kids [${pageNum} 0 R] /Count 1 >>`)]);
  const info = add([enc.encode(`<< /Title ${pdfString(title)} /Producer (ENT Lycee Chateaubriand) >>`)]);
  const catalog = add([enc.encode(`<< /Type /Catalog /Pages ${pagesNum} 0 R >>`)]);
  // écriture avec la table des positions
  const chunks = [enc.encode('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')]; let pos = chunks[0].length; const offsets = [];
  objs.forEach((parts, i) => {
    offsets.push(pos);
    const head = enc.encode(`${i + 1} 0 obj\n`); const tail = enc.encode('\nendobj\n');
    [head, ...parts, tail].forEach((c) => { chunks.push(c); pos += c.length; });
  });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  chunks.push(enc.encode(xref));
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0;
  chunks.forEach((c) => { out.set(c, o); o += c.length; });
  return out;
}
