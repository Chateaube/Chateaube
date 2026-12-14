import React, { useMemo, useState } from 'react';
import { Button, Card } from './ui.jsx';
import { loadProfiles } from '../profilesStore.js';
import { loadTimetable } from '../timetableStore.js';
import { coursesAt, slotAt, lateMinutesAt } from '../rules/studentLife.js';
import { ticketHalves, ticketRow, ticketErrors, LATE_ABS_MIN } from '../rules/absenceTicket.js';
import { today } from '../clock.js';

// Saisie rapide d'une absence ou d'un retard au bureau (secrétariat, CPE, Direction), ou d'un retard constaté.
// Le minimum : l'élève, le jour (aujourd'hui par défaut), la durée en un clic ; le cours et les minutes de retard
// viennent de l'emploi du temps. Le reste (n° du billet, heures précises, retour) est facultatif.
const inp = 'mt-1 block w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm';
const nowHm = () => new Date().toTimeString().slice(0, 5);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const REASONS = ['Maladie', 'Rendez-vous médical', 'Famille', 'Transport', 'Autre'];
// billet saisi = justifié (sauf « Non justifiée » choisi) ; constat = non justifié
const DECISIONS = [['VALABLE', 'Justifiée'], ['RESERVES', 'Justifiée avec réserves'], ['ABUSIVE', 'Non justifiée']];
// durée d'une absence d'un jour : heures servant au calcul des demi-journées
const SPANS = [['DAY', 'Toute la journée', '', ''], ['AM', 'Le matin', '', '12:00'], ['PM', 'L\'après-midi', '12:30', ''], ['DAYS', 'Plusieurs jours', '', '']];

function Chips({ value, options, onChange, tone = 'navy' }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">{options.map(([v, l]) => {
      const on = value === v;
      return <button key={v || 'none'} type="button" aria-pressed={on} onClick={() => onChange(v)}
        className={`rounded-full px-3 py-1 text-sm ring-1 ${on ? (tone === 'navy' ? 'bg-navy-600 text-white ring-navy-600' : 'bg-emerald-600 text-white ring-emerald-600') : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}>{l}</button>;
    })}</div>
  );
}

export default function AbsenceTicketForm({ kind, by, onSave, onCancel }) {
  const caught = kind === 'CONSTAT' || kind === 'CONSTAT_ABS'; // constat : non justifié
  const profiles = useMemo(() => loadProfiles(), []);
  const names = useMemo(() => profiles.map((p) => ({ name: `${p.lastName} ${p.firstName}`.trim(), cls: p.cls })).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [profiles]);
  const timetable = useMemo(() => loadTimetable() ?? [], []);
  const fresh = () => ({ kind: kind === 'ABSENCE' || kind === 'CONSTAT_ABS' ? 'ABSENCE' : 'RETARD', caught, ticket: '', from: today(), span: 'DAY', fromH: '', to: '', toH: '', reason: '', other: '', certificate: false, returnAt: '',
    halves: '', date: today(), enterH: nowHm(), minutes: '', course: '', sentTo: 'CLASSE', verdict: caught ? 'ABUSIVE' : 'VALABLE' });
  const [who, setWho] = useState('');
  const [t, setT] = useState(fresh);
  const [more, setMore] = useState(false);
  const set = (p) => setT((x) => ({ ...x, ...p }));
  const pick = names.find((n) => `${n.name} — ${n.cls}` === who || n.name === who);
  const absence = t.kind === 'ABSENCE';

  // absence : heures déduites du choix « matin / après-midi », sauf heures saisies à la main
  const sp = SPANS.find(([v]) => v === t.span) ?? SPANS[0];
  const hours = { fromH: t.fromH || sp[2], toH: t.toH || sp[3], to: t.span === 'DAYS' ? t.to : '' };
  const auto = ticketHalves({ from: t.from, ...hours });
  const missed = absence && pick && t.from && !hours.to ? coursesAt(timetable, pick.cls, t.from, { hours: [[hours.fromH || '00:00', hours.toH || '23:59']] }) : [];
  // retard : cours et minutes d'après l'emploi du temps
  const slot = !absence && pick ? slotAt(timetable, pick.cls, t.date, t.enterH) : null;
  const autoMin = !absence && pick ? lateMinutesAt(timetable, pick.cls, t.date, t.enterH) : null;
  const minutes = t.minutes !== '' ? t.minutes : autoMin ?? '';
  const reason = t.reason === 'Autre' ? (t.other.trim() || 'Autre') : t.reason;
  const spanLabel = !t.fromH && !t.toH && (t.span === 'AM' || t.span === 'PM') ? (t.span === 'AM' ? 'Matin' : 'Après-midi') : '';
  const form = { ...t, ...hours, spanLabel, reason, minutes, student: pick?.name ?? '', course: t.course || slot?.subject || '', courses: missed };
  const errs = ticketErrors(form);
  const save = (again) => {
    if (errs.length) return;
    onSave(ticketRow(form, { by, at: new Date().toISOString() }), again);
    if (again) { setWho(''); setT(fresh()); }
  };
  const title = absence ? (caught ? 'Absence constatée (cahier de textes, sans billet)' : 'Absence') : caught ? 'Retard constaté (sans carnet)' : 'Retard';
  const today_ = today();
  return (
    <Card title={title} subtitle="L'essentiel suffit : élève, jour, durée. Le cours vient de l'emploi du temps." className="mb-4 border border-navy-200" fold={false}>
      <label className="block text-xs text-slate-600">Élève
        <input list="ticket-eleves" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Tapez quelques lettres du nom…" autoFocus className={`${inp} ${pick || !who ? '' : 'border-amber-400'}`} />
        <datalist id="ticket-eleves">{names.map((n) => <option key={n.name} value={`${n.name} — ${n.cls}`} />)}</datalist>
      </label>

      {absence ? (
        <div className="mt-3 space-y-3">
          <div className="text-xs text-slate-600">Jour
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Chips value={t.from === today_ ? 'T' : t.from === addDays(today_, -1) ? 'Y' : 'X'} options={[['T', 'Aujourd\'hui'], ['Y', 'Hier']]} onChange={(v) => set({ from: v === 'T' ? today_ : addDays(today_, -1) })} />
              <input type="date" value={t.from} max={t.span === 'DAYS' ? undefined : today_} onChange={(e) => set({ from: e.target.value })} className="mt-1 rounded-lg border border-slate-300 px-2 py-1 text-sm" />
            </div>
          </div>
          <div className="text-xs text-slate-600">Durée
            <Chips value={t.span} options={SPANS.map(([v, l]) => [v, l])} onChange={(v) => set({ span: v, fromH: '', toH: '' })} />
            {t.span === 'DAYS' && <label className="mt-2 block max-w-xs">jusqu'au (inclus)<input type="date" value={t.to} min={t.from} onChange={(e) => set({ to: e.target.value })} className={inp} /></label>}
          </div>
          <p className="text-xs text-slate-600">{auto} demi-journée{auto > 1 ? 's' : ''}{missed.length > 0 ? ` · cours manqués : ${missed.join(', ')}` : ''}</p>
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-slate-600">Arrivé(e) à<input type="time" value={t.enterH} onChange={(e) => set({ enterH: e.target.value, minutes: '' })} className={inp} /></label>
          <label className="text-xs text-slate-600">Le<input type="date" value={t.date} max={today_} onChange={(e) => set({ date: e.target.value, minutes: '' })} className={inp} /></label>
          <label className="text-xs text-slate-600">Retard (min)<input type="number" min={0} value={minutes} onChange={(e) => set({ minutes: e.target.value })} placeholder="d'après l'emploi du temps" className={inp} /></label>
          <p className="text-xs text-slate-600 sm:col-span-3">
            {slot ? <>Cours : <strong>{slot.subject}</strong> ({slot.start.replace(':', 'h')}–{slot.end.replace(':', 'h')})</> : pick ? 'Aucun cours trouvé à cette heure dans l\'emploi du temps.' : ''}
            {Number(minutes) > LATE_ABS_MIN && <span className="ml-2 font-medium text-amber-800">Plus de {LATE_ABS_MIN} min : compté comme une absence.</span>}
          </p>
          {!caught && <div className="text-xs text-slate-600 sm:col-span-3">Ensuite<Chips value={t.sentTo} options={[['CLASSE', 'Admis(e) en classe'], ['ETUDE', 'Envoyé(e) en étude']]} onChange={(v) => set({ sentTo: v })} /></div>}
        </div>
      )}

      {!caught && (
        <div className="mt-3 text-xs text-slate-600">Motif
          <Chips value={t.reason} options={[['', 'Aucun'], ...REASONS.map((r) => [r, r])]} onChange={(v) => set({ reason: v })} />
          {t.reason === 'Autre' && <input value={t.other} onChange={(e) => set({ other: e.target.value })} placeholder="Motif en quelques mots" className={`${inp} max-w-md`} />}
          {absence && <label className="mt-2 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={t.certificate} onChange={(e) => set({ certificate: e.target.checked })} />Certificat médical fourni</label>}
        </div>
      )}

      {caught ? <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">Constat sans billet : compté <b>non justifié</b>.</p> : (
        <div className="mt-3 text-xs text-slate-600">Décision <span className="text-slate-500">(billet saisi : justifié, sauf « Non » sur le billet)</span>
          <Chips value={t.verdict} options={DECISIONS} onChange={(v) => set({ verdict: v })} tone="green" />
        </div>
      )}

      <button type="button" onClick={() => setMore(!more)} className="mt-3 text-xs font-medium text-navy-600 underline">{more ? 'Moins de détails' : 'Plus de détails (n° du billet, heures précises, retour)'}</button>
      {more && (
        <div className="mt-2 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-4">
          {!caught && <label className="text-xs text-slate-600">N° du billet<input value={t.ticket} onChange={(e) => set({ ticket: e.target.value })} className={inp} /></label>}
          {absence && <>
            <label className="text-xs text-slate-600">De (heure)<input type="time" value={t.fromH} onChange={(e) => set({ fromH: e.target.value })} className={inp} /></label>
            <label className="text-xs text-slate-600">À (heure)<input type="time" value={t.toH} onChange={(e) => set({ toH: e.target.value })} className={inp} /></label>
            <label className="text-xs text-slate-600">Demi-journées<input type="number" min={0} value={t.halves === '' ? auto : t.halves} onChange={(e) => set({ halves: e.target.value })} className={inp} /></label>
            <label className="text-xs text-slate-600 sm:col-span-2">Retour le<input type="datetime-local" value={t.returnAt} onChange={(e) => set({ returnAt: e.target.value })} className={inp} /></label>
          </>}
          {!absence && <label className="text-xs text-slate-600 sm:col-span-2">Cours (si différent)<input value={t.course} onChange={(e) => set({ course: e.target.value })} placeholder={slot?.subject ?? ''} className={inp} /></label>}
        </div>
      )}

      {errs.length > 0 && who && <p className="mt-2 text-xs text-amber-800">{errs.join(' ')}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={errs.length > 0} onClick={() => save(false)}>Enregistrer</Button>
        <Button variant="secondary" disabled={errs.length > 0} onClick={() => save(true)}>Enregistrer et en saisir un autre</Button>
        <Button variant="secondary" onClick={onCancel}>Fermer</Button>
      </div>
    </Card>
  );
}
