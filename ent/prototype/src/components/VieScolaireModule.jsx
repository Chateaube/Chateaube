import AbsenceCarryTab from './AbsenceCarryTab.jsx';
import PeriodSelect from './PeriodSelect.jsx';
import { TERM } from '../termState.js';
import { inPeriod } from '../rules/terms.js';
import AbsenceTicketForm from './AbsenceTicketForm.jsx';
import { siteName } from '../site.js';
import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Icon, Stat } from './ui.jsx';
import { CLASSES, classOf, STAFF_NAMES, MEASURES_LOG } from '../data/schoollife.js';
import { loadObjects, saveObjects } from '../objectsStore.js';
import { isMinor, leaveErrors } from '../rules/earlyLeave.js';
import { loadProfiles } from '../profilesStore.js';
import { MEASURES, AUTHORS, validateMeasure, phoneReturnAt, PHONE_DURATIONS, PHONE_ACTIONS, phoneDurationFor, validateReturn, ackReminderDue, OBJECTS, objectOf, HANDED_TO, canDecideDuration, objectState, colleErrors, nextColleSlot } from '../rules/discipline.js';
import { colleSlotsLabel } from '../rules/discipline.js';
import { justificationState as justification, LATE_LIMIT, JUSTIFY_REASONS, absenceStreak, PROOF_FROM_DAYS } from '../rules/attendance.js';
import { loadAttendance, saveAttendance } from '../attendanceStore.js';
import { nextNotice, noticeLabel } from '../rules/parentNotice.js';
import { takeIntent } from '../navIntent.js';
// minutes de retard lues dans le créneau (« 07h00 (+15 min) ») : au-delà de 10, l'heure compte comme absence
const lateMinutes = (r) => Number(/\+(\d+) min/.exec(r.slot ?? '')?.[1] ?? 0);
import { logActivity, ACTOR } from '../activityStore.js';
import { formatDateFr } from '../rules/calendar.js';
import PassportTab, { loadPassport, savePassport, ColleSessionsCard } from './PassportTab.jsx';
import { useDraft } from '../draftStore.js';
import { usePersistent } from '../persist.js';
import { RELEVE_KEY } from '../rules/absenceCarry.js';
import { loadTimetable } from '../timetableStore.js';
import { coursesAt } from '../rules/studentLife.js';
import { nowIso, today } from '../clock.js';
import { me, meLabel } from '../identity.js';
import { realData } from '../demoData.js';
import { askText } from './Dialogs.jsx';
import { familiesTold } from '../familyReach.js';
import { ONLINE } from '../online/client.js';
import { studentLabel as sn } from '../studentNames.js';

// Vie scolaire : absences / retards, punitions et sanctions, objets confisqués.
// Accessible à la Vie scolaire, au Bureau et à la Direction.

const inputCls = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const FOCUS_TITLE = { passport: 'Colles et passeport', phones: 'Objets en garde' };
const REASONS = JUSTIFY_REASONS; // motifs légitimes (service-public.fr) + Autre
const MEASURE = Object.fromEntries(MEASURES.map((m) => [m.id, m]));
const fmtDT = (dt) => { const [d, t] = dt.split('T'); return `${formatDateFr(d).replace(/ \d{4}$/, '')} à ${t.replace(':', 'h')}`; };
const NOW = nowIso('11:00');

/** Classe → élèves de la classe (évite de chercher dans une liste de toute l'école). */
export function ClassStudentPicker({ value, onChange }) {
  const [cls, setCls] = useState(value ? classOf(value) ?? '' : '');
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-xs text-slate-600">Classe
        <select value={cls} onChange={(e) => { setCls(e.target.value); onChange(''); }} className={`mt-1 w-full ${inputCls}`}>
          <option value="">Choisir…</option>{Object.keys(CLASSES).map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="text-xs text-slate-600">Élève
        <select value={value} disabled={!cls} onChange={(e) => onChange(e.target.value)} className={`mt-1 w-full ${inputCls} disabled:bg-slate-50`}>
          <option value="">{cls ? `Choisir parmi ${CLASSES[cls].length} élèves…` : 'Choisir d\'abord la classe'}</option>
          {(CLASSES[cls] ?? []).map((s) => <option key={s} value={s}>{sn(s)}</option>)}
        </select>
      </label>
    </div>
  );
}

const Ack = ({ at }) => (at
  ? <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><Icon name="check" className="h-3.5 w-3.5" />Parent informé · {fmtDT(at)}</span>
  : <span className="text-xs text-amber-700">En attente de « J'ai pris connaissance »</span>);

/* ---------- Absences & retards ---------- */
function AttendanceTab({ rows, setRows, toast, role, initialFilter }) {
  const [filter, setFilter] = useState(() => initialFilter ?? (rows.some((r) => justification(r, NOW).status === 'EN_ATTENTE') ? 'REQUESTS' : 'ALL'));
  const [justifying, setJustifying] = useState(null);
  const [ticket, setTicket] = useState(null); // 'ABSENCE' | 'RETARD' : billet ; 'CONSTAT' | 'CONSTAT_ABS' : retard ou absence constatés (non justifiés)
  const actor = ACTOR[role] ?? ACTOR.VIE_SCOLAIRE;
  const addTicket = (row, again = false) => {
    setRows([row, ...rows]); if (!again) setTicket(null);
    toast(`${row.kind === 'ABSENCE' ? 'Absence' : 'Retard'} de ${sn(row.student)} enregistré${row.kind === 'ABSENCE' ? 'e' : ''}.`);
    logActivity({ who: actor, role, kind: 'JUSTIF', student: row.student, text: `${row.source === 'CONSTAT' ? (row.kind === 'ABSENCE' ? 'Absence constatée' : 'Retard constaté') : `Billet ${row.kind === 'ABSENCE' ? 'd\'absence' : 'de retard'}${row.ticket ? ` n° ${row.ticket}` : ''}`} : ${row.slot}` });
  };
  const update = (ids, patch, msg, log) => {
    setRows(rows.map((r) => (ids.includes(r.id) ? { ...r, ...patch } : r))); toast(msg);
    if (log) rows.filter((r) => ids.includes(r.id)).forEach((r) => logActivity({ who: actor, role, kind: log.kind, student: r.student, text: log.text(r) }));
  };
  const st = (r) => justification(r, NOW);
  // saisie erronée (test, mauvais élève…) : la ligne disparaît partout (élève, parents, colles) ; le motif reste dans le journal
  const cancelRow = async (r) => {
    const why = await askText(`Annuler ${r.kind === 'ABSENCE' ? 'l\'absence' : 'le retard'} de ${sn(r.student)} (${formatDateFr(r.date).replace(/ \d{4}$/, '')}) ? Écrivez pourquoi (gardé dans le journal) :`);
    if (!why?.trim()) return;
    setRows(rows.filter((x) => x.id !== r.id));
    logActivity({ who: actor, role, kind: 'JUSTIF', student: r.student, text: `${r.kind === 'ABSENCE' ? 'Absence' : 'Retard'} du ${r.date} (${r.slot}) annulé${r.kind === 'ABSENCE' ? 'e' : ''} : ${why.trim()}` });
    toast(`${r.kind === 'ABSENCE' ? 'Absence annulée' : 'Retard annulé'} pour ${sn(r.student)}${r.notified ? ' ; elle disparaît aussi chez l\'élève' : ''}.`);
  };
  const [period, setPeriod] = useState(TERM.id); // trimestre choisi (par défaut celui en cours)
  const [moreFilters, setMoreFilters] = useState(false);
  const pRows = rows.filter((r) => inPeriod(r.date, period));
  const notInformed = pRows.filter((r) => !r.notified);
  const toJustify = pRows.filter((r) => st(r).status === 'A_JUSTIFIER');
  const late = pRows.filter((r) => st(r).status === 'NON_JUSTIFIEE');
  const requests = pRows.filter((r) => st(r).status === 'EN_ATTENTE');
  // relevé papier du 1er trimestre (importé dans « Reprise du 1er trimestre ») : ses lignes rejoignent le tableau, en lecture seule
  const [releveRaw, setReleve] = usePersistent(RELEVE_KEY, { students: {} });
  const releve = releveRaw ?? { students: {} };
  // ligne du relevé papier saisie par erreur : retirée du relevé (tableau, fiche élève, colles) ; le motif reste dans le journal
  const removePaper = async (r, all) => {
    const n = (releve.students?.[r.student] ?? []).length;
    const why = await askText(all ? `Supprimer tout le relevé papier de ${sn(r.student)} (${n} ligne${n > 1 ? 's' : ''}) ? Motif :` : `Supprimer cette ligne du relevé papier de ${sn(r.student)} (${r.date ? formatDateFr(r.date).replace(/ \d{4}$/, '') : 'date non notée'}) ? Motif :`);
    if (!why?.trim()) return;
    setReleve((prev) => {
      const students = { ...(prev?.students ?? {}) };
      if (all) delete students[r.student]; else students[r.student] = (students[r.student] ?? []).filter((_, i) => i !== r.idx);
      if (students[r.student] && !students[r.student].length) delete students[r.student];
      return { ...(prev ?? {}), students };
    });
    logActivity({ who: actor, role, kind: 'JUSTIF', student: r.student, text: all ? `Relevé papier du 1er trimestre supprimé (${n} ligne${n > 1 ? 's' : ''}) : ${why.trim()}` : `Ligne du relevé papier du ${r.date || '—'} supprimée : ${why.trim()}` });
    toast(all ? `Relevé papier de ${sn(r.student)} supprimé.` : `Ligne supprimée pour ${sn(r.student)}.`);
  };
  const timetable = loadTimetable() ?? [];
  const paper = Object.entries(releve.students ?? {}).flatMap(([student, list]) => (list ?? []).map((e, i) => {
    const cls = e.cls ?? classOf(student);
    const slot = [e.to ? `jusqu'au ${e.to.split('-').reverse().slice(0, 2).join('/')}` : '', e.eval ? `devoir${typeof e.eval === 'string' ? ` « ${e.eval} »` : ''}` : '', e.part, ...(e.hours ?? []).map(([x, y]) => `${x}–${y}`), coursesAt(timetable, cls, e.date, e).join(', ')].filter(Boolean).join(' · ');
    return { id: `rel-${student}-${i}`, idx: i, paper: true, student, cls, kind: e.late ? 'RETARD' : 'ABSENCE', eval: Boolean(e.eval), date: e.date || '', slot, justified: Boolean(e.justified) };
  })).filter((r) => inPeriod(r.date, period)).sort((x, y) => y.date.localeCompare(x.date) || x.student.localeCompare(y.student, 'fr'));
  const paperLate = paper.filter((r) => !r.justified);
  const FILTERS = [['REQUESTS', 'Justifications des familles', requests.length], ['ALL', 'Tout', pRows.length + paper.length], [`PARENTS`, ONLINE ? `Visibles par l'élève à ${noticeLabel(nextNotice())}` : `Envoi aux parents à ${noticeLabel(nextNotice())}`, notInformed.length], ['JUSTIFY', 'À justifier', toJustify.length], ['LATE', 'Non justifiées', late.length + paperLate.length]];
  const [kind, setKind] = useState('ALL'); // Absences / Retards
  const [find, setFind] = useState('');
  const [limit, setLimit] = useState(50);
  const foldTxt = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const isLate = (r) => r.kind === 'RETARD' && !(r.kind === 'RETARD' && lateMinutes(r) > LATE_LIMIT);
  const byKind = (r) => kind === 'ALL' || (kind === 'RETARD' ? isLate(r) : !isLate(r));
  const byName = (r) => !find.trim() || foldTxt(`${r.student} ${r.cls ?? classOf(r.student) ?? ''}`).includes(foldTxt(find.trim()));
  const base = filter === 'REQUESTS' ? requests : filter === 'PARENTS' ? notInformed : filter === 'JUSTIFY' ? toJustify : filter === 'LATE' ? [...late, ...paperLate] : [...pRows, ...paper];
  // tri de l'affichage seulement (les lignes enregistrées ne changent pas)
  const [sort, setSort] = useState('RECENT');
  const clsOf = (r) => r.cls ?? classOf(r.student) ?? '';
  const typeRank = (r) => (r.eval ? 0 : r.kind === 'ABSENCE' || !isLate(r) ? 1 : 2);
  const justRank = (r) => (r.justified ? 2 : r.paper || st(r).status === 'NON_JUSTIFIEE' ? 0 : 1);
  const SORTS = {
    RECENT: (a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')),
    OLD: (a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')),
    NAME: (a, b) => sn(a.student).localeCompare(sn(b.student), 'fr'),
    CLASS: (a, b) => clsOf(a).localeCompare(clsOf(b), 'fr', { numeric: true }) || sn(a.student).localeCompare(sn(b.student), 'fr'),
    TYPE: (a, b) => typeRank(a) - typeRank(b),
    NJ: (a, b) => justRank(a) - justRank(b),
  };
  const byDate = SORTS.RECENT;
  const shownAll = base.filter((r) => byKind(r) && byName(r)).sort((a, b) => SORTS[sort](a, b) || byDate(a, b));
  const shown = shownAll.slice(0, limit);
  const [refusing, setRefusing] = useState({});
  const notifyLog = { kind: 'PARENTS', text: (r) => `Parents prévenus (${r.kind === 'ABSENCE' ? 'absence' : 'retard'})` };
  return (<>
    <div className="mb-3 flex flex-wrap gap-2">
      <Button onClick={() => setTicket('ABSENCE')}>＋ Absence</Button>
      <Button onClick={() => setTicket('RETARD')}>＋ Retard</Button>
      <Button variant="secondary" onClick={() => setTicket('CONSTAT')}>＋ Retard constaté (sans carnet)</Button>
      <Button variant="secondary" onClick={() => setTicket('CONSTAT_ABS')}>＋ Absence constatée (sans billet)</Button>
    </div>
    {ticket && <AbsenceTicketForm key={ticket} kind={ticket} by={meLabel(role)} onSave={addTicket} onCancel={() => setTicket(null)} />}
    <Card title="Absences et retards" subtitle={`Issus de l'appel des enseignants et des billets saisis au bureau. Justification possible jusqu'à la même heure le jour de classe suivant (week-ends et vacances non comptés) ; ensuite, non justifiée automatiquement. ${ONLINE ? 'Visibles par l\'élève' : 'Parents prévenus automatiquement'} à 8 h, 14 h et 17 h (ce qui a été saisi avant).`}
      action={notInformed.length > 0 && <Button onClick={() => update(notInformed.map((r) => r.id), { notified: true }, `${notInformed.length} famille${notInformed.length > 1 ? 's' : ''} prévenue${notInformed.length > 1 ? 's' : ''}${ONLINE ? ' (visible par l\'élève maintenant)' : ' (e-mail + application)'}.`, notifyLog)}><Icon name="bell" />{ONLINE ? 'Rendre visible maintenant' : 'Prévenir maintenant'} ({notInformed.length})</Button>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTERS.map(([k, l, n]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${filter === k ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-700 ring-slate-300'}`}>{l} <span className={`ml-1 rounded-full px-1.5 ${filter === k ? 'bg-white/20' : k !== 'ALL' && n ? 'bg-amber-100 text-amber-900' : 'bg-slate-100'}`}>{n}</span></button>
        ))}
      </div>
      {/* téléphone : type, période, tri et recherche derrière un bouton, la liste commence plus haut */}
      <button type="button" aria-expanded={moreFilters} onClick={() => setMoreFilters(!moreFilters)} className="mb-3 rounded-md bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-800 sm:hidden">
        Filtres{(kind !== 'ALL' || period !== 'ALL' || find.trim() || sort !== 'RECENT') ? ' (actifs)' : ''} {moreFilters ? '▴' : '▾'} <span className="font-normal text-slate-500">· {shownAll.length} ligne{shownAll.length > 1 ? 's' : ''}</span>
      </button>
      <div className={`mb-3 flex-wrap items-center gap-2 ${moreFilters ? 'flex' : 'hidden sm:flex'}`}>
        {[['ALL', 'Absences et retards'], ['ABSENCE', 'Absences'], ['RETARD', 'Retards']].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setLimit(50); }} className={`rounded-md px-2.5 py-1 text-xs font-medium ${kind === k ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{l}</button>
        ))}
        <PeriodSelect value={period} onChange={(v) => { setPeriod(v); setLimit(50); }} className="ml-auto" />
        <label className="flex items-center gap-1 text-xs text-slate-600">Trier
          <select value={sort} onChange={(e) => { setSort(e.target.value); setLimit(50); }} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
            <option value="RECENT">Date (plus récentes)</option><option value="OLD">Date (plus anciennes)</option><option value="NAME">Élève (A → Z)</option>
            <option value="CLASS">Classe</option><option value="TYPE">Type (absences, puis retards)</option><option value="NJ">Non justifiées d'abord</option>
          </select></label>
        <input type="search" value={find} onChange={(e) => { setFind(e.target.value); setLimit(50); }} placeholder="Élève ou classe…" aria-label="Chercher un élève ou une classe" className="w-48 rounded-md border border-slate-300 px-2 py-1 text-sm" />
        <span className="w-full text-xs text-slate-500">{shownAll.length} ligne{shownAll.length > 1 ? 's' : ''}{shownAll.length > shown.length ? ` · ${shown.length} affichées` : ''}</span>
      </div>
      {(filter === 'ALL' || filter === 'LATE') && (releve.unmatched ?? []).length > 0 && (
        <div className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">Relevé du 1er trimestre : {releve.unmatched.length} nom{releve.unmatched.length > 1 ? 's' : ''} non retrouvé{releve.unmatched.length > 1 ? 's' : ''} dans la liste des élèves, donc absent{releve.unmatched.length > 1 ? 's' : ''} de ce tableau.</p>
          <p className="mt-1">{releve.unmatched.join(' · ')}</p>
          <p className="mt-1 text-xs">Corrigez l'orthographe dans le relevé Excel (nom et prénom comme dans l'ENT), puis réimportez-le (onglet « Reprise du 1er trimestre »).</p>
        </div>
      )}
      <div className="-mx-5 overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-y border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
              {[['NAME', 'Élève', 'px-4 py-2'], ['TYPE', 'Type', 'px-2'], [sort === 'RECENT' ? 'OLD' : 'RECENT', 'Date / créneau', 'px-2'], ['NJ', 'Justificatif', 'px-2']].map(([k, l, c]) => (
                <th key={l} className={`${c} font-medium`} aria-sort={(sort === k || (l.startsWith('Date') && ['RECENT', 'OLD'].includes(sort))) ? (sort === 'RECENT' ? 'descending' : 'ascending') : undefined}>
                  <button type="button" onClick={() => { setSort(k); setLimit(50); }} className="hover:text-navy-700 hover:underline">{l}{(sort === k || (l.startsWith('Date') && ['RECENT', 'OLD'].includes(sort))) ? (sort === 'RECENT' ? ' ↓' : ' ↑') : ''}</button>
                </th>
              ))}<th className="px-2 font-medium">Parents</th><th className="px-4 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => r.paper ? (
              <tr key={r.id} className="border-b border-slate-100">
                <td className="px-4 py-2"><p className="font-medium text-slate-900">{sn(r.student)}</p><p className="text-xs text-slate-500">{r.cls} · relevé papier du 1er trimestre</p></td>
                <td className="px-2">{r.eval ? <Badge tone="navy">Absence à une évaluation</Badge> : r.kind === 'ABSENCE' ? <Badge tone="navy">Absence</Badge> : <Badge tone="slate">Retard</Badge>}</td>
                <td className="px-2 text-slate-600">{r.date ? formatDateFr(r.date).replace(/ \d{4}$/, '') : 'date non notée'}<br /><span className="text-xs">{r.slot}</span></td>
                <td className="px-2">{r.justified ? <Badge tone="green">Justifié</Badge> : <Badge tone="red">Non justifié</Badge>}</td>
                <td className="px-2 text-xs text-slate-500">—</td>
                <td className="px-4 text-right text-xs">
                  <button type="button" onClick={() => removePaper(r, false)} className="block w-full text-right text-red-700 underline decoration-dotted">Supprimer</button>
                  {(releve.students?.[r.student] ?? []).length > 1 && <button type="button" onClick={() => removePaper(r, true)} className="mt-1 block w-full text-right text-slate-600 underline decoration-dotted">Tout l'élève ({(releve.students?.[r.student] ?? []).length})</button>}
                </td>
              </tr>
            ) : (
              <tr key={r.id} className="border-b border-slate-100">
                <td className="px-4 py-2"><p className="font-medium text-slate-900">{sn(r.student)}</p><p className="text-xs text-slate-500">{classOf(r.student)} · {r.source === 'COLLE' ? `retard à la colle · noté par ${r.by}` : r.source === 'BILLET' ? `billet${r.ticket ? ` n° ${r.ticket}` : ''} saisi par ${r.by}` : r.source === 'CONSTAT' ? `${r.kind === 'ABSENCE' ? 'absence' : 'retard'} constaté${r.kind === 'ABSENCE' ? 'e' : ''} par ${r.by}` : `appel de ${r.by}`}{r.reserves ? ' · avec réserves' : ''}</p></td>
                <td className="px-2">{r.kind === 'ABSENCE' ? <Badge tone="navy">Absence</Badge> : lateMinutes(r) > LATE_LIMIT ? <span><Badge tone="navy">Absence (1 h)</Badge><span className="block text-[11px] text-slate-600">retard de {lateMinutes(r)} min</span></span> : <Badge tone="slate">Retard</Badge>}</td>
                <td className="px-2 text-slate-600">{formatDateFr(r.date).replace(/ \d{4}$/, '')}<br /><span className="text-xs">{r.slot}</span></td>
                <td className="px-2">
                  {r.justified ? <Badge tone="green">{r.reason ?? 'Justifié'}</Badge> : st(r).status === 'EN_ATTENTE' ? (
                    <div className="max-w-[260px] rounded-md bg-navy-50 p-2 text-xs text-navy-900">
                      <p className="font-semibold">Envoyée par {r.request.by} · {fmtDT(r.request.at)}</p>
                      <p>{r.request.reason}{r.request.note ? ` — « ${r.request.note} »` : ''}</p>
                      {r.request.photo && <a href={r.request.photo} target="_blank" rel="noreferrer" className="mt-1 block"><img src={r.request.photo} alt={`Justificatif de ${sn(r.student)}`} className="h-16 rounded border border-slate-200 object-cover" /></a>}
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        <button type="button" onClick={() => update([r.id], { justified: true, reason: r.request.reason, request: { ...r.request, acceptedAt: NOW } }, `Justification de ${sn(r.student)} acceptée : la famille est prévenue.`, { kind: 'JUSTIF', text: () => `Justification de la famille acceptée : ${r.request.reason.toLowerCase()}` })} className="rounded-full bg-emerald-700 px-2.5 py-1 font-semibold text-white">Accepter</button>
                        {refusing[r.id] === undefined
                          ? <button type="button" onClick={() => setRefusing({ ...refusing, [r.id]: '' })} className="rounded-full bg-white px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200">Refuser…</button>
                          : <span className="flex w-full gap-1"><input value={refusing[r.id]} onChange={(e) => setRefusing({ ...refusing, [r.id]: e.target.value })} placeholder="Raison (vue par la famille)" aria-label="Raison du refus" className="min-w-0 flex-1 rounded border border-slate-300 px-1.5 py-1" />
                            <button type="button" disabled={!refusing[r.id].trim()} onClick={() => update([r.id], { request: { ...r.request, refused: { at: NOW, why: refusing[r.id].trim(), by: actor } } }, `Justification de ${sn(r.student)} refusée : la famille voit la raison.`, { kind: 'JUSTIF', text: () => `Justification refusée : ${refusing[r.id].trim()}` })} className="rounded bg-red-600 px-2 py-1 font-semibold text-white disabled:opacity-50">OK</button></span>}
                      </span>
                    </div>
                  ) : st(r).status === 'NON_JUSTIFIEE' && justifying !== r.id ? (
                    <span><Badge tone="red">Non justifiée</Badge>{r.source === 'CONSTAT'
                      // constat (retard sans carnet, absence sans billet) : l'élève peut passer au bureau s'expliquer, sans nouveau billet
                      ? <span className="block"><span className="block text-[11px] text-slate-600">constat de la vie scolaire</span><button type="button" onClick={() => setJustifying(r.id)} className="text-xs font-medium text-navy-700 underline decoration-dotted">Justifier (passé au bureau)</button></span>
                      : <span className="block text-[11px] text-slate-600">délai dépassé le {fmtDT(st(r).deadline)}</span>}</span>
                  ) : justifying === r.id ? (
                    <span className="flex flex-wrap gap-1">{absenceStreak(rows, r) >= PROOF_FROM_DAYS && <span className="w-full text-[11px] font-medium text-amber-800">{absenceStreak(rows, r)} jours d'affilée : justificatif écrit obligatoire (certificat médical pour une maladie).</span>}{REASONS.map((x) => <button key={x} type="button" onClick={() => { update([r.id], { justified: true, reason: x }, `${r.kind === 'ABSENCE' ? 'Absence' : 'Retard'} de ${sn(r.student)} justifié.`, { kind: 'JUSTIF', text: () => `${r.kind === 'ABSENCE' ? 'Absence' : 'Retard'} justifié : ${x.toLowerCase()}` }); setJustifying(null); }} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs hover:bg-navy-50">{x}</button>)}</span>
                  ) : <span><button type="button" onClick={() => setJustifying(r.id)} className="text-xs font-medium text-navy-700 underline decoration-dotted">Justifier</button><span className="block text-[11px] text-amber-800">encore {st(r).hoursLeft} h (jusqu'au {fmtDT(st(r).deadline)})</span></span>}
                </td>
                <td className="px-2">{r.notified ? (ONLINE ? <span className="text-xs text-emerald-700">Visible par l'élève</span> : <Ack at={r.parentAck} />) : <span className="text-xs font-medium text-amber-800">{ONLINE ? 'Visible à' : 'Envoi auto à'} {noticeLabel(nextNotice())}</span>}</td>
                <td className="px-4 text-right">
                  {!r.notified && <Button variant="secondary" onClick={() => update([r.id], { notified: true }, ONLINE ? `Parents de ${sn(r.student)} : marqués « appelés » ; visible par l'élève maintenant.` : `Parents de ${sn(r.student)} prévenus (e-mail + application).`, notifyLog)}><Icon name="bell" />{ONLINE ? 'Parents appelés' : 'Prévenir les parents'}</Button>}
                  <button type="button" onClick={() => cancelRow(r)} className="mt-1 block w-full text-right text-xs text-red-700 underline decoration-dotted">Annuler (erreur)</button>
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={6} className="px-4 py-4 text-sm text-slate-600">{find || kind !== 'ALL' ? 'Aucune ligne pour ce filtre.' : 'Rien à traiter ✓'}</td></tr>}
          </tbody>
        </table>
        {shownAll.length > shown.length && <button type="button" onClick={() => setLimit(limit + 50)} className="mx-5 mt-2 text-xs font-medium text-navy-700 underline">Afficher 50 de plus ({shownAll.length - shown.length} restantes)</button>}
      </div>
    </Card>
  </>);
}

/* ---------- Punitions & sanctions ---------- */
function MeasuresTab({ log, setLog, role, toast }) {
  const authorRole = { DIRECTION: 'DIRECTION', ENSEIGNANT: 'PROFESSEUR', BUREAU: 'BUREAU' }[role] ?? 'VIE_SCOLAIRE';
  const authors = { DIRECTION: realData() ? [me('DIRECTION')] : ['Cheffe d\'établissement', 'Directrice adjointe'], PROFESSEUR: [me('ENSEIGNANT')], BUREAU: [meLabel('BUREAU')], VIE_SCOLAIRE: [meLabel('VIE_SCOLAIRE')] }[authorRole];
  const blank = { student: '', measureId: 'OBSERVATION', reason: '', when: '', author: authors[0] };
  const [draft, setDraft, clearDraft] = useDraft('punition', blank);
  const colles = loadPassport().colles;
  const retenue = draft.measureId === 'RETENUE';
  const [period, setPeriod] = useState(TERM.id); // trimestre choisi (par défaut celui en cours)
  const errors = [...validateMeasure({ ...draft, authorRole }), ...(retenue && draft.student ? colleErrors({ kind: 'COLLE', hours: draft.hours ?? 1, when: draft.when, student: draft.student, colles }) : [])];
  return (
    <>
    {authorRole !== 'PROFESSEUR' && <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">Colles à donner et historique des colles : onglet « Passeport de vie scolaire ».</p>}
    {/* téléphone et tablette : le formulaire est sous la liste ; ce bouton y mène directement */}
    <div className="mb-3 xl:hidden"><Button onClick={() => document.getElementById('nouvelle-mesure')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>＋ Nouvelle mesure</Button></div>
    <div className="grid gap-5 xl:grid-cols-[1fr_380px] xl:items-start">
      <Card title="Punitions et sanctions" subtitle="Chaque mesure a un motif ; le parent confirme en avoir pris connaissance" action={<PeriodSelect value={period} onChange={setPeriod} />}>
        <ul className="divide-y divide-slate-100">
          {/* professeur : seulement ses mesures, et celles que la Direction a choisi de partager */}
          {[...log].filter((m) => authorRole !== 'PROFESSEUR' || authors.includes(m.author) || m.sharedWithTeachers).filter((m) => inPeriod(m.date, period)).sort((a, b) => b.date.localeCompare(a.date)).map((m) => (
            <li key={m.id} className={`flex flex-wrap items-start justify-between gap-3 py-3 ${m.cancelled ? 'opacity-60' : ''}`}>
              <div className="min-w-0">
                <p className={`text-sm font-medium text-slate-900 ${m.cancelled ? 'line-through' : ''}`}>{sn(m.student)} <span className="font-normal text-slate-500">· {classOf(m.student)} · {formatDateFr(m.date).replace(/ \d{4}$/, '')}</span></p>
                <p className="text-sm text-slate-700"><span className="text-slate-500">Motif :</span> {m.reason}</p>
                {m.when && <p className="text-xs text-slate-500">À effectuer : {/^\d{4}-\d{2}-\d{2}T/.test(m.when) ? fmtDT(m.when) : m.when}</p>}
                <p className="text-xs text-slate-500">Décidée par {m.author} ({AUTHORS[m.authorRole]}){m.editedAt ? ` · corrigée le ${m.editedAt.split('-').reverse().join('/')}` : ''}</p>
                {m.cancelled && <p className="text-xs font-medium text-red-700">Annulée le {m.cancelled.at.split('-').reverse().join('/')} par {m.cancelled.by} : {m.cancelled.reason}</p>}
                {!m.cancelled && (authors.includes(m.author) || ['DIRECTION', 'VIE_SCOLAIRE'].includes(authorRole)) && (
                  <p className="mt-1 flex gap-3 text-xs">
                    <button type="button" className="text-navy-600 underline" onClick={() => setDraft({ ...blank, student: m.student, measureId: m.measure, reason: m.reason, reasonKind: splitReason(m.reason).kind, reasonNote: splitReason(m.reason).note, when: m.when ?? '', author: authors.includes(m.author) ? m.author : authors[0], editId: m.id })}>Corriger</button>
                    <button type="button" className="text-red-700 underline" onClick={async () => {
                      const reason = (await askText('Motif de l\'annulation (gardé dans le dossier) :'));
                      if (!reason?.trim()) return;
                      setLog(log.map((x) => (x.id === m.id ? { ...x, cancelled: { at: today(), by: authors[0], reason: reason.trim() } } : x)));
                      toast(`Mesure annulée ; ${familiesTold()}.`);
                    }}>Annuler la mesure</button>
                  </p>
                )}
                {authorRole === 'DIRECTION' && !m.cancelled && (
                  <label className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={!!m.sharedWithTeachers} onChange={(e) => setLog(log.map((x) => (x.id === m.id ? { ...x, sharedWithTeachers: e.target.checked } : x)))} />Partager avec les professeurs</label>
                )}
              </div>
              <div className="text-right">
                <Badge tone={MEASURE[m.measure].kind === 'SANCTION' ? 'red' : 'amber'}>{MEASURE[m.measure].kind === 'SANCTION' ? 'Sanction' : 'Punition'} · {MEASURE[m.measure].label}</Badge>
                <p className="mt-1"><Ack at={m.parentAck} /></p>
                {ackReminderDue(`${m.date}T17:00`, m.parentAck, NOW) && <p className="text-[11px] text-slate-500">Relance envoyée par e-mail et dans l'application</p>}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <div id="nouvelle-mesure" className="scroll-mt-24">
      <Card title="Nouvelle mesure" subtitle={authorRole === 'DIRECTION' ? 'Direction : punitions et sanctions' : 'Punitions ; les sanctions relèvent de la Direction'}>
        <div className="space-y-2 text-sm">
          <ClassStudentPicker value={draft.student} onChange={(student) => setDraft({ ...draft, student })} />
          <label className="block text-xs text-slate-600">Mesure
            <select value={draft.measureId} onChange={(e) => setDraft({ ...draft, measureId: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
              {['PUNITION', 'SANCTION'].map((k) => (
                <optgroup key={k} label={k === 'PUNITION' ? 'Punitions et avertissement (enseignant, CPE, secrétariat, Direction)' : 'Sanctions (Direction)'}>
                  {MEASURES.filter((m) => m.kind === k).map((m) => <option key={m.id} value={m.id} disabled={(k === 'SANCTION' || m.authors) && authorRole !== 'DIRECTION'}>{m.label}{m.authors ? ' — Direction' : ''}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block text-xs text-slate-600">Motif
            <select value={draft.reasonKind ?? ''} onChange={(e) => setDraft({ ...draft, reasonKind: e.target.value, reason: composeReason(e.target.value, draft.reasonNote) })} className={`mt-1 w-full ${inputCls}`}>
              <option value="">Choisir le motif…</option>{MEASURE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          {draft.reasonKind && (
            <label className="block text-xs text-slate-600">{draft.reasonKind === 'Autre' ? 'Motif (à écrire) *' : 'Précision (facultatif)'}
              <textarea rows={2} value={draft.reasonNote ?? ''} onChange={(e) => setDraft({ ...draft, reasonNote: e.target.value, reason: composeReason(draft.reasonKind, e.target.value) })}
                placeholder={draft.reasonKind === 'Autre' ? 'Décrire le motif' : 'ex. DM n°2, pendant le cours de maths'} className={`mt-1 w-full ${inputCls}`} /></label>
          )}
          {draft.measureId === 'RETENUE' && (
            <div className="grid grid-cols-[1fr_90px] gap-2">
              <label className="block text-xs text-slate-600">Colle le ({colleSlotsLabel()})<input type="datetime-local" value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} className={`mt-1 w-full ${inputCls}`} /></label>
              <label className="block text-xs text-slate-600">Durée<select value={draft.hours ?? 1} onChange={(e) => setDraft({ ...draft, hours: Number(e.target.value) })} className={`mt-1 w-full ${inputCls}`}><option value={1}>1 h</option><option value={2}>2 h</option></select></label>
              {draft.student && (
                <div className="col-span-2 flex flex-wrap gap-1.5" role="group" aria-label="Créneaux libres">
                  {/* les trois prochains créneaux libres pour cet élève (mercredi après-midi, samedi matin) */}
                  {(() => { const out = []; let from = today(); for (let k = 0; k < 3; k += 1) { const w = nextColleSlot(draft.student, colles, draft.hours ?? 1, from); if (!w) break; out.push(w); const d = new Date(`${w.slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); from = d.toISOString().slice(0, 10); } return out; })().map((w) => (
                    <button key={w} type="button" aria-pressed={draft.when === w} onClick={() => setDraft({ ...draft, when: w })} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ${draft.when === w ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-800 ring-slate-300'}`}>{fmtDT(w)}</button>
                  ))}
                </div>
              )}
            </div>
          )}
          {authors.length > 1 ? (
            <label className="block text-xs text-slate-600">Décidée par
              <select value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
                {authors.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          ) : <p className="text-xs text-slate-600">Décidée par <strong>{authors[0]}</strong></p>}
          {draft.reason && errors.map((e) => <p key={e} className="text-xs text-red-700">{e}</p>)}
          <Button className="w-full" disabled={errors.length > 0} onClick={() => {
            if (draft.editId) {
              // correction : le parent est prévenu à nouveau et doit reconfirmer
              setLog(log.map((x) => (x.id === draft.editId ? { ...x, student: draft.student, measure: draft.measureId, reason: draft.reason.trim(), when: draft.when || null, author: draft.author, parentAck: null, editedAt: today() } : x)));
              toast(`Mesure corrigée pour ${sn(draft.student)} ; ${familiesTold()}.`);
              clearDraft();
              return;
            }
            setLog([{ id: `m${Date.now()}`, date: today(), at: new Date().toISOString(), student: draft.student, measure: draft.measureId, reason: draft.reason.trim(), when: draft.when || null, author: draft.author, authorRole, parentAck: null }, ...log]);
            logActivity({ who: draft.author, role, kind: 'PUNITION', student: draft.student, text: `${MEASURE[draft.measureId].label} : ${draft.reason.trim()}` });
            // une retenue est une colle : elle entre au passeport, à la suite des autres colles de l'élève
            if (retenue) { const pp = loadPassport(); savePassport({ ...pp, colles: [...pp.colles, { id: `c${Date.now()}`, student: draft.student, kind: 'COLLE', cause: 'AUTRE', hours: draft.hours ?? 1, date: today(), when: draft.when, reason: draft.reason.trim(), status: 'A_FAIRE', by: draft.author }] }); }
            toast(`Mesure enregistrée pour ${sn(draft.student)} ; ${familiesTold()}.`);
            clearDraft();
          }}>{draft.editId ? 'Enregistrer la correction' : 'Enregistrer et prévenir le parent'}</Button>
          {draft.editId && <Button variant="ghost" className="w-full" onClick={clearDraft}>Abandonner la correction</Button>}
        </div>
      </Card>
      </div>
    </div>
    </>
  );
}

/* ---------- Objets confisqués ----------
 * Téléphone, écouteurs sans fil, montre connectée, cigarette électronique… Le professeur (ou toute
 * l'équipe) enregistre l'objet et à qui il l'a remis ; la Direction ou le secrétariat décident ensuite
 * de la durée (proposition selon les faits précédents). */
const STATE_LABEL = { A_DECIDER: ['amber', 'Durée à décider'], EN_GARDE: ['navy', 'En garde'], A_RENDRE: ['green', 'Peut être rendu'], RENDU: ['slate', 'Rendu'] };
function PhonesTab({ phones, setPhones, settings, toast, role }) {
  const actor = ACTOR[role] ?? ACTOR.VIE_SCOLAIRE;
  const decider = canDecideDuration(role);
  const blank = { action: 'CONFISCATION', object: OBJECTS[0], objectNote: '', student: '', owner: '', otherOwner: false, others: [], at: NOW, duration: '', confiscatedBy: role === 'ENSEIGNANT' ? me('ENSEIGNANT') : actor, receivedBy: HANDED_TO[0], reason: '' };
  const [draft, setDraft, clearDraft] = useDraft('objet', blank);
  const [returning, setReturning] = useState(null);
  const [adding, setAdding] = useState(false);
  const others = (draft.others ?? []).filter((s) => s && s !== draft.student);
  const ok = draft.student && draft.at && draft.reason.trim() && (!draft.otherOwner || draft.owner) && (draft.object !== 'Autre' || draft.objectNote.trim());
  const isWarning = draft.action === 'AVERTISSEMENT';
  const recidive = draft.student ? phoneDurationFor(draft.student, phones) : { previous: 0 };
  const toDecide = phones.filter((p) => objectState(p, NOW, settings) === 'A_DECIDER');
  const decide = (p, duration) => {
    setPhones(phones.map((x) => (x.id === p.id ? { ...x, duration, durationBy: actor } : x)));
    logActivity({ who: actor, role, kind: 'OBJET', student: p.student, text: `Durée de confiscation décidée : ${PHONE_DURATIONS.find((d) => d.id === duration).label} (${objectOf(p).toLowerCase()})` });
    toast(`${objectOf(p)} de ${sn(p.student)} : ${PHONE_DURATIONS.find((d) => d.id === duration).label} ; ${familiesTold()}.`);
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_380px] xl:items-start">
      <div className="space-y-5">
        {toDecide.length > 0 && (
          <Card title={`Durée à décider (${toDecide.length})`} subtitle={decider ? 'Vous décidez de la durée ; une proposition est faite selon les faits précédents de l\'élève' : 'Décidée par la Direction ou le secrétariat'}>
            <ul className="divide-y divide-slate-100 text-sm">
              {toDecide.map((p) => {
                const prop = phoneDurationFor(p.student, phones.filter((x) => x.id !== p.id && x.at < p.at));
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0"><span className="font-medium text-slate-900">{objectOf(p)} — {p.student}</span> <span className="text-slate-600">· {classOf(p.student)}</span>
                      <span className="block text-xs text-slate-600">{p.reason} · {fmtDT(p.at)} · par {p.confiscatedBy}, remis à {p.receivedBy}{prop.previous ? ` · ${prop.previous} fait${prop.previous > 1 ? 's' : ''} avant` : ' · premier fait'}</span></span>
                    {decider ? (
                      <span className="flex flex-wrap gap-1.5">{PHONE_DURATIONS.map((d) => <Button key={d.id} variant={d.id === prop.duration ? 'primary' : 'secondary'} className="!py-1 text-xs" onClick={() => decide(p, d.id)}>{d.label}{d.id === prop.duration ? ' (proposé)' : ''}</Button>)}</span>
                    ) : <Badge tone="amber">En attente de décision</Badge>}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        <Card title="Objets confisqués et avertissements" subtitle="Restitution calculée sur les jours de classe (hors week-ends, fériés et vacances)">
          <ul className="divide-y divide-slate-100">
            {phones.filter((p) => objectState(p, NOW, settings) !== 'A_DECIDER').map((p) => {
              if (p.action === 'AVERTISSEMENT') {
                return (
                  <li key={p.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><p className="font-medium text-slate-900">{sn(p.student)} <span className="font-normal text-slate-500">· {classOf(p.student)}</span></p><p className="text-slate-700">{objectOf(p)} · {p.reason}</p><p className="text-xs text-slate-500">Le {fmtDT(p.at)} par {p.confiscatedBy}</p></div>
                      <Badge tone="amber">Avertissement</Badge>
                    </div>
                  </li>
                );
              }
              const state = objectState(p, NOW, settings);
              const due = phoneReturnAt(p.at, p.duration, settings);
              return (
                <li key={p.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900">{objectOf(p)} — {p.student} <span className="font-normal text-slate-500">· {classOf(p.student)}</span></p>
                      <p className="text-slate-700">{p.reason}</p>
                      {p.owner && p.owner !== p.student && <p className="text-xs text-amber-800">Appartient à {p.owner} ({classOf(p.owner)}) : rendu au propriétaire, les deux familles sont prévenues.</p>}
                      <p className="text-xs text-slate-500">Confisqué le {fmtDT(p.at)} par {p.confiscatedBy} · remis à {p.receivedBy}{p.durationBy ? ` · durée décidée par ${p.durationBy}` : ''}</p>
                    </div>
                    <div className="text-right">
                      <Badge tone={STATE_LABEL[state][0]}>{PHONE_DURATIONS.find((d) => d.id === p.duration).label}</Badge>
                      {p.returned
                        ? <p className="mt-1 text-xs text-emerald-700">Rendu le {fmtDT(p.returned.at)} à {p.returned.to}<br />par {p.returned.by}</p>
                        : <p className={`mt-1 text-xs ${state === 'A_RENDRE' ? 'font-medium text-emerald-700' : 'text-slate-600'}`}>{state === 'A_RENDRE' ? 'Peut être rendu' : 'Restitution'} : {fmtDT(due)}</p>}
                    </div>
                  </div>
                  {!p.returned && role !== 'ENSEIGNANT' && returning?.id !== p.id && <Button variant="ghost" className="mt-1 !px-0" onClick={() => setReturning({ id: p.id, to: '', toRole: 'PARENT', by: actor })}>Enregistrer la restitution</Button>}
                  {returning?.id === p.id && (
                    <div className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[150px_1fr_1fr_auto] sm:items-end">
                      <label className="text-xs text-slate-600">Rendu à
                        <select value={returning.toRole} onChange={(e) => setReturning({ ...returning, toRole: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
                          <option value="PARENT">Responsable légal</option>
                          <option value="ELEVE" disabled={p.duration === '5J'}>{p.owner && p.owner !== p.student ? 'L\'élève propriétaire' : 'L\'élève'}{p.duration === '5J' ? ' (non : 5 jours)' : ''}</option>
                        </select>
                      </label>
                      <label className="text-xs text-slate-600">Nom<input value={returning.to} onChange={(e) => setReturning({ ...returning, to: e.target.value })} placeholder={returning.toRole === 'PARENT' ? `Responsable de ${p.owner ?? p.student}` : p.owner ?? p.student} className={`mt-1 w-full ${inputCls}`} /></label>
                      <label className="text-xs text-slate-600">Rendu et signé par
                        <select value={returning.by} onChange={(e) => setReturning({ ...returning, by: e.target.value })} className={`mt-1 w-full ${inputCls}`}>{STAFF_NAMES.map((n) => <option key={n}>{n}</option>)}</select>
                      </label>
                      <Button disabled={validateReturn({ duration: p.duration, toRole: returning.toRole, toName: returning.to }).length > 0} onClick={() => {
                        setPhones(phones.map((x) => (x.id === p.id ? { ...x, returned: { at: NOW, by: returning.by, to: returning.to.trim() } } : x)));
                        logActivity({ who: returning.by, role, kind: 'OBJET', student: p.student, text: `${objectOf(p)} rendu à ${returning.to.trim()}` });
                        setReturning(null); toast(`${objectOf(p)} de ${sn(p.student)} restitué.`);
                      }}>Confirmer</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <Card title="Nouveau : objet confisqué ou avertissement">
        <div className="space-y-2 text-sm">
          <div className="flex gap-1.5">
            {Object.keys(PHONE_ACTIONS).map((k) => <button key={k} type="button" aria-pressed={draft.action === k} onClick={() => setDraft({ ...draft, action: k })}
              className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${draft.action === k ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-600 ring-slate-300'}`}>{k === 'AVERTISSEMENT' ? 'Avertissement' : 'Confiscation'}</button>)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-600">Objet
              <select value={draft.object} onChange={(e) => setDraft({ ...draft, object: e.target.value })} className={`mt-1 w-full ${inputCls}`}>{OBJECTS.map((o) => <option key={o}>{o}</option>)}</select>
            </label>
            {draft.object === 'Autre' && <label className="text-xs text-slate-600">Lequel ?<input value={draft.objectNote} onChange={(e) => setDraft({ ...draft, objectNote: e.target.value })} placeholder="ex. enceinte" className={`mt-1 w-full ${inputCls}`} /></label>}
          </div>
          <p className="text-xs font-semibold text-slate-500">Élève</p>
          <ClassStudentPicker value={draft.student} onChange={(student) => setDraft({ ...draft, student })} />
          {others.length > 0 && (
            <ul className="space-y-1 text-xs">{others.map((s) => (
              <li key={s} className="flex items-center justify-between rounded-md bg-slate-50 px-2 py-1"><span>{sn(s)} · {classOf(s)}</span>
                <button type="button" onClick={() => setDraft({ ...draft, others: others.filter((x) => x !== s) })} aria-label={`Retirer ${sn(s)}`} className="text-slate-500 hover:text-red-700">✕</button></li>
            ))}</ul>
          )}
          {draft.student && (adding
            ? <div className="rounded-md border border-dashed border-slate-300 p-2"><p className="mb-1 text-xs text-slate-600">Autre élève concerné</p><ClassStudentPicker value="" onChange={(s) => { if (s && s !== draft.student && !others.includes(s)) setDraft({ ...draft, others: [...others, s] }); setAdding(false); }} /></div>
            : <button type="button" onClick={() => setAdding(true)} className="text-xs font-medium text-navy-700 underline decoration-dotted">＋ Ajouter un autre élève (même fait)</button>)}
          {others.length > 0 && <p className="text-[11px] text-slate-500">Une fiche par élève (chacun son objet, ses parents prévenus, sa durée).</p>}
          {recidive.previous > 0 && <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">Déjà {recidive.previous} fait{recidive.previous > 1 ? 's' : ''} cette année (avertissements compris).</p>}
          {!isWarning && !others.length && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={draft.otherOwner} onChange={(e) => setDraft({ ...draft, otherOwner: e.target.checked, owner: '' })} />L'objet appartient à un autre élève</label>}
          {!isWarning && draft.otherOwner && (<><p className="text-xs font-semibold text-slate-500">Propriétaire</p><ClassStudentPicker value={draft.owner} onChange={(owner) => setDraft({ ...draft, owner })} /></>)}
          <label className="block text-xs text-slate-600">Motif<input value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value })} placeholder="ex. écouteurs portés pendant le cours" className={`mt-1 w-full ${inputCls}`} /></label>
          <label className="block text-xs text-slate-600">Le<input type="datetime-local" value={draft.at} onChange={(e) => setDraft({ ...draft, at: e.target.value })} className={`mt-1 w-full ${inputCls}`} /></label>
          <label className="block text-xs text-slate-600">{isWarning ? 'Donné par' : 'Confisqué par'}
            <select value={draft.confiscatedBy} onChange={(e) => setDraft({ ...draft, confiscatedBy: e.target.value })} className={`mt-1 w-full ${inputCls}`}>{[...new Set([draft.confiscatedBy, ...STAFF_NAMES])].map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          {!isWarning && <label className="block text-xs text-slate-600">Remis à
            <select value={draft.receivedBy} onChange={(e) => setDraft({ ...draft, receivedBy: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
              <optgroup label="Service">{HANDED_TO.map((n) => <option key={n}>{n}</option>)}</optgroup>
              <optgroup label="Personne">{STAFF_NAMES.map((n) => <option key={n}>{n}</option>)}</optgroup>
            </select>
          </label>}
          {!isWarning && (decider ? (
            <label className="block text-xs text-slate-600">Durée (vous pouvez la décider plus tard)
              <select value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: e.target.value })} className={`mt-1 w-full ${inputCls}`}>
                <option value="">À décider</option>{PHONE_DURATIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          ) : <p className="rounded-md bg-navy-50 px-2 py-1.5 text-xs text-navy-900">La durée de confiscation est décidée par la Direction ou le secrétariat.</p>)}
          {draft.duration && !isWarning && <p className="rounded-md bg-navy-50 px-2 py-1.5 text-xs text-navy-900">Restitution prévue : {fmtDT(phoneReturnAt(draft.at, draft.duration, settings))}</p>}
          <Button className="w-full" disabled={!ok} onClick={() => {
            const { otherOwner, others: _o, ...rest } = draft;
            const group = [draft.student, ...others];
            const items = group.map((student, k) => ({ ...rest, student, owner: otherOwner && !others.length ? draft.owner : undefined, id: `p${Date.now()}${k ? `-${k}` : ''}`, reason: draft.reason.trim(), objectNote: draft.objectNote.trim(), duration: isWarning ? undefined : draft.duration || null, durationBy: draft.duration ? actor : undefined, receivedBy: isWarning ? undefined : draft.receivedBy, returned: null }));
            setPhones([...items, ...phones]);
            items.forEach((item) => logActivity({ who: draft.confiscatedBy, role, kind: 'OBJET', student: item.student, text: isWarning ? `Avertissement (${objectOf(item).toLowerCase()}) : ${item.reason}` : `${objectOf(item)} confisqué, remis à ${draft.receivedBy}` }));
            const names = group.map(sn).join(', ');
            toast(isWarning ? `Avertissement enregistré pour ${names} ; ${familiesTold()}.` : `Confiscation enregistrée pour ${names}${draft.duration ? '' : ' ; la durée sera décidée par la Direction ou le secrétariat'}. ${otherOwner && !others.length ? `Les parents de ${sn(draft.student)} et de ${draft.owner} sont prévenus` : group.length > 1 ? 'Les parents de chaque élève sont prévenus' : `Le parent de ${sn(draft.student)} est prévenu`}.`);
            setAdding(false); clearDraft();
          }}>Enregistrer</Button>
        </div>
      </Card>
    </div>
  );
}

// Motifs courants d'une mesure (liste déroulante) ; « Autre » : motif écrit à la main
export const MEASURE_REASONS = ['Oubli du passeport (carnet de liaison)', 'Oubli de matériel', 'Devoir non fait', 'Travail non rendu', 'Bavardages répétés',
  'Répond au professeur', 'Manque de respect', 'Insolence', 'Perturbation du cours', 'Retards répétés', 'Téléphone ou objet interdit', 'Tenue non conforme',
  'Tricherie', 'Dégradation de matériel', 'Violence verbale', 'Violence physique', 'Autre'];
/** Motif enregistré : « Devoir non fait — DM n°2 », ou le texte libre pour « Autre ». */
export const composeReason = (kind, note) => { const n = String(note ?? '').trim(); return !kind ? n : kind === 'Autre' ? n : n ? `${kind} — ${n}` : kind; };
/** Retrouve le motif de la liste et la précision dans un motif déjà enregistré (pour « Corriger »). */
export const splitReason = (reason) => { const r = String(reason ?? ''); const k = MEASURE_REASONS.find((x) => x !== 'Autre' && (r === x || r.startsWith(`${x} — `))); return k ? { kind: k, note: r.slice(k.length).replace(/^ — /, '') } : { kind: r ? 'Autre' : '', note: r }; };

const TABS = [['attendance', 'Absences & retards'], ['passport', 'Passeport de vie scolaire'], ['measures', 'Punitions & sanctions'], ['phones', 'Objets confisqués'], ['leave', 'Sorties anticipées'], ['carry', 'Reprise du 1er trimestre']];

/* ---------- Sorties anticipées : un mineur ne part pas seul ---------- */
const LEAVE_KEY = 'ent-sorties-v1';
const loadLeaves = () => { try { return JSON.parse(localStorage.getItem(LEAVE_KEY)) ?? []; } catch { return []; } };
function EarlyLeaveTab({ toast }) {
  const [list, setList] = useState(loadLeaves);
  const blank = { student: '', reason: '', parentCalled: false, calledAt: NOW.slice(11), pickedUpBy: '', relation: '', pickedUpIsGuardian: true, guardianConfirmed: false, majorChecked: false, at: NOW };
  const [d, setD] = useState(blank);
  const [tried, setTried] = useState(false);
  const profile = d.student ? loadProfiles().find((p) => `${p.lastName} ${p.firstName}` === d.student) : null;
  const minor = d.majorChecked ? false : isMinor(profile?.birthDate, NOW.slice(0, 10));
  const errors = d.student ? leaveErrors({ ...d, minor }) : ['Choisir un élève.'];
  const save = () => {
    setTried(true);
    if (errors.length) return;
    const item = { ...d, id: `s${Date.now()}`, minor, leftAlone: !d.pickedUpBy.trim() };
    const next = [item, ...list]; setList(next);
    try { localStorage.setItem(LEAVE_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
    toast(`Sortie enregistrée pour ${sn(d.student)} ; ${familiesTold()}.`);
    setD(blank); setTried(false);
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_400px] xl:items-start">
      <Card title="Sorties anticipées" subtitle="Élève malade ou rendez-vous : les parents sont toujours appelés ; un élève mineur ne part qu'avec un adulte venu le chercher">
        {list.length === 0 && <p className="text-sm text-slate-500">Aucune sortie enregistrée.</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {list.map((x) => (
            <li key={x.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
              <span className="min-w-0"><span className="font-medium text-slate-900">{sn(x.student)}</span> <span className="text-slate-500">· {classOf(x.student)}</span>
                <span className="block text-xs text-slate-500">{fmtDT(x.at)} · {x.reason} · parent appelé à {x.calledAt.replace(':', 'h')} · {x.leftAlone ? 'parti seul (majeur)' : `avec ${x.pickedUpBy} (${x.relation}${x.pickedUpIsGuardian ? '' : ', confirmé par le parent'})`}</span></span>
              <Badge tone={x.minor ? 'navy' : 'slate'}>{x.minor ? 'mineur' : 'majeur'}</Badge>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Enregistrer une sortie">
        <div className="space-y-2 text-sm">
          <ClassStudentPicker value={d.student} onChange={(student) => setD({ ...d, student })} />
          {d.student && <p className={`rounded-md px-2 py-1.5 text-xs ${minor ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700'}`}>{minor ? 'Élève mineur : il reste à l\'école jusqu\'à ce qu\'un adulte vienne le chercher, même s\'il a son propre véhicule (moto…).' : 'Élève majeur : il peut partir seul, ses parents étant prévenus.'}</p>}
          {d.student && !profile?.birthDate && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={d.majorChecked} onChange={(e) => setD({ ...d, majorChecked: e.target.checked })} />Date de naissance absente de la fiche : élève majeur (vérifié)</label>}
          <label className="block text-xs text-slate-600">Motif<input value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} placeholder="ex. malaise, fièvre, rendez-vous médical" className={`mt-1 w-full ${inputCls}`} /></label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={d.parentCalled} onChange={(e) => setD({ ...d, parentCalled: e.target.checked })} />Parent appelé à</label>
            <input type="time" value={d.calledAt} onChange={(e) => setD({ ...d, calledAt: e.target.value })} aria-label="Heure de l'appel" className={inputCls} />
          </div>
          <label className="block text-xs text-slate-600">Récupéré par{!minor && ' (vide si l\'élève part seul)'}<input value={d.pickedUpBy} onChange={(e) => setD({ ...d, pickedUpBy: e.target.value })} placeholder="Nom de l'adulte" className={`mt-1 w-full ${inputCls}`} /></label>
          {d.pickedUpBy.trim() && (
            <>
              <label className="block text-xs text-slate-600">Lien avec l'élève<input value={d.relation} onChange={(e) => setD({ ...d, relation: e.target.value })} placeholder="ex. mère, oncle, chauffeur" className={`mt-1 w-full ${inputCls}`} /></label>
              <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={d.pickedUpIsGuardian} onChange={(e) => setD({ ...d, pickedUpIsGuardian: e.target.checked })} />C'est un responsable légal</label>
              {!d.pickedUpIsGuardian && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={d.guardianConfirmed} onChange={(e) => setD({ ...d, guardianConfirmed: e.target.checked })} />Le parent a confirmé au téléphone que cette personne peut repartir avec l'élève</label>}
            </>
          )}
          {tried && errors.length > 0 && <ul className="rounded-md bg-red-50 p-2 text-xs text-red-800">{errors.map((e) => <li key={e}>· {e}</li>)}</ul>}
          <Button className="w-full" onClick={save}>Enregistrer la sortie</Button>
        </div>
      </Card>
    </div>
  );
}

export default function VieScolaireModule({ settings, role = 'VIE_SCOLAIRE', initialTab }) {
  // l'enseignant ne voit que ses outils, punitions en premier : punitions, passeport, objet confisqué
  // professeur : « Noter un oubli » (le passeport et les colles restent à la vie scolaire et à la Direction)
  const tabs = role === 'ENSEIGNANT' ? ['measures', 'passport', 'phones'].map((id) => TABS.find(([t]) => t === id)).map(([id, l]) => [id, id === 'passport' ? 'Noter un oubli' : l]) : TABS;
  const [intent] = useState(() => takeIntent('vs'));
  const wanted = intent?.tab ?? initialTab;
  const [tab, setTab] = useState(tabs.some(([id]) => id === wanted) ? wanted : tabs[0][0]);
  const [pick, setPick] = useState({ n: 0 });
  const open = (t, filter) => { setTab(t); if (filter) setPick({ n: pick.n + 1, filter }); };
  const [rows, setRowsState] = useState(loadAttendance);
  const setRows = (l) => { setRowsState(l); saveAttendance(l); };
  useEffect(() => { const re = () => setRowsState(loadAttendance()); window.addEventListener('ent-attendance', re); return () => window.removeEventListener('ent-attendance', re); }, []);
  const [log, setLog] = usePersistent('ent-s-sanctions', () => [...MEASURES_LOG]);
  const [phones, setPhonesState] = useState(loadObjects);
  const setPhones = (l) => { setPhonesState(l); saveObjects(l); };
  const [message, setMessage] = useState(null);
  const todayRows = rows.filter((r) => r.date === today());
  // ouvert depuis son propre menu (CPE : « Colles », « Objets en garde ») : cet écran seul, sans les chiffres ni les onglets
  const focus = ['passport', 'phones'].includes(initialTab) && tab === initialTab;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-navy-500">{siteName()}</p>
        <h1 className="text-2xl font-semibold text-navy-900">{focus ? FOCUS_TITLE[initialTab] : role === 'ENSEIGNANT' ? 'Vie de classe' : 'Absences, retards et punitions'}</h1>
      </div>
      {role !== 'ENSEIGNANT' && !focus && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* chaque chiffre ouvre la liste qui l'explique (mêmes calculs que les filtres) */}
        <Stat onClick={() => open('attendance', 'ALL')} label="Absences aujourd'hui" value={todayRows.filter((r) => r.kind === 'ABSENCE').length} />
        <Stat onClick={() => open('attendance', 'ALL')} label="Retards aujourd'hui" value={todayRows.filter((r) => r.kind === 'RETARD').length} />
        <Stat onClick={() => open('attendance', 'PARENTS')} label={ONLINE ? `Visibles par l'élève à ${noticeLabel(nextNotice())}` : `Parents prévenus à ${noticeLabel(nextNotice())} (auto)`} value={rows.filter((r) => !r.notified).length} tone="amber" />
        <Stat onClick={() => open('phones')} label="Objets en garde" value={phones.filter((p) => p.action !== 'AVERTISSEMENT' && !p.returned).length} hint={phones.some((p) => objectState(p, NOW, settings) === 'A_DECIDER') ? `${phones.filter((p) => objectState(p, NOW, settings) === 'A_DECIDER').length} durée à décider` : undefined} />
      </div>}
      {message && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><Icon name="check" />{message}</p>}
      {!focus && <div className="flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${tab === id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>{label}</button>
        ))}
      </div>}
      {tab === 'attendance' && <AttendanceTab key={`att-${pick.n}`} initialFilter={pick.filter ?? intent?.filter} rows={rows} setRows={setRows} toast={setMessage} role={role} />}
      {tab === 'measures' && <MeasuresTab log={log} setLog={setLog} role={role} toast={setMessage} />}
      {tab === 'leave' && <EarlyLeaveTab toast={setMessage} />}
      {tab === 'carry' && <AbsenceCarryTab />}
      {tab === 'passport' && <div className="space-y-5">{role !== 'ENSEIGNANT' && <ColleSessionsCard role={role} />}<PassportTab role={role} toast={setMessage} /></div>}
      {tab === 'phones' && <PhonesTab phones={phones} setPhones={setPhones} settings={settings} toast={setMessage} role={role} />}
    </div>
  );
}
