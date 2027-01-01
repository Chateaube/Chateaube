// Professeurs de Tana : UNE seule liste (fiche + notes reprises + accès). Leurs notes du 1er trimestre sont rangées
// sous un nom provisoire « tana-… » : « Créer les accès et relier » crée les comptes cochés puis y attache classes,
// notes et fiche. Le carnet est copié, rien n'est effacé ; un compte créé n'est jamais créé deux fois.
import React, { useEffect, useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import AgentForm, { EMPTY_AGENT, serviceText } from './AgentForm.jsx';
import { askConfirm } from './Dialogs.jsx';
import { supabase } from '../online/client.js';
import { fetchDoc, docRow } from '../online/docs.js';
import { carnetKey } from '../gradebookStore.js';
import { loadImport } from '../importStore.js';
import { loginFor } from '../rules/logins.js';
import { relinkRoster, mergeCarnets, mergeFiches, tanaTeachers } from '../rules/tanaLink.js';
import { buildTanaFiches } from '../rules/tanaNotes.js';

const input = 'w-32 rounded-lg border border-slate-300 px-2 py-1 text-sm';

/** createAccount({ first, last, usual }) → { id, login, code } (compte Professeur rattaché à Tana). */
export default function TanaTeachers({ accounts, logins, fiches, setFiches, createAccount, onSlips, reload }) {
  const [roster, setRoster] = useState(undefined); const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [pick, setPick] = useState({}); const [typed, setTyped] = useState({}); const [off, setOff] = useState({});
  const [busy, setBusy] = useState(''); const [edit, setEdit] = useState(null); // { id, value }
  const load = () => fetchDoc('roster').then((d) => setRoster(d?.value ?? null), (e) => setErr(`Liste des classes de Tana illisible (${e.message}).`));
  useEffect(() => { load(); }, []);
  if (roster === undefined) return err ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p> : null;

  const linked = new Set(Object.values(roster?.links ?? {}));
  const free = accounts.filter((u) => u.is_active && (u.user_role ?? []).some((r) => r.role === 'PROFESSEUR') && !linked.has(u.id) && !roster?.services?.[u.id]);
  const taken = new Set(logins);
  const rows = tanaTeachers(roster, fiches).map((t) => {
    const last = (typed[t.id]?.last ?? t.last).trim(); const first = (typed[t.id]?.first ?? t.first).trim();
    // un seul nom connu : il sert de nom et de prénom (à compléter maintenant ou plus tard)
    const who = { last: last || first || t.usual, first: first || last || t.usual, usual: t.usual };
    const on = t.notes && !pick[t.id] && !off[t.id];
    const login = on ? loginFor(who.first, who.last, taken, who.usual) : ''; if (login) taken.add(login);
    return { ...t, who, on, login, shown: { last: typed[t.id]?.last ?? t.last, first: typed[t.id]?.first ?? t.first } };
  });
  const chosen = rows.filter((t) => t.on);

  /** Carnet copié sur le compte, puis liste des classes, puis fiche (dans cet ordre : un arrêt ne perd rien). */
  const link = async (t, id) => {
    const [r, from, to] = await Promise.all([fetchDoc('roster'), fetchDoc(carnetKey(t.id)), fetchDoc(carnetKey(id))]);
    if (!r?.value) throw new Error('liste des classes introuvable');
    const carnet = mergeCarnets(from?.value ?? {}, to?.value ?? {});
    if (!carnet) throw new Error('ce compte a déjà des notes dans les mêmes classes et matières : rien n\'a été changé, prévenez-moi');
    let { error } = await supabase.from('ent_doc').upsert(docRow(carnetKey(id), 'CARNET', id, carnet));
    if (error) throw new Error(error.message);
    ({ error } = await supabase.from('ent_doc').upsert(docRow('roster', 'ROSTER', null, { ...relinkRoster(r.value, t.id, id), sentAt: new Date().toISOString() })));
    if (error) throw new Error(error.message);
    setFiches((prev) => mergeFiches(prev, t.id, id, t.who));
  };
  const linkOne = async (t) => {
    const u = free.find((x) => x.id === pick[t.id]); if (!u) return;
    if (!(await askConfirm(`Relier « ${t.name} » (${t.subjects.join(', ')}) au compte de ${u.first_name} ${u.last_name} ? Ses notes de Tana passent sur ce compte.`))) return;
    setBusy('Liaison…'); setMsg(''); setErr('');
    try { await link({ ...t, who: { first: u.first_name, last: u.last_name, usual: t.usual } }, u.id); setMsg(`${t.name} est relié(e) au compte de ${u.first_name} ${u.last_name}.`); } catch (e) { setErr(`Pas relié : ${e.message}.`); }
    await load(); setBusy('');
  };
  const createAll = async () => {
    if (!(await askConfirm(`Créer l'accès de ${chosen.length} professeur(s) de Tana et y relier leurs classes et leurs notes ? Les codes provisoires s'affichent une seule fois, à la fin : gardez cette page ouverte.`))) return;
    setMsg(''); setErr(''); const slips = []; const bad = []; let done = 0;
    for (const [i, t] of chosen.entries()) {
      setBusy(`${i + 1} / ${chosen.length}…`);
      let acc;
      try { acc = await createAccount(t.who); } catch (e) { bad.push(`${t.name} : accès non créé (${e.message})`); continue; }
      slips.push({ ...acc, name: t.name, first: t.usual, email: '', roles: ['PROFESSEUR'] });
      try { await link(t, acc.id); done += 1; } catch (e) { bad.push(`${t.name} : accès créé mais pas relié (${e.message}). Choisissez son compte dans sa ligne puis « Relier »`); }
    }
    if (slips.length) onSlips(slips);
    if (done) setMsg(`${done} professeur(s) relié(s) à leurs classes et à leurs notes. Imprimez maintenant les fiches d'accès, en haut de la page.`);
    if (bad.length) setErr(bad.join(' · '));
    await Promise.all([load(), reload()]); setBusy('');
  };
  const assignments = loadImport()?.assignments ?? [];
  const addFiches = () => {
    const r = buildTanaFiches({ assignments, roster, fiches: fiches ?? {}, empty: EMPTY_AGENT });
    setFiches(r.fiches); setMsg(r.added ? `${r.added} fiche(s) ajoutée(s).` : 'Toutes les fiches existent déjà : rien n\'a été remplacé.');
  };
  if (!msg && !err && !rows.length && !free.length && !assignments.length) return null;
  return (
    <Card title={`Professeurs de Tana sans accès (${rows.length})`} subtitle="Ils sont connus de l'ENT (fiche, classes, notes du 1er trimestre) mais n'ont pas encore d'identifiant. Un seul bouton crée l'identifiant et relie tout.">
      {err && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      {msg && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}
      {!rows.length ? <p className="text-sm text-slate-600">Tous les professeurs de Tana sont reliés à leur accès.</p> : (<>
        <Button disabled={!chosen.length || Boolean(busy)} onClick={createAll}>{busy || `Créer les accès et relier (${chosen.length})`}</Button>
        <p className="mt-2 text-xs text-slate-600">Décochez ceux qui ne doivent pas avoir d'accès, ou qui en ont déjà un à Tamatave. Nom et prénom : facultatifs, à compléter si vous les avez.</p>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">{rows.map((t) => (
          <li key={t.id} className="py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input type="checkbox" aria-label={`Créer l'accès de ${t.name}`} checked={t.on} disabled={!t.notes || Boolean(pick[t.id]) || Boolean(busy)} onChange={() => setOff({ ...off, [t.id]: !off[t.id] })} />
              <span className="min-w-0 flex-1 basis-56"><span className="font-medium text-slate-900">{t.name}</span>{t.login && <span className="font-mono text-xs text-slate-500"> · {t.login}</span>}{!t.notes && <> <Badge tone="slate">aucune note importée</Badge></>}
                <span className="block text-xs text-slate-600">{serviceText(t.services) || 'aucune matière'}</span></span>
              <input value={t.shown.last} onChange={(e) => setTyped({ ...typed, [t.id]: { ...t.shown, last: e.target.value } })} placeholder="NOM" aria-label={`Nom de ${t.name}`} className={input} />
              <input value={t.shown.first} onChange={(e) => setTyped({ ...typed, [t.id]: { ...t.shown, first: e.target.value } })} placeholder="Prénom" aria-label={`Prénom de ${t.name}`} className={input} />
              {free.length > 0 && t.notes && (<>
                <select value={pick[t.id] ?? ''} onChange={(e) => setPick({ ...pick, [t.id]: e.target.value })} aria-label={`Compte de ${t.name}`} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
                  <option value="">Nouvel accès</option>
                  {free.map((u) => <option key={u.id} value={u.id}>{u.first_name} {u.last_name}</option>)}
                </select>
                {pick[t.id] && <Button className="!py-1 text-xs" disabled={Boolean(busy)} onClick={() => linkOne(t)}>Relier</Button>}
              </>)}
              <Button variant="ghost" className="!py-1 text-xs" disabled={Boolean(busy)} onClick={() => setEdit(edit?.id === t.id ? null : { id: t.id, value: { ...EMPTY_AGENT, civility: '', first: t.first, last: t.last, usual: t.usual, services: t.services, ...(fiches?.[t.id] ?? {}) } })}>{edit?.id === t.id ? 'Fermer' : 'Fiche'}</Button>
            </div>
            {edit?.id === t.id && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3">
                <AgentForm value={edit.value} onChange={(value) => setEdit({ id: t.id, value })} withAccount={false} />
                <div className="mt-3 flex gap-2">
                  <Button disabled={!edit.value.first?.trim() && !edit.value.last?.trim()} onClick={() => { const { [t.id]: _, ...rest } = typed; setTyped(rest); setFiches((prev) => ({ ...prev, [t.id]: { ...edit.value, site: 'TANA' } })); setEdit(null); setMsg('Fiche enregistrée.'); }}>Enregistrer</Button>
                  <Button variant="secondary" onClick={() => setEdit(null)}>Annuler</Button>
                </div>
              </div>
            )}
          </li>
        ))}</ul>
      </>)}
      {assignments.length > 0 && <button type="button" className="mt-3 text-xs font-medium text-navy-700 underline" disabled={Boolean(busy)} onClick={addFiches}>Ajouter les professeurs manquants depuis l'import</button>}
    </Card>
  );
}
