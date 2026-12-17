import React, { useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import { ClassStudentPicker } from './VieScolaireModule.jsx';
import { NEW_STUDENTS, classOf } from '../data/schoollife.js';
import { latesForColles, loadAttendance, saveAttendance } from '../attendanceStore.js';
import { passport, colleErrors, FORGET_KINDS, COLLE_STATUS, LATES_PER_COLLE, CARNET, carnetPerColle, nextColleSlot, upcomingColleSessions } from '../rules/discipline.js';
import { colleSlotsLabel, pastColleWhen, colleStartHours } from '../rules/discipline.js';
import { formatDateFr } from '../rules/calendar.js';
import { WATCHERS, loadWatch, saveWatch } from '../colleWatchStore.js';
import { loadProfiles } from '../profilesStore.js';
import { seniority } from '../rules/documents.js';
import { logActivity } from '../activityStore.js';
import { nextWeekday, today } from '../clock.js';
import { me, meLabel } from '../identity.js';
import { demoOr, realData } from '../demoData.js';
import { familiesTold } from '../familyReach.js';
import { studentLabel as sn } from '../studentNames.js';
import { askConfirm } from './Dialogs.jsx';

// Passeport de vie scolaire : oublis, retards, colles et TIG d'un élève.
// Carnet de liaison oublié = 1 h de colle (nouvel élève : au 2e oubli) ; autres oublis : colle si le
// professeur ou la CPE la demande ; trois retards = une colle d'une ou deux heures ; TIG : Direction.

/** Nouvel élève (entré cette année) : fiche importée si elle existe, sinon données de démonstration. */
export function isNewStudent(name) {
  const p = loadProfiles().find((x) => `${x.lastName} ${x.firstName}` === name);
  const s = p?.enteredOn ? seniority(p.enteredOn) : null;
  return s ? s.isNew : NEW_STUDENTS.includes(name);
}

const KEY = 'ent-passeport-v3'; // v2 : carnet de liaison selon l'ancienneté, colle demandée pour les autres oublis
const DEMO = {
  forgets: [
    { id: 'o1', student: 'RAJAONARIVELO Tsiry', date: '2026-10-07', kind: 'Matériel', note: 'calculatrice', by: 'M. Rasolo' },
    { id: 'o2', student: 'RAJAONARIVELO Tsiry', date: '2026-10-12', kind: 'Devoir non fait', note: 'DM de management', by: 'Mme Ranaivo', colle: true },
    { id: 'o3', student: 'RAJAONARIVELO Tsiry', date: '2026-10-13', kind: 'Carnet de liaison', note: '', by: 'Mme Ranaivo' },
    { id: 'o4', student: 'RAMAROSON Fitia', date: '2026-10-12', kind: 'Carnet de liaison', note: '', by: 'M. Rasolo' },
  ],
  colles: [
    { id: 'c1', student: 'RAJAONARIVELO Tsiry', kind: 'COLLE', cause: 'OUBLI', forgetId: 'o1', hours: 1, date: '2026-10-07', when: '2026-10-14T13:00', reason: 'Oubli : matériel (calculatrice) le 07/10', status: 'FAITE', by: 'M. Be (CPE)' },
    { id: 'c3', student: 'RAKOTONIRINA Hanitra', kind: 'COLLE', cause: 'AUTRE', hours: 1, date: '2026-10-12', when: '2026-10-14T13:00', reason: 'Bavardages répétés (Mme Hery)', status: 'A_FAIRE', by: 'Mme Hery' },
    { id: 'c4', student: 'RAKOTONIRINA Hanitra', kind: 'COLLE', cause: 'AUTRE', hours: 1, date: '2026-10-13', when: '2026-10-14T14:00', reason: 'Montre connectée pendant l\'évaluation (CPE)', status: 'A_FAIRE', by: 'M. Be (CPE)' },
    { id: 'c5', student: 'RAZAKA Feno', kind: 'COLLE', cause: 'AUTRE', hours: 2, date: '2026-10-12', when: '2026-10-21T13:00', reason: 'Travail non rendu (M. Tojo)', status: 'A_FAIRE', by: 'M. Tojo' },
    { id: 'c2', student: 'RASOA Lova', kind: 'TIG', cause: 'AUTRE', hours: 1, date: '2026-10-09', when: '2026-10-16T12:00', reason: 'Dégradation d\'une table : ponçage et nettoyage', status: 'A_FAIRE', by: 'M. Be (CPE)' },
  ],
};
export const loadPassport = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? demoOr(DEMO, { forgets: [], colles: [] }); } catch { return demoOr(DEMO, { forgets: [], colles: [] }); } };
// toute nouvelle colle ou tout nouvel oubli reçoit son heure de saisie : elle n'apparaît chez la famille qu'au prochain envoi (8 h, 14 h, 17 h)
const stampNew = (d) => {
  let old; try { old = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { old = {}; }
  const at = new Date().toISOString();
  // déjà enregistrée : on garde son heure (ou son absence d'heure) ; nouvelle : heure de maintenant
  const stamp = (list, before) => { const prev = new Map((before ?? []).map((x) => [x.id, x.at ?? null])); return list.map((x) => (x.at ? x : prev.has(x.id) ? (prev.get(x.id) ? { ...x, at: prev.get(x.id) } : x) : { ...x, at })); };
  if (!d) return d;
  return { ...d, ...(d.colles ? { colles: stamp(d.colles, old.colles) } : {}), ...(d.forgets ? { forgets: stamp(d.forgets, old.forgets) } : {}) };
};
export const savePassport = (d) => { try { localStorage.setItem(KEY, JSON.stringify(stampNew(d))); } catch { /* stockage indisponible */ } };
const save = savePassport;
const inputCls = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const fmt = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}${iso.length > 10 ? ` à ${iso.slice(11, 16).replace(':', 'h')}` : ''}`;
const TODAY = today();

export default function PassportTab({ role, toast }) {
  const isTeacher = role === 'ENSEIGNANT';
  const by = role === 'DIRECTION' ? me('DIRECTION') : role === 'ENSEIGNANT' ? me('ENSEIGNANT') : meLabel(role === 'BUREAU' ? 'BUREAU' : 'VIE_SCOLAIRE');
  const [data, setData] = useState(loadPassport);
  const [student, setStudent] = useState(() => (realData() ? '' : 'RAMAROSON Fitia'));
  const [forget, setForget] = useState({ kind: FORGET_KINDS[0], note: '', colle: false });
  const [giving, setGiving] = useState(null); // proposition en cours : { …, when }
  const [tig, setTig] = useState(null);
  const [err, setErr] = useState([]);
  const update = (d) => { setData(d); save(d); };
  const isNew = student ? isNewStudent(student) : false;
  const p = student ? passport(student, { attendance: latesForColles(), ...data }, { isNew, today: TODAY }) : null;

  const addForget = () => {
    const carnet = forget.kind === CARNET;
    const f = { id: `o${Date.now()}`, student, date: TODAY, kind: forget.kind, note: forget.note.trim(), by, colle: !carnet && forget.colle };
    const next = { ...data, forgets: [...data.forgets, f] };
    update(next);
    setForget({ kind: FORGET_KINDS[0], note: '', colle: false });
    logActivity({ who: by, role, kind: 'OUBLI', student, text: `${forget.kind === 'Devoir non fait' ? 'Devoir non fait' : `${forget.kind} oublié${forget.kind === 'Tenue (EPS)' ? 'e' : ''}`}${f.note ? ` (${f.note})` : ''}${f.colle ? ' — colle demandée' : ''}` });
    const due = passport(student, { attendance: latesForColles(), ...next }, { isNew, today: TODAY }).toGive.some((g) => g.forgetId === f.id);
    if (isTeacher) { toast(`Oubli noté pour ${sn(student)} : la vie scolaire et la Direction le reçoivent.`); return; }
    toast(`Oubli noté pour ${sn(student)}. ${due ? (isTeacher ? 'Une heure de colle est due ; la CPE en fixe la date.' : 'Une heure de colle est à donner.') : carnet ? `Pas encore de colle : nouvel élève, colle au ${carnetPerColle(true)}e oubli du carnet.` : 'Pas de colle demandée.'}`);
  };
  const give = (entry) => {
    const e = colleErrors({ ...entry, student, colles: data.colles });
    setErr(e); if (e.length) return;
    update({ ...data, colles: [...data.colles, { id: `c${Date.now()}`, student, date: TODAY, status: 'A_FAIRE', by, ...entry }] });
    logActivity({ who: by, role, kind: 'COLLE', student, text: `${entry.kind === 'TIG' ? 'TIG' : `Colle de ${entry.hours} h`} : ${entry.reason}` });
    setGiving(null); setTig(null);
    toast(`${entry.kind === 'TIG' ? 'TIG' : `Colle de ${entry.hours} h`} pour ${sn(student)} ; ${familiesTold()}.`);
  };
  // colle notée par erreur (« Déjà faite » ou « Donner » de trop) : on la retire, elle revient dans « À donner »
  const undo = async (c) => {
    if (!(await askConfirm(`Retirer cette colle de ${sn(c.student)} ? Elle reviendra dans « À donner ».`))) return;
    write({ ...data, colles: data.colles.filter((x) => x.id !== c.id) });
    logActivity({ who: by, role, kind: 'COLLE', student: c.student, text: `Colle retirée (remise à donner) : ${c.reason ?? ''}` });
    toast(`Colle de ${sn(c.student)} remise dans « À donner ».`);
  };
  const setStatus = (id, status) => update({ ...data, colles: data.colles.map((c) => (c.id === id ? { ...c, status, statusAt: TODAY } : c)) });

  // Professeur : il note l'oubli, c'est tout ; le passeport, les colles et leur suivi reviennent à la vie scolaire
  // (CPE, BVS) et à la Direction, qui reçoivent l'oubli aussitôt.
  if (isTeacher) {
    const mine = student ? data.forgets.filter((f) => f.student === student && f.by === by) : [];
    return (
      <div className="max-w-xl space-y-4">
        <Card title="Noter un oubli" subtitle="La vie scolaire et la Direction le reçoivent aussitôt et décident d'une éventuelle colle">
          <div className="space-y-2 text-sm">
            <ClassStudentPicker value={student} onChange={setStudent} />
            <select value={forget.kind} onChange={(e) => setForget({ ...forget, kind: e.target.value })} aria-label="Oubli" className={`w-full ${inputCls}`}>{FORGET_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
            <input value={forget.note} onChange={(e) => setForget({ ...forget, note: e.target.value })} placeholder="Précision (ex. calculatrice, DM n°2)" aria-label="Précision" className={`w-full ${inputCls}`} />
            <Button className="w-full" disabled={!student} onClick={addForget}>Noter l'oubli{student ? ` de ${student.split(' ').slice(1).join(' ')}` : ''}</Button>
          </div>
          {mine.length > 0 && (
            <div className="mt-4"><p className="mb-1 text-xs font-medium text-slate-600">Vos oublis notés pour cet élève</p>
              <ul className="space-y-1 text-sm">{mine.map((f) => <li key={f.id} className="rounded-lg bg-slate-50 px-3 py-1.5">{f.date.split('-').reverse().join('/')} · {f.kind}{f.note ? ` (${f.note})` : ''}</li>)}</ul></div>
          )}
        </Card>
      </div>
    );
  }
  return (
    <div className="space-y-5">
    <div className="grid gap-5 xl:grid-cols-[1fr_400px] xl:items-start">
      <Card title="Passeport de vie scolaire" subtitle={`Carnet de liaison oublié = 1 h de colle (nouvel élève : 2 oublis) · autres oublis : colle si demandée · ${LATES_PER_COLLE} retards = une colle de 1 ou 2 h`}>
        <ClassStudentPicker value={student} onChange={setStudent} />
        {p && (
          <div className="mt-4 space-y-4">
            {isTeacher && <p className="text-xs text-slate-500">Vous voyez les oublis notés et les colles données par vous pour cet élève.</p>}
            {isTeacher && (() => { const mine = data.forgets.filter((f) => f.student === student && f.by === by); return mine.length > 0 && (
              <ul className="space-y-1 text-sm">{mine.map((f) => <li key={f.id} className="rounded-lg bg-slate-50 px-3 py-1.5">{f.date.split('-').reverse().join('/')} · {f.kind}{f.note ? ` (${f.note})` : ''}{f.colle ? ' · colle demandée' : ''}</li>)}</ul>
            ); })()}
            {!isTeacher && <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2"><p className="text-xl font-semibold text-navy-900">{p.lates}</p><p className="text-xs text-slate-500">retards ce trimestre · {p.latesInCycle}/{LATES_PER_COLLE} avant la prochaine colle</p></div>
              <div className="rounded-lg bg-slate-50 p-2"><p className="text-xl font-semibold text-navy-900">{p.forgets}</p><p className="text-xs text-slate-500">oublis · dont {p.carnets} carnet{p.carnets > 1 ? 's' : ''}{isNew ? ' (nouvel élève)' : ''}</p></div>
              <div className="rounded-lg bg-amber-50 p-2"><p className="text-xl font-semibold text-amber-800">{p.collesDue} h</p><p className="text-xs text-amber-800">de colle à faire</p></div>
              <div className="rounded-lg bg-emerald-50 p-2"><p className="text-xl font-semibold text-emerald-800">{p.collesDone} h</p><p className="text-xs text-emerald-800">effectuées{p.tig ? ` · ${p.tig} TIG` : ''}</p></div>
            </div>}
            {!isTeacher && p.toGive.length > 0 && (
              <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                <p className="mb-1 font-semibold">Colles à donner <span className="font-normal">· {colleSlotsLabel()} ; proposées à la suite des autres colles de l'élève</span></p>
                {p.toGive.map((g, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 py-1">
                    <span className="flex-1">{g.reason}</span>
                    {giving?.i === i ? (
                      <>
                        {g.choices.length > 1 && <select value={giving.hours} onChange={(e) => setGiving({ ...giving, hours: Number(e.target.value) })} aria-label="Durée" className={inputCls}>{g.choices.map((h) => <option key={h} value={h}>{h} h</option>)}</select>}
                        <input type="datetime-local" value={giving.when} onChange={(e) => setGiving({ ...giving, when: e.target.value })} aria-label="Date de la colle" className={inputCls} />
                        <Button className="!py-1 text-xs" onClick={() => give({ kind: 'COLLE', cause: g.cause, term: g.term, forgetId: g.forgetId, reason: g.reason, hours: giving.hours, when: giving.when })}>Donner</Button>
                      </>
                    ) : <Button variant="secondary" className="!py-1 text-xs" onClick={() => { setGiving({ i, hours: g.hours, when: nextColleSlot(student, data.colles, g.hours, TODAY) ?? '' }); setErr([]); }}>Donner la colle</Button>}
                  </div>
                ))}
              </div>
            )}
            {err.length > 0 && <ul className="rounded-md bg-red-50 p-2 text-xs text-red-800">{err.map((e) => <li key={e}>· {e}</li>)}</ul>}
            <ul className="divide-y divide-slate-100 text-sm">
              {p.entries.filter((c) => !isTeacher || c.by === by).map((c) => (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                  <span className="min-w-0"><span className="font-medium text-slate-900">{c.kind === 'TIG' ? 'TIG' : `Colle de ${c.hours} h`}</span> <span className="text-slate-500">· {fmt(c.when)}</span>
                    <span className="block text-xs text-slate-500">{c.reason} · donnée par {c.by}{c.statusAt && c.status !== 'A_FAIRE' ? ` · ${c.status === 'FAITE' ? 'effectuée' : 'non effectuée'} (noté le ${c.statusAt.split('-').reverse().join('/')})` : ''}</span></span>
                  {isTeacher ? <Badge tone={c.status === 'FAITE' ? 'green' : c.status === 'NON_FAITE' ? 'red' : 'amber'}>{COLLE_STATUS[c.status]}</Badge> : (
                    <select value={c.status} onChange={(e) => setStatus(c.id, e.target.value)} aria-label={`Statut — ${c.reason}`} className={`${inputCls} !py-1 text-xs`}>
                      {Object.entries(COLLE_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  )}
                </li>
              ))}
              {p.entries.filter((c) => !isTeacher || c.by === by).length === 0 && <li className="py-2 text-sm text-slate-500">Aucune colle ni TIG.</li>}
            </ul>
          </div>
        )}
      </Card>
      <div className="space-y-5">
        <Card title="Noter un oubli" subtitle={forget.kind === CARNET ? (student && isNew ? 'Nouvel élève : 1 h de colle au 2e oubli du carnet' : 'Carnet de liaison : 1 h de colle') : 'La colle n\'est pas automatique : à vous de la demander'}>
          <div className="space-y-2 text-sm">
            <select value={forget.kind} onChange={(e) => setForget({ ...forget, kind: e.target.value })} aria-label="Oubli" className={`w-full ${inputCls}`}>{FORGET_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
            <input value={forget.note} onChange={(e) => setForget({ ...forget, note: e.target.value })} placeholder="Précision (ex. calculatrice, DM n°2)" aria-label="Précision" className={`w-full ${inputCls}`} />
            {forget.kind !== CARNET && <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={forget.colle} onChange={(e) => setForget({ ...forget, colle: e.target.checked })} />Demander une heure de colle</label>}
            <Button className="w-full" disabled={!student} onClick={addForget}>Noter l'oubli de {student ? student.split(' ').slice(1).join(' ') : '…'}</Button>
          </div>
        </Card>
        {role === 'DIRECTION' && (
          <Card title="Travail d'intérêt général (TIG)" subtitle="Décidé par la Direction">
            {tig ? (
              <div className="space-y-2 text-sm">
                <input value={tig.reason} onChange={(e) => setTig({ ...tig, reason: e.target.value })} placeholder="Motif et travail demandé" className={`w-full ${inputCls}`} />
                <input type="datetime-local" value={tig.when} onChange={(e) => setTig({ ...tig, when: e.target.value })} aria-label="Date du TIG" className={`w-full ${inputCls}`} />
                <div className="flex gap-2"><Button disabled={!tig.reason.trim()} onClick={() => give({ kind: 'TIG', cause: 'AUTRE', hours: 1, reason: tig.reason.trim(), when: tig.when })}>Enregistrer</Button><Button variant="secondary" onClick={() => setTig(null)}>Annuler</Button></div>
              </div>
            ) : <Button variant="secondary" className="w-full" disabled={!student} onClick={() => setTig({ reason: '', when: `${nextWeekday(TODAY, 5)}T12:00` })}>Donner un TIG</Button>}
          </Card>
        )}
      </div>
    </div>
    <CollesToGiveCard role={role} toast={toast} data={data} onChange={update} onOpen={setStudent} />
    </div>
  );
}

/** Colles des 15 prochains jours, par créneau : qui surveille (CPE ou secrétariat, qui alternent ou choisissent). */
export function ColleSessionsCard({ role }) {
  const [watch, setWatch] = useState(loadWatch);
  const colles = loadPassport().colles;
  const sessions = upcomingColleSessions(colles, TODAY, 15);
  const canPick = ['VIE_SCOLAIRE', 'BUREAU', 'DIRECTION'].includes(role);
  if (!sessions.length) return null;
  return (
    <Card title="Colles à surveiller" subtitle={`${colleSlotsLabel().replace(/^./, (c) => c.toUpperCase())} : la CPE ou le secrétariat surveille, à tour de rôle ou au choix`}>
      <ul className="divide-y divide-slate-100 text-sm">
        {sessions.map((x) => (
          <li key={x.day} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><span className="font-medium text-slate-900">{formatDateFr(x.day).replace(/ \d{4}$/, '')}, {x.from.replace(':', 'h')}–{x.to.replace(':', 'h')}</span>
              <span className="block text-xs text-slate-600">{colles.filter((c) => c.kind !== 'TIG' && c.status === 'A_FAIRE' && c.when?.startsWith(x.day)).map((c) => `${c.student} ${c.when.slice(11, 16).replace(':', 'h')} (${c.hours} h)`).join(' · ')}</span></span>
            {canPick && !watch[x.day] && WATCHERS[role] ? (
              <Button className="!py-1 text-xs" onClick={() => { const w = { ...watch, [x.day]: role }; setWatch(w); saveWatch(w); }}>Je surveille</Button>
            ) : canPick ? (
              <select value={watch[x.day] ?? ''} onChange={(e) => { const w = { ...watch, [x.day]: e.target.value || undefined }; setWatch(w); saveWatch(w); }} aria-label={`Surveillance — ${x.day}`}
                className={`${inputCls} ${watch[x.day] ? '' : 'border-amber-400 bg-amber-50'}`}>
                <option value="">Qui surveille ?</option>{Object.entries(WATCHERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            ) : <Badge tone={watch[x.day] ? 'navy' : 'amber'}>{watch[x.day] ? WATCHERS[watch[x.day]] : 'à désigner'}</Badge>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Colles de toute l'école, en haut de « Punitions & sanctions » : à donner (3 retards d'un trimestre — relevé papier
 * du 1er trimestre compris —, carnet oublié, colle demandée) et historique des colles données, avec leur statut.
 */
export function CollesToGiveCard({ role, toast = () => {}, data: shared, onChange, onOpen }) {
  const by = role === 'DIRECTION' ? me('DIRECTION') : meLabel(role === 'BUREAU' ? 'BUREAU' : 'VIE_SCOLAIRE');
  const [own, setOwn] = useState(loadPassport);
  const data = shared ?? own; // dans le passeport : mêmes données que la fiche de l'élève (jamais deux copies)
  const setData = onChange ?? setOwn;
  const [cls, setCls] = useState('');
  const [sort, setSort] = useState('CLASS');
  const [view, setView] = useState('GIVE');
  const [find, setFind] = useState('');
  const [limit, setLimit] = useState(30);
  const [giving, setGiving] = useState(null); // { key, hours, when }
  const [err, setErr] = useState([]);
  const TODAY_ = today();
  const attendance = latesForColles();
  const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const match = (student) => !find.trim() || fold(`${student} ${classOf(student) ?? ''}`).includes(fold(find.trim()));
  const names = [...new Set([...attendance.filter((a) => a.kind === 'RETARD').map((a) => a.student), ...data.forgets.map((f) => f.student)])].filter(Boolean);
  const toGive = names.flatMap((student) => passport(student, { attendance, ...data }, { isNew: isNewStudent(student), today: TODAY_ }).toGive.map((g, i) => ({ ...g, student, key: `${student}|${g.term ?? ''}|${g.forgetId ?? ''}|${i}` })))
    .sort((a, b) => String(a.term ?? '').localeCompare(String(b.term ?? '')) || a.student.localeCompare(b.student, 'fr'));
  const history = [...data.colles].sort((a, b) => String(b.when || b.date).localeCompare(String(a.when || a.date)));
  const write = (next) => { setData(next); save(next); };
  const giveAll = (list) => {
    let colles = data.colles; const stamp = Date.now();
    list.forEach((g, k) => {
      const when = nextColleSlot(g.student, colles, g.hours, TODAY_) ?? '';
      colles = [...colles, { id: `c${stamp}${k}`, student: g.student, date: TODAY_, status: 'A_FAIRE', by, kind: 'COLLE', cause: g.cause, term: g.term, forgetId: g.forgetId, reason: g.reason, hours: g.hours, when }];
      logActivity({ who: by, role, kind: 'COLLE', student: g.student, text: `Colle de ${g.hours} h : ${g.reason}` });
    });
    write({ ...data, colles }); toast(`${list.length} colle${list.length > 1 ? 's' : ''} donnée${list.length > 1 ? 's' : ''} ; ${familiesTold()}.`);
  };
  const add = (g, extra) => {
    const entry = { kind: 'COLLE', cause: g.cause, term: g.term, forgetId: g.forgetId, reason: g.reason, ...extra };
    write({ ...data, colles: [...data.colles, { id: `c${Date.now()}`, student: g.student, date: TODAY_, by, ...entry }] });
    logActivity({ who: by, role, kind: 'COLLE', student: g.student, text: `Colle de ${entry.hours} h${entry.status === 'FAITE' ? ' (déjà faite)' : ''} : ${entry.reason}` });
  };
  const give = (g) => {
    const e = colleErrors({ kind: 'COLLE', hours: giving.hours, when: giving.when, student: g.student, colles: data.colles });
    setErr(e); if (e.length) return;
    add(g, { hours: giving.hours, when: giving.when, status: 'A_FAIRE' }); setGiving(null);
    toast(`Colle de ${giving.hours} h pour ${sn(g.student)} ; ${familiesTold()}.`);
  };
  // colle déjà faite : jour (mercredi ou samedi), heure de début et durée
  const [done, setDone] = useState(null); // { key, day, hour, hours }
  const doneBefore = (g) => {
    const when = pastColleWhen(done.day, done.hour);
    if (!done.day || !when) { toast('Choisissez un mercredi (13 h–17 h) ou un samedi (8 h–12 h).'); return; }
    if (!colleStartHours(done.day, done.hours).includes(Number(when.slice(11, 13)))) { toast('La colle doit finir avant la fin du créneau (17 h le mercredi, 12 h le samedi).'); return; }
    add(g, { hours: done.hours, when, status: 'FAITE', statusAt: TODAY_, note: 'faite avant la saisie dans l\'ENT' });
    setDone(null);
    toast(`Colle de ${done.hours} h notée comme faite le ${done.day.split('-').reverse().join('/')} à ${Number(when.slice(11, 13))} h pour ${sn(g.student)}.`);
  };
  const doneDay = (day) => { const hs = colleStartHours(day, done.hours); setDone({ ...done, day, hour: hs.includes(Number(done.hour)) ? done.hour : (hs[0] ?? '') }); if (day && !hs.length) toast('Une colle se fait le mercredi après-midi (ou, rarement, le samedi matin).'); };
  // colle de l'historique : date ajoutée ou corrigée (mercredi après-midi, rarement samedi matin)
  const setWhen = (c, day) => {
    if (!day) return;
    const when = pastColleWhen(day);
    if (!when) { toast('Une colle se fait le mercredi après-midi (ou, rarement, le samedi matin) : choisissez un de ces jours.'); return; }
    write({ ...data, colles: data.colles.map((x) => (x.id === c.id ? { ...x, when } : x)) }); toast(`Date de la colle de ${sn(c.student)} : ${day.split('-').reverse().join('/')}.`);
  };
  const setStatus = (id, status) => write({ ...data, colles: data.colles.map((c) => (c.id === id ? { ...c, status, statusAt: TODAY_ } : c)) });
  // élève arrivé(e) en retard à la colle : un retard de plus (compté pour les colles), ajouté aux absences et retards
  const lateAtColle = async (c) => {
    const rowId = `colle-${c.id}`; const day = (c.when || c.date || TODAY_).slice(0, 10);
    const rows = loadAttendance();
    if (c.late) {
      if (!(await askConfirm(`Retirer le retard à la colle de ${sn(c.student)} ?`))) return;
      saveAttendance(rows.filter((r) => r.id !== rowId));
    } else {
      saveAttendance([...rows.filter((r) => r.id !== rowId), { id: rowId, student: c.student, kind: 'RETARD', date: day, slot: `${c.when ? c.when.slice(11, 16).replace(':', 'h') : ''} · colle`.replace(/^ · /, ''), source: 'COLLE', course: 'Colle', by, at: new Date().toISOString(), justified: false, notified: false, parentAck: null }]);
    }
    try { window.dispatchEvent(new CustomEvent('ent-attendance')); } catch { /* hors navigateur */ }
    write({ ...data, colles: data.colles.map((x) => (x.id === c.id ? { ...x, late: !c.late } : x)) });
    logActivity({ who: by, role, kind: 'ABSENCE', student: c.student, text: c.late ? `Retard à la colle du ${day} retiré` : `Arrivé(e) en retard à la colle du ${day}` });
    toast(c.late ? `Retard à la colle retiré pour ${sn(c.student)}.` : `Retard à la colle noté pour ${sn(c.student)} : il compte pour les colles.`);
  };
  const clsOf = (x) => classOf(x.student) ?? '';
  const SORTS = {
    CLASS: (a, b) => clsOf(a).localeCompare(clsOf(b), 'fr', { numeric: true }) || a.student.localeCompare(b.student, 'fr'),
    NAME: (a, b) => sn(a.student).localeCompare(sn(b.student), 'fr'),
    RECENT: (a, b) => String(b.when || b.date || b.term || '').localeCompare(String(a.when || a.date || a.term || '')),
    OLD: (a, b) => String(a.when || a.date || a.term || '').localeCompare(String(b.when || b.date || b.term || '')),
  };
  const list = view === 'GIVE' ? toGive : history;
  const classes = [...new Set(list.map(clsOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const rows = list.filter((x) => match(x.student) && (!cls || clsOf(x) === cls)).sort(SORTS[sort]);
  const chip = (id, label, n) => <button key={id} type="button" onClick={() => { setView(id); setLimit(30); }} className={`rounded-full px-3 py-1 text-xs font-medium ${view === id ? 'bg-navy-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{label} ({n})</button>;
  return (
    <Card title="Colles" fold={false} subtitle={`${LATES_PER_COLLE} retards dans un trimestre (relevé papier du 1er trimestre compris), carnet oublié ou colle demandée · ${colleSlotsLabel()}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {chip('GIVE', 'À donner', toGive.length)}{chip('HISTORY', 'Historique', history.length)}
        <label className="ml-auto flex items-center gap-1 text-xs text-slate-600">Trier
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={inputCls}>
            <option value="CLASS">Classe</option><option value="NAME">Élève (A → Z)</option><option value="RECENT">Plus récentes</option><option value="OLD">Plus anciennes</option>
          </select></label>
        <input type="search" value={find} onChange={(e) => { setFind(e.target.value); setLimit(30); }} placeholder="Élève ou classe…" aria-label="Chercher un élève ou une classe" className={`w-48 ${inputCls}`} />
      </div>
      {classes.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-1.5 text-xs">
          <button type="button" aria-pressed={!cls} onClick={() => setCls('')} className={`rounded-full px-2.5 py-1 ${!cls ? 'bg-navy-700 text-white' : 'bg-slate-100'}`}>Toutes les classes</button>
          {classes.map((c) => <button key={c} type="button" aria-pressed={cls === c} onClick={() => { setCls(c); setLimit(30); }} className={`rounded-full px-2.5 py-1 ${cls === c ? 'bg-navy-700 text-white' : 'bg-slate-100'}`}>{c} ({list.filter((x) => clsOf(x) === c).length})</button>)}
        </div>
      )}
      {view === 'GIVE' && rows.length > 1 && <div className="mb-2"><Button variant="secondary" className="!py-1 text-xs" onClick={() => giveAll(rows)}>Tout donner{cls ? ` en ${cls}` : ''} ({rows.length}, au prochain créneau libre)</Button></div>}
      {err.length > 0 && <ul className="mb-2 rounded-md bg-red-50 p-2 text-xs text-red-800">{err.map((e) => <li key={e}>· {e}</li>)}</ul>}
      <ul className="divide-y divide-slate-100 text-sm">
        {view === 'GIVE' ? rows.slice(0, limit).map((g) => (
          <li key={g.key} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1 basis-56">{onOpen ? <button type="button" onClick={() => onOpen(g.student)} className="font-medium text-navy-900 hover:underline">{sn(g.student)}</button> : <span className="font-medium text-slate-900">{sn(g.student)}</span>} <span className="text-slate-500">· {classOf(g.student) ?? ''}</span><span className="block text-xs text-slate-600">{g.reason}</span></span>
            {giving?.key === g.key ? (<>
              {g.choices.length > 1 && <select value={giving.hours} onChange={(e) => setGiving({ ...giving, hours: Number(e.target.value) })} aria-label="Durée" className={inputCls}>{g.choices.map((h) => <option key={h} value={h}>{h} h</option>)}</select>}
              <input type="datetime-local" value={giving.when} onChange={(e) => setGiving({ ...giving, when: e.target.value })} aria-label="Date de la colle" className={inputCls} />
              <Button className="!py-1 text-xs" onClick={() => give(g)}>Donner</Button>
              <Button variant="secondary" className="!py-1 text-xs" onClick={() => { setGiving(null); setErr([]); }}>Annuler</Button>
            </>) : done?.key === g.key ? (<>
              <label className="flex items-center gap-1 text-[11px] text-slate-500">Faite le
                <input type="date" value={done.day} max={TODAY_} onChange={(e) => doneDay(e.target.value)} aria-label="Jour de la colle (mercredi ou samedi)" className={`${inputCls} !py-1 text-xs`} /></label>
              <select value={done.hour} onChange={(e) => setDone({ ...done, hour: Number(e.target.value) })} aria-label="Heure de début" disabled={!done.day} className={`${inputCls} !py-1 text-xs`}>
                {!done.day && <option value="">à … h</option>}
                {colleStartHours(done.day, done.hours).map((h) => <option key={h} value={h}>à {h} h</option>)}
              </select>
              <select value={done.hours} onChange={(e) => { const hours = Number(e.target.value); const hs = colleStartHours(done.day, hours); setDone({ ...done, hours, hour: !done.day || hs.includes(Number(done.hour)) ? done.hour : hs[hs.length - 1] }); }} aria-label="Durée" className={`${inputCls} !py-1 text-xs`}>
                {[...new Set([1, 2, ...g.choices])].sort().map((h) => <option key={h} value={h}>{h} h</option>)}
              </select>
              <Button className="!py-1 text-xs" onClick={() => doneBefore(g)}>Enregistrer</Button>
              <Button variant="secondary" className="!py-1 text-xs" onClick={() => setDone(null)}>Annuler</Button>
            </>) : (<>
              <Button variant="secondary" className="!py-1 text-xs" onClick={() => { setGiving({ key: g.key, hours: g.hours, when: nextColleSlot(g.student, data.colles, g.hours, TODAY_) ?? '' }); setErr([]); }}>Donner la colle</Button>
              <button type="button" onClick={() => { setDone({ key: g.key, day: '', hour: '', hours: g.hours }); setGiving(null); }} className="text-xs text-slate-600 underline decoration-dotted">Déjà faite</button>
            </>)}
          </li>
        )) : rows.slice(0, limit).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1 basis-56"><span className="font-medium text-slate-900">{sn(c.student)}</span> <span className="text-slate-500">· {classOf(c.student) ?? ''}</span>
              <span className="block text-xs text-slate-600">{c.kind === 'TIG' ? 'TIG' : `Colle de ${c.hours} h`}{c.when ? ` · ${c.when.slice(0, 10).split('-').reverse().join('/')} ${c.when.slice(11, 16).replace(':', 'h')}` : ''} · {c.reason}{c.note ? ` · ${c.note}` : ''} · donnée par {c.by}{c.statusAt && c.status !== 'A_FAIRE' ? ` · statut noté le ${c.statusAt.split('-').reverse().join('/')}` : ''}</span></span>
            <label className="flex items-center gap-1 text-[11px] text-slate-500">{c.when ? 'Date' : 'Date ?'}
              <input type="date" value={c.when ? c.when.slice(0, 10) : ''} onChange={(e) => setWhen(c, e.target.value)} aria-label={`Date de la colle — ${sn(c.student)} (mercredi ou samedi)`} title="Mercredi après-midi, ou samedi matin" className={`${inputCls} !py-1 text-xs ${c.when ? '' : 'ring-1 ring-amber-300'}`} /></label>
            <select value={c.status} onChange={(e) => setStatus(c.id, e.target.value)} aria-label={`Statut — ${sn(c.student)}`} className={`${inputCls} !py-1 text-xs ${c.status === 'FAITE' ? 'text-emerald-700' : c.status === 'NON_FAITE' ? 'text-red-700' : 'text-amber-800'}`}>
              {Object.entries(COLLE_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            {c.kind !== 'TIG' && c.status !== 'NON_FAITE' && <button type="button" onClick={() => lateAtColle(c)} aria-pressed={Boolean(c.late)} className={`rounded-full px-2 py-0.5 text-xs ${c.late ? 'bg-amber-100 font-semibold text-amber-900' : 'text-slate-600 underline decoration-dotted'}`}>{c.late ? 'Arrivé(e) en retard ✓' : 'Arrivé(e) en retard'}</button>}
            {c.cause && <button type="button" onClick={() => undo(c)} className="text-xs text-slate-600 underline decoration-dotted">Remettre à donner</button>}
          </li>
        ))}
        {!rows.length && <li className="py-3 text-sm text-slate-600">{view === 'GIVE' ? 'Aucune colle à donner.' : 'Aucune colle enregistrée.'}</li>}
      </ul>
      {rows.length > limit && <button type="button" onClick={() => setLimit(limit + 30)} className="mt-2 text-xs font-medium text-navy-700 underline">Afficher 30 de plus ({rows.length - limit} restantes)</button>}
    </Card>
  );
}
