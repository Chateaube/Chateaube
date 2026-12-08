import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card } from './ui.jsx';
import { supabase } from '../online/client.js';
import { fetchDocs } from '../online/docs.js';
import { fetchRoster } from '../online/roster.js';
import { carnetForTerm, bulletinTermAt } from '../rules/terms.js';
import { buildClassNotes, sameStudent, studentName } from '../rules/studentNotes.js';
import { labelsFor } from '../engagementsStore.js';
import { askConfirm } from './Dialogs.jsx';
import OnlineStudentPortal from './OnlineStudentPortal.jsx';
import { setSheetOwner } from './OrientationSheet.jsx';

// Portail des élèves (Direction) : aperçu du profil d'un élève, et ouverture des notes.
// « Publier » copie dans la fiche de chaque élève (eleve:<compte>, lue par lui seul et le personnel) ses notes du
// trimestre telles qu'elles sont à cet instant ; une nouvelle publication les remplace. « Retirer » les cache.
const when = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export default function StudentNotesPublish({ students, classes, settings }) {
  const term = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const [src, setSrc] = useState(null); // { carnets, roster, docs }
  const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const [cls, setCls] = useState(classes[0] ?? '');
  const [who, setWho] = useState('');
  const [onlyValidated, setOnlyValidated] = useState(true); // par défaut : seulement les matières dont le professeur a validé les notes
  const load = () => Promise.all([fetchDocs('CARNET'), fetchRoster(), fetchDocs('ELEVE'), fetchDocs('ORIENTATION').catch(() => [])])
    .then(([carnets, roster, docs, orient]) => (orient.forEach((d) => d.value?.student && setSheetOwner(d.value.student, d.owner, d.value.sheet)), setSrc({ carnets: Object.fromEntries(carnets.map((c) => [c.owner, carnetForTerm(c.value, term.id)])), roster: roster?.value ?? null, docs })))
    .catch((e) => setErr(`Lecture impossible (${e.message}).`));
  useEffect(() => { load(); }, []);

  const notesOf = useMemo(() => {
    const cache = {};
    return (c) => (cache[c] ??= src?.roster ? buildClassNotes({ cls: c, students, roster: src.roster, carnets: src.carnets, termLabel: term.label, onlyValidated }) : {});
  }, [src, students.length, onlyValidated]);
  const published = (src?.docs ?? []).filter((d) => d.value?.notes);
  const lastAt = published.map((d) => d.value.notes.publishedAt).sort().pop();
  const inClass = students.filter((s) => s.cls === cls).sort((a, b) => studentName(a).localeCompare(studentName(b), 'fr'));
  const st = inClass.find((s) => studentName(s) === who) ?? null;
  const doc = st ? (src?.docs ?? []).find((d) => sameStudent(d.value, st)) : null;
  const preview = st ? { id: 'apercu', lastName: st.lastName, firstName: st.firstName, usualName: st.usualName ?? '', cls: st.cls, specialties: st.specialties ?? [],
    ...labelsFor(studentName(st), st.sex), ...(doc?.value ?? {}), notes: notesOf(st.cls)[studentName(st)] ?? null } : null;

  const write = async (fill) => {
    setBusy(true); setErr(''); setMsg('');
    let n = 0; const fails = [];
    for (const d of await fetchDocs('ELEVE')) { // relu juste avant : rien d'autre de la fiche n'est écrasé
      const s = students.find((x) => sameStudent(d.value, x));
      const notes = fill && s ? notesOf(s.cls)[studentName(s)] ?? null : null;
      if (!fill && !d.value?.notes) continue;
      const { error } = await supabase.from('ent_doc').update({ value: { ...d.value, notes: notes ? { ...notes, publishedAt: new Date().toISOString() } : null } }).eq('key', d.key);
      if (error) fails.push(`${d.value?.lastName ?? d.key} : ${error.message}`); else if (notes || !fill) n += 1;
    }
    setBusy(false);
    if (fails.length) setErr(`Pas enregistré pour : ${fails.slice(0, 5).join(' · ')}${fails.length > 5 ? '…' : ''}`);
    setMsg(fill ? `Notes du ${term.label} ouvertes pour ${n} élève(s) : ils les voient à leur prochaine connexion.` : `Notes retirées pour ${n} élève(s).`);
    load();
  };
  const publish = async () => { if (await askConfirm(`Ouvrir aux élèves leurs notes du ${term.label} (toutes les classes, ${onlyValidated ? 'matières validées seulement' : 'toutes les matières'}, telles qu'elles sont maintenant) ? Une nouvelle publication les remplacera.`)) write(true); };
  const unpublish = async () => { if (await askConfirm('Retirer les notes du portail de tous les élèves ?')) write(false); };

  return (
    <Card title="3. Notes des élèves" subtitle={`${term.label} : moyennes et devoirs de chaque matière, sans appréciation ni compétence (elles restent pour le bulletin)`}>
      {err && <p role="alert" className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{err}</p>}
      {msg && <p role="status" className="mb-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{msg}</p>}
      <p className="text-sm text-slate-700">{!src ? 'Chargement…' : published.length ? <>Notes ouvertes pour <strong>{published.length} élève(s)</strong>{lastAt ? `, publiées le ${when(lastAt)}` : ''}.</> : <strong className="text-amber-800">Notes pas encore ouvertes aux élèves.</strong>}</p>
      <label className="mt-3 flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={onlyValidated} onChange={(e) => setOnlyValidated(e.target.checked)} />
        <span>Seulement les matières dont le professeur a <strong>validé</strong> les notes. Les autres matières s'ajouteront à la prochaine publication, une fois validées ; la moyenne générale n'apparaît que lorsque toutes les matières sont ouvertes.</span></label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy || !src?.roster} onClick={publish}>{published.length ? 'Republier (notes d\'aujourd\'hui)' : `Ouvrir les notes du ${term.label}`}</Button>
        {published.length > 0 && <Button variant="secondary" disabled={busy} onClick={unpublish}>Retirer les notes</Button>}
      </div>
      <p className="mt-2 text-xs text-slate-500">Seuls les élèves qui ont un compte les voient. Les notes saisies ensuite par les professeurs n'apparaissent qu'à la prochaine publication. À partir du 2e trimestre, c'est automatique : chaque devoir validé par un professeur part sur le compte des élèves (dès sa validation, même si les autres matières ne sont pas encore validées ; mise à jour 170 du serveur).</p>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <p className="text-sm font-semibold text-navy-900">Aperçu d'un profil élève</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <select value={cls} onChange={(e) => { setCls(e.target.value); setWho(''); }} aria-label="Classe" className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">{classes.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Élève" className="min-w-[14rem] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">
            <option value="">Choisir un élève…</option>{inClass.map((s) => <option key={studentName(s)} value={studentName(s)}>{studentName(s)}</option>)}
          </select>
        </div>
        {preview && (
          <div className="mt-3 rounded-2xl border-2 border-dashed border-navy-200 bg-slate-50">
            <p className="rounded-t-2xl bg-navy-50 px-4 py-2 text-xs text-navy-900">Ce que voit {preview.firstName} sur son téléphone{doc ? '' : ' (pas encore de compte)'}. Notes : celles d'aujourd'hui{doc?.value?.notes ? '' : ', pas encore ouvertes à l\'élève'}.</p>
            <OnlineStudentPortal settings={settings} preview={preview} key={who} />
          </div>
        )}
      </div>
    </Card>
  );
}
