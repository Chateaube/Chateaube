// Prénom d'usage : un élève qui a plusieurs prénoms est appelé par l'un d'eux (choisi dans la fiche).
// Les grilles de notes n'affichent que ce prénom ; deux élèves du même prénom sont distingués
// par l'initiale du nom.

/** Prénoms séparés (« Ny Aina » reste un seul prénom s'il est écrit avec un tiret : « Ny-Aina »). */
export const firstNames = (firstName = '') => firstName.split(/\s+/).filter(Boolean);

/** Prénom d'usage d'une fiche : celui choisi, sinon le premier. */
export const usualFirstName = (p) => p?.usualName?.trim() || firstNames(p?.firstName)[0] || '';

/** « NOM Prénom(s) » → { last, first } : le nom est la partie en capitales. */
export function splitFullName(full = '') {
  const words = full.trim().split(/\s+/);
  const isUpper = (w) => w === w.toUpperCase() && /[A-Z]/.test(w);
  const i = words.findIndex((w) => !isUpper(w));
  if (i <= 0) return { last: words[0] ?? '', first: words.slice(1).join(' ') };
  return { last: words.slice(0, i).join(' '), first: words.slice(i).join(' ') };
}

/**
 * Noms courts pour une liste d'élèves (« NOM Prénom(s) ») : prénom d'usage de la fiche quand elle
 * existe, sinon premier prénom ; initiale du nom ajoutée en cas de doublon. Renvoie une Map nom → court.
 */
export function shortNames(fullNames, profiles = []) {
  const byKey = new Map(profiles.map((p) => [`${p.lastName} ${p.firstName}`, p]));
  const base = fullNames.map((n) => {
    const p = byKey.get(n);
    const { last, first } = splitFullName(n);
    return { n, first: p ? usualFirstName(p) : firstNames(first)[0] ?? n, last };
  });
  const count = base.reduce((m, b) => m.set(b.first.toLowerCase(), (m.get(b.first.toLowerCase()) ?? 0) + 1), new Map());
  return new Map(base.map((b) => [b.n, count.get(b.first.toLowerCase()) > 1 ? `${b.first} ${b.last.charAt(0)}.` : b.first]));
}

/**
 * Écriture d'un prénom : une majuscule au début de chaque prénom, et aussi après un tiret ou une apostrophe
 * (« ryan kevin » → « Ryan Kevin », « jean-marc » → « Jean-Marc »). Un prénom déjà écrit avec des
 * majuscules et des minuscules mélangées (« McKenzie ») est gardé tel quel.
 */
export function formatFirstName(first = '') {
  return String(first ?? '').trim().replace(/\s+/g, ' ').split(' ').map((w) => {
    const mixed = w !== w.toLowerCase() && w !== w.toUpperCase();
    if (mixed && /^\p{Lu}/u.test(w)) return w;
    return w.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (m, sep, c) => sep + c.toUpperCase());
  }).join(' ');
}
/** Nom de famille : tout en capitales. */
export const formatLastName = (last = '') => String(last ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
/** Même élève malgré une majuscule, un accent ou un espace de différence. */
export const foldName = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
