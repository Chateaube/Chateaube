import { isDroitEco } from './officialLabels.js';
// Notes, moyennes et validation du trimestre.
// Chaque évaluation a un type (DS, oral, exposé…), un barème (20 par défaut) et un
// coefficient (1 par défaut) choisis par l'enseignant. La moyenne d'un élève est
// ramenée sur 20 et pondérée par les coefficients ; ABS, DISP et NN ne comptent pas.

import { normalizeGrade, formatFr, ZERO_CODES } from './gradeInput.js';
import { addDays } from './calendar.js';

export const round2 = (n) => Math.round(n * 100) / 100;
export const fmtAvg = (n) => (n === null || n === undefined ? '—' : formatFr(round2(n)));

/** Lecture d'une case : valeur retenue ou statut (une saisie à confirmer n'est pas retenue). */
export function cellValue(raw, scale) {
  const r = normalizeGrade(raw, { max: scale });
  if (r.state === 'valid' && r.status === 'NOTE') return { value: r.value, counted: true };
  // ABS0 / NR0 : compté zéro (choix du professeur)
  if (r.state === 'valid' && ZERO_CODES.includes(r.status)) return { value: 0, counted: true, status: r.status };
  return { value: null, counted: false, pending: r.state === 'suggest' || r.state === 'error', status: r.status };
}

/**
 * Moyenne /20 d'un élève dans une matière, pondérée par les coefficients.
 * « Ramener sur 20 » (par défaut) : la note compte sur 20 (8/10 → 16/20).
 * Sinon elle compte en points dans son barème : 8/10 et 14/20 font 22/30, soit 14,67/20.
 */
export function studentAverage(evaluations, studentGrades = {}, studentBonus = {}) {
  let points = 0;
  let max = 0;
  for (const ev of evaluations) {
    const c = cellValue(studentGrades[ev.id] ?? '', ev.scale);
    if (!c.counted) continue;
    const normalize = ev.normalize !== false;
    const value = withBonus(c.value, studentBonus?.[ev.id], ev.scale); // bonus / malus du devoir
    points += (normalize ? (value / ev.scale) * 20 : value) * ev.coef;
    max += (normalize ? 20 : ev.scale) * ev.coef;
  }
  return max ? round2((points / max) * 20) : null;
}

/** Élève absent à toutes les évaluations de la matière (ABS, sans note retenue) : le bulletin écrit « ABS » au lieu de laisser la case vide. */
export function absentEverywhere(evaluations, studentGrades = {}) {
  if (!evaluations.length) return false;
  let abs = 0;
  for (const ev of evaluations) {
    const c = cellValue(studentGrades[ev.id] ?? '', ev.scale);
    if (c.counted) return false;
    if (c.status === 'ABSENT') abs += 1;
  }
  return abs > 0;
}

/** Nombre de notes effectivement retenues pour un élève. */
export const notesCount = (evaluations, studentGrades = {}) =>
  evaluations.filter((ev) => cellValue(studentGrades[ev.id] ?? '', ev.scale).counted).length;

/**
 * Le trimestre ne peut être validé qu'avec au moins `min` évaluations, toutes les
 * cases remplies (note, ABS, DISP ou NN) et aucune saisie en attente de correction.
 * Les élèves ayant moins de `min` notes retenues (ABS, DISP…) sont signalés au conseil.
 */
export function termValidation(evaluations, students, grades, min) {
  const pending = [];
  const empty = [];
  for (const s of students) {
    for (const ev of evaluations) {
      const raw = grades[s]?.[ev.id] ?? '';
      if (!String(raw).trim()) empty.push({ student: s, evaluation: ev.title });
      else if (cellValue(raw, ev.scale).pending) pending.push({ student: s, evaluation: ev.title });
    }
  }
  const missing = Math.max(0, min - evaluations.length);
  const below = missing || empty.length ? [] : students.filter((s) => notesCount(evaluations, grades[s]) < min);
  return { ok: missing === 0 && pending.length === 0 && empty.length === 0, missing, pending, empty, below };
}

// Hors moyenne générale (choix de l'école, comme les Paramètres : AP, MUS, VDC) : arts plastiques, musique,
// vie de classe, le parcours d'ouverture (appréciation seulement) et la LV3 mandarin (la LV3 malgache de Tana compte).
export const NOT_IN_GENERAL = /arts? plastiques?|musique|vie de classe|parcours d.?ouverture|mandarin|chinois/i;
export const inGeneral = (label) => !NOT_IN_GENERAL.test(String(label ?? ''));

/** Statistiques de classe sur une liste de moyennes. */
export function classStats(values) {
  const v = values.filter((x) => x !== null && x !== undefined);
  if (!v.length) return { avg: null, min: null, max: null };
  return { avg: round2(v.reduce((a, b) => a + b, 0) / v.length), min: Math.min(...v), max: Math.max(...v) };
}

/** Moyenne générale : matières incluses uniquement, pondérées par leur coefficient. */
export function generalAverage(subjectAverages) {
  let sum = 0;
  let coefs = 0;
  for (const s of subjectAverages) {
    if (!s.inAverage || s.avg === null || s.avg === undefined) continue;
    sum += s.avg * (s.coef ?? 1);
    coefs += s.coef ?? 1;
  }
  return coefs ? round2(sum / coefs) : null;
}

/** Fusionne les compétences de plusieurs trimestres (sans doublon, comparaison sans casse), dans l'ordre. */
export function mergeCompetencySets(sets) {
  const seen = new Set();
  const out = [];
  for (const set of sets) for (const c of set.items) {
    const k = c.trim().toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(c.trim()); }
  }
  return out;
}

/** Compétences de la base proposée que l'enseignant n'a pas encore reprises (comparaison sans casse). */
export function competencyProposals(base, mine) {
  const have = new Set(mine.map((c) => c.trim().toLowerCase()));
  return base.filter((c) => !have.has(c.trim().toLowerCase()));
}

// Mentions et avertissements du conseil de classe (le conseil décide ; ceci n'est qu'une proposition)
export const COUNCIL_DECISIONS = [
  { id: '', label: '—' },
  { id: 'FELICITATIONS', label: 'Félicitations', tone: 'green' },
  { id: 'COMPLIMENTS', label: 'Compliments', tone: 'green' },
  { id: 'ENCOURAGEMENTS', label: 'Encouragements', tone: 'green' },
  { id: 'AVERT_TRAVAIL', label: 'Avertissement travail', tone: 'red' },
  { id: 'AVERT_COMPORTEMENT', label: 'Avertissement conduite', tone: 'red' },
  { id: 'AVERT_TRAVAIL_COMPORTEMENT', label: 'Avertissement travail et conduite', tone: 'red' },
];

/* ---------- Mention suggérée au conseil ----------
 * Jamais d'après la seule moyenne générale : on regarde aussi chaque matière, les avis des professeurs
 * (sérieux, comportement, efforts) et les progrès. La suggestion est seulement écrite à côté : la Direction
 * l'ajoute ou la refuse.
 * - Félicitations : moyenne ≥ 16, aucune matière sous 12, aucun avis négatif (attitude sérieuse partout).
 * - Compliments : moyenne ≥ 14, aucune matière sous 10 (pas de faiblesse importante), pas de manque de travail
 *   ni d'avertissement, au plus un « bavardages ».
 * - Encouragements : efforts ou volonté signalés par un professeur (« encouragements », « exemplaire »), ou
 *   progrès d'au moins 1 point sur le trimestre précédent ; même si les résultats restent fragiles.
 * - Avertissement : dès que 2 matières le signalent (passe avant tout). */
export const NEGATIVE_FLAGS = ['BAVARD', 'MANQUE_TRAVAIL', 'AVERT_TRAVAIL', 'AVERT_COMPORTEMENT'];
const num = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
const fr = (v) => Number(v).toFixed(2).replace('.', ',');

/** subjects : [{ label, avg }] ; flags : [{ subject, flag }] ; prevGeneral : moyenne du trimestre précédent. */
export function councilSuggestion({ general, subjects = [], flags = [], prevGeneral = null }, { felicitations = 16, compliments = 14, warnFrom = 2 } = {}) {
  const ids = flags.map((f) => f.flag).filter(Boolean);
  const count = (id) => ids.filter((f) => f === id).length;
  const work = count('AVERT_TRAVAIL') + count('MANQUE_TRAVAIL');
  const behaviour = count('AVERT_COMPORTEMENT') + count('BAVARD');
  if (work >= warnFrom && behaviour >= warnFrom) return { id: 'AVERT_TRAVAIL_COMPORTEMENT', why: `${work} avis sur le travail et ${behaviour} sur la conduite` };
  if (work >= warnFrom) return { id: 'AVERT_TRAVAIL', why: `${work} matières signalent un manque de travail` };
  if (behaviour >= warnFrom) return { id: 'AVERT_COMPORTEMENT', why: `${behaviour} matières signalent la conduite` };
  const avg = num(general);
  if (avg === null) return { id: '', why: 'pas de moyenne' };
  const marks = subjects.map((x) => ({ label: x.label, avg: num(x.avg) })).filter((x) => x.avg !== null);
  const weakest = marks.reduce((m, x) => (m === null || x.avg < m.avg ? x : m), null);
  const below = (t) => marks.filter((x) => x.avg < t);
  const weakText = (t) => below(t).map((x) => `${fr(x.avg)} en ${x.label}`).join(', ');
  const neg = ids.filter((f) => NEGATIVE_FLAGS.includes(f));
  const blocked = [];
  if (avg >= felicitations) {
    if (!below(12).length && !neg.length) return { id: 'FELICITATIONS', why: `moyenne ${fr(avg)}, aucune matière sous 12, attitude sérieuse` };
    blocked.push(`pas de félicitations : ${below(12).length ? weakText(12) : 'avis négatif d\'un professeur'}`);
  }
  if (avg >= compliments) {
    const serious = !work && count('AVERT_COMPORTEMENT') === 0 && count('BAVARD') <= 1;
    if (!below(10).length && serious) return { id: 'COMPLIMENTS', why: [...blocked, `moyenne ${fr(avg)}, aucune matière sous 10`].join(' ; ') };
    blocked.push(`pas de compliments : ${below(10).length ? weakText(10) : 'avis négatif sur le travail ou la conduite'}`);
  }
  const efforts = count('ENCOURAGEMENTS') + count('EXEMPLAIRE');
  const prev = num(prevGeneral);
  const progress = prev === null ? null : avg - prev;
  const noWarning = !count('AVERT_TRAVAIL') && !count('AVERT_COMPORTEMENT');
  if (noWarning && (efforts > 0 || (progress !== null && progress >= 1))) {
    const reasons = [efforts ? `efforts signalés par ${efforts} professeur${efforts > 1 ? 's' : ''}` : '', progress !== null && progress >= 1 ? `progrès de +${fr(progress)} point${progress >= 2 ? 's' : ''}` : ''].filter(Boolean);
    return { id: 'ENCOURAGEMENTS', why: [...blocked, ...reasons].join(' ; ') };
  }
  return { id: '', why: blocked.join(' ; ') || (weakest && weakest.avg < 8 ? `${fr(weakest.avg)} en ${weakest.label}` : 'résultats sans distinction particulière') };
}

/** Compatibilité : la mention suggérée seule (moyenne et avis, sans le détail des matières). */
export function councilProposal(avg, flagIds, opts) {
  return councilSuggestion({ general: avg, flags: flagIds.map((flag) => ({ flag })) }, opts).id;
}

/**
 * Export de la grille du conseil au format CSV lisible par Excel (séparateur « ; »,
 * virgule décimale, BOM UTF-8 pour les accents).
 */
export function councilCsv({ className, term, subjects, rows }) {
  const cell = (v) => {
    const t = v === null || v === undefined ? '' : typeof v === 'number' ? formatFr(round2(v)) : String(v);
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const header = ['Élève', ...subjects.map((s) => `${s.label}${s.inAverage ? '' : ' (hors moy.)'}`), 'Moyenne générale', 'Absences', 'Retards', 'Avis des enseignants', 'Décision du conseil', 'Appréciation générale'];
  const lines = [
    [`Conseil de classe — ${className} — ${term}`],
    header,
    ...rows.map((r) => [r.name, ...r.subjects.map((s) => s.avg), r.general, r.abs ?? 0, r.late ?? 0, r.flags, r.decision, r.appreciation]),
  ];
  return `﻿${lines.map((l) => l.map(cell).join(';')).join('\r\n')}\r\n`;
}

// --- Portails parent et élève : notes au fil du trimestre (pas de bulletin) ---------
export const fmt2 = (n) => (n === null || n === undefined ? '—' : n.toFixed(2).replace('.', ','));

/** Statistiques de la classe sur une évaluation (dans son barème). */
export function evaluationStats(ev, students, grades) {
  const v = students.map((s) => cellValue(grades[s]?.[ev.id] ?? '', ev.scale)).filter((c) => c.counted).map((c) => c.value);
  if (!v.length) return { avg: null, max: null, min: null };
  return { avg: round2(v.reduce((a, b) => a + b, 0) / v.length), max: Math.max(...v), min: Math.min(...v) };
}

/** Notes d'un élève dans une matière, dans l'ordre chronologique, avec les repères de la classe. */
export function studentNoteList(evaluations, students, grades, student, remarks = {}) {
  return [...evaluations]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((ev) => {
      const c = cellValue(grades[student]?.[ev.id] ?? '', ev.scale);
      const remark = ev.remarksEnabled ? remarks[student]?.[ev.id] ?? null : null;
      return { ...ev, value: c.value, status: c.counted ? 'NOTE' : c.status ?? 'NON_SAISIE', remark, ...evaluationStats(ev, students, grades) };
    });
}

// --- Publication des notes ------------------------------------------------------
// Les élèves voient la note à la date de publication choisie par l'enseignant ; les parents
// la voient `parentDelayDays` jours plus tard (paramétrage de l'Espace Parents, 1 jour par défaut).
export const parentPublishOn = (ev, settings) => addDays(ev.publishOn ?? ev.date, settings.grading.parentDelayDays ?? 1);

export function isPublished(ev, audience, today, settings) {
  const from = audience === 'PARENT' ? parentPublishOn(ev, settings) : ev.publishOn ?? ev.date;
  return from <= today;
}

/**
 * Bonus / malus du professeur sur la moyenne de sa matière (participation, travail, comportement…) :
 * en points, par demi-point, au plus ± max, motif obligatoire. Moyenne ajustée gardée entre 0 et 20.
 */
export function adjustedAverage(avg, adj) {
  if (avg == null || !adj?.points) return avg;
  return round2(Math.min(20, Math.max(0, avg + adj.points)));
}
export function adjustmentErrors(adj, max = 2) {
  if (!adj || !adj.points) return [];
  const e = [];
  if (Math.abs(adj.points) > max) e.push(`Au plus ${String(max).replace('.', ',')} point${max > 1 ? 's' : ''} de bonus ou de malus.`);
  if (Math.round(adj.points * 2) !== adj.points * 2) e.push('Par demi-point : 0,5 ; 1 ; 1,5…');
  if (!String(adj.reason ?? '').trim()) e.push('Indiquer le motif (participation, travail personnel, comportement…).');
  return e;
}

/**
 * Nombre minimum de notes par trimestre : 4 en général (Paramètres) ; 3 en EPS ; 2 pour l'EMC (peu d'heures)
 * et pour chaque professeur de l'Enseignement scientifique (partagé à deux).
 */
export const LIGHT_SUBJECTS = /^(emc|enseignement moral et civique|education morale et civique)$/i;
export const EPS_SUBJECT = /^(eps|education physique( et sportive)?)$/i;
// Mandarin (2 h par semaine) : 3 notes minimum, comme l'EPS (choix de la Direction, novembre 2026)
export const THREE_SUBJECTS = /^(mandarin|chinois)/i;
// Parcours d'ouverture, vie de classe : pas de note (appréciation seulement)
export const NO_GRADE_SUBJECT = /parcours d.?ouverture|vie de classe/i;
export const isUngraded = (service) => service?.mode === 'APPRECIATION_SEULE' || NO_GRADE_SUBJECT.test(String(service?.subject ?? service ?? ''));
export function minEvaluationsFor(service, defaultMin = 4, termId = null) {
  if (isUngraded(service)) return 0;
  if (termId && termId !== 'T1' && isDroitEco(service?.subject, service?.cls)) return defaultMin * 2; // Droit et économie (Tle STMG), à partir du 2e trimestre : 4 en droit + 4 en économie
  const label = String(service?.subject ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (service?.shared || LIGHT_SUBJECTS.test(label)) return Math.min(2, defaultMin);
  if (EPS_SUBJECT.test(label) || THREE_SUBJECTS.test(label)) return Math.min(3, defaultMin);
  return defaultMin;
}
/** Matière d'EPS (message de l'administration adapté). */
export const isEps = (service) => EPS_SUBJECT.test(String(service?.subject ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim());

/**
 * Bonus / malus sur UN devoir (pas sur la moyenne) : par demi-point, au plus ± max, motif obligatoire.
 * La note du devoir corrigée reste entre 0 et le barème.
 */
// Bonus / malus des devoirs : retiré pour l'instant (choix de la Direction) ; remettre à true pour le rouvrir
export const BONUS_ENABLED = false;
export const withBonus = (value, b, scale = 20) => (b?.points ? Math.min(scale, Math.max(0, round2(value + b.points))) : value);
export function bonusErrors(bonus = {}, max = 2) {
  return Object.values(bonus).flatMap((b) => (!b?.points ? [] : [
    ...(Math.abs(b.points) > max ? [`au plus ± ${max} points`] : []),
    ...(!(b.reason ?? '').trim() ? ['motif à indiquer'] : []),
  ]));
}

/**
 * Date de publication choisie par le professeur : jamais avant le devoir, jamais après la fin de la saisie du
 * trimestre du devoir (closeAt) ; au-delà de 15 jours après le devoir, simple avertissement (faute de frappe ?).
 */
export function publishCheck({ date, publishOn } = {}, termCloseOf) {
  if (!date || !publishOn) return { error: '', warning: '' };
  if (publishOn < date) return { error: 'La publication ne peut précéder l\'évaluation.', warning: '' };
  const close = termCloseOf?.(date);
  const fr = (iso) => iso.split('-').reverse().join('/');
  if (close && publishOn > close) return { error: `La publication doit avoir lieu avant la fin de la saisie du trimestre (${fr(close)}).`, warning: '' };
  const late = (new Date(publishOn) - new Date(date)) / 86_400_000;
  return { error: '', warning: late > 15 ? `Publication ${Math.round(late)} jours après le devoir : vérifiez la date (faute de frappe ?).` : '' };
}
