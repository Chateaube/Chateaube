import { visibleToFamily } from './parentNotice.js';
// Vie scolaire d'un élève, telle qu'il la voit dans son portail (et ses parents à l'ouverture du leur) : absences,
// retards, oublis, punitions et sanctions, colles, objets confisqués. Seulement ce qui le concerne ; rien sur
// les autres élèves, ni les notes internes de l'équipe (soins, suivis).
import { MEASURES } from './discipline.js';

const MEASURE = Object.fromEntries(MEASURES.map((m) => [m.id, m]));
const isLate = (a) => /RETARD|LATE/i.test(a.kind ?? '');
const hm = (t) => String(t).replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
const FR_DAY = (iso) => String(iso).slice(0, 10).split('-').reverse().slice(0, 2).join('/');
/** Cours d'une classe un jour donné (emploi du temps), pour une demi-journée ou des heures précises : « Maths 7h–9h ». */
export function coursesAt(timetable = [], cls, iso, { part = '', hours = [] } = {}) {
  if (!iso || !cls) return [];
  const wd = new Date(`${iso}T12:00:00Z`).getUTCDay();
  const day = timetable.filter((c) => c.cls === cls && Number(c.weekday) === wd);
  const keep = hours.length ? day.filter((c) => hours.some(([a, b]) => c.start < b && c.end > a))
    : /matin/i.test(part) ? day.filter((c) => c.start < '12:00') : /apr/i.test(part) ? day.filter((c) => c.start >= '12:00') : day;
  const seen = new Set();
  return keep.sort((a, b) => a.start.localeCompare(b.start)).map((c) => `${c.subject} ${hm(c.start)}–${hm(c.end)}`).filter((x) => !seen.has(x) && seen.add(x));
}
/** Matière du cours qu'avait la classe à cette heure-là (emploi du temps), sinon ''. */
export function subjectAt(timetable = [], cls, iso, time) {
  if (!iso || !cls || !time) return '';
  const wd = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return timetable.find((c) => c.cls === cls && Number(c.weekday) === wd && c.start <= time && c.end > time)?.subject ?? '';
}
/** Cours en cours à cette heure-là (emploi du temps) : { subject, start, end } ou null. */
export function slotAt(timetable = [], cls, iso, time) {
  if (!iso || !cls || !time) return null;
  const wd = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return timetable.find((c) => c.cls === cls && Number(c.weekday) === wd && c.start <= time && c.end > time) ?? null;
}
/** Minutes de retard : heure d'arrivée moins le début du cours (emploi du temps), sinon null. */
export function lateMinutesAt(timetable, cls, iso, time) {
  const s = slotAt(timetable, cls, iso, time); if (!s) return null;
  const m = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
  return Math.max(0, m(time) - m(s.start));
}
/** Relevé du 1er trimestre (papier) et absences aux évaluations : lignes du dossier de l'élève, reliées aux cours. */
export function releveLife(name, { releve = {}, timetable = [] } = {}) {
  return (releve[name] ?? []).map((e) => {
    const cours = coursesAt(timetable, e.cls, e.date, e);
    const when = e.hours?.length && !cours.length ? e.hours.map(([a, b]) => `${hm(a)}–${hm(b)}`).join(', ') : '';
    const slot = [e.to ? `jusqu'au ${FR_DAY(e.to)}` : '', e.eval ? `devoir${e.eval === true ? '' : ` « ${e.eval} »`}` : '', e.part, when, cours.join(', ')].filter(Boolean).join(' · ');
    return { date: e.date || '', slot, late: Boolean(e.late), justified: Boolean(e.justified), reason: '', releve: true };
  });
}

/** data : { attendance, passport: { forgets, colles }, sanctions, objects } (listes brutes de l'équipe) */
export function lifeOf(name, { attendance = [], passport = {}, sanctions = [], objects = [], releve = {}, timetable = [] } = {}, now = new Date()) {
  const mine = (x) => x?.student === name;
  // absences : après l'envoi aux parents (8 h, 14 h, 17 h) ; punitions, colles, oublis et objets : au premier envoi qui suit la saisie
  const shown = (x) => mine(x) && visibleToFamily(x, now);
  const abs = [...attendance.filter((a) => mine(a) && a.notified !== false).map((a) => ({ date: a.date, slot: a.slot ?? '', late: isLate(a), justified: Boolean(a.justified), reason: a.justified ? a.reason ?? '' : '' })),
    ...releveLife(name, { releve, timetable })];
  return {
    absences: abs.filter((a) => !a.late).sort((a, b) => b.date.localeCompare(a.date)),
    retards: abs.filter((a) => a.late).sort((a, b) => b.date.localeCompare(a.date)),
    oublis: (passport.forgets ?? []).filter(shown).map((f) => ({ date: f.date, kind: f.kind, note: f.note ?? '' })).sort((a, b) => b.date.localeCompare(a.date)),
    mesures: sanctions.filter((m) => shown(m) && !m.cancelled).map((m) => ({ date: m.date, label: MEASURE[m.measure]?.label ?? m.measure, sanction: MEASURE[m.measure]?.kind === 'SANCTION', reason: m.reason ?? '', when: m.when ?? null })).sort((a, b) => b.date.localeCompare(a.date)),
    colles: (passport.colles ?? []).filter(shown).map((c) => ({ when: c.when ?? c.date, hours: c.hours ?? 1, tig: c.kind === 'TIG', reason: c.reason ?? '', status: c.status ?? 'A_FAIRE' })).sort((a, b) => String(b.when).localeCompare(String(a.when))),
    objets: objects.filter(shown).map((o) => ({ at: o.at, object: o.object ?? 'Téléphone', reason: o.reason ?? '', returned: Boolean(o.returned), warning: o.action === 'AVERTISSEMENT' })).sort((a, b) => String(b.at).localeCompare(String(a.at))),
  };
}

/** Résumé en une ligne (accueil du portail). */
export function lifeSummary(l) {
  if (!l) return '';
  const n = (k) => l[k]?.length ?? 0;
  const todo = (l.colles ?? []).filter((c) => c.status === 'A_FAIRE').length;
  return [n('absences') && `${n('absences')} absence${n('absences') > 1 ? 's' : ''}`, n('retards') && `${n('retards')} retard${n('retards') > 1 ? 's' : ''}`,
    n('oublis') && `${n('oublis')} oubli${n('oublis') > 1 ? 's' : ''}`, n('mesures') && `${n('mesures')} punition${n('mesures') > 1 ? 's' : ''} ou sanction${n('mesures') > 1 ? 's' : ''}`,
    todo && `${todo} colle${todo > 1 ? 's' : ''} à faire`].filter(Boolean).join(' · ');
}

/*
 * Lecture simple pour l'élève et ses parents : une ligne courte par absence ou retard (« Matin », « Après-midi »,
 * « Journée » ou l'heure d'arrivée) et les matières en abrégé, sans les horaires. Pour un retard, seul le premier
 * cours compte (celui où l'élève est arrivé en retard).
 */
const COURSE = /([^,·]+?(?:,[^,·\d]+?)*?)\s+(\d{1,2}h\d{0,2})\s*[–-]\s*\d{1,2}h\d{0,2}/g;
export function lifeLine(slot = '', { late = false, short = (s) => s } = {}) {
  const parts = String(slot).split(' · ').map((x) => x.trim()).filter(Boolean);
  const courses = []; let m; COURSE.lastIndex = 0;
  while ((m = COURSE.exec(String(slot)))) { const name = short(m[1].replace(/^[\s,·]+/, '').trim()); if (name && !courses.includes(name)) courses.push(name); }
  const head = parts.find((p) => !COURSE.test(p) && (COURSE.lastIndex = 0, true)) ?? '';
  COURSE.lastIndex = 0;
  if (!courses.length) parts.filter((p) => p !== head).forEach((p) => { const n = short(p); if (!courses.includes(n)) courses.push(n); }); // matière sans horaire
  return { when: head, courses: late ? courses.slice(0, 1) : courses };
}
/** Ne garder que les lignes d'un trimestre (termId) ; 'ALL' : toute l'année. */
export function lifeInTerm(life, termId, termOf) {
  if (!life || termId === 'ALL') return life;
  const keep = (d) => !d || termOf(String(d).slice(0, 10)) === termId;
  return { ...life,
    absences: (life.absences ?? []).filter((a) => keep(a.date)), retards: (life.retards ?? []).filter((a) => keep(a.date)),
    oublis: (life.oublis ?? []).filter((f) => keep(f.date)), mesures: (life.mesures ?? []).filter((m) => keep(m.date)),
    colles: (life.colles ?? []).filter((c) => keep(c.when)), objets: (life.objets ?? []).filter((o) => keep(o.at)) };
}
