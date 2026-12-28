// « En bref » : l'argent entré et sorti dans un mois, en mots simples. Mêmes opérations que la Trésorerie
// (dépense payée en espèces comptée une fois ; dépôts en banque ignorés : l'argent ne fait que changer de place).
const DRAWINGS = ['Prélèvements de la Direction', 'Prélèvement Direction', 'Remise à la Direction'];
/** tx : toTransactions(...) ; month : 'AAAA-MM' ou '' (toute l'année) ; labels : { id: texte } ; cash : mouvements de caisse (banque). */
export function simpleMonth(tx, month, labels = {}, cash = []) {
  const rows = tx.filter((t) => t.status === 'PAYE' && t.date?.startsWith(month))
    .map((t) => ({ id: t.id, date: t.date, dir: t.type === 'RECETTE' ? 'IN' : DRAWINGS.includes(t.category) ? 'DRAW' : 'OUT', category: t.category, amount: t.amount, label: labels[t.id] || t.category }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const sum = (dir) => rows.filter((r) => r.dir === dir).reduce((s, r) => s + r.amount, 0);
  // argent mis à la banque (moins celui qui en revient) : ni une recette ni une dépense, mais il quitte la caisse
  const moved = cash.filter((m) => m.date?.startsWith(month));
  const bankSum = (n) => moved.filter((m) => m.nature === n).reduce((s, m) => s + m.amount, 0);
  const bank = bankSum('Dépôt en banque') + bankSum('Paiement reçu par virement') - bankSum('Apport banque');
  const byCategory = Object.entries(rows.filter((r) => r.dir === 'OUT').reduce((o, r) => ({ ...o, [r.category]: (o[r.category] ?? 0) + r.amount }), {})).sort((a, b) => b[1] - a[1]);
  const t = { in: sum('IN'), out: sum('OUT'), draw: sum('DRAW'), bank };
  return { rows, ...t, result: t.in - t.out, left: t.in - t.out - t.draw - t.bank, byCategory };
}
export const lastDate = (tx, type) => tx.filter((t) => t.type === type && t.status === 'PAYE' && t.date).map((t) => t.date).sort().at(-1) ?? null;
