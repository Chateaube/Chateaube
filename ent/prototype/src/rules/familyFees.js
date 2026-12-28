// Frais montrés aux parents : ce qui est payé (avec la date si elle est connue), en retard, à venir.
/**
 * items : échéances de la caisse (studentDues) ; dates : { clé du frais: 'AAAA-MM-JJ' }.
 * Renvoie { asOf, lines: [{ label, amount, due, status, paidOn }] } ; asOf = dernier paiement enregistré par l'école.
 */
export function familyStatement(items, dates = {}, asOf = null) {
  return {
    asOf,
    lines: items.filter((i) => i.amount > 0 && i.status !== 'EXONERE').map((i) => ({
      label: i.short ? `Scolarité ${i.short.toLowerCase()}` : i.label, amount: i.amount, due: i.due ?? null, status: i.status,
      paidOn: i.status === 'PAYE' ? dates[i.key] ?? null : null,
    })),
  };
}
/** Les trois listes de l'écran du parent ; le retard est revu au jour de lecture. */
export function statementView(st, today) {
  const lines = st?.lines ?? []; const sum = (l) => l.reduce((s, i) => s + i.amount, 0);
  const byDue = (a, b) => String(a.due ?? '').localeCompare(String(b.due ?? ''));
  const paid = lines.filter((l) => l.status === 'PAYE').sort(byDue);
  const open = lines.filter((l) => l.status !== 'PAYE').sort(byDue);
  const late = open.filter((l) => !l.due || l.due < today);
  const next = open.filter((l) => l.due && l.due >= today);
  return { paid, late, next, totals: { paid: sum(paid), late: sum(late), next: sum(next) } };
}
