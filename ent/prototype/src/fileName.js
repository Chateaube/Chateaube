import { siteName } from './site.js';

/** Nom de fichier unique : site (Tana / Tamatave) et date ajoutés, sauf s'ils y sont déjà. */
export function uniqueName(filename) {
  const m = /^(.*?)(\.[A-Za-z0-9]+)$/.exec(filename);
  let base = m ? m[1] : filename; const ext = m ? m[2] : '';
  const site = siteName();
  if (!new RegExp(`(^|[-_ ])${site}([-_ ]|$)`, 'i').test(base)) base += `-${site}`;
  if (!/\d{4}-\d{2}-\d{2}/.test(base)) base += `-${new Date().toISOString().slice(0, 10)}`;
  return base + ext;
}

