import { sinceText } from '../rules/certFees.js';
import { activeSite, SITE_NAMES } from '../site.js';
import { sl } from '../rules/officialLabels.js';
import React, { useMemo, useState } from 'react';
import { Icon } from './ui.jsx';
import { Relief } from './Cahier.jsx';
import AgendaModule from './AgendaModule.jsx';
import OrientationSheet from './OrientationSheet.jsx';
import { FamilyDocuments, TermsGate } from './InternalResources.jsx';
import { currentStudent, currentSchool, currentNews } from '../online/school.js';
import { newsFor } from '../online/schoolNews.js';
import EngagementsCard from './EngagementsCard.jsx';
import { lifeSummary, lifeLine, lifeInTerm } from '../rules/studentLife.js';
import { TERMS, termOfDate } from '../rules/terms.js';
import { loadTimetable } from '../timetableStore.js';
import { loadChanges } from './TimetableChanges.jsx';
import { dayCourses, nowNext, shortSubject, subjectColor as courseColor } from '../rules/timetableGrid.js';
import { sheetKind } from '../rules/orientationSheet.js';
import { STEPS } from '../data/terminale.js';
import { keyDateAlerts } from '../rules/keyDates.js';
import { formatDateFr } from '../rules/calendar.js';
import { today, nowTime, addDays } from '../clock.js';
import { isSchoolDay } from '../rules/discipline.js';
import { DEFAULT_SETTINGS } from '../data/settings.js';
import { liveNotesView } from '../online/autoNotes.js';
import { inBulletinOrder } from '../rules/studentNotes.js';
import CertificateRequest from './CertificateRequest.jsx';
import { fetchDoc } from '../online/docs.js';
import FamilyFeesView from './FamilyFeesView.jsx';
import DeclicCard from './DeclicCard.jsx';
import { homeworkKey, homeworkView } from '../online/homework.js';

// Portail des élèves, version en ligne  : emploi du temps du jour,
// agenda, documents de l'école, orientation (fiche + calendrier Parcoursup). Les autres rubriques sont visibles
// avec « en cours de création » ; l'onglet École montre les annonces et la vie de l'école publiées ; Aucune donnée fictive.
const TABS = [['home', 'Accueil', 'home'], ['orientation', 'Orientation', 'compass'], ['notes', 'Notes', 'pen'], ['agenda', 'Agenda', 'calendar'], ['more', 'Autres', 'menu']];
const MORE = [
  ['viesco', 'Ma vie scolaire', 'alert', true],
  ['school', 'Vie de l\'école', 'sparkles', true],
  ['schooldocs', 'Règlement et chartes', 'check', true],
  ['certificat', 'Certificat de scolarité', 'doc', true],
  ['messages', 'Messages', 'bell', false],
  ['documents', 'Documents et autorisations', 'doc', false],
  ['library', 'Bibliothèque', 'book', false],
  ['stages', 'Stages', 'cap', false],
];
const ORIENT = /parcoursup|campus france|orientation|salon|post-?bac|voeux|vœux/i;

const Box = ({ title, children }) => (
  <section className="rounded-2xl bg-white p-4 shadow-soft">
    {title && <h2 className="mb-2 font-display text-base font-semibold text-navy-900">{title}</h2>}
    {children}
  </section>
);
const Soon = ({ title }) => (
  <Box title={title}>
    <p className="text-sm text-slate-600">Cette rubrique est <strong>en cours de création</strong>. Elle arrivera prochainement.</p>
  </Box>
);

function Today({ me, settings }) {
  const date = today(); const time = nowTime();
  // jours de classe seulement (vacances et jours fériés du calendrier de l'école)
  const coursesOn = (d) => (isSchoolDay(d, { ...settings, calendar: settings?.calendar ?? [] }) ? dayCourses(loadTimetable(), me.cls, d, settings, loadChanges()) : []);
  const courses = coursesOn(date);
  const { now, next } = nowNext(courses, time);
  // plus de cours aujourd'hui (soir, week-end, vacances) : le prochain jour de cours, dans les trois semaines
  const over = courses.every((c) => c.end <= time || c.status === 'ANNULE');
  const upcoming = useMemo(() => {
    if (!over) return null;
    for (let k = 1; k <= 21; k += 1) {
      const d = addDays(date, k); const list = coursesOn(d);
      if (list.length) return { date: d, list };
    }
    return null;
  }, [over, date, me.cls, settings]);
  const card = (label, c) => (
    <div className="flex-1 rounded-xl p-3" style={{ background: c ? courseColor(c) : '#f1f5f9' }}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-700">{label}</p>
      {c ? <><p className="text-sm font-semibold text-slate-900">{shortSubject(c)}</p><p className="text-xs text-slate-700">{c.start.replace(':', 'h')}–{c.end.replace(':', 'h')}{c.room ? ` · ${c.room}` : ''}</p>
        {c.status === 'DEPLACE' && <p className="text-xs font-semibold text-red-700">Cours déplacé</p>}</>
        : <p className="text-sm text-slate-600">{label === 'Maintenant' ? 'Pas de cours' : 'Plus de cours aujourd\'hui'}</p>}
    </div>
  );
  return (
    <Box title={`Aujourd'hui — ${formatDateFr(date)}`}>
      {courses.length === 0 ? <p className="text-sm text-slate-600">Pas de cours aujourd'hui.</p> : (
        <>
          <div className="flex gap-2">{card('Maintenant', now)}{card('Ensuite', next)}</div>
          <ul className="mt-3 space-y-1">
            {courses.map((c) => (
              <li key={c.id} className={`flex items-center gap-2 text-sm ${c.status === 'ANNULE' ? 'text-red-700 line-through' : c.end <= time ? 'text-slate-400' : 'text-slate-800'}`}>
                <span className="w-24 shrink-0 tabular-nums">{c.start.replace(':', 'h')}–{c.end.replace(':', 'h')}</span><span>{shortSubject(c)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {upcoming && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <p className="text-sm font-semibold text-navy-900">Prochains cours — {formatDateFr(upcoming.date)}</p>
          <ul className="mt-1 space-y-1">
            {upcoming.list.map((c) => (
              <li key={c.id} className={`flex items-center gap-2 text-sm ${c.status === 'ANNULE' ? 'text-red-700 line-through' : 'text-slate-800'}`}>
                <span className="w-24 shrink-0 tabular-nums">{c.start.replace(':', 'h')}–{c.end.replace(':', 'h')}</span><span>{shortSubject(c)}{c.room ? ` · ${c.room}` : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Box>
  );
}

/** Onglet École : annonces adressées aux élèves et vie de l'école, en lecture seule (publiées par la Direction). */
function SchoolNews({ me }) {
  const news = currentNews();
  const annonces = newsFor(news, me.cls);
  const posts = news?.posts ?? [];
  const [open, setOpen] = useState(null);
  const day = (d) => (d ? formatDateFr(String(d).slice(0, 10)) : '');
  return (
    <>
      <Box title="Annonces">
        {annonces.length ? (
          <ul className="space-y-3">{annonces.map((a) => (
            <li key={a.id} className={`rounded-xl px-3 py-2.5 ${a.pinned ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-slate-50'}`}>
              <p className="text-sm font-semibold text-slate-900">{a.pinned ? 'À la une : ' : ''}{a.title}</p>
              <p className="text-xs text-slate-500">{day(a.at)}</p>
              {a.text && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{a.text}</p>}
              {a.photos?.length > 0 && <div className="mt-2 grid grid-cols-3 gap-1.5">{a.photos.map((src, i) => <button key={i} type="button" onClick={() => setOpen(src)} className="overflow-hidden rounded-lg bg-slate-100" aria-label={`Agrandir la photo ${i + 1}`}><img src={src} alt="" className="aspect-[4/3] w-full object-cover" /></button>)}</div>}
            </li>
          ))}</ul>
        ) : <p className="text-sm text-slate-600">Pas d'annonce pour le moment.</p>}
      </Box>
      <h2 className="px-1 pt-2 font-display text-base font-semibold text-navy-900">Vie de l'école</h2>
      {posts.length ? posts.map((p) => (
        <article key={p.id} className="rounded-2xl bg-white p-4 shadow-soft">
          <h3 className="font-display text-[15px] font-semibold text-slate-900">{p.title}</h3>
          <p className="mb-2 text-xs text-slate-500">{day(p.date)}{p.parent ? ` · album « ${posts.find((x) => x.id === p.parent)?.title ?? ''} »` : ''}</p>
          {p.text && <p className="mb-2 text-sm text-slate-700">{p.text}</p>}
          <div className="grid grid-cols-3 gap-1.5">{p.photos.map((src, i) => <button key={i} type="button" onClick={() => setOpen(src)} className="overflow-hidden rounded-lg bg-slate-100" aria-label={`Agrandir la photo ${i + 1}`}><img src={src} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" /></button>)}</div>
        </article>
      )) : <Box><p className="text-sm text-slate-600">Les photos des actions de l'école paraîtront ici.</p></Box>}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4" role="dialog" aria-label="Photo" onClick={() => setOpen(null)}>
          <img src={open} alt="Photo en grand" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
    </>
  );
}

const frDate = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const COLLE = { A_FAIRE: ['à faire', 'bg-amber-50 text-amber-900'], FAITE: ['faite', 'bg-emerald-50 text-emerald-800'], NON_FAITE: ['non faite', 'bg-red-50 text-red-800'], ANNULEE: ['annulée', 'bg-slate-100 text-slate-600'] };
/** Vie scolaire de l'élève (déposée sur sa fiche par l'équipe) : ce qui le concerne, du plus récent au plus ancien. */
function MyLife({ life: all }) {
  const [term, setTerm] = useState(() => termOfDate(today()));
  if (!all) return <Box title="Ma vie scolaire"><p className="text-sm text-slate-600">Rien pour l'instant.</p></Box>;
  const life = lifeInTerm(all, term, termOfDate);
  const short = (x) => shortSubject({ subject: x });
  const day = (iso) => { if (!iso) return 'date non notée'; const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`); return `${d.toLocaleDateString('fr-FR', { weekday: 'short' })} ${frDate(iso).slice(0, 5)}`; };
  const pill = (ok, yes, no) => <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>{ok ? yes : no}</span>;
  // rubrique affichée seulement si elle contient quelque chose (pas de « Objets confisqués (0) »)
  const block = (title, list, render) => (list.length ? (
    <Box title={`${title} (${list.length})`}>
      <ul className="space-y-1.5 text-sm">{list.map((x, i) => <li key={i} className="rounded-lg bg-slate-50 px-3 py-2">{render(x)}</li>)}</ul>
    </Box>
  ) : null);
  const empty = ['absences', 'retards', 'colles', 'mesures', 'oublis', 'objets'].every((k) => !(life[k] ?? []).length);
  const absLine = (a, late) => { const l = lifeLine(a.slot, { late, short }); return (
    <span className="flex items-start justify-between gap-2"><span><span className="font-medium">{day(a.date)}</span>{l.when ? ` · ${l.when}` : ''}{l.courses.length > 0 && <span className="block text-xs text-slate-500">{l.courses.join(', ')}</span>}</span>
      {late ? pill(a.justified, 'justifié', 'non justifié') : pill(a.justified, 'justifiée', 'non justifiée')}</span>); };
  const nj = (life.absences ?? []).filter((a) => !a.justified).length;
  const todo = (life.colles ?? []).filter((c) => c.status === 'A_FAIRE').length;
  const count = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  return (
    <>
      <p className="px-1 text-sm text-slate-600">Ce que la vie scolaire, la Direction et tes professeurs ont noté pour toi. Une question ou une erreur ? Parles-en à la vie scolaire.</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
        {[...TERMS.map((t) => [t.id, t.label]), ['ALL', "Toute l'année"]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={term === id} onClick={() => setTerm(id)} className={`rounded-full px-3 py-1 text-sm font-medium ${term === id ? 'bg-navy-900 text-white' : 'bg-white text-navy-800 ring-1 ring-slate-200'}`}>{label}</button>
        ))}
      </div>
      {empty ? <Box title="Ma vie scolaire"><p className="text-sm text-slate-600">Rien de noté pour cette période.</p></Box> : <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[[count(life.absences.length, 'absence', 'absences'), nj ? `dont ${nj} non justifiée${nj > 1 ? 's' : ''}` : 'toutes justifiées', nj > 0],
          [count(life.retards.length, 'retard', 'retards'), '', false],
          [count(life.mesures.length, 'punition', 'punitions'), '', life.mesures.length > 0],
          [count(todo, 'colle à faire', 'colles à faire'), '', todo > 0]].filter(([a]) => !a.startsWith('0 ')).map(([a, b, warn]) => (
          <p key={a} className={`rounded-xl p-2 text-center text-sm ${warn ? 'bg-amber-50 text-amber-900' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}><strong className="block">{a}</strong>{b && <span className="text-xs">{b}</span>}</p>
        ))}
      </div>}
      {block('Absences', life.absences ?? [], (a) => absLine(a, false))}
      {block('Retards', life.retards ?? [], (a) => absLine(a, true))}
      {block('Colles et TIG', life.colles ?? [], (c) => <span className="flex items-start justify-between gap-2"><span>{c.tig ? 'TIG' : `Colle de ${c.hours} h`} · {frDate(c.when)}{String(c.when).length > 10 ? ` à ${String(c.when).slice(11, 16).replace(':', 'h')}` : ''}<span className="block text-xs text-slate-500">{c.reason}</span></span><span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${COLLE[c.status]?.[1] ?? ''}`}>{COLLE[c.status]?.[0] ?? c.status}</span></span>, 'Aucune.')}
      {block('Punitions et sanctions', life.mesures ?? [], (m) => <><span className={m.sanction ? 'font-semibold text-red-800' : 'font-medium'}>{m.label}</span> · {frDate(m.date)}<span className="block text-xs text-slate-500">{m.reason}</span></>)}
      {block('Oublis', life.oublis ?? [], (f) => <>{f.kind} · {frDate(f.date)}{f.note ? <span className="block text-xs text-slate-500">{f.note}</span> : null}</>)}
      {block('Objets confisqués', life.objets ?? [], (o) => <>{o.warning ? 'Avertissement' : o.object} · {frDate(o.at)} · {o.returned ? 'rendu' : 'à la vie scolaire'}<span className="block text-xs text-slate-500">{o.reason}</span></>)}
    </>
  );
}

// repères d'orientation des classes sans fiche de dialogue (la 2de et la Terminale ont la leur)
const ADVICE = (cls) => (/^3e/.test(cls) ? ['Après la 3e', [
  'Choisir entre la seconde générale et technologique et la voie professionnelle (bac pro, CAP).',
  'En parler avec ton professeur principal et tes parents dès le 2e trimestre.',
  'Le diplôme national du brevet (DNB) a lieu en juin.',
]] : /^1re/.test(cls) ? ['En Première', [
  'Tu passes le bac en candidat libre : pas de contrôle continu, chaque matière se passe en épreuve.',
  /STMG/.test(cls)
    ? 'Épreuves de fin de Première : français (écrit et oral), mathématiques, histoire-géographie, EMC, anglais, espagnol et sciences de gestion et numérique.'
    : 'Épreuves de fin de Première : français (écrit et oral), mathématiques, histoire-géographie, EMC, enseignement scientifique, anglais, espagnol et la spécialité que tu abandonnes.',
  /STMG/.test(cls) ? 'En Terminale STMG, l\'école propose la spécialité Mercatique. D\'autres lycées proposent aussi Gestion et finance, Ressources humaines et communication ou Systèmes d\'information de gestion.' : 'En fin de Première, tu gardes 2 de tes 3 spécialités pour la Terminale.',
  'Commence à regarder les formations après le bac (BTS, BUT, licences, écoles) : la Terminale arrive vite.',
]] : ['Découvrir les métiers', [
  'Le collège t\'aide à découvrir les métiers et les formations, pas à pas.',
  'Parle de tes centres d\'intérêt avec ton professeur principal et ta famille.',
  'En 3e, tu choisiras ta voie au lycée.',
]]);
function Orientation({ me, school, preview = false }) {
  const dated = (school?.events ?? []).filter((e) => ORIENT.test(e.title) && (!e.classes?.length || e.classes.includes(me.cls)))
    .sort((a, b) => a.date.localeCompare(b.date));
  const isTle = /^Terminale/.test(me.cls);
  return (
    <>
      {sheetKind(me.cls) && <Box><OrientationSheet student={`${me.lastName} ${me.firstName}`.trim()} cls={me.cls} role={preview ? 'APERCU' : 'ELEVE'} by={`${me.lastName} ${me.firstName}`.trim()} /></Box>}
      {isTle && (
        <Box title="Calendrier Parcoursup">
          {dated.length > 0 && (
            <ul className="mb-3 space-y-2">{dated.map((e) => (
              <li key={e.id} className="rounded-lg bg-navy-50 px-3 py-2 text-sm"><p className="font-semibold text-navy-900">{formatDateFr(e.date)}{e.end && e.end.length === 10 && e.end !== e.date ? ` → ${formatDateFr(e.end)}` : ''}</p><p className="text-slate-700">{e.title}</p></li>
            ))}</ul>
          )}
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Les grandes étapes</p>
          <ol className="space-y-1.5 text-sm text-slate-700">{STEPS.PARCOURSUP.map(([when, what]) => <li key={when}><strong>{when}</strong> : {what}</li>)}</ol>
          <p className="mt-3 text-xs text-slate-500">Les dates officielles sont publiées chaque année sur parcoursup.fr. L'école ajoute ici ses propres rendez-vous.</p>
        </Box>
      )}
      {!sheetKind(me.cls) && !isTle && <Box title={ADVICE(me.cls)[0]}><ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">{ADVICE(me.cls)[1].map((x) => <li key={x}>{x}</li>)}</ul></Box>}
      {!isTle && dated.length > 0 && (
        <Box title="Rendez-vous d'orientation"><ul className="space-y-2">{dated.map((e) => (
          <li key={e.id} className="rounded-lg bg-navy-50 px-3 py-2 text-sm"><p className="font-semibold text-navy-900">{formatDateFr(e.date)}</p><p className="text-slate-700">{e.title}</p></li>
        ))}</ul></Box>
      )}
    </>
  );
}

const fmt = (n) => (n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));
const shortDate = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
/** Terminale : projection au bac envoyée par la Direction (notes de 1re acquises, bac blanc, notes en classe). */
export function BacProjection({ bac }) {
  if (!bac) return null;
  const n = (v) => (v == null ? '—' : String(Math.round(v * 100) / 100).replace('.', ','));
  const need = (t) => (bac.needed?.[t] == null ? 'hors d\'atteinte' : n(bac.needed[t]));
  return (
    <Box title="Ma projection au bac">
      <div className="space-y-2 text-sm text-slate-700">
        {bac.acquiredAverage != null && <p>Déjà acquis en 1re : <strong>{n(bac.acquiredAverage)}</strong> de moyenne, sur {bac.acquiredCoef} coefficients (sur {bac.total}).</p>}
        <p>Pour finir avec <strong>10</strong>, <strong>12</strong> ou <strong>14</strong> au bac, il te faut en moyenne aux épreuves de Terminale : <strong>{need(10)}</strong> · <strong>{need(12)}</strong> · <strong>{need(14)}</strong>.</p>
        <div className="grid grid-cols-2 gap-2">
          <p className="rounded-xl bg-navy-50 p-2 text-center"><span className="block text-xs text-slate-600">{bac.blancTitle ?? 'Bac blanc'}</span><strong className="text-lg text-navy-900">{n(bac.blancAverage)}</strong>{bac.projectedBlanc != null && <span className="block text-xs text-slate-600">bac projeté {n(bac.projectedBlanc)}</span>}</p>
          <p className="rounded-xl bg-emerald-50 p-2 text-center"><span className="block text-xs text-slate-600">Mes notes en classe</span><strong className="text-lg text-emerald-900">{n(bac.classAverage)}</strong>{bac.projectedClass != null && <span className="block text-xs text-slate-600">bac projeté {n(bac.projectedClass)}</span>}</p>
        </div>
        <details className="text-xs"><summary className="cursor-pointer font-medium text-navy-700">Épreuve par épreuve</summary>
          <table className="mt-2 w-full"><thead><tr className="text-left text-slate-500"><th className="py-1">Épreuve</th><th className="text-center">Coef.</th><th className="text-center">Bac blanc</th><th className="text-center">En classe</th></tr></thead>
            <tbody>{(bac.parts ?? []).map((p) => <tr key={p.label} className="border-t border-slate-100"><td className="py-1 pr-2">{p.label}</td><td className="text-center">{p.coef}</td><td className="text-center tabular-nums">{p.blanc === 'ABS' ? 'Abs.' : n(p.blanc == null ? null : Number(p.blanc))}</td><td className="text-center tabular-nums">{n(p.classe)}</td></tr>)}</tbody></table>
        </details>
        <p className="text-xs text-slate-500">Une estimation pour t'aider à t'organiser : au bac, seules les épreuves comptent. Vise d'abord les épreuves à gros coefficient.</p>
      </div>
    </Box>
  );
}

/** Trimestre d'un libellé (« 2e trimestre », « 1er Trimestre ») ; null s'il est inconnu. */
const termIdOf = (label) => TERMS.find((t) => String(label ?? '').toLowerCase().startsWith(t.label.toLowerCase()))?.id ?? null;
/**
 * Mes notes par trimestre : trois boutons. Le trimestre en cours montre les devoirs validés par les professeurs
 * (au fil du trimestre) ; un trimestre fini, les notes arrêtées publiées par la Direction.
 */
function NotesByTerm({ live, published, fresh }) {
  const byTerm = {};
  if (published?.subjects?.length && termIdOf(published.term)) byTerm[termIdOf(published.term)] = { notes: published, live: false };
  if (live?.subjects?.length && termIdOf(live.term)) byTerm[termIdOf(live.term)] = { notes: live, live: true };
  const now = termOfDate(today());
  const [term, setTerm] = useState(() => (byTerm[now] ? now : Object.keys(byTerm).sort().pop() ?? now));
  const shown = byTerm[term];
  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Trimestre" className="flex gap-2">
        {TERMS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={term === t.id} onClick={() => setTerm(t.id)}
            className={`flex-1 rounded-full px-3 py-1.5 text-sm font-medium ${term === t.id ? 'bg-navy-900 text-white' : 'bg-white text-navy-800 ring-1 ring-slate-200'}`}>{t.label.replace(' trimestre', ' trim.')}</button>
        ))}
      </div>
      {shown ? <StudentNotes notes={shown.notes} live={shown.live} fresh={fresh} />
        : <Box title={`Mes notes — ${TERMS.find((t) => t.id === term)?.label}`}><p className="text-sm text-slate-600">{term > now ? 'Ce trimestre n\'a pas encore commencé.' : 'Pas encore de note pour ce trimestre. Une note apparaît ici dès que ton professeur a validé le devoir.'}</p></Box>}
    </div>
  );
}

/** Mes notes : publiées par la Direction (document de l'élève, champ notes). */
export function StudentNotes({ notes, live = false, fresh = [], parent = false }) {
  const [open, setOpen] = useState(null);
  if (!notes?.subjects?.length) return <Box title={parent ? 'Notes' : 'Mes notes'}><p className="text-sm text-slate-600">{parent ? 'Les notes' : 'Tes notes'} ne sont pas encore ouvertes. Elles apparaîtront ici dès que l'école les publiera.</p></Box>;
  return (
    <div className="space-y-2">
      <Box title={`Mes notes — ${notes.term}`}>
        {/* pas de moyenne générale (choix de la Direction) : une bonne moyenne peut cacher une matière très faible */}
        {notes.publishedAt && <p className="mt-1 text-xs text-slate-500">{live ? 'Mis à jour le' : 'Notes arrêtées le'} {shortDate(notes.publishedAt.slice(0, 10))}. Touche une matière pour voir les devoirs.</p>}
      </Box>
      <section className="divide-y divide-slate-100 rounded-2xl bg-white shadow-soft">
        {inBulletinOrder(notes.subjects, notes.order).map((x) => (
          <div key={x.subject}>
            <button type="button" aria-expanded={open === x.subject} onClick={() => setOpen(open === x.subject ? null : x.subject)} className="flex w-full items-baseline justify-between gap-2 px-4 py-2.5 text-left">
              <span className="min-w-0 text-sm font-medium text-navy-900">{sl(x.subject, x.cls)}{fresh.includes(x.subject) && <span className="ml-2 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">Nouveau</span>}</span>
              <span className="whitespace-nowrap text-sm"><strong className="text-navy-900">{fmt(x.avg)}</strong><span className="text-xs text-slate-500"> · classe {fmt(x.classAvg)}</span> <span aria-hidden="true" className="text-slate-400">{open === x.subject ? '▾' : '›'}</span></span>
            </button>
            {open === x.subject && (
              <ul className="space-y-1 px-4 pb-3 text-sm">
                {x.evals.map((e, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 text-slate-700">{e.title} <span className="text-xs text-slate-500">{shortDate(e.date)}{e.coef !== 1 ? ` · coef. ${String(e.coef).replace('.', ',')}` : ''}</span></span>
                    <span className="whitespace-nowrap"><strong className="text-slate-900">{e.mark}</strong>{e.scale !== 20 && /^\d/.test(e.mark) ? <span className="text-xs text-slate-500">/{e.scale}</span> : ''}{e.classAvg != null ? <span className="text-xs text-slate-500"> · cl. {fmt(e.classAvg)}</span> : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

// Nouvelles notes : comparées, sur le téléphone de l'élève, à celles qu'il a déjà vues (aucune donnée en plus).
const evKeys = (n) => (n?.subjects ?? []).flatMap((x) => (x.evals ?? []).map((e) => [x.subject, `${n.term}|${x.subject}|${e.title}|${e.date}|${e.mark}`]));
const seenKey = (id) => `ent-notes-vues:${id}`;
function useNewNotes(me, enabled) {
  const all = enabled ? [...evKeys(me?.notesLive ? liveNotesView(me.notesLive) : null), ...evKeys(me?.notes)] : [];
  const [state] = useState(() => {
    if (!enabled) return { subjects: [], count: 0 };
    let seen = null; try { seen = JSON.parse(localStorage.getItem(seenKey(me.id))); } catch { /* stockage indisponible */ }
    if (!Array.isArray(seen)) { try { localStorage.setItem(seenKey(me.id), JSON.stringify(all.map(([, k]) => k))); } catch { /* */ } return { subjects: [], count: 0 }; } // première fois : rien de « nouveau »
    const fresh = all.filter(([, k]) => !seen.includes(k));
    return { subjects: [...new Set(fresh.map(([sub]) => sub))], count: fresh.length };
  });
  const markSeen = () => { if (enabled) try { localStorage.setItem(seenKey(me.id), JSON.stringify(all.map(([, k]) => k))); } catch { /* */ } };
  return { ...state, markSeen };
}

/** Cahier de textes de la classe (mise à jour 260), quand la Direction l'a ouvert. */
function useHomework(me, school, preview) {
  const enabled = school?.features?.['cahier-textes'] === 'TOUS' && Boolean(me?.cls) && !preview;
  const [list, setList] = useState(null);
  React.useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    fetchDoc(homeworkKey(me.cls)).then((d) => live && setList(Array.isArray(d?.value) ? d.value : []), () => live && setList([]));
    return () => { live = false; };
  }, [enabled, me?.cls]);
  return { enabled, ...homeworkView(list ?? [], today()), loaded: list !== null };
}
const dueLabel = (iso) => formatDateFr(iso).replace(/ \d{4}$/, '');
function HomeworkTodo({ items, cls }) {
  return items.length ? (
    <ul className="space-y-2">{items.map((e) => (
      <li key={e.id} className="text-sm"><span className="font-semibold text-navy-900">Pour le {dueLabel(e.due)}</span> · {sl(e.subject, cls)}<p className="text-slate-700">{e.todo}</p></li>
    ))}</ul>
  ) : <p className="text-sm text-slate-600">Rien à faire pour l'instant.</p>;
}

const Passthrough = ({ children }) => children;
// parent (OnlineParentPortal) : le portail de son enfant, en lecture seule (ni orientation à remplir, ni demande de certificat)
export default function OnlineStudentPortal({ settings, preview = null, student = null, parent = null }) {
  const me = preview ?? student ?? currentStudent(); const school = currentSchool();
  // ordre des matières du bulletin (fiche de l'école, recopié par la Direction), sinon celui des notes publiées
  const order = school?.subjectOrder?.length ? school.subjectOrder : (me?.notes?.order ?? []);
  const live = liveNotesView(me?.notesLive, order);
  const published = me?.notes?.subjects?.length ? { ...me.notes, subjects: inBulletinOrder(me.notes.subjects, order) } : me?.notes;
  const latest = live ?? me?.notes; // notes du trimestre en cours (devoirs validés), sinon celles publiées
  const Gate = preview || parent ? Passthrough : TermsGate; // aperçu (Direction) : pas de chartes ; parent : acceptées sur son accueil
  const [view, setView] = useState('home');
  const news = useNewNotes(me, Boolean(me?.id) && !preview);
  const [badge, setBadge] = useState(news.count);
  const hw = useHomework(me, school, preview);
  const st = { ...(settings ?? DEFAULT_SETTINGS), ...(school?.calendar ? { calendar: school.calendar } : {}) };
  if (!me) return (
    <div className="mx-auto max-w-md p-4"><Box title="Compte pas encore relié à une classe"><p className="text-sm text-slate-700">Ton compte existe, mais ta classe n'est pas encore indiquée. Préviens la Direction.</p></Box></div>
  );
  const go = (v) => { setView(v); window.scrollTo(0, 0); if (v === 'notes' && badge) { news.markSeen(); setBadge(0); } };
  const first = me.usualName?.trim() || (me.firstName ?? '').split(/\s+/)[0];
  const tabs = parent ? TABS.filter(([id]) => id !== 'orientation') : TABS;
  const isTab = tabs.some(([id]) => id === view);
  return (
    <div data-vue={view} className={`portail mx-auto flex min-h-[calc(100vh-9rem)] w-full flex-col ${preview ? 'apercu max-w-md' : ''}`}>
      <header className="px-5 pb-1 pt-4">
        <p className="text-xs font-medium text-slate-500">Chateaubriand · {SITE_NAMES[activeSite()]} · {me.cls}</p>
        <h1 className="font-display text-2xl font-semibold text-navy-900">{parent ? `${first} ${me.lastName ?? ''}`.trim() : `Bonjour ${first}`}</h1>
      </header>
      <main className="flex-1 space-y-3 p-4 pb-24">
        <Gate phone viewer="ELEVE" account={me.id}>
          {!isTab && <button type="button" onClick={() => go('more')} className="text-sm font-medium text-navy-600">‹ Autres</button>}
          {view === 'home' && (<div className="pt-g space-y-3">
            <Today me={me} settings={st} />
            {hw.enabled && hw.loaded && (
              <Box title="Travail à faire">
                <HomeworkTodo items={hw.todo.slice(0, 4)} cls={me.cls} />
                <button type="button" onClick={() => go('cahier')} className="mt-3 text-sm font-medium text-navy-600">Tout le cahier de textes ›</button>
              </Box>
            )}
            {parent && me.frais && (
              <p className="rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-800">Frais de scolarité à régulariser depuis le {sinceText(me.frais.since)}. Merci de passer au secrétariat ; les certificats de scolarité sont délivrés après régularisation.</p>
            )}
            {keyDateAlerts(school?.events ?? [], today(), { cls: me.cls, before: 0 }).length > 0 && (
              <Box title="À ne pas manquer">
                <ul className="space-y-2">{keyDateAlerts(school?.events ?? [], today(), { cls: me.cls, before: 0 }).map((k) => (
                  <li key={k.id}><button type="button" onClick={() => !parent && go('orientation')} className={`w-full rounded-xl px-3 py-2 text-left text-sm ${k.ongoing ? 'bg-amber-50 text-amber-900' : 'bg-navy-50 text-navy-900'}`}>{k.text}</button></li>
                ))}</ul>
              </Box>
            )}
            {!parent && <DeclicCard cls={me.cls} />}
            {!parent && (
              <button type="button" onClick={() => go('orientation')} className="pt-l rounded-2xl bg-white p-4 text-left shadow-soft">
                <span className="vi" style={{ '--cb': '#E2C27C' }}><Relief name="boussole" /></span><span><span className="block font-semibold text-navy-900">Orientation{/^Terminale/.test(me.cls) ? ' et Parcoursup' : ''}</span><span className="text-sm text-slate-600">{sheetKind(me.cls) ? 'Ta fiche d\'orientation et le calendrier' : 'Les repères pour ton orientation'}</span></span><span aria-hidden="true">›</span>
              </button>
            )}
            {lifeSummary(me.vie) && (
              <button type="button" onClick={() => go('viesco')} className="pt-l rounded-2xl bg-white p-4 text-left shadow-soft">
                <span className="vi" style={{ '--cb': '#D9B48F' }}><Relief name="chrono" /></span><span><span className="block font-display text-base font-semibold text-navy-900">{parent ? 'Vie scolaire' : 'Ma vie scolaire'}</span><span className="text-sm text-slate-600">{lifeSummary(me.vie)}</span></span><span aria-hidden="true">›</span>
              </button>
            )}
            <EngagementsCard engagements={me.engagements} attestations={me.attestations} />
            {latest?.subjects?.length ? (
              <button type="button" onClick={() => go('notes')} className="pt-l rounded-2xl bg-white p-4 text-left shadow-soft">
                <span className="vi" style={{ '--cb': '#D8A6B8' }}><Relief name="plume" /></span><span><span className="block font-display text-base font-semibold text-navy-900">{parent ? 'Notes' : 'Mes notes'}</span><span className="text-sm text-slate-600">{latest.term}</span>{badge > 0 && <span className="mt-1 block text-sm font-semibold text-emerald-700">Nouvelles notes : {news.subjects.join(', ')}</span>}</span><span aria-hidden="true">›</span>
              </button>
            ) : <StudentNotes notes={null} parent={Boolean(parent)} />}
          </div>)}
          {view === 'school' && <SchoolNews me={me} />}
          {view === 'notes' && me.bac && <div className="mb-4"><BacProjection bac={me.bac} /></div>}
          {view === 'notes' && <NotesByTerm live={live} published={published} fresh={news.subjects} />}
          {view === 'agenda' && <AgendaModule compact role="ELEVE" cls={me.cls} settings={st} today={today()} />}
          {view === 'more' && (
            <div className="pt-m grid grid-cols-2 gap-3">
              {[...(parent && me.statement ? [['frais', 'Frais de scolarité', 'wallet', true]] : []), ...(hw.enabled ? [['cahier', 'Cahier de textes', 'calendar', true]] : []), ...MORE].filter(([id, , , ready]) => ready && !(parent && id === 'certificat')).map(([id, label0, icon, ready, label = parent ? label0.replace(/^Ma v/, 'V') : label0]) => ( // rubriques pas encore prêtes : masquées
                <button key={id} type="button" disabled={!ready} onClick={() => go(id)}
                  className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center text-sm font-medium shadow-soft ${ready ? 'bg-white text-slate-900' : 'bg-white/60 text-slate-400'}`}>
                  <Relief name={{ frais: 'pieces', cahier: 'livre', viesco: 'chrono', school: 'megaphone', schooldocs: 'balance', certificat: 'colonne' }[id] ?? 'trousse'} className="h-24 w-24" />
                  <span className="leading-tight">{label}</span>
                  {!ready && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Bientôt</span>}
                </button>
              ))}
            </div>
          )}
          {view === 'orientation' && <Orientation me={me} school={school} preview={Boolean(preview)} />}
          {view === 'viesco' && <MyLife life={me.vie} />}
          {view === 'cahier' && (<>
            <Box title="Travail à faire"><HomeworkTodo items={hw.todo} cls={me.cls} /></Box>
            <Box title="Fait en classe">
              {hw.recent.length ? <ul className="space-y-2">{hw.recent.map((e) => (
                <li key={e.id} className="text-sm"><span className="font-semibold text-navy-900">{dueLabel(e.date)}</span> · {sl(e.subject, e.cls ?? me.cls)}<p className="text-slate-700">{e.done}</p></li>
              ))}</ul> : <p className="text-sm text-slate-600">Aucune séance pour l'instant.</p>}
            </Box>
          </>)}
          {view === 'schooldocs' && <FamilyDocuments audience={parent ? 'PARENT' : 'ELEVE'} />}
          {parent && view === 'frais' && me.statement && <FamilyFeesView statement={me.statement} />}
          {view === 'certificat' && <CertificateRequest me={me} preview={Boolean(preview)} />}
          {MORE.some(([id, , , ready]) => id === view && !ready) && <Soon title={MORE.find(([id]) => id === view)[1]} />}
        </Gate>
      </main>
      <nav className={`pt-b ${preview ? 'sticky' : ''}`} aria-label="Portail élève">
        {tabs.map(([id, label, icon]) => (
          <button key={id} type="button" onClick={() => go(id)} aria-current={view === id ? 'page' : undefined}
            className={`relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${view === id ? 'text-navy-700' : 'text-slate-500'}`}><Icon name={icon} />{label}
            {id === 'notes' && badge > 0 && <span className="absolute right-[22%] top-1.5 min-w-[18px] rounded-full bg-red-600 px-1 text-[10px] leading-[18px] text-white" aria-label={`${badge} nouvelle(s) note(s)`}>{badge}</span>}</button>
        ))}
      </nav>
    </div>
  );
}
