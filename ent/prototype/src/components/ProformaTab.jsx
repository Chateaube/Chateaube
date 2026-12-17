import React, { useMemo, useState } from 'react';
import { Button, Card } from './ui.jsx';
import { feesFor, reductionFor } from './CollectPayment.jsx';
import { studentDues } from '../rules/billing.js';
import { formatAr, amountInWords } from '../rules/finance.js';
import { proformaPeriods, proformaLines, nextProformaNumber } from '../rules/proforma.js';
import { classLongName, frDate, schoolYearOf } from '../rules/documents.js';
import { brand, BRANDS } from '../siteBrand.js';
import { activeSite, SITE_CODES } from '../site.js';
import { usePersistent } from '../persist.js';
import { printOnly } from '../print.js';
import { today } from '../clock.js';

// Facture pro forma : pour les familles qui demandent une prise en charge (entreprise, sponsor) à l'année,
// au trimestre ou au mois. Les lignes viennent des échéances de l'élève ; chacune se décoche, et on peut
// ajouter des lignes libres (natation, tee-shirt…). Ce n'est pas un reçu : rien n'est encaissé.
const input = 'rounded-lg border border-slate-200 px-2 py-1 text-sm';

export function ProformaSheet({ number, date, account, periodLabel, attention, lines, total }) {
  const b = brand();
  const others = Object.values(BRANDS).filter((x) => x !== b); // le logo porte déjà l'adresse du site
  const [last, ...first] = String(account.name ?? '').split(' ');
  return (
    <div className="proforma-sheet mx-auto min-h-[297mm] w-full max-w-[210mm] bg-white px-[14mm] py-[12mm] text-[11.5px] leading-snug text-black" style={{ fontFamily: 'Poppins, sans-serif' }}>
      <div className="flex items-start justify-between gap-6">
        <img src={b.logoBw} alt="Lycée Chateaubriand" className="w-[45mm]" />
        <div className="text-right text-[9.5px] leading-tight">
          {others.map((s) => <p key={s.address} className="mb-2">LYCÉE CHATEAUBRIAND — {s.city}<br />{s.address}<br />{s.phone} · {s.mail}</p>)}
        </div>
      </div>
      <h2 className="mt-8 text-center text-[16px] font-bold tracking-wide">FACTURE PRO FORMA N° {number}</h2>
      <p className="text-center">{periodLabel}</p>
      {attention && <p className="mt-5"><strong>À l'attention de :</strong> {attention}</p>}
      <table className="mt-5 w-full border-collapse text-left">
        <thead><tr className="bg-slate-100">{['Nom', 'Prénom(s)', 'Classe'].map((h) => <th key={h} className="border border-slate-400 px-2 py-1">{h}</th>)}</tr></thead>
        <tbody><tr><td className="border border-slate-400 px-2 py-1 font-semibold">{last}</td><td className="border border-slate-400 px-2 py-1">{first.join(' ')}</td><td className="border border-slate-400 px-2 py-1">{classLongName(account.cls)}</td></tr></tbody>
      </table>
      <table className="mt-5 w-full border-collapse">
        <thead><tr className="bg-slate-100"><th className="border border-slate-400 px-2 py-1 text-left">Désignation</th><th className="border border-slate-400 px-2 py-1 text-right">Montant (Ar)</th><th className="border border-slate-400 px-2 py-1 text-right">Quantité</th><th className="border border-slate-400 px-2 py-1 text-right">Total (Ar)</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key}><td className="border border-slate-400 px-2 py-1">{l.label}</td><td className="border border-slate-400 px-2 py-1 text-right">{formatAr(l.unit).replace(' Ar', '')}</td><td className="border border-slate-400 px-2 py-1 text-right">{l.qty}</td><td className="border border-slate-400 px-2 py-1 text-right">{formatAr(l.total).replace(' Ar', '')}</td></tr>
          ))}
          <tr className="font-bold"><td colSpan={3} className="border border-slate-400 px-2 py-1 text-right">TOTAL</td><td className="border border-slate-400 px-2 py-1 text-right">{formatAr(total)}</td></tr>
        </tbody>
      </table>
      <p className="mt-4">Arrêtée la présente facture pro forma à la somme de : <strong>{amountInWords(total)}</strong>.</p>
      <p className="mt-2 text-[10px] text-slate-700">Facture pro forma établie à la demande de la famille. Elle ne vaut ni reçu ni acquit : seuls les reçus de la caisse attestent un paiement.</p>
      <div className="mt-10 flex justify-end"><div className="text-left"><p>Fait le {frDate(date)} à {b.city}</p><p className="mt-2 font-semibold">La Direction</p></div></div>
    </div>
  );
}

export default function ProformaTab({ settings, accounts, actor }) {
  const TODAY = today();
  const [issued, setIssued] = usePersistent('ent-s-proformas', []);
  const [cls, setCls] = useState('');
  const [id, setId] = useState('');
  const [period, setPeriod] = useState('ANNEE');
  const [attention, setAttention] = useState('');
  const [off, setOff] = useState([]);
  const [extra, setExtra] = useState([]);
  const [preview, setPreview] = useState(null);
  const classes = [...new Set(accounts.map((a) => a.cls))];
  const account = accounts.find((a) => a.id === id);
  const periods = proformaPeriods(schoolYearOf(TODAY));
  const periodLabel = periods.find(([k]) => k === period)?.[1] ?? '';
  const items = useMemo(() => (account ? studentDues({ ...account, reduction: reductionFor(account) }, feesFor(account), settings, TODAY) : []), [account, settings]);
  const all = proformaLines(items, period, extra);
  const lines = all.lines.filter((l) => !off.includes(l.key));
  const total = lines.reduce((s, l) => s + l.total, 0);
  const site = SITE_CODES[activeSite()] ?? 'TMV';
  const issue = () => {
    const number = nextProformaNumber(issued, site, Number(TODAY.slice(0, 4)));
    const doc = { number, date: TODAY, account: { id: account.id, name: account.name, cls: account.cls }, periodLabel: `${periodLabel.replace(/^./, (c) => c.toUpperCase())}${/^T/.test(period) ? ` — année scolaire ${schoolYearOf(TODAY)}-${schoolYearOf(TODAY) + 1}` : ''}`, attention: attention.trim(), lines, total, by: actor };
    setIssued((prev) => [...prev, doc]);
    setPreview(doc);
  };
  const setX = (i, k, v) => setExtra((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="space-y-4">
      <Card title="Nouvelle facture pro forma" subtitle="Pour une prise en charge par une entreprise ou un sponsor. Ce n'est pas un reçu.">
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex flex-col gap-1">Classe
            <select aria-label="Classe" className={input} value={cls} onChange={(e) => { setCls(e.target.value); setId(''); setOff([]); }}>
              <option value="">—</option>{classes.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">Élève
            <select aria-label="Élève" className={input} value={id} disabled={!cls} onChange={(e) => { setId(e.target.value); setOff([]); }}>
              <option value="">—</option>{accounts.filter((a) => a.cls === cls).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">Période
            <select aria-label="Période" className={input} value={period} onChange={(e) => { setPeriod(e.target.value); setOff([]); }}>
              {periods.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="flex min-w-[220px] flex-1 flex-col gap-1">À l'attention de (facultatif)
            <input className={input} value={attention} onChange={(e) => setAttention(e.target.value)} placeholder="Nom de l'entreprise" />
          </label>
        </div>
        {account && (
          <div className="mt-4 space-y-2 text-sm">
            {all.lines.length === 0 && <p className="text-slate-500">Aucun frais pour cette période.</p>}
            {all.lines.filter((l) => !l.key.startsWith('extra-')).map((l) => (
              <label key={l.key} className="flex items-center gap-2">
                <input type="checkbox" checked={!off.includes(l.key)} onChange={(e) => setOff((o) => (e.target.checked ? o.filter((k) => k !== l.key) : [...o, l.key]))} />
                <span className="flex-1">{l.label}{l.paid && <span className="ml-2 text-xs text-emerald-700">(déjà payé)</span>}</span>
                <span className="tabular-nums">{formatAr(l.total)}</span>
              </label>
            ))}
            <p className="pt-2 font-medium">Lignes libres (natation, tee-shirt…)</p>
            {extra.map((x, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input className={`${input} min-w-[180px] flex-1`} placeholder="Désignation" value={x.label} onChange={(e) => setX(i, 'label', e.target.value)} />
                <input className={`${input} w-32`} type="number" min="0" placeholder="Montant" value={x.unit} onChange={(e) => setX(i, 'unit', e.target.value)} />
                <input className={`${input} w-20`} type="number" min="1" aria-label="Quantité" value={x.qty} onChange={(e) => setX(i, 'qty', e.target.value)} />
                <button className="text-xs text-red-700" onClick={() => setExtra((l) => l.filter((_, j) => j !== i))}>Retirer</button>
              </div>
            ))}
            <Button variant="secondary" className="!py-1 text-xs" onClick={() => setExtra((l) => [...l, { label: '', unit: '', qty: 1 }])}>+ Ajouter une ligne</Button>
            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="font-semibold">Total : {formatAr(total)}</span>
              <Button disabled={!lines.length} onClick={issue}>Établir la facture</Button>
            </div>
          </div>
        )}
      </Card>
      <Card title="Factures pro forma établies">
        {!issued.length ? <p className="text-sm text-slate-500">Aucune pour l'instant.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {[...issued].reverse().map((d) => (
              <li key={d.number} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-mono text-xs">{d.number}</span>
                <span className="flex-1">{d.account.name} ({d.account.cls}) · {d.periodLabel}{d.attention ? ` · ${d.attention}` : ''}</span>
                <span className="tabular-nums">{formatAr(d.total)}</span>
                <Button variant="secondary" className="!py-1 text-xs" onClick={() => setPreview(d)}>Voir / imprimer</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {preview && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4" role="dialog" aria-label="Facture pro forma" onClick={() => setPreview(null)}>
          <div className="mx-auto max-w-[820px]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex justify-end gap-2 rounded-2xl bg-white p-3">
              <Button onClick={() => printOnly('.proforma-print', 'size: A4 portrait; margin: 0;')}>Imprimer</Button>
              <Button variant="secondary" onClick={() => setPreview(null)}>Fermer</Button>
            </div>
            <div className="proforma-print"><ProformaSheet {...preview} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
