// Bulletins : les lignes dépendent de l'élève (spécialités de Terminale ou de Première générale),
// les cases s'adaptent à la longueur des appréciations : plus de formules ni de lignes décalées.
import { classStats } from './grading.js';
import { subjectRank } from './subjectOrder.js';

export const SPECIALTIES = {
  MATHS: 'Mathématiques',
  PC: 'Physique-Chimie',
  SVT: 'Sciences de la vie et de la Terre',
};
// Nombre de spécialités suivies : 3 en Première générale, 2 en Terminale générale
export const SPECIALTY_COUNT = { '1re Générale': 3, 'Terminale Générale': 2 };

/** Matières d'un élève : tronc commun + ses spécialités seulement. */
export const subjectsOf = (student, classSubjects) =>
  classSubjects.filter((s) => !s.specialty || (student.specialties ?? []).includes(s.specialty));

/** Contrôle du choix de spécialités selon la classe. */
export function specialtyErrors(cls, specialties = []) {
  const n = SPECIALTY_COUNT[cls];
  if (!n) return [];
  return specialties.length === n ? [] : [`${cls} : ${n} spécialités à choisir (${specialties.length} choisie${specialties.length > 1 ? 's' : ''}).`];
}

/** Moyenne de la classe dans une matière : seulement les élèves qui la suivent. */
export const subjectClassAverage = (subjectId, students) =>
  classStats(students.filter((st) => st.avgs[subjectId] !== undefined).map((st) => st.avgs[subjectId])).avg;

/** « Classe de Tle Générale - Spécialités Mathématiques et Physique-Chimie » */
export function classLine(cls, specialties = []) {
  const short = cls.replace('Terminale', 'Tle').replace('1re', '1re');
  if (!specialties.length) return `Classe de ${short}`;
  const names = specialties.map((k) => (k === 'SVT' ? 'SVT' : SPECIALTIES[k]));
  return `Classe de ${short} - Spécialités ${names.slice(0, -1).join(', ')}${names.length > 1 ? ' et ' : ''}${names[names.length - 1]}`;
}

/** Colonne « Spécialités » d'un import : « Maths, PC », « Maths / SVT », « Mathématiques et Physique-Chimie ». */
export function parseSpecialties(raw) {
  const t = String(raw ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const found = [];
  for (const part of t.split(/[,;\/+]| et /).map((s) => s.trim()).filter(Boolean)) {
    const code = /^(spe\s*)?math/.test(part) ? 'MATHS' : /^(spe\s*)?(pc|physique)/.test(part) ? 'PC' : /^(spe\s*)?(svt|sciences de la vie)/.test(part) ? 'SVT' : null;
    if (code && !found.includes(code)) found.push(code);
  }
  return found;
}

const subjKey = (l) =>
  String(l ?? '')
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[:–—/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Ordre des matières du bulletin : toujours celui de l'école (voir subjectOrder.js). */
export function orderSubjects(rows, order = []) {
  // L'ordre de l'école (subjectOrder.js : Français / Philosophie en tête, sciences, spécialités, puis arts et EPS)
  // est le seul ordre du bulletin. Un ancien ordre enregistré (réglage retiré de l'écran, copié sur l'appareil
  // de la Direction et dans la fiche « ecole » de Supabase) ne le remplace plus : c'est lui qui mettait
  // l'EPS avant les spécialités et la Philosophie hors de tête. Le paramètre `order` est gardé pour compatibilité.
  const rk = (r) => { const a = subjectRank(r.label); return a === 900 ? subjectRank(r.id ?? r.label) : a; };
  return rows.map((r, i) => ({ r, i })).sort((a, b) => rk(a.r) - rk(b.r) || a.i - b.i).map((x) => x.r);
}

/**
 * Ordre choisi par la Direction pour une classe (liste de libellés) : ces matières d'abord, dans cet ordre ;
 * celles qui n'y figurent pas suivent dans l'ordre de l'école. Sans choix : ordre de l'école.
 */
export function orderWithCustom(rows, custom = []) {
  const base = orderSubjects(rows);
  if (!custom?.length) return base;
  const pos = (r) => { const i = custom.indexOf(r.label); return i < 0 ? 1e6 : i; };
  return base.map((r, i) => ({ r, i })).sort((a, b) => pos(a.r) - pos(b.r) || a.i - b.i).map((x) => x.r);
}

/**
 * Matière séparée à Tana, combinée à Tamatave : elle prend la place de la matière combinée de l'ordre
 * (Droit puis Économie → « Droit et économie » ; Management → MSGN ; Mercatique → « Enseignement de mercatique »).
 */
const EQUIV = [['droit', ['droit'], 0.1], ['economie', ['economie', 'eco'], 0.2], ['management', ['management', 'msgn', 'sgn'], 0.1], ['mercatique', ['mercatique'], 0.1]];
export function equivalentRank(label, order = []) {
  const k = subjKey(label).replace(/^(specialite|spe)\s*/, '');
  const e = EQUIV.find(([key]) => k === key);
  if (!e) return undefined;
  const i = order.findIndex((l) => { const f = subjKey(l); return e[1].some((x) => (x.length <= 4 ? f === x || f.startsWith(x) : f.includes(x))); });
  return i < 0 ? undefined : i + e[2];
}

/** Déplace une matière d'un cran (−1 : vers le haut, +1 : vers le bas) dans l'ordre. */
export function moveSubject(order, label, dir) {
  const i = order.indexOf(label); const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const next = [...order]; [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/**
 * Matière à deux professeurs (Enseignement scientifique, MSGN, Espagnol…) : UNE ligne au bulletin.
 * Moyenne pondérée par professeur (poids réglé par la Direction, ex. MSGN 3 pour M. Tilleul, 1 pour Mme Capucine ;
 * 1 et 1 par défaut). Seuls les professeurs « affichés » ont leur nom et leur appréciation sur le bulletin
 * (signée s'ils sont deux) ; les compétences de tous sont réunies sans doublon.
 * parts : [{ teacher, average, appreciation, competencies, weight = 1, shown = true }]
 */
export function combineTeachers(parts = []) {
  const ok = parts.filter((p) => typeof p.average === 'number' && !Number.isNaN(p.average) && (p.weight ?? 1) > 0);
  const w = ok.reduce((n, p) => n + (p.weight ?? 1), 0);
  const average = w ? Math.round((ok.reduce((n, p) => n + p.average * (p.weight ?? 1), 0) / w) * 100) / 100 : null;
  const shown = parts.filter((p) => p.shown !== false);
  const withText = shown.filter((p) => (p.appreciation ?? '').trim());
  return {
    teachers: shown.map((p) => p.teacher),
    average,
    appreciation: withText.map((p) => (withText.length > 1 ? `${p.teacher} : ${p.appreciation.trim()}` : p.appreciation.trim())).join('\n'),
    // deux professeurs (Enseignement scientifique…) : une compétence de chacun à tour de rôle, pour que le bulletin
    // (6 au plus) montre les deux ; les doublons ne comptent qu'une fois
    competencies: [...new Set(Array.from({ length: Math.max(0, ...parts.map((p) => (p.competencies ?? []).length)) }, (_, i) => parts.map((p) => p.competencies?.[i])).flat().filter(Boolean))],
  };
}

/**
 * Cases vides d'un bulletin : moyenne (hors « ABS »), appréciation, compétences (sauf EPS, qui n'en a pas toujours).
 * Renvoie [{ student, missing: [{ label, what: ['moyenne', 'appréciation', 'compétences'] }] }] pour les seuls bulletins incomplets.
 */
export function bulletinGaps(bulletins = []) {
  const eps = (l) => /^eps$|[ée]ducation physique/i.test(String(l ?? ''));
  return bulletins.map((b) => ({
    student: b.displayName || b.student,
    missing: (b.rows ?? []).map((r) => {
      const what = [];
      if ((r.avg == null || Number.isNaN(r.avg)) && !r.absent) what.push('moyenne');
      if (!String(r.appreciation ?? '').trim()) what.push('appréciation');
      if (!(r.competencies ?? []).some((c) => String(c ?? '').trim()) && !eps(r.label)) what.push('compétences');
      return what.length ? { label: r.title ?? r.label, what } : null;
    }).filter(Boolean),
  })).filter((g) => g.missing.length);
}

/** Texte de l'alerte avant impression : un élève par ligne, au plus `max` lignes. */
export function gapsMessage(gaps, max = 14) {
  const lines = gaps.slice(0, max).map((g) => `• ${g.student} : ${g.missing.map((m) => `${m.label} (${m.what.join(', ')})`).join(' ; ')}`);
  const more = gaps.length > max ? `\n… et ${gaps.length - max} autre${gaps.length - max > 1 ? 's' : ''} bulletin${gaps.length - max > 1 ? 's' : ''}.` : '';
  return `Des cases sont vides sur ${gaps.length} bulletin${gaps.length > 1 ? 's' : ''} :\n\n${lines.join('\n')}${more}\n\nImprimer / enregistrer quand même ?`;
}
