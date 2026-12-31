import React, { useEffect, useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import { supabase, FN_COMPTES } from '../online/client.js';
import { printOnly } from '../print.js';
import { askConfirm } from './Dialogs.jsx';
import { usePersistent, readStored } from '../persist.js';
import AgentForm, { EMPTY_AGENT, serviceText } from './AgentForm.jsx';
import { StaffDocumentsButtons } from './StaffDocuments.jsx';
import BulkTeachers from './BulkTeachers.jsx';
import { schoolYearOf } from '../rules/documents.js';
import { lastSeen, loginFor, accessMessage, accessGmail, welcomeFor, welcomeGroup, SCHOOL_MAIL } from '../rules/logins.js';
import { today } from '../clock.js';
import { activeSite } from '../site.js';
import { fetchDoc, docRow } from '../online/docs.js';
import { carnetKey } from '../gradebookStore.js';
import { relinkRoster, mergeCarnets, unlinkedTeachers } from '../rules/tanaLink.js';

/**
 * Tana : professeurs dont les notes viennent des fiches (sans compte) → reliés à leur compte, pour qu'ils
 * retrouvent leurs classes et leurs notes en se connectant. Le carnet est copié, rien n'est effacé.
 */
function TanaTeacherLinks({ accounts, fiches, setFiches }) {
  const [roster, setRoster] = useState(undefined); const [pick, setPick] = useState({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const load = () => fetchDoc('roster').then((d) => setRoster(d?.value ?? null), (e) => setMsg(`Liste des classes de Tana illisible (${e.message}).`));
  useEffect(() => { load(); }, []);
  const linked = new Set(Object.values(roster?.links ?? {}));
  const free = accounts.filter((u) => u.is_active && (u.user_role ?? []).some((r) => r.role === 'PROFESSEUR') && !linked.has(u.id) && !roster?.services?.[u.id]);
  const todo = unlinkedTeachers(roster);
  if (roster === undefined || (!todo.length && !free.length)) return null;
  const link = async (t) => {
    const u = accounts.find((x) => x.id === pick[t.id]); if (!u) return;
    if (!(await askConfirm(`Relier « ${t.name} » (${t.subjects.join(', ')} · ${t.classes.join(', ')}) au compte de ${u.first_name} ${u.last_name} ? Ses notes de Tana passent sur ce compte.`))) return;
    setBusy(true); setMsg('');
    try {
      const [r, from, to] = await Promise.all([fetchDoc('roster'), fetchDoc(carnetKey(t.id)), fetchDoc(carnetKey(u.id))]);
      const carnet = mergeCarnets(from?.value ?? {}, to?.value ?? {});
      if (!carnet) throw new Error('ce compte a déjà des notes dans les mêmes classes et matières : rien n\'a été changé, prévenez-moi');
      let { error } = await supabase.from('ent_doc').upsert(docRow(carnetKey(u.id), 'CARNET', u.id, carnet));
      if (error) throw new Error(error.message);
      ({ error } = await supabase.from('ent_doc').upsert(docRow('roster', 'ROSTER', null, { ...relinkRoster(r?.value ?? roster, t.id, u.id), sentAt: new Date().toISOString() })));
      if (error) throw new Error(error.message);
      if (fiches[t.id]) { const { [t.id]: old, ...rest } = fiches; setFiches({ ...rest, [u.id]: { ...old, ...(fiches[u.id] ?? {}) } }); }
      setMsg(`${t.name} est relié(e) au compte de ${u.first_name} ${u.last_name} : à la connexion, ses classes et ses notes sont là.`);
      await load();
    } catch (e) { setMsg(`Pas relié : ${e.message}.`); }
    setBusy(false);
  };
  return (
    <Card title="Professeurs de Tana : relier le compte aux notes" subtitle="Les notes du 1er trimestre viennent des fiches. Choisissez le compte de chaque professeur : il retrouve ses classes et ses notes.">
      {msg && <p className="mb-2 rounded-md bg-navy-50 p-2 text-sm text-navy-900">{msg}</p>}
      {!todo.length ? <p className="text-sm text-slate-600">Tous les professeurs des fiches sont reliés à un compte.</p> : (
        <ul className="divide-y divide-slate-100 text-sm">{todo.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1 basis-56"><span className="font-medium text-slate-900">{t.name}</span><span className="block text-xs text-slate-600">{t.subjects.join(', ')} · {t.classes.join(', ')}</span></span>
            <select value={pick[t.id] ?? ''} onChange={(e) => setPick({ ...pick, [t.id]: e.target.value })} aria-label={`Compte de ${t.name}`} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
              <option value="">Compte…</option>
              {free.map((u) => <option key={u.id} value={u.id}>{u.first_name} {u.last_name}</option>)}
            </select>
            <Button className="!py-1 text-xs" disabled={busy || !pick[t.id]} onClick={() => link(t)}>Relier</Button>
          </li>
        ))}</ul>
      )}
      {todo.length > 0 && !free.length && <p className="mt-2 text-xs text-slate-600">Créez d'abord le compte du professeur (＋ Nouvel agent à Tana, fonction « Professeur »).</p>}
    </Card>
  );
}

const fr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

// Comptes du personnel (Direction, version en ligne) : création avec un identifiant et un code provisoire à
// remettre en main propre (la personne choisit son propre code à la première connexion), nouveau code en cas
// d'oubli sans e-mail, désactivation d'un compte (départ). Les familles viendront avec le portail en ligne.
const ROLES = [['PROFESSEUR', 'Professeur'], ['VIE_SCOLAIRE', 'CPE / vie scolaire'], ['BUREAU', 'Secrétariat / économat'], ['DIRECTION', 'Direction']];
const LABEL = Object.fromEntries(ROLES);
// Tana : deux fonctions seulement (la Direction est la même pour les deux sites)
const TANA_ROLES = [['PROFESSEUR', 'Professeur (ses classes et ses notes de Tana)'], ['BUREAU', 'Économe (caisse, dépenses, salaires, inscriptions)'], ['VIE_SCOLAIRE', 'BVS (bureau de la vie scolaire)']];
const TANA_TITLE = { PROFESSEUR: 'Professeur', BUREAU: 'Économe', VIE_SCOLAIRE: 'BVS' };
const field = 'mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm';
const call = async (body) => {
  const { data, error } = await supabase.functions.invoke(FN_COMPTES, { body });
  if (error) { let msg = 'Le serveur ne répond pas. Vérifiez que la fonction des comptes est installée dans Supabase.'; try { msg = (await error.context.json()).error ?? msg; } catch { /* réponse illisible */ } throw new Error(msg); }
  return data;
};

function Slip({ slip, onClose }) {
  const url = `${window.location.origin}${window.location.pathname}`;
  // message de bienvenue selon le profil (professeur, personnel, élève, parent), modifiable, gardé avec les réglages
  const group = welcomeGroup(slip.roles ?? []);
  const [stored, setStored] = usePersistent('ent-k-message-acces', {});
  const welcome = welcomeFor(stored, group);
  const setWelcome = (v) => setStored({ ...(typeof stored === 'string' ? { PROFESSEUR: stored } : stored ?? {}), [group]: v });
  const [editing, setEditing] = useState(false); const [copied, setCopied] = useState(false);
  const message = accessMessage(slip, url, welcome);
  return (
    <Card title="Accès à transmettre" subtitle="Le code est provisoire : la personne choisit le sien à la première connexion">
      <div className="account-slip rounded-xl border-2 border-dashed border-slate-300 p-4 text-sm">
        <p className="font-semibold text-navy-900">ENT Chateaubriand — vos accès</p>
        <p className="mt-2">{slip.name}</p>
        <p className="mt-2">Adresse : <strong>{url}</strong></p>
        <p>Identifiant : <strong className="font-mono text-base">{slip.login}</strong></p>
        <p>Code provisoire : <strong className="font-mono text-base">{slip.code}</strong></p>
        <p className="mt-2 text-xs text-slate-600">À la première connexion, choisissez votre propre code (8 caractères, lettres et chiffres). Ne le communiquez à personne.</p>
      </div>
      <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
        <p className="text-xs font-semibold text-slate-600">Message de bienvenue — {{ PROFESSEUR: 'professeurs', PERSONNEL: 'personnel', ELEVE: 'élèves', PARENT: 'parents' }[group]} (envoyé avec les accès)</p>
        {editing
          ? <textarea rows={4} value={welcome} onChange={(e) => setWelcome(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          : <p className="mt-1 whitespace-pre-line text-slate-700">{welcome}</p>}
        <button type="button" className="mt-1 text-xs font-medium text-navy-700 underline" onClick={() => setEditing(!editing)}>{editing ? 'Terminé' : 'Modifier le message'}</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={accessGmail(slip.email, message)} target="_blank" rel="noopener" className="inline-flex items-center rounded-full bg-navy-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-navy-700">Envoyer avec la boîte de l'école{slip.email ? ` (${slip.email})` : ''}</a>
        <Button variant="secondary" onClick={() => { try { navigator.clipboard.writeText(message); setCopied(true); } catch { /* copie impossible */ } }}>{copied ? '✓ Message copié (WhatsApp…)' : 'Copier le message (WhatsApp…)'}</Button>
        <Button variant="secondary" onClick={() => printOnly('.account-slip', 'size: A5 landscape; margin: 12mm;', `Accès ENT — ${slip.name}`)}>Imprimer</Button>
        <Button variant="ghost" onClick={onClose}>Fermer</Button>
      </div>
      <p className="mt-2 text-xs text-slate-500">« Envoyer avec la boîte de l'école » ouvre Gmail ({SCHOOL_MAIL}) avec le message déjà rédigé{slip.email ? '' : ' (ajoutez l\'adresse du destinataire)'} : il ne part que lorsque vous cliquez sur Envoyer. La boîte de l'école doit être ouverte dans ce navigateur. Le code ne s'affiche qu'une fois : envoyez-le maintenant.</p>
    </Card>
  );
}

export default function AccountsModule({ embedded = false, settings }) {
  const [list, setList] = useState(null); const [err, setErr] = useState('');
  const [loginEdit, setLoginEdit] = useState(null); // { id, value } : identifiant modifié à la main
  const [mailEdit, setMailEdit] = useState(null); // { id, value } : e-mail du compte (lien « choisir mon code »)
  const [msg, setMsg] = useState('');
  // filtre : l'équipe (sans les élèves), l'administration, les professeurs ou les élèves
  const [who, setWho] = useState('EQUIPE');
  const [openId, setOpenId] = useState(null); // agent dont les détails sont ouverts
  const [q, setQ] = useState('');
  const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rolesOf = (u) => (u.user_role ?? []).map((r) => r.role);
  const WHO = { EQUIPE: ['Équipe', (u) => !rolesOf(u).every((r) => ['ELEVE', 'PARENT'].includes(r)) || !rolesOf(u).length],
    ADMIN: ['Administration', (u) => rolesOf(u).some((r) => ['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE'].includes(r))],
    PROFS: ['Professeurs', (u) => rolesOf(u).includes('PROFESSEUR')],
    ELEVES: ['Élèves', (u) => rolesOf(u).includes('ELEVE')] };
  // site : sur Tana, les comptes de Tana ; sur Tamatave, ceux de Tamatave (la Direction : sur les deux)
  const tana = activeSite() === 'TANA';
  const [siteIds, setSiteIds] = useState({});
  useEffect(() => { supabase.from('site').select('id, code').then(({ data }) => setSiteIds(Object.fromEntries((data ?? []).map((s) => [s.id, s.code]))), () => {}); }, []);
  const onSite = (u) => {
    const ids = (u.user_role ?? []).map((r) => r.site_id ?? null);
    if (!ids.length || ids.some((x) => x === null)) return !tana || rolesOf(u).includes('DIRECTION');
    const codes = ids.map((x) => siteIds[x]);
    return tana ? codes.includes('TANA') : codes.some((c) => c !== 'TANA');
  };
  const shownList = (list ?? []).filter(onSite).filter(WHO[who][1]).filter((u) => !q.trim() || fold(`${u.last_name} ${u.first_name} ${u.login}`).includes(fold(q.trim())));
  const [d, setD] = useState(null); // nouvel agent : fiche complète
  const [busy, setBusy] = useState(false); const [slip, setSlip] = useState(null);
  // fiche de chaque agent (contrat, identité, enseignements, taux) : sur l'appareil de la Direction
  const [fiches, setFiches] = usePersistent('ent-s-fiches-agents', {});
  const [edit, setEdit] = useState(null); // { id, value }
  const [docsFor, setDocsFor] = useState(null);
  const [bulk, setBulk] = useState(false);
  const [locked, setLocked] = useState([]);
  const [slips, setSlips] = useState(null); // nouveaux codes en série
  // codes en série : jamais les comptes de la Direction (on ne se retire pas son propre accès par erreur)
  const toRenew = (u) => u.must_change_code && u.is_active && !(u.user_role ?? []).some((r) => r.role === 'DIRECTION');
  const load = async () => {
    const { data, error } = await supabase.from('app_user').select('id, first_name, last_name, login, email, is_active, last_login_at, must_change_code, user_role(role, title, site_id)').order('last_name');
    if (error) setErr('La liste des comptes n\'a pas pu être chargée.'); else setList(data);
    // identifiants bloqués après 5 codes faux (140_connexion_progressive.sql) : « Nouveau code » les débloque
    const { data: lk } = await supabase.rpc('ent_locked_logins');
    setLocked(Array.isArray(lk) ? lk : []);
  };
  useEffect(() => { load(); }, []);
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); await load(); } catch (x) { setErr(x.message); } setBusy(false); };
  const ok = d && d.first.trim() && d.last.trim();
  // civilité : seulement celle enregistrée (sinon « À choisir », jamais « Madame » par défaut)
  const ficheOf = (u) => ({ ...EMPTY_AGENT, civility: '', first: u.first_name, last: u.last_name, title: u.user_role?.[0]?.title ?? '', role: u.user_role?.[0]?.role ?? 'PROFESSEUR', ...(fiches[u.id] ?? {}) });
  const number = (u) => `${schoolYearOf(today())}/${String(list.findIndex((x) => x.id === u.id) + 1).padStart(3, '0')}`;
  const create = () => run(async () => {
    const r = await call({ action: 'create', first: d.first, last: d.last, usual: d.usual, role: d.role, title: tana ? TANA_TITLE[d.role] : d.title, email: d.email, site: tana ? 'TANA' : 'TMV' });
    if (tana) {
      // compte de Tana : rattaché à Tana (aussi fait par le serveur à jour ; ici si la fonction des comptes est ancienne)
      const tanaId = Object.keys(siteIds).find((id) => siteIds[id] === 'TANA');
      const { error: e } = tanaId ? await supabase.from('user_role').update({ site_id: tanaId }).eq('user_id', r.id) : { error: { message: 'site Tana introuvable' } };
      if (e) throw new Error(`Compte créé mais pas encore rattaché à Tana (${e.message}) : ne remettez pas le code, prévenez-moi.`);
    }
    const { email, ...rest } = d;
    setFiches({ ...fiches, [r.id]: rest });
    setSlip({ ...r, name: `${d.first.trim()} ${d.last.trim().toUpperCase()}`, first: (d.usual || d.first.trim().split(/\s+/)[0]), email: d.email?.trim() || '', roles: [d.role] });
    setD(null);
  });
  return (
    <div className="space-y-5">
      {embedded ? <p className="text-sm text-slate-600">Identifiant : 2 premières lettres du nom + prénom (ex. am.fara), attribué automatiquement ; un code provisoire à remettre. L'e-mail (Gmail, Outlook…) sert seulement en cas de code oublié.</p> : <div>
        <p className="text-sm font-semibold text-navy-500">Version en ligne</p>
        <h1 className="text-2xl font-semibold text-navy-900">Comptes du personnel</h1>
      </div>}
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      {msg && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}
      {slip && <Slip slip={slip} onClose={() => setSlip(null)} />}
      {d ? (
        <Card title="Nouvel agent" subtitle="Tout en une fois : le compte est créé et la fiche enregistrée. Seuls le prénom, le nom et la fonction sont obligatoires.">
          <AgentForm value={d} onChange={setD} roles={tana ? TANA_ROLES : undefined} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={!ok || busy} onClick={create}>{busy ? 'Création…' : 'Créer le compte et enregistrer la fiche'}</Button>
            <Button variant="secondary" onClick={() => setD(null)}>Annuler</Button>
          </div>
        </Card>
      ) : !bulk && <div className="flex flex-wrap gap-2"><Button onClick={() => setD({ ...EMPTY_AGENT, ...(tana ? { role: 'BUREAU', title: 'Économe' } : {}) })}>＋ Nouvel agent{tana ? ' à Tana' : ''}</Button>{!tana && <Button variant="secondary" onClick={() => setBulk(true)}>Créer les comptes des professeurs (liste)</Button>}
        {(list ?? []).some(toRenew) && <Button variant="secondary" disabled={busy} onClick={async () => {
          const todo = list.filter(toRenew);
          if (!(await askConfirm(`Donner un nouveau code provisoire aux ${todo.length} compte(s) qui ne se sont pas encore connectés ? Les anciens codes ne marcheront plus.`))) return;
          run(async () => { const out = []; for (const u of todo) { try { const r = await call({ action: 'reset', userId: u.id }); out.push({ ...r, name: `${u.first_name} ${u.last_name}`, first: fiches[u.id]?.usual || String(u.first_name ?? '').split(/\s+/)[0], email: /\.invalid$/.test(u.email ?? '') ? '' : u.email ?? '', roles: (u.user_role ?? []).map((x) => x.role) }); } catch (x) { out.push({ name: `${u.first_name} ${u.last_name}`, error: x.message }); } } setSlips(out); });
        }}>Nouveaux codes pour tous les « code provisoire »</Button>}</div>}
      {slips && (
        <Card title={`Fiches d'accès (${slips.filter((s) => !s.error).length})`} subtitle="À imprimer maintenant : les codes ne s'affichent qu'une fois">
          {slips.some((s) => s.error) && <ul className="mb-2 text-xs text-red-700">{slips.filter((s) => s.error).map((s) => <li key={s.name}>{s.name} : {s.error}</li>)}</ul>}
          <div className="series-slips grid gap-2 sm:grid-cols-2" style={{ fontFamily: 'Poppins, sans-serif' }}>
            {slips.filter((s) => !s.error).map((s) => (
              <div key={s.login} style={{ border: '1px dashed #000', padding: '10px', fontSize: '11px', breakInside: 'avoid', color: '#000' }}>
                <p style={{ fontWeight: 700 }}>ENT Chateaubriand — vos accès</p>
                <p style={{ marginTop: 4 }}>{s.name}</p>
                <p style={{ marginTop: 4 }}>Adresse : <strong>{window.location.href.split('#')[0]}</strong></p>
                <p>Identifiant : <strong style={{ fontFamily: 'monospace', fontSize: 14 }}>{s.login}</strong></p>
                <p>Code provisoire : <strong style={{ fontFamily: 'monospace', fontSize: 14 }}>{s.code}</strong></p>
                <p style={{ marginTop: 4, fontSize: 9.5 }}>À la première connexion, choisissez votre propre code (8 caractères, lettres et chiffres). Ne le communiquez à personne.</p>
                <p className="print:hidden" style={{ marginTop: 6, display: 'flex', gap: 12 }}>
                  <a href={accessGmail(s.email, accessMessage(s, `${window.location.origin}${window.location.pathname}`, welcomeFor(readStored('ent-k-message-acces'), welcomeGroup(s.roles ?? []))))} target="_blank" rel="noopener" style={{ color: '#005baa', textDecoration: 'underline' }}>Envoyer (boîte de l'école)</a>
                  <button type="button" style={{ color: '#005baa', textDecoration: 'underline' }} onClick={() => { try { navigator.clipboard.writeText(accessMessage(s, `${window.location.origin}${window.location.pathname}`, welcomeFor(readStored('ent-k-message-acces'), welcomeGroup(s.roles ?? [])))); } catch { /* copie impossible */ } }}>Copier (WhatsApp)</button>
                </p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2"><Button onClick={() => printOnly('.series-slips', 'size: A4 portrait; margin: 10mm;', 'Accès ENT')}>Imprimer toutes les fiches</Button><Button variant="secondary" onClick={() => setSlips(null)}>Terminé</Button></div>
        </Card>
      )}
      {bulk && !d && (
        <>
          <BulkTeachers existingLogins={(list ?? []).map((u) => u.login)} existingNames={(list ?? []).map((u) => `${u.last_name} ${u.first_name}`)} onDone={load}
            create={async (r) => {
              const res = await call({ action: 'create', first: r.first, last: r.last, usual: r.usual, role: 'PROFESSEUR', title: 'Professeur' });
              setFiches((prev) => ({ ...prev, [res.id]: { ...EMPTY_AGENT, civility: r.civility ?? 'Madame', first: r.first, usual: r.usual, last: r.last, role: 'PROFESSEUR', title: 'Professeur', services: r.services } }));
              return res;
            }} />
          <Button variant="ghost" onClick={() => setBulk(false)}>Fermer la création groupée</Button>
        </>
      )}
      {tana && list && <TanaTeacherLinks accounts={(list ?? []).filter(onSite)} fiches={fiches} setFiches={setFiches} />}
      <Card title={`Agents (${list ? shownList.length : '…'})`}
        action={list && <div role="group" aria-label="Filtrer" className="flex flex-wrap gap-1">{Object.entries(WHO).map(([k, [l, f]]) => (
          <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)} className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${who === k ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-700 ring-slate-300'}`}>{l} ({list.filter(f).length})</button>
        ))}</div>}>
        {list && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un nom…" aria-label="Rechercher un agent" className="mb-2 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />}
        {!list ? <p className="text-sm text-slate-500">Chargement…</p> : (
          <ul className="divide-y divide-slate-100">
            {shownList.length === 0 && <li className="py-2 text-sm text-slate-500">Personne dans cette catégorie.</li>}
            {shownList.map((u) => {
              const f = ficheOf(u); const gone = f.exit && f.exit < today();
              return (
                <li key={u.id} className={`py-2.5 text-sm ${u.is_active ? '' : 'opacity-60'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900"><button type="button" className="text-left hover:underline" onClick={() => setOpenId(openId === u.id ? null : u.id)}>{u.last_name} {u.first_name}</button> <span className="text-xs font-normal text-slate-500">· {(u.user_role ?? []).map((r) => r.title || LABEL[r.role] || r.role).join(', ')}</span>{openId === u.id && <span className="font-mono text-xs font-normal text-slate-500"> · {u.login}</span>}
                        {openId === u.id && !(u.user_role ?? []).some((r) => r.role === 'DIRECTION') && <button type="button" className="ml-2 text-xs font-normal text-navy-700 underline" onClick={() => setLoginEdit(loginEdit?.id === u.id ? null : { id: u.id, value: u.login ?? '' })}>Modifier l'identifiant</button>}</p>
                      {openId === u.id && (<>
                      {(() => {
                        // nom du compte différent de la fiche (corrigé dans la fiche, ou « (Mme Lavande) » resté dans le nom) : un clic l'aligne
                        const fic = fiches[u.id];
                        const clean = (t) => String(t ?? '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
                        const first = clean(fic?.first || u.first_name); const last = clean(fic?.last || u.last_name).toUpperCase();
                        if (!first || !last || (first === u.first_name && last === u.last_name)) return null;
                        return <button type="button" disabled={busy} className="mt-0.5 block text-xs font-medium text-navy-700 underline" onClick={() => run(async () => {
                          const { error } = await supabase.from('app_user').update({ first_name: first, last_name: last }).eq('id', u.id); if (error) throw new Error(error.message);
                          if (fic) setFiches({ ...fiches, [u.id]: { ...fic, first, last } });
                        })}>Nom du compte à mettre à jour : « {last} {first} »</button>;
                      })()}
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs">
                        {!/\.invalid$/.test(u.email ?? '') && u.email && <span className="text-slate-600">{u.email}</span>}
                        {!/\.invalid$/.test(u.email ?? '') && u.email && u.is_active && <button type="button" disabled={busy} className="font-medium text-navy-700 underline" onClick={() => run(async () => {
                          // lien « choisir mon code » : pour la première connexion ou un code oublié (le code n'est jamais écrit dans l'e-mail)
                          const { error } = await supabase.auth.resetPasswordForEmail(u.email, { redirectTo: `${window.location.origin}${window.location.pathname}` });
                          if (error) throw new Error(/rate|limit/i.test(error.message) ? 'Trop d\'e-mails envoyés pour l\'instant : réessayez dans une heure (ou configurez l\'envoi d\'e-mails dans Supabase).' : error.message);
                          setMsg(`Lien envoyé à ${u.email} : la personne l'ouvre et choisit son code.`);
                        })}>Envoyer le lien « choisir mon code » par e-mail</button>}
                        {!(u.user_role ?? []).some((r) => r.role === 'DIRECTION') && <button type="button" className="font-medium text-navy-700 underline" onClick={() => setMailEdit(mailEdit?.id === u.id ? null : { id: u.id, value: /\.invalid$/.test(u.email ?? '') ? '' : u.email ?? '' })}>{/\.invalid$/.test(u.email ?? '') || !u.email ? 'Ajouter un e-mail' : 'Modifier l\'e-mail'}</button>}
                      </p>
                      {mailEdit?.id === u.id && (
                        <form className="mt-1 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const v = mailEdit.value.trim(); setMailEdit(null); run(() => call({ action: 'email', userId: u.id, email: v })); }}>
                          <input type="email" required value={mailEdit.value} onChange={(e) => setMailEdit({ ...mailEdit, value: e.target.value })} aria-label="Adresse e-mail" placeholder="prenom.nom@exemple.mg" className="rounded-md border border-slate-300 px-2 py-1 text-xs" />
                          <Button type="submit" className="!px-2 !py-1 text-xs" disabled={busy}>Enregistrer</Button>
                        </form>
                      )}
                      {loginEdit?.id === u.id && (
                        <form className="mt-1 flex flex-wrap items-center gap-2" onSubmit={async (e) => {
                          e.preventDefault();
                          const want = loginEdit.value.trim().toLowerCase();
                          if (!/^[a-z0-9]+(\.[a-z0-9]+)*$/.test(want)) { setErr('Identifiant : lettres sans accent, chiffres et points seulement (ex. ki.christophe).'); return; }
                          if ((list ?? []).some((x) => x.id !== u.id && x.login === want)) { setErr(`L'identifiant « ${want} » est déjà pris.`); return; }
                          if (want === u.login) { setLoginEdit(null); return; }
                          if (!(await askConfirm(`Identifiant de ${u.first_name} ${u.last_name} : « ${u.login} » → « ${want} » ? Le code ne change pas ; prévenez la personne.`))) return;
                          setLoginEdit(null);
                          run(async () => { const { error } = await supabase.from('app_user').update({ login: want }).eq('id', u.id); if (error) throw new Error(/duplicate|unique/i.test(error.message) ? `L'identifiant « ${want} » est déjà pris.` : error.message); });
                        }}>
                          <input value={loginEdit.value} onChange={(e) => setLoginEdit({ ...loginEdit, value: e.target.value })} aria-label="Nouvel identifiant" autoCapitalize="none" className="rounded-md border border-slate-300 px-2 py-1 font-mono text-xs" />
                          <Button type="submit" className="!px-2 !py-1 text-xs" disabled={busy}>Enregistrer</Button>
                          <span className="text-[11px] text-slate-500">Même code ; la personne se connecte ensuite avec le nouvel identifiant.</span>
                        </form>
                      )}
                      {(() => {
                        // nom corrigé : l'identifiant peut suivre (la personne se connecte ensuite avec le nouveau, même code)
                        const want = loginFor(u.first_name, u.last_name, new Set((list ?? []).filter((x) => x.id !== u.id).map((x) => x.login)), f.usual);
                        // proposé seulement si l'identifiant ne correspond plus au nom de famille (nom / prénom inversés, nom corrigé)
                        const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
                        const head = String(u.login ?? '').split('.')[0];
                        if (!u.login?.includes('.') || (u.user_role ?? []).some((r) => r.role === 'DIRECTION') || want === u.login || fold(u.last_name).startsWith(head)) return null; // identifiants choisis (« adjointe ») et Direction : jamais touchés
                        return <button type="button" disabled={busy} className="mt-0.5 text-xs font-medium text-navy-700 underline" onClick={async () => {
                          if (!(await askConfirm(`Changer l'identifiant de ${u.first_name} ${u.last_name} : « ${u.login} » → « ${want} » ? Le code ne change pas ; prévenez la personne qu'elle se connecte désormais avec « ${want} ».`))) return;
                          run(async () => { const { error } = await supabase.from('app_user').update({ login: want }).eq('id', u.id); if (error) throw new Error(/duplicate|unique/i.test(error.message) ? `L'identifiant « ${want} » est déjà pris.` : error.message); });
                        }}>Identifiant d'après le nom : passer à « {want} »</button>;
                      })()}
                      <p className="text-xs text-slate-600">{(u.user_role ?? []).map((r) => r.title || LABEL[r.role] || r.role).join(', ')}{fiches[u.id]?.contract ? ` · ${fiches[u.id].contract}` : ''}{f.entry ? ` · entré·e le ${fr(f.entry)}` : ''}{f.exit ? (gone ? ` · sorti·e le ${fr(f.exit)}` : ` · fin prévue le ${fr(f.exit)}`) : ''}
                        {gone && u.is_active && <span className="ml-1 font-medium text-red-700">— compte encore actif : à désactiver</span>}</p>
                      {serviceText(f.services) && <p className="text-xs text-slate-500">{serviceText(f.services)}</p>}
                      <p className="text-xs text-slate-500">{/\.invalid$/.test(u.email) ? 'sans e-mail · ' : ''}{lastSeen(u.last_login_at)}</p>
                      </>)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {u.is_active && !fiches[u.id]?.civility && <Badge tone="red">civilité à choisir (Fiche)</Badge>}
                      {u.must_change_code && u.is_active && <Badge tone="amber">code provisoire</Badge>}
                      {locked.includes(String(u.login ?? '').toLowerCase()) && <Badge tone="red">bloqué : 5 codes faux · donner un nouveau code</Badge>}
                      {!u.is_active && <Badge tone="slate">désactivé</Badge>}
                      <Button variant="ghost" className="!py-1 text-xs" onClick={() => setOpenId(openId === u.id ? null : u.id)}>{openId === u.id ? 'Fermer' : 'Détails'}</Button>
                      {openId === u.id && (<>
                      <Button variant="ghost" className="!py-1 text-xs" onClick={() => setEdit(edit?.id === u.id ? null : { id: u.id, value: f })}>{edit?.id === u.id ? 'Fermer la fiche' : 'Fiche'}</Button>
                      <Button variant="ghost" className="!py-1 text-xs" onClick={() => setDocsFor(docsFor === u.id ? null : u.id)}>Documents</Button>
                      {/* rôles du compte (ex. secrétariat ET professeur) : la personne choisit ensuite son espace dans son menu */}
                      {u.is_active && rolesOf(u).length > 0 && !rolesOf(u).some((r) => ['DIRECTION', 'ELEVE', 'PARENT'].includes(r)) && (
                        <span className="flex flex-wrap items-center gap-1 text-xs text-slate-600">Rôles :
                          {[['PROFESSEUR', 'Professeur'], ['BUREAU', 'Secrétariat'], ['VIE_SCOLAIRE', 'Vie scolaire']].map(([r, label]) => {
                            const on = rolesOf(u).includes(r);
                            return (
                              <button key={r} type="button" disabled={busy || (on && rolesOf(u).length === 1)} aria-pressed={on}
                                title={on && rolesOf(u).length === 1 ? 'Dernier rôle du compte : à garder' : undefined}
                                onClick={async () => {
                                  if (!(await askConfirm(on ? `Retirer le rôle « ${label} » à ${u.first_name} ${u.last_name} ? Ses saisies restent.` : `Ajouter le rôle « ${label} » à ${u.first_name} ${u.last_name} ? Il ou elle choisira son espace dans son menu (après reconnexion).`))) return;
                                  run(async () => {
                                    const { error: e } = on ? await supabase.from('user_role').delete().eq('user_id', u.id).eq('role', r)
                                      : await supabase.from('user_role').insert({ user_id: u.id, role: r, title: label });
                                    if (e) throw new Error(e.message);
                                  });
                                }}
                                className={`rounded-full px-2 py-0.5 font-medium ${on ? 'bg-navy-700 text-white' : 'border border-slate-300 text-slate-700 hover:bg-slate-50'}`}>{on ? '✓ ' : '+ '}{label}</button>
                            );
                          })}
                        </span>
                      )}
                      <Button variant="secondary" className="!py-1 text-xs" disabled={busy || !u.is_active} onClick={() => run(async () => { const r = await call({ action: 'reset', userId: u.id }); setSlip({ ...r, name: `${u.first_name} ${u.last_name}`, first: fiches[u.id]?.usual || String(u.first_name ?? '').split(/\s+/)[0], email: /\.invalid$/.test(u.email ?? '') ? '' : u.email ?? '', roles: (u.user_role ?? []).map((x) => x.role) }); })}>Nouveau code</Button>
                      <Button variant="ghost" className="!py-1 text-xs" disabled={busy} onClick={async () => { if (u.is_active && !(await askConfirm(`Désactiver le compte de ${u.first_name} ${u.last_name} ? La personne ne pourra plus se connecter ; ses saisies restent.`))) return; run(() => call({ action: 'active', userId: u.id, active: !u.is_active })); }}>{u.is_active ? 'Désactiver' : 'Réactiver'}</Button>
                      </>)}
                    </div>
                  </div>
                  {docsFor === u.id && <div className="mt-2 rounded-lg bg-slate-50 p-2"><StaffDocumentsButtons agent={f} headName={settings?.school?.headName} number={number(u)} /></div>}
                  {edit?.id === u.id && (
                    <div className="mt-2 rounded-xl bg-slate-50 p-3">
                      <AgentForm value={edit.value} onChange={(value) => setEdit({ ...edit, value })} withAccount={false} />
                      <p className="mt-2 text-xs text-slate-500">Le nom et la fonction dans l'ENT ne changent pas ici (compte de connexion) ; le reste de la fiche, oui.</p>
                      <div className="mt-3 flex gap-2">
                        <Button onClick={() => { const { email, ...rest } = edit.value; setFiches({ ...fiches, [u.id]: rest }); setEdit(null);
                          // nom ou prénom corrigé dans la fiche : le compte (listes, notes, bulletins) prend le même nom
                          const first = (rest.first ?? '').trim(); const last = (rest.last ?? '').trim();
                          if (first && last && (first !== u.first_name || last !== u.last_name)) run(async () => { const { error } = await supabase.from('app_user').update({ first_name: first, last_name: last }).eq('id', u.id); if (error) throw new Error(error.message); });
                        }}>Enregistrer la fiche</Button>
                        <Button variant="secondary" onClick={() => setEdit(null)}>Annuler</Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
