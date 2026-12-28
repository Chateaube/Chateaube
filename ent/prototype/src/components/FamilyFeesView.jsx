import React from 'react';
import { statementView } from '../rules/familyFees.js';
import { formatAr } from '../rules/finance.js';
import { sinceText } from '../rules/certFees.js';
import { today } from '../clock.js';

// Portail parents : paiements faits, reste dû, prochaines échéances (lecture seule).
export default function FamilyFeesView({ statement }) {
  const v = statementView(statement, today());
  const block = (title, list, total, tone, when) => list.length > 0 && (
    <section className="rounded-2xl bg-white p-4 shadow-soft">
      <h2 className={`flex justify-between font-display text-base font-semibold ${tone}`}><span>{title}</span><span>{formatAr(total)}</span></h2>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {list.map((l, i) => (
          <li key={i} className="flex justify-between gap-3 py-2"><span>{l.label}<span className="block text-xs text-slate-500">{when(l)}</span></span><span className="whitespace-nowrap">{formatAr(l.amount)}</span></li>
        ))}
      </ul>
    </section>
  );
  const dueText = (p) => (l) => (l.due ? `${p} ${sinceText(l.due)}` : '');
  return (
    <div className="space-y-3">
      {block('À régulariser', v.late, v.totals.late, 'text-red-800', dueText('depuis le'))}
      {!v.late.length && <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">Vous êtes à jour.</p>}
      {block('À venir', v.next, v.totals.next, 'text-navy-900', dueText('pour le'))}
      {block('Déjà payé', v.paid, v.totals.paid, 'text-emerald-800', (l) => (l.paidOn ? `payé le ${sinceText(l.paidOn)}` : 'payé'))}
      <p className="px-1 text-xs text-slate-500">Paiements enregistrés par l'école jusqu'au {sinceText(statement.asOf)}. Un paiement manque ? Présentez votre reçu au secrétariat.</p>
    </div>
  );
}
