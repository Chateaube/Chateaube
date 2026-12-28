import React, { useState } from 'react';
import { Button, Card } from './ui.jsx';
import { formatAr } from '../rules/finance.js';
import { simpleMonth, lastDate } from '../rules/simpleCash.js';
import { sinceText } from '../rules/certFees.js';
import { today } from '../clock.js';

const monthLabel = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

// Caisse « En bref » (Direction) : que voulez-vous faire ? puis l'argent entré, sorti, et la différence du mois.
export default function SimpleCash({ tx, labels, go }) {
  const months = [...new Set([today().slice(0, 7), ...tx.filter((t) => t.status === 'PAYE' && t.date).map((t) => t.date.slice(0, 7))])].sort().reverse();
  const [month, setMonth] = useState(() => months.find((m) => simpleMonth(tx, m).rows.length) ?? months[0]); // dernier mois avec des opérations
  const [only, setOnly] = useState(''); const [all, setAll] = useState(false);
  const v = simpleMonth(tx, month, labels); const last = lastDate(tx, 'RECETTE'); const lastOut = lastDate(tx, 'DEPENSE');
  const rows = v.rows.filter((r) => !only || r.dir === only); const shown = all ? rows : rows.slice(0, 30);
  const box = (dir, title, n, cls) => (
    <button type="button" aria-pressed={only === dir} onClick={() => setOnly(only === dir ? '' : dir)} className={`rounded-2xl p-4 text-left ${cls} ${only === dir ? 'ring-2 ring-navy-500' : ''}`}>
      <span className="block text-sm">{title}</span><span className="block text-xl font-semibold">{formatAr(n)}</span>
    </button>
  );
  return (
    <div className="space-y-5">
      <Card title="Que voulez-vous faire ?" fold={false}>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => go('collect')}>Une famille paie</Button>
          <Button onClick={() => go('expenses')}>L'école a dépensé</Button>
          <Button variant="secondary" onClick={() => go('dunning')}>Qui n'a pas payé ?</Button>
        </div>
        <p className="mt-3 text-sm">Dernier paiement d'une famille enregistré : <strong>{sinceText(last) || 'aucun'}</strong><br />Dernière dépense enregistrée : <strong>{sinceText(lastOut) || 'aucune'}</strong></p>
      </Card>
      <Card title="L'argent du mois" fold={false}>
        <label className="text-sm">Mois <select value={month} onChange={(e) => { setMonth(e.target.value); setAll(false); }} className="ml-1 rounded-lg border border-slate-300 px-2 py-1">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {box('IN', 'Entré', v.in, 'bg-emerald-50 text-emerald-900')}
          {box('OUT', 'Sorti', v.out, 'bg-red-50 text-red-900')}
          <div className="rounded-2xl bg-slate-100 p-4"><span className="block text-sm">Différence (entré − sorti)</span><span className="block text-xl font-semibold">{formatAr(v.left)}</span></div>
        </div>
        {!rows.length ? <p className="mt-4 text-sm text-slate-600">Rien d'enregistré ce mois-ci.</p> : (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {shown.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0">{r.label}<span className="block text-xs text-slate-500">{sinceText(r.date)}</span></span>
                <span className={`whitespace-nowrap font-medium ${r.dir === 'IN' ? 'text-emerald-800' : 'text-red-800'}`}>{r.dir === 'IN' ? '+' : '−'} {formatAr(r.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        {rows.length > shown.length && <Button variant="secondary" className="mt-3" onClick={() => setAll(true)}>Tout voir ({rows.length})</Button>}
      </Card>
    </div>
  );
}
