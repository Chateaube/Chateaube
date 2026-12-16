import { addSchoolDays } from './discipline.js';

// Appel : état d'une séance selon l'heure, et bilan des présences.

const min = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const OPEN_BEFORE = 10; // l'appel s'ouvre 10 minutes avant le début du cours

/**
 * État d'une séance : FAIT, EN_COURS (appel à faire maintenant), OUBLIE (séance passée sans appel),
 * A_VENIR (plus tard ou un autre jour).
 */
export function sessionState(s, now, record) {
  if (record) return 'FAIT';
  if (s.date < now.date || (s.date === now.date && min(now.time) > min(s.end))) return 'OUBLIE';
  if (s.date === now.date && min(now.time) >= min(s.start) - OPEN_BEFORE) return 'EN_COURS';
  return 'A_VENIR';
}

/* Retard de plus de 10 minutes : l'élève est compté ABSENT pour l'heure commencée et entre à l'heure pleine
 * suivante du cours (cours de 7h à 9h, arrivé à 7h12 : absent de 7h à 8h, entre à 8h). Pour un cours d'une
 * heure, il rejoint le cours suivant. */
/** Appel fermé 15 minutes après le début du cours : ensuite, seule la vie scolaire le saisit ou le corrige. */
export const CALL_CLOSE_AFTER = 15;
export const callOpen = (s, now) => s.date === now.date && min(now.time) >= min(s.start) - OPEN_BEFORE && min(now.time) <= min(s.start) + CALL_CLOSE_AFTER;

export const LATE_LIMIT = 10;
const hm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
export function lateOutcome({ start, end }, minutes) {
  if (!(minutes > LATE_LIMIT)) return { kind: 'RETARD', minutes };
  const enter = min(start) + 60 * Math.ceil(minutes / 60);
  if (enter >= min(end)) return { kind: 'ABSENCE', from: start, to: end, nextCourse: true };
  return { kind: 'ABSENCE', from: start, to: hm(enter), enterAt: hm(enter), nextCourse: false };
}
export const isLateAbsent = (mark) => mark?.status === 'R' && mark.minutes > LATE_LIMIT;

/** Bilan : présents, absents, retards. marks = { élève: { status: 'A' | 'R', minutes } } (présent par défaut).
 *  Un retard de plus de 10 minutes compte comme une absence (pour l'heure commencée). */
export function tally(roster, marks = {}) {
  const absent = roster.filter((n) => marks[n]?.status === 'A' || isLateAbsent(marks[n]));
  const late = roster.filter((n) => marks[n]?.status === 'R' && !isLateAbsent(marks[n]));
  return { present: roster.length - absent.length - late.length, absent, late };
}

/** Prochaine séance à faire en priorité : celle en cours, sinon la première oubliée. */
export const nextToDo = (sessions, now, records) =>
  sessions.find((s) => sessionState(s, now, records[s.id]) === 'EN_COURS') ?? sessions.find((s) => sessionState(s, now, records[s.id]) === 'OUBLIE');

/* ---------- Justification d'une absence ou d'un retard ----------
 * Règle de l'établissement : 24 heures en jours de classe après le début de l'absence (heure du créneau ;
 * 7h00 pour une journée entière), soit la même heure le jour de classe suivant : week-ends, jours fériés et
 * vacances ne comptent pas. Passé ce délai, l'absence est NON JUSTIFIÉE automatiquement. */
export const JUSTIFY_HOURS = 24;
// calendrier de l'école (vacances, fériés) : fourni par l'application au chargement des réglages
let schoolCalendar = { calendar: [] };
export function setJustifyCalendar(settings) { schoolCalendar = { calendar: settings?.calendar ?? [] }; }

/** Début de l'absence ('AAAA-MM-JJTHH:MM') : première heure lue dans le créneau (« 07h00–09h00 »), sinon 7h00. */
export function absenceStart(a) {
  const m = /(\d{1,2})\s*h\s*(\d{2})?/.exec(a.slot ?? '');
  return `${a.date}T${m ? `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` : '07:00'}`;
}
/** Même heure, le jour de classe suivant (week-ends, fériés et vacances sautés). */
export const justifyDeadline = (a, settings = schoolCalendar) => `${addSchoolDays(a.date, 1, settings)}T${absenceStart(a).slice(11)}`;

/** JUSTIFIEE, A_JUSTIFIER (avec les heures restantes) ou NON_JUSTIFIEE (délai dépassé). */
export function justification(a, now) {
  if (a.justified) return { status: 'JUSTIFIEE' };
  // constat de la vie scolaire (retard sans carnet, absence du cahier de textes sans billet) : non justifié d'emblée
  if (a.source === 'CONSTAT') return { status: 'NON_JUSTIFIEE', deadline: absenceStart(a) };
  const deadline = justifyDeadline(a);
  if (now >= deadline) return { status: 'NON_JUSTIFIEE', deadline };
  const left = Math.ceil((new Date(`${deadline}:00Z`) - new Date(`${now}:00Z`)) / 3_600_000);
  return { status: 'A_JUSTIFIER', deadline, hoursLeft: left };
}

/* ---------- Justification déposée par la famille ----------
 * Le parent justifie depuis son téléphone (motif, mot, photo du justificatif facultative) tant que le délai
 * de 24 h court. La demande déposée à temps « arrête le chronomètre » : elle attend la vie scolaire, qui
 * l'accepte (absence justifiée) ou la refuse avec une raison (non justifiée si le délai est passé). */
// Motifs légitimes retenus par l'institution (service-public.fr), plus « Autre » laissé à l'appréciation de la vie scolaire.
export const JUSTIFY_REASONS = ['Maladie', 'Réunion de famille', 'Accident de transport', 'Déplacement avec la famille', 'Autre'];
export const REASON_HINTS = {
  Maladie: 'de l\'élève, ou d\'un proche s\'il est contagieux',
  'Réunion de famille': 'réunion solennelle : mariage, enterrement…',
  'Accident de transport': 'empêchement causé par un accident sur le trajet',
  'Déplacement avec la famille': 'l\'élève suit ses représentants légaux, hors vacances scolaires',
  Autre: 'à préciser ; la vie scolaire décide',
};
/** À partir de ce nombre de jours d'absence d'affilée, un justificatif écrit est obligatoire (certificat médical pour une maladie). */
export const PROOF_FROM_DAYS = 3;

/** Jours de classe d'absence d'affilée (week-ends sautés) autour de l'absence `a`, d'après la liste de l'élève. */
export function absenceStreak(list, a) {
  const days = new Set(list.filter((x) => x.student === a.student && x.kind === 'ABSENCE').map((x) => x.date));
  if (!days.has(a.date)) return 0;
  const step = (d, k) => { const x = new Date(`${d}T12:00:00Z`); do { x.setUTCDate(x.getUTCDate() + k); } while ([0, 6].includes(x.getUTCDay())); return x.toISOString().slice(0, 10); };
  let n = 1;
  for (let d = step(a.date, -1); days.has(d); d = step(d, -1)) n++;
  for (let d = step(a.date, 1); days.has(d); d = step(d, 1)) n++;
  return n;
}

/** Erreurs d'une demande de la famille ; [] si elle peut partir. */
export function familyRequestErrors(a, req, now, { streak = 1 } = {}) {
  const e = [];
  if (a.justified) e.push('Déjà justifiée.');
  if (a.request && !a.request.refused) e.push('Une justification est déjà envoyée : la vie scolaire la regarde.');
  if (now >= justifyDeadline(a)) e.push('Le délai de 24 h (jours de classe) est dépassé : l\'absence reste non justifiée. Vous pouvez écrire à la vie scolaire.');
  if (!JUSTIFY_REASONS.includes(req.reason)) e.push('Choisissez un motif.');
  if (req.reason === 'Autre' && !(req.note ?? '').trim()) e.push('Précisez le motif.');
  if (streak >= PROOF_FROM_DAYS && !req.photo) e.push(`Absence de ${streak} jours d'affilée : joignez la photo du justificatif (certificat médical pour une maladie).`);
  return e;
}

/** Statut vu de tous : une demande déposée à temps et pas encore traitée est EN_ATTENTE (jamais « non justifiée »). */
export function justificationState(a, now) {
  if (a.justified) return { status: 'JUSTIFIEE' };
  if (a.request && !a.request.refused && a.request.at < justifyDeadline(a)) return { status: 'EN_ATTENTE', request: a.request };
  return justification(a, now);
}

/** « il reste 6 h » / « il reste 40 min » : compte à rebours lisible. */
export function timeLeftLabel(a, now) {
  const ms = new Date(`${justifyDeadline(a)}:00Z`) - new Date(`${now}:00Z`);
  if (ms <= 0) return 'délai dépassé';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `il reste ${minutes} min`;
  const h = Math.floor(minutes / 60);
  return h < 48 ? `il reste ${h} h` : `il reste ${Math.floor(h / 24)} jours`;
}

// Passeport de vie scolaire : 12 coupons d'absence par an. Une fois épuisés, la vie scolaire délivre un
// ticket exceptionnel et le régime de sortie peut être révisé.
export const ABSENCE_COUPONS = 12;
/** Coupons utilisés : absences justifiées par la famille (une demande de justification = un coupon). */
export const couponsUsed = (attendance, student) => attendance.filter((a) => a.student === student && a.kind === 'ABSENCE' && a.request).length;
