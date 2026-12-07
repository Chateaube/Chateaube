// Notes publiées dans le portail des élèves (Direction) : une photo des carnets des professeurs, pour un trimestre.
// Chaque élève voit, par matière : ses devoirs (note, barème, coefficient, moyenne de la classe au devoir),
// sa moyenne et celle de la classe ; puis sa moyenne générale et celle de la classe. Ni appréciation ni compétence
// (elles arrivent avec le bulletin). Les moyennes sont celles du bulletin (buildClassBulletins).
import { normalizeGrade } from './gradeInput.js';
import { cellValue, classStats } from './grading.js';
import { servicesFor } from '../online/roster.js';
import { buildClassBulletins } from './onlineBulletins.js';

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
export function buildClassNotes({ cls, students = [], roster, carnets = {}, termLabel = '1er trimestre' }) {
  const bulletins = buildClassBulletins({ cls, students, roster, carnets, term: termLabel });
  const services = Object.keys(roster?.services ?? {}).flatMap((tid) => servicesFor(roster, tid).filter((s) => s.cls === cls).map((s) => ({ tid, s })));
  const out = {};
  for (const b of bulletins) {
    const name = b.student;
    const subjects = b.rows.map((row) => {
      const evals = services.filter(({ s }) => s.subject === row.label && s.students.includes(name)).flatMap(({ tid, s }) => {
        const c = carnets[tid] ?? {};
        return (c.evaluations?.[s.id] ?? []).filter((e) => !e.fromMockExam).map((e) => {
          const mark = markText(c.grades?.[s.id]?.[name]?.[e.id], e.scale);
          const values = s.students.map((st) => cellValue(c.grades?.[s.id]?.[st]?.[e.id] ?? '', e.scale)).filter((x) => x.counted).map((x) => x.value);
          const avg = classStats(values).avg;
          return { title: e.title || 'Devoir', date: e.date ?? '', mark, scale: e.scale, coef: e.coef ?? 1, classAvg: avg == null ? null : round2(avg) };
        });
      }).filter((e) => e.mark !== null).sort((a, b) => a.date.localeCompare(b.date));
      return { subject: row.label, teacher: row.teacher, avg: row.avg, classAvg: row.classAvg ?? null, evals };
    }).filter((x) => x.evals.length || x.avg != null);
    out[name] = { term: termLabel, subjects, general: b.general ?? null, classGeneral: b.classGeneral ?? null };
  }
  return out;
}

/** Fiche de l'élève (document « eleve:<compte> ») correspondant à un élève de l'import. */
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export const sameStudent = (v, s) => fold(`${v?.lastName} ${v?.firstName}`) === fold(nameOf(s)) && (!v?.cls || v.cls === s.cls);

export { nameOf as studentName };
