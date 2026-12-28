// Reprises de caisse successives (modèle Excel, EduFinance) : la même opération n'est jamais comptée deux fois,
// et ce qui n'est pas dans le nouveau fichier est gardé.
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\(?(PAY|SOR)-\d+\)?/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
/** Numéro de pièce EduFinance (PAY-0410, SOR-0235) lu dans la référence, le mode ou le libellé. */
export const pieceOf = (x) => ([x.id, x.ref, x.method, x.label].map((t) => String(t ?? '').toUpperCase().match(/\b(PAY|SOR)-\d+\b/)?.[0]).find(Boolean)) ?? null;
export function sameOperation(a, b) {
  const pa = pieceOf(a); const pb = pieceOf(b);
  if (pa && pb) return pa === pb;
  if (a.id === b.id) return true;
  if (a.date !== b.date || a.amount !== b.amount) return false;
  return a.student && b.student ? a.student === b.student : fold(a.originalLabel ?? a.label) === fold(b.originalLabel ?? b.label);
}
/** Anciennes lignes reprises d'un fichier (rep…, tpl-…) qui ne sont pas dans le nouveau ; le reste est toujours gardé. */
export const withoutRepeated = (old, fresh) => old.filter((o) => !/^(rep|tpl-)/.test(String(o.id)) || !fresh.some((f) => sameOperation(o, f)));
/** Deux lignes du même fichier avec le même reçu, le même élève, le même jour et le même montant : une seule est reprise. */
export function withoutTwins(list) {
  const kept = []; const twins = [];
  list.forEach((m) => { (pieceOf(m) && kept.some((k) => pieceOf(k) === pieceOf(m) && k.student === m.student && k.date === m.date && k.amount === m.amount && fold(k.label) === fold(m.label)) ? twins : kept).push(m); });
  return { kept, twins };
}
/** Même n° de reçu pour deux élèves : identifiants rendus différents, sinon la synchronisation n'en garderait qu'un. */
export function uniqueIds(list) {
  const used = new Set(list.map((m) => String(m.id))); const seen = new Set();
  return list.map((m) => { if (!seen.has(String(m.id))) { seen.add(String(m.id)); return m; } let n = 2; while (used.has(`${m.id}-${n}`)) n += 1; const id = `${m.id}-${n}`; used.add(id); seen.add(id); return { ...m, id }; });
}
