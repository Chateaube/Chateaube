// Trimestre choisi pour tout l'ENT (Notes reçues, conseils, bulletins, vie scolaire…) : par défaut le trimestre
// en cours ; la Direction peut revenir à un trimestre passé ou préparer le suivant (choix gardé jusqu'à la
// fermeture de l'onglet). TERM est une liaison vivante : les écrans lisent toujours le trimestre choisi.
import { TERMS, termById, currentTermAt, bulletinTermAt } from './rules/terms.js';
import { today } from './clock.js';
import { ONLINE } from './online/client.js';

const KEY = 'ent-trimestre';
const view = (t) => ({ id: t.id, label: t.label, council: t.council, stop: t.stop, start: t.start, closeAt: t.closeAt, closeText: t.closeText, stopText: t.stopText });
/** Trimestre proposé à l'ouverture : en ligne le trimestre en cours ; démonstration : celui des données fictives. */
export const defaultTerm = () => (ONLINE ? currentTermAt(today()) : bulletinTermAt(today()));
const stored = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };

export let TERM = view(TERMS.find((t) => t.id === stored()) ?? defaultTerm());

/** Change le trimestre de tout l'ENT (les écrans ouverts se rechargent). */
export function setTermId(id) {
  if (id === TERM.id) return;
  TERM = view(termById(id));
  try { if (id === defaultTerm().id) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, id); } catch { /* stockage indisponible */ }
  try { window.dispatchEvent(new CustomEvent('ent-term', { detail: id })); } catch { /* hors navigateur */ }
}
export const onTermChange = (fn) => { const h = () => fn(TERM); window.addEventListener('ent-term', h); return () => window.removeEventListener('ent-term', h); };

/** Documents propres à un trimestre : le 1er garde ses clés d'avant (rien n'est déplacé). */
export const termDocKey = (key, termId = TERM.id) => (termId === TERMS[0].id ? key : `${key}:${termId}`);
