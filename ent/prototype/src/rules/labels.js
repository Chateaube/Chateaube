// Libellé comptable complété à la main : « quoi — pour qui — pourquoi ». Le texte d'origine est toujours gardé.
import { pieceOf, sameOperation } from './cashMerge.js';

const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
export const composeLabel = ({ what, person, reason }) => [what, person, reason].map(clean).filter(Boolean).join(' — ');
/** Applique la correction d'un libellé ; ref : le n° de pièce (SOR-…) reste même si on l'enlève du texte. */
export function relabel(x, d, { by = '', at = '' } = {}) {
  const ref = x.ref || pieceOf(x) || '';
  return { ...x, ...(ref ? { ref } : {}), what: clean(d.what), person: clean(d.person), staffId: d.staffId ?? null, reason: clean(d.reason), label: composeLabel(d), originalLabel: x.originalLabel ?? x.label,
    ...(d.category ? { category: d.category } : {}), ...(d.payMonth ? { payMonth: d.payMonth } : {}), editedBy: by, editedAt: at };
}
const KEEP = ['what', 'person', 'staffId', 'reason', 'label', 'originalLabel', 'category', 'payMonth', 'editedBy', 'editedAt'];
/** Nouvel import du même fichier : les libellés corrigés et les lignes annulées dans l'ENT restent comme ils sont. */
export const keepEdits = (fresh, old) => {
  const mine = old.filter((o) => o.editedAt || o.status === 'ANNULE');
  return !mine.length ? fresh : fresh.map((f) => {
    const o = mine.find((x) => sameOperation(x, f)); if (!o) return f;
    return { ...f, ...(o.editedAt ? Object.fromEntries(KEEP.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) : {}), ...(o.status === 'ANNULE' ? { status: 'ANNULE' } : {}) };
  });
};
