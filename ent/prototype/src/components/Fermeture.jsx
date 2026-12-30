import React, { useEffect, useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import { ONLINE } from '../online/client.js';
import { fermeture, reglerFermeture } from '../online/fermeture.js';
import { annonce, dateLongue, jour } from '../rules/fermeture.js';
import { askConfirm } from './Dialogs.jsx';

function useFermeture() {
  const [f, setF] = useState(undefined); // undefined : pas encore lu ; null : pas de réponse
  useEffect(() => {
    if (!ONLINE) { setF({ closed: false, reopen: null, installed: true }); return undefined; }
    let vivant = true; fermeture().then((x) => { if (vivant) setF(x); });
    const suit = (e) => setF(e.detail);
    window.addEventListener('ent-fermeture', suit);
    return () => { vivant = false; window.removeEventListener('ent-fermeture', suit); };
  }, []);
  return [f, setF];
}
function useReglage() {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const regler = async (closed, reopen) => {
    setBusy(true); setErr('');
    try { await reglerFermeture(closed, reopen); } catch { setErr('Le changement n\'a pas été enregistré. Vérifiez le réseau et réessayez.'); }
    setBusy(false);
  };
  return { busy, err, regler };
}
const rouvrir = async (regler) => { if (await askConfirm('Rendre l\'ENT à tout le monde maintenant ?')) regler(false); };

/** Accueil de la Direction : rappel tant que l'ENT est en réaménagement. */
export function FermetureRappel() {
  const [f] = useFermeture(); const { busy, err, regler } = useReglage();
  if (!f?.closed) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
      <span><strong>L'ENT est en réaménagement.</strong> Seule la Direction peut entrer. {f.reopen ? `Date annoncée : ${dateLongue(f.reopen)}${f.reopen <= jour() ? ', pensez à rouvrir' : ''}.` : 'Aucune date annoncée.'}{err && <span className="block text-red-700">{err}</span>}</span>
      <Button variant="secondary" disabled={busy} className="!py-1 text-xs" onClick={() => rouvrir(regler)}>Rouvrir à tous</Button>
    </div>
  );
}

/** Paramètres : mettre l'ENT en réaménagement (seule la Direction entre), avec une date annoncée, puis rouvrir. */
export default function FermetureCard() {
  const [f] = useFermeture(); const { busy, err, regler } = useReglage(); const [date, setDate] = useState('');
  useEffect(() => { setDate(f?.closed ? f.reopen ?? '' : ''); }, [f]);
  const fermer = async () => {
    if (await askConfirm(`Mettre l'ENT en réaménagement ?\nProfesseurs, secrétariat, vie scolaire, élèves et parents verront « L'ENT est en réaménagement. ${annonce(date || null)}. »\nSeule la Direction pourra entrer. Rien n'est effacé.`)) regler(true, date || null);
  };
  const pret = ONLINE && f?.installed;
  return (
    <Card title="Réaménagement de l'ENT" fold={false} subtitle="Le temps d'une modification, seule la Direction peut entrer"
      action={f?.installed && <Badge tone={f.closed ? 'amber' : 'green'}>{f.closed ? 'en réaménagement' : 'ouvert à tous'}</Badge>}>
      {f === null && <p className="text-sm text-slate-700">État inconnu : pas de réponse du serveur. Rouvrez cet écran quand le réseau revient.</p>}
      {f && !f.installed && <p className="text-sm text-slate-700">Pour utiliser ce réglage, lancez d'abord la mise à jour <span className="font-mono text-xs">280_fermeture_ent.sql</span> dans Supabase.</p>}
      {!ONLINE && <p className="text-sm text-slate-700">Ce réglage marche seulement sur le vrai site.</p>}
      {pret && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-600">Date de retour annoncée (facultatif)
            <input type="date" min={jour()} value={date} onChange={(e) => setDate(e.target.value)} className="mt-0.5 block rounded-lg border border-slate-300 px-2 py-1.5 text-sm" /></label>
          {f.closed ? <>
            <Button disabled={busy} onClick={() => rouvrir(regler)}>Rouvrir à tous</Button>
            {date !== (f.reopen ?? '') && <Button variant="secondary" disabled={busy} onClick={() => regler(true, date || null)}>Changer la date</Button>}
          </> : <Button disabled={busy} onClick={fermer}>Mettre en réaménagement</Button>}
          <p className="basis-full text-xs text-slate-600">La date est seulement annoncée : l'ENT reste en réaménagement jusqu'à ce que la Direction appuie sur « Rouvrir à tous ».</p>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
    </Card>
  );
}
