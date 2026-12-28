// Photos et documents déposés depuis le téléphone ou l'ordinateur : les images sont réduites
// (une photo de téléphone pèse plusieurs Mo) ; un PDF est gardé tel quel s'il reste léger.
const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

export async function imageToDataUrl(file, maxSide = 1400, quality = 0.75) {
  const src = await readAsDataUrl(file);
  const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

/** Pièce du dossier : image réduite, ou PDF de moins de 1,5 Mo. */
export async function documentToDataUrl(file) {
  if (file.type.startsWith('image/')) return { kind: 'image', dataUrl: await imageToDataUrl(file), name: file.name };
  if (file.type === 'application/pdf') {
    if (file.size > 1.5 * 1024 * 1024) throw new Error('PDF trop lourd (1,5 Mo au plus) : envoyez plutôt une photo de chaque page.');
    return { kind: 'pdf', dataUrl: await readAsDataUrl(file), name: file.name };
  }
  throw new Error('Format non pris en charge : photo (JPG, PNG) ou PDF.');
}

/** Photo d'identité : recadrée au format 3 × 4, petite. */
export async function idPhotoToDataUrl(file) {
  const src = await readAsDataUrl(file);
  const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
  const W = 300; const H = 400;
  const ratio = W / H;
  let sw = img.width; let sh = img.height; let sx = 0; let sy = 0;
  if (sw / sh > ratio) { sw = sh * ratio; sx = (img.width - sw) / 2; } else { sh = sw / ratio; sy = (img.height - sh) / 4; }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  return c.toDataURL('image/jpeg', 0.8);
}

/** Zone encrée d'une image (pixels RGBA) sans les marges blanches : { x, y, w, h } ; tout si rien n'est trouvé. */
export function inkBox(px, w, h) {
  const lum = (i) => (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10;
  const hist = new Array(256).fill(0); for (let i = 0; i < px.length; i += 4) hist[Math.min(255, Math.floor(lum(i)))] += 1;
  let n = 0; let bg = 255; while (bg > 0 && (n += hist[bg]) < (w * h) / 4) bg -= 1; // papier : le quart le plus clair
  const cols = new Uint32Array(w); const rows = new Uint32Array(h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (lum((y * w + x) * 4) < bg - 60) { cols[x] += 1; rows[y] += 1; }
  const first = (a) => a.findIndex((v) => v > 1); const last = (a) => a.length - 1 - [...a].reverse().findIndex((v) => v > 1);
  if (first(cols) < 0 || first(rows) < 0) return { x: 0, y: 0, w, h };
  const pad = Math.round(Math.max(w, h) * 0.01);
  const x = Math.max(0, first(cols) - pad); const y = Math.max(0, first(rows) - pad);
  return { x, y, w: Math.min(w, last(cols) + pad + 1) - x, h: Math.min(h, last(rows) + pad + 1) - y };
}
/** Encre d'une couleur : tampon (bleu, rouge… coloré) ou signature (noir). Le reste devient blanc. */
export function keepInk(px, kind) {
  const out = new Uint8ClampedArray(px);
  for (let i = 0; i < px.length; i += 4) {
    const max = Math.max(px[i], px[i + 1], px[i + 2]); const colored = max - Math.min(px[i], px[i + 1], px[i + 2]) > 50;
    if (kind === 'TAMPON' ? !colored : colored || max > 170) { out[i] = 255; out[i + 1] = 255; out[i + 2] = 255; }
  }
  return out;
}
/** Signature ou tampon déposé : marges blanches retirées. ink : 'SIGNATURE' | 'TAMPON' pour ne garder qu'une encre. */
export async function inkToDataUrl(file, ink = null, maxSide = 900) {
  const src = await imageToDataUrl(file, 1800, 0.95);
  const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  if (ink) { d.data.set(keepInk(d.data, ink)); g.putImageData(d, 0, 0); }
  const b = inkBox(d.data, c.width, c.height); const k = Math.min(1, maxSide / Math.max(b.w, b.h));
  const o = document.createElement('canvas'); o.width = Math.max(1, Math.round(b.w * k)); o.height = Math.max(1, Math.round(b.h * k));
  const og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, o.width, o.height); og.drawImage(c, b.x, b.y, b.w, b.h, 0, 0, o.width, o.height);
  return o.toDataURL('image/jpeg', 0.9);
}
