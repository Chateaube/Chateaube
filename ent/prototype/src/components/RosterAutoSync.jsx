import React, { useEffect, useRef, useState } from 'react';
import { syncRoster, pendingRoster, dismissPending } from '../online/rosterSync.js';

// Direction (en ligne) : envoie seul les classes aux professeurs après chaque changement d'élève, de fiche d'agent
// ou d'emploi du temps. Un retrait (élève ou classe) attend la confirmation de la Direction : bandeau en bas d'écran.
const WATCH = ['ent-import-v1', 'ent-s-fiches-agents', 'ent-profiles-v2'];
const sig = () => { try { return WATCH.map((k) => { const v = localStorage.getItem(k) ?? ''; let h = 0; for (let i = 0; i < v.length; i += 1) h = (h * 31 + v.charCodeAt(i)) | 0; return `${v.length}:${h}`; }).join('|'); } catch { return ''; } };

/** Détail : ce qui partirait et ce qui arriverait (un simple changement de nom apparaît des deux côtés). */
export function PendingDetail({ d }) {
  const gone = [...d.removedStudents, ...d.removedClasses]; const added = [...(d.addedStudents ?? []), ...(d.addedClasses ?? [])];
  return (
    <div className="mt-1 max-h-48 overflow-auto text-xs">
      {gone.length > 0 && <><p className="font-semibold">Retiré :</p><ul className="list-disc pl-5">{gone.map((x) => <li key={x}>{x}</li>)}</ul></>}
      {added.length > 0 && <><p className="mt-1 font-semibold">Ajouté :</p><ul className="list-disc pl-5">{added.map((x) => <li key={x}>{x}</li>)}</ul></>}
    </div>
  );
}

export default function RosterAutoSync() {
  const [pending, setPending] = useState(pendingRoster());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const last = useRef(null); const timer = useRef(null);
  useEffect(() => {
    // sur téléphone : pas d'envoi automatique des classes (calcul lourd, et les imports se font sur l'ordinateur)
    if (window.matchMedia?.('(max-width: 900px)').matches) return undefined;
    const run = () => {
      const s = sig(); if (s === last.current) return;
      syncRoster().then((r) => { if (r !== 'error') last.current = s; if (r === 'sent') { setDone('Classes des professeurs mises à jour.'); setTimeout(() => setDone(''), 6000); } }).catch(() => {});
    };
    const soon = (ms = 20000) => { clearTimeout(timer.current); timer.current = setTimeout(run, ms); };
    const onStorage = (e) => { if (!e.key || WATCH.includes(e.key)) soon(); };
    const onRoster = (e) => setPending(e.detail ?? null);
    soon(15000);
    const tick = setInterval(() => soon(1000), 120000); // import ou fiche enregistrés sans signal : vérifiés toutes les 2 min
    window.addEventListener('ent-saved', onStorage); window.addEventListener('storage', onStorage); window.addEventListener('ent-roster', onRoster);
    return () => { clearInterval(tick); clearTimeout(timer.current); window.removeEventListener('ent-saved', onStorage); window.removeEventListener('storage', onStorage); window.removeEventListener('ent-roster', onRoster); };
  }, []);
  if ((!pending || pending.hidden) && !done) return null;
  if (!pending || pending.hidden) return <div role="status" className="fixed bottom-4 left-4 z-40 rounded-xl bg-emerald-50 px-4 py-2 text-sm text-emerald-900 shadow ring-1 ring-emerald-200">{done}</div>;
  const d = pending.diff;
  const confirm = async () => { setBusy(true); const r = await syncRoster({ confirm: true }); setBusy(false); if (r === 'sent') { setDone('Classes envoyées aux professeurs.'); setTimeout(() => setDone(''), 6000); } };
  return (
    <div role="alert" className="fixed bottom-4 left-4 z-40 max-w-md rounded-xl bg-amber-50 p-3 text-sm text-amber-950 shadow-lg ring-1 ring-amber-200">
      <p className="font-semibold">Classes des professeurs : à confirmer</p>
      <p className="mt-0.5">{d.tooSmall ? 'La liste des élèves de cet appareil semble incomplète : rien n\'a été envoyé.' : `Ce changement retirerait ${[d.removedStudents.length ? `${d.removedStudents.length} élève${d.removedStudents.length > 1 ? 's' : ''}` : '', d.removedClasses.length ? `${d.removedClasses.length} classe${d.removedClasses.length > 1 ? 's' : ''} à des professeurs` : ''].filter(Boolean).join(' et ')}. Les notes déjà saisies restent gardées.`}</p>
      {open && <PendingDetail d={d} />}
      <div className="mt-2 flex flex-wrap gap-2">
        {!d.tooSmall && <button type="button" disabled={busy} onClick={confirm} className="rounded-lg bg-amber-700 px-3 py-1 text-xs font-semibold text-white">{busy ? 'Envoi…' : 'Confirmer l\'envoi'}</button>}
        {(d.removedStudents.length + d.removedClasses.length) > 0 && <button type="button" onClick={() => setOpen(!open)} className="rounded-lg px-3 py-1 text-xs ring-1 ring-amber-300">{open ? 'Masquer' : 'Voir le détail'}</button>}
        <button type="button" onClick={dismissPending} className="rounded-lg px-3 py-1 text-xs ring-1 ring-amber-300">Plus tard</button>
      </div>
    </div>
  );
}
