// Impression d'une partie de l'écran seulement (grilles, listes, tickets…) : le contenu est copié à
// la racine de la page et le reste de l'application est masqué le temps de l'impression, avec un
// format de page propre au document.
// Avec un titre : marges réduites au plus juste et, en bas de chaque page, le nom de l'école,
// le titre du document et le numéro de page (« 1/2 »).
import { siteName } from './site.js';
export const SCHOOL = 'Lycée Chateaubriand';
const quote = (t) => `"${String(t).replace(/["\\]/g, '\\$&')}"`;

export function footerCss(title) {
  const box = 'font-family: Poppins, sans-serif; font-size: 7.5pt; color: #475569;';
  return `margin: 6mm 7mm 11mm 7mm;
    @bottom-left { content: ${quote(`${SCHOOL} · ${title}`)}; ${box} }
    @bottom-right { content: counter(page) "/" counter(pages); ${box} }`;
}

const inFrame = () => { try { return window.self !== window.top; } catch { return true; } };
/** Nom du PDF enregistré (le navigateur reprend le titre de la page) : document, site et date, pour que Tana et Tamatave ne s'écrasent pas. */
export function docFileName(base) {
  const b = String(base || document.title.replace(/\s+—\s+ENT Chateaubriand$/, '') || 'Document').trim();
  const site = siteName();
  return `${b}${new RegExp(site, 'i').test(b) ? '' : ` — ${site}`} — ${new Date().toISOString().slice(0, 10)}`;
}
const slug = (t) => (t || 'document').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

/**
 * Dans l'aperçu publié sur claude.ai, la page est dans un cadre qui interdit l'impression : on propose
 * alors un fichier .html autonome (mêmes styles) qui s'ouvre et lance l'impression tout seul.
 */
// Le contenu est placé dans #print-root, comme à l'impression directe : mêmes règles (pas d'ombre, pages blanches du recto-verso…).
// les tableaux imprimés gardent leur forme (jamais en cartes, même sur téléphone)
const clean = (html) => html.replace(/\bauto-cards\b/g, '');
async function printViaFile(source, pageCss, title, footer = true, bind = '') {
  const css = [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${title ?? 'Impression'}</title>`
    + `<style>${css}</style><style>body{background:#fff;margin:0}@page{${pageCss} ${title && footer ? footerCss(title) : ''}${bind}}</style></head>`
    + `<body><div id="print-root">${clean(source.innerHTML)}</div><script>window.addEventListener('load',function(){setTimeout(function(){window.print()},400)})<\/script></body></html>`;
  const { saveFile } = await import('./download.js');
  return saveFile(`${slug(docFileName(title))}.html`, html);
}

/** footer : false pour une page sans pied de page (emplois du temps). */
// iPhone / iPad : Safari imprime toujours en portrait (il ignore « size: landscape ») ; une page prévue en paysage
// y est tournée d'un quart de tour pour remplir la feuille.
const isIos = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const ROTATE_CSS = `@media print {
  #print-root .rot-page { position: relative; width: 180mm; height: 255mm; overflow: hidden; break-after: page; page-break-after: always; }
  #print-root .rot-page:last-child { break-after: auto; page-break-after: auto; }
  #print-root .rot-inner { position: absolute; top: 0; left: 0; width: 274mm; height: 194mm; transform-origin: top left; transform: translateX(180mm) rotate(90deg) scale(0.93); }
}`;

/** rotateOnPhone : document d'une page en paysage (grilles du conseil), tourné sur iPhone. */
export function printOnly(selector, pageCss, title, { footer = true, binding = false, rotateOnPhone = false, fileName } = {}) {
  // reliure : marge de gauche élargie (impression recto)
  const bind = binding ? ' margin-left: 20mm;' : '';
  const source = document.querySelector(selector);
  if (!source) return;
  if (inFrame()) { printViaFile(source, `${pageCss}`, fileName ?? title, footer, bind); return; }
  // une impression précédente encore en place (iPhone) : on la retire
  document.querySelectorAll('#print-root, style[data-print]').forEach((x) => x.remove());
  const copy = document.createElement('div');
  copy.id = 'print-root';
  const rotate = rotateOnPhone && /landscape/.test(pageCss) && isIos();
  copy.innerHTML = rotate ? `<div class="rot-page"><div class="rot-inner">${clean(source.innerHTML)}</div></div>` : clean(source.innerHTML);
  const style = document.createElement('style');
  style.dataset.print = '';
  style.textContent = `@media print { @page { ${rotate ? pageCss.replace('landscape', 'portrait') : pageCss} ${title && footer ? footerCss(title) : ''}${bind} } #root { display: none; } }${rotate ? ROTATE_CSS : ''}`;
  document.body.append(copy, style);
  // Sur iPhone, l'impression ne bloque pas la page et « afterprint » arrive avant que la feuille soit
  // préparée : on garde alors la copie (invisible à l'écran) quelques minutes.
  const start = Date.now();
  const oldTitle = document.title;
  document.title = docFileName(fileName ?? title); // nom proposé par « Enregistrer en PDF »
  const remove = () => { copy.remove(); style.remove(); document.title = oldTitle; };
  const done = () => { window.removeEventListener('afterprint', done); if (Date.now() - start > 1500) remove(); else setTimeout(remove, 5 * 60 * 1000); };
  window.addEventListener('afterprint', done);
  window.print();
}
