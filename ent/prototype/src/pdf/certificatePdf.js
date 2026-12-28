// Certificat de scolarité signé en PDF (pour l'envoi par e-mail) : même texte et même disposition que la page
// imprimée (Certificate.jsx), police Poppins intégrée, logo, signature et tampon numériques de la Direction.
import { parseTTF, makePage, buildPdf } from './miniPdf.js';
import { certificateText } from '../components/Certificate.jsx';
import logo from '../assets/logo-chateaubriand.png';

const MM = 72 / 25.4; const PX = 0.75;
const NAVY = [0, 66 / 255, 127 / 255]; const GREY = [0.28, 0.33, 0.41];

// polices servies par le site (…/ent/fonts/), lues une fois
let fontsP = null;
export function loadFonts(base = '/ent/fonts/') {
  if (!fontsP) {
    const one = async (f) => {
      const res = await fetch(`${base}${f}`); const b = new Uint8Array(await res.arrayBuffer());
      if (!res.ok || b[0] !== 0 || b[1] !== 1) throw new Error('police introuvable');
      return parseTTF(b);
    };
    fontsP = Promise.all([one('Poppins-Regular.ttf'), one('Poppins-Bold.ttf')]).then(([R, B]) => ({ R, B })).catch((e) => { fontsP = null; throw e; });
  }
  return fontsP;
}

/** Image (adresse ou data URL) → JPEG sur fond blanc, au plus maxW pixels de large. */
export function toJpeg(src, maxW = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxW / img.naturalWidth); const w = Math.max(1, Math.round(img.naturalWidth * k)); const h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      const bin = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]);
      resolve({ jpeg: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)), w, h });
    };
    img.onerror = () => reject(new Error('image illisible'));
    img.src = src;
  });
}

/**
 * Dispose le certificat sur une page A4 (moitié haute, comme l'impression). Séparé du chargement des images
 * pour être testé : images = { logo: {w,h}, sig?: {w,h}, stamp?: {w,h} }.
 */
export function layoutCertificate(page, fonts, t, images) {
  const X0 = 10 * MM; const Y0 = 8 * MM; const inner = 190 * MM; const gap = 24 * PX;
  const leftW = (inner - gap) * 0.34; const rx = X0 + leftW + gap; const rw = inner - leftW - gap;
  const size = 11.5 * PX; const lh = size * 1.375; const small = 9.5 * PX;
  // colonne de gauche : logo, devise, adresses des deux sites
  const logoW = 52 * MM; const logoH = (logoW * images.logo.h) / images.logo.w;
  page.image('logo', X0, Y0, logoW, logoH);
  let y = Y0 + logoH + 32 * PX;
  t.tagline.forEach((l) => { page.text(X0, y + small, l, { size: small }); y += small * 1.375; });
  t.sites.forEach((lines) => { y += 24 * PX; lines.forEach((l) => { page.text(X0, y + small, l, { size: small, color: NAVY }); y += small * 1.25; }); });
  // colonne de droite
  y = Y0;
  page.text(rx, y + size, t.dateLine, { size, width: rw, align: 'right' }); y += lh + 48 * PX;
  page.text(rx, y + 15 * PX, t.title, { font: 'B', size: 15 * PX, width: rw, align: 'center' }); y += 15 * PX * 1.375 + 24 * PX;
  y += page.paragraph(rx, y, t.intro, { width: rw, size }) + 16 * PX;
  page.text(rx, y + size, t.name, { font: 'B', size, width: rw, align: 'center' }); y += lh;
  page.text(rx, y + size, t.birth, { font: 'B', size, width: rw, align: 'center' }); y += lh + 16 * PX;
  y += page.paragraph(rx, y, t.body, { width: rw, size }) + 12 * PX;
  page.text(rx, y + size, t.closing, { size });
  // code de vérification : centré tout en bas, dans la marge
  if (t.codeLine) page.text(X0, (148 - 3) * MM, t.codeLine, { size: 8 * PX, width: inner, align: 'center', color: GREY });
  // en bas à droite : titre, signature (le tampon la recouvre en partie, ou les deux dans une seule image), nom
  const fit = (im, maxW, maxH) => { if (!im) return null; const ar = im.w / im.h; const w = Math.min(maxW, maxH * ar); return { w, h: w / ar }; };
  const both = fit(images.both, 55 * MM, 27 * MM); const stamp = both ? null : fit(images.stamp, 45 * MM, 27 * MM);
  const sig = both ? null : fit(images.sig, 45 * MM, (stamp ? 19 : 15) * MM);
  const areaH = both || stamp ? 27 * MM : sig?.h ?? 0;
  const blockW = Math.max(page.width(t.signTitle, size), page.width(t.signName, size, 'B'), both?.w ?? 0, sig?.w ?? 0, stamp ? 10 * MM + stamp.w : 0);
  const bx = rx + rw - 24 * PX - blockW; const by = Y0 + (148 - 16 - 8) * MM - lh * 2 - areaH;
  page.text(bx, by + size, t.signTitle, { size });
  const mid = (im) => by + lh + (areaH - im.h) / 2;
  if (both) page.image('both', bx, mid(both), both.w, both.h, { multiply: true });
  if (stamp) page.image('stamp', bx + 10 * MM, mid(stamp), stamp.w, stamp.h, { multiply: true });
  if (sig) page.image('sig', bx, mid(sig), sig.w, sig.h, { multiply: true });
  if (t.signName) page.text(bx, by + lh + areaH + size, t.signName, { font: 'B', size });
  return page;
}

/** Certificat signé (demande de « Documents à signer ») → PDF (Uint8Array). */
export async function certificatePdf({ profile, signatory, date, code, signatureUrl, stampUrl, bothUrl }) {
  const fonts = await loadFonts();
  const images = { logo: await toJpeg(logo, 1200) };
  if (bothUrl) images.both = await toJpeg(bothUrl);
  else if (signatureUrl) images.sig = await toJpeg(signatureUrl);
  if (stampUrl && !bothUrl) images.stamp = await toJpeg(stampUrl);
  const t = certificateText({ profile, signatory, date, code });
  const page = layoutCertificate(makePage(fonts), fonts, t, images);
  return buildPdf(page, fonts, images, { title: `Certificat de scolarité — ${profile.lastName} ${profile.firstName}` });
}

/** Uint8Array → base64 (pour l'envoi). */
export function toBase64(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
