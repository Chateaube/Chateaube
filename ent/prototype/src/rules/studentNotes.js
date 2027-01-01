// Notes publiées dans le portail des élèves (Direction) : une photo des carnets des professeurs, pour un trimestre.
// Chaque élève voit, par matière : ses devoirs (note, barème, coefficient, moyenne de la classe au devoir),
// sa moyenne et celle de la classe ; puis sa moyenne générale et celle de la classe. Ni appréciation ni compétence
// (elles arrivent avec le bulletin). Les moyennes sont celles du bulletin (buildClassBulletins).
import { normalizeGrade } from './gradeInput.js';
import { cellValue, classStats, isUngraded } from './grading.js';
import { servicesFor } from '../online/roster.js';
import { rosterForTerm } from './departed.js';
import { buildClassBulletins } from './onlineBulletins.js';
import { orderSubjects } from './bulletin.js';

/** Matières dans l'ordre du bulletin (ordre de l'école, puis celui choisi par la Direction). */
export const inBulletinOrder = (subjects = [], order = []) => orderSubjects(subjects.map((x) => ({ ...x, label: x.subject })), order).map(({ label, ...x }) => x); // eslint-disable-line no-unused-vars

const nameOf = (s) => `${s.lastName} ${s.firstName}`.trim();
const round2 = (n) => Math.round(n * 100) / 100;

/** Note telle que l'élève la lit : « 14 », « ABS », « NR »… ; null si la case est vide ou à corriger. */
export function markText(raw, scale) {
  const r = normalizeGrade(raw, { max: scale });
  if (r.state !== 'valid') return null;
  return r.status === 'NOTE' ? String(r.value).replace('.', ',') : r.display;
}

/**
 * Notes d'une classe : { [nom de l'élève]: { term, subjects: [...], general, classGeneral } }.
 * carnets : { compte: carnet déjà réduit au trimestre (carnetForTerm) } ; roster : liste envoyée aux professeurs.
 */
export function buildClassNotes({ cls, students = [], roster: sentRoster, carnets: all0 = {}, termLabel = '1er trimestre', onlyValidated = false, lockedOnly = false, subjectOrder = [] }) {
  const roster = rosterForTerm(sentRoster, all0);
  // « devoirs validés seulement » (2e trimestre et suivants) : un devoir compte dès que le professeur l'a validé
  const carnets = lockedOnly ? Object.fromEntries(Object.entries(all0).map(([tid, c]) => [tid, c && { ...c,
    evaluations: Object.fromEntries(Object.entries(c.evaluations ?? {}).map(([sid, list]) => [sid, c.validated?.[sid] ? list : (list ?? []).filter((e) => e.lockedAt)])) }])) : all0;
  const bulletins = buildClassBulletins({ cls, students, roster, carnets, term: termLabel });
  const services = Object.keys(roster?.services ?? {}).flatMap((tid) => servicesFor(roster, tid).filter((s) => s.cls === cls).map((s) => ({ tid, s })));
  const out = {};
  for (const b of bulletins) {
    const name = b.student;
    const graded = b.rows.filter((row) => !isUngraded(row.label)); // Parcours d'ouverture : pas noté
    const subjects = inBulletinOrder(graded.map((row) => {
      const mine = services.filter(({ s }) => s.subject === row.label && s.students.includes(name));
      // « validées seulement » : la matière n'est ouverte que si chacun de ses professeurs a validé ses notes
      if (onlyValidated && !mine.every(({ tid, s }) => carnets[tid]?.validated?.[s.id])) return null;
      const evals = mine.flatMap(({ tid, s }) => {
        const c = carnets[tid] ?? {};
        return (c.evaluations?.[s.id] ?? []).filter((e) => !e.fromMockExam).map((e) => {
          const mark = markText(c.grades?.[s.id]?.[name]?.[e.id], e.scale);
          const values = s.students.map((st) => cellValue(c.grades?.[s.id]?.[st]?.[e.id] ?? '', e.scale)).filter((x) => x.counted).map((x) => x.value);
          const avg = classStats(values).avg;
          return { title: e.title || 'Devoir', date: e.date ?? '', mark, scale: e.scale, coef: e.coef ?? 1, classAvg: avg == null ? null : round2(avg) };
        });
      }).filter((e) => e.mark !== null).sort((a, b) => a.date.localeCompare(b.date));
      return { subject: row.label, teacher: row.teacher, avg: row.avg, classAvg: row.classAvg ?? null, evals };
    }).filter((x) => x && (x.evals.length || x.avg != null)), subjectOrder);
    // moyenne générale : seulement quand toutes les matières de l'élève sont ouvertes
    const all = subjects.length === graded.length;
    out[name] = { term: termLabel, subjects, order: subjects.map((x) => x.subject), general: all ? b.general ?? null : null, classGeneral: all ? b.classGeneral ?? null : null, partial: !all };
  }
  return out;
}

/** Fiche de l'élève (document « eleve:<compte> ») correspondant à un élève de l'import. */
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export const sameStudent = (v, s) => fold(`${v?.lastName} ${v?.firstName}`) === fold(nameOf(s)) && (!v?.cls || v.cls === s.cls);

export { nameOf as studentName };
