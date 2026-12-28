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
  return a.student && b.student ? a.student === b.student : fold(a.label) === fold(b.label);
}
/** Anciennes lignes reprises d'un fichier (rep…, tpl-…) qui ne sont pas dans le nouveau ; le reste est toujours gardé. */
export const withoutRepeated = (old, fresh) => old.filter((o) => !/^(rep|tpl-)/.test(String(o.id)) || !fresh.some((f) => sameOperation(o, f)));
