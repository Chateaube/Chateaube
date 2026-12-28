import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import SignaturePad from './SignaturePad.jsx';
import { CertificateSheet, SIGNATORIES, signatoriesHere } from './Certificate.jsx';
import { loadSignatures, setOfficialSignature, setStamp, setBoth, addSignatureRequest, updateSignatureRequest } from '../signatureStore.js';
import { loadProfiles, profileKey } from '../profilesStore.js';
import { DOCUMENT_KINDS, DELIVERY, verificationCode, decisionErrors, validEmail } from '../rules/signatures.js';
import { inkToDataUrl } from '../image.js';
import { printOnly } from '../print.js';
import { ONLINE, supabase, FN_COMPTES } from '../online/client.js';
import { loadCertRequests, takeCertRequest, updateCertRequest, OPEN } from '../online/certRequests.js';
import { meLabel, loadMe } from '../identity.js';
import { askText } from './Dialogs.jsx';
import { certificatePdf, toBase64 } from '../pdf/certificatePdf.js';
import { CASH_ACCOUNTS, duesStatus } from './CollectPayment.jsx';
import { lateTuition, mustRefuse, refusalText } from '../rules/certFees.js';
import { formatAr } from '../rules/finance.js';
import { today } from '../clock.js';
import { activeSite } from '../site.js';

// frais de scolarité en retard de l'élève du document (même nom et même classe dans la caisse)
const foldName = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
function tuitionOf(profile, settings) {
  if (!settings || !profile) return null;
  try {
    const a = CASH_ACCOUNTS.find((x) => foldName(x.name) === foldName(`${profile.lastName} ${profile.firstName}`) && (!profile.cls || x.cls === profile.cls));
    return a ? lateTuition(duesStatus([a], settings, today(), 'ECOLAGE')[0]) : null;
  } catch { return null; }
}
function FeesNote({ late }) {
  if (!late) return <p className="mt-2 text-xs text-slate-500">Frais de scolarité : élève introuvable dans la caisse, vérifiez avant de signer.</p>;
  if (!late.months.length) return <p className="mt-2 text-xs text-emerald-700">Frais de scolarité à jour.</p>;
  return mustRefuse(late)
    ? <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm font-medium text-red-800">{late.months.length} mois de frais de scolarité en retard ({late.months.join(', ')} · {formatAr(late.amount)}) : à refuser.</p>
    : <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">1 mois en retard ({late.months.join(', ')}) : vous pouvez signer.</p>;
}

// Documents à signer : le secrétariat ou la vie scolaire demande, la Direction reçoit la demande
// (même absente, sur son téléphone) et signe numériquement, puis le document revient au secrétariat :
// imprimé et tamponné à la main, ou envoyé par e-mail avec le tampon numérique.

const inputCls = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const fmt = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const STATUS = { DEMANDEE: ['amber', 'à signer'], SIGNEE: ['green', 'signé'], REFUSEE: ['red', 'refusé'] };
const signatoryOf = (id) => SIGNATORIES.find((s) => s.id === id) ?? SIGNATORIES[0];
const WHO = { BUREAU: 'Secrétariat', VIE_SCOLAIRE: 'CPE', DIRECTION: 'Direction' };

/** Aperçu du document, signé ou non. */
function Sheet({ r, data, withStamp }) {
  const signed = r.status === 'SIGNEE';
  return (
    <div className="origin-top-left">
      {Array.from({ length: r.copies ?? 1 }).map((_, i) => (
        <React.Fragment key={i}>
          {i > 0 && <div className="cert-cut mx-[6mm] border-t-2 border-dashed border-slate-500" />}
          <CertificateSheet profile={r.profile} signatory={signatoryOf(r.signatory)} date={signed ? r.signedAt.slice(0, 10) : undefined}
            signatureUrl={signed ? r.signatureUrl : null} stampUrl={signed && withStamp ? data.stamp : null} bothUrl={signed && withStamp ? r.bothUrl : null} code={signed ? r.code : null} />
        </React.Fragment>
      ))}
    </div>
  );
}

/** Le PDF exact qui partira par e-mail (signature et tampon à leur place), ouvert dans un nouvel onglet. */
async function openPdf({ profile, signatory, signatureUrl, stampUrl, bothUrl, code = 'APERCU' }) {
  const tab = window.open('', '_blank');
  try {
    const bytes = await certificatePdf({ profile, signatory, date: new Date().toISOString().slice(0, 10), code, signatureUrl, stampUrl, bothUrl });
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    if (tab) tab.location.href = url; else window.location.assign(url);
  } catch { tab?.close(); window.alert('L\'aperçu du PDF n\'a pas pu être préparé. Rechargez la page.'); }
}
const SAMPLE = { lastName: 'NOM', firstName: 'Prénom', cls: '1re STMG', birthDate: '2009-01-01', sex: 'F', birthPlace: 'Tamatave' };

/* ---------- Direction : ma signature et le tampon ---------- */
function SignatureSetup({ me, data, refresh }) {
  const [draft, setDraft] = useState(null);
  const [redo, setRedo] = useState(false);
  const stampRef = useRef(null); const bothRef = useRef(null);
  const sigRef = useRef(null);
  const mine = data.officials[me.id];
  return (
    <Card title="Ma signature et le tampon" subtitle="Déposés une fois ; utilisés seulement quand vous validez un document">
      <div className="mb-4 rounded-xl bg-navy-50 p-3">
        <p className="text-sm font-semibold text-navy-900">Le plus simple : une seule image avec la signature et le tampon</p>
        <p className="text-xs text-slate-600">Posée telle quelle sur les certificats envoyés par e-mail. Les marges blanches sont retirées. Sur papier : la signature seule, vous tamponnez à la main.</p>
        {mine?.both && <img src={mine.both} alt="Signature et tampon" className="mt-2 h-28 rounded-lg bg-white object-contain p-1" />}
        <Button className="mt-2" onClick={() => bothRef.current.click()}>{mine?.both ? 'Changer l\'image' : 'Déposer signature + tampon'}</Button>
        <input ref={bothRef} type="file" accept="image/*" aria-label="Image signature et tampon" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const [both, signature, stamp] = await Promise.all([inkToDataUrl(f), inkToDataUrl(f, 'SIGNATURE'), inkToDataUrl(f, 'TAMPON')]); setBoth(me.id, { both, signature, stamp }); setRedo(false); refresh(); } catch { window.alert('Image illisible : essayez une photo JPG ou PNG.'); } }} />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500">Signature — {me.title.replace(',', '')}</p>
          {mine && !redo ? (
            <>
              <img src={mine.dataUrl} alt="Ma signature" className="h-24 w-full rounded-xl border border-slate-200 bg-white object-contain" />
              <button type="button" className="mt-1 text-xs font-medium text-navy-700" onClick={() => setRedo(true)}>Changer ma signature</button>
            </>
          ) : (
            <>
              {/* Le plus simple : signer sur une feuille blanche et la photographier de près */}
              <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white">
                <p className="px-4 text-center text-xs text-slate-600">Signez sur une feuille blanche, prenez-la en photo de près (bien éclairée) et déposez-la.</p>
              </div>
              <Button className="mt-2" onClick={() => sigRef.current.click()}>Déposer la photo de ma signature</Button>
              <input ref={sigRef} type="file" accept="image/*" aria-label="Photo de ma signature" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setOfficialSignature(me.id, await inkToDataUrl(f)); setRedo(false); refresh(); } }} />
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-xs font-medium text-navy-700">Ou signer à l'écran</summary>
                <div className="mt-2">
                  <SignaturePad onChange={setDraft} label="Signez au doigt ou à la souris" />
                  <Button className="mt-2" disabled={!draft} onClick={() => { setOfficialSignature(me.id, draft); setRedo(false); refresh(); }}>Enregistrer ma signature</Button>
                </div>
              </details>
            </>
          )}
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500">Tampon de l'établissement (pour les envois par e-mail)</p>
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white">
            {data.stamp ? <img src={data.stamp} alt="Tampon" className="h-20 object-contain" /> : <p className="px-4 text-center text-xs text-slate-500">Tamponnez une feuille blanche, prenez-la en photo de près et déposez-la ici.</p>}
          </div>
          <button type="button" className="mt-1 text-xs font-medium text-navy-500" onClick={() => stampRef.current.click()}>{data.stamp ? 'Changer le tampon' : 'Déposer le tampon'}</button>
          <input ref={stampRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setStamp(await inkToDataUrl(f)); refresh(); } }} />
        </div>
      </div>
      {(mine || data.stamp) && (
        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <p className="text-sm font-semibold text-slate-800">Aperçu : où vont la signature et le tampon</p>
          <div className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-2"><div className="w-[210mm] bg-white" style={{ zoom: 0.55 }}>
            <CertificateSheet profile={SAMPLE} signatory={me} date={new Date().toISOString().slice(0, 10)} signatureUrl={mine?.dataUrl ?? null} stampUrl={data.stamp} bothUrl={mine?.both} code="APERCU" />
          </div></div>
          <Button variant="secondary" className="mt-2 !py-1 text-xs" onClick={() => openPdf({ profile: SAMPLE, signatory: me, signatureUrl: mine?.dataUrl, stampUrl: data.stamp, bothUrl: mine?.both })}>Voir le PDF envoyé par e-mail</Button>
          <p className="mt-1 text-xs text-slate-500">Élève fictif. Mal placé ou trop pâle : reprenez la photo de plus près, sur fond blanc.</p>
        </div>
      )}
    </Card>
  );
}

/* ---------- Bureau / vie scolaire : nouvelle demande ---------- */
function NewRequest({ role, onDone }) {
  const profiles = useMemo(() => loadProfiles(), []);
  const [studentId, setStudentId] = useState('');
  const [signatory, setSignatory] = useState(signatoriesHere()[0].id);
  const [copies, setCopies] = useState(1);
  const [delivery, setDelivery] = useState('PAPIER');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const p = profiles.find((x) => x.id === studentId);
  const missing = p ? [!p.birthDate && 'date de naissance', !p.sex && 'sexe', !p.birthPlace && 'lieu de naissance'].filter(Boolean) : [];
  const ok = p && !missing.length && (delivery === 'PAPIER' || validEmail(email));
  return (
    <Card title="Demander une signature" subtitle="La Direction est prévenue et signe depuis son téléphone">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs text-slate-600">Document<select className={`mt-1 w-full ${inputCls}`} disabled><option>{DOCUMENT_KINDS.CERTIFICAT_SCOLARITE}</option></select></label>
        <label className="text-xs text-slate-600">Élève
          <select value={studentId} onChange={(e) => { setStudentId(e.target.value); const s = profiles.find((x) => x.id === e.target.value); setEmail(s?.guardians?.find((g) => g.email)?.email ?? ''); }} className={`mt-1 w-full ${inputCls}`}>
            <option value="">Choisir…</option>{profiles.map((x) => <option key={x.id} value={x.id}>{profileKey(x)} · {x.cls}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-600">Signataire
          <select value={signatory} onChange={(e) => setSignatory(e.target.value)} className={`mt-1 w-full ${inputCls}`}>{signatoriesHere().map((s) => <option key={s.id} value={s.id}>{s.title.replace(',', '')}</option>)}</select>
        </label>
        <label className="text-xs text-slate-600">Remise
          <select value={delivery} onChange={(e) => setDelivery(e.target.value)} className={`mt-1 w-full ${inputCls}`}>{Object.entries(DELIVERY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {delivery === 'EMAIL'
          ? <label className="text-xs text-slate-600">E-mail du destinataire<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`mt-1 w-full ${inputCls}`} /></label>
          : <label className="text-xs text-slate-600">Exemplaires<select value={copies} onChange={(e) => setCopies(Number(e.target.value))} className={`mt-1 w-full ${inputCls}`}><option value={1}>1</option><option value={2}>2</option></select></label>}
        <label className="text-xs text-slate-600">Motif (facultatif)<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ex. dossier de visa" className={`mt-1 w-full ${inputCls}`} /></label>
      </div>
      {missing.length > 0 && <p className="mt-2 text-xs text-amber-700">À compléter d'abord dans la fiche élève : {missing.join(', ')}.</p>}
      <Button className="mt-3" disabled={!ok} onClick={() => { addSignatureRequest({ kind: 'CERTIFICAT_SCOLARITE', profile: p, signatory, copies: delivery === 'EMAIL' ? 1 : copies, delivery, email: delivery === 'EMAIL' ? email.trim() : '', reason, requestedBy: role }); setStudentId(''); setReason(''); onDone(); }}>Envoyer à la Direction</Button>
    </Card>
  );
}

/* ---------- Vérifier un document ---------- */
function Verify({ data }) {
  const [code, setCode] = useState('');
  const c = code.trim().toUpperCase();
  const found = c.length >= 9 ? data.requests.find((r) => r.code === c) : null;
  return (
    <Card title="Vérifier un document" subtitle="Une administration ou une ambassade demande si un certificat est authentique">
      <input value={code} onChange={(e) => setCode(e.target.value)} aria-label="Code de vérification imprimé" placeholder="Réf. imprimée, ex. ABCD-2345" className={`w-full font-mono uppercase sm:w-64 ${inputCls}`} />
      {c.length >= 9 && (found
        ? <p className="mt-2 text-sm text-emerald-800">Authentique : {DOCUMENT_KINDS[found.kind]} de {profileKey(found.profile)} ({found.profile.cls}), signé le {fmt(found.signedAt)} par {signatoryOf(found.signatory).title.replace(',', '')}.</p>
        : <p className="mt-2 text-sm text-red-700">Aucun document signé avec ce code.</p>)}
    </Card>
  );
}

export default function SignaturesModule({ role, account, settings }) {
  const [data, setData] = useState(loadSignatures);
  const refresh = () => setData(loadSignatures());
  const isDirection = role === 'DIRECTION';
  // signataire connecté : en ligne, d'après le titre du compte (« Directrice adjointe » ou Cheffe d'établissement)
  const me = signatoryOf(ONLINE ? ((/adjoint/i.test(loadMe()?.title ?? '') || (SIGNATORIES[0].name && SIGNATORIES[0].name.toLowerCase().split(' ').every((w) => ` ${String(loadMe()?.name ?? '').toLowerCase()} `.includes(` ${w} `)))) && signatoriesHere().some((x) => x.id === 'ADJOINTE') ? 'ADJOINTE' : 'CHEFFE') : account?.id === 'u2' ? 'ADJOINTE' : 'CHEFFE');
  const [refusing, setRefusing] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const toSign = data.requests.filter((r) => r.status === 'DEMANDEE');
  const mine = isDirection ? toSign.filter((r) => r.signatory === me.id) : [];
  const others = isDirection ? toSign.filter((r) => r.signatory !== me.id) : [];
  const decide = (r, status) => {
    const signature = data.officials[me.id]?.dataUrl;
    const errs = decisionErrors({ role, status, signature, note });
    if (errs.length) { setError(errs.join(' ')); return; }
    setError('');
    const patch = status === 'SIGNEE'
      ? { status, signatory: me.id, signatureUrl: signature, bothUrl: data.officials[me.id]?.both ?? null, signedAt: new Date().toISOString(), code: verificationCode(r.id), signedBy: me.title.replace(',', '') }
      : { status, refusal: note, signedAt: new Date().toISOString() };
    updateSignatureRequest(r.id, patch);
    setRefusing(null); setNote(''); refresh();
    // en ligne, par e-mail : le PDF signé et tamponné part aussitôt
    if (status === 'SIGNEE' && r.delivery === 'EMAIL' && ONLINE) sendMail({ ...r, ...patch });
  };
  const print = (r, withStamp) => {
    setData({ ...data, printing: { id: r.id, withStamp } });
    setTimeout(() => {
      printOnly('.sig-print', 'size: A4 portrait; margin: 0;');
      updateSignatureRequest(r.id, withStamp ? { sentAt: new Date().toISOString() } : { printedAt: new Date().toISOString() });
      refresh();
    }, 50);
  };
  // envoi automatique : le PDF signé et tamponné est fabriqué ici, puis la fonction du serveur l'envoie (Brevo)
  const [sending, setSending] = useState(null);
  const sendMail = async (r) => {
    setSending(r.id); setError('');
    try {
      const pdf = await certificatePdf({ profile: r.profile, signatory: signatoryOf(r.signatory), date: r.signedAt.slice(0, 10), code: r.code, signatureUrl: r.signatureUrl, stampUrl: data.stamp, bothUrl: r.bothUrl });
      const { data: res, error: e } = await supabase.functions.invoke(FN_COMPTES, { body: { action: 'certificat', site: activeSite(), to: r.email, student: `${r.profile.lastName} ${r.profile.firstName}`, code: r.code, pdf: toBase64(pdf) } });
      let msg = res?.error; if (e && !msg) { try { msg = (await e.context?.json())?.error; } catch { /* rien */ } }
      if (e || res?.error) { setError(msg ?? 'Envoi impossible pour l\'instant.'); return; }
      updateSignatureRequest(r.id, { mailedAt: new Date().toISOString() }); refresh();
      // demande faite en ligne par l'élève : il voit « Envoyé par e-mail »
      if (r.demandeKey) { const d = (await loadCertRequests()).find((x) => x.key === r.demandeKey); if (d && OPEN.includes(d.status)) await updateCertRequest(d, { status: 'ENVOYEE', sentAt: new Date().toISOString() }); }
    } catch (err) { setError(err?.message === 'police introuvable' ? 'Le PDF n\'a pas pu être préparé (police). Rechargez la page.' : 'Le PDF n\'a pas pu être préparé.'); } finally { setSending(null); }
  };
  const mailto = (r) => `mailto:${r.email}?subject=${encodeURIComponent(`Certificat de scolarité — ${profileKey(r.profile)}`)}&body=${encodeURIComponent(`Bonjour,\n\nVeuillez trouver ci-joint le certificat de scolarité de ${r.profile.firstName} ${r.profile.lastName}, signé et tamponné.\nCode de vérification : ${r.code}\n\nLe secrétariat — Lycée Chateaubriand`)}`;
  const printing = data.printing && data.requests.find((r) => r.id === data.printing.id);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-navy-500">Certificats et attestations</p>
        <h1 className="text-2xl font-semibold text-navy-900">Documents à signer</h1>
        <p className="text-sm text-slate-500">{isDirection ? 'Les demandes du secrétariat et de la vie scolaire arrivent ici ; vous êtes prévenue dès qu\'une demande arrive.' : 'Demandez la signature de la Direction, même absente ; le document signé revient ici pour être imprimé et tamponné, ou envoyé par e-mail.'}</p>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {['DIRECTION', 'BUREAU'].includes(role) && <OnlineCertRequests role={role} onSigned={refresh} signer={isDirection ? me.id : null} settings={settings} />}

      {!isDirection && <NewRequest role={role} onDone={refresh} />}

      {isDirection && (
        <Card title={`À signer (${mine.length})`} subtitle={others.length ? `${others.length} autre(s) demande(s) adressée(s) à l'autre signataire` : undefined}>
          {mine.length === 0 && <p className="text-sm text-slate-500">Rien à signer.</p>}
          <div className="space-y-5">
            {mine.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-sm"><strong>{DOCUMENT_KINDS[r.kind]}</strong> — {profileKey(r.profile)} ({r.profile.cls}) · demandé par {WHO[r.requestedBy] ?? r.requestedBy} le {fmt(r.requestedAt)}{r.reason ? ` · ${r.reason}` : ''} · {DELIVERY[r.delivery]}</p>
                <div className="overflow-x-auto rounded-lg bg-slate-100 p-2"><div className="w-[210mm] bg-white" style={{ zoom: 0.6 }}><Sheet r={{ ...r, status: 'SIGNEE', signedAt: new Date().toISOString(), signatureUrl: data.officials[me.id]?.dataUrl, bothUrl: data.officials[me.id]?.both, code: 'APERCU' }} data={data} withStamp={r.delivery === 'EMAIL'} /></div></div>
                <p className="mt-1 text-xs text-slate-500">Aperçu avec votre signature{r.delivery === 'EMAIL' ? ' et le tampon' : ''}, tels qu'ils seront posés.{' '}
                  {r.delivery === 'EMAIL' && <button type="button" className="font-medium text-navy-700 underline" onClick={() => openPdf({ profile: r.profile, signatory: me, signatureUrl: data.officials[me.id]?.dataUrl, stampUrl: data.stamp, bothUrl: data.officials[me.id]?.both })}>Voir le PDF</button>}</p>
                <FeesNote late={tuitionOf(r.profile, settings)} />
                {refusing === r.id ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="Motif du refus" className={`min-w-[220px] flex-1 ${inputCls}`} />
                    <Button onClick={() => decide(r, 'REFUSEE')}>Refuser</Button><Button variant="secondary" onClick={() => setRefusing(null)}>Annuler</Button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button disabled={sending === r.id} onClick={() => decide(r, 'SIGNEE')}>{r.delivery === 'EMAIL' && ONLINE ? (sending === r.id ? 'Envoi…' : 'Signer et envoyer') : 'Signer'}</Button>
                    <Button variant={mustRefuse(tuitionOf(r.profile, settings)) ? 'primary' : 'secondary'} className={mustRefuse(tuitionOf(r.profile, settings)) ? '!bg-red-700' : ''}
                      onClick={() => { const late = tuitionOf(r.profile, settings); setRefusing(r.id); setNote(mustRefuse(late) ? refusalText(late) : ''); }}>Refuser…</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* « À signer » en premier ; la signature et le tampon (déposés une fois) restent repliés */}
      {isDirection && (
        <details className="rounded-2xl bg-white/70 p-2 shadow-soft">
          <summary className="cursor-pointer px-2 py-1.5 text-sm font-semibold text-slate-800">Ma signature et le tampon</summary>
          <div className="mt-2"><SignatureSetup me={me} data={data} refresh={refresh} /></div>
        </details>
      )}
      <Card title="Suivi des demandes">
        <ul className="divide-y divide-slate-100">
          {data.requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="font-medium text-slate-900">{DOCUMENT_KINDS[r.kind]} — {profileKey(r.profile)}</span> <Badge tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Badge>
                <span className="block text-xs text-slate-500">Demandé le {fmt(r.requestedAt)} par {WHO[r.requestedBy] ?? r.requestedBy} · {signatoryOf(r.signatory).title.replace(',', '')} · {DELIVERY[r.delivery]}{r.email ? ` (${r.email})` : ''}
                  {r.code ? ` · code ${r.code}` : ''}{r.mailedAt ? ` · envoyé par e-mail le ${fmt(r.mailedAt)}` : ''}{r.printedAt ? ` · imprimé le ${fmt(r.printedAt)}` : ''}{r.sentAt ? ` · PDF préparé le ${fmt(r.sentAt)}` : ''}</span>
                {r.status === 'REFUSEE' && <span className="block text-xs text-red-700">Motif : {r.refusal}</span>}
              </span>
              {r.status === 'SIGNEE' && (
                <span className="flex flex-wrap gap-2">
                  <Button variant="secondary" className="!py-1 text-xs" onClick={() => print(r, false)}>Imprimer (à tamponner)</Button>
                  {r.delivery === 'EMAIL' && ONLINE && <Button className="!py-1 text-xs" disabled={sending === r.id} onClick={() => sendMail(r)}>{sending === r.id ? 'Envoi…' : r.mailedAt ? 'Renvoyer par e-mail' : 'Envoyer par e-mail'}</Button>}
                  {r.delivery === 'EMAIL' && <Button className="!py-1 text-xs" onClick={() => print(r, true)}>{ONLINE ? 'PDF à la main' : '1. PDF avec tampon'}</Button>}
                  {r.delivery === 'EMAIL' && !ONLINE && <a href={mailto(r)} className="rounded-lg bg-navy-500 px-3 py-1 text-xs font-medium text-white">2. Écrire l'e-mail</a>}
                </span>
              )}
            </li>
          ))}
          {data.requests.length === 0 && <li className="py-2 text-sm text-slate-500">Aucune demande pour l'instant.</li>}
        </ul>
        {!ONLINE && data.requests.some((r) => r.delivery === 'EMAIL') && <p className="mt-2 text-xs text-slate-500">Démonstration : enregistrez le PDF (« Enregistrer au format PDF » dans la fenêtre d'impression), puis joignez-le à l'e-mail. Avec le serveur, le PDF signé et tamponné part tout seul à l'adresse indiquée.</p>}
      </Card>

      <Verify data={data} />

      <div className="hidden"><div className="sig-print">{printing && <div className="bg-white"><Sheet r={printing} data={data} withStamp={data.printing.withStamp} /></div>}</div></div>
    </div>
  );
}

/* ---------- Demandes faites en ligne par les élèves (Direction et secrétariat) ---------- */
// Le premier qui clique « Je m'en occupe » prend la demande ; elle part ensuite à la signature comme les autres.
export function OnlineCertRequests({ role, onSigned, signer = null, settings = null }) {
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState('');
  const by = meLabel(role === 'DIRECTION' ? 'DIRECTION' : 'BUREAU');
  const refresh = () => loadCertRequests().then(setList);
  useEffect(() => { if (ONLINE) { refresh(); const t = setInterval(refresh, 120000); return () => clearInterval(t); } return undefined; }, []);
  if (!ONLINE || !list) return null;
  const shown = list.filter((r) => OPEN.includes(r.status) || r.status === 'PRETE');
  const fresh = shown.filter((r) => r.status === 'NOUVELLE').length;
  const act = async (r, patch, done) => {
    const ok = await updateCertRequest(r, patch);
    setMsg(ok ? done ?? '' : 'Quelqu\'un vient de modifier cette demande : voici la version à jour.');
    refresh();
  };
  const take = async (r) => { const ok = await takeCertRequest(r, by); setMsg(ok ? '' : 'Un collègue s\'en occupe déjà.'); refresh(); };
  const toSignature = (r) => {
    const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
    const p = loadProfiles().find((x) => fold(profileKey(x)) === fold(`${r.lastName} ${r.firstName}`));
    if (!p) { setMsg(`Fiche introuvable pour ${r.lastName} ${r.firstName} (${r.cls}) : faites la demande à la main ci-dessous.`); return; }
    const missing = [!p.birthDate && 'date de naissance', !p.sex && 'sexe', !p.birthPlace && 'lieu de naissance'].filter(Boolean);
    if (missing.length) { setMsg(`À compléter d'abord dans la fiche de l'élève : ${missing.join(', ')}.`); return; }
    const s = addSignatureRequest({ kind: 'CERTIFICAT_SCOLARITE', profile: p, signatory: signer ?? signatoriesHere()[0].id, copies: 1, delivery: r.delivery, email: r.email ?? '', reason: [r.reason, 'demande en ligne de l\'élève'].filter(Boolean).join(' · '), requestedBy: role, demandeKey: r.key });
    act(r, { signatureId: s.id }, signer ? 'Prêt : vérifiez le certificat ci-dessous (« À signer »), puis « Signer et envoyer ».' : 'Envoyé à la Direction pour signature.');
    onSigned?.();
  };
  return (
    <Card title={`Demandes des élèves en ligne${fresh ? ` (${fresh} nouvelle${fresh > 1 ? 's' : ''})` : ''}`}
      subtitle="Certificats de scolarité demandés depuis le portail des élèves. Le premier qui s'en occupe la prend.">
      {msg && <p className="mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">{msg}</p>}
      {!shown.length ? <p className="text-sm text-slate-500">Aucune demande en cours.</p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {shown.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-[220px] flex-1">
                <strong>{r.lastName} {r.firstName}</strong> ({r.cls}) · {r.delivery === 'EMAIL' ? `par e-mail (${r.email})` : 'à retirer au secrétariat'}
                <span className="block text-xs text-slate-500">Demandé le {fmt(r.createdAt)}{r.reason ? ` · ${r.reason}` : ''}{r.takenBy ? ` · pris par ${r.takenBy}` : ''}{r.signatureId ? ' · envoyé à la signature' : ''}</span>
                {(() => { const late = tuitionOf({ lastName: r.lastName, firstName: r.firstName, cls: r.cls }, settings); return late?.months.length ? <span className={`block text-xs font-medium ${mustRefuse(late) ? 'text-red-700' : 'text-amber-700'}`}>Frais de scolarité : {late.months.length} mois en retard ({late.months.join(', ')}){mustRefuse(late) ? ' — à refuser' : ''}</span> : null; })()}
              </span>
              {r.status === 'NOUVELLE' && <Button className="!py-1 text-xs" onClick={() => take(r)}>Je m'en occupe</Button>}
              {r.status === 'EN_COURS' && !r.signatureId && <Button className="!py-1 text-xs" onClick={() => toSignature(r)}>{signer ? 'Préparer le certificat' : 'Faire signer'}</Button>}
              {r.status === 'EN_COURS' && r.delivery === 'PAPIER' && <Button variant="secondary" className="!py-1 text-xs" onClick={() => act(r, { status: 'PRETE', readyAt: new Date().toISOString() })}>Prêt au secrétariat</Button>}
              {r.status === 'EN_COURS' && r.delivery === 'EMAIL' && <Button variant="secondary" className="!py-1 text-xs" onClick={() => act(r, { status: 'ENVOYEE', sentAt: new Date().toISOString() })}>Envoyé par e-mail</Button>}
              {r.status === 'PRETE' && <Button variant="secondary" className="!py-1 text-xs" onClick={() => act(r, { status: 'REMISE', handedAt: new Date().toISOString() })}>Remis à l'élève</Button>}
              {OPEN.includes(r.status) && <button type="button" className="text-xs text-red-700" onClick={async () => { const late = tuitionOf({ lastName: r.lastName, firstName: r.firstName, cls: r.cls }, settings); const note = await askText('Motif (montré à l\'élève)', { initial: mustRefuse(late) ? refusalText(late) : '' }); if (note) act(r, { status: 'REFUSEE', note: note.slice(0, 200) }); }}>Refuser</button>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Direction et secrétariat en ligne : relit les demandes des élèves toutes les 3 minutes (pour la cloche). */
export function CertRequestsWatch() {
  useEffect(() => { if (!ONLINE) return undefined; const run = () => { loadCertRequests().catch(() => {}); }; run(); const t = setInterval(run, 180000); return () => clearInterval(t); }, []);
  return null;
}
