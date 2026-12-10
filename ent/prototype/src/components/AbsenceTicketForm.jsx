import React, { useMemo, useState } from 'react';
import { Button, Card } from './ui.jsx';
import { loadProfiles } from '../profilesStore.js';
import { loadTimetable } from '../timetableStore.js';
import { coursesAt } from '../rules/studentLife.js';
import { ticketHalves, ticketRow, ticketErrors, VERDICTS, LATE_ABS_MIN } from '../rules/absenceTicket.js';
import { JUSTIFY_REASONS } from '../rules/attendance.js';
import { today } from '../clock.js';

// Saisie d'un billet du carnet de vie scolaire (bureau : secrétariat, CPE, Direction) ou d'un retard constaté.
const inp = 'mt-1 block w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm';
const nowHm = () => new Date().toTimeString().slice(0, 5);
const plus1 = (h) => { const [a, b] = h.split(':').map(Number); const m = a * 60 + b + 1; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export default function AbsenceTicketForm({ kind, by, onSave, onCancel }) {
  const caught = kind === 'CONSTAT';
  const profiles = useMemo(() => loadProfiles(), []);
  const names = useMemo(() => profiles.map((p) => ({ name: `${p.lastName} ${p.firstName}`.trim(), cls: p.cls })).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [profiles]);
  const [who, setWho] = useState('');
  const [t, setT] = useState(() => ({ kind: kind === 'ABSENCE' ? 'ABSENCE' : 'RETARD', caught, ticket: '', from: today(), fromH: '', to: '', toH: '', reason: '', certificate: false, returnAt: '',
    halves: '', date: today(), enterH: caught ? nowHm() : '', minutes: '', course: '', sentTo: 'CLASSE', verdict: caught ? 'ABUSIVE' : '' }));
  const set = (p) => setT((x) => ({ ...x, ...p }));
  const pick = names.find((n) => `${n.name} — ${n.cls}` === who || n.name === who);
  const timetable = useMemo(() => loadTimetable() ?? [], []);
  const course = pick && t.enterH ? coursesAt(timetable, pick.cls, t.date, { hours: [[t.enterH, plus1(t.enterH)]] })[0] ?? '' : '';
  const auto = ticketHalves(t);
  // absence sur un seul jour : cours manqués d'après l'emploi du temps de la classe
  const oneDay = !t.to || t.to === t.from;
  const missed = t.kind === 'ABSENCE' && pick && t.from && oneDay ? coursesAt(timetable, pick.cls, t.from, { hours: [[t.fromH || '00:00', t.toH || '23:59']] }) : [];
  const form = { ...t, student: pick?.name ?? '', course: t.course || course, courses: missed };
  const errs = ticketErrors(form);
  const save = () => { if (!errs.length) onSave(ticketRow(form, { by, at: new Date().toISOString() })); };
  const title = t.kind === 'ABSENCE' ? 'Billet d\'absence' : caught ? 'Retard constaté (sans carnet)' : 'Billet de retard';
  return (
    <Card title={title} subtitle={caught ? 'Élève vu en retard, qui entre en classe sans passer au bureau.' : 'Partie droite du billet (remplie par l\'élève ou ses responsables), gardée par l\'école.'} className="mb-4 border border-navy-200" fold={false}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-slate-600 sm:col-span-2">Élève
          <input list="ticket-eleves" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Tapez le nom…" className={`${inp} ${pick ? '' : 'border-amber-400'}`} />
          <datalist id="ticket-eleves">{names.map((n) => <option key={n.name} value={`${n.name} — ${n.cls}`} />)}</datalist>
        </label>
        {!caught && <label className="text-xs text-slate-600">N° du billet<input value={t.ticket} onChange={(e) => set({ ticket: e.target.value })} className={inp} /></label>}
      </div>
      {t.kind === 'ABSENCE' ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <label className="text-xs text-slate-600">Absent(e) du<input type="date" value={t.from} onChange={(e) => set({ from: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">à (heure)<input type="time" value={t.fromH} onChange={(e) => set({ fromH: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">au<input type="date" value={t.to} onChange={(e) => set({ to: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">à (heure)<input type="time" value={t.toH} onChange={(e) => set({ toH: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">Retour le<input type="datetime-local" value={t.returnAt} onChange={(e) => set({ returnAt: e.target.value })} className={inp} /></label>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700"><input type="checkbox" checked={t.certificate} onChange={(e) => set({ certificate: e.target.checked })} />Certificat médical</label>
          {missed.length > 0 && <p className="text-xs text-slate-600 sm:col-span-4">Cours manqués (emploi du temps) : {missed.join(', ')}</p>}
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <label className="text-xs text-slate-600">Retard le<input type="date" value={t.date} onChange={(e) => set({ date: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">Entrée à<input type="time" value={t.enterH} onChange={(e) => set({ enterH: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">Durée du retard (min)<input type="number" min={0} value={t.minutes} onChange={(e) => set({ minutes: e.target.value })} className={inp} /></label>
          <label className="text-xs text-slate-600">Cours<input value={t.course || course} onChange={(e) => set({ course: e.target.value })} placeholder={pick ? 'selon l\'emploi du temps' : ''} className={inp} /></label>
          {!caught && <div className="flex items-end gap-3 pb-2 text-sm text-slate-700 sm:col-span-2">
            {[['CLASSE', 'Admis(e) en classe'], ['ETUDE', 'Envoyé(e) en étude']].map(([v, l]) => <label key={v} className="flex items-center gap-1.5"><input type="radio" checked={t.sentTo === v} onChange={() => set({ sentTo: v })} />{l}</label>)}
          </div>}
        </div>
      )}
      {!caught && (
        <label className="mt-3 block text-xs text-slate-600 sm:max-w-md">Motif
          <select value={JUSTIFY_REASONS.includes(t.reason) || !t.reason ? t.reason : 'Autre'} onChange={(e) => set({ reason: e.target.value })} className={inp}>
            <option value="">—</option>{JUSTIFY_REASONS.map((r) => <option key={r}>{r}</option>)}
          </select>
          {(t.reason === 'Autre' || (t.reason && !JUSTIFY_REASONS.includes(t.reason))) && <input value={t.reason === 'Autre' ? '' : t.reason} onChange={(e) => set({ reason: e.target.value || 'Autre' })} placeholder="Motif écrit sur le billet" className={inp} />}
        </label>
      )}
      <div className="mt-3 rounded-lg bg-slate-50 p-3">
        <p className="text-xs font-semibold text-slate-700">Réservé au CPE</p>
        <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-700">
          {t.kind === 'ABSENCE'
            ? <label className="flex items-center gap-1.5"><input type="number" min={0} value={t.halves === '' ? auto : t.halves} onChange={(e) => set({ halves: e.target.value })} className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-sm" />demi-journée(s)</label>
            : <span className={Number(t.minutes) > LATE_ABS_MIN ? 'font-medium text-amber-800' : 'text-slate-500'}>{Number(t.minutes) > LATE_ABS_MIN ? `Plus de ${LATE_ABS_MIN} min : compté comme une absence` : `Jusqu'à ${LATE_ABS_MIN} min : compté comme retard`}</span>}
          {VERDICTS.map(([v, l]) => <label key={v} className="flex items-center gap-1.5"><input type="radio" checked={t.verdict === v} onChange={() => set({ verdict: v })} />{l}</label>)}
        </div>
        <p className="mt-1 text-xs text-slate-500">Valable ou réserves : justifiée. Abusive, ou pas encore décidé : non justifiée (décision possible plus tard).</p>
      </div>
      {errs.length > 0 && who && <p className="mt-2 text-xs text-amber-800">{errs.join(' ')}</p>}
      <div className="mt-3 flex gap-2"><Button disabled={errs.length > 0} onClick={save}>Enregistrer</Button><Button variant="secondary" onClick={onCancel}>Annuler</Button></div>
    </Card>
  );
}
