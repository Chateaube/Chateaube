// Parents prévenus automatiquement, en trois envois par jour : 8 h (après l'appel du matin), 14 h (après l'appel
// de l'après-midi) et 17 h (fin de journée). Chaque envoi reprend seulement ce qui a été saisi avant lui :
// la vie scolaire a le temps de corriger une erreur avant que la famille la voie. Pas de rappel.
export const NOTICE_HOURS = [8, 14, 17];
const at = (d, h) => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x; };

/** Dernier envoi passé (aujourd'hui, sinon 17 h la veille). */
export function lastNotice(now = new Date()) {
  const n = new Date(now);
  for (const h of [...NOTICE_HOURS].reverse()) if (at(n, h) <= n) return at(n, h);
  const y = new Date(n); y.setDate(y.getDate() - 1); return at(y, NOTICE_HOURS.at(-1));
}
/** Prochain envoi (aujourd'hui, sinon 8 h le lendemain). */
export function nextNotice(now = new Date()) {
  const n = new Date(now);
  for (const h of NOTICE_HOURS) if (at(n, h) > n) return at(n, h);
  const t = new Date(n); t.setDate(t.getDate() + 1); return at(t, NOTICE_HOURS[0]);
}
/** Moment de la saisie : heure enregistrée, sinon le jour de l'absence (7 h). */
const enteredAt = (r) => (r.at ? new Date(r.at) : r.date ? new Date(`${r.date}T07:00:00`) : null);

/** Lignes dont les parents doivent être prévenus au dernier envoi passé. */
export function dueNotices(rows, now = new Date()) {
  const last = lastNotice(now);
  return rows.filter((r) => !r.notified && !r.paper && enteredAt(r) && enteredAt(r) < last);
}
/** Applique le dernier envoi : renvoie la liste à jour, ou null si rien à faire. */
export function applyNotices(rows, now = new Date()) {
  const due = new Set(dueNotices(rows, now).map((r) => r.id));
  if (!due.size) return null;
  const when = lastNotice(now).toISOString();
  return rows.map((r) => (due.has(r.id) ? { ...r, notified: true, notifiedAt: when, autoNotified: true } : r));
}
/**
 * Punitions et colles : même rythme. Une saisie (heure « at ») n'apparaît chez l'élève et ses parents qu'au
 * premier envoi qui la suit ; les saisies anciennes, sans heure, restent visibles comme avant.
 */
export const visibleToFamily = (x, now = new Date()) => !x?.at || new Date(x.at) < lastNotice(now);
export const noticeLabel = (d) => `${d.getHours()} h`;
