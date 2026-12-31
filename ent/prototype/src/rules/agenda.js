// Agendas distincts : les cours (emploi du temps) ; le calendrier de l'école, ouvert à tous (vacances,
// jours fériés, réunions, sorties) ; les classes d'examen (3e, 1re, Terminale : brevet et bac blancs,
// épreuves, Parcoursup) pour leurs élèves, leurs parents et les professeurs ; l'équipe (arrêts des notes,
// conseils de classe, portes ouvertes), réservé au personnel ; et les devoirs. Chacun s'exporte au format iCalendar (.ics),
// lisible par Google Agenda et Apple Agenda ; avec le serveur, c'est un lien d'abonnement qui se
// met à jour tout seul.

export const AGENDAS = {
  COURS: { label: 'Cours', tone: 'navy' },
  ECOLE: { label: 'Calendrier de l\'école', tone: 'amber', hint: 'vacances, jours fériés, réunions, sorties' },
  EXAMENS: { label: 'Classes d\'examen', tone: 'red', hint: '3e, 1re, Terminale' },
  EQUIPE: { label: 'Équipe', tone: 'green', hint: 'arrêts des notes, conseils, portes ouvertes ; personnel seulement' },
  DEVOIRS: { label: 'Devoirs', tone: 'violet' },
};

// Événement sur plusieurs jours : date = premier jour, end = dernier jour (AAAA-MM-JJ), allDay ; les mêmes horaires
// chaque jour, s'il y en a, sont dans dayStart et dayEnd. Un seul jour : date, start et end (heures), ou allDay.
const isDay = (v) => typeof v === 'string' && v.length === 10;
export const lastDay = (e) => (isDay(e.end) && e.end > e.date ? e.end : e.date);
const addDay = (iso, n = 1) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Jours d'un événement, sans les dimanches (sauf s'il n'y a que cela). */
export function daysOf(e) {
  const all = []; for (let d = e.date; d <= lastDay(e) && all.length < 400; d = addDay(d)) all.push(d);
  const open = all.filter((d) => new Date(`${d}T12:00:00Z`).getUTCDay() !== 0);
  return open.length ? open : all;
}
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « du 8 au 12 février », « du 30 janvier au 3 février » ; vide pour un seul jour. */
export function periodText(e) {
  const b = lastDay(e); if (b === e.date) return '';
  const [y1, m1, d1] = e.date.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); const n = (d) => (d === 1 ? '1er' : d);
  return `du ${n(d1)}${m1 !== m2 || y1 !== y2 ? ` ${MOIS[m1 - 1]}` : ''}${y1 !== y2 ? ` ${y1}` : ''} au ${n(d2)} ${MOIS[m2 - 1]}${y1 !== y2 ? ` ${y2}` : ''}`;
}
const h = (t) => t.replace(':', 'h');
/** « 7h30–11h30 » ou « journée ». */
export const hoursText = (e) => { const [a, b] = e.allDay ? [e.dayStart, e.dayEnd] : [e.start, e.end]; return a ? `${h(a)}${b ? `–${h(b)}` : ''}` : 'journée'; };
/**
 * Pour l'affichage jour par jour : une période de deux semaines au plus (examens blancs, voyage…) apparaît chaque jour ;
 * une plus longue, ou des vacances, une seule fois (sous aujourd'hui si elle est commencée).
 */
export function spread(items, today) {
  return items.flatMap((i) => {
    if (!i.allDay || lastDay(i) === i.date) return [i];
    const period = periodText(i); const days = daysOf(i);
    if (/^e-cal-/.test(i.id) || addDay(i.date, 13) < lastDay(i)) return [{ ...i, period, date: i.date < today && today <= lastDay(i) ? today : i.date }];
    return days.map((d) => ({ ...i, id: `${i.id}-${d}`, date: d, period }));
  }).sort((a, b) => `${a.date}${a.start ?? a.dayStart ?? '00:00'}`.localeCompare(`${b.date}${b.start ?? b.dayStart ?? '00:00'}`));
}

/** Formulaire → événement. `old` : l'événement modifié (ses autres informations sont gardées). */
export function draftToEvent(d, old = {}) {
  const { date, end, start, allDay, dayStart, dayEnd, ...rest } = old;
  const several = d.to && d.to > d.from;
  const when = several ? { date: d.from, end: d.to, allDay: true, ...(d.whole ? {} : { dayStart: d.start, dayEnd: d.end }) }
    : d.whole ? { date: d.from, allDay: true } : { date: d.from, start: d.start, end: d.end };
  return { ...rest, title: d.title.trim(), place: d.place.trim(), agenda: d.agenda, staffTime: d.agenda !== 'EQUIPE' && !!d.staffTime, classes: d.classes, ...when };
}
export const eventToDraft = (e) => ({
  title: e.title ?? '', place: e.place ?? '', agenda: agendaOf(e), staffTime: !!e.staffTime, classes: e.classes ?? [],
  from: e.date, to: lastDay(e) === e.date ? '' : lastDay(e), whole: !!e.allDay && !e.dayStart,
  start: (e.allDay ? e.dayStart : e.start) || '07:30', end: e.allDay ? e.dayEnd ?? '11:30' : e.end ?? '',
});
export function draftErrors(d) {
  return [
    ...(!d.title.trim() ? ['Donnez un titre.'] : []), ...(!d.from ? ['Choisissez la date.'] : []),
    ...(d.to && d.from && d.to < d.from ? ['Le dernier jour est avant le premier.'] : []),
    ...(!d.whole && !d.start ? ['Indiquez l\'heure de début, ou cochez « Toute la journée ».'] : []),
    ...(!d.whole && d.start && d.end && d.end <= d.start ? ['L\'heure de fin est avant l\'heure de début.'] : []),
  ];
}

/** Événements envoyés aux familles : sans ceux de l'équipe ; heure réservée au personnel : la date (ou la période) seule. */
export const eventsForFamilies = (events) => events.filter((e) => e.agenda !== 'EQUIPE').map((e) => {
  if (!e.staffTime) return e;
  const { start, end, dayStart, dayEnd, ...x } = e;
  return { ...x, ...(isDay(end) ? { end } : {}), allDay: true };
});

export const isExamClass = (cls) => /^(3e|1re|Terminale)/.test(cls ?? '');
export const agendaOf = (e) => e.agenda ?? (e.staffOnly ? 'EQUIPE' : 'ECOLE');

/** Agendas proposés : l'équipe pour le personnel ; les examens au personnel et aux classes d'examen. */
export function agendasFor({ staff, cls }) {
  return Object.keys(AGENDAS).filter((k) => (k !== 'EQUIPE' || staff) && (k !== 'EXAMENS' || staff || isExamClass(cls)));
}

/** Vacances, fermetures et jours fériés des paramètres, dans le calendrier de l'école. */
export const closuresAsEvents = (calendar = []) => calendar.map((c) => ({
  id: `cal-${c.id}`, agenda: 'ECOLE', date: c.start, end: c.end, allDay: true, classes: [],
  title: c.kind === 'FERIE' ? `Jour férié — ${c.label}` : c.label,
}));

/** Éléments d'agenda pour une classe (ou toutes) : { agenda, date, start?, end?, allDay?, title, place? } */
export function agendaItems({ sessions = [], events = [], homework = [], cls = null, staff = false }) {
  const forCls = (c) => !cls || c === cls;
  const allowed = agendasFor({ staff, cls });
  return [
    ...sessions.filter((s) => forCls(s.cls)).map((s) => ({ id: `c-${s.id}`, agenda: 'COURS', date: s.date, start: s.start, end: s.end, title: `${s.subject} — ${s.cls}${{ ANNULE: ' (annulé)', DEPLACE: ' (déplacé)', AJOUT: ' (cours ajouté)' }[s.status] ?? ''}`, place: s.room, status: s.status })),
    // heure réservée au personnel (conseils de classe…) : élèves et parents ne voient que la date
    ...events.filter((e) => allowed.includes(agendaOf(e)) && (!cls || !e.classes.length || e.classes.includes(cls))).map((e) => { const hide = !staff && e.staffTime; return { id: `e-${e.id}`, ref: e.id, agenda: agendaOf(e), date: e.date, start: hide ? undefined : e.start, end: hide && !isDay(e.end) ? undefined : e.end, allDay: hide || !!e.allDay, ...(e.dayStart && !hide ? { dayStart: e.dayStart, dayEnd: e.dayEnd } : {}), title: e.title, place: e.place }; }),
    ...homework.filter((h) => h.due && h.todo && forCls(h.cls)).map((h) => ({ id: `d-${h.id}`, agenda: 'DEVOIRS', date: h.due, allDay: true, title: `${h.subject} (${h.cls}) : ${h.todo}` })),
  ].sort((a, b) => `${a.date}${a.start ?? '00:00'}`.localeCompare(`${b.date}${b.start ?? '00:00'}`));
}

const esc = (t) => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const dt = (date, time) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
const nextDay = (iso) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** Fichier iCalendar (heure de Madagascar). */
export function toIcs(items, name) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chateaubriand Tamatave//ENT//FR', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Indian/Antananarivo'];
  // période avec horaires : un rendez-vous par jour
  items.flatMap((it) => (it.allDay && it.dayStart ? daysOf(it).map((d) => ({ ...it, id: `${it.id}-${d}`, date: d, allDay: false, start: it.dayStart, end: it.dayEnd })) : [it])).forEach((it) => {
    lines.push('BEGIN:VEVENT', `UID:${it.id}@chateaubriand-tamatave`, 'DTSTAMP:20261013T000000Z');
    if (it.allDay) lines.push(`DTSTART;VALUE=DATE:${it.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${nextDay(it.end && it.end.length === 10 ? it.end : it.date).replace(/-/g, '')}`);
    else lines.push(`DTSTART;TZID=Indian/Antananarivo:${dt(it.date, it.start)}`, `DTEND;TZID=Indian/Antananarivo:${dt(it.date, it.end || it.start)}`);
    lines.push(`SUMMARY:${esc(it.title)}`);
    if (it.place) lines.push(`LOCATION:${esc(it.place)}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Vue d'ensemble (personnel, « Toutes les classes ») : avec 10 à 15 classes, la liste des cours serait
 * illisible. On garde les événements, les devoirs et les cours qui changent (annulés, déplacés, ajoutés) ;
 * les cours ordinaires sont seulement comptés par jour. Le détail apparaît en choisissant une classe.
 */
export function overview(items) {
  const counts = {};
  const kept = items.filter((i) => {
    if (i.agenda !== 'COURS' || i.status) return true;
    counts[i.date] = (counts[i.date] ?? 0) + 1;
    return false;
  });
  return { items: kept, counts };
}
