import React, { useEffect, useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import { supabase } from '../online/client.js';
import { fetchDocs } from '../online/docs.js';
import { printOnly } from '../print.js';
import { askConfirm } from './Dialogs.jsx';
import { lastSeen } from '../rules/logins.js';
import { lastPayment, hasPayments, lateCount } from '../familyFeesLookup.js';
import { sinceText } from '../rules/certFees.js';
import { activeSite } from '../site.js';
import { guardianPeople, findParent, withChild } from '../rules/parentAccounts.js';

// Comptes des parents (mise à jour 270) : un compte par responsable, relié à ses enfants. Le parent voit ce que
// voit son enfant (cours, travail à faire, notes publiées, vie scolaire) ; il n'écrit rien.
export default function ParentAccounts({ list, accountOf, call, settings, onChange }) {
  const [parents, setParents] = useState(null); const [links, setLinks] = useState({});
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [slips, setSlips] = useState(null);
  const load = async () => {
    try {
      const [{ data, error }, docs] = await Promise.all([
        supabase.from('app_user').select('id, first_name, last_name, email, login, must_change_code, last_login_at, user_role(role)').order('last_name'),
        fetchDocs('PARENT')]);
      if (error) throw new Error(error.message);
      setParents((data ?? []).filter((u) => (u.user_role ?? []).some((r) => r.role === 'PARENT')));
      setLinks(Object.fromEntries((docs ?? []).map((d) => [d.owner ?? d.key.slice(7), d.value?.children ?? []])));
    } catch (e) { setErr(`Lecture impossible (${e.message}). Avez-vous lancé la mise à jour 270 ?`); }
  };
  useEffect(() => { load(); }, []);

  const link = async (pid, childId, on = true) => {
    const children = withChild(links[pid] ?? [], childId, on);
    const { error } = await supabase.from('ent_doc').upsert({ key: `parent:${pid}`, kind: 'PARENT', owner: pid, value: { children } });
    if (error) throw new Error(error.message);
    setLinks((l) => ({ ...l, [pid]: children }));
  };
  const childrenOf = (u) => Object.entries(links).filter(([, c]) => c.includes(u.id)).map(([pid]) => parents.find((p) => p.id === pid)).filter(Boolean);

  const add = async (s, u, g) => {
    const found = findParent(parents, g);
    if (found) {
      if (!(await askConfirm(`${g.first} ${g.last} a déjà un compte (${found.login}). Le relier aussi à ${s.firstName} ?`))) return;
      setBusy(true); setErr('');
      try { await link(found.id, u.id); } catch (e) { setErr(e.message); }
      setBusy(false); return;
    }
    if (!(await askConfirm(`Créer le compte parent de ${g.first} ${g.last} (responsable de ${s.firstName} ${s.lastName}) ? Un identifiant et un code provisoire seront à remettre.`))) return;
    setBusy(true); setErr('');
    try {
      const r = await call({ action: 'create', first: g.first, last: g.last, role: 'PARENT', email: g.email, title: 'Parent' });
      await link(r.id, u.id);
      setSlips([{ ...r, name: `${g.first} ${g.last}`, child: `${s.firstName} ${s.lastName}` }]);
      await load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const unlink = async (p, s, u) => {
    if (!(await askConfirm(`Retirer ${s.firstName} du compte de ${p.first_name} ${p.last_name} ? Le compte reste ; il ne voit plus cet enfant.`))) return;
    setBusy(true); setErr('');
    try { await link(p.id, u.id, false); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const reset = async (p) => {
    setBusy(true); setErr('');
    try { const r = await call({ action: 'reset', userId: p.id }); setSlips([{ ...r, name: `${p.first_name} ${p.last_name}`, child: '' }]); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const url = window.location.href.split('#')[0];

  if (slips) return (
    <Card title="Fiche d'accès parent" fold={false} subtitle="À remettre en main propre">
      <div className="parent-slips"><div style={{ fontFamily: 'Poppins, sans-serif', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 0 }}>
        {slips.map((s) => (
          <div key={s.login} style={{ border: '1px dashed #000', margin: '-0.5px', padding: '8px 10px', fontSize: '11px', lineHeight: 1.4, breakInside: 'avoid', color: '#000' }}>
            <p style={{ fontWeight: 700 }}>{s.name}{s.child ? ` — parent de ${s.child}` : ''}</p>
            <p>{url.replace(/^https?:\/\//, '')}</p>
            <p>Identifiant <strong style={{ fontFamily: 'monospace', fontSize: 13 }}>{s.login}</strong> · Code <strong style={{ fontFamily: 'monospace', fontSize: 13 }}>{s.code}</strong></p>
            <p style={{ fontSize: 9 }}>Choisissez votre code à la première connexion. Code perdu : demandez-en un nouveau à l'école.</p>
          </div>
        ))}
      </div></div>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => printOnly('.parent-slips', 'size: A4 portrait; margin: 10mm;', 'Accès ENT — parents')}>Imprimer</Button>
        <Button variant="secondary" onClick={() => setSlips(null)}>Terminé</Button>
      </div>
      <p className="mt-2 text-xs text-amber-700">Imprimez maintenant : le code provisoire n'est plus affiché ensuite.</p>
    </Card>
  );

  return (
    <>
    {onChange && <FamilyFees settings={settings} onChange={onChange} />}
    <Card title="3. Comptes des parents" subtitle="Un compte par responsable (onglet 2 du modèle), relié à ses enfants. Le parent voit les cours, le travail à faire, les notes publiées et la vie scolaire de ses enfants ; il n'écrit rien.">
      {err && <p role="alert" className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{err}</p>}
      {!parents ? <p className="text-sm text-slate-600">{err ? '' : 'Chargement…'}</p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {list.map((s) => {
            const u = accountOf(s);
            const linked = u ? childrenOf(u) : [];
            const free = guardianPeople(s).filter((g) => !linked.some((p) => findParent([p], g)));
            return (
              <li key={`${s.lastName}-${s.firstName}`} className="py-2">
                <p className="font-medium text-slate-900">{s.lastName} {s.firstName}</p>
                {!u ? <p className="text-xs text-slate-500">Créez d'abord le compte de l'élève.</p> : (
                  <div className="mt-1 space-y-1">
                    {linked.map((p) => (
                      <p key={p.id} className="flex flex-wrap items-center gap-2 text-xs">
                        <span>{p.first_name} {p.last_name}</span><span className="font-mono">{p.login}</span>
                        {p.must_change_code ? <Badge tone="amber">code provisoire</Badge> : <Badge tone="green">{lastSeen(p.last_login_at)}</Badge>}
                        <button type="button" disabled={busy} onClick={() => reset(p)} className="text-navy-600 underline">Nouveau code</button>
                        <button type="button" disabled={busy} onClick={() => unlink(p, s, u)} className="text-red-700 underline">Retirer</button>
                      </p>
                    ))}
                    {free.map((g) => (
                      <Button key={`${g.last}-${g.first}`} variant="secondary" className="mr-2 !py-0.5 text-xs" disabled={busy} onClick={() => add(s, u, g)}>
                        ＋ {g.first} {g.last}{g.relation ? ` (${g.relation})` : ''}
                      </Button>
                    ))}
                    {!linked.length && !free.length && <p className="text-xs text-slate-500">Aucun responsable avec nom et prénom dans le modèle.</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
    </>
  );
}

// Interrupteur : à allumer seulement quand tous les paiements sont saisis (sinon des familles à jour paraîtraient en retard)
function FamilyFees({ settings, onChange }) {
  if (activeSite() !== 'TMV') return null;
  const on = Boolean(settings.familyFees); const last = lastPayment(); const n = hasPayments() ? lateCount(settings) : 0;
  const toggle = async () => {
    if (!on && !(await askConfirm(`Dernier paiement enregistré : ${sinceText(last) || 'aucun'}. Tous les paiements reçus depuis sont-ils saisis ? Sinon, des familles à jour verront « à régulariser ». ${n} élève(s) paraissent en retard de 2 mois ou plus.`))) return;
    onChange({ ...settings, familyFees: !on });
  };
  return (
    <Card title="Frais de scolarité montrés aux familles" subtitle="Le parent voit les paiements faits, ce qui reste dû et les échéances. À partir de 2 mois de retard, la demande de certificat de l'élève est bloquée.">
      <p className="text-sm">Dernier paiement enregistré : <strong>{sinceText(last) || 'aucun'}</strong> · {n} élève(s) en retard de 2 mois ou plus d'après la caisse.</p>
      <p className="mt-1 text-sm">{on ? <Badge tone="green">Visible par les familles</Badge> : <Badge tone="amber">Masqué</Badge>}</p>
      <Button className="mt-2" variant={on ? 'secondary' : 'primary'} disabled={!on && !hasPayments()} onClick={toggle}>{on ? 'Masquer aux familles' : 'Montrer aux familles'}</Button>
    </Card>
  );
}
