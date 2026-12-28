import React, { useEffect, useState } from 'react';
import { newCertRequest, sendCertRequest, loadCertRequests, STATUS_TEXT, OPEN } from '../online/certRequests.js';
import { validEmail } from '../rules/signatures.js';
import { sinceText } from '../rules/certFees.js';

// Portail élève : demander un certificat de scolarité (à retirer au secrétariat ou par e-mail) et suivre la demande.
const MAIL_KEY = 'ent-certif-mail';
const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '');

export default function CertificateRequest({ me, preview = false }) {
  const [delivery, setDelivery] = useState('PAPIER');
  const [email, setEmail] = useState(() => { try { return localStorage.getItem(MAIL_KEY) ?? ''; } catch { return ''; } });
  const [reason, setReason] = useState('');
  const [list, setList] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => loadCertRequests().then(setList);
  useEffect(() => { if (!preview) refresh(); }, [preview]);
  const open = list.filter((r) => OPEN.includes(r.status));
  const ok = delivery === 'PAPIER' || validEmail(email);
  const send = async () => {
    setBusy(true); setMsg(null);
    const r = await sendCertRequest(me.id, newCertRequest({ me, delivery, email, reason }));
    setBusy(false);
    if (r.error) { setMsg({ error: r.error }); return; }
    if (delivery === 'EMAIL') { try { localStorage.setItem(MAIL_KEY, email.trim()); } catch { /* rien */ } }
    setReason('');
    setMsg({ ok: delivery === 'EMAIL' ? 'Demande envoyée. Le certificat signé arrivera à cette adresse.' : 'Demande envoyée. Tu verras ici quand il sera prêt au secrétariat.' });
    refresh();
  };
  const radio = 'flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm';
  return (
    <div className="space-y-3">
      <section className="rounded-2xl bg-white p-4 shadow-soft">
        <h2 className="mb-1 font-display text-base font-semibold text-navy-900">Demander un certificat de scolarité</h2>
        <p className="mb-3 text-sm text-slate-600">Le certificat est signé par la Direction. Compte quelques jours.</p>
        {me.frais && <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">Frais de scolarité à régulariser depuis le {sinceText(me.frais.since)}. La demande sera possible après régularisation auprès du secrétariat.</p>}
        <div className="space-y-2">
          <label className={radio}><input type="radio" name="remise" checked={delivery === 'PAPIER'} onChange={() => setDelivery('PAPIER')} className="mt-1" /><span><strong>Je le récupère au secrétariat</strong><br /><span className="text-slate-500">Papier, tamponné.</span></span></label>
          <label className={radio}><input type="radio" name="remise" checked={delivery === 'EMAIL'} onChange={() => setDelivery('EMAIL')} className="mt-1" /><span><strong>Par e-mail</strong><br /><span className="text-slate-500">En PDF, signé et tamponné numériquement.</span></span></label>
          {delivery === 'EMAIL' && (
            <label className="block text-sm text-slate-700">Adresse e-mail (la tienne ou celle d'un parent)
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="adresse@exemple.com" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
            </label>
          )}
          <label className="block text-sm text-slate-700">Pour quoi faire ? (facultatif)
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ex. dossier de visa, Campus France" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2" />
          </label>
        </div>
        {msg?.error && <p className="mt-3 rounded-xl bg-red-50 p-2 text-sm text-red-800">{msg.error}</p>}
        {msg?.ok && <p className="mt-3 rounded-xl bg-emerald-50 p-2 text-sm text-emerald-800">{msg.ok}</p>}
        <button type="button" disabled={preview || busy || !ok || open.length >= 3 || Boolean(me.frais)} onClick={send}
          className="mt-3 w-full rounded-xl bg-navy-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Envoi…' : 'Envoyer la demande'}</button>
        {preview && <p className="mt-2 text-xs text-slate-500">Aperçu : rien n'est envoyé.</p>}
      </section>
      {list.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-soft">
          <h2 className="mb-2 font-display text-base font-semibold text-navy-900">Mes demandes</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {list.slice(0, 6).map((r) => (
              <li key={r.key} className="py-2">
                <span className="block font-medium">{STATUS_TEXT[r.status] ?? r.status}{r.status === 'ENVOYEE' && r.email ? ` à ${r.email}` : ''}</span>
                <span className="text-xs text-slate-500">Demandé le {fmt(r.createdAt)} · {r.delivery === 'EMAIL' ? 'par e-mail' : 'au secrétariat'}{r.note ? ` · ${r.note}` : ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
