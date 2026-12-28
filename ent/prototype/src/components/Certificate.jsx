import React, { useState } from 'react';
import { Button } from './ui.jsx';
import logo from '../assets/logo-chateaubriand.png';
import { accord, schoolYearOf, classLongName, frDate } from '../rules/documents.js';
import { printOnly } from '../print.js';
import { addSignatureRequest } from '../signatureStore.js';
import { today } from '../clock.js';
import { brand, BRANDS } from '../siteBrand.js';
import { activeSite } from '../site.js';

// Certificat de scolarité selon la matrice de l'établissement : une demi-page A4,
// imprimé en 1 ou 2 exemplaires selon la demande de l'élève (2 exemplaires = une page découpée).
const TODAY = today();

// Signataires possibles (Direction)
export const SIGNATORIES = [
  { id: 'ADJOINTE', intro: 'Sheena LO, Directrice Adjointe de Chateaubriand', title: 'La Directrice Adjointe,', name: 'Sheena LO' },
  { id: 'CHEFFE', intro: 'Cheffe d\'établissement de Chateaubriand', title: 'La Cheffe d\'Établissement,', name: '' },
];
// Signataires du site ouvert : à Tana, seule la Cheffe d'établissement (Mme Ratsimbazafy, cheffe des deux sites) ;
// la Directrice adjointe l'est à Tamatave seulement.
export const signatoriesHere = () => (activeSite() === 'TANA' ? SIGNATORIES.filter((s) => s.id === 'CHEFFE') : SIGNATORIES);

// les deux sites, celui du document en premier
const SITES = [brand(), ...Object.values(BRANDS).filter((b) => b !== brand())].map((b) => ['LYCÉE CHATEAUBRIAND', b.address, b.phone, b.mail]);

// Avec signatureUrl : document signé numériquement par la Direction ; stampUrl : tampon numérique
// (envoi par e-mail) ; sur papier, le secrétariat tamponne à la main. Le code permet de vérifier le document.
/** Texte du certificat : le même pour la page imprimée et pour le PDF envoyé par e-mail. */
export function certificateText({ profile: p, signatory = signatoriesHere()[0], date = TODAY, code }) {
  const y = schoolYearOf(TODAY);
  return {
    sites: SITES,
    tagline: ['Une scolarité basée sur', 'les programmes français depuis 1994'],
    dateLine: `${brand().city}, le ${frDate(date)}`,
    title: 'CERTIFICAT DE SCOLARITÉ',
    intro: `Je soussignée, ${signatory.intro}, certifie que :`,
    name: `${p.lastName}\u00a0\u00a0\u00a0${p.firstName}`,
    birth: `${accord(p.sex, 'Né', 'Née')} le ${frDate(p.birthDate) || '…'}${p.birthPlace ? `, à ${p.birthPlace}` : ''}`,
    body: `est régulièrement ${accord(p.sex, 'inscrit', 'inscrite')} au sein de notre établissement en classe de ${classLongName(p.cls)} pour l'année scolaire ${y} – ${y + 1} et est ${accord(p.sex, 'assidu', 'assidue')} aux cours.`,
    closing: 'Pour servir et faire valoir ce que de droit.',
    signTitle: signatory.title, signName: signatory.name || '',
    codeLine: code ? `Signé numériquement le ${frDate(date)} · code de vérification ${code} · authenticité vérifiable auprès de l'établissement` : '',
  };
}

export function CertificateSheet({ profile: p, signatory = signatoriesHere()[0], signatureUrl, stampUrl, bothUrl, code, date = TODAY }) {
  const t = certificateText({ profile: p, signatory, date, code });
  return (
    <div className="certificate relative grid h-[148mm] w-full max-w-[210mm] grid-cols-[34%_1fr] gap-6 bg-white px-[10mm] py-[8mm] text-[11.5px] leading-snug text-black"
      style={{ fontFamily: 'Poppins, sans-serif' }}>
      <div className="flex flex-col">
        <img src={logo} alt="Lycée Chateaubriand" className="w-[52mm]" />
        <p className="mt-8 text-[9.5px]">{t.tagline[0]}<br />{t.tagline[1]}</p>
        {t.sites.map(([n, a, tel, m]) => (
          <p key={a} className="mt-6 text-[9.5px] leading-tight text-navy-700">{n}<br />{a}<br />{tel}<br />{m}</p>
        ))}
      </div>
      <div className="flex flex-col">
        <p className="text-right">{t.dateLine}</p>
        <h2 className="mt-12 text-center text-[15px] font-bold tracking-wide">{t.title}</h2>
        <p className="mt-6 text-justify">{t.intro}</p>
        <p className="mt-4 text-center font-bold">{t.name}</p>
        <p className="text-center font-bold">{t.birth}</p>
        <p className="mt-4 text-justify">{t.body}</p>
        <p className="mt-3">{t.closing}</p>
        <div className="relative mt-auto self-end pr-6 text-left">
          <p>{t.signTitle}</p>
          {/* le tampon recouvre en partie la signature (mêmes mesures que pdf/certificatePdf.js) */}
          {bothUrl ? <img src={bothUrl} alt="Signature et tampon" className="h-[27mm] max-w-[55mm] object-contain object-left" style={{ mixBlendMode: 'multiply' }} />
            : stampUrl ? (
              <div className="relative h-[27mm] w-[55mm]">
                <img src={stampUrl} alt="Tampon" className="absolute left-[10mm] top-0 h-[27mm] max-w-[45mm] object-contain object-left" style={{ mixBlendMode: 'multiply' }} />
                {signatureUrl && <img src={signatureUrl} alt="Signature" className="absolute left-0 top-[4mm] h-[19mm] max-w-[45mm] object-contain object-left" style={{ mixBlendMode: 'multiply' }} />}
              </div>
            ) : signatureUrl && <img src={signatureUrl} alt="Signature" className="h-[15mm] max-w-[45mm] object-contain object-left" style={{ mixBlendMode: 'multiply' }} />}
          <p><strong>{t.signName || ' '}</strong></p>
        </div>
      </div>
      {code && <p className="absolute inset-x-[10mm] bottom-[3mm] text-center text-[8px] leading-tight text-slate-600">{t.codeLine}</p>}
    </div>
  );
}

/** Bouton « Certificat de scolarité » : signataire, 1 ou 2 exemplaires, aperçu puis impression. */
export function CertificateButton({ profile, role = 'BUREAU' }) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  const [copies, setCopies] = useState(1);
  const [sig, setSig] = useState(signatoriesHere()[0].id);
  const signatory = SIGNATORIES.find((s) => s.id === sig);
  const missing = [!profile.birthDate && 'date de naissance', !profile.sex && 'sexe (né / née)', !profile.birthPlace && 'lieu de naissance'].filter(Boolean);
  return (
    <>
      <Button variant="secondary" className="!py-1 text-xs" onClick={() => setOpen(true)}>Certificat de scolarité</Button>
      {open && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4" role="dialog" aria-label="Certificat de scolarité" onClick={() => setOpen(false)}>
          <div className="mx-auto max-w-[820px]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3 text-sm">
              <label className="flex items-center gap-2">Exemplaires
                <select value={copies} onChange={(e) => setCopies(Number(e.target.value))} className="rounded-lg border border-slate-200 px-2 py-1"><option value={1}>1</option><option value={2}>2</option></select>
              </label>
              <label className="flex items-center gap-2">Signataire
                <select value={sig} onChange={(e) => setSig(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1">
                  {signatoriesHere().map((s) => <option key={s.id} value={s.id}>{s.title.replace(',', '')}</option>)}
                </select>
              </label>
              <span className="flex gap-2">
                <Button onClick={() => printOnly('.cert-print', 'size: A4 portrait; margin: 0;')}>Imprimer</Button>
                {asked ? <span className="self-center text-xs text-emerald-700">Demande envoyée à la Direction (Documents à signer)</span>
                  : <Button variant="secondary" disabled={missing.length > 0} onClick={() => { addSignatureRequest({ kind: 'CERTIFICAT_SCOLARITE', profile, signatory: sig, copies, delivery: 'PAPIER', requestedBy: role }); setAsked(true); }}>Faire signer par la Direction</Button>}
                <Button variant="secondary" onClick={() => setOpen(false)}>Fermer</Button>
              </span>
              {missing.length > 0 && <p className="w-full text-xs text-amber-700">À compléter dans la fiche : {missing.join(', ')}.</p>}
            </div>
            <div className="cert-print bg-white">
              <CertificateSheet profile={profile} signatory={signatory} />
              {copies === 2 && (<><div className="cert-cut mx-[6mm] border-t-2 border-dashed border-slate-500" /><CertificateSheet profile={profile} signatory={signatory} /></>)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
