// Impression d'une partie de l'écran seulement (grilles, listes, tickets…) : le contenu est copié à
// la racine de la page et le reste de l'application est masqué le temps de l'impression, avec un
// format de page propre au document.
// Avec un titre : marges réduites au plus juste et, en bas de chaque page, le nom de l'école,
// le titre du document et le numéro de page (« 1/2 »).
export const SCHOOL = 'Lycée Chateaubriand';
const quote = (t) => `"${String(t).replace(/["\\]/g, '\\$&')}"`;

export function footerCss(title) {
  const box = 'font-family: Poppins, sans-serif; font-size: 7.5pt; color: #475569;';
  return `margin: 6mm 7mm 11mm 7mm;
    @bottom-left { content: ${quote(`${SCHOOL} · ${title}`)}; ${box} }
    @bottom-right { content: counter(page) "/" counter(pages); ${box} }`;
}

const inFrame = () => { try { return window.self !== window.top; } catch { return true; } };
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
  return saveFile(`${slug(title)}.html`, html);
}

/** footer : false pour une page sans pied de page (emplois du temps). */
export function printOnly(selector, pageCss, title, { footer = true, binding = false } = {}) {
  // reliure : marge de gauche élargie (impression recto)
  const bind = binding ? ' margin-left: 20mm;' : '';
  const source = document.querySelector(selector);
  if (!source) return;
  if (inFrame()) { printViaFile(source, `${pageCss}`, title, footer, bind); return; }
  // une impression précédente encore en place (iPhone) : on la retire
  document.querySelectorAll('#print-root, style[data-print]').forEach((x) => x.remove());
  const copy = document.createElement('div');
  copy.id = 'print-root';
  copy.innerHTML = clean(source.innerHTML);
  const style = document.createElement('style');
  style.dataset.print = '';
  style.textContent = `@media print { @page { ${pageCss} ${title && footer ? footerCss(title) : ''}${bind} } #root { display: none; } }`;
  document.body.append(copy, style);
  // Sur iPhone, l'impression ne bloque pas la page et « afterprint » arrive avant que la feuille soit
  // préparée : on garde alors la copie (invisible à l'écran) quelques minutes.
  const start = Date.now();
  const remove = () => { copy.remove(); style.remove(); };
  const done = () => { window.removeEventListener('afterprint', done); if (Date.now() - start > 1500) remove(); else setTimeout(remove, 5 * 60 * 1000); };
  window.addEventListener('afterprint', done);
  window.print();
}
