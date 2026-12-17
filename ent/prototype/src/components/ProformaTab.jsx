import React, { useMemo, useState } from 'react';
import { Button, Card } from './ui.jsx';
import { feesFor, reductionFor } from './CollectPayment.jsx';
import { studentDues } from '../rules/billing.js';
import { formatAr, amountInWords } from '../rules/finance.js';
import { proformaPeriods, proformaLines, nextProformaNumber, groupTuition, signerTitle } from '../rules/proforma.js';
import { isEconome } from '../identity.js';
import { classLongName, frDate, schoolYearOf } from '../rules/documents.js';
import { brand } from '../siteBrand.js';
import { activeSite, SITE_CODES } from '../site.js';
import { usePersistent } from '../persist.js';
import { printOnly } from '../print.js';
import { today } from '../clock.js';
import { askConfirm } from './Dialogs.jsx';

// Facture pro forma : pour les familles qui demandent une prise en charge (entreprise, sponsor) à l'année,
// au trimestre ou au mois, pour un ou plusieurs enfants (fratrie). Les lignes viennent des échéances de chaque
// élève ; chacune se décoche, et on peut ajouter des lignes libres (natation, tee-shirt…). Ce n'est pas un reçu.
const input = 'rounded-lg border border-slate-200 px-2 py-1 text-sm';
const cell = 'border border-slate-400 px-2 py-1';
const num = (n) => formatAr(n).replace(' Ar', '');

export function ProformaSheet({ number, date, periodLabel, yearLabel, attention, students, account, lines, total, signer = 'La Direction' }) {
  const b = brand();
  const list = students ?? [{ ...account, lines }]; // factures établies avant la fratrie : un seul élève
  return (
    <div className="proforma-sheet mx-auto min-h-[297mm] w-full max-w-[210mm] bg-white px-[14mm] py-[12mm] text-[11.5px] leading-snug text-black" style={{ fontFamily: 'Poppins, sans-serif' }}>
      <div className="flex items-start justify-between gap-6">
        {/* seul le site qui facture : son adresse est sur le logo */}
        <img src={b.logoBw} alt="Lycée Chateaubriand" className="w-[45mm]" />
      </div>
      <h2 className="mt-8 text-center text-[16px] font-bold tracking-wide">FACTURE PRO FORMA N° {number}</h2>
      {attention && (
        <div className="mt-6 flex justify-end"><div className="flex gap-2"><span className="font-semibold underline">Doit :</span><p className="whitespace-pre-line">{attention}</p></div></div>
      )}
      <p className="mt-6 font-semibold">{yearLabel ? `Frais — année scolaire ${yearLabel}` : ''}{periodLabel ? `${yearLabel ? ' · ' : ''}${periodLabel}` : ''}</p>
      <table className="mt-3 w-full border-collapse">
        <thead><tr className="bg-slate-100"><th className={`${cell} text-left`}>Désignation</th><th className={`${cell} text-right`}>Montant (Ar)</th><th className={`${cell} text-right`}>Quantité</th><th className={`${cell} text-right`}>Total (Ar)</th></tr></thead>
        <tbody>
          {list.map((st) => (
            <React.Fragment key={st.id ?? st.name}>
              <tr><td colSpan={4} className={`${cell} bg-slate-50 font-semibold`}>{st.name} — {classLongName(st.cls)}</td></tr>
              {st.lines.map((l) => (
                <tr key={l.key}><td className={`${cell} pl-5`}>{l.label}</td><td className={`${cell} text-right`}>{num(l.unit)}</td><td className={`${cell} text-right`}>{l.qty}</td><td className={`${cell} text-right`}>{num(l.total)}</td></tr>
              ))}
            </React.Fragment>
          ))}
          <tr className="font-bold"><td colSpan={3} className={`${cell} text-right`}>TOTAL</td><td className={`${cell} text-right`}>{formatAr(total)}</td></tr>
        </tbody>
      </table>
      <p className="mt-4">Arrêtée la présente facture pro forma à la somme de : <strong>{amountInWords(total)}</strong>.</p>
      <p className="mt-2 text-[10px] text-slate-700">Facture pro forma établie à la demande de la famille. Elle ne vaut ni reçu ni acquit : seuls les reçus de la caisse attestent un paiement.</p>
      <div className="mt-10 flex justify-end"><div className="text-left"><p>Fait le {frDate(date)} à {b.city}</p><p className="mt-2 font-semibold">{signer}</p></div></div>
    </div>
  );
}

export default function ProformaTab({ settings, accounts, actor, role }) {
  const TODAY = today();
  const year = schoolYearOf(TODAY);
  const [issued, setIssued] = usePersistent('ent-s-proformas', []);
  const [cls, setCls] = useState('');
  const [ids, setIds] = useState([]); // élèves de la facture (un ou plusieurs enfants de la famille)
  const [period, setPeriod] = useState('ANNEE');
  const [attention, setAttention] = useState('');
  const [grouped, setGrouped] = useState(true);
  const [on, setOn] = useState([]); // lignes cochées : aucune au départ, on coche ce que la famille demande
  const [extra, setExtra] = useState([]); // lignes libres, rattachées au premier élève
  const [preview, setPreview] = useState(null);
  const classes = [...new Set(accounts.map((a) => a.cls))];
  const chosen = ids.map((id) => accounts.find((a) => a.id === id)).filter(Boolean);
  const periods = proformaPeriods(year);
  const periodLabel = (periods.find(([k]) => k === period)?.[1] ?? '').replace(/^./, (c) => c.toUpperCase());
  const dues = useMemo(() => chosen.map((a) => studentDues({ ...a, reduction: reductionFor(a) }, feesFor(a), settings, TODAY)), [ids.join(), settings]);
  // lignes de chaque élève, clés préfixées par l'élève (pour décocher une ligne d'un seul enfant)
  const perStudent = chosen.map((a, i) => {
    const all = proformaLines(dues[i], period, i === 0 ? extra : []).lines.map((l) => ({ ...l, key: `${a.id}:${l.key}` }));
    return { a, all, kept: all.filter((l) => l.key.includes(':extra-') || on.includes(l.key)) };
  });
  const students = perStudent.map(({ a, kept }) => ({ id: a.id, name: a.name, cls: a.cls, lines: grouped ? groupTuition(kept) : kept })).filter((s) => s.lines.length);
  const total = students.reduce((s, st) => s + st.lines.reduce((t, l) => t + l.total, 0), 0);
  const site = SITE_CODES[activeSite()] ?? 'TMV';
  const addStudent = (id) => { if (id && !ids.includes(id)) setIds((l) => [...l, id]); };
  const issue = () => {
    const number = nextProformaNumber(issued, site, Number(TODAY.slice(0, 4)));
    const doc = { number, date: TODAY, yearLabel: `${year}-${year + 1}`, periodLabel: period === 'ANNEE' ? '' : periodLabel, attention: attention.trim(), students, total, by: actor };
    setIssued((prev) => [...prev, doc]);
    setPreview(doc);
  };
  // une facture jamais imprimée (seulement regardée) peut être supprimée ; une facture imprimée reste, pour la suite des numéros
  const remove = async (d) => { if (await askConfirm(`Supprimer la facture pro forma ${d.number} ? Elle n'a jamais été imprimée.`)) setIssued((l) => l.filter((x) => x.number !== d.number || x.printedAt)); };
  const setX = (i, k, v) => setExtra((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const nameOf = (d) => (d.students ?? [d.account]).map((s) => `${s.name} (${s.cls})`).join(', ');
  return (
    <div className="space-y-4">
      <Card title="Nouvelle facture pro forma" subtitle="Pour une prise en charge par une entreprise ou un sponsor. Un ou plusieurs enfants. Ce n'est pas un reçu.">
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex flex-col gap-1">Classe
            <select aria-label="Classe" className={input} value={cls} onChange={(e) => setCls(e.target.value)}>
              <option value="">—</option>{classes.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">{ids.length ? 'Ajouter un frère ou une sœur' : 'Élève'}
            <select aria-label="Élève" className={input} value="" disabled={!cls} onChange={(e) => addStudent(e.target.value)}>
              <option value="">—</option>{accounts.filter((a) => a.cls === cls && !ids.includes(a.id)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">Période
            <select aria-label="Période" className={input} value={period} onChange={(e) => { setPeriod(e.target.value); setOn([]); }}>
              {periods.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="flex min-w-[240px] flex-1 flex-col gap-1">Doit (facultatif) : personne et entreprise
            <textarea aria-label="Doit" rows={2} className={input} value={attention} onChange={(e) => setAttention(e.target.value)} placeholder={'Nom du parent\nEntreprise — ville'} />
          </label>
        </div>
        {chosen.length > 0 && (
          <div className="mt-4 space-y-3 text-sm">
            <label className="flex items-center gap-2 text-slate-700"><input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />Mois de scolarité regroupés sur une ligne</label>
            {perStudent.map(({ a, all }) => (
              <div key={a.id} className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-semibold">{a.name} ({a.cls})</span>
                  <span className="flex gap-3">
                    {all.some((l) => !l.key.includes(':extra-')) && (all.every((l) => l.key.includes(':extra-') || on.includes(l.key))
                      ? <button type="button" className="text-xs text-navy-700" onClick={() => setOn((o) => o.filter((k) => !k.startsWith(`${a.id}:`)))}>Tout décocher</button>
                      : <button type="button" className="text-xs text-navy-700" onClick={() => setOn((o) => [...new Set([...o, ...all.filter((l) => !l.key.includes(':extra-')).map((l) => l.key)])])}>Tout cocher</button>)}
                    <button type="button" className="text-xs text-red-700" onClick={() => setIds((l) => l.filter((x) => x !== a.id))}>Retirer</button>
                  </span>
                </div>
                {all.length === 0 && <p className="text-slate-500">Aucun frais pour cette période.</p>}
                {all.filter((l) => !l.key.includes(':extra-')).map((l) => (
                  <label key={l.key} className="flex items-center gap-2">
                    <input type="checkbox" checked={on.includes(l.key)} onChange={(e) => setOn((o) => (e.target.checked ? [...o, l.key] : o.filter((k) => k !== l.key)))} />
                    <span className="flex-1">{l.label}{l.paid && <span className="ml-2 text-xs text-emerald-700">(déjà payé)</span>}</span>
                    <span className="tabular-nums">{formatAr(l.total)}</span>
                  </label>
                ))}
              </div>
            ))}
            <p className="font-medium">Lignes libres (natation, tee-shirt…){chosen.length > 1 ? `, ajoutées sous ${chosen[0].name}` : ''}</p>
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
              <Button disabled={!students.length} onClick={issue}>Établir la facture</Button>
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
                <span className="flex-1">{nameOf(d)}{d.periodLabel ? ` · ${d.periodLabel}` : ''}{d.attention ? ` · ${d.attention.split('\n')[0]}` : ''}</span>
                <span className="tabular-nums">{formatAr(d.total)}</span>
                <Button variant="secondary" className="!py-1 text-xs" onClick={() => setPreview(d)}>Voir / imprimer</Button>
                {d.printedAt ? <span className="text-xs text-slate-500">imprimée le {frDate(d.printedAt.slice(0, 10))}</span>
                  : <button type="button" className="text-xs text-red-700" onClick={() => remove(d)}>Supprimer</button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {preview && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4" role="dialog" aria-label="Facture pro forma" onClick={() => setPreview(null)}>
          <div className="mx-auto max-w-[820px]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex justify-end gap-2 rounded-2xl bg-white p-3">
              <Button onClick={() => { const at = new Date().toISOString(); setIssued((l) => l.map((x) => (x.number === preview.number && !x.printedAt ? { ...x, printedAt: at } : x))); printOnly('.proforma-print', 'size: A4 portrait; margin: 0;'); }}>Imprimer</Button>
              <Button variant="secondary" onClick={() => setPreview(null)}>Fermer</Button>
            </div>
            <div className="proforma-print"><ProformaSheet {...preview} signer={signerTitle(role, isEconome())} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
