import React, { useMemo, useState } from 'react';
import { Badge, Button, Card } from './ui.jsx';
import { CLASSES, classOf, MEASURES_LOG } from '../data/schoollife.js';
import { loadAttendance } from '../attendanceStore.js';
import { releveLife } from '../rules/studentLife.js';
import { RELEVE_KEY } from '../rules/absenceCarry.js';
import { readStored } from '../persist.js';
import { loadTimetable } from '../timetableStore.js';
import { loadObjects } from '../objectsStore.js';
import { loadVisits } from '../careStore.js';
import { loadPassport } from './PassportTab.jsx';
import { loadJournal, logActivity, ACTOR } from '../activityStore.js';
import { NOUVEAU } from '../essai.js';
import { justificationState } from '../rules/attendance.js';
import { MEASURES, objectOf } from '../rules/discipline.js';
import { formatDateFr } from '../rules/calendar.js';
import { findStudents } from '../rules/search.js';
import { takeIntent } from '../navIntent.js';
import { nowIso } from '../clock.js';
import { studentLabel as sn } from '../studentNames.js';

// Fil de l'élève : une seule chronologie partagée par l'équipe (absences, retards, punitions et sanctions,
// objets confisqués, colles, passages à l'infirmerie, actions notées dans le journal).
// Chacun ne voit que ce que son rôle permet : les soins (santé) et le journal interne ne sont pas montrés
// aux enseignants. Évite le « je ne savais pas » entre la vie scolaire, les professeurs et la Direction.

const NOW = nowIso('11:00');
const MEASURE = Object.fromEntries(MEASURES.map((m) => [m.id, m]));
const KIND = { ABSENCE: ['red', 'Absence'], RETARD: ['amber', 'Retard'], MESURE: ['violet', 'Punition / sanction'], OBJET: ['slate', 'Objet'], COLLE: ['amber', 'Colle'], SOIN: ['green', 'Soins'], JOURNAL: ['navy', 'Journal'], ENCOURAGEMENT: ['green', 'Encouragement'] };
const fmt = (at) => (!at || at.startsWith('0000') ? 'date non notée' : `${formatDateFr(at.slice(0, 10)).replace(/ \d{4}$/, '')}${at.length > 10 ? ` · ${at.slice(11, 16).replace(':', 'h')}` : ''}`);

/** Événements d'un élève, du plus récent au plus ancien ; health=false retire les soins et le journal. */
export function studentEvents(name, { health = true } = {}) {
  const st = { JUSTIFIEE: 'justifiée', EN_ATTENTE: 'justification envoyée par la famille', A_JUSTIFIER: 'à justifier', NON_JUSTIFIEE: 'non justifiée' };
  const list = [
    ...loadAttendance().filter((a) => a.student === name).map((a) => ({ id: a.id, at: a.date, kind: a.kind, text: `${a.slot} · ${st[justificationState(a, NOW).status]}${a.reason ? ` (${a.reason})` : ''}`, by: a.by })),
    ...releveLife(name, { releve: readStored(RELEVE_KEY)?.students ?? {}, timetable: loadTimetable() ?? [] }).map((a, i) => ({ id: `rel-${i}`, at: a.date || '0000-00-00', kind: a.late ? 'RETARD' : 'ABSENCE', text: `${a.slot ? `${a.slot} · ` : ''}${a.justified ? 'justifié' : 'non justifié'}${a.late ? '' : 'e'} (relevé du 1er trimestre)`, by: '' })),
    ...MEASURES_LOG.filter((m) => m.student === name).map((m) => ({ id: m.id, at: m.date, kind: 'MESURE', text: `${MEASURE[m.measure].label} — ${m.reason}`, by: m.author })),
    ...loadObjects().filter((p) => p.student === name).map((p) => ({ id: p.id, at: p.at, kind: 'OBJET', text: p.action === 'AVERTISSEMENT' ? `Avertissement : ${objectOf(p).toLowerCase()}` : `${objectOf(p)} confisqué — ${p.reason}${p.returned ? ' (rendu)' : ''}`, by: p.confiscatedBy })),
    ...loadPassport().colles.filter((c) => c.student === name).map((c) => ({ id: c.id, at: c.when ?? c.date, kind: 'COLLE', text: `${c.kind === 'TIG' ? 'TIG' : `Colle de ${c.hours} h`} — ${c.reason}`, by: c.by })),
    ...(health ? loadVisits().filter((v) => v.student === name).map((v) => ({ id: v.id, at: v.at, kind: 'SOIN', text: `${v.reason}${v.paracetamol ? ' · paracétamol donné' : ''}`, by: v.by })) : []),
    ...loadJournal().filter((j) => j.student === name && j.kind === 'ENCOURAGEMENT').map((j) => ({ id: j.id, at: j.at, kind: 'ENCOURAGEMENT', text: j.text, by: j.who })),
    ...(health ? loadJournal().filter((j) => j.student === name && ['PARENTS', 'SORTIE', 'OUBLI'].includes(j.kind)).map((j) => ({ id: j.id, at: j.at, kind: 'JOURNAL', text: j.text, by: j.who })) : []),
  ];
  return list.sort((a, b) => b.at.localeCompare(a.at));
}

export default function StudentTimeline({ role, student: fixed, embedded = false }) {
  const health = role !== 'ENSEIGNANT';
  // ouvert depuis la recherche ou le journal : sur l'élève ; sinon sur la recherche (aucun élève choisi)
  const first = fixed ?? takeIntent('student-file')?.student;
  const [picked, setStudent] = useState(first ?? null);
  const student = fixed ?? picked;
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('ALL');
  const matches = useMemo(() => findStudents(query), [query]);
  const [, setTick] = useState(0);
  const all = student ? studentEvents(student, { health }) : [];
  const events = all.filter((e) => kind === 'ALL' || e.kind === kind);
  const kinds = Object.keys(KIND).filter((k) => (health || !['SOIN', 'JOURNAL'].includes(k)) && (NOUVEAU || k !== 'ENCOURAGEMENT'));
  const count = (k) => all.filter((e) => e.kind === k).length;
  // élève précédent / suivant dans sa classe
  const mates = student ? (CLASSES[classOf(student)] ?? []) : [];
  const at = mates.indexOf(student);
  // encouragement (site d'essai) : une ligne du journal, visible par toute l'équipe
  const [praise, setPraise] = useState(null);
  const savePraise = () => { logActivity({ who: ACTOR[role] ?? role, role, kind: 'ENCOURAGEMENT', text: praise.trim(), student }); setPraise(null); setTick((n) => n + 1); };
  return (
    <div className="space-y-5">
      {!embedded && <div>
        <p className="text-sm font-semibold text-navy-500">Partagé par l'équipe · selon les droits de chacun</p>
        <h1 className="text-2xl font-semibold text-navy-900">Fil de l'élève</h1>
      </div>}
      <Card>
        {!fixed && <div className="flex flex-col gap-2">
          {student && <div className="flex flex-wrap items-center gap-2">
            <p className="text-base"><strong className="text-navy-900">{sn(student)}</strong> · {classOf(student)}</p>
            {NOUVEAU && at >= 0 && <span className="ml-auto flex items-center gap-1">
              <Button variant="secondary" className="!px-3 !py-1" aria-label="Élève précédent" disabled={at <= 0} onClick={() => setStudent(mates[at - 1])}>‹</Button>
              <span className="text-xs tabular-nums text-slate-500">{at + 1} / {mates.length}</span>
              <Button variant="secondary" className="!px-3 !py-1" aria-label="Élève suivant" disabled={at >= mates.length - 1} onClick={() => setStudent(mates[at + 1])}>›</Button>
            </span>}
          </div>}
          <label className="relative w-full text-xs text-slate-600">Rechercher un élève (nom, prénom ou classe)
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ex. Fitia, 1re STMG" className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
            {matches.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
                {matches.map((m) => <li key={m.name}><button type="button" onClick={() => { setStudent(m.name); setQuery(''); }} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"><span>{m.name}</span><span className="text-xs text-slate-600">{m.cls}</span></button></li>)}
              </ul>
            )}
          </label>
        </div>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {['ALL', ...kinds].map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${kind === k ? 'bg-navy-500 text-white ring-navy-500' : 'bg-white text-slate-700 ring-slate-300'}`}>{k === 'ALL' ? `Tout${NOUVEAU && student ? ` (${all.length})` : ''}` : `${KIND[k][1]}${NOUVEAU && student ? ` (${count(k)})` : ''}`}</button>
          ))}
        </div>
      </Card>
      {NOUVEAU && student && (praise === null
        ? <Button variant="secondary" onClick={() => setPraise('')}>＋ Encouragement</Button>
        : <Card title="Encouragement" subtitle="Un progrès, un effort, une bonne attitude : visible par l'équipe dans le fil de l'élève.">
          <textarea rows={2} value={praise} onChange={(e) => setPraise(e.target.value)} placeholder="ex. Très bonne participation à l'oral cette semaine" className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          <div className="mt-2 flex gap-2"><Button disabled={!praise.trim()} onClick={savePraise}>Enregistrer</Button><Button variant="ghost" onClick={() => setPraise(null)}>Annuler</Button></div>
        </Card>)}
      {!student ? <Card><p className="text-sm text-slate-600">Cherchez un élève par son nom, son prénom ou sa classe.</p></Card> : (
      <Card title={`${events.length} événement${events.length > 1 ? 's' : ''}`} subtitle={health ? undefined : 'Les passages aux soins et le journal interne ne sont pas montrés aux enseignants.'}>
        {events.length === 0 ? <p className="text-sm text-slate-600">Rien à signaler pour cet élève ✓</p> : (
          <ol className="relative space-y-3 border-l border-slate-200 pl-4">
            {events.map((e) => (
              <li key={`${e.kind}-${e.id}`} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-navy-500 ring-2 ring-white" />
                <p className="text-xs text-slate-600">{fmt(e.at)}{e.by ? ` · ${e.by}` : ''}</p>
                <p className="text-sm text-slate-900"><Badge tone={KIND[e.kind][0]} className="mr-1.5">{KIND[e.kind][1]}</Badge>{e.text}</p>
              </li>
            ))}
          </ol>
        )}
      </Card>
      )}
    </div>
  );
}
