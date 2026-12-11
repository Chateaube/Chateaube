// Billets du carnet de vie scolaire (absence, retard) saisis au bureau par le secrétariat, le CPE ou la Direction,
// et retards constatés sur le fait (élève qui se faufile en classe). Partie droite du billet (remplie par l'élève
// ou ses responsables, gardée par l'école) : ce qui est saisi ici ; partie gauche : présentée au professeur.
// Décision du CPE : valable (justifiée), avec réserves (justifiée, mention gardée), abusive (non justifiée).
// Retard de plus de 15 minutes : compté comme une absence (une demi-journée).
export const VERDICTS = [['VALABLE', 'Valable'], ['RESERVES', 'Réserves'], ['ABUSIVE', 'Abusive']];
export const LATE_ABS_MIN = 15;
const wd = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const addDay = (iso) => new Date(Date.parse(`${iso}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

/** Demi-journées d'une absence : matin (avant 12 h), après-midi (après 12 h 30, sauf le mercredi), du lundi au vendredi. */
export function ticketHalves({ from, fromH = '', to = '', toH = '' }) {
  if (!from) return 0;
  const last = to && to >= from ? to : from;
  let n = 0; let d = from;
  for (let i = 0; i < 60 && d <= last; i += 1, d = addDay(d)) {
    const w = wd(d); if (w === 0 || w === 6) continue;
    const startH = d === from ? fromH : ''; const endH = d === last ? toH : '';
    const am = !startH || startH < '12:00';
    const pm = w !== 3 && (!endH || endH > '12:30') && (!startH || startH < '17:00');
    n += (am && (!endH || endH > '07:00') ? 1 : 0) + (pm ? 1 : 0);
  }
  return n;
}

/** Ligne d'absence ou de retard (liste partagée de la vie scolaire) à partir du billet. */
export function ticketRow(t, { by, at }) {
  const verdict = t.verdict || '';
  const justified = verdict === 'VALABLE' || verdict === 'RESERVES';
  const base = { id: `b${Date.now()}`, student: t.student, by, at, source: t.caught ? 'CONSTAT' : 'BILLET', ticket: t.ticket || '',
    reason: t.reason || '', verdict, justified, notified: !t.caught, parentAck: null, ...(verdict === 'RESERVES' ? { reserves: true } : {}) };
  if (t.kind === 'ABSENCE') {
    const halves = Number.isFinite(Number(t.halves)) && t.halves !== '' ? Number(t.halves) : ticketHalves(t);
    const span = t.spanLabel ? t.spanLabel : t.fromH || t.toH ? `${t.fromH ? t.fromH.replace(':', 'h') : '…'}–${t.toH ? t.toH.replace(':', 'h') : '…'}` : 'Journée';
    const slot = t.courses?.length ? `${span} · ${t.courses.join(', ')}` : span;
    return { ...base, kind: 'ABSENCE', date: t.from, to: t.to && t.to !== t.from ? t.to : '', slot, halves, certificate: Boolean(t.certificate), returnAt: t.returnAt || '' };
  }
  const minutes = Number(t.minutes) || 0;
  return { ...base, kind: 'RETARD', date: t.date, slot: `${(t.enterH || '').replace(':', 'h')}${minutes ? ` (+${minutes} min)` : ''}${t.course ? ` · ${t.course}` : ''}`,
    minutes, enterH: t.enterH || '', course: t.course || '', sentTo: t.sentTo || 'CLASSE', overLimit: minutes > LATE_ABS_MIN };
}

/** Erreurs du billet avant d'enregistrer. */
export function ticketErrors(t) {
  const e = [];
  if (!t.student) e.push('Choisissez l\'élève.');
  if (t.kind === 'ABSENCE') { if (!t.from) e.push('Date de début de l\'absence.'); if (t.to && t.to < t.from) e.push('La date de fin est avant le début.'); }
  else if (!t.date) e.push('Date du retard.');
  return e;
}

/** Totaux du bulletin pour un trimestre, à partir des lignes de l'ENT : { justified, unjustified, late } en demi-journées. */
export function countedFor(name, rows = [], { start, stop }) {
  const out = { justified: 0, unjustified: 0, late: 0 };
  rows.filter((r) => r.student === name && r.date >= start && r.date <= stop).forEach((r) => {
    if (r.kind === 'ABSENCE') { const h = Number.isFinite(r.halves) ? r.halves : /journ/i.test(r.slot ?? '') ? 2 : 1; out[r.justified ? 'justified' : 'unjustified'] += h; return; }
    if (r.overLimit) { out[r.justified ? 'justified' : 'unjustified'] += 1; return; }
    out.late += 1;
  });
  return out;
}
