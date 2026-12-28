// « En bref » : l'argent entré et sorti dans un mois, en mots simples. Mêmes opérations que la Trésorerie
// (dépense payée en espèces comptée une fois ; dépôts en banque ignorés : l'argent ne fait que changer de place).
const DRAWINGS = ['Prélèvements de la Direction', 'Prélèvement Direction', 'Remise à la Direction'];
/** tx : toTransactions(...) ; month : 'AAAA-MM' ou '' (toute l'année) ; labels : { id: texte } ; cash : mouvements de caisse (banque). */
export function simpleMonth(tx, month, labels = {}, cash = []) {
  // droits d'examen : argent des centres, reçu puis reversé ; suivi à part, pas dans le solde de l'école
  const examIds = new Set(cash.filter((m) => m.journal === 'DROITS_EXAMEN').map((m) => `c-${m.id}`));
  const paid = tx.filter((t) => t.status === 'PAYE' && t.date?.startsWith(month));
  const examSum = (type) => paid.filter((t) => examIds.has(t.id) && t.type === type).reduce((s, t) => s + t.amount, 0);
  const exam = { in: examSum('RECETTE'), out: examSum('DEPENSE') };
  const rows = paid.filter((t) => !examIds.has(t.id))
    .map((t) => ({ id: t.id, date: t.date, dir: t.type === 'RECETTE' ? 'IN' : DRAWINGS.includes(t.category) ? 'DRAW' : 'OUT', category: t.category, amount: t.amount, label: labels[t.id] || t.category }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const sum = (dir) => rows.filter((r) => r.dir === dir).reduce((s, r) => s + r.amount, 0);
  // argent mis à la banque (moins celui qui en revient) : ni une recette ni une dépense, mais il quitte la caisse
  const moved = cash.filter((m) => m.date?.startsWith(month) && m.journal !== 'DROITS_EXAMEN');
  const bankSum = (n) => moved.filter((m) => m.nature === n).reduce((s, m) => s + m.amount, 0);
  const bank = bankSum('Dépôt en banque') + bankSum('Paiement reçu par virement') - bankSum('Apport banque');
  const byCategory = Object.entries(rows.filter((r) => r.dir === 'OUT').reduce((o, r) => ({ ...o, [r.category]: (o[r.category] ?? 0) + r.amount }), {})).sort((a, b) => b[1] - a[1]);
  const t = { in: sum('IN'), out: sum('OUT'), draw: sum('DRAW'), bank };
  return { rows, exam: { ...exam, left: exam.in - exam.out }, ...t, result: t.in - t.out, left: t.in - t.out - t.draw - t.bank, byCategory };
}
export const lastDate = (tx, type) => tx.filter((t) => t.type === type && t.status === 'PAYE' && t.date).map((t) => t.date).sort().at(-1) ?? null;

const plain = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\(?(PAY|SOR)-\d+\)?/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
/** À vérifier : lignes saisies dans l'ENT (absentes d'EduFinance) et lignes identiques (même jour, montant et texte). */
export function toCheck(rows) {
  const typed = rows.filter((r) => !/^[cx]-(edu-|rep|tpl-)/.test(r.id));
  const seen = {}; rows.forEach((r) => { const k = `${r.dir}|${r.date}|${r.amount}|${plain(r.label)}`; (seen[k] ??= []).push(r); });
  return { typed, twins: Object.values(seen).filter((l) => l.length > 1) };
}
