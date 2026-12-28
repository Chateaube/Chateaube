import React, { useState } from 'react';
import { Button } from './ui.jsx';
import { EXPENSE_CATEGORIES } from '../data/treasury.js';
import { STAFF } from '../data/people.js';
import { composeLabel } from '../rules/labels.js';
import { PAY_CATEGORY } from '../rules/salaryHistory.js';
import { formatAr } from '../rules/finance.js';

const cls = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm';
/** Compléter un libellé (item existant) ou ajouter une paie (item sans id) : quoi, pour qui, pourquoi. */
export default function LabelEdit({ item, isExpense = true, onSave, onClose }) {
  const isNew = !item.id;
  const [d, setD] = useState({ what: item.what ?? item.label ?? '', person: item.person ?? '', reason: item.reason ?? '', category: item.category ?? '', payMonth: item.payMonth || item.date?.slice(0, 7) || '', amount: item.amount ?? '', date: item.date ?? '', method: item.method ?? 'ESPECES' });
  const set = (p) => setD({ ...d, ...p }); const pay = isExpense && PAY_CATEGORY.test(d.category);
  const amount = Number(String(d.amount).replace(/\D/g, ''));
  const ok = d.what.trim() && (!isNew || (amount > 0 && d.date && d.person.trim()));
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4" role="dialog" aria-label={isNew ? 'Ajouter une paie' : 'Modifier le libellé'} onClick={onClose}>
      <div className="mx-auto max-w-lg space-y-3 rounded-2xl bg-white p-4 text-sm" onClick={(e) => e.stopPropagation()}>
        <p className="text-base font-semibold text-navy-900">{isNew ? 'Ajouter une paie' : `Modifier le libellé · ${formatAr(item.amount)}`}</p>
        {!isNew && <p className="text-xs text-slate-600">Texte d'origine (toujours gardé) : {item.originalLabel ?? item.label}</p>}
        <label className="block">Quoi<input value={d.what} onChange={(e) => set({ what: e.target.value })} placeholder="ex. Légalisation CNI, Salaire, Avance" className={cls} /></label>
        <label className="block">Pour qui<input list="ent-personnes" value={d.person} onChange={(e) => set({ person: e.target.value })} placeholder="Nom d'un agent, gardien, portier…" className={cls} />
          <datalist id="ent-personnes">{STAFF.map((s) => <option key={s.id} value={s.name} />)}{['Gardien', 'Portier', 'Agent de ménage', 'Plusieurs personnes'].map((n) => <option key={n} value={n} />)}</datalist></label>
        <label className="block">Pourquoi (motif)<input value={d.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="ex. dossier de l'école, remplacement du 12/12" className={cls} /></label>
        {isExpense && !isNew && <label className="block">Type<select value={d.category} onChange={(e) => set({ category: e.target.value })} className={cls}>{[...new Set([d.category, ...EXPENSE_CATEGORIES])].filter(Boolean).map((c) => <option key={c}>{c}</option>)}</select>
          <span className="text-xs text-slate-600">Dépense personnelle de la Direction : choisissez « Prélèvements de la Direction ».</span></label>}
        {isNew && <div className="grid gap-2 sm:grid-cols-3"><label>Montant (Ar)<input inputMode="numeric" value={d.amount} onChange={(e) => set({ amount: e.target.value })} className={cls} /></label>
          <label>Payé le<input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} className={cls} /></label>
          <label>Mode<select value={d.method} onChange={(e) => set({ method: e.target.value })} className={cls}><option value="ESPECES">Espèces</option><option value="VIREMENT">Virement</option><option value="CHEQUE">Chèque</option></select></label></div>}
        {pay && <label className="block">Mois de paie<input type="month" value={d.payMonth} onChange={(e) => set({ payMonth: e.target.value })} className={cls} /></label>}
        <p className="rounded-xl bg-navy-50 p-2">Libellé : <strong>{composeLabel(d) || '—'}</strong></p>
        <div className="flex gap-2"><Button disabled={!ok} onClick={() => { onSave({ ...d, amount, staffId: STAFF.find((s) => s.name === d.person.trim())?.id ?? null, category: isExpense ? d.category : '', payMonth: pay ? d.payMonth : '' }); onClose(); }}>Enregistrer</Button><Button variant="secondary" onClick={onClose}>Annuler</Button></div>
      </div>
    </div>
  );
}
