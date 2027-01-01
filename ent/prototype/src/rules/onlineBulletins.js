import { bulletinLabel, mergeMercatique } from './officialLabels.js';
// Bulletins à partir des carnets en ligne des professeurs (Direction) : pour une classe, chaque élève a les
// matières de ses professeurs (spécialités comprises), avec moyenne (bonus / malus des devoirs compris),
// moyenne de la classe, appréciation, compétences du bulletin. L'Enseignement scientifique, partagé entre deux
// professeurs, fait une seule ligne (moyenne 50/50). Moyenne générale : moyenne simple des matières.
import { studentAverage, absentEverywhere, generalAverage, classStats, BONUS_ENABLED, inGeneral } from './grading.js';
import { combineTeachers, classLine } from './bulletin.js';
import { servicesFor } from '../online/roster.js';
import { rosterForTerm } from './departed.js';
import { formatDateFr } from './calendar.js';
import { accord } from './documents.js';
import { foldName, formatFirstName, formatLastName } from './names.js';

const longDate = (iso) => (iso ? formatDateFr(iso).replace(/^\S+ /, '') : '');
/** Professeur sur le bulletin : son prénom seulement (prénom d'usage de sa fiche, sinon premier prénom). */
export const teacherFirst = (roster, tid) => roster?.firsts?.[tid] || String(roster?.names?.[tid] ?? '').trim().split(/\s+/).filter((w) => !/^(m\.?|mme|mlle|mr)$/i.test(w))[0] || '';
/**
 * Classe commune (même matière, deux professeurs, hors ES) : une seule moyenne calculée sur TOUS les devoirs des
 * deux professeurs (comme un seul carnet). parts : [{ carnet, service, tid }].
 */
export function commonAverage(parts, name) {
  const evs = []; const marks = {};
  parts.forEach((p) => { const sid = p.service.id; const c = p.carnet ?? {};
    (c.evaluations?.[sid] ?? []).forEach((e) => { const id = `${p.tid}~${e.id}`; evs.push({ ...e, id }); const g = c.grades?.[sid]?.[name]?.[e.id]; if (g !== undefined) marks[id] = g; }); });
  return studentAverage(evs, marks);
}
const nameOf = (s) => `${s.lastName} ${s.firstName}`.trim();
const textOf = (c) => (c?.validated || c?.text ? (c.text ?? '').trim() : '');
/** Corrections de la Direction (relecture) : clé compte|service:élève. */
export const correctionKey = (tid, sid, student) => `${tid}|${sid}:${student}`;
/** Compétences d'une classe × matière corrigées par la Direction (relecture) : clé dans le document « corrections ». */
export const compCorrectionKey = (tid, sid) => `comp|${tid}|${sid}`;
// comparaison sans tenir compte des espaces (fin de ligne, double espace, retour à la ligne des fiches Excel) :
// sinon une correction de la Direction serait écartée pour un simple espace
export const sameText = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim() === String(b ?? '').replace(/\s+/g, ' ').trim();
export const sameList = (a, b) => { const x = (a ?? []).filter((t) => String(t).trim()); const y = (b ?? []).filter((t) => String(t).trim()); return x.length === y.length && x.every((t, i) => sameText(t, y[i])); };
/** Compétences retenues pour le bulletin : la version de la relecture dès qu'elle existe (elle prime toujours). */
export function finalComps(original, correction) {
  if (correction && Array.isArray(correction.text)) return correction.text;
  return original ?? [];
}
/** Texte retenu pour le bulletin : celui de la relecture de la Direction dès qu'il existe, même si le professeur
 *  a retouché le sien depuis (la relecture prime toujours) ; sinon celui du professeur. */
export function finalText(original, correction) {
  if (correction && typeof correction.text === 'string') return correction.text;
  return original ?? '';
}
/** Correction d'un élève dans une matière : par la clé exacte, sinon par service et élève (compte du professeur différent). */
export function correctionFor(corrections, tid, sid, student) {
  const exact = corrections[correctionKey(tid, sid, student)];
  if (exact) return exact;
  const end = `|${sid}:${student}`;
  const k = Object.keys(corrections).find((x) => !x.startsWith('comp|') && x.endsWith(end));
  return k ? corrections[k] : undefined;
}

/**
 * students : élèves de l'import ({ lastName, firstName, cls, birthDate, sex, specialties }) ;
 * roster : liste envoyée aux professeurs ; carnets : { compte: carnet } ; absences(nom) → { justified, unjustified, late }.
 */
export function buildClassBulletins({ cls, students = [], roster: sentRoster, carnets = {}, corrections = {}, absences = () => ({}), term = '1er Trimestre', year = '2026/2027' }) {
  const roster = rosterForTerm(sentRoster, carnets);
  const inClass = students.filter((s) => s.cls === cls).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr'));
  // matières de la classe : chaque professeur qui l'a dans ses services
  const bySubject = {};
  Object.keys(roster?.services ?? {}).forEach((tid) => servicesFor(roster, tid).filter((s) => s.cls === cls).forEach((s) => {
    (bySubject[s.subject] ??= []).push({ tid, teacher: teacherFirst(roster, tid), service: s, carnet: carnets[tid] ?? null });
  }));
  mergeMercatique(bySubject, cls); // Tamatave, Tle STMG : MSGN et Mercatique dans un seul bloc
  // Parcours d'ouverture : appréciation dans l'ENT seulement, pas au bulletin
  const subjects = Object.keys(bySubject).filter((sub) => !/parcours d.?ouverture/i.test(sub));
  const rowFor = (subject, name) => {
    const parts = bySubject[subject].filter((p) => p.service.students.includes(name)).map((p) => {
      const c = p.carnet ?? {}; const sid = p.service.id;
      return { teacher: p.teacher, absent: absentEverywhere(c.evaluations?.[sid] ?? [], c.grades?.[sid]?.[name]), average: studentAverage(c.evaluations?.[sid] ?? [], c.grades?.[sid]?.[name], BONUS_ENABLED ? c.bonus?.[sid]?.[name] : undefined), appreciation: (p.service.writer && p.service.writer !== p.tid) ? '' : finalText(textOf(c.comments?.[`${sid}:${name}`]), correctionFor(corrections, p.tid, sid, name)).trim(), competencies: finalComps(c.myComps?.[sid] ?? [], corrections[compCorrectionKey(p.tid, sid)]) };
    });
    if (!parts.length) return null; // matière que l'élève ne suit pas (spécialité)
    const x = combineTeachers(parts);
    const raw = bySubject[subject].filter((p) => p.service.students.includes(name));
    if (raw.length > 1 && raw.some((p) => p.service.common)) x.average = commonAverage(raw, name);
    const absent = x.average == null && parts.every((p) => p.absent);
    return { label: subject, teacher: x.teachers.join(' / '), avg: x.average, absent, appreciation: x.appreciation, competencies: x.competencies.slice(0, 12) };
  };
  // nom écrit autrement que dans la liste des professeurs (majuscule, accent) : leurs notes sont rangées sous leur écriture
  const sent = new Map((roster?.students ?? []).filter((x) => x.cls === cls).map((x) => [foldName(nameOf(x)), nameOf(x)]));
  const keyOf = (st) => sent.get(foldName(nameOf(st))) ?? nameOf(st);
  const perStudent = inClass.map((st) => ({ st, rows: subjects.map((sub) => rowFor(sub, keyOf(st))).filter(Boolean) }));
  // moyennes de la classe par matière
  const classAvg = Object.fromEntries(subjects.map((sub) => [sub, classStats(perStudent.map((p) => p.rows.find((r) => r.label === sub)?.avg).filter((v) => v != null)).avg ?? null]));
  const generals = perStudent.map((p) => generalAverage(p.rows.map((r) => ({ inAverage: inGeneral(r.label), coef: 1, avg: r.avg }))));
  const classGeneral = classStats(generals.filter((g) => g != null)).avg ?? null;
  return perStudent.map(({ st, rows }, i) => ({
    // élève : nom complet (nom juridique) ; professeurs : prénom seulement
    term, year, student: keyOf(st), displayName: `${formatLastName(st.lastName)} ${formatFirstName(st.firstName ?? '')}`.trim(), sex: st.sex,
    birthLine: st.birthDate ? `${accord(st.sex, 'Né', 'Née')} le ${longDate(st.birthDate)}` : '',
    classLine: classLine(cls, st.specialties ?? []),
    rows: rows.map((r) => ({ ...r, title: bulletinLabel(r.label, cls), classAvg: classAvg[r.label] })),
    general: generals[i], classGeneral,
    ...absences(nameOf(st)),
  }));
}
