// Qui utilise cet appareil ? Avec les vraies données, chaque saisie est signée du nom de la personne choisie
// à la première ouverture (en attendant les vrais comptes en ligne). Avec les exemples : les personnes fictives.
import { realData } from './demoData.js';
import { readStored, writeStored } from './persist.js';
import { ONLINE } from './online/client.js';

const KEY = 'ent-k-moi';
const DEMO = { DIRECTION: 'Mme Marguerite', BUREAU: 'Mme Hanta', VIE_SCOLAIRE: 'M. Be', ENSEIGNANT: 'Mme Ranaivo' };
const ROLE_LABEL = { DIRECTION: 'Direction', BUREAU: 'secrétariat', VIE_SCOLAIRE: 'CPE', ENSEIGNANT: 'professeur' };
export const ROLES = [['DIRECTION', 'Direction'], ['BUREAU', 'Secrétariat'], ['VIE_SCOLAIRE', 'CPE / vie scolaire'], ['ENSEIGNANT', 'Professeur']];

/** { role, name } de la personne de cet appareil (vraies données), ou null. */
export const loadMe = () => readStored(KEY) ?? null;
export const saveMe = (me) => writeStored(KEY, me);
export const forgetMe = () => { try { localStorage.removeItem(KEY); } catch { /* indisponible */ } };

/** Nom de la personne qui agit, pour le profil donné. */
export function me(role) {
  const m = realData() || ONLINE ? loadMe() : null;
  if (m?.name) return m.name;
  if (realData() || ONLINE) return { DIRECTION: 'Direction', BUREAU: 'Secrétariat', VIE_SCOLAIRE: 'Vie scolaire', ENSEIGNANT: 'Professeur' }[role] ?? '';
  return DEMO[role] ?? '';
}
/** « Mme Hanta (secrétariat) » */
// à Tana, la fonction écrite sur le compte (« Économe », « BVS ») plutôt que « secrétariat » / « vie scolaire »
export const meLabel = (role) => { const t = loadMe()?.role === role && /[ée]conom|bvs/i.test(loadMe()?.title ?? '') ? loadMe().title.toLowerCase().replace('bvs', 'BVS') : null; return `${me(role)} (${t ?? ROLE_LABEL[role] ?? role})`; };

/** Économe (Tana) : compte « secrétariat » qui tient aussi les salaires et la trésorerie. */
export const isEconome = () => { const m = loadMe(); return m?.role === 'BUREAU' && /[ée]conom/i.test(m?.title ?? ''); };
