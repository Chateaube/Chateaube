// « En bref » : l'argent entré et sorti dans un mois, en mots simples. Mêmes opérations que la Trésorerie
// (dépense payée en espèces comptée une fois ; dépôts en banque ignorés : l'argent ne fait que changer de place).
/** tx : toTransactions(...) ; labels : { id de l'opération: texte }. */
export function simpleMonth(tx, month, labels = {}) {
  const rows = tx.filter((t) => t.status === 'PAYE' && t.date?.startsWith(month))
    .map((t) => ({ id: t.id, date: t.date, dir: t.type === 'RECETTE' ? 'IN' : 'OUT', amount: t.amount, label: labels[t.id] || t.category }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const sum = (dir) => rows.filter((r) => r.dir === dir).reduce((s, r) => s + r.amount, 0);
  return { rows, in: sum('IN'), out: sum('OUT'), left: sum('IN') - sum('OUT') };
}
export const lastDate = (tx, type) => tx.filter((t) => t.type === type && t.status === 'PAYE' && t.date).map((t) => t.date).sort().at(-1) ?? null;
