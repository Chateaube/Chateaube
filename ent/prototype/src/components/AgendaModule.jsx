import React, { useEffect, useMemo, useRef, useState } from 'react';
import { siteName } from '../site.js';
import { Badge, Button, Card } from './ui.jsx';
import { AGENDAS, agendaItems, agendasFor, closuresAsEvents, isExamClass, toIcs, overview, spread, hoursText, draftToEvent, eventToDraft, draftErrors } from '../rules/agenda.js';
import { SCHOOL_EVENTS, seedParcoursup, seedCouncils } from '../data/events.js';
import { shortSubject } from '../rules/timetableGrid.js';
import { ONLINE } from '../online/client.js';
import { currentRoster, servicesFor } from '../online/roster.js';
import { sameSubject } from '../rules/timetableImport.js';
import { loadMe } from '../identity.js';
import { usePersistent } from '../persist.js';
import { loadTimetable } from '../timetableStore.js';
import { plannedSessions } from '../rules/teachingHours.js';
import { DEFAULT_SETTINGS } from '../data/settings.js';
import { HOMEWORK } from '../data/homework.js';
import { saveFile } from '../download.js';
import { formatDateFr } from '../rules/calendar.js';
import { applyChanges } from '../rules/timetableChanges.js';
import { loadChanges } from './TimetableChanges.jsx';
import { loadEventProposals, saveEventProposal } from '../studentInitiativesStore.js';
import { approve, sendBack, trail, forward, cpeSendBack } from '../rules/publication.js';
import { askConfirm } from './Dialogs.jsx';
import { today, weekStart, addDays } from '../clock.js';
import { me } from '../identity.js';

// Événements proposés par le BDE : ils n'entrent au calendrier de l'école qu'une fois publiés par la Direction.
const publishedProposals = () => loadEventProposals().filter((e) => e.status === 'PUBLIEE').map((e) => ({ id: e.id, agenda: 'ECOLE', date: e.date, start: e.start, end: e.end, title: `${e.title} (BDE)`, place: e.place, classes: [] }));

function ProposalReview({ onChange, role }) {
  const cpe = role === 'VIE_SCOLAIRE'; // la CPE relit, la Direction publie
  const [list, setList] = useState(() => loadEventProposals().filter((e) => e.status === (cpe ? 'A_RELIRE' : 'EN_ATTENTE')));
  const [notes, setNotes] = useState({});
  const [err, setErr] = useState('');
  if (!list.length) return null;
  const actor = { role: cpe ? 'VIE_SCOLAIRE' : 'DIRECTION', name: cpe ? me('VIE_SCOLAIRE') : me('DIRECTION'), at: new Date().toISOString().slice(0, 16) };
  const run = (e, fn) => { try { saveEventProposal(fn(e)); setList(list.filter((x) => x.id !== e.id)); onChange(); } catch (x) { setErr(x.message); } };
  return (
    <Card title={cpe ? 'Événements proposés par le BDE — à relire' : 'Événements proposés par le BDE — à valider'}>
      {err && <p className="mb-2 text-sm text-red-700">{err}</p>}
      <ul className="space-y-2">{list.map((e) => (
        <li key={e.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-sm">
          <p className="font-semibold text-slate-900">{e.title}</p>
          <p className="text-slate-700">{e.date.split('-').reverse().join('/')} · {e.start.replace(':', 'h')}–{e.end.replace(':', 'h')}{e.place && ` · ${e.place}`}</p>
          {e.text && <p className="text-slate-600">{e.text}</p>}
          <p className="mt-1 text-xs text-slate-500">{trail(e)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button onClick={() => run(e, (x) => (cpe ? forward(x, actor) : approve(x, actor)))}>{cpe ? 'Transmettre à la Direction' : 'Publier au calendrier'}</Button>
            <input value={notes[e.id] ?? ''} onChange={(ev) => setNotes({ ...notes, [e.id]: ev.target.value })} placeholder="Remarque pour le BDE" aria-label="Remarque pour le BDE" className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
            <Button variant="secondary" disabled={!(notes[e.id] ?? '').trim()} onClick={() => run(e, (x) => (cpe ? cpeSendBack : sendBack)(x, actor, notes[e.id].trim()))}>Renvoyer</Button>
          </div>
        </li>
      ))}</ul>
    </Card>
  );
}

// Agendas : cours, calendrier de l'école, classes d'examen, équipe, devoirs — séparés, à afficher ensemble ou non, et à
// ajouter dans Google Agenda ou Apple Agenda (.ics ; avec le serveur, lien d'abonnement).

const CLASSES = ['6e', '5e', '4e', '3e', '2de', '1re STMG', '1re Générale', 'Terminale STMG', 'Terminale Générale'];
const START = weekStart(today()); // lundi de la semaine en cours
const FAMILY_LABEL = { EXAMENS: 'Examens', ECOLE: 'École' };
const WINDOW_DAYS = 21; // trois semaines affichées, puis « Voir la suite »
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Version téléphone (parents, élèves) : une bande de dates, puis le programme du jour choisi. */
function DayAgenda({ visible: all, shown, setShown, available, today }) {
  // téléphone (une seule classe) : « Espagnol » plutôt que « Espagnol — Terminale STMG »
  // et le nom court de la matière (MSGN, HGE…), comme sur l'emploi du temps
  const visible = all.map((i) => { if (i.agenda !== 'COURS') return i; const m = i.title.match(/^(.*?) — [^—(]+( \(.+\))?$/); return m ? { ...i, title: `${shortSubject({ subject: m[1] })}${m[2] ?? ''}` } : i; });
  // les 3 prochains jours qui ont quelque chose ; puis « À venir » : les 3 événements suivants (sans les cours)
  const dates = [...new Set(visible.filter((i) => i.date >= today).map((i) => i.date))].sort().slice(0, 3);
  const limit = dates[dates.length - 1] ?? today;
  const later = visible.filter((i, n) => i.date > limit && i.agenda !== 'COURS' && (!i.period || visible.findIndex((x) => x.ref === i.ref) === n)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const [day, setDay] = useState(dates[0]);
  const list = visible.filter((i) => i.date === day);
  const following = dates.slice(dates.indexOf(day) + 1);
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const short = (iso) => { const [wd, n] = formatDateFr(iso).split(' '); return [wd, n, MONTHS[Number(iso.slice(5, 7)) - 1]]; };
  return (
    <div className="space-y-3">
      <h1 className="px-1 font-display text-lg font-semibold text-navy-900">Agenda</h1>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Afficher">
        <span className="text-xs text-slate-600">Afficher :</span>
        {available.map((k) => (
          <button key={k} type="button" aria-pressed={shown.includes(k)} onClick={() => setShown(shown.includes(k) ? shown.filter((x) => x !== k) : [...shown, k])}
            className={`min-h-[36px] rounded-full px-3 text-xs font-medium ring-1 ${shown.includes(k) ? 'bg-navy-50 text-navy-900 ring-navy-300' : 'bg-white text-slate-500 ring-slate-200 line-through'}`}>{shown.includes(k) ? '✓ ' : ''}{FAMILY_LABEL[k] ?? AGENDAS[k].label}</button>
        ))}
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Jours">
        {dates.map((d) => {
          const [wd, n, m] = short(d);
          return (
            <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)}
              className={`flex w-14 shrink-0 flex-col items-center rounded-xl py-1.5 text-[11px] ${d === day ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 shadow-soft'}`}>
              <span>{wd.slice(0, 3)}.</span><span className="text-base font-semibold">{n === '1er' ? '1' : n}</span><span>{m}</span>
            </button>
          );
        })}
      </div>
      <div className="rounded-2xl bg-white p-3 shadow-soft">
        <p className="mb-2 text-xs font-semibold text-slate-500">{day ? cap(formatDateFr(day)) : 'Rien de prévu'}</p>
        <ul className="space-y-1.5">
          {list.map((i) => (
            <li key={i.id} className="flex items-start gap-2 rounded-lg border border-slate-100 px-2.5 py-2 text-sm">
              <span className="w-[86px] shrink-0 whitespace-nowrap text-xs tabular-nums text-slate-600">{hoursText(i)}</span>
              <span className={`min-w-0 flex-1 ${i.status === 'ANNULE' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{i.title}{(i.period || i.place) && <span className="block text-xs text-slate-500">{[i.period, i.place].filter(Boolean).join(' · ')}</span>}</span>
              <span className="shrink-0"><Badge tone={AGENDAS[i.agenda].tone}>{FAMILY_LABEL[i.agenda] ?? AGENDAS[i.agenda].label}</Badge></span>
            </li>
          ))}
        </ul>
      </div>
      {following.map((d) => (
        <div key={d} className="rounded-2xl bg-white/70 p-3">
          <p className="mb-1 text-xs font-semibold text-slate-500">{cap(formatDateFr(d))}</p>
          <ul className="space-y-1">{visible.filter((i) => i.date === d).map((i) => <li key={i.id} className="flex gap-2 text-sm"><span className="w-[86px] shrink-0 text-xs tabular-nums text-slate-600">{hoursText(i)}</span><span className={`min-w-0 flex-1 ${i.status === 'ANNULE' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{i.title}{i.period && <span className="block text-xs text-slate-500">{i.period}</span>}</span></li>)}</ul>
        </div>
      ))}
      {later.length > 0 && (
        <div className="rounded-2xl bg-white p-3 shadow-soft">
          <p className="mb-2 text-xs font-semibold text-slate-500">À venir</p>
          <ul className="space-y-1.5">{later.map((i) => (
            <li key={i.id} className="flex gap-2 text-sm"><span className="w-[86px] shrink-0 text-xs tabular-nums text-slate-600">{cap(formatDateFr(i.date)).replace(/ \d{4}$/, '').replace(/^\S+ /, '')}</span><span className="min-w-0 flex-1 text-slate-800">{i.title}{i.period && <span className="block text-xs text-slate-500">{i.period}</span>}</span></li>
          ))}</ul>
        </div>
      )}
    </div>
  );
}

// professeur : ses cours (en ligne, d'après ses classes et matières ; en démonstration, Mme Ranaivo)
export const mySlot = (x) => {
  if (!ONLINE) return x.teacherId === 'p1';
  const mine = servicesFor(currentRoster(), loadMe()?.id);
  return mine.some((s) => s.cls === x.cls && (sameSubject(x.subject, s.subject) || sameSubject(s.subject, x.subject)));
};

/** Ajouter ou modifier un événement : un jour ou une période, avec ou sans horaires. */
function EventForm({ first, onSave, onCancel }) {
  const [d, setD] = useState(first); const [err, setErr] = useState([]); const box = useRef(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, []);
  const set = (x) => setD({ ...d, ...x });
  const champ = 'rounded-md border border-slate-300 px-2 py-1.5 text-sm'; const several = d.to && d.to > d.from;
  const choix = CLASSES.filter((c) => d.agenda !== 'EXAMENS' || isExamClass(c));
  const toutes = d.classes.length === 0 || (d.agenda === 'EXAMENS' && choix.every((c) => d.classes.includes(c)));
  const classe = (c) => set({ classes: toutes ? [c] : d.classes.includes(c) ? d.classes.filter((x) => x !== c) : [...d.classes, c] });
  const pill = (on) => `rounded-full px-2.5 py-1 text-xs ring-1 ${on ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white ring-slate-300'}`;
  const ok = () => {
    const e = draftErrors(d); setErr(e); if (e.length) return;
    onSave({ ...d, classes: toutes ? (d.agenda === 'EXAMENS' ? choix : []) : d.classes });
  };
  return (
    <div ref={box} role="group" aria-label={d.id ? 'Modifier l\'événement' : 'Nouvel événement'} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
      <p className="text-sm font-semibold text-navy-900">{d.id ? 'Modifier l\'événement' : 'Nouvel événement'}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <input value={d.title} onChange={(e) => set({ title: e.target.value })} aria-label="Titre" placeholder="Titre (ex. Bac blanc)" className={`${champ} sm:col-span-2`} />
        <input value={d.place} onChange={(e) => set({ place: e.target.value })} aria-label="Lieu" placeholder="Lieu (facultatif)" className={champ} />
      </div>
      <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 sm:flex sm:flex-wrap">
        <label className="text-xs text-slate-600">Du<input type="date" value={d.from} onChange={(e) => set({ from: e.target.value })} className={`mt-0.5 block w-full min-w-0 ${champ}`} /></label>
        <label className="text-xs text-slate-600">Au (si plusieurs jours)<input type="date" min={d.from} value={d.to} onChange={(e) => set({ to: e.target.value })} className={`mt-0.5 block w-full min-w-0 ${champ}`} /></label>
        <label className="col-span-2 flex items-center gap-2 py-1 text-sm sm:py-2 text-slate-700"><input type="checkbox" checked={d.whole} onChange={(e) => set({ whole: e.target.checked })} />Toute la journée</label>
        {!d.whole && <>
          <label className="text-xs text-slate-600">{several ? 'Chaque jour, de' : 'De'}<input type="time" value={d.start} onChange={(e) => set({ start: e.target.value })} className={`mt-0.5 block w-full min-w-0 ${champ}`} /></label>
          <label className="text-xs text-slate-600">à<input type="time" value={d.end} onChange={(e) => set({ end: e.target.value })} className={`mt-0.5 block w-full min-w-0 ${champ}`} /></label>
        </>}
      </div>
      <label className="block text-xs text-slate-600">Agenda<select aria-label="Agenda" value={d.agenda} onChange={(e) => set({ agenda: e.target.value, classes: [] })} className={`mt-0.5 block w-full max-w-md ${champ}`}>{['ECOLE', 'EXAMENS', 'EQUIPE'].map((k) => <option key={k} value={k}>{AGENDAS[k].label} ({AGENDAS[k].hint})</option>)}</select></label>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Classes concernées">
        <button type="button" aria-pressed={toutes} onClick={() => set({ classes: [] })} className={pill(toutes)}>{d.agenda === 'EXAMENS' ? 'Toutes les classes d\'examen' : d.agenda === 'EQUIPE' ? 'Tout le personnel' : 'Toute l\'école'}</button>
        {choix.map((c) => <button key={c} type="button" aria-pressed={!toutes && d.classes.includes(c)} onClick={() => classe(c)} className={pill(!toutes && d.classes.includes(c))}>{c}</button>)}
      </div>
      {d.agenda !== 'EQUIPE' && !d.whole && <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={d.staffTime} onChange={(e) => set({ staffTime: e.target.checked })} />Heure pour le personnel seulement (élèves et parents ne voient que la date)</label>}
      {err.length > 0 && <p role="alert" className="text-sm text-red-700">{err.join(' ')}</p>}
      <div className="flex gap-2"><Button onClick={ok}>{d.id ? 'Enregistrer' : 'Ajouter'}</Button><Button variant="secondary" onClick={onCancel}>Annuler</Button></div>
    </div>
  );
}

export default function AgendaModule({ role, cls: fixedCls, settings, compact = false, today: day = today() }) {
  const staff = ['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE', 'ENSEIGNANT'].includes(role);
  const canAdd = ['DIRECTION', 'BUREAU'].includes(role); // la CPE consulte
  const [cls, setCls] = useState(fixedCls ?? '');
  const available = agendasFor({ staff, cls: cls || null });
  const [shown, setShown] = useState(Object.keys(AGENDAS));
  // événements de l'école enregistrés ; les propositions des élèves publiées s'y ajoutent à l'affichage
  // Direction : le calendrier Parcoursup 2027 est ajouté une fois aux événements (modifiable ensuite)
  useState(() => { if (role === 'DIRECTION') { seedParcoursup(); seedCouncils(); } });
  const [own, setOwn] = usePersistent('ent-s-evenements', () => [...SCHOOL_EVENTS]);
  const [, setTick] = useState(0);
  const events = [...own, ...publishedProposals().filter((p) => !own.some((e) => e.id === p.id))];
  const [draft, setDraft] = useState(null);
  const mine = new Map(own.map((e) => [e.id, e])); // modifiables ici ; vacances et jours fériés : dans les Paramètres
  const save = (d) => {
    setOwn(d.id ? own.map((e) => (e.id === d.id ? draftToEvent(d, e) : e)) : [...own, { id: `n${Date.now()}`, ...draftToEvent(d) }]);
    setDraft(null);
  };
  const remove = async (e) => { if (await askConfirm(`Supprimer « ${e.title} » de l'agenda ?`)) { setOwn(own.filter((x) => x.id !== e.id)); if (draft?.id === e.id) setDraft(null); } };
  // cours des prochaines semaines, d'après l'emploi du temps (jours de classe), puis les changements
  const courses = useMemo(() => plannedSessions(role === 'ENSEIGNANT' ? loadTimetable().filter(mySlot) : loadTimetable(), START, addDays(START, 25), settings ?? DEFAULT_SETTINGS)
    .map((x) => ({ id: `${x.slotId}-${x.date}`, date: x.date, start: x.start, end: x.end, cls: x.cls, subject: x.subject, room: '' })), [role, settings]);
  const closures = useMemo(() => closuresAsEvents((settings ?? DEFAULT_SETTINGS).calendar), [settings]);
  // l'enseignant ne voit que les devoirs de ses classes
  const myClasses = role === 'ENSEIGNANT' ? new Set(courses.map((x) => x.cls)) : null;
  const items = useMemo(() => agendaItems({ sessions: applyChanges(courses, loadChanges()), events: [...closures, ...events], homework: myClasses ? HOMEWORK.filter((h) => myClasses.has(h.cls)) : HOMEWORK, cls: cls || null, staff })
    .filter((i) => (i.allDay && i.end?.length === 10 ? i.end : i.date) >= START), [cls, events, staff, courses, closures]);
  const all = spread(items.filter((i) => shown.includes(i.agenda) && available.includes(i.agenda)), day).filter((i) => i.date >= START);
  // personnel sans classe choisie (Direction, CPE, secrétariat) : vue d'ensemble, les cours ordinaires sont comptés
  const summary = !compact && !cls && role !== 'ENSEIGNANT' ? overview(all) : null;
  const visible = summary ? summary.items : all;
  const [weeks, setWeeks] = useState(1);
  const until = (() => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + WINDOW_DAYS * weeks); return d.toISOString().slice(0, 10); })();
  const allDays = [...new Set(visible.map((i) => i.date))].sort();
  const days = allDays.filter((d) => d <= until);
  const exportIcs = (agenda) => saveFile(`agenda-${agenda.toLowerCase()}${cls ? `-${cls.replace(/\s+/g, '-')}` : ''}.ics`,
    toIcs(items.filter((i) => i.agenda === agenda), `Chateaubriand — ${AGENDAS[agenda].label}${cls ? ` — ${cls}` : ''}`));

  if (compact) return <DayAgenda visible={visible} shown={shown} setShown={setShown} available={available} today={day} />;
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-navy-500">{fixedCls ? fixedCls : siteName()}</p>
        <h1 className="text-2xl font-semibold text-navy-900">Agendas</h1>
        <p className="text-sm text-slate-500">Des agendas séparés : les cours, le calendrier de l'école (vacances, jours fériés, réunions){available.includes('EXAMENS') ? ', les classes d\'examen' : ''}{available.includes('EQUIPE') ? ', l\'équipe (arrêts des notes, conseils, portes ouvertes)' : ''} et les devoirs. Affichez ceux qui vous intéressent, ou ajoutez-les à Google Agenda ou Apple Agenda.</p>
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          {!fixedCls && (
            <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Classe" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm">
              <option value="">Toutes les classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          {available.map((k) => [k, AGENDAS[k]]).map(([k, a]) => (
            <button key={k} type="button" title={a.hint} aria-pressed={shown.includes(k)} onClick={() => setShown(shown.includes(k) ? shown.filter((x) => x !== k) : [...shown, k])}
              className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${shown.includes(k) ? 'bg-navy-50 text-navy-900 ring-navy-300' : 'bg-white text-slate-500 ring-slate-200 line-through'}`}>{shown.includes(k) ? '✓ ' : ''}{a.label}</button>
          ))}
          {canAdd && <Button variant="secondary" className="ml-auto" onClick={() => setDraft({ title: '', from: today(), to: '', whole: false, start: '16:00', end: '17:00', place: '', classes: [], agenda: 'ECOLE', staffTime: false })}>＋ Événement</Button>}
        </div>
        {draft && <EventForm key={draft.id ?? 'nouveau'} first={draft} onCancel={() => setDraft(null)} onSave={save} />}
      </Card>

      {['DIRECTION', 'VIE_SCOLAIRE'].includes(role) && <ProposalReview role={role} onChange={() => setTick((n) => n + 1)} />}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px] xl:items-start">
        <Card title="Prochains jours" subtitle={summary ? 'Vue d\'ensemble : événements, devoirs et cours qui changent. Choisir une classe pour voir tous ses cours.' : undefined}>
          {days.length === 0 && <p className="text-sm text-slate-500">Rien à afficher.</p>}
          <div className="space-y-4">
            {days.map((d) => (
              <div key={d}>
                <p className="mb-1 text-xs font-semibold text-slate-500">{cap(formatDateFr(d))}{false ? <span className="ml-2 font-normal text-slate-600">· {summary.counts[d]} cours prévus, sans changement</span> : ''}</p>
                <ul className="space-y-1.5">
                  {visible.filter((i) => i.date === d).map((i) => (
                    <li key={i.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-slate-100 px-3 py-2 text-sm">
                      <span className="w-full shrink-0 tabular-nums text-slate-600 sm:w-24">{hoursText(i)}</span>
                      <span className={`min-w-0 flex-1 ${i.status === 'ANNULE' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{i.title}{(i.period || i.place) && <span className="block text-xs text-slate-500">{[i.period, i.place].filter(Boolean).join(' · ')}</span>}</span>
                      <Badge tone={AGENDAS[i.agenda].tone}>{AGENDAS[i.agenda].label}</Badge>
                      {canAdd && mine.has(i.ref) && <span className="flex shrink-0 gap-3 text-xs">
                        <button type="button" className="font-medium text-navy-700 underline" aria-label={`Modifier : ${i.title}`} onClick={() => setDraft({ id: i.ref, ...eventToDraft(mine.get(i.ref)) })}>Modifier</button>
                        <button type="button" className="text-slate-600 underline hover:text-red-700" aria-label={`Supprimer : ${i.title}`} onClick={() => remove(mine.get(i.ref))}>Supprimer</button>
                      </span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {allDays.length > days.length && <Button variant="secondary" className="mt-3 w-full" onClick={() => setWeeks(weeks + 1)}>Voir la suite (3 semaines de plus)</Button>}
        </Card>
        <Card title="Dans Google Agenda ou Apple Agenda" subtitle="Un fichier par agenda, à ouvrir sur le téléphone ou l'ordinateur">
          <div className="space-y-2">
            {available.map((k) => [k, AGENDAS[k]]).map(([k, a]) => <Button key={k} variant="secondary" className="w-full" onClick={() => exportIcs(k)}>Ajouter « {a.label} »</Button>)}
          </div>
          <p className="mt-3 text-xs text-slate-500">Avec le serveur, chaque agenda aura un lien d'abonnement : il se met à jour tout seul dans Google Agenda ou Apple Agenda quand un cours, un événement ou un devoir change.</p>
        </Card>
      </div>
    </div>
  );
}
