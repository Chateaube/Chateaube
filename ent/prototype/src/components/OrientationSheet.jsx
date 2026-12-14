import React, { useState } from 'react';
import { Badge, Button } from './ui.jsx';
import { activeSite } from '../site.js';
import { TRACKS_2DE, STEPS_2DE, STEPS_TLE, sheetKind, currentStep, stepErrors, ranksLabel } from '../rules/orientationSheet.js';
import { printOnly } from '../print.js';
import { today } from '../clock.js';
import { ONLINE } from '../online/client.js';
import { saveDoc } from '../online/docs.js';

// Fiche de dialogue d'orientation, en ligne (modèles de l'école) : 2de et Terminale (post-bac).
// En ligne : le 1er trimestre de l'élève (2de : son souhait ; Terminale : ses vœux), puis l'avis du conseil (Terminale).
// Le reste (2de : 2e et 3e trimestres) se fait sur papier. Chaque étape est datée et signée par le compte.
// Démonstration : gardé dans ce navigateur.
const KEY = 'ent-fiches-orientation-v1';
export const loadSheets = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const saveSheets = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* stockage indisponible */ } };
// En ligne : chaque fiche est aussi un document du serveur « orientation:<compte de l'élève> » (l'élève l'écrit,
// la Direction et le secrétariat la lisent ; la Direction y ajoute l'avis du conseil).
const owners = {}; // élève (« NOM Prénom ») → compte
export function setSheetOwner(student, owner, sheet) {
  owners[student] = owner;
  if (sheet) { const all = loadSheets(); all[student] = sheet; saveSheets(all); }
}
const pushSheet = (student, cls, sheet) => { if (ONLINE && activeSite() === 'TMV' && owners[student]) saveDoc(`orientation:${owners[student]}`, 'ORIENTATION', owners[student], { student, cls, sheet }); };
const TODAY = today();
const dmy = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

const toggle = (list = [], v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
function Chips({ options, value = [], onChange, single = false, disabled = false, label }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((o) => {
        const on = single ? value === o : value.includes(o);
        return <button key={o} type="button" disabled={disabled} aria-pressed={on} onClick={() => onChange(single ? o : toggle(value, o))}
          className={`min-h-[36px] rounded-full px-3 text-xs font-medium ring-1 ${on ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-700 ring-slate-300'} disabled:opacity-60`}>{o}</button>;
      })}
    </div>
  );
}
const Box = ({ title, done, children, active }) => (
  <section className={`rounded-xl p-3 ${active ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-white ring-1 ring-slate-200'}`}>
    <p className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold text-slate-900">{title}{done && <Badge tone="green">✓ {done}</Badge>}</p>
    {children}
  </section>
);
const field = 'mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm';

/* ---------------- 2de ---------------- */
const FILIERES = [
  ['1re GÉNÉRALE (scientifique)', 'Aime les sciences et les mathématiques ; logique forte, aime analyser ; curieux·se face à un problème complexe ; apprécie la rigueur.', 'Spécialités : Mathématiques, Physique-Chimie, Sciences de la Vie et de la Terre (en 1re, 2 des 3 sont gardées en Terminale).', 'Études courtes (2 à 3 ans) : licences de sciences, BUT (génie civil, informatique…). Études longues (5 ans et +) : médecine, écoles d\'ingénieurs.'],
  ['1re TECHNOLOGIQUE STMG', 'S\'intéresse au commerce, à la gestion, à la communication ; préfère les exemples concrets et le travail en équipe ; aime s\'exprimer à l\'écrit et à l\'oral ; organisé·e.', 'Spécialités : Sciences de gestion et numérique, Management, Droit-Économie (en Terminale : mercatique / marketing).', 'Études courtes (2 à 3 ans) : BTS commerce, vente, communication ; BUT, licences gestion, marketing. Études longues : écoles de commerce.'],
];
function Ranks({ value = [], onChange, disabled }) {
  return (
    <div className="space-y-1.5">
      {value.map((t, i) => (
        <p key={t} className="flex items-center justify-between gap-2 rounded-lg bg-navy-50 px-3 py-2 text-sm"><span><strong>{i + 1}.</strong> {TRACKS_2DE[t]}</span>
          {!disabled && <span className="flex gap-1">{i > 0 && <button type="button" aria-label="Monter" onClick={() => onChange([t, ...value.filter((x) => x !== t)])} className="rounded px-2 text-navy-700">↑</button>}<button type="button" aria-label="Retirer" onClick={() => onChange(value.filter((x) => x !== t))} className="rounded px-2 text-red-700">✕</button></span>}</p>
      ))}
      {!disabled && Object.keys(TRACKS_2DE).filter((t) => !value.includes(t)).map((t) => (
        <button key={t} type="button" onClick={() => onChange([...value, t])} className="block min-h-[40px] w-full rounded-lg border border-dashed border-slate-300 px-3 text-left text-sm text-slate-700">＋ {TRACKS_2DE[t]}</button>
      ))}
    </div>
  );
}

// 2de : en ligne, seulement le souhait de l'élève au 1er trimestre (son avis, sans pression). Les 2e et 3e
// trimestres et la fiche de réflexion se font sur papier, signés par les représentants légaux.
function Seconde({ sheet, set, role, by }) {
  const [draft, setDraft] = useState({ ranks: [], why: '' });
  const [err, setErr] = useState([]);
  const editable = role === 'ELEVE' && !sheet.t1Wish;
  const w = sheet.t1Wish ?? draft;
  const send = () => { const e = stepErrors('t1Wish', draft); setErr(e); if (!e.length) set({ t1Wish: { ranks: draft.ranks, why: draft.why.trim(), at: TODAY, by } }); };
  return (
    <div className="space-y-3">
      <details className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
        <summary className="cursor-pointer text-sm font-semibold text-slate-900">Les deux voies proposées par l'établissement</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{FILIERES.map(([t, profil, ens, apres]) => <div key={t} className="rounded-lg bg-slate-50 p-2 text-xs text-slate-700"><p className="font-semibold text-navy-900">{t}</p><p className="mt-1"><strong>Profil :</strong> {profil}</p><p className="mt-1">{ens}</p><p className="mt-1"><strong>Après le bac :</strong> {apres}</p></div>)}</div>
      </details>
      <Box title="1er trimestre — mon souhait pour la 1re (à remplir avant le jeudi 10 décembre, 7 h)" done={sheet.t1Wish && `${ranksLabel(sheet.t1Wish.ranks)} · ${dmy(sheet.t1Wish.at)}`} active={editable}>
        <div className="space-y-2 text-sm text-slate-700">
          <p className="text-xs text-slate-600">Ton avis à ce jour, sans engagement : classe les voies par ordre de préférence.</p>
          {editable ? <Ranks value={draft.ranks} onChange={(ranks) => setDraft({ ...draft, ranks })} />
            : sheet.t1Wish ? <p className="font-medium">{ranksLabel(sheet.t1Wish.ranks)}</p> : <p className="text-slate-600">Rempli par l'élève depuis son compte.</p>}
          {(editable || w.why) && <label className="block text-xs text-slate-600">Pourquoi ? (facultatif)
            {editable ? <textarea rows={2} value={draft.why} onChange={(e) => setDraft({ ...draft, why: e.target.value })} className={field} /> : <span className="mt-1 block text-sm text-slate-800">« {w.why} »</span>}</label>}
          {editable && <Button className="w-full" onClick={send}>Envoyer mon souhait</Button>}
        </div>
      </Box>
      {err.length > 0 && <ul className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{err.map((e) => <li key={e}>· {e}</li>)}</ul>}
      <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">2e et 3e trimestres, et fiche de réflexion : sur papier, signés par les représentants légaux.</p>
    </div>
  );
}

/* ---------------- Terminale : post-bac ---------------- */
const RESOURCES = [
  ['Découverte des métiers', [['LinkedIn', 'https://www.linkedin.com'], ['Welcome to the Jungle', 'https://www.welcometothejungle.com'], ['Glassdoor', 'https://www.glassdoor.fr']]],
  ['Formations et orientation', [['Horizons21', 'https://www.horizons21.fr'], ['MonProjetSup', 'https://monprojetsup.fr'], ['Onisep', 'https://www.onisep.fr'], ['CIDJ', 'https://www.cidj.com']]],
  ['Thématiques', [['Alternance', 'https://www.alternance.emploi.gouv.fr'], ['Europe', 'https://www.euroguidance-france.org'], ['Enseignement à distance (CNED)', 'https://www.cned.fr'], ['Questions d\'orientation', 'https://www.monorientationenligne.fr']]],
];
const VOIES = { CPGE: ['Scientifique', 'Économique', 'Littéraire'], BTS: [], BUT: [], Licence: ['Sciences', 'Santé', 'Droit/Économie', 'Autre'], 'École spécialisée': ['Ingénieur', 'Commerce', 'Santé', 'Arts', 'Sport', 'Autre'] };

function PostBac({ sheet, set, role, by }) {
  const step = currentStep('TLE', sheet);
  const [d, setD] = useState(sheet.intentions ?? { formations: [{}, {}, {}], cities: ['', '', ''], gapYear: false });
  const [council, setCouncil] = useState('');
  const [err, setErr] = useState([]);
  const editable = role === 'ELEVE' && !sheet.intentions;
  const i = sheet.intentions ?? d;
  const send = () => { const e = stepErrors('intentions', d); setErr(e); if (!e.length) set({ intentions: { ...d, at: TODAY, by } }); };
  const voie = (k, patch) => setD({ ...d, voies: { ...d.voies, [k]: { ...(d.voies?.[k] ?? {}), ...patch } } });
  return (
    <div className="space-y-3">
      <details className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
        <summary className="cursor-pointer text-sm font-semibold text-slate-900">Ressources numériques pour ton projet</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">{RESOURCES.map(([t, links]) => <div key={t} className="text-xs"><p className="font-semibold text-navy-900">{t}</p>{links.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noopener noreferrer" className="block py-1 text-navy-700 underline">{l}</a>)}</div>)}</div>
      </details>
      <Box title="1er trimestre — mes vœux (à remplir avant le jeudi 10 décembre, 7 h)" done={sheet.intentions && dmy(sheet.intentions.at)} active={step?.key === 'intentions' && role === 'ELEVE'}>
        <div className="space-y-3 text-sm text-slate-700">
          <label className="flex items-center gap-2 font-medium"><input type="checkbox" disabled={!editable} checked={Boolean(i.gapYear)} onChange={(e) => setD({ ...d, gapYear: e.target.checked })} className="h-4 w-4" />Année sabbatique (pas d'études l'an prochain)</label>
          {!i.gapYear && (<>
            <div>
              <p className="mb-1 font-medium">Les 3 formations que je vise (l'intitulé)</p>
              {[0, 1, 2].map((n) => (
                <div key={n} className="mb-1.5 grid gap-1 sm:grid-cols-[1.4fr_1fr]">
                  <input disabled={!editable} aria-label={`Formation ${n + 1}`} placeholder={`${n + 1}. ${n === 0 ? 'ex. Licence de droit' : 'Formation'}`} value={i.formations?.[n]?.name ?? ''} onChange={(e) => setD({ ...d, formations: [0, 1, 2].map((m) => (m === n ? { ...(d.formations?.[m] ?? {}), name: e.target.value } : d.formations?.[m] ?? {})) })} className={field} />
                  <input disabled={!editable} aria-label={`Université ou école ${n + 1}`} placeholder="Université ou école (si je sais)" value={i.formations?.[n]?.school ?? ''} onChange={(e) => setD({ ...d, formations: [0, 1, 2].map((m) => (m === n ? { ...(d.formations?.[m] ?? {}), school: e.target.value } : d.formations?.[m] ?? {})) })} className={field} />
                </div>
              ))}
            </div>
          </>)}
          <div>
            <p className="mb-1 font-medium">Les 3 villes (ou pays) où je pense aller</p>
            <div className="grid gap-1 sm:grid-cols-3">{[0, 1, 2].map((n) => <input key={n} disabled={!editable} aria-label={`Ville ou pays ${n + 1}`} placeholder={`${n + 1}. Ville ou pays`} value={i.cities?.[n] ?? ''} onChange={(e) => setD({ ...d, cities: [0, 1, 2].map((m) => (m === n ? e.target.value : d.cities?.[m] ?? '')) })} className={field} />)}</div>
          </div>
          {editable && <Button className="w-full" onClick={send}>Envoyer mes vœux</Button>}
          {!sheet.intentions && role !== 'ELEVE' && <p className="text-slate-600">Remplie par l'élève depuis son compte.</p>}
        </div>
      </Box>
      {sheet.intentions && (
        <Box title="1er trimestre — avis du conseil de classe" done={sheet.council && dmy(sheet.council.at)} active={step?.key === 'council' && ['DIRECTION', 'BUREAU'].includes(role)}>
          {sheet.council ? <p className="text-sm text-slate-700">« {sheet.council.text} »<span className="block text-xs text-slate-600">La cheffe d'établissement</span></p>
            : ['DIRECTION', 'BUREAU'].includes(role) ? <>
              <textarea rows={3} value={council} onChange={(e) => setCouncil(e.target.value)} aria-label="Avis du conseil de classe" className={field} />
              <Button className="mt-2 w-full" onClick={() => { const e = stepErrors('council', { text: council }); setErr(e); if (!e.length) set({ council: { text: council.trim(), at: TODAY, by } }); }}>Enregistrer l'avis</Button>
            </> : <p className="text-xs text-slate-600">Après le conseil du 1er trimestre.</p>}
        </Box>
      )}
      {err.length > 0 && <ul className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{err.map((e) => <li key={e}>· {e}</li>)}</ul>}
    </div>
  );
}

/** La fiche d'un élève ; role : PARENT, ELEVE, DIRECTION, BUREAU (consultation pour les autres). */
export default function OrientationSheet({ student, cls, role, by }) {
  const kind = sheetKind(cls);
  const [all, setAll] = useState(loadSheets);
  if (!kind) return null;
  const sheet = all[student] ?? {};
  const set = (patch) => { const next = { ...all, [student]: { ...sheet, kind, ...patch } }; setAll(next); saveSheets(next); pushSheet(student, cls, next[student]); };
  const step = currentStep(kind, sheet);
  const steps = kind === '2DE' ? STEPS_2DE : STEPS_TLE;
  const printClass = `orient-print-${student.replace(/\W+/g, '-')}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-navy-900">{kind === '2DE' ? 'Fiche de dialogue pour l\'orientation à l\'issue de la seconde' : 'Fiche de dialogue post-bac'}</p>
          <p className="text-xs text-slate-600">{student} · {cls} · {step ? `en cours : ${step.label}` : 'fiche terminée'}</p>
        </div>
        <Button variant="secondary" className="!py-1 text-xs" onClick={() => printOnly(`.${printClass}`, 'size: A4 portrait;', `Fiche d'orientation — ${student}`)}>Imprimer</Button>
      </div>
      <ol className="flex flex-wrap gap-1" aria-label="Étapes">{steps.map(([k, , l], n) => <li key={k} title={l} className={`rounded-full px-2 py-0.5 text-[11px] ${sheet[k] ? 'bg-emerald-100 text-emerald-800' : step?.key === k ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'}`}>{n + 1}{sheet[k] ? ' ✓' : ''}</li>)}</ol>
      <div className={printClass}>
        {kind === '2DE' ? <Seconde sheet={sheet} set={set} role={role} by={by} /> : <PostBac sheet={sheet} set={set} role={role} by={by} />}
      </div>
    </div>
  );
}
