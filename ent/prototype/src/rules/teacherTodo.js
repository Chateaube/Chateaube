import { isUngraded } from './grading.js';
// « À faire » du professeur : pour chaque classe × matière du trimestre en cours, ce qui manque encore
// (devoirs pour atteindre le minimum, appréciations à écrire ou à valider, compétences du bulletin). carnet : déjà réduit au trimestre.
export function gradebookTodo(services, carnet, minFor) {
  return (services ?? []).map((s) => {
    const evals = (carnet?.evaluations?.[s.id] ?? []).filter((e) => !e.fromMockExam).length + (s.common ? (s.otherCount ?? 0) : 0);
    const min = minFor(s);
    const comments = carnet?.comments ?? {};
    const app = s.noAppreciation ? [] : s.students.map((st) => comments[`${s.id}:${st}`]);
    return {
      id: s.id, cls: s.cls, subject: s.subject, evals, min,
      missingEvals: Math.max(0, min - evals),
      toWrite: app.filter((c) => !(c?.text ?? '').trim()).length,
      toValidate: app.filter((c) => (c?.text ?? '').trim() && !c.validated).length,
      noComps: !isUngraded(s) && !(carnet?.myComps?.[s.id]?.length),
      validated: Boolean(carnet?.validated?.[s.id]),
    };
  }).filter((r) => !r.validated && (r.missingEvals || r.toWrite || r.toValidate || r.noComps));
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const minusDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
/** Début du dernier mois du trimestre (un mois avant l'arrêt des notes) : la liste complète s'affiche à partir de là. */
export const fullListFrom = (term) => minusDays(term.stop, 30);

/**
 * À faire selon le moment du trimestre (Direction et professeurs) :
 *  - trimestre pas commencé : rien ;
 *  - dernier mois (un mois avant l'arrêt des notes) et après : la liste complète (devoirs, appréciations, compétences) ;
 *  - avant : seulement, à partir du 20 du mois, les classes sans aucun devoir ce mois-ci (« prévoir un DS »).
 * Renvoie { phase: 'AVANT' | 'MOIS' | 'FIN', month, rows }.
 */
export function termTodo(services, carnet, minFor, { term, today }) {
  if (today < term.start) return { phase: 'AVANT', rows: [] };
  if (today >= fullListFrom(term)) return { phase: 'FIN', rows: gradebookTodo(services, carnet, minFor) };
  const ym = today.slice(0, 7); const month = MONTHS[Number(today.slice(5, 7)) - 1];
  // mois commencé tard dans le trimestre (rentrée de fin de mois) ou avant le 20 : rien à signaler
  if (Number(today.slice(8, 10)) < 20 || (term.start.slice(0, 7) === ym && term.start.slice(8, 10) > '10')) return { phase: 'MOIS', month, rows: [] };
  const rows = (services ?? []).filter((s) => !isUngraded(s) && !(carnet?.evaluations?.[s.id] ?? []).some((e) => !e.fromMockExam && String(e.date ?? '').startsWith(ym)))
    .map((s) => ({ id: s.id, cls: s.cls, subject: s.subject, noEvalThisMonth: true }));
  return { phase: 'MOIS', month, rows };
}
