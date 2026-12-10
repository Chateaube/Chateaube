import React, { useMemo, useRef, useState } from 'react';
import { Button } from './ui.jsx';
import { askConfirm, tell } from './Dialogs.jsx';
import { readXlsx } from '../xlsxRead.js';
import { releveTotals, evaluationAbsences, evaluationGaps, releveEntries } from '../rules/absenceReleve.js';
import { ONLINE } from '../online/client.js';
import { fetchDocs } from '../online/docs.js';
import { Card } from './ui.jsx';
import { TERMS } from '../rules/terms.js';
import { usePersistent } from '../persist.js';
import { loadProfiles } from '../profilesStore.js';
import { CARRY_KEY, RELEVE_KEY } from '../rules/absenceCarry.js';

// Reprise du 1er trimestre : pour chaque élève, les totaux relevés sur papier avant l'ENT
// (demi-journées justifiées / non justifiées, retards). Ils s'ajoutent à l'ENT sur le bulletin.
const ORDER = ['6e', '5e', '4e', '3e', '2de', '1re Générale', '1re STMG', 'Terminale Générale', 'Terminale STMG'];
const COLS = [['justified', 'Absences justifiées (1/2 j)'], ['unjustified', 'Absences non justifiées (1/2 j)'], ['late', 'Retards']];

export default function AbsenceCarryTab({ readOnly = false }) {
  const [carry, setCarry] = usePersistent(CARRY_KEY, { until: '', students: {} });
  const [releve, setReleve] = usePersistent(RELEVE_KEY, { students: {} });
  const [open, setOpen] = useState(null); // élève dont on affiche le détail du relevé
  const profiles = useMemo(() => loadProfiles(), []);
  const classes = ORDER.filter((c) => profiles.some((p) => p.cls === c));
  const [cls, setCls] = useState(classes[0] ?? '');
  const list = profiles.filter((p) => p.cls === cls).sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr'));
  const set = (name, k, v) => setCarry((prev) => ({ ...prev, students: { ...prev.students, [name]: { ...(prev.students?.[name] ?? {}), [k]: v === '' ? '' : Math.max(0, Math.round(Number(v) || 0)) } } }));
  // relevé Excel (tickets BVS, cahier de textes, constats) : totaux par élève, remplacent ceux des élèves du relevé
  const fileRef = useRef(null);
  const importReleve = async (file) => {
    if (!file) return;
    try {
      const book = await readXlsx(await file.arrayBuffer());
      const sheet = book['Relevé'];
      if (!sheet) { tell('Onglet « Relevé » introuvable : utilisez le classeur « Relevé des absences » sans renommer ses onglets.'); return; }
      const { totals, lines, skipped, details } = releveTotals(sheet);
      // noms rapprochés sans tenir compte des accents, majuscules, espaces doubles ou apostrophes ; sinon nom + premier prénom
      const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
      const keyOf = (p) => `${p.lastName} ${p.firstName}`;
      const byFull = new Map(profiles.map((p) => [fold(keyOf(p)), keyOf(p)]));
      const short = new Map();
      profiles.forEach((p) => { const k = fold(`${p.lastName} ${String(p.firstName ?? '').split(/\s+/)[0]}`); short.set(k, short.has(k) ? null : keyOf(p)); });
      const target = (n) => byFull.get(fold(n)) ?? (() => { const w = fold(n).split(' '); for (let i = w.length - 1; i > 0; i -= 1) { const k = `${w.slice(0, i).join(' ')} ${w[i]}`; if (short.get(k)) return short.get(k); } return null; })();
      const names = Object.keys(totals);
      const unknown = names.filter((n) => !target(n));
      const ok = names.filter((n) => target(n));
      if (!ok.length) { tell(`Aucun élève du relevé n'a été retrouvé dans la liste des élèves.${unknown.length ? ` Exemples : ${unknown.slice(0, 3).join(', ')}.` : ''}`); return; }
      // totaux au nom de l'élève dans l'ENT, puis : absent à une évaluation (ABS dans un carnet) sans ticket ni mention ce
      // jour-là → 1 demi-journée non justifiée
      const merged = {};
      ok.forEach((w) => { const k = target(w); const t = merged[k] ?? { justified: 0, unjustified: 0, late: 0 }; merged[k] = { justified: t.justified + totals[w].justified, unjustified: t.unjustified + totals[w].unjustified, late: t.late + totals[w].late }; });
      let gaps = [];
      if (ONLINE) {
        try {
          const keys = new Set(profiles.map(keyOf));
          gaps = evaluationGaps(details, evaluationAbsences(await fetchDocs('CARNET'), { from: TERMS[0].start, to: TERMS[0].stop }), (n) => target(n)).filter((g) => keys.has(g.student));
        } catch { gaps = []; }
      }
      gaps.forEach((g) => { const t = merged[g.student] ?? { justified: 0, unjustified: 0, late: 0 }; merged[g.student] = { ...t, unjustified: t.unjustified + 1 }; });
      const sum = (k) => Object.values(merged).reduce((n, t) => n + t[k], 0);
      const fr = (iso) => iso.split('-').reverse().join('/');
      if (!(await askConfirm(`${lines} ligne${lines > 1 ? 's' : ''} lue${lines > 1 ? 's' : ''}${skipped ? ` (${skipped} non comptée${skipped > 1 ? 's' : ''} : déjà sur un ticket ou écartée${skipped > 1 ? 's' : ''})` : ''}. ${gaps.length ? `${gaps.length} absence${gaps.length > 1 ? 's' : ''} à une évaluation sans ticket ni mention (non justifiée${gaps.length > 1 ? 's' : ''}) : ${gaps.slice(0, 12).map((g) => `${g.student} le ${fr(g.date)}`).join(', ')}${gaps.length > 12 ? '…' : ''}. ` : ''}Reprendre les totaux de ${Object.keys(merged).length} élève${Object.keys(merged).length > 1 ? 's' : ''} : ${sum('justified')} demi-journée${sum('justified') > 1 ? 's' : ''} justifiée${sum('justified') > 1 ? 's' : ''}, ${sum('unjustified')} non justifiée${sum('unjustified') > 1 ? 's' : ''}, ${sum('late')} retard${sum('late') > 1 ? 's' : ''} ? Leurs chiffres actuels sont remplacés ; les autres élèves ne changent pas.${unknown.length ? ` Introuvable${unknown.length > 1 ? 's' : ''} dans la liste (non repris) : ${unknown.join(', ')}.` : ''}`))) return;
      setCarry((prev) => ({ ...prev, students: { ...prev.students, ...merged } }));
      // détail ligne à ligne pour le dossier de l'élève (et son portail) : relevé + absences aux évaluations non couvertes
      const clsOf = Object.fromEntries(profiles.map((p) => [keyOf(p), p.cls]));
      const detail = {};
      releveEntries(details).forEach(({ who, ...e }) => { const k = target(who); if (k) (detail[k] ??= []).push({ ...e, cls: clsOf[k] }); });
      gaps.forEach((g) => (detail[g.student] ??= []).push({ date: g.date, part: '', hours: [], late: false, justified: false, eval: g.title || true, cls: clsOf[g.student] }));
      setReleve((prev) => ({ ...prev, students: { ...(prev?.students ?? {}), ...detail }, unmatched: unknown, importedAt: new Date().toISOString() }));
      tell(`Relevé repris pour ${ok.length} élève${ok.length > 1 ? 's' : ''} : totaux du bulletin, et chaque absence ou retard dans le dossier de l'élève (avec les cours de ce moment-là).`);
    } catch (e) { tell(`Classeur illisible (${e.message}). Enregistrez-le au format Excel (.xlsx), puis réessayez.`); }
    finally { if (fileRef.current) fileRef.current.value = ''; }
  };
  const filled = (c) => profiles.filter((p) => p.cls === c && Object.values(carry.students?.[`${p.lastName} ${p.firstName}`] ?? {}).some((v) => v !== '' && v != null)).length;
  if (!profiles.length) return <Card title="Reprise du 1er trimestre"><p className="text-sm text-slate-600">La liste des élèves n'est pas encore chargée (Importer et sauvegarder).</p></Card>;
  return (
    <Card title="Reprise du 1er trimestre" subtitle="Totaux du 1er trimestre par élève (tickets de la BVS, cahier de textes) : ils sont repris tels quels sur le bulletin.">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-600">Classe
          <select value={cls} onChange={(e) => setCls(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
            {classes.map((c) => <option key={c} value={c}>{c} ({filled(c)}/{profiles.filter((p) => p.cls === c).length} remplis)</option>)}
          </select>
        </label>
        <p className="text-sm text-slate-700">Relevé arrêté au <strong>{TERMS[0].stopText} après les cours</strong>, en même temps que l'arrêt des notes.</p>
        <p className="text-xs text-slate-500">Une case vide compte 0. Enregistré dès la saisie.</p>
        {!readOnly && <>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>Importer le relevé Excel</Button>
          <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={(e) => importReleve(e.target.files?.[0])} />
        </>}
      </div>
      {(releve?.unmatched ?? []).length > 0 && (
        <div className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">{releve.unmatched.length} nom{releve.unmatched.length > 1 ? 's' : ''} du relevé non retrouvé{releve.unmatched.length > 1 ? 's' : ''} dans la liste des élèves : leurs absences et retards ne sont pas comptés.</p>
          <p className="mt-1">{releve.unmatched.join(' · ')}</p>
          <p className="mt-1 text-xs">Corrigez l'orthographe dans le relevé Excel (nom et prénom comme dans l'ENT), puis réimportez-le.</p>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2 pr-2">Élève</th>{COLS.map(([k, l]) => <th key={k} className="px-2 text-center">{l}</th>)}<th className="px-2 text-center">Relevé</th></tr></thead>
          <tbody>
            {list.map((p) => {
              const name = `${p.lastName} ${p.firstName}`;
              return (
                <React.Fragment key={p.id ?? name}>
                <tr className="border-b border-slate-100">
                  <td className="py-1.5 pr-2 font-medium text-slate-800">{name}</td>
                  {COLS.map(([k, l]) => (
                    <td key={k} className="px-2 text-center">
                      <input inputMode="numeric" disabled={readOnly} aria-label={`${l} — ${name}`} value={carry.students?.[name]?.[k] ?? ''} onChange={(e) => set(name, k, e.target.value)}
                        className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center tabular-nums" />
                    </td>
                  ))}
                  <td className="px-2 text-center">{(releve?.students?.[name] ?? []).length
                    ? <button type="button" onClick={() => setOpen(open === name ? null : name)} className="text-xs font-medium text-navy-700 underline">{(releve.students[name]).length} ligne{releve.students[name].length > 1 ? 's' : ''}</button>
                    : <span className="text-xs text-slate-400">aucune</span>}</td>
                </tr>
                {open === name && (
                  <tr className="bg-slate-50"><td colSpan={COLS.length + 2} className="px-3 py-2">
                    <ul className="space-y-0.5 text-xs text-slate-700">{[...releve.students[name]].sort((a, b) => String(a.date).localeCompare(String(b.date))).map((e, i) => (
                      <li key={i}>{e.date ? e.date.split('-').reverse().join('/') : 'date non notée'}{e.to ? ` au ${e.to.split('-').reverse().join('/')}` : ''} · {e.eval ? `absent(e) à une évaluation${typeof e.eval === 'string' ? ` (${e.eval})` : ''}` : e.late ? 'retard' : 'absence'}{e.part ? ` · ${e.part}` : ''}{e.hours?.length ? ` · ${e.hours.map(([a, b]) => `${a}–${b}`).join(', ')}` : ''} · <span className={e.justified ? 'text-emerald-700' : 'text-red-700'}>{e.justified ? 'justifié' : 'non justifié'}</span></li>
                    ))}</ul>
                  </td></tr>
                )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
