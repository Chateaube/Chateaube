import { activeSite } from '../site.js';
import { TERM } from '../termState.js';
import { subjectForClass } from './timetableImport.js';
// Grille du conseil de classe à partir des carnets en ligne des professeurs (Direction et secrétariat) :
// moyennes par matière (ES : une seule colonne, 50/50), moyenne générale (grille seulement, jamais sur le
// bulletin), avis des enseignants, état des saisies (nombre de notes, validation) et proposition de décision.
import { studentAverage, generalAverage, classStats, councilSuggestion, minEvaluationsFor, inGeneral } from './grading.js';
import { combineTeachers, orderSubjects } from './bulletin.js';
import { rosterForTerm } from './departed.js';
import { servicesFor } from '../online/roster.js';
import { commonAverage } from './onlineBulletins.js';

export const nameOf = (s) => `${s.lastName} ${s.firstName}`.trim();
/** Clé du document du conseil d'un élève (décision + appréciation générale). */
// 1er trimestre : clés d'avant ; trimestres suivants : « conseil:T2:… » (le 1er trimestre n'est jamais écrasé)
const termPart = (termId) => (termId && termId !== 'T1' ? `${termId}:` : '');
export const councilKey = (cls, student, termId = TERM.id) => `conseil:${termPart(termId)}${cls}|${student}`;
/** Résumé d'une classe pour la CPE : moyenne générale et vie de classe de chaque élève (pas d'autre note). */
export const councilSummaryKey = (cls, termId = TERM.id) => `conseil:${termPart(termId)}resume|${cls}`;

/** Classes de la liste envoyée aux professeurs, dans l'ordre de l'école. */
const ORDER = ['6e', '5e', '4e', '3e', '2de', '1re STMG', '1re Générale', 'Terminale STMG', 'Terminale Générale'];
export const rosterClasses = (roster) => [...new Set((roster?.students ?? []).map((s) => s.cls).filter(Boolean))]
  .sort((a, b) => ((ORDER.indexOf(a) + 1) || 99) - ((ORDER.indexOf(b) + 1) || 99) || a.localeCompare(b, 'fr'));

/**
 * roster : liste envoyée aux professeurs ; carnets : { compte: carnet } ; defaultMin : minimum de notes (Paramètres).
 * Retourne { students, subjects, rows, entries, classAvg, generalStats }.
 */
export function buildCouncil({ cls, roster: sentRoster, carnets = {}, defaultMin = 4, subjectOrder } = {}) {
  const roster = rosterForTerm(sentRoster, carnets);
  // ordre de la liste de classe (numéros en classe) : l'ordre de la liste envoyée aux professeurs, les élèves
  // arrivés en cours d'année à la fin, par date d'arrivée
  const students = (roster?.students ?? []).map((s, i) => ({ s, i })).filter(({ s }) => s.cls === cls)
    .sort((a, b) => String(a.s.arrivedOn ?? '').localeCompare(String(b.s.arrivedOn ?? '')) || a.i - b.i).map(({ s }) => nameOf(s));
  const bySubject = {};
  Object.keys(roster?.services ?? {}).forEach((tid) => servicesFor(roster, tid).filter((s) => s.cls === cls).forEach((s) => {
    // même matière sous deux noms (« Droit », « Économie »…) : une seule colonne
    (bySubject[subjectForClass(s.subject, cls)] ??= []).push({ tid, teacher: roster.names?.[tid] ?? '', service: s, carnet: carnets[tid] ?? null });
  }));
  const subjects = orderSubjects(Object.keys(bySubject).map((label) => ({ label })), subjectOrder).map((x) => x.label);
  // état des saisies : un par professeur et par matière
  const entries = subjects.flatMap((sub) => bySubject[sub].map(({ teacher, service, carnet }) => {
    const n = (carnet?.evaluations?.[service.id] ?? []).length;
    const min = minEvaluationsFor(service, defaultMin);
    return { subject: sub, teacher, count: n, min, validated: Boolean(carnet?.validated?.[service.id]), opened: Boolean(carnet) };
  }));
  const rows = students.map((name) => {
    const avgs = {}; const flags = [];
    subjects.forEach((sub) => {
      const parts = bySubject[sub].filter((p) => p.service.students.includes(name));
      if (!parts.length) { avgs[sub] = undefined; return; } // spécialité que l'élève ne suit pas
      avgs[sub] = combineTeachers(parts.map((p) => {
        const sid = p.service.id; const c = p.carnet ?? {};
        const f = c.flags?.[`${sid}:${name}`];
        (f?.ids ?? []).forEach((id) => flags.push({ subject: sub, teacher: p.teacher, flag: id }));
        if (f?.note?.trim()) flags.push({ subject: sub, teacher: p.teacher, note: f.note.trim() });
        return { teacher: p.teacher, average: studentAverage(c.evaluations?.[sid] ?? [], c.grades?.[sid]?.[name]) };
      })).average;
      if (parts.length > 1 && parts.some((p) => p.service.common)) avgs[sub] = commonAverage(parts, name); // classe commune
    });
    const general = generalAverage(subjects.map((sub) => ({ inAverage: inGeneral(sub), coef: 1, avg: avgs[sub] })));
    return { name, avgs, general, flags, proposal: councilSuggestion({ general, subjects: subjects.map((sub) => ({ label: sub, avg: avgs[sub] })), flags }).id };
  });
  const classAvg = Object.fromEntries(subjects.map((sub) => [sub, classStats(rows.map((r) => r.avgs[sub]).filter((v) => v != null))]));
  const generalStats = classStats(rows.map((r) => r.general).filter((v) => v != null));
  return { students, subjects, rows, entries, classAvg, generalStats };
}

/** Abréviation d'une matière pour l'en-tête de la grille. */
export function shortLabel(label, cls) {
  const l = String(label ?? '');
  // spécialités de la voie générale : « Spécialité Mathématiques » → « Spé MATHS »
  if (/^sp[ée]cialit[ée]\s+/i.test(l)) return `Spé ${shortLabel(l.replace(/^sp[ée]cialit[ée]\s+/i, ''), cls)}`;
  // droit et économie : deux matières en 1re STMG (DRT, ECO), une seule en Terminale STMG (« Économie » dans l'ENT : DRT - ECO)
  const f = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const tle = /^(terminale|tle)/i.test(String(cls ?? ''));
  const one = tle && activeSite() !== 'TANA'; // Tana : droit et économie séparés aussi en Terminale
  if (f === 'droit') return one ? 'DRT - ECO' : 'DRT';
  if (/^(economie|eco)$/.test(f)) return (cls && !tle) || activeSite() === 'TANA' ? 'ECO' : 'DRT - ECO';
  // abréviations choisies par la Direction (décembre 2026)
  const known = [[/^fran/i, 'FRS'], [/^math/i, 'MATHS'], [/histoire/i, 'H-G'], [/anglais/i, 'ANG'], [/espagnol/i, 'ESPA'], [/malgache|malagasy/i, 'MLG'], [/mandarin|chinois|\blv3\b/i, 'CHN'],
    [/^eps$|physique et sportive/i, 'EPS'], [/^emc$|moral et civique/i, 'EMC'], [/physique/i, 'PC'], [/svt|vie et de la terre/i, 'SVT'], [/enseignement scientifique/i, 'ES'], [/philo/i, 'PHILO'],
    [/arts? plastiques?/i, 'ARTS'], [/musique/i, 'MUS'], [/msgn|management, sciences de gestion/i, 'MSGN'], [/^mgt|management/i, 'MNGT'], [/sgn|sciences de gestion/i, 'SGN'],
    [/^ses$|sciences [ée]conomiques/i, 'SES'], [/droit|[ée]conomie|^[ée]co\b/i, 'DRT - ECO'], [/mercatique|marketing/i, 'MKTG'], [/techno/i, 'TECHNO'], [/vie de classe/i, 'VdC'],
    [/parcours d.?ouverture/i, 'PO']];
  return known.find(([re]) => re.test(l))?.[1] ?? l.slice(0, 6);
}
