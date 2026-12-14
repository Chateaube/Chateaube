import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, StudentSelect } from './ui.jsx';
import { fetchRoster } from '../online/roster.js';
import { fetchDocs, saveDoc } from '../online/docs.js';
import { councilKey, councilSummaryKey, rosterClasses, nameOf } from '../rules/onlineCouncil.js';
import { fmtAvg } from '../rules/grading.js';
import { GA_STATUS, saveText, submit } from '../rules/generalAppreciation.js';
import { autoFix } from '../rules/appreciation.js';
import { TERM } from '../data/grades.js';

// CPE : saisie de l'appréciation générale du conseil de classe, avec la Direction et le secrétariat.
// Elle voit la moyenne générale et la moyenne de vie de classe de chaque élève (résumé envoyé par l'appareil de la
// Direction), pas les autres notes ni la décision du conseil.
// La CPE tape et envoie ; seule la Direction valide (et le serveur refuse qu'elle valide, mise à jour 200).
export default function CpeAppreciations({ role = 'VIE_SCOLAIRE' }) {
  const [data, setData] = useState(null); const [err, setErr] = useState('');
  const [cls, setCls] = useState(''); const [current, setCurrent] = useState(''); const [msg, setMsg] = useState('');
  const load = () => {
    setErr('');
    Promise.all([fetchRoster(), fetchDocs('CONSEIL')]).then(([roster, docs]) => {
      const r = roster?.value ?? null;
      setData({ roster: r, ga: Object.fromEntries(docs.map((d) => [d.key, d.value])) });
      setCls((c) => c || rosterClasses(r)[0] || '');
    }, (e) => setErr(e.message));
  };
  useEffect(load, []);
  if (err) return <Card title="Appréciations générales"><p className="text-sm text-red-800">Lecture impossible ({err}). Si le message parle de droits, la Direction doit installer la mise à jour 200 du serveur.</p><Button className="mt-3" onClick={load}>Réessayer</Button></Card>;
  if (!data) return <Card title="Appréciations générales"><p className="text-sm text-slate-600">Chargement…</p></Card>;
  if (!data.roster) return <Card title="Appréciations générales"><p className="text-sm text-slate-700">Les classes n'ont pas encore été envoyées par la Direction.</p></Card>;
  const students = (data.roster.students ?? []).filter((s) => s.cls === cls).map(nameOf).sort((a, b) => a.localeCompare(b, 'fr'));
  const name = students.includes(current) ? current : students[0];
  const entry = name ? data.ga[councilKey(cls, name)] ?? {} : {};
  const text = entry.text ?? '';
  const summary = data.ga[councilSummaryKey(cls)];
  const avg = name ? summary?.rows?.find((r) => r.name === name) : null;
  const put = (next) => {
    try {
      setMsg('');
      const key = councilKey(cls, name);
      setData((d) => ({ ...d, ga: { ...d.ga, [key]: next } }));
      saveDoc(key, 'CONSEIL', null, { ...next, cls, student: name });
    } catch (e) { setMsg(e.message); }
  };
  const status = (n) => data.ga[councilKey(cls, n)]?.status;
  const done = students.filter((n) => ['A_VALIDER', 'VALIDEE'].includes(status(n))).length;
  const i = students.indexOf(name);
  return (
    <Card title={`Appréciations générales — ${TERM.label}`} subtitle={`Saisie avec la Direction et le secrétariat · la Direction valide · ${done} / ${students.length} envoyées ou validées`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">Classe
          <select value={cls} onChange={(e) => { setCls(e.target.value); setCurrent(''); }} className="mt-1 block rounded-md border border-slate-300 px-2 py-1.5 text-sm">
            {rosterClasses(data.roster).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {students.length > 0 && <div className="min-w-[240px] flex-1"><StudentSelect students={students} value={name} onChange={setCurrent} suffix={(n) => (status(n) ? `  · ${GA_STATUS[status(n)][1]}` : '')} /></div>}
      </div>
      {name && (<>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="rounded-lg bg-slate-50 px-3 py-1.5">Moyenne générale <strong className="text-navy-900">{avg ? fmtAvg(avg.general) : '—'}</strong></span>
          <span className="rounded-lg bg-slate-50 px-3 py-1.5">Vie de classe <strong className="text-navy-900">{avg ? fmtAvg(avg.vdc) : '—'}</strong></span>
          {!summary && <span className="self-center text-xs text-slate-500">moyennes envoyées dès que la Direction ouvre l'ENT</span>}
        </div>
        {entry.status && <p className="mt-3 text-xs">État : <Badge tone={GA_STATUS[entry.status][0]}>{GA_STATUS[entry.status][1]}</Badge>{entry.note && <span className="ml-2 text-red-700">Remarque de la Direction : {entry.note}</span>}</p>}
        <textarea spellCheck lang="fr" rows={4} value={text} onChange={(e) => put(saveText(entry, e.target.value, role))}
          aria-label={`Appréciation générale de ${name}`} placeholder="Appréciation générale du conseil de classe…" className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        {msg && <p className="mt-1 text-sm text-red-700">{msg}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!text.trim() || autoFix(text) === text.trim()} onClick={() => put(saveText(entry, autoFix(text), role))}>Corriger la forme</Button>
          <Button disabled={!text.trim() || entry.status === 'A_VALIDER' || entry.status === 'VALIDEE'} onClick={() => put(submit(entry, role))}>{entry.status === 'A_VALIDER' ? 'Envoyée à la Direction' : entry.status === 'VALIDEE' ? 'Validée par la Direction' : 'Envoyer à la Direction'}</Button>
          <Button variant="ghost" className="ml-auto" disabled={i <= 0} onClick={() => setCurrent(students[i - 1])}>← Précédent</Button>
          <Button variant="ghost" disabled={i === students.length - 1} onClick={() => setCurrent(students[i + 1])}>Suivant →</Button>
        </div>
      </>)}
    </Card>
  );
}
