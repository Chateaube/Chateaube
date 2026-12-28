import React, { useState } from 'react';
import { Button, Card } from './ui.jsx';
import { formatAr } from '../rules/finance.js';
import { simpleMonth, lastDate, toCheck } from '../rules/simpleCash.js';
import { sinceText } from '../rules/certFees.js';
import { today } from '../clock.js';

const monthLabel = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

// Caisse « En bref » (Direction) : que voulez-vous faire ? puis l'argent entré, sorti, et la différence du mois.
export default function SimpleCash({ tx, labels, cash, go, onImport, onEdit, canEdit = () => false, onRemove }) {
  const months = [...new Set([today().slice(0, 7), ...tx.filter((t) => t.status === 'PAYE' && t.date).map((t) => t.date.slice(0, 7))])].sort().reverse();
  const [month, setMonth] = useState(() => months.find((m) => simpleMonth(tx, m).rows.length) ?? months[0]); // dernier mois avec des opérations
  const [only, setOnly] = useState(''); const [all, setAll] = useState(false);
  const v = simpleMonth(tx, month, labels, cash); const last = lastDate(tx, 'RECETTE'); const lastOut = lastDate(tx, 'DEPENSE');
  const check = toCheck(v.rows);
  const rows = v.rows.filter((r) => !only || r.dir === only); const shown = all ? rows : rows.slice(0, 30);
  const lateDays = last ? Math.round((new Date(today()) - new Date(last)) / 86_400_000) : null;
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
        {onImport && (lateDays == null || lateDays > 7) && (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
            <p>{lateDays == null ? 'Aucun paiement dans l\'ENT.' : `Aucun paiement enregistré depuis ${lateDays} jours.`} Si vous encaissez encore dans EduFinance, déposez son export complet : tout se met à jour d'un coup, sans rien retaper.</p>
            <Button className="mt-2" onClick={onImport}>Mettre à jour avec EduFinance</Button>
          </div>
        )}
      </Card>
      <Card title={month ? 'L\'argent du mois' : 'L\'argent de l\'année'} fold={false}>
        <label className="text-sm">Période <select value={month} onChange={(e) => { setMonth(e.target.value); setAll(false); }} className="ml-1 rounded-lg border border-slate-300 px-2 py-1"><option value="">Toute l'année</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {box('IN', 'Reçu des familles et autres', v.in, 'bg-emerald-50 text-emerald-900')}
          {box('OUT', 'Dépenses de l\'école', v.out, 'bg-red-50 text-red-900')}
          {box('DRAW', 'Prélèvements de la Direction', v.draw, 'bg-amber-50 text-amber-950')}
          <div className="rounded-2xl bg-slate-100 p-4"><span className="block text-sm">Mis à la banque</span><span className="block text-xl font-semibold">{formatAr(v.bank)}</span></div>
        </div>
        <p className="mt-3 rounded-2xl bg-navy-50 p-4 text-sm text-navy-900">Solde {month ? 'du mois' : 'de l\'année'} : <strong className="text-lg">{formatAr(v.left)}</strong><span className="block text-xs">Reçu − dépenses − prélèvements − banque, sans les droits d'examen{month ? '' : ' : à comparer au « Solde » d\'EduFinance'}.</span></p>
        {(v.exam.in > 0 || v.exam.out > 0) && (
          <p className="mt-3 rounded-2xl bg-violet-50 p-4 text-sm text-violet-950">Droits d'examen (argent des centres, à part) : <strong className="text-lg">{formatAr(v.exam.left)}</strong> {v.exam.left < 0 ? 'de plus reversés que reçus' : 'encore à reverser'}<span className="block text-xs">Reçus {formatAr(v.exam.in)} − reversés aux centres {formatAr(v.exam.out)}</span></p>
        )}
        {[[check.typed, 'Saisi directement dans l\'ENT (à retrouver dans EduFinance)'], [check.twins.flat(), 'Lignes identiques : peut-être comptées deux fois', true]].map(([list, title, twin]) => list.length > 0 && (
          <details key={title} className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-navy-700">{title} : {list.length} ligne{list.length > 1 ? 's' : ''}</summary>
            <ul className="mt-2 divide-y divide-slate-100">{list.map((r, i) => <li key={`${r.id}-${i}`} className="flex justify-between gap-3 py-1.5"><span>{r.label}<span className="block text-xs text-slate-500">{sinceText(r.date)}{twin && onRemove && canEdit(r.id) && <button type="button" className="ml-2 font-medium text-red-700 underline" onClick={() => onRemove(r)}>Retirer celle-ci</button>}</span></span><span className="whitespace-nowrap">{r.dir === 'IN' ? '+' : '−'} {formatAr(r.amount)}</span></li>)}</ul>
          </details>
        ))}
        {v.byCategory.length > 0 && (
          <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-navy-700">Dépenses par type</summary>
            <ul className="mt-2 divide-y divide-slate-100">{v.byCategory.map(([c, n]) => <li key={c} className="flex justify-between gap-3 py-1.5"><span>{c}</span><span className="whitespace-nowrap">{formatAr(n)}</span></li>)}</ul>
          </details>
        )}
        {!rows.length ? <p className="mt-4 text-sm text-slate-600">Rien d'enregistré sur cette période.</p> : (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {shown.map((r, i) => (
              <li key={`${r.id}-${i}`} className="flex justify-between gap-3 py-2">
                <span className="min-w-0">{r.label}<span className="block text-xs text-slate-500">{sinceText(r.date)}{r.dir !== 'IN' && canEdit(r.id) && <button type="button" className="ml-2 font-medium text-navy-700 underline" onClick={() => onEdit(r.id)}>Modifier le libellé</button>}</span></span>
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
