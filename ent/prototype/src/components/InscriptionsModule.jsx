import React, { useMemo, useState } from 'react';
import { siteName, activeSite } from '../site.js';
import { currentStudents } from '../importStore.js';
import { logActivity } from '../activityStore.js';
import { Avatar, Badge, Button, Card, Icon, Stat, Tel } from './ui.jsx';
import { PREREGISTRATIONS, PREREG_SOURCES, ENROLL_CLASSES, LANGUAGES, RELATIONS } from '../data/enrollment.js';
import {
  PREREG_STEPS, PREREG_OTHER, nextPreregStep, nextClass, validateProfile, accountsFor, schoolLogins, missingDocuments, documentsFor, nextMatricule,
  SCHOOL_SYSTEMS, DNB_STATUS, schoolDirectory, knownSchool,
} from '../rules/enrollment.js';
import { loadProfiles, saveProfiles, profileKey } from '../profilesStore.js';
import { loadRequests, updateOnlinePrereg, loadCampaign, saveCampaign } from '../requestsStore.js';
import { campaignOpen } from '../rules/enrollment.js';
import { NATIONALITY_CHOICES, nationalityLabels, toggleNationality, hasOtherNationality } from '../rules/enrollment.js';
import { PhotoInput, DocumentThumb } from './PhotoInput.jsx';
import { firstNames, usualFirstName, foldName as fold, formatFirstName, formatLastName } from '../rules/names.js';
import { RequestsTab } from './FamilyRequests.jsx';
import { seniority } from '../rules/documents.js';
import { SPECIALTIES, SPECIALTY_COUNT } from '../rules/bulletin.js';
import { CertificateButton } from './Certificate.jsx';
import ScreenTabs from './ScreenTabs.jsx';
import StudentList from './StudentList.jsx';
import StudentTimeline from './StudentTimeline.jsx';
import FollowUpsModule from './FollowUpsModule.jsx';
import { takeIntent } from '../navIntent.js';
import { FicheView, SignatureCompare, FICHE_YEAR, FICHE_PAPER } from './FicheSignaletique.jsx';
import { ficheOf, saveFiche } from '../ficheStore.js';
import { today } from '../clock.js';
import { askConfirm, tell } from './Dialogs.jsx';
import { CASH_ACCOUNTS } from './CollectPayment.jsx';
import { loadStudentLock, saveStudentLock } from '../rules/studentLock.js';
import { loadMe } from '../identity.js';
import { AUTHORIZATIONS, exitCode } from '../data/family.js';
import { usePersistent } from '../persist.js';
import { SIBLINGS_KEY } from '../siblingsStore.js';
import { siblingIdsOf, linkSiblings, unlinkSibling } from '../rules/siblings.js';
import { parseIneList, matchIne } from '../rules/ine.js';
import { ONLINE } from '../online/client.js';
import { fetchDoc, fetchDocs, saveDoc, setBase } from '../online/docs.js';
import { mergeStudentInCarnet } from '../rules/studentMerge.js';
const EXIT_OPTIONS = AUTHORIZATIONS.find((a) => a.id === 'SORTIE').options;

// Inscriptions (Bureau et Direction) : pré-inscriptions, inscription ou réinscription avec
// création de la fiche élève, puis création des comptes de l'ENT.

const inputCls = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const fmt = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const ALL_STEPS = [...PREREG_STEPS, ...PREREG_OTHER];
const stepLabel = (id) => ALL_STEPS.find((s) => s.id === id)?.label ?? id;
const TONE = { DEMANDE: 'slate', DOSSIER: 'navy', ENTRETIEN: 'violet', ACCEPTEE: 'green', INSCRITE: 'green', ATTENTE: 'amber', REFUSEE: 'red' };

const emptyGuardian = () => ({ name: '', relation: 'Mère', phone: '', email: '', whatsapp: true, payer: false });
const emptyProfile = () => ({
  lastName: '', firstName: '', sex: 'F', birthDate: '', birthPlace: '', nationalities: ['MG'], cls: '6e', lv1: 'Anglais', lv2: 'Espagnol',
  enteredOn: today(), previousSchool: '', guardians: [{ ...emptyGuardian(), payer: true }], health: { allergies: '', emergency: '' },
  authorizations: { image: true, exit: EXIT_OPTIONS[2] }, documents: [],
});

/* ---------- Pré-inscriptions ---------- */
/** Dates de la campagne de pré-inscription en ligne (modifiables par la Direction). */
function CampaignCard({ canEdit }) {
  const [c, setC] = useState(loadCampaign);
  const today = new Date().toISOString().slice(0, 10);
  const set = (patch) => { const next = { ...c, ...patch }; setC(next); saveCampaign(next); };
  const open = campaignOpen(c, today);
  return (
    <Card title={`Pré-inscriptions en ligne ${c.year}`} subtitle="Formulaire public (site de l'école, Facebook, communauté WhatsApp)"
      action={<Badge tone={open ? 'green' : 'slate'}>{open ? 'ouvertes' : 'fermées'}</Badge>}>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="text-xs text-slate-600">Ouverture<input type="date" disabled={!canEdit} value={c.opens} onChange={(e) => set({ opens: e.target.value })} className={`mt-1 block ${inputCls}`} /></label>
        <label className="text-xs text-slate-600">Fermeture<input type="date" disabled={!canEdit} value={c.closes} onChange={(e) => set({ closes: e.target.value })} className={`mt-1 block ${inputCls}`} /></label>
        {canEdit && !open && <Button variant="secondary" onClick={() => set({ opens: today, closes: c.closes > today ? c.closes : `${Number(today.slice(0, 4)) + 1}-07-16` })}>Ouvrir dès aujourd'hui</Button>}
        {canEdit && open && <Button variant="secondary" onClick={() => set({ closes: new Date(Date.now() - 864e5).toISOString().slice(0, 10) })}>Fermer maintenant</Button>}
        {!canEdit && <p className="text-xs text-slate-500">Dates fixées par la Direction.</p>}
      </div>
    </Card>
  );
}

function PreregTab({ items, setItems, onConvert, canEdit }) {
  const [draft, setDraft] = useState(null);
  const set = (id, patch) => setItems(items.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const columns = [...PREREG_STEPS.filter((s) => s.id !== 'INSCRITE'), ...PREREG_OTHER];
  return (
    <div className="space-y-5">
      <CampaignCard canEdit={canEdit} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Demandes en cours" value={items.filter((p) => !['INSCRITE', 'REFUSEE'].includes(p.status)).length} />
        <Stat label="Entretiens à faire" value={items.filter((p) => p.status === 'ENTRETIEN').length} tone="amber" />
        <Stat label="Acceptées, à inscrire" value={items.filter((p) => p.status === 'ACCEPTEE').length} tone="green" />
        <Stat label="Liste d'attente" value={items.filter((p) => p.status === 'ATTENTE').length} tone="red" />
      </div>
      <div className="flex justify-end">
        <Button onClick={() => setDraft({ child: '', cls: '6e', previousSchool: '', contact: '', phone: '', source: 'Bouche-à-oreille' })}>＋ Nouvelle pré-inscription</Button>
      </div>
      {draft && (
        <Card title="Nouvelle pré-inscription" subtitle="Premier contact d'une famille : une fiche légère, complétée à l'inscription">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[['child', 'Nom et prénom de l\'enfant'], ['previousSchool', 'Établissement actuel de l\'enfant'], ['contact', 'Responsable'], ['phone', 'Téléphone / WhatsApp', 'tel']].map(([k, l, type]) => (
              <label key={k} className="text-xs text-slate-600">{l}
                <input type={type ?? 'text'} inputMode={type === 'tel' ? 'tel' : undefined} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} className={`mt-1 w-full ${inputCls}`} />
              </label>
            ))}
            <label className="text-xs text-slate-600">Connu par
              <select value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
                {PREREG_SOURCES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-600">Classe demandée
              <select value={draft.cls} onChange={(e) => setDraft({ ...draft, cls: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
                {ENROLL_CLASSES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">Le reste (date de naissance, e-mail, pièces, santé…) se complète à l'inscription.</p>
          <div className="mt-3 flex gap-2">
            <Button disabled={!draft.child.trim() || !draft.contact.trim() || !draft.phone.trim()}
              onClick={() => { setItems([{ ...draft, id: `p${Date.now()}`, receivedOn: today(), status: 'DEMANDE' }, ...items]); setDraft(null); }}>Enregistrer</Button>
            <Button variant="secondary" onClick={() => setDraft(null)}>Annuler</Button>
          </div>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {columns.map((col) => {
          const list = items.filter((p) => p.status === col.id);
          return (
            <section key={col.id} className="min-w-0 rounded-2xl bg-slate-100/70 p-3">
              <p className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-700">{col.label}<Badge tone={TONE[col.id]}>{list.length}</Badge></p>
              <ul className="space-y-2">
                {list.map((p) => {
                  const next = nextPreregStep(p.status);
                  return (
                    <li key={p.id} className="rounded-xl bg-white p-3 text-sm shadow-soft">
                      <p className="font-semibold text-slate-900">{p.child} {p.online && <Badge tone="violet">en ligne</Badge>}</p>
                      <p className="text-xs text-slate-500">{p.cls} demandée · reçue le {fmt(p.receivedOn)}{p.previousSchool ? ` · vient de ${p.previousSchool}` : ''}</p>
                      <p className="mt-1 text-xs text-slate-600">{p.contact} · {p.phone || p.email}{p.source ? ` · connu par : ${p.source.toLowerCase()}` : ''}</p>
                      {p.message && <p className="mt-1 text-xs italic text-slate-600">« {p.message} »</p>}
                      {p.documents?.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{p.documents.map((d, k) => <DocumentThumb key={k} doc={d} title={d.label} />)}</div>}
                      {p.interview && <p className="mt-1 text-xs text-violet-700">{p.interview}</p>}
                      {p.note && <p className="mt-1 text-xs text-amber-700">{p.note}</p>}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {next && <Button variant="secondary" className="!px-2.5 !py-0.5 text-xs" onClick={() => set(p.id, { status: next })}>→ {stepLabel(next)}</Button>}
                        {p.status === 'ACCEPTEE' && <Button className="!px-2.5 !py-0.5 text-xs" onClick={() => onConvert(p)}>Inscrire</Button>}
                        {!['ATTENTE', 'REFUSEE'].includes(p.status) && <Button variant="ghost" className="!px-2 !py-0.5 text-xs" onClick={() => set(p.id, { status: 'ATTENTE' })}>Attente</Button>}
                        {p.status !== 'REFUSEE' && <Button variant="ghost" className="!px-2 !py-0.5 text-xs text-red-700" onClick={() => set(p.id, { status: 'REFUSEE' })}>Refuser</Button>}
                        {['ATTENTE', 'REFUSEE'].includes(p.status) && <Button variant="ghost" className="!px-2 !py-0.5 text-xs" onClick={() => set(p.id, { status: 'DOSSIER' })}>Rouvrir</Button>}
                      </div>
                    </li>
                  );
                })}
                {list.length === 0 && <li className="px-1 text-xs text-slate-400">Aucune</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Formulaire : fiche élève ---------- */
function Field({ label, children, className = '' }) {
  return <label className={`block text-xs text-slate-600 ${className}`}>{label}<div className="mt-1">{children}</div></label>;
}

function ProfileForm({ initial, kind, onSave, onCancel, role }) {
  const [p, setP] = useState(initial);
  const [speUnlocked, setSpeUnlocked] = useState(false);
  const [tried, setTried] = useState(false);
  const all = validateProfile(p, { kind: kind === 'INSCRIPTION' ? 'INSCRIPTION' : 'REINSCRIPTION' });
  // corriger une fiche existante (« Compléter la fiche ») : seuls nom, prénom et classe bloquent ; le reste
  // (responsables, nationalité, date de naissance…) est signalé « à compléter » sans empêcher d'enregistrer
  const blocking = (e) => /Nom et prénom|Classe obligatoire/.test(e);
  // élève inscrit puis parti (souvent avant la rentrée) : fiche pour la caisse seulement, nom, classe et date de départ suffisent
  const [gone, setGone] = useState(Boolean(initial.leftOn));
  const light = kind === 'COMPLETER' || gone;
  const errors = [...(light ? all.filter(blocking) : all), ...(gone && !p.leftOn ? ['Date de départ obligatoire.'] : [])];
  const toComplete = kind === 'COMPLETER' ? all.filter((e) => !blocking(e)) : [];
  const set = (patch) => setP({ ...p, ...patch });
  const setG = (i, patch) => set({ guardians: p.guardians.map((g, k) => (k === i ? { ...g, ...patch } : patch.payer ? { ...g, payer: false } : g)) });
  const toggleDoc = (id) => set({ documents: p.documents.includes(id) ? p.documents.filter((d) => d !== id) : [...p.documents, id] });
  const input = (k, extra = {}) => <input value={p[k]} onChange={(e) => set({ [k]: e.target.value })} className={`w-full ${inputCls}`} {...extra} />;
  // écoles d'origine déjà rencontrées : proposées à la saisie, avec leur système
  const directory = useMemo(() => schoolDirectory([...loadProfiles(), ...PREREGISTRATIONS, ...loadRequests().prereg ?? []]), []);
  const known = knownSchool(directory, p.previousSchool);
  const setSchool = (name) => { const k = knownSchool(directory, name); set({ previousSchool: name, ...(k?.system && !p.previousSystem ? { previousSystem: k.system } : {}) }); };
  const isNew = kind === 'INSCRIPTION';
  return (
    <div className="space-y-5">
      <Card title={kind === 'REINSCRIPTION' ? `Réinscription 2027-2028 — ${p.firstName} ${p.lastName}` : kind === 'COMPLETER' ? `Compléter la fiche — ${p.firstName} ${p.lastName}` : 'Inscription — nouvelle fiche élève'}
        subtitle={kind === 'INSCRIPTION' ? 'Toutes les informations de l\'élève, réutilisées partout dans l\'ENT' : 'La fiche existante est reprise : vérifier et compléter avec la famille'}>
        <h4 className="mb-2 text-sm font-semibold text-slate-800">Identité</h4>
        <div className="mb-3"><PhotoInput value={p.photo} onChange={(photo) => set({ photo })} /></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Nom">{input('lastName', { onBlur: () => set({ lastName: formatLastName(p.lastName) }) })}</Field>
          <Field label="Prénom(s)">{input('firstName', { onBlur: () => set({ firstName: formatFirstName(p.firstName) }) })}
            {firstNames(p.firstName).length > 1 && (
              <span className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">Prénom d'usage :
                {firstNames(p.firstName).map((n) => <button key={n} type="button" aria-pressed={usualFirstName(p) === n} onClick={() => set({ usualName: n })}
                  className={`rounded-full px-2 py-0.5 font-medium ring-1 ${usualFirstName(p) === n ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-600 ring-slate-300'}`}>{n}</button>)}
              </span>
            )}
          </Field>
          <Field label="Sexe">
            <select value={p.sex} onChange={(e) => set({ sex: e.target.value })} className={`w-full ${inputCls}`}><option value="F">Fille</option><option value="M">Garçon</option></select>
          </Field>
          <Field label="Date de naissance">{input('birthDate', { type: 'date' })}</Field>
          <Field label="Lieu de naissance">{input('birthPlace')}</Field>
          <Field label="Nationalité(s)" className="lg:col-span-3">
            <div className="flex flex-wrap gap-1.5">
              {NATIONALITY_CHOICES.map(([code, l]) => {
                const on = code === 'XX' ? hasOtherNationality(p.nationalities) : p.nationalities.includes(code);
                return (
                  <button key={code} type="button" aria-pressed={on} onClick={() => set({ nationalities: toggleNationality(p.nationalities, code) })}
                    className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${on ? 'bg-navy-500 text-white ring-navy-500' : 'text-slate-600 ring-slate-300'}`}>{l}</button>
                );
              })}
              {hasOtherNationality(p.nationalities) && <input value={p.otherNationality ?? ''} onChange={(e) => set({ otherNationality: e.target.value })} placeholder="Laquelle ? (ex. Comorienne)" aria-label="Autre nationalité" className={`w-48 ${inputCls}`} />}
            </div>
          </Field>
        </div>

        <h4 className="mb-2 mt-5 text-sm font-semibold text-slate-800">Scolarité</h4>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={kind === 'REINSCRIPTION' ? 'Classe à la rentrée' : 'Classe'}>
            <select value={p.cls} onChange={(e) => set({ cls: e.target.value })} className={`w-full ${inputCls}`}>{ENROLL_CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="Matricule">
            <input value={p.number ?? ''} onChange={(e) => set({ number: e.target.value.replace(/\s/g, '').toUpperCase() || undefined })} placeholder={kind === 'INSCRIPTION' ? 'laisser vide : donné par l\'ENT' : ''} className={`w-full font-mono ${inputCls}`} />
          </Field>
          <Field label="Entrée dans l'établissement">{input('enteredOn', { type: 'date' })}
            <span className="mt-1 block text-[11px] text-slate-500">{seniority(p.enteredOn)?.label ?? 'Nouveau ou ancien : indiquer la date d\'entrée'}</span></Field>
          <Field label="Code INE (candidats aux examens)">
            <input value={p.ine ?? ''} onChange={(e) => set({ ine: e.target.value.replace(/\s/g, '').toUpperCase() })} inputMode="numeric" placeholder="ex. 0254801…" className={`w-full font-mono ${inputCls}`} />
          </Field>
          <Field label="Établissement d'origine">
            <input value={p.previousSchool} onChange={(e) => setSchool(e.target.value)} list="ecoles-origine" className={`w-full ${inputCls}`} />
            <datalist id="ecoles-origine">{directory.map((e) => <option key={e.name} value={e.name}>{e.system ? SCHOOL_SYSTEMS[e.system] : ''}</option>)}</datalist>
            {known && <span className="mt-1 block text-[11px] text-slate-600">Déjà connue : {known.count} élève{known.count > 1 ? 's' : ''} venu{known.count > 1 ? 's' : ''} de cette école{known.system ? ` · ${SCHOOL_SYSTEMS[known.system].toLowerCase()}` : ''}</span>}
          </Field>
          <Field label="Système de cette école">
            <select value={p.previousSystem ?? ''} onChange={(e) => set({ previousSystem: e.target.value || undefined })} className={`w-full ${inputCls}`}>
              <option value="">{isNew ? 'Choisir…' : 'Non renseigné'}</option>{Object.entries(SCHOOL_SYSTEMS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          {p.cls.startsWith('2de') && isNew && (
            <Field label="Brevet (DNB)">
              <select value={p.dnb ?? ''} onChange={(e) => set({ dnb: e.target.value || undefined })} className={`w-full ${inputCls}`}>
                <option value="">Choisir…</option>{Object.entries(DNB_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
          )}
          {/^(1re|Terminale)/.test(p.cls) && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700"><input type="checkbox" checked={!!p.repeating} onChange={(e) => set({ repeating: e.target.checked })} />Redouble cette classe</label>
          )}
        </div>
        {SPECIALTY_COUNT[p.cls] && (() => {
          // une fois choisies et complètes, les spécialités ne changent plus (seule la Direction peut rouvrir) ;
          // en Terminale, on garde 2 des 3 spécialités de 1re
          const was = initial.specialties ?? [];
          const need = SPECIALTY_COUNT[p.cls];
          const locked = !speUnlocked && p.cls === initial.cls && was.length >= need;
          const fromFirst = !speUnlocked && p.cls !== initial.cls && /^Terminale/.test(p.cls) && was.length > need;
          const options = Object.entries(SPECIALTIES).filter(([code]) => !fromFirst || was.includes(code));
          return (
            <Field label={`Spécialités (${need} à choisir)${fromFirst ? ' — parmi celles de 1re' : ''}`} className="mt-3">
              <div className="flex flex-wrap gap-1.5">
                {options.map(([code, label]) => {
                  const on = (p.specialties ?? []).includes(code);
                  const full = !on && (p.specialties ?? []).length >= need;
                  return <button key={code} type="button" aria-pressed={on} disabled={locked || full} onClick={() => set({ specialties: on ? p.specialties.filter((x) => x !== code) : [...(p.specialties ?? []), code] })}
                    className={`rounded-full px-3 py-1 text-xs font-medium ring-1 disabled:cursor-not-allowed ${on ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-600 ring-slate-300 disabled:opacity-40'}`}>{label}</button>;
                })}
              </div>
              {locked && <p className="mt-1 text-xs text-slate-500">Spécialités validées : elles ne se modifient plus.{role === 'DIRECTION' && <> <button type="button" className="font-medium text-navy-600 underline" onClick={async () => { if (await askConfirm('Rouvrir le choix des spécialités de cet élève ? Le changement sera noté au journal.')) { setSpeUnlocked(true); logActivity({ who: 'Direction', role: 'DIRECTION', kind: 'ELEVE', student: `${p.lastName} ${p.firstName}`, text: 'Choix des spécialités rouvert par la Direction' }); } }}>Modifier (Direction)</button></>}</p>}
            </Field>
          );
        })()}

        <div className="mb-2 mt-5 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-800">Responsables légaux</h4>
          <Button variant="ghost" className="!py-0.5 text-xs" onClick={() => set({ guardians: [...p.guardians, emptyGuardian()] })}>＋ Ajouter un responsable</Button>
        </div>
        <div className="space-y-3">
          {p.guardians.map((g, i) => (
            <div key={i} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr_auto]">
              <Field label={`Responsable ${i + 1} — nom`}><input value={g.name} onChange={(e) => setG(i, { name: e.target.value })} className={`w-full ${inputCls}`} /></Field>
              <Field label="Lien"><select value={g.relation} onChange={(e) => setG(i, { relation: e.target.value })} className={`w-full ${inputCls}`}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
              <Field label="Téléphone"><input value={g.phone} onChange={(e) => setG(i, { phone: e.target.value })} placeholder="+261 34 …" className={`w-full ${inputCls}`} /></Field>
              <Field label="E-mail"><input value={g.email} onChange={(e) => setG(i, { email: e.target.value })} className={`w-full ${inputCls}`} /></Field>
              <div className="flex flex-wrap items-end gap-3 pb-1.5 text-xs text-slate-600">
                <label className="flex items-center gap-1"><input type="radio" name="payer" checked={g.payer} onChange={() => setG(i, { payer: true })} />Responsable financier</label>
                {p.guardians.length > 1 && <button type="button" aria-label="Retirer ce responsable" onClick={() => set({ guardians: p.guardians.filter((_, k) => k !== i) })} className="rounded p-1 text-slate-400 hover:text-red-600"><Icon name="x" /></button>}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-800">Santé</h4>
            <Field label="Allergies, traitement"><input value={p.health.allergies} onChange={(e) => set({ health: { ...p.health, allergies: e.target.value } })} className={`w-full ${inputCls}`} /></Field>
            <Field label="Contact d'urgence" className="mt-2"><input value={p.health.emergency} onChange={(e) => set({ health: { ...p.health, emergency: e.target.value } })} className={`w-full ${inputCls}`} /></Field>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-800">Autorisations</h4>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.authorizations.image} onChange={(e) => set({ authorizations: { ...p.authorizations, image: e.target.checked } })} />Droit à l'image</label>
            <Field label="Sortie de l'établissement" className="mt-2">
              <select value={p.authorizations.exit} onChange={(e) => set({ authorizations: { ...p.authorizations, exit: e.target.value } })} className={`w-full ${inputCls}`}>
                {EXIT_OPTIONS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-800">Pièces déposées au secrétariat</h4>
            <ul className="space-y-1">
              {documentsFor(kind === 'INSCRIPTION' ? 'INSCRIPTION' : 'REINSCRIPTION', p.cls, p).map((d) => (
                <li key={d.id}><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={p.documents.includes(d.id)} onChange={() => toggleDoc(d.id)} /><span>{d.label}</span></label></li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-slate-500">Cochez à la réception de l'original ; une copie envoyée en ligne ne suffit pas.</p>
          </div>
        </div>

        {tried && errors.length > 0 && (
          <ul className="mt-4 space-y-0.5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{errors.map((e) => <li key={e}>· {e}</li>)}</ul>
        )}
        {toComplete.length > 0 && (
          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">À compléter plus tard (n'empêche pas d'enregistrer) :</p>
            <ul className="mt-1 space-y-0.5">{toComplete.map((e) => <li key={e}>· {e}</li>)}</ul>
          </div>
        )}
        {kind === 'INSCRIPTION' && role === 'DIRECTION' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={gone} onChange={(e) => { setGone(e.target.checked); if (!e.target.checked) set({ leftOn: '', leftReason: '' }); }} />Élève déjà parti : fiche pour la caisse seulement (nom, classe et date de départ suffisent)</label>
            {gone && <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">Parti le <input type="date" value={p.leftOn ?? ''} onChange={(e) => set({ leftOn: e.target.value, leftReason: p.leftReason || 'Inscrit, jamais revenu' })} className={inputCls} /></label>}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => { setTried(true); if (!errors.length) { const q = { ...p, lastName: formatLastName(p.lastName), firstName: formatFirstName(p.firstName), ...(p.usualName ? { usualName: formatFirstName(p.usualName) } : {}) }; onSave(gone ? { ...q, guardians: q.guardians.filter((g) => g.name || g.phone || g.email) } : q); } }}>{{ REINSCRIPTION: 'Valider la réinscription', COMPLETER: 'Enregistrer la fiche' }[kind] ?? 'Créer la fiche et inscrire'}</Button>
          <Button variant="secondary" onClick={onCancel}>Annuler</Button>
          <p className="self-center text-xs text-slate-500">Les frais d'inscription ou de réinscription s'ajoutent ensuite au compte de l'élève, dans « Encaisser ».</p>
        </div>
      </Card>
    </div>
  );
}

/* ---------- Codes INE : liste des candidats collée depuis le site des inscriptions aux examens ---------- */
function IneImport({ profiles, onSave, onClose }) {
  const [text, setText] = useState('');
  const list = useMemo(() => parseIneList(text), [text]);
  const r = useMemo(() => matchIne(list, profiles), [list, profiles]);
  const nameOf = (id) => { const p = profiles.find((x) => x.id === id); return p ? `${p.lastName} ${p.firstName} (${p.cls})` : id; };
  const changed = r.matched.filter((m) => profiles.find((p) => p.id === m.id)?.ine !== m.ine);
  const fr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  return (
    <Card title="Codes INE des candidats" subtitle="Collez la liste des candidats (INE, version, nom, prénoms, date de naissance…) : chaque INE est rattaché à l'élève de même date de naissance et de même nom ou prénoms"
      action={<Button variant="secondary" className="!py-1 text-xs" onClick={onClose}>Fermer</Button>}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} aria-label="Liste des candidats" placeholder="Collez ici la liste copiée depuis le site des inscriptions (une ligne par candidat)"
        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs" />
      {list.length > 0 && (
        <div className="mt-3 space-y-2 text-sm">
          <p><strong>{list.length}</strong> candidat{list.length > 1 ? 's' : ''} lu{list.length > 1 ? 's' : ''} (les « Version 01, 02… » sont ignorées) · <strong className="text-emerald-700">{r.matched.length}</strong> rattaché{r.matched.length > 1 ? 's' : ''} à un élève de {siteName()}{changed.length !== r.matched.length ? ` (${changed.length} nouveau${changed.length > 1 ? 'x' : ''} ou modifié${changed.length > 1 ? 's' : ''})` : ''}.</p>
          {r.matched.some((m) => m.dateMismatch) && (
            <div className="rounded-lg bg-amber-50 p-2 text-amber-900"><p className="font-medium">Date de naissance différente, à vérifier (l'examen retient celle de la liste) :</p>
              <ul className="list-disc pl-5">{r.matched.filter((m) => m.dateMismatch).map((m) => <li key={m.ine}>{nameOf(m.id)} : {fr(m.entry.birthDate)} sur la liste, {fr(m.dateMismatch)} dans l'ENT</li>)}</ul></div>
          )}
          {r.unknown.length > 0 && (
            <details className="rounded-lg bg-slate-50 p-2"><summary className="cursor-pointer">{r.unknown.length} candidat{r.unknown.length > 1 ? 's' : ''} sans élève correspondant ici (autre site, ou pas encore inscrit)</summary>
              <ul className="mt-1 columns-1 text-xs text-slate-600 sm:columns-2">{r.unknown.map((e) => <li key={e.ine}>{e.lastName} {e.firstName} · {fr(e.birthDate)}</li>)}</ul></details>
          )}
          <Button disabled={!changed.length} onClick={() => { const by = Object.fromEntries(r.matched.map((m) => [m.id, m.ine])); onSave(profiles.map((p) => (by[p.id] ? { ...p, ine: by[p.id] } : p)), changed.length); }}>
            Enregistrer {changed.length} code{changed.length > 1 ? 's' : ''} INE</Button>
        </div>
      )}
    </Card>
  );
}

/* ---------- Fratrie à l'école : liens posés à la main (jamais d'après le nom de famille) ---------- */
function SiblingsSection({ p }) {
  const [groups, setGroups] = usePersistent(SIBLINGS_KEY, []);
  const all = useMemo(() => loadProfiles(), []);
  const byId = (id) => all.find((x) => x.id === id);
  const linked = siblingIdsOf(groups, p.id).map(byId).filter(Boolean);
  const [cls, setCls] = useState('');
  const [pick, setPick] = useState('');
  const classes = [...new Set(all.map((x) => x.cls))].filter(Boolean);
  const inClass = all.filter((x) => x.cls === cls && x.id !== p.id && !linked.some((l) => l.id === x.id)).sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`));
  // même nom de famille : seulement une suggestion, à confirmer (ce n'est pas toujours la même famille)
  const sameName = all.filter((x) => x.id !== p.id && x.lastName === p.lastName && !linked.some((l) => l.id === x.id));
  const link = (id) => { setGroups(linkSiblings(groups, p.id, id)); setPick(''); };
  const unlink = async (sib) => {
    if (!(await askConfirm(`Retirer ${sib.lastName} ${sib.firstName} de la fratrie de ${p.firstName} ?`))) return;
    setGroups(unlinkSibling(groups, sib.id)); // les autres restent liés entre eux
  };
  return (
    <div className="mt-4 rounded-xl border border-slate-200 p-3">
      <p className="text-xs font-semibold text-slate-500">Fratrie à l'école</p>
      {linked.length ? (
        <ul className="mt-1 flex flex-wrap gap-2 text-sm">
          {linked.map((x) => <li key={x.id} className="flex items-center gap-1.5 rounded-full bg-navy-50 px-3 py-1">{x.lastName} {x.firstName} <span className="text-xs text-slate-500">· {x.cls}</span>
            <button type="button" aria-label={`Retirer ${x.firstName} de la fratrie`} onClick={() => unlink(x)} className="text-slate-400 hover:text-red-600"><Icon name="x" /></button></li>)}
        </ul>
      ) : <p className="mt-1 text-sm text-slate-600">Aucun frère ou sœur lié dans l'école.</p>}
      {sameName.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">Même nom de famille (à vérifier, ce n'est pas forcément la même famille) :
          {sameName.map((x) => <Button key={x.id} variant="secondary" className="!px-2 !py-0.5 text-xs" onClick={() => link(x.id)}>Lier {x.firstName} ({x.cls})</Button>)}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <select value={cls} onChange={(e) => { setCls(e.target.value); setPick(''); }} aria-label="Classe du frère ou de la sœur" className={inputCls}><option value="">Classe…</option>{classes.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={pick} onChange={(e) => setPick(e.target.value)} disabled={!cls} aria-label="Frère ou sœur" className={inputCls}><option value="">Élève…</option>{inClass.map((x) => <option key={x.id} value={x.id}>{x.lastName} {x.firstName}</option>)}</select>
        <Button variant="secondary" className="!py-1 text-xs" disabled={!pick} onClick={() => link(pick)}>Lier comme frère / sœur</Button>
      </div>
    </div>
  );
}

/* ---------- Fiche signalétique en ligne et signatures ---------- */
function FicheSection({ p }) {
  const key = `${p.lastName} ${p.firstName}`;
  const [fiche, setFiche] = useState(() => ficheOf(key));
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><span className="font-semibold text-slate-800">Fiche signalétique {FICHE_YEAR}</span>{' '}
          {fiche?.signedAt ? <Badge tone="green">signée en ligne le {fmt(fiche.signedAt.slice(0, 10))}</Badge> : FICHE_PAPER ? <Badge tone="slate">fiche papier (début d'année)</Badge> : <Badge tone="amber">en attente du parent</Badge>}
          {fiche?.validatedAt && <> <Badge tone="navy">validée</Badge></>}</p>
        <Button variant="secondary" className="!py-1 text-xs" onClick={() => setOpen(!open)}>{open ? 'Fermer' : fiche?.signedAt ? 'Voir la fiche et les signatures' : 'Comparer une signature'}</Button>
      </div>
      {!fiche?.signedAt && !open && <p className="mt-1 text-xs text-slate-500">{FICHE_PAPER ? 'Cette année, la fiche a été remplie à la main en début d\'année : l\'établissement reporte ses informations (responsables, contacts, santé, autorisations) dans la fiche de l\'élève ci-dessus.' : 'Le parent la remplit et la signe depuis son compte (Plus → Fiche signalétique). Plus de saisie à la main.'}</p>}
      {open && (
        <div className="mt-3 space-y-4">
          {fiche?.signedAt && <FicheView fiche={fiche} />}
          {fiche?.signedAt && !fiche.validatedAt && (
            <Button className="!py-1 text-xs" onClick={() => { const v = { ...fiche, validatedAt: new Date().toISOString() }; saveFiche(key, v); setFiche(v); }}>Valider la fiche</Button>
          )}
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500">Comparer une signature en cas de doute</p>
            {p.guardians.filter((g) => g.email || g.name).map((g) => <div key={g.name} className="mb-3"><SignatureCompare account={g.email || g.name} name={g.name} /></div>)}
            {p.guardians.length === 0 && <p className="text-xs text-slate-500">Aucun responsable enregistré.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Fiches élèves ---------- */
function ProfileCard({ p, onReenrol, onComplete, created }) {
  const missing = missingDocuments(p, 'REINSCRIPTION');
  const accounts = accountsFor(p, schoolLogins([...loadProfiles().filter((x) => x.id !== p.id), p]));
  return (
    <Card title={`${p.lastName} ${p.firstName}`} subtitle={`${p.cls} · né.e le ${fmt(p.birthDate)} à ${p.birthPlace || '—'} · ${nationalityLabels(p.nationalities, p.otherNationality).join(', ') || 'nationalité à renseigner'}`}
      action={(
        <span className="flex flex-wrap gap-2">
          <CertificateButton profile={p} />
          {onComplete && <Button variant="secondary" className="!py-1 text-xs" onClick={() => onComplete(p)}>Compléter la fiche</Button>}
          {onReenrol && nextClass(p.cls) && <Button variant="secondary" className="!py-1 text-xs" onClick={() => onReenrol(p)}>Réinscrire en {nextClass(p.cls)}</Button>}
        </span>
      )}>
      {created && <p className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Fiche enregistrée. Les comptes ci-dessous sont prêts : invitations envoyées par e-mail et dans l'application.</p>}
      <div className="grid gap-4 md:grid-cols-[auto_1fr_1fr]">
        {p.photo ? <img src={p.photo} alt={`Photo de ${p.firstName}`} className="h-28 w-[84px] rounded-lg object-cover" />
          : <button type="button" onClick={() => onComplete?.(p)} className="flex h-28 w-[84px] items-center justify-center rounded-lg border border-dashed border-amber-400 bg-amber-50 text-center text-[11px] text-amber-800">Pas de photo<br />d'identité</button>}
        <div className="space-y-1 text-sm">
          {p.number && <p><span className="text-slate-500">N° :</span> {p.number}{p.exam ? ` · ${p.exam}` : ''}</p>}
          {(p.ine || /^(1|Tle|Term|3)/.test(p.cls ?? '')) && <p><span className="text-slate-500">INE :</span> {p.ine ? <span className="font-mono">{p.ine}</span> : <Badge tone="amber">à renseigner</Badge>}</p>}
          {(p.email || p.phones?.length > 0) && <p><span className="text-slate-500">Contact de l'élève :</span> {[p.email, ...(p.phones ?? [])].filter(Boolean).join(' · ')}</p>}
          <p><span className="text-slate-500">Entrée :</span> {fmt(p.enteredOn)} · {p.previousSchool || '—'}{' '}
            {seniority(p.enteredOn) ? <Badge tone={seniority(p.enteredOn).isNew ? 'green' : 'navy'}>{seniority(p.enteredOn).label}</Badge> : <Badge tone="amber">ancienneté à renseigner</Badge>}</p>
          {SPECIALTY_COUNT[p.cls] && <p><span className="text-slate-500">Spécialités :</span> {(p.specialties ?? []).map((k) => SPECIALTIES[k]).join(', ') || <Badge tone="amber">à choisir</Badge>}</p>}
          {p.nextYear && <p><span className="text-slate-500">Rentrée 2027 :</span> {p.nextYear.status === 'DEPART' ? <Badge tone="amber">ne revient pas</Badge> : <Badge tone="green">réinscrit.e en {p.nextYear.cls}{p.nextYear.number ? ` · ${p.nextYear.number}` : ''}</Badge>}</p>}
          {firstNames(p.firstName).length > 1 && <p><span className="text-slate-500">Prénom d'usage :</span> {usualFirstName(p)}</p>}
          <p><span className="text-slate-500">Santé :</span> {p.health.allergies || '—'}</p>
          <p><span className="text-slate-500">Urgence :</span> {p.health.emergency || '—'}</p>
          <p><span className="text-slate-500">Autorisations :</span> image {p.authorizations.image ? 'oui' : 'non'} · {exitCode(p.authorizations.exit) ? <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ color: exitCode(p.authorizations.exit).color, background: exitCode(p.authorizations.exit).bg }}>{exitCode(p.authorizations.exit).label}</span> : p.authorizations.exit}</p>
          {missing.length > 0 ? <p className="text-amber-700">Pièces manquantes : {missing.map((d) => d.label).join(', ')}</p> : <p className="text-emerald-700">Dossier complet</p>}
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-500">Responsables</p>
          {p.guardians.length === 0 && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">Aucun responsable légal : à compléter avant de créer les comptes parents.</p>}
          <ul className="space-y-1.5 text-sm">
            {p.guardians.map((g) => (
              <li key={g.name} className="flex items-start gap-2">
                <Avatar name={g.name} className="h-7 w-7 text-[10px]" />
                <span className="min-w-0">{g.name} <span className="text-slate-500">({g.relation})</span>
                  <span className="block text-xs text-slate-500"><Tel n={g.phone} />{g.email ? ` · ${g.email}` : ''}</span>
                  <span className="flex flex-wrap gap-1">{g.payer && <Badge tone="navy">responsable financier</Badge>}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <SiblingsSection p={p} />
      <FicheSection p={p} />
      <p className="mb-1 mt-4 text-xs font-semibold text-slate-500">Comptes de l'ENT · un accès par responsable (deux parents = deux accès, chacun son code)</p>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
        {accounts.map((a) => (
          <li key={a.name + a.role} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span>{a.name} <Badge tone={a.role === 'ELEVE' ? 'violet' : 'navy'}>{a.role === 'ELEVE' ? 'Élève' : 'Parent'}</Badge></span>
            <span className="text-xs text-slate-500">{a.code && <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-800">{a.code}</span>}<span className="font-mono text-slate-700">{a.login}</span> · {a.method}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// Écran « Élèves » (Direction, secrétariat, CPE) : un seul endroit pour la liste par classe, l'inscription,
// les demandes des familles et les pré-inscriptions. Un clic sur un élève ouvre son dossier :
// Fiche (identité, responsables, certificat, réinscription) · Fil (ce qui s'est passé) · Suivi (confidentiel).
const initialProfiles = loadProfiles;
const fullNameOf = (p) => `${p.lastName} ${p.firstName}`;
const frDate = (iso) => String(iso ?? '').split('-').reverse().join('/');
/** En ligne : déplace les notes saisies au nom en double dans tous les carnets ; renvoie le nombre de carnets modifiés (null : lecture impossible). */
async function mergeIntoCarnets(dup, target) {
  if (!ONLINE || activeSite() !== 'TMV') return 0; // carnets en ligne : professeurs de Tamatave seulement
  try {
    const [docs, roster] = await Promise.all([fetchDocs('CARNET'), fold(dup) === fold(target) ? fetchDoc('roster').catch(() => null) : null]);
    // seulement des majuscules ou accents changés : les notes vont (ou reviennent) à l'écriture de la liste des professeurs
    const sent = roster && (roster.value?.students ?? []).map((x) => `${x.lastName} ${x.firstName ?? ''}`.trim()).find((x) => fold(x) === fold(target));
    const moves = sent ? [dup, target].filter((x) => x !== sent).map((x) => [x, sent]) : [[dup, target]];
    let n = 0;
    docs.forEach((d) => {
      const next = moves.reduce((c, [a, b]) => mergeStudentInCarnet(c, a, b), d.value);
      if (next === d.value) return;
      setBase(d.key, d.value); // fusion avec ce que le professeur saisit en même temps (rien n'est écrasé)
      saveDoc(d.key, 'CARNET', d.owner, next, { delay: 0 });
      n += 1;
    });
    return n;
  } catch { return null; }
}

/** Départ ou doublon (Direction et secrétariat) : l'élève sort des classes, l'historique reste dans son dossier. */
function StatusCard({ p, profiles, onSave, onDeleted }) {
  const [mode, setMode] = useState(null); // 'LEFT' | 'DUP'
  const [on, setOn] = useState(today());
  const [reason, setReason] = useState('');
  const [target, setTarget] = useState('');
  const [keepThis, setKeepThis] = useState(false); // true : cette fiche est la bonne, on choisit le doublon à retirer
  // toutes les fiches actives : même nom de famille en tête (doublon probable), puis la même classe
  const rank = (x) => (x.lastName?.trim().toUpperCase() === p.lastName?.trim().toUpperCase() ? 0 : x.cls === p.cls ? 1 : 2);
  // (la bonne fiche peut avoir une autre classe dans l'import)
  const mates = profiles.filter((x) => x.id !== p.id && !x.duplicateOf && !x.leftOn && !x.deleted)
    .sort((a, b) => rank(a) - rank(b) || fullNameOf(a).localeCompare(fullNameOf(b)));
  const nameOf = (id) => { const x = profiles.find((y) => y.id === id); return x ? fullNameOf(x) : id; };
  const note = 'Pour que les professeurs ne le voient plus dans leurs classes : Notes et bulletins › Notes reçues › « Envoyer les classes ».';
  if (p.duplicateOf) return (
    <Card title="Fiche en double">
      <p className="text-sm text-slate-700">Doublon de <strong>{nameOf(p.duplicateOf)}</strong> : cette fiche n'apparaît plus dans les classes ; ses paiements sont comptés sur la bonne fiche.</p>
      <Button variant="ghost" className="mt-2" onClick={async () => { if (await askConfirm('Annuler « doublon » et remettre cette fiche dans la classe ?')) onSave({ ...p, duplicateOf: '' }); }}>Annuler</Button>
    </Card>
  );
  if (p.leftOn) return (
    <Card title="A quitté l'établissement">
      <p className="text-sm text-slate-700">Parti le <strong>{frDate(p.leftOn)}</strong>{p.leftReason ? ` (${p.leftReason})` : ''}. Il n'est plus dans les classes ; ce qui était dû avant son départ reste dans la caisse.</p>
      <Button variant="ghost" className="mt-2" onClick={async () => { if (await askConfirm('Annuler le départ et remettre l\'élève dans sa classe ?')) onSave({ ...p, leftOn: '', leftReason: '' }); }}>Annuler le départ</Button>
    </Card>
  );
  return (
    <Card title="Départ ou doublon">
      {!mode && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setMode('LEFT')}>A quitté l'établissement</Button>
          <Button variant="secondary" onClick={() => setMode('DUP')}>C'est un doublon (supprimer et fusionner)</Button>
          <Button variant="ghost" className="text-rose-700" onClick={async () => {
            const acc = CASH_ACCOUNTS.find((a) => a.id === p.id);
            if (acc?.paid?.length) { tell('Cette fiche a des paiements : utilisez « C\'est un doublon » pour les faire passer sur la bonne fiche avant de la retirer.'); return; }
            if (!(await askConfirm(`Supprimer la fiche de ${fullNameOf(p)}${p.number ? ` (${p.number})` : ''} ? Elle disparaît de la liste des élèves, des classes et de la caisse.`))) return;
            onSave({ ...p, deleted: true }); onDeleted?.();
            tell(`Fiche supprimée. ${note}`);
          }}>Supprimer la fiche</Button>
        </div>
      )}
      {mode === 'LEFT' && (
        <div className="space-y-2 text-sm">
          <label className="block text-xs text-slate-600">Date du départ<input type="date" value={on} onChange={(e) => setOn(e.target.value)} className="mt-1 block rounded-md border border-slate-300 px-2 py-1.5 text-sm" /></label>
          <label className="block text-xs text-slate-600">Motif (facultatif)<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ex. déménagement, jamais venu" className="mt-1 block w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" /></label>
          <p className="text-xs text-slate-500">{note}</p>
          <div className="flex gap-2"><Button disabled={!on} onClick={() => { onSave({ ...p, leftOn: on, leftReason: reason.trim() }); setMode(null); }}>Enregistrer le départ</Button><Button variant="ghost" onClick={() => setMode(null)}>Annuler</Button></div>
        </div>
      )}
      {mode === 'DUP' && (
        <div className="space-y-2 text-sm">
          <p className="text-xs text-slate-600">Fiche ouverte : <strong>{fullNameOf(p)}</strong>{p.number ? ` · ${p.number}` : ''}</p>
          <div className="flex flex-wrap gap-3 text-xs">
            <label className="flex items-center gap-1"><input type="radio" checked={!keepThis} onChange={() => { setKeepThis(false); setTarget(''); }} /> Cette fiche est le doublon (à retirer)</label>
            <label className="flex items-center gap-1"><input type="radio" checked={keepThis} onChange={() => { setKeepThis(true); setTarget(''); }} /> Cette fiche est la bonne (à garder)</label>
          </div>
          <label className="block text-xs text-slate-600">{keepThis ? 'Le doublon à retirer' : 'La bonne fiche (celle à garder)'}
            <select value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm">
              <option value="">Choisir…</option>
              {mates.map((x) => <option key={x.id} value={x.id}>{fullNameOf(x)} · {x.cls}{x.number ? ` · ${x.number}` : ''}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500">Fusion : le doublon disparaît des classes ; ses paiements (inscription, écolages) et les notes et appréciations saisies à son nom par les professeurs passent sur la bonne fiche (sans écraser ce qui y est déjà). {note}</p>
          <div className="flex gap-2"><Button disabled={!target} onClick={async () => {
            const dup = keepThis ? profiles.find((x) => x.id === target) : p;
            const keep = keepThis ? p : profiles.find((x) => x.id === target);
            if (!dup || !keep) return;
            if (!(await askConfirm(`Fusionner ${fullNameOf(dup)} dans ${fullNameOf(keep)} ? Paiements, notes et appréciations passent sur ${fullNameOf(keep)}.`))) return;
            onSave({ ...dup, duplicateOf: keep.id }); setMode(null);
            const n = await mergeIntoCarnets(fullNameOf(dup), fullNameOf(keep));
            tell(n === null ? 'Fiche fusionnée. Les carnets des professeurs n\'ont pas pu être lus (réseau) : refaites la fusion plus tard pour les notes.' : `Fiche fusionnée. ${n ? `Notes déplacées dans ${n} carnet${n > 1 ? 's' : ''} de professeur.` : 'Aucune note à déplacer.'} Pensez à « Envoyer les classes ».`);
          }}>Fusionner</Button><Button variant="ghost" onClick={() => setMode(null)}>Annuler</Button></div>
        </div>
      )}
    </Card>
  );
}

export default function InscriptionsModule({ role }) {
  const [prereg, setPreregState] = useState(() => [...loadRequests().prereg, ...PREREGISTRATIONS]);
  // pré-inscriptions envoyées en ligne : leur avancement est gardé avec elles
  const setPrereg = (next) => { next.filter((x) => x.online).forEach((x) => updateOnlinePrereg(x.id, { status: x.status })); setPreregState(next); };
  const [pendingOnline] = useState(() => loadRequests().requests.filter((r) => r.status === 'A_TRAITER').length);
  const [profiles, setProfiles] = useState(initialProfiles);
  const [form, setForm] = useState(null); // { initial, kind, preregId? }
  // ouvert depuis la recherche, le journal ou une alerte : directement sur le dossier de l'élève
  const [intent] = useState(() => takeIntent('eleves') ?? takeIntent('student-file') ?? takeIntent('enrol'));
  const fromIntent = intent?.student && initialProfiles().find((p) => fullNameOf(p) === intent.student || `${p.lastName} ${usualFirstName(p)}` === intent.student);
  const [selected, setSelected] = useState(fromIntent?.id ?? null);
  const [dossierTab, setDossierTab] = useState(intent?.view ?? (fromIntent ? 'fil' : 'fiche'));
  const [created, setCreated] = useState(null);
  const [ineOpen, setIneOpen] = useState(false);
  // en dehors de la campagne de pré-inscription, on ouvre sur les demandes des familles s'il y en a, sinon sur la liste
  const [tab, setTab] = useState(intent?.tab ?? (pendingOnline > 0 ? 'online' : 'list'));
  const canFollow = ['DIRECTION', 'VIE_SCOLAIRE'].includes(role);
  const [lock, setLockState] = useState(loadStudentLock);
  const setLock = (v) => { saveStudentLock(v); setLockState(v); };
  const canEdit = role !== 'VIE_SCOLAIRE' && !lock; // liste verrouillée : plus de modification des élèves
  const TABS = [['list', 'Élèves'], ['online', 'Demandes des familles'], ['prereg', 'Pré-inscriptions'], ...(canFollow ? [['suivis', 'Suivis individuels']] : [])];

  const startNew = (from) => {
    const base = emptyProfile();
    if (from) {
      const [last, ...first] = from.child.split(' ');
      base.lastName = last; base.firstName = first.join(' '); base.birthDate = from.birthDate ?? ''; base.cls = from.cls; base.previousSchool = from.previousSchool; base.previousSystem = from.previousSystem; base.dnb = from.dnb; base.repeating = from.repeating;
      base.guardians = [{ ...emptyGuardian(), name: from.contact, relation: /^M\.? /.test(from.contact) ? 'Père' : 'Mère', phone: from.phone, email: from.email ?? '', payer: true }];
    }
    setForm({ initial: base, kind: 'INSCRIPTION', preregId: from?.id });
  };
  const complete = (p) => setForm({ initial: { ...p, guardians: p.guardians.length ? p.guardians : [{ ...emptyGuardian(), payer: true }] }, kind: 'COMPLETER' });
  const reenrol = (p) => setForm({ initial: { ...p, cls: nextClass(p.cls) }, kind: 'REINSCRIPTION' });
  const save = (input) => {
    // inscription définitive d'un nouvel élève : matricule du site et de l'année (TNR26-001…), jamais réattribué
    const p = form.kind === 'INSCRIPTION' && !input.number ? { ...input, number: nextMatricule(input.cls, [...profiles.map((x) => x.number), ...currentStudents().map((x) => x.number)], { site: activeSite() }) } : input;
    const id = p.id ?? `f${Date.now()}`;
    const next = p.id ? profiles.map((x) => (x.id === p.id ? p : x)) : [...profiles, { ...p, id }];
    setProfiles(next);
    if (!saveProfiles(next)) tell('Le navigateur manque de place : la fiche est modifiée pour cette session seulement.');
    if (form.preregId) setPrereg(prereg.map((x) => (x.id === form.preregId ? { ...x, status: 'INSCRITE' } : x)));
    setSelected(id); setCreated(id); setForm(null); setTab('list'); setDossierTab('fiche');
    // nom corrigé : les notes saisies sous l'ancien nom suivent dans les carnets des professeurs
    const before = p.id && profiles.find((x) => x.id === p.id);
    if (before && fullNameOf(before) !== fullNameOf(p)) {
      mergeIntoCarnets(fullNameOf(before), fullNameOf(p)).then((n) => tell(n === null ? 'Nom corrigé. Les carnets des professeurs n\'ont pas pu être lus (réseau) : enregistrez la fiche à nouveau plus tard.' : `Nom corrigé.${n ? ` Notes mises au nouveau nom dans ${n} carnet${n > 1 ? 's' : ''}.` : ''} Pensez à « Envoyer les classes ».`));
    }
  };
  const current = profiles.find((p) => p.id === selected);
  const openDossier = (p) => { setSelected(p.id); setCreated(null); setDossierTab('fiche'); };

  if (form) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setForm(null)} className="text-sm font-medium text-navy-700">‹ Retour aux élèves</button>
        <ProfileForm key={form.initial.id ?? form.preregId ?? 'new'} initial={form.initial} kind={form.kind} onSave={save} onCancel={() => setForm(null)} role={role} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-navy-500">Année 2026-2027 · réinscriptions 2027-2028 · {siteName()}</p>
          <h1 className="text-2xl font-semibold text-navy-900">Élèves</h1>
        </div>
        <span className="flex flex-wrap gap-2">
          {canEdit && <><Button variant="secondary" onClick={() => setIneOpen(!ineOpen)}>Codes INE</Button><Button onClick={() => startNew(null)}>＋ Inscrire un élève</Button></>}
          {role === 'DIRECTION' && <Button variant="secondary" onClick={async () => {
            // classes d'examen (brevet, bac) : pièces du dossier reçues pour tous, en une fois
            const exam = (p) => !p.leftOn && !p.duplicateOf && !p.deleted && /^(3e|1re|Terminale)/.test(p.cls ?? '');
            const todo = profiles.filter((p) => exam(p) && missingDocuments(p, 'REINSCRIPTION').length);
            if (!todo.length) { tell('Les pièces sont déjà cochées pour tous les élèves de 3e, 1re et Terminale.'); return; }
            if (!(await askConfirm(`Cocher les pièces déposées au secrétariat pour les ${todo.length} élèves de 3e, 1re et Terminale à qui il en manque ?`))) return;
            const next = profiles.map((p) => (todo.includes(p) ? { ...p, documents: [...new Set([...(p.documents ?? []), ...documentsFor('REINSCRIPTION', p.cls, p).map((d) => d.id)])] } : p));
            setProfiles(next);
            if (!saveProfiles(next)) tell('Le navigateur manque de place : modification pour cette session seulement.'); else tell(`Pièces cochées pour ${todo.length} élèves.`);
          }}>Pièces reçues : élèves d'examen</Button>}
          {role === 'DIRECTION' && !lock && <Button variant="ghost" onClick={async () => { if (await askConfirm('Verrouiller la liste des élèves ? Plus personne ne pourra inscrire, fusionner, supprimer, modifier une fiche ni réimporter les élèves, jusqu\'à ce que la Direction la déverrouille. Notes, paiements et vie scolaire continuent normalement.')) setLock({ on: new Date().toISOString(), by: loadMe()?.name ?? 'Direction' }); }}>🔒 Verrouiller la liste</Button>}
        </span>
      </div>
      {lock && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-50 px-4 py-2.5 text-sm text-navy-900">
          <span>🔒 <strong>Liste des élèves verrouillée</strong> le {new Date(lock.on).toLocaleDateString('fr-FR')}{lock.by ? ` par ${lock.by}` : ''} : consultation seulement.</span>
          {role === 'DIRECTION' && <Button variant="ghost" className="!py-1 text-xs" onClick={async () => { if (await askConfirm('Déverrouiller la liste des élèves ? Les fiches pourront de nouveau être modifiées.')) setLock(null); }}>Déverrouiller</Button>}
        </div>
      )}
      {ineOpen && !current && <IneImport profiles={profiles} onClose={() => setIneOpen(false)} onSave={(next, n) => {
        setProfiles(next);
        if (!saveProfiles(next)) tell('Le navigateur manque de place : les codes sont gardés pour cette session seulement.');
        else tell(`${n} code${n > 1 ? 's' : ''} INE enregistré${n > 1 ? 's' : ''} dans les fiches.`);
        setIneOpen(false);
      }} />}

      {current ? (
        <div className="space-y-4">
          <button type="button" onClick={() => setSelected(null)} className="text-sm font-medium text-navy-700">‹ Retour à la liste</button>
          <div className="flex flex-wrap items-center gap-3">
            <Avatar name={`${current.firstName} ${current.lastName}`} photo={current.photo} className="h-12 w-12 text-sm" />
            <div><p className="text-lg font-semibold text-navy-900">{current.lastName} {usualFirstName(current)}{current.leftOn && <Badge tone="slate" className="ml-2 align-middle">parti le {frDate(current.leftOn)}</Badge>}{current.duplicateOf && <Badge tone="amber" className="ml-2 align-middle">doublon</Badge>}</p><p className="text-sm text-slate-600">{current.cls}{current.number ? ` · ${current.number}` : ''}</p></div>
          </div>
          <ScreenTabs label="Dossier de l'élève" value={dossierTab} onChange={setDossierTab} tabs={[
            ['fiche', 'Fiche', <div key="fiche" className="space-y-4"><ProfileCard p={current} onReenrol={canEdit ? reenrol : null} onComplete={canEdit ? complete : null} created={created === current.id} />
              {canEdit && <StatusCard p={current} profiles={profiles} onDeleted={() => setSelected(null)} onSave={(np) => { const next = profiles.map((x) => (x.id === np.id ? np : x)); setProfiles(next); if (!saveProfiles(next)) tell('Le navigateur manque de place : changement gardé pour cette session seulement.'); }} />}</div>],
            ['fil', 'Fil de l\'élève', <StudentTimeline key="fil" role={role} student={fullNameOf(current)} embedded />],
            ...(canFollow ? [['suivi', 'Suivi', <FollowUpsModule key="suivi" role={role} student={fullNameOf(current)} embedded />]] : []),
          ]} />
        </div>
      ) : (
        <ScreenTabs label="Élèves" value={tab} onChange={setTab} tabs={[
          ['list', 'Élèves', <StudentList key="list" role={role} embedded onOpen={openDossier} rowAction={canEdit ? (p) => <CertificateButton profile={p} /> : undefined} />],
          ['online', `Demandes des familles${pendingOnline ? ` (${pendingOnline})` : ''}`, <RequestsTab key="online" profiles={profiles} onApply={(p) => { if (lock) { tell('Liste des élèves verrouillée : demandez à la Direction de la déverrouiller pour appliquer ce changement.'); return; } const next = profiles.map((x) => (x.id === p.id ? p : x)); setProfiles(next); saveProfiles(next); }} />],
          ['prereg', 'Pré-inscriptions', <PreregTab key="prereg" items={prereg} setItems={setPrereg} onConvert={startNew} canEdit={role === 'DIRECTION' && !lock} />],
          ...(canFollow ? [['suivis', 'Suivis individuels', <FollowUpsModule key="suivis" role={role} embedded />]] : []),
        ].filter(([id]) => TABS.some(([t]) => t === id))} />
      )}
    </div>
  );
}
