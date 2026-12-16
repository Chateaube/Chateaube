// Trimestres de l'année (éphéméride 2026-2027, site de Tamatave) : une note appartient au trimestre de la DATE de son évaluation.
// « Arrêt des notes » (stop) : les évaluations datées après comptent pour le trimestre suivant.
// « Fermeture de la saisie » (closeAt) : après, les professeurs ne modifient plus ce trimestre (la Direction peut
// le rouvrir pour un professeur ou pour tous). Message « notes minimum » affiché à partir de noticeFrom.
export const TERMS = [
  { id: 'T1', label: '1er trimestre', start: '2026-09-01', stop: '2026-11-27', noticeFrom: '2026-12-04', closeAt: '2026-12-07T23:59:59+03:00',
    closeText: 'lundi 7 décembre à minuit', stopText: 'vendredi 27 novembre', council: 'vendredi 11 et samedi 12 décembre 2026', councilFrom: '2026-12-11' },
  { id: 'T2', label: '2e trimestre', start: '2026-11-28', stop: '2027-03-19', noticeFrom: '2027-03-19', closeAt: '2027-03-26T23:59:00+03:00',
    closeText: 'vendredi 26 mars au soir', stopText: 'vendredi 19 mars', council: 'du mardi 30 mars au vendredi 2 avril 2027', councilFrom: '2027-03-30' },
  { id: 'T3', label: '3e trimestre', start: '2027-03-20', stop: '2027-06-11', noticeFrom: '2027-06-11', closeAt: '2027-06-18T23:59:00+03:00',
    closeText: 'vendredi 18 juin au soir', stopText: 'vendredi 11 juin', council: 'du lundi 21 au vendredi 25 juin 2027', councilFrom: '2027-06-21' },
];
export const termById = (id) => TERMS.find((t) => t.id === id) ?? TERMS[0];

/** Trimestre d'une date (AAAA-MM-JJ). */
export function termOfDate(iso) {
  const d = String(iso ?? '').slice(0, 10);
  return (TERMS.find((t) => d >= t.start && d <= t.stop) ?? (d < TERMS[0].start ? TERMS[0] : TERMS[TERMS.length - 1])).id;
}

/** Trimestre des bulletins et des conseils : le dernier dont l'arrêt des notes est passé (sinon le premier). */
export function bulletinTermAt(today) {
  const done = TERMS.filter((t) => t.stop < today);
  return (done.length ? done[done.length - 1] : TERMS[0]);
}

/**
 * Trimestre de travail (écrans de la Direction, vie scolaire…) : celui en cours, jusqu'à 4 jours après le début
 * de son conseil de classe ; ensuite le suivant (1er trimestre jusqu'au 15 décembre, 2e jusqu'au 3 avril…).
 */
export function currentTermAt(today) {
  const plus4 = (iso) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 4); return d.toISOString().slice(0, 10); };
  return TERMS.find((t) => !t.councilFrom || today <= plus4(t.councilFrom)) ?? TERMS[TERMS.length - 1];
}

/** Saisie fermée pour ce professeur ? now : Date ; reopen : { T1: ['ALL' | idDuProfesseur…] } (liste des classes). */
export function termClosed(termId, now, reopen = {}, teacherId = null) {
  const t = termById(termId);
  if (!t.closeAt || now < new Date(t.closeAt)) return false;
  const r = reopen?.[termId] ?? [];
  return !(r.includes('ALL') || (teacherId && r.includes(teacherId)));
}

/**
 * Carnet vu pour un trimestre : évaluations de ce trimestre ; appréciations, compétences, validations et remarques
 * pour le conseil du trimestre (1er trimestre : à la racine du carnet, comme avant ; suivants : carnet.byTerm[id]).
 */
export function carnetForTerm(carnet, termId) {
  if (!carnet) return carnet;
  const evaluations = Object.fromEntries(Object.entries(carnet.evaluations ?? {}).map(([sid, list]) => [sid, (list ?? []).filter((e) => termOfDate(e.date) === termId)]));
  if (termId === TERMS[0].id) return { ...carnet, evaluations };
  const t = carnet.byTerm?.[termId] ?? {};
  return { ...carnet, evaluations, comments: t.comments ?? {}, myComps: t.myComps ?? {}, validated: t.validated ?? {}, flags: t.flags ?? {} };
}

/* ---------- Filtre par période (listes : absences, punitions…) ----------
 * 'ALL' : toute l'année ; 'T1' / 'T2' / 'T3' : trimestre (du début à l'arrêt des notes) ; 'M2026-10' : un mois. */
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function periodOptions() {
  const months = [];
  for (let d = new Date(`${TERMS[0].start}T12:00:00Z`); d.toISOString().slice(0, 10) <= TERMS[TERMS.length - 1].stop; d.setUTCMonth(d.getUTCMonth() + 1)) {
    months.push([`M${d.toISOString().slice(0, 7)}`, `${MONTHS_FR[d.getUTCMonth()]} ${d.getUTCFullYear()}`]);
  }
  return [['ALL', 'Toute l\'année'], ...TERMS.map((t) => [t.id, t.label]), ...months];
}
/** La date (AAAA-MM-JJ) est-elle dans la période ? Une date inconnue n'apparaît que dans « Toute l'année ». */
export function inPeriod(iso, period) {
  if (!period || period === 'ALL') return true;
  const d = String(iso ?? '').slice(0, 10);
  if (!d) return false;
  if (period.startsWith('M')) return d.slice(0, 7) === period.slice(1);
  return termOfDate(d) === period;
}
