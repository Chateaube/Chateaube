import React, { useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import { STAFF } from '../data/people.js';
import { formatAr } from '../rules/finance.js';
import { salaryEntries, salaryTable } from '../rules/salaryHistory.js';

const fmt = (iso) => iso.split('-').reverse().join('/');
const short = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });

/** Paies versées depuis la rentrée, par personne et par mois ; chaque ligne se relie à un agent ou à une autre personne. */
export default function SalaryHistory({ expenses, movements, payments, onEdit, onConfirm, onAdd }) {
  const t = salaryTable(salaryEntries({ expenses, movements, payments, staff: STAFF }));
  const [open, setOpen] = useState('');
  const line = (e) => (
    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <span className="min-w-0">{e.label}<span className="block text-xs text-slate-600">{fmt(e.date)} · paie de {short(e.month)}{e.guessed ? ` · ${e.person} : à confirmer` : ''}</span></span>
      <span className="flex items-center gap-2 whitespace-nowrap font-medium">{formatAr(e.amount)}
        {e.guessed && <Button className="!py-1 text-xs" onClick={() => onConfirm(e)}>C'est bien</Button>}
        {e.editable && <Button variant="secondary" className="!py-1 text-xs" onClick={() => onEdit(e.id)}>{e.person ? 'Modifier' : 'Relier'}</Button>}</span>
    </li>
  );
  return (
    <Card title="Paies versées depuis la rentrée" subtitle={`Salaires et avances déjà payés : ${formatAr(t.total)}`} action={<Button onClick={onAdd}>＋ Ajouter une paie</Button>}>
      {t.loose.length > 0 && (
        <details open className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950"><summary className="cursor-pointer font-semibold">{t.loose.length} paie{t.loose.length > 1 ? 's' : ''} à relier à une personne</summary>
          <ul className="mt-1 max-h-96 divide-y divide-amber-200 overflow-y-auto">{t.loose.map(line)}</ul></details>
      )}
      {!t.people.length ? <p className="text-sm text-slate-600">{t.loose.length ? 'Reliez les paies ci-dessus : le tableau par personne se remplit.' : 'Aucune paie enregistrée.'}</p> : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead><tr className="border-y border-slate-100 bg-slate-50 text-xs text-slate-600"><th className="px-4 py-2 text-left font-medium">Personne</th>{t.months.map((m) => <th key={m} className="px-2 text-right font-medium">{short(m)}</th>)}<th className="px-4 text-right font-medium">Total</th></tr></thead>
            <tbody>{t.people.map((p) => (
              <React.Fragment key={p.person}>
                <tr className="border-b border-slate-100">
                  <td className="px-4 py-2"><button type="button" aria-expanded={open === p.person} onClick={() => setOpen(open === p.person ? '' : p.person)} className="text-left font-medium text-navy-700 underline">{p.person}</button>{p.entries.some((e) => e.guessed) && <span className="ml-2"><Badge tone="amber">à confirmer</Badge></span>}</td>
                  {t.months.map((m) => <td key={m} className="px-2 text-right tabular-nums">{p.byMonth[m] ? formatAr(p.byMonth[m]) : '—'}</td>)}
                  <td className="px-4 text-right font-semibold tabular-nums">{formatAr(p.total)}</td>
                </tr>
                {open === p.person && <tr><td colSpan={t.months.length + 2} className="bg-slate-50 px-4 py-2"><ul className="divide-y divide-slate-200">{p.entries.map(line)}</ul></td></tr>}
              </React.Fragment>
            ))}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
