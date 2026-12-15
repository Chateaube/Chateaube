// Tana : reprise des fiches de notes remplies (zip ou fichiers .xlsx) → carnets en ligne et liste des classes.
import React, { useState } from 'react';
import { Button, Card } from './ui.jsx';
import { unzip, readXlsx } from '../xlsxRead.js';
import { buildTanaNotes } from '../rules/tanaNotes.js';
import { fetchDoc, fetchDocs, saveDoc, hasPending, flushAll, docRow } from '../online/docs.js';
import { supabase } from '../online/client.js';
import { carnetKey } from '../gradebookStore.js';
import { currentStudents } from '../importStore.js';

const pick = (wb, mark) => Object.values(wb).find((rows) => rows.some((r) => String(r?.[0] ?? '').trim().startsWith(mark))) ?? [];

async function readFiles(files) {
  const out = [];
  for (const f of files) {
    const buf = await f.arrayBuffer();
    const list = /\.zip$/i.test(f.name)
      ? Object.entries(await unzip(buf, (n) => /\.xlsx$/i.test(n) && !/__MACOSX|\/\.|^\./.test(n))).map(([n, b]) => [n, b])
      : [[f.name, new Uint8Array(buf)]];
    for (const [name, bytes] of list) {
      const wb = await readXlsx(bytes);
      out.push({ fileName: name, notes: pick(wb, 'Code fiche'), app: pick(wb, 'Code appréciations') });
    }
  }
  return out;
}

export default function TanaNotesImport({ onDone, empty = false }) {
  const [state, setState] = useState(null); // { result } | { busy } | { error } | { sent }
  const choose = async (e) => {
    const files = [...(e.target.files ?? [])]; e.target.value = '';
    if (!files.length) return;
    setState({ busy: 'Lecture des fiches…' });
    try {
      const students = currentStudents();
      if (!students.length) throw new Error('aucun élève importé sur cet ordinateur : importez d\'abord le modèle Excel de Tana');
      const [fiches, roster, carnets, corr] = await Promise.all([readFiles(files), fetchDoc('roster'), fetchDocs('CARNET'), fetchDoc('corrections')]);
      const result = buildTanaNotes({ fiches, students, roster: roster?.value ?? null, carnets: Object.fromEntries(carnets.map((c) => [c.owner, c.value])), corrections: corr?.value ?? {} });
      setState({ result });
    } catch (err) { setState({ error: err.message }); }
  };
  const send = async () => {
    const { roster, carnets, corrections } = state.result;
    setState({ busy: 'Envoi en cours…' });
    if (Object.keys(corrections).length) {
      // compétences corrigées : ajoutées aux corrections de la relecture (les autres corrections sont gardées)
      const latest = (await fetchDoc('corrections').catch(() => null))?.value ?? {};
      const { error } = await supabase.from('ent_doc').upsert(docRow('corrections', 'ROSTER', null, { ...latest, ...corrections }));
      if (error) { setState({ error: `compétences corrigées non enregistrées (${error.message})` }); return; }
    }
    saveDoc('roster', 'ROSTER', null, roster, { delay: 0 });
    Object.entries(carnets).forEach(([tid, value]) => saveDoc(carnetKey(tid), 'CARNET', tid, value, { delay: 0 }));
    for (let i = 0; i < 60 && hasPending(); i += 1) { await new Promise((r) => setTimeout(r, 1000)); if (i % 10 === 9) flushAll(); }
    if (hasPending()) { setState({ error: 'une partie n\'est pas encore partie (connexion ?). Elle repartira toute seule ; rouvrez l\'écran dans une minute.' }); return; }
    setState({ sent: true });
    onDone?.();
  };
  const r = state?.result?.report;
  return (
    <Card title="Importer les notes (fiches de Tana)">
      <p className="text-sm text-slate-700">{empty ? 'Aucune note encore en ligne pour Tana. ' : ''}Choisissez le zip des fiches de notes (ou les fichiers .xlsx). Les notes, appréciations et compétences sont ajoutées aux carnets ; ce qui existe déjà n'est jamais remplacé.</p>
      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-navy-700 px-3 py-2 text-sm font-semibold text-white">
        Choisir les fiches
        <input type="file" accept=".zip,.xlsx" multiple className="sr-only" onChange={choose} />
      </label>
      {state?.busy && <p className="mt-3 text-sm text-slate-600">{state.busy}</p>}
      {state?.error && <p className="mt-3 text-sm text-red-800">Impossible : {state.error}.</p>}
      {state?.sent && <p className="mt-3 text-sm text-emerald-800">Notes enregistrées en ligne.</p>}
      {r && (
        <div className="mt-3 space-y-2 text-sm text-slate-800">
          <p>{r.fiches} fiche{r.fiches > 1 ? 's' : ''} lue{r.fiches > 1 ? 's' : ''} : {r.evaluations} devoir{r.evaluations > 1 ? 's' : ''} ajouté{r.evaluations > 1 ? 's' : ''}, {r.grades} note{r.grades > 1 ? 's' : ''}, {r.comments} appréciation{r.comments > 1 ? 's' : ''}, compétences de {r.comps} matière{r.comps > 1 ? 's' : ''}{r.compsFixed ? `, compétences corrigées pour ${r.compsFixed} matière${r.compsFixed > 1 ? 's' : ''} (visibles dans la relecture)` : ''}.{r.kept ? ` ${r.kept} note${r.kept > 1 ? 's' : ''} déjà différente${r.kept > 1 ? 's' : ''} en ligne : gardée${r.kept > 1 ? 's' : ''}.` : ''}</p>
          {r.unknown.length > 0 && <details className="text-amber-900"><summary>{r.unknown.length} élève{r.unknown.length > 1 ? 's' : ''} introuvable{r.unknown.length > 1 ? 's' : ''} dans l'import (ignoré{r.unknown.length > 1 ? 's' : ''})</summary><ul className="ml-4 list-disc">{r.unknown.map((u) => <li key={u}>{u}</li>)}</ul></details>}
          {r.errors.length > 0 && <details className="text-red-800" open><summary>{r.errors.length} problème{r.errors.length > 1 ? 's' : ''}</summary><ul className="ml-4 list-disc">{r.errors.map((u) => <li key={u}>{u}</li>)}</ul></details>}
          {r.fiches > 0 && (r.evaluations || r.grades || r.comments || r.comps || r.compsFixed)
            ? <Button onClick={send}>Enregistrer en ligne</Button>
            : <p className="text-slate-600">Rien de nouveau à enregistrer.</p>}
        </div>
      )}
    </Card>
  );
}
