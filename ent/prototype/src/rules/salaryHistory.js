// Paies versées depuis la rentrée : dépenses « Salaires et avances » (EduFinance, Excel ou ENT), salaires payés dans l'ENT,
// rangées par personne et par mois. La personne est proposée d'après le libellé et reste « à confirmer ».
const words = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const JOBS = [[/\bPORTIER/, 'Portier'], [/\bGARDIEN/, 'Gardien'], [/\bMENAGE/, 'Agent de ménage'], [/\bCHAUFFEUR/, 'Chauffeur'], [/\bJARDINIER/, 'Jardinier']];
const TOO_COMMON = new Set(['JEAN', 'MARIE', 'MME', 'MLLE', 'SALAIRE', 'AVANCE', 'PROF', 'PROFESSEUR', 'MAITRE']);
export const PAY_CATEGORY = /^Salaires/;

/** Un seul agent nommé dans le libellé → lui ; sinon un métier (portier, gardien…) ; sinon null. */
export function guessPerson(label, staff) {
  const has = new Set(words(label));
  const hits = staff.map((s) => [s, words(s.name).filter((w) => w.length > 2 && !TOO_COMMON.has(w) && has.has(w)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  if (hits.length === 1 || (hits.length > 1 && hits[0][1] > hits[1][1])) return { staffId: hits[0][0].id, person: hits[0][0].name };
  if (hits.length) return null; // plusieurs agents possibles : jamais deviné
  const job = JOBS.find(([re]) => re.test(words(label).join(' ')));
  return job ? { staffId: null, person: job[1] } : null;
}

// « Salaire Mme X du 30/09 » et « Salaire Mme X octobre » : même libellé, sans les dates ni les mois
const MONTHS = new Set(['JANVIER', 'FEVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOUT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DECEMBRE', 'DU', 'DE', 'MOIS', 'D']);
const stem = (t) => words(String(t ?? '').replace(/\(?SOR-\d+\)?/g, '')).filter((w) => !/^\d+$/.test(w) && !MONTHS.has(w)).join(' ');

export function salaryEntries({ expenses = [], movements = [], payments = [], staff = [] }) {
  const nameOf = (id) => staff.find((s) => s.id === id)?.name;
  // une paie déjà reliée sert de modèle aux autres du même libellé (si elles désignent toutes la même personne)
  const known = new Map();
  expenses.filter((x) => x.person).forEach((x) => { const k = stem(x.originalLabel ?? x.label); if (k.split(' ').length < 2) return; known.set(k, known.has(k) && known.get(k)?.person !== x.person ? null : { person: x.person, staffId: x.staffId ?? null }); });
  return [
    ...expenses.filter((x) => x.status === 'PAYE' && x.date && PAY_CATEGORY.test(x.category ?? '')).map((x) => {
      const g = x.person ? null : known.get(stem(x.originalLabel ?? x.label)) ?? guessPerson(x.label, staff);
      return { id: x.id, date: x.date, month: x.payMonth || x.date.slice(0, 7), label: x.label, amount: x.amount, staffId: x.staffId ?? g?.staffId ?? null, person: x.person || g?.person || '', guessed: Boolean(g), editable: true };
    }),
    // salaires payés dans l'ENT : en espèces (sortie de caisse), par virement (historique des paiements)
    ...movements.filter((m) => m.dir === 'OUT' && m.nature === 'Salaires' && !m.expenseId).map((m) => ({ id: m.id, date: m.date, month: m.date.slice(0, 7), label: m.label, amount: m.amount, staffId: null, person: m.label.split(' — ')[1] ?? '', guessed: false, editable: false })),
    ...payments.filter((p) => p.method === 'VIREMENT').map((p) => ({ id: `v-${p.staffId}-${p.month}`, date: `${p.month}-28`, month: p.month, label: `Salaire — ${p.ref ?? 'virement'}`, amount: p.amount, staffId: p.staffId, person: nameOf(p.staffId) ?? '', guessed: false, editable: false })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** { months, people: [{ person, total, byMonth, entries }], loose: lignes sans personne, total }. */
export function salaryTable(entries) {
  const months = [...new Set(entries.map((e) => e.month))].sort(); const map = new Map();
  entries.filter((e) => e.person).forEach((e) => {
    const k = words(e.person).join(' '); const p = map.get(k) ?? { person: e.person, total: 0, byMonth: {}, entries: [] };
    p.total += e.amount; p.byMonth[e.month] = (p.byMonth[e.month] ?? 0) + e.amount; p.entries.push(e); map.set(k, p);
  });
  return { months, people: [...map.values()].sort((a, b) => a.person.localeCompare(b.person, 'fr')), loose: entries.filter((e) => !e.person), total: entries.reduce((s, e) => s + e.amount, 0) };
}
