// Relevé Excel des absences et retards du 1er trimestre (tickets BVS, cahier de textes, constats de la Direction) :
// totaux par élève pour le bulletin, en demi-journées. On reprend ce que le classeur a calculé (colonnes
// « Compte pour le bulletin » et « Demi-journées », y compris ce que la Direction a tranché à la main) ;
// si une case n'a pas été calculée, on applique les mêmes règles ici.
const clean = (v) => String(v ?? '').trim();
const TICKET = 'Ticket BVS'; const CAHIER = 'Cahier de textes';

/** Date d'une case : nombre Excel ou JJ/MM/AAAA → nombre de jours (pour comparer). */
function day(v) {
  const s = clean(v);
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.floor(Number(s));
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? Math.round((Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) - Date.UTC(1899, 11, 30)) / 864e5) : null;
}
// jour de la semaine d'un nombre Excel : 0 dimanche … 3 mercredi … 6 samedi
const weekday = (n) => (n + 6) % 7;

/** Demi-journées d'une absence : lundi-vendredi, deux par jour, le mercredi une seule (pas d'après-midi). */
export function halfDays(from, to, part) {
  if (from == null) return part === 'Journée' ? 2 : 1; // ticket sans date (illisible ou non rempli) : compté quand même
  if (to == null || to <= from) return part === 'Journée' ? (weekday(from) === 3 ? 1 : 2) : 1;
  let n = 0;
  for (let d = from; d <= to; d += 1) { const w = weekday(d); if (w >= 1 && w <= 5) n += w === 3 ? 1 : 2; }
  return n;
}

/**
 * rows : lignes de l'onglet « Relevé » (readXlsx). Renvoie { totals: { élève: { justified, unjustified, late } }, lines, skipped }.
 * Colonnes : A date · B jusqu'au · C élève · D classe · E type · F demi-journée · G justifiée · H source · … · L compte · M demi-journées.
 */
export function releveTotals(rows) {
  const head = rows.findIndex((r) => clean(r?.[2]) === 'Élève');
  const lines = (head < 0 ? [] : rows.slice(head + 1)).filter((r) => clean(r?.[2]) && clean(r?.[4])).map((r) => {
    const from = day(r[0]); const to = day(r[1]) ?? from;
    // type écrit librement (« retard », « Retard 15 min », « Absence journée ») : on garde le mot de tête
    const t = clean(r[4]); const type = /^retard/i.test(t) ? 'Retard' : /^absen/i.test(t) ? 'Absence' : t;
    return { who: clean(r[2]), type, part: clean(r[5]), source: clean(r[7]) || TICKET, remark: clean(r[9]),
      from, to, count: clean(r[11]), halves: clean(r[12]), notJustified: clean(r[6]) === 'Non' };
  });
  const totals = {};
  let skipped = 0;
  lines.forEach((l) => {
    // compte pour le bulletin : la case du classeur (calculée ou tranchée) ; sinon le ticket fait foi, et une ligne du
    // cahier de textes ne compte que si aucun ticket ne couvre ce jour-là
    // un retard compte toujours (la colonne « Compte pour le bulletin » vaut pour les absences en demi-journées),
    // sauf doublon : ligne du cahier de textes quand un ticket couvre déjà ce retard ce jour-là
    let counts = l.type === 'Retard' ? null : l.count === 'Oui' ? true : l.count === 'Non' ? false : null;
    if (counts === null) {
      counts = l.source !== CAHIER || l.from == null ? l.source !== CAHIER
        : !lines.some((o) => o !== l && o.who === l.who && o.type === l.type && o.source === TICKET && o.from != null && o.from <= l.to && (o.to ?? o.from) >= l.from);
    }
    l.counted = counts;
    if (!counts) { skipped += 1; return; }
    const t = (totals[l.who] ??= { justified: 0, unjustified: 0, late: 0 });
    if (l.type === 'Retard') { t.late += 1; return; }
    if (l.type !== 'Absence') return;
    const n = /^\d+([.,]\d+)?$/.test(l.halves) ? Number(l.halves.replace(',', '.')) : halfDays(l.from, l.to === l.from ? null : l.to, l.part);
    // le ticket BVS est la justification (sauf « Non » écrit dans Justifiée) ; cahier de textes sans ticket et constat : non justifiée
    if (l.source === TICKET && !l.notJustified) t.justified += n; else t.unjustified += n;
  });
  return { totals, lines: lines.length, skipped, details: lines };
}

const isoDay = (iso) => Math.round((Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5);
const ABSENT = /^(abs|abs0|a)$/i;
/** Absences aux évaluations saisies dans les carnets (ABS, ABS0) entre deux dates : [{ student, date }] sans doublon. */
export function evaluationAbsences(carnets = [], { from = '0000', to = '9999' } = {}) {
  const seen = new Set(); const out = [];
  carnets.forEach((c) => Object.entries(c?.value?.evaluations ?? {}).forEach(([sid, evs]) => {
    const g = c.value?.grades?.[sid] ?? {};
    (evs ?? []).filter((e) => !e.fromMockExam && e.date >= from && e.date <= to).forEach((e) => {
      Object.entries(g).forEach(([student, marks]) => {
        if (!ABSENT.test(String(marks?.[e.id] ?? '').trim())) return;
        const k = `${student}|${e.date}`;
        if (!seen.has(k)) { seen.add(k); out.push({ student, date: e.date, ...(e.title ? { title: e.title } : {}) }); }
      });
    });
  }));
  return out;
}
/**
 * Absent à une évaluation, mais aucun ticket ni aucune ligne du relevé ce jour-là : 1 demi-journée non justifiée.
 * lines : details de releveTotals ; resolve : nom du relevé → nom de l'élève dans l'ENT.
 */
export function evaluationGaps(lines, absences, resolve = (n) => n) {
  return absences.filter(({ student, date }) => {
    const d = isoDay(date);
    return !lines.some((l) => l.type === 'Absence' && l.from != null && resolve(l.who) === student && l.from <= d && (l.to ?? l.from) >= d);
  });
}

const isoOf = (n) => (n == null ? '' : new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10));
/**
 * Lignes du relevé pour le dossier de l'élève (celles qui comptent : pas de doublon ticket / cahier de textes).
 * Seules les heures de la remarque sont gardées (jamais son texte) : elles servent à retrouver les cours.
 */
export function releveEntries(details = []) {
  return details.filter((l) => l.counted !== false).map((l) => ({
    who: l.who, date: isoOf(l.from), to: l.to != null && l.to !== l.from ? isoOf(l.to) : '', late: l.type === 'Retard', part: l.part ?? '',
    hours: [...String(l.remark ?? '').matchAll(/(\d{1,2})\s*h\s*(\d{2})?\s*[-–à]\s*(\d{1,2})\s*h\s*(\d{2})?/g)].map((m) => [`${m[1].padStart(2, '0')}:${m[2] ?? '00'}`, `${m[3].padStart(2, '0')}:${m[4] ?? '00'}`]),
    justified: l.source === TICKET && !l.notJustified,
  }));
}
