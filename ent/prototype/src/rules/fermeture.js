const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « lundi 4 janvier 2027 » */
export function dateLongue(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`;
}
/** Date de l'appareil, AAAA-MM-JJ. */
export const jour = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Annonce de la page « réaménagement » ; une date déjà passée n'est plus annoncée. */
export const annonce = (reopen, today = jour()) => (!reopen || reopen < today ? 'De retour très bientôt' : reopen === today ? 'De retour aujourd\'hui' : `De retour le ${dateLongue(reopen)}`);
