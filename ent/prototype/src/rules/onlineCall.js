// Appel en ligne du professeur (mise à jour 250) : ses séances de la semaine, tirées de l'emploi du temps des
// classes envoyé par la Direction, et les lignes d'absence et de retard qui partent à la vie scolaire.
// Le serveur n'accepte d'un professeur que des lignes « APPEL » non justifiées, signées de son compte.
import { plannedSessions } from './teachingHours.js';
import { addDays, isoWeekday } from './calendar.js';
import { sameSubject } from './timetableImport.js';
import { lateOutcome } from './attendance.js';

const h = (t) => t.replace(':', 'h');
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Séances de la semaine du professeur (lundi → samedi) : { id, date, start, end, cls, subject, room } + élèves par séance. */
export function weekCalls({ timetable = [], services = [], date, settings = {} }) {
  const mine = timetable.filter((sl) => services.some((sv) => sv.cls === sl.cls && (sameSubject(sl.subject, sv.subject) || sameSubject(sv.subject, sl.subject))));
  // samedi, dimanche : la semaine qui vient
  const monday = isoWeekday(date) >= 6 ? addDays(date, 8 - isoWeekday(date)) : addDays(date, 1 - isoWeekday(date));
  const byId = new Map(mine.map((sl) => [sl.id, sl]));
  const sessions = plannedSessions(mine, monday, addDays(monday, 5), { ...settings, calendar: settings?.calendar ?? [] }).map((p) => {
    const sl = byId.get(p.slotId) ?? {};
    return { id: `${p.date}|${p.slotId}`, date: p.date, start: p.start, end: p.end, cls: p.cls, subject: p.subject, room: sl.room ?? '' };
  }).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  const rosters = {};
  sessions.forEach((s) => {
    const sv = services.find((x) => x.cls === s.cls && (sameSubject(s.subject, x.subject) || sameSubject(x.subject, s.subject)));
    rosters[s.id] = sv?.students ?? [];
  });
  return { sessions, rosters, slots: mine.length };
}

/** Ligne laissée telle quelle à la correction : déjà reprise par la vie scolaire (justifiée, motif) ou signalée aux parents. */
const touched = (r) => Boolean(r.justified || r.reason || r.verdict || r.request || r.parentAck || r.notified);

/**
 * Lignes d'absence après l'appel d'une séance : celles de la séance encore intactes sont remplacées par le nouvel
 * appel ; celles déjà reprises par la vie scolaire restent. Plus de LATE_LIMIT minutes de retard : absence.
 */
export function callRows(list, session, marks, by) {
  const kept = list.filter((r) => r.call !== session.id || touched(r));
  const has = new Set(kept.filter((r) => r.call === session.id).map((r) => r.student));
  const rows = Object.entries(marks).filter(([n, m]) => m?.status && !has.has(n)).map(([student, m]) => {
    const late = m.status === 'R' ? lateOutcome(session, m.minutes) : null;
    const absent = m.status === 'A' || late?.kind === 'ABSENCE';
    return {
      id: `appel-${session.id.replace('|', '-')}-${slug(student)}`, date: session.date, student,
      kind: absent ? 'ABSENCE' : 'RETARD',
      slot: m.status === 'R' ? `${h(session.start)} (+${m.minutes} min)` : `${h(session.start)}–${h(session.end)}`,
      ...(late?.kind === 'ABSENCE' ? { late: m.minutes } : {}),
      by, course: session.subject, cls: session.cls, source: 'APPEL', call: session.id, justified: false, notified: false, parentAck: null,
    };
  });
  return [...kept, ...rows];
}

/** Appel déjà fait (sur un autre appareil) : d'après le journal partagé des professeurs. */
export const callsDone = (journal = []) => new Set(journal.filter((j) => j.kind === 'APPEL' && j.ref).map((j) => j.ref));

/** Appel d'une séance relu depuis les lignes envoyées (appel fait sur un autre appareil). */
export function marksOf(list, callId) {
  return Object.fromEntries(list.filter((r) => r.call === callId).map((r) => {
    const min = r.late ?? Number(/\+(\d+) min/.exec(r.slot ?? '')?.[1] ?? 0);
    return [r.student, r.kind === 'RETARD' || r.late ? { status: 'R', minutes: min || 10 } : { status: 'A' }];
  }));
}
