// Passages au secrétariat pour un souci de santé (pas d'infirmerie à l'école).
// Seul médicament donné : le paracétamol (Doliprane), comme le prévoit le règlement intérieur,
// par le secrétariat qui garde la trousse de secours. Les parents sont prévenus de chaque passage.
export const CARE_REASONS = ['Mal de tête', 'Mal de ventre', 'Fièvre', 'Malaise', 'Blessure légère', 'Règles douloureuses', 'Autre'];
export const CARE_OUTCOMES = {
  CLASSE: 'Retour en classe',
  REPOS: 'Repos puis retour en classe',
  SORTIE: 'Sortie anticipée (parents venus le chercher)',
  URGENCE: 'Urgence : secours appelés',
};
export const MIN_HOURS_BETWEEN_DOSES = 6;
export const FREQUENT_VISITS = 3; // passages dans le même mois à partir desquels on le signale

const hoursBetween = (a, b) => Math.abs(new Date(b) - new Date(a)) / 36e5;
export const allergicToParacetamol = (allergies = '') => /parac[ée]tamol|doliprane|efferalgan|dafalgan/i.test(allergies);

/** Dernier Doliprane donné à l'école à cet élève moins de 6 heures avant `at`. */
export function recentDose(visits, student, at) {
  return visits.find((v) => v.student === student && v.paracetamol && v.at <= at && hoursBetween(v.at, at) < MIN_HOURS_BETWEEN_DOSES);
}

export function careErrors(v, { visits = [], allergies = '', stock = Infinity } = {}) {
  const e = [];
  if (!v.student) e.push('Choisir l\'élève.');
  if (!v.reason) e.push('Indiquer le motif.');
  if (v.reason === 'Autre' && !v.detail?.trim()) e.push('Préciser le motif.');
  if (!v.outcome) e.push('Indiquer la suite donnée.');
  if (v.paracetamol) {
    if (allergicToParacetamol(allergies)) e.push('Allergie au paracétamol déclarée sur la fiche : pas de Doliprane.');
    const prev = recentDose(visits, v.student, v.at);
    if (prev) e.push(`Doliprane déjà donné à ${prev.at.slice(11, 16).replace(':', 'h')} : attendre ${MIN_HOURS_BETWEEN_DOSES} heures entre deux prises.`);
    if (!v.dose?.trim()) e.push('Indiquer la dose donnée.');
    if (stock < 1) e.push('Plus de Doliprane en stock.');
  }
  return e;
}

/** Élèves passés au moins `min` fois dans le mois (AAAA-MM). */
export function frequentVisitors(visits, month, min = FREQUENT_VISITS) {
  const n = {};
  visits.filter((v) => v.at.startsWith(month)).forEach((v) => { n[v.student] = (n[v.student] ?? 0) + 1; });
  return Object.entries(n).filter(([, c]) => c >= min).map(([student, count]) => ({ student, count })).sort((a, b) => b.count - a.count);
}

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « à 10h15 » le jour même, « hier à 10h15 », sinon « le mardi 9 décembre à 10h15 ». */
function whenText(at, today) {
  const h = at.slice(11, 16).replace(':', 'h');
  const day = at.slice(0, 10);
  if (!today || day === today) return `à ${h}`;
  const d = new Date(`${day}T12:00:00Z`);
  const gap = Math.round((new Date(`${today}T12:00:00Z`) - d) / 864e5);
  if (gap === 1) return `hier à ${h}`;
  return `le ${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} à ${h}`;
}

/**
 * Message envoyé aux parents dans l'application, pour qu'ils prennent des nouvelles.
 * `sex` ('F' / 'M') accorde le message ; `today` (AAAA-MM-JJ) permet de saisir un passage d'un jour précédent.
 */
export function parentNotice(v, firstName, { sex = '', today = '' } = {}) {
  const f = /^f/i.test(sex); const m = /^[mg]/i.test(sex);
  const e = f ? 'e' : m ? '' : '·e';
  const il = f ? 'elle' : m ? 'il' : 'il ou elle';
  const when = whenText(v.at, today);
  const during = v.lesson?.trim() ? `, pendant le cours de ${v.lesson.trim()}` : '';
  const what = v.reason === 'Autre' ? v.detail : v.reason.toLowerCase();
  if (!v.outcome) return `${firstName} a été envoyé${e} au secrétariat ${when}${during} : ${what}. ${il[0].toUpperCase()}${il.slice(1)} est pris${e} en charge ; vous aurez des nouvelles ici.`;
  const med = v.paracetamol ? ` Un Doliprane lui a été donné (${v.dose}).` : ' Aucun médicament ne lui a été donné.';
  const ask = today && v.at.slice(0, 10) !== today ? `Pensez à lui demander comment ${il} se sent.` : `Pensez à lui demander ce soir comment ${il} se sent.`;
  return `${firstName} est passé${e} au secrétariat ${when}${during} : ${what}.${med} Suite : ${CARE_OUTCOMES[v.outcome].toLowerCase()}. ${ask}`;
}
