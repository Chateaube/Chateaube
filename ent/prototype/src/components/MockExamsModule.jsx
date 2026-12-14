import React, { useEffect, useState } from 'react';
import { siteName, activeSite } from '../site.js';
import { Badge, Button, Card, Stat } from './ui.jsx';
import { CLASSES } from '../data/schoollife.js';
import { termGrades } from '../termGrades.js';
import { myServices } from '../gradebookStore.js';
import { specialtiesOf } from '../data/mockExams.js';
import { loadMockExams, saveMockExams } from '../mockExamStore.js';
import { EXAMS, examsForClass, bacKindOf, isBac, examResult, partMark, keptSubs, bacProjection, mention, decision, validMark, suggestedCoef, fullBacTranscript, importOfficial, officialHeaders, SITUATIONS, situationOf, blancPartsFor, firstInTle } from '../rules/mockExam.js';
import { formatDateFr } from '../rules/calendar.js';
import { classMarksFor, bacSummary } from '../rules/mockExam.js';
import { ONLINE, supabase } from '../online/client.js';
import { fetchDocs } from '../online/docs.js';
import { fetchRoster } from '../online/roster.js';
import { buildClassBulletins } from '../rules/onlineBulletins.js';
import { sameStudent } from '../rules/studentNotes.js';
import { askConfirm } from './Dialogs.jsx';
import { printOnly } from '../print.js';
import { buildXlsx } from '../xlsx.js';
import { readXlsx, sheetRows } from '../xlsxRead.js';
import { saveFile } from '../download.js';
import { brand } from '../siteBrand.js';
import { studentLabel as sn } from '../studentNames.js';

// Examens blancs (candidats libres : pas de contrôle continu) : saisie des notes par épreuve — chaque
// professeur saisit son épreuve —, relevés de notes « comme à l'examen » (3e, 1re, Terminale) et projection
// au bac des Terminales à partir de leurs vraies notes de 1re. Un professeur peut compter son épreuve dans
// son carnet de notes, avec un coefficient plus fort que ses autres évaluations.

const inputCls = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const YEAR = '2026-2027';
const f2 = (v) => (v == null || v === '' ? '' : v === 'ABS' ? 'Abs.' : Number(v).toFixed(2).replace('.', ','));
const parseMark = (t) => {
  const s = String(t).trim().replace(',', '.');
  if (!s) return '';
  if (/^abs/i.test(s)) return 'ABS';
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
};
const examClasses = () => Object.keys(CLASSES).filter((c) => examsForClass(c).length);
const partLabel = (p, kind, student) => {
  if (kind !== 'BAC_G' || !p.id.startsWith('SPE')) return p.label;
  const spe = specialtiesOf(student)[p.id === 'SPE1' ? 0 : 1];
  return spe ? `Spécialité — ${spe}` : p.label;
};
// Démonstration : l'enseignante connectée (Mme Ranaivo) et ses matières / classes
// matières et classes du professeur connecté (en ligne : celles envoyées par la Direction)
const foldS = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const mySubjects = () => [...new Set(myServices().map((x) => foldS(x.subject)))];
const myClasses = () => [...new Set(myServices().map((x) => x.cls))];
const canEnter = (role, p) => role !== 'ENSEIGNANT' || mySubjects().includes(foldS(p.subject));
// intitulés longs abrégés dans les grilles (le nom complet au survol)
const abbr = (l) => (l.length <= 22 ? l : `${l.split(/ — |, | \(/)[0].slice(0, 20)}…`);
const cells = (p) => (p.subs ? p.subs.map((x) => ({ id: x.id, label: x.label, part: p })) : [{ id: p.id, label: p.label, part: p }]);

function Transcript({ session, student, extra, official, situation = 'NORMAL' }) {
  const exam = EXAMS[session.kind];
  const marks = session.marks[student] ?? {};
  const skip = session.skip ?? [];
  const r = examResult(exam.parts, marks, skip);
  const td = 'border border-black';
  const full = isBac(session.kind) ? fullBacTranscript(session.kind, { official, blanc: marks, skip, situation }) : null;
  return (
    <div className="mx-auto mb-6 w-full max-w-[760px] bg-white p-8 text-[11px] text-black shadow-soft print:mb-0 print:shadow-none" style={{ breakAfter: 'page', fontFamily: 'Poppins, sans-serif' }}>
      <div className="flex items-start justify-between gap-6">
        <img src={brand().logo} alt={`Lycée Chateaubriand ${brand().city}`} className="w-[200px]" />
        <div className="text-right">
          <p className="text-[15px] font-bold uppercase tracking-wide">Relevé de notes</p>
          <p className="font-semibold">{exam.official}</p>
          <p>{session.title} du {formatDateFr(session.date).replace(/^\S+ /, '')} · année scolaire {YEAR}</p>
        </div>
      </div>
      <div className="mt-4 flex justify-between border-y border-black py-1.5 text-[12px]">
        <span>Candidat·e : <strong>{student}</strong>{SITUATIONS[situation]?.short ? ` · ${SITUATIONS[situation].short}` : ''}</span><span>Classe : <strong>{session.cls}</strong></span>
      </div>
      {full ? <FullBacTable full={full} kind={session.kind} student={student} td={td} /> : (<>
      <table data-grid className="mt-5 w-full border-collapse">
        <thead><tr className="font-bold"><th className={`${td} px-2 py-1 text-left`}>ÉPREUVE</th><th className={`w-[11%] ${td}`}>COEF.</th><th className={`w-[13%] ${td}`}>NOTE /20</th><th className={`w-[13%] ${td}`}>POINTS</th></tr></thead>
        <tbody>
          {exam.parts.map((p) => {
            const v = partMark(p, marks);
            const kept = p.subs ? keptSubs(p, marks) : [];
            return (
              <React.Fragment key={p.id}>
                <tr><td className={`${td} px-2 py-1.5`}>{partLabel(p, session.kind, student)}</td><td className={`${td} text-center`}>{p.coef}</td>
                  <td className={`${td} text-center font-semibold ${typeof v === 'number' && v < 10 ? 'text-red-700' : ''}`}>{skip.includes(p.id) ? <span className="text-[9px] font-normal italic">non évaluée</span> : v == null ? '—' : f2(v)}</td>
                  <td className={`${td} text-center`}>{v == null || skip.includes(p.id) ? '' : f2((v === 'ABS' ? 0 : v) * p.coef)}</td></tr>
                {p.subs && p.subs.map((x) => (
                  <tr key={x.id} className="text-[10px]"><td className={`${td} py-1 pl-6`}>{x.label}{kept.includes(x.id) ? ' — retenue' : ''}</td><td className={td} /><td className={`${td} text-center ${kept.includes(x.id) ? '' : 'text-slate-500'}`}>{marks[x.id] == null ? '—' : f2(marks[x.id])}</td><td className={td} /></tr>
                ))}
              </React.Fragment>
            );
          })}
          <tr className="font-bold"><td className={`${td} px-2 py-1.5 text-right`}>TOTAL</td><td className={`${td} text-center`}>{r.totalCoef}</td><td className={td} /><td className={`${td} text-center`}>{f2(r.points)} / {r.totalCoef * 20}</td></tr>
        </tbody>
      </table>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="border border-black p-2"><p className="text-[9px] font-bold">MOYENNE</p><p className="text-[16px] font-bold">{r.average == null ? '—' : f2(r.average)}</p></div>
        <div className="border border-black p-2"><p className="text-[9px] font-bold">MENTION</p><p className="text-[12px] font-semibold">{r.complete ? mention(r.average) || '—' : '—'}</p></div>
        <div className="border border-black p-2"><p className="text-[9px] font-bold">RÉSULTAT INDICATIF</p><p className="text-[12px] font-semibold">{r.complete ? decision(r.average, session.kind) : 'Épreuve(s) manquante(s)'}</p></div>
      </div>
      {!r.complete && <p className="mt-2 text-[10px]">Sans note : {r.missing.join(', ')}.</p>}
      </>)}
      {extra}
      <p className="mt-4 text-[9.5px] italic">Examen blanc organisé par l'établissement dans les conditions de l'examen. Document interne, sans valeur officielle. « Abs. » : absent, compté 0.</p>
      <div className="mt-6 flex justify-end"><p className="w-56 border-t border-black pt-1 text-center text-[10px]">La Cheffe d'établissement</p></div>
    </div>
  );
}

/** Bac blanc de Terminale : relevé complet, notes officielles de 1re + épreuves de Terminale, total sur 100. */
function FullBacTable({ full, kind, student, td }) {
  return (
    <>
      <table data-grid className="mt-5 w-full border-collapse">
        <thead><tr className="font-bold"><th className={`${td} px-2 py-1 text-left`}>ÉPREUVE</th><th className={`w-[11%] ${td}`}>COEF.</th><th className={`w-[13%] ${td}`}>NOTE /20</th><th className={`w-[13%] ${td}`}>POINTS</th></tr></thead>
        {full.sections.map((sec) => (
          <tbody key={sec.title}>
            <tr><td colSpan={4} className={`${td} bg-slate-100 px-2 py-1 font-bold`}>{sec.title}</td></tr>
            {sec.rows.map((p) => (
              <tr key={p.id}><td className={`${td} px-2 py-1.5`}>{partLabel(p, kind, student)}</td><td className={`${td} text-center ${p.dispensed ? 'line-through' : ''}`}>{p.coef}</td>
                <td className={`${td} text-center font-semibold ${typeof p.mark === 'number' && p.mark < 10 ? 'text-red-700' : ''}`}>{p.dispensed ? <span className="text-[9px] font-normal italic">Dispensé(e)</span> : p.mark == null ? '—' : f2(p.mark)}</td>
                <td className={`${td} text-center`}>{p.points == null ? '' : f2(p.points)}</td></tr>
            ))}
            <tr className="font-semibold"><td className={`${td} px-2 py-1 text-right`}>Sous-total</td><td className={`${td} text-center`}>{sec.coef}</td><td className={td} /><td className={`${td} text-center`}>{f2(sec.points)}</td></tr>
          </tbody>
        ))}
        <tbody><tr className="font-bold"><td className={`${td} px-2 py-1.5 text-right`}>TOTAL DU BACCALAURÉAT{full.total !== 100 ? ` (sur ${full.total} coefficients)` : ''}</td><td className={`${td} text-center`}>{full.total}</td><td className={td} /><td className={`${td} text-center`}>{f2(full.points)} / {full.coef * 20}</td></tr></tbody>
      </table>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="border border-black p-2"><p className="text-[9px] font-bold">MOYENNE SUR {full.total} COEF.</p><p className="text-[16px] font-bold">{full.average == null ? '—' : f2(full.average)}</p></div>
        <div className="border border-black p-2"><p className="text-[9px] font-bold">MENTION</p><p className="text-[12px] font-semibold">{full.mention || '—'}</p></div>
        <div className="border border-black p-2"><p className="text-[9px] font-bold">RÉSULTAT INDICATIF</p><p className="text-[12px] font-semibold">{full.complete ? full.decision : 'Relevé incomplet'}</p></div>
      </div>
      {full.note && <p className="mt-2 text-[10px]">{full.note}</p>}
      {full.officialMissing && <p className="mt-2 text-[10px] font-semibold">Notes officielles de 1re non saisies : la moyenne ne porte que sur les épreuves de Terminale.</p>}
      {!full.complete && !full.officialMissing && <p className="mt-2 text-[10px]">Sans note : {full.sections.flatMap((x) => x.missing).join(', ')}.</p>}
    </>
  );
}

function ProjectionBlock({ p }) {
  return (
    <div className="mt-4 border border-black p-3">
      <p className="mb-1 text-[11px] font-bold">Projection au baccalauréat (sur 100 coefficients)</p>
      <p>Notes officielles de 1re : {p.acquiredAverage == null ? 'non saisies' : `${f2(p.acquiredAverage)} de moyenne sur ${p.acquiredCoef} coefficients`}.</p>
      <p>À obtenir en moyenne aux épreuves de Terminale : {[10, 12, 14].map((t) => `${t} → ${p.needed[t] == null ? 'hors d\'atteinte' : f2(p.needed[t])}`).join(' · ')}.</p>
      <p>Au bac blanc : {f2(p.blancAverage)} → moyenne projetée au bac {f2(p.projected)}{p.mention ? ` (${p.mention})` : ''}.</p>
    </div>
  );
}

function EntryTab({ data, setData, role }) {
  const isTeacher = role === 'ENSEIGNANT';
  const sessions = isTeacher ? data.sessions.filter((x) => myClasses().includes(x.cls)) : data.sessions;
  const [id, setId] = useState(sessions[0]?.id);
  const [draft, setDraft] = useState(null);
  const [text, setText] = useState({});
  const s = sessions.find((x) => x.id === id);
  const exam = s && EXAMS[s.kind];
  const students = s ? CLASSES[s.cls] ?? [] : [];
  const update = (next) => { setData(next); saveMockExams(next); };
  const patch = (fn) => update({ ...data, sessions: data.sessions.map((x) => (x.id === s.id ? fn(x) : x)) });
  const setMark = (student, cell, raw) => {
    setText({ ...text, [`${student}|${cell}`]: raw });
    const v = parseMark(raw);
    if (v !== '' && !validMark(v)) return;
    patch((x) => { const m = { ...(x.marks[student] ?? {}) }; if (v === '') delete m[cell]; else m[cell] = v; return { ...x, marks: { ...x.marks, [student]: m } }; });
  };
  const create = () => {
    const n = { id: `x${Date.now()}`, kind: draft.kind, cls: draft.cls, title: draft.title.trim(), date: draft.date, marks: {}, counts: {} };
    update({ ...data, sessions: [...data.sessions, n] }); setId(n.id); setDraft(null);
  };
  const skip = s?.skip ?? [];
  const sit = (st) => situationOf(data.situations, st);
  // élèves qui changent de voie : leurs épreuves de 1re sont notées à ce bac blanc (colonnes « 1re · … »)
  const extra = s && isBac(s.kind) && students.some((st) => sit(st) === 'TOUT_EN_TLE') ? firstInTle(s.kind) : [];
  const gridParts = exam ? [...exam.parts, ...extra] : [];
  const results = students.map((st) => examResult(s ? blancPartsFor(s.kind, sit(st)) : [], s?.marks[st], skip));
  const done = results.filter((r) => r.complete);
  const myParts = exam ? exam.parts.filter((p) => isTeacher && canEnter(role, p)) : [];
  const service = s && myServices().find((x) => x.cls === s.cls && myParts.some((p) => foldS(p.subject) === foldS(x.subject)));
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <select value={id} onChange={(e) => { setId(e.target.value); setText({}); }} aria-label="Examen blanc" className={inputCls}>
            {sessions.map((x) => <option key={x.id} value={x.id}>{x.title} — {x.cls} ({formatDateFr(x.date).replace(/^\S+ /, '')})</option>)}
          </select>
          {!isTeacher && <Button variant="secondary" className="ml-auto" onClick={() => { const cls = examClasses()[0]; setDraft({ cls, kind: examsForClass(cls)[0], title: '', date: '2026-11-16' }); }}>＋ Examen blanc</Button>}
        </div>
        {draft && (
          <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
            <select value={draft.cls} onChange={(e) => setDraft({ ...draft, cls: e.target.value, kind: examsForClass(e.target.value)[0] })} aria-label="Classe" className={inputCls}>{examClasses().map((c) => <option key={c}>{c}</option>)}</select>
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={`ex. ${EXAMS[draft.kind].label} n°2`} className={inputCls} />
            <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} aria-label="Date" className={inputCls} />
            <span className="flex gap-2"><Button disabled={!draft.title.trim()} onClick={create}>Créer</Button><Button variant="secondary" onClick={() => setDraft(null)}>Annuler</Button></span>
            <p className="text-xs text-slate-500 sm:col-span-4">{EXAMS[draft.kind].official} : {EXAMS[draft.kind].parts.map((p) => `${p.label} (coef. ${p.coef})`).join(', ')}.</p>
          </div>
        )}
      </Card>
      {s && (
        <>
          {!isTeacher && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Élèves" value={students.length} />
              <Stat label="Relevés complets" value={done.length} />
              <Stat label="Moyenne de la classe" value={done.length ? f2(done.reduce((t, r) => t + r.average, 0) / done.length) : '—'} />
              <Stat label="Admis (indicatif)" value={done.filter((r) => r.average >= 10).length} tone="green" />
            </div>
          )}
          {!isTeacher && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white/80 p-3 text-sm shadow-soft">
              <span className="text-slate-700">Épreuves non évaluées cette fois (pas encore prêtes) :</span>
              {exam.parts.map((p) => (
                <button key={p.id} type="button" aria-pressed={skip.includes(p.id)} onClick={() => patch((x) => ({ ...x, skip: skip.includes(p.id) ? skip.filter((k) => k !== p.id) : [...skip, p.id] }))}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${skip.includes(p.id) ? 'bg-slate-700 text-white ring-slate-700' : 'bg-white text-slate-700 ring-slate-300'}`}>{abbr(p.label)}</button>
              ))}
              <span className="basis-full text-xs text-slate-600">Une épreuve non évaluée n'est ni « manquante » ni comptée dans la moyenne ; le relevé l'indique.</span>
            </div>
          )}
          {isTeacher && myParts.map((p) => {
            const c = s.counts?.[p.id];
            const proposed = suggestedCoef(termGrades().EVALUATIONS[service?.id] ?? []);
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-navy-50 p-3 text-sm text-navy-900">
                <span className="font-medium">{p.label} : compter cette note dans le bulletin</span>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!c} onChange={(e) => patch((x) => ({ ...x, counts: { ...(x.counts ?? {}), [p.id]: e.target.checked ? { coef: proposed } : undefined } }))} />oui</label>
                {c && <label className="flex items-center gap-1.5">coefficient<input inputMode="numeric" value={c.coef} onChange={(e) => patch((x) => ({ ...x, counts: { ...x.counts, [p.id]: { coef: Number(e.target.value.replace(/\D/g, '')) || 1 } } }))} className="w-12 rounded border border-slate-300 px-1 py-0.5 text-center" /></label>}
                <span className="text-xs text-navy-700">Proposé : {proposed}, au-dessus de vos autres évaluations.</span>
              </div>
            );
          })}
          <Card title={`${s.title} — ${s.cls}`} subtitle={`${exam.official} · notes sur 20, « abs » pour un absent (compté 0)${isTeacher ? ' · vous saisissez votre épreuve' : ''}`}>
            <div className="overflow-x-auto">
              <table data-grid className="w-full min-w-[900px] text-sm">
                <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th className="py-2 pr-2">Élève</th>{gridParts.flatMap(cells).map((c) => <th key={c.id} title={c.part.inFirst ? `Épreuve de 1re passée en Terminale (changement de voie) : ${c.label}` : c.label} className={`px-1 text-center ${skip.includes(c.part.id) ? 'text-slate-400 line-through' : ''}`}>{c.part.inFirst ? `1re · ${abbr(c.label)}` : abbr(c.label)}<span className="block font-normal">{c.part.subs ? '2 meilleures' : `coef. ${c.part.coef}`}</span></th>)}{!isTeacher && <><th className="px-2 text-right">Moyenne</th><th className="px-2">Résultat</th></>}</tr></thead>
                <tbody>{students.map((st, i) => (
                  <tr key={st} className="border-b border-slate-100">
                    <td className="py-1.5 pr-2 font-medium text-slate-900" title={st}>{sn(st)}{s.kind === 'BAC_G' && <span className="block text-[11px] font-normal text-slate-500">{specialtiesOf(st).join(' · ')}</span>}{isBac(s.kind) && SITUATIONS[sit(st)].short && <span className="block text-[11px] font-normal text-amber-800">{SITUATIONS[sit(st)].short}</span>}</td>
                    {gridParts.flatMap(cells).map((c) => {
                      if (c.part.inFirst && sit(st) !== 'TOUT_EN_TLE') return <td key={c.id} className="px-1 text-center text-xs text-slate-300">—</td>;
                      const k = `${st}|${c.id}`; const raw = text[k] ?? f2(s.marks[st]?.[c.id]).replace('Abs.', 'abs');
                      const bad = raw && !validMark(parseMark(raw));
                      if (!canEnter(role, c.part)) return <td key={c.id} className="px-1 text-center text-xs text-slate-400">{raw ? '•' : ''}</td>;
                      return <td key={c.id} className="px-1 text-center"><input value={raw} onChange={(e) => setMark(st, c.id, e.target.value)} aria-label={`${st} — ${c.label}`} className={`w-14 rounded border px-1 py-1 text-center text-sm tabular-nums ${bad ? 'border-red-400 bg-red-50' : 'border-slate-300'}`} /></td>;
                    })}
                    {!isTeacher && <>
                      <td className="px-2 text-right font-semibold tabular-nums">{results[i].average == null ? '—' : f2(results[i].average)}</td>
                      <td className="px-2 text-xs">{results[i].complete ? <Badge tone={results[i].average >= 10 ? 'green' : results[i].average >= 8 && s.kind !== 'DNB' ? 'amber' : 'red'}>{decision(results[i].average, s.kind)}{mention(results[i].average) ? ` · ${mention(results[i].average)}` : ''}</Badge> : <span className="text-slate-400">incomplet</span>}</td>
                    </>}
                  </tr>))}</tbody>
              </table>
            </div>
            {extra.length > 0 && <p className="mt-2 text-xs text-slate-600">Colonnes « 1re · … » : épreuves de 1re passées à ce bac blanc par les élèves qui changent de voie (les autres : « — »).</p>}
            {isTeacher && <p className="mt-2 text-xs text-slate-500">Les autres épreuves sont saisies par leurs professeurs ; « • » : note déjà saisie.</p>}
          </Card>
        </>
      )}
    </div>
  );
}

function TranscriptsTab({ data, setData, role }) {
  const [id, setId] = useState(data.sessions[0]?.id);
  const [who, setWho] = useState('');
  const [withProj, setWithProj] = useState(false); // le relevé complet (1re + Terminale) suffit le plus souvent
  const s = data.sessions.find((x) => x.id === id);
  const students = s ? (who ? [who] : CLASSES[s.cls] ?? []) : [];
  const bac = s && isBac(s.kind);
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <select value={id} onChange={(e) => { setId(e.target.value); setWho(''); }} aria-label="Examen blanc" className={inputCls}>
            {data.sessions.map((x) => <option key={x.id} value={x.id}>{x.title} — {x.cls}</option>)}
          </select>
          <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Élève" className={inputCls}><option value="">Toute la classe</option>{(CLASSES[s?.cls] ?? []).map((n) => <option key={n}>{n}</option>)}</select>
          {bac && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={withProj} onChange={(e) => setWithProj(e.target.checked)} />Ajouter la projection au bac</label>}
          <Button variant="secondary" className="ml-auto" onClick={() => printOnly('.transcripts-print', 'size: A4 portrait; margin: 8mm;')}>Imprimer {students.length > 1 ? `les ${students.length} relevés` : 'le relevé'}</Button>
        </div>
        {/* Sans papier : la Direction publie les relevés, chaque élève et ses parents voient le sien dans l'application */}
        {s && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-sm">
            {s.published ? <span className="text-emerald-800">Relevés visibles par les élèves et leurs parents depuis le {s.published.at.split('-').reverse().join('/')} (Notes de l'application).</span>
              : <span className="text-slate-700">Pas encore visibles par les familles.</span>}
            {role === 'DIRECTION' && (s.published
              ? <Button variant="secondary" className="ml-auto" onClick={() => { const next = { ...data, sessions: data.sessions.map((x) => (x.id === s.id ? { ...x, published: null } : x)) }; setData(next); saveMockExams(next); }}>Retirer de l'application</Button>
              : <Button className="ml-auto" onClick={() => { const next = { ...data, sessions: data.sessions.map((x) => (x.id === s.id ? { ...x, published: { at: new Date().toISOString().slice(0, 10), by: 'Direction' } } : x)) }; setData(next); saveMockExams(next); }}>Publier aux élèves et aux parents</Button>)}
            {role !== 'DIRECTION' && !s.published && <span className="text-xs text-slate-600">La Direction publie les relevés.</span>}
          </div>
        )}
      </Card>
      <div className="transcripts-print">
        {s && students.map((st) => <Transcript key={st} session={s} student={st} official={data.official?.[st]} situation={situationOf(data.situations, st)}
          extra={bac && withProj ? <ProjectionBlock p={bacProjection(s.kind, { official: data.official?.[st], blanc: s.marks[st], situation: situationOf(data.situations, st) })} /> : null} />)}
      </div>
    </div>
  );
}

/* ---------- Notes officielles de 1re des Terminales ----------
 * Le relevé de juin (épreuves anticipées et épreuves de fin de 1re) : saisi ici, ou importé depuis le modèle
 * Excel. Un nouvel élève arrivé en Terminale apporte son relevé à l'inscription (pièce demandée). */
function OfficialTab({ data, setData }) {
  const terminales = Object.keys(CLASSES).filter((c) => /^Terminale/.test(c));
  const [cls, setCls] = useState(terminales[0]);
  const [report, setReport] = useState(null);
  const kind = bacKindOf(cls);
  const parts = EXAMS[EXAMS[kind].first].parts;
  const students = CLASSES[cls] ?? [];
  const save = (official) => { const next = { ...data, official }; setData(next); saveMockExams(next); };
  const setMark = (st, part, raw) => {
    const v = parseMark(raw);
    if (v !== '' && (v === 'ABS' ? false : !validMark(v))) return false;
    const o = { ...(data.official?.[st] ?? {}) }; if (v === '') delete o[part]; else o[part] = v;
    save({ ...data.official, [st]: o }); return true;
  };
  const template = () => saveFile(`notes-de-1re-${cls.replace(/\s+/g, '-')}.xlsx`, buildXlsx([{ name: 'Notes de 1re', rows: [officialHeaders(kind), ...students.map((st) => [st, ...parts.map((p) => data.official?.[st]?.[p.id] ?? '')])], freeze: { col: 1, row: 1 } }]));
  const importFile = async (file) => {
    try {
      const book = await readXlsx(await file.arrayBuffer());
      const rows = sheetRows(Object.values(book)[0] ?? []);
      const r = importOfficial(rows, kind, students);
      save({ ...data.official, ...Object.fromEntries(Object.entries(r.official).map(([st, m]) => [st, { ...(data.official?.[st] ?? {}), ...m }])) });
      setReport({ ok: Object.keys(r.official).length, errors: r.errors });
    } catch (x) { setReport({ ok: 0, errors: [`Fichier illisible : ${x.message}`] }); }
  };
  const sit = (st) => situationOf(data.situations, st);
  const setSit = (st, v) => { const next = { ...data, situations: { ...(data.situations ?? {}), [st]: v } }; if (v === 'NORMAL') delete next.situations[st]; setData(next); saveMockExams(next); };
  const needed = (st) => parts.filter((p) => !(sit(st) !== 'NORMAL' && p.id === 'MA_EA'));
  const filled = (st) => needed(st).filter((p) => data.official?.[st]?.[p.id] != null).length;
  return (
    <Card title="Notes officielles de 1re" subtitle="Relevé de juin des épreuves anticipées et de fin de 1re : elles apparaissent sur le relevé du bac blanc et dans l'application des familles"
      action={<select value={cls} onChange={(e) => { setCls(e.target.value); setReport(null); }} aria-label="Classe" className={inputCls}>{terminales.map((c) => <option key={c}>{c}</option>)}</select>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={template}>Télécharger le modèle Excel ({cls})</Button>
        <label className="cursor-pointer rounded-lg bg-navy-500 px-3 py-2 text-sm font-semibold text-white hover:bg-navy-700">Importer le fichier rempli
          <input type="file" accept=".xlsx" className="sr-only" onChange={(e) => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; }} /></label>
        <span className="text-xs text-slate-600">Ou saisir directement dans le tableau (« abs » pour un absent).</span>
      </div>
      {report && <div role="status" className={`mb-3 rounded-lg p-2 text-sm ${report.errors.length ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>{report.ok} élève{report.ok > 1 ? 's' : ''} importé{report.ok > 1 ? 's' : ''}.{report.errors.map((e) => <span key={e} className="block">· {e}</span>)}</div>}
      <div className="-mx-5 overflow-x-auto px-5">
        <table data-grid className="w-full min-w-[900px] text-sm">
          <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-600">
            <th className="py-2 pr-2 font-medium">Élève</th>
            {parts.map((p) => <th key={p.id} className="px-1 text-center font-medium">{p.label}<span className="block font-normal">coef. {p.coef}</span></th>)}
            <th className="px-2 font-medium">Situation à l'examen</th>
            <th className="px-2 font-medium">État</th>
          </tr></thead>
          <tbody>{students.map((st) => (
            <tr key={st} className="border-b border-slate-100">
              <td className="py-1.5 pr-2 font-medium text-slate-900" title={st}>{sn(st)}</td>
              {parts.map((p) => (sit(st) === 'TOUT_EN_TLE' || (p.id === 'MA_EA' && sit(st) === 'REDOUBLANT')) ? (
                <td key={p.id} className="px-1 text-center text-[11px] text-slate-500">{p.id === 'MA_EA' ? 'dispensé(e)' : 'en Tle'}</td>
              ) : (
                <td key={p.id} className="px-1 text-center">
                  <input key={`${st}-${p.id}-${data.official?.[st]?.[p.id] ?? ''}`} defaultValue={f2(data.official?.[st]?.[p.id])} aria-label={`${p.label} — ${st}`}
                    onBlur={(e) => { if (!setMark(st, p.id, e.target.value)) e.target.value = f2(data.official?.[st]?.[p.id]); }}
                    className="w-14 rounded border border-slate-300 px-1 py-0.5 text-center tabular-nums" />
                </td>
              ))}
              <td className="px-2"><select value={sit(st)} onChange={(e) => setSit(st, e.target.value)} aria-label={`Situation à l'examen — ${st}`} className="max-w-[13rem] rounded border border-slate-300 bg-white px-1 py-0.5 text-xs">
                {Object.entries(SITUATIONS).map(([k, v]) => <option key={k} value={k} title={v.label}>{v.option}</option>)}</select></td>
              <td className="px-2 text-xs">{sit(st) === 'TOUT_EN_TLE' ? <Badge tone="slate">tout au bac blanc</Badge> : filled(st) === needed(st).length ? <Badge tone="green">complet</Badge> : filled(st) === 0 ? <Badge tone="amber">relevé à demander</Badge> : <Badge tone="slate">{needed(st).length - filled(st)} manquante{needed(st).length - filled(st) > 1 ? 's' : ''}</Badge>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-600">Nouvel élève en Terminale : le relevé des épreuves anticipées est demandé dans les pièces d'inscription. Sans ces notes, le relevé du bac blanc reste partiel.</p>
      <p className="mt-1 text-xs text-slate-600"><strong>Situation à l'examen</strong> — « Redoublant(e) » : garde ses notes de 1re, dispensé(e) des mathématiques anticipées (coefficient retiré du total). « Changement de voie » : toutes les épreuves de la nouvelle voie au bac blanc, y compris celles de 1re, sans les mathématiques anticipées. Le relevé l'indique.</p>
    </Card>
  );
}

// Notes en classe des Terminales (en ligne, Direction) : moyenne de l'année de chaque élève dans chaque matière,
// lue dans les carnets des professeurs. { cls: { élève: { rows: [{ label, avg }], specialties } } }
function useClassAverages(classes) {
  const [avgs, setAvgs] = useState({});
  useEffect(() => {
    if (!ONLINE) return;
    Promise.all([fetchDocs('CARNET'), fetchRoster()]).then(([carnets, r]) => {
      const roster = r?.value; if (!roster) return;
      const byOwner = Object.fromEntries(carnets.map((c) => [c.owner, c.value]));
      const students = roster.students ?? [];
      setAvgs(Object.fromEntries(classes.map((cls) => [cls, Object.fromEntries(buildClassBulletins({ cls, students, roster, carnets: byOwner }).map((b) => {
        const st = students.find((x) => x.cls === cls && `${x.lastName} ${x.firstName}`.trim() === b.student);
        return [b.student, { rows: b.rows.map((x) => ({ label: x.label, avg: x.avg })), specialties: st?.specialties ?? [], st }];
      }))])));
    }).catch(() => {});
  }, [classes.join('|')]);
  return avgs;
}

function ProjectionTab({ data, setData }) {
  const terminales = Object.keys(CLASSES).filter((c) => /^Terminale/.test(c));
  const [cls, setCls] = useState(terminales[0]);
  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState('');
  const avgs = useClassAverages(terminales);
  const kind = bacKindOf(cls);
  const classMarks = (c, st) => { const a = avgs[c]?.[st]; return a ? classMarksFor(bacKindOf(c), a.rows, a.specialties, situationOf(data.situations, st)) : {}; };
  const lastOf = (c) => [...data.sessions].filter((x) => x.cls === c && x.kind === bacKindOf(c)).sort((a, b) => b.date.localeCompare(a.date))[0];
  // envoi aux élèves de Terminale : leur projection dans leur portail (onglet Notes)
  const send = async () => {
    if (!(await askConfirm('Envoyer à chaque élève de Terminale sa projection au bac (notes de 1re, bac blanc, notes en classe) ? Il la verra dans son portail. Un nouvel envoi la remplace.'))) return;
    setMsg('Envoi…');
    let n = 0;
    try {
      for (const d of await fetchDocs('ELEVE')) {
        const c = terminales.find((x) => x === d.value?.cls); if (!c) continue;
        const st = Object.keys(avgs[c] ?? {}).find((name) => sameStudent(d.value, avgs[c][name].st ?? {})) ?? (CLASSES[c] ?? []).find((name) => name === `${d.value.lastName} ${d.value.firstName}`.trim());
        if (!st) continue;
        const bac = { ...bacSummary(bacKindOf(c), { official: data.official?.[st], blanc: lastOf(c)?.marks[st], classMarks: classMarks(c, st), situation: situationOf(data.situations, st) }),
          blancTitle: lastOf(c)?.title ?? null, publishedAt: new Date().toISOString() };
        const { error } = await supabase.from('ent_doc').update({ value: { ...d.value, bac } }).eq('key', d.key);
        if (!error) n += 1;
      }
      setMsg(`Projection envoyée à ${n} élève(s) de Terminale.`);
    } catch (e) { setMsg(`Envoi impossible (${e.message}).`); }
  };
  const firstParts = EXAMS[EXAMS[kind].first].parts;
  const last = [...data.sessions].filter((x) => x.cls === cls && x.kind === kind).sort((a, b) => b.date.localeCompare(a.date))[0];
  const setOfficial = (st, part, raw) => {
    const v = parseMark(raw);
    if (v !== '' && (v === 'ABS' || !validMark(v))) return;
    const o = { ...(data.official?.[st] ?? {}) }; if (v === '') delete o[part]; else o[part] = v;
    const next = { ...data, official: { ...data.official, [st]: o } };
    setData(next); saveMockExams(next);
  };
  const tone = (need, avg) => (need == null ? 'text-red-700' : avg == null ? '' : avg >= need ? 'text-emerald-700' : 'text-amber-700');
  return (
    <Card title="Projection au bac" subtitle="Ce qui est déjà acquis en 1re + ce que le bac blanc laisse prévoir en Terminale"
      action={<span className="flex flex-wrap gap-2">{ONLINE && activeSite() === 'TMV' && <Button variant="secondary" onClick={send}>Envoyer aux élèves</Button>}<select value={cls} onChange={(e) => { setCls(e.target.value); setEdit(null); }} aria-label="Classe" className={inputCls}>{terminales.map((c) => <option key={c}>{c}</option>)}</select></span>}>
      {msg && <p role="status" className="mb-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{msg}</p>}
      <details className="mb-3 rounded-lg bg-navy-50 px-3 py-2 text-sm text-navy-900">
        <summary className="cursor-pointer font-medium">Comment se lit la projection ?</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Le bac compte <strong>100 coefficients</strong>. En candidat individuel, il n'y a pas de contrôle continu : chaque matière est notée par une épreuve, en fin de 1re puis en fin de Terminale.</li>
          <li><strong>{firstParts.reduce((t, p) => t + p.coef, 0)} coefficients sont déjà acquis</strong> en 1re : ce sont les notes du relevé officiel de juin (français écrit et oral, mathématiques anticipées, spécialité abandonnée, histoire-géographie, EMC, langues…). Elles ne bougent plus.</li>
          <li>Les <strong>{EXAMS[kind].parts.reduce((t, p) => t + p.coef, 0)} autres</strong> se jouent en Terminale (philosophie, spécialités, grand oral, et les épreuves de Terminale). On les estime avec le dernier bac blanc.</li>
          <li><strong>« En classe »</strong> : la moyenne de l'élève cette année dans les mêmes matières (carnets des professeurs), comptée comme les épreuves de Terminale. Sous la moyenne projetée, « en classe » donne le bac qu'il obtiendrait si l'examen ressemblait à ses notes en classe. Un écart avec le bac blanc montre le stress de l'examen ou une préparation à revoir.</li>
          <li>Les colonnes « Pour 10 / 12 / 14 » donnent la <strong>moyenne à obtenir en Terminale</strong> pour finir à 10 (admis), 12 (assez bien) ou 14 (bien). En vert : le bac blanc suffit ; en orange : il manque des points.</li>
        </ol>
      </details>
      <p className="mb-3 text-xs text-slate-600">Bac sur 100 coefficients : {firstParts.reduce((t, p) => t + p.coef, 0)} acquis en 1re (notes officielles), {EXAMS[kind].parts.reduce((t, p) => t + p.coef, 0)} en Terminale, estimés par {last ? `« ${last.title} » du ${formatDateFr(last.date).replace(/^\S+ /, '')}` : 'le bac blanc, pas encore passé'}. En vert : le niveau du bac blanc suffit ; en orange : il manque des points.</p>
      <div className="overflow-x-auto">
        <table data-grid className="w-full min-w-[900px] text-sm">
          <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            <th className="py-2 pr-2">Élève</th><th className="px-2 text-center">Notes de 1re<span className="block font-normal">officielles</span></th>
            <th className="px-2 text-center">Bac blanc<span className="block font-normal">épreuves de Tle</span></th><th className="px-2 text-center">En classe<span className="block font-normal">mêmes épreuves</span></th><th className="px-2 text-center">Pour 10</th><th className="px-2 text-center">Pour 12</th><th className="px-2 text-center">Pour 14</th><th className="px-2 text-center">Moyenne projetée</th></tr></thead>
          <tbody>{(CLASSES[cls] ?? []).map((st) => {
            const p = bacProjection(kind, { official: data.official?.[st], blanc: last?.marks[st], situation: situationOf(data.situations, st) });
            const pc = bacProjection(kind, { official: data.official?.[st], blanc: classMarks(cls, st), situation: situationOf(data.situations, st) });
            return (
              <React.Fragment key={st}>
                <tr className="border-b border-slate-100">
                  <td className="py-1.5 pr-2 font-medium text-slate-900" title={st}>{sn(st)}</td>
                  <td className="px-2 text-center"><button type="button" onClick={() => setEdit(edit === st ? null : st)} className="font-semibold tabular-nums text-navy-700 underline decoration-dotted">{p.acquiredAverage == null ? 'saisir' : f2(p.acquiredAverage)}</button></td>
                  <td className="px-2 text-center font-semibold tabular-nums">{p.blancAverage == null ? '—' : f2(p.blancAverage)}</td>
                  <td className="px-2 text-center font-semibold tabular-nums">{pc.blancAverage == null ? '—' : f2(pc.blancAverage)}</td>
                  {[10, 12, 14].map((t) => <td key={t} className={`px-2 text-center tabular-nums ${tone(p.needed[t], p.blancAverage)}`}>{p.needed[t] == null ? 'hors d\'atteinte' : f2(p.needed[t])}</td>)}
                  <td className="px-2 text-center"><span className="font-semibold tabular-nums">{p.projected == null ? '—' : f2(p.projected)}</span>{pc.blancAverage != null && <span className="block text-[11px] tabular-nums text-slate-500" title="Projection avec les notes en classe à la place du bac blanc">en classe : {f2(pc.projected)}</span>}{p.complete && <span className="block text-[11px] text-slate-500">{p.decision}{p.mention ? ` · ${p.mention}` : ''}</span>}</td>
                </tr>
                {edit === st && (
                  <tr className="bg-slate-50"><td colSpan={8} className="p-3">
                    <p className="mb-2 text-xs font-medium text-slate-600">Notes officielles de 1re de {st} (relevé de juin)</p>
                    <div className="flex flex-wrap gap-3">{firstParts.map((fp) => (
                      <label key={fp.id} className="text-xs text-slate-600">{fp.label} <span className="text-slate-400">(coef. {fp.coef})</span>
                        <input defaultValue={f2(data.official?.[st]?.[fp.id])} onChange={(e) => setOfficial(st, fp.id, e.target.value)} className="ml-1 w-14 rounded border border-slate-300 px-1 py-0.5 text-center tabular-nums" /></label>
                    ))}</div>
                  </td></tr>
                )}
              </React.Fragment>);
          })}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">« Pour 12 » : moyenne à obtenir aux épreuves de Terminale pour finir à 12 au bac, compte tenu des notes officielles de 1re. Cliquez sur une moyenne de 1re pour voir ou corriger le détail.</p>
    </Card>
  );
}

/**
 * Professeur : notes officielles de 1re (épreuves anticipées et de fin de 1re, relevé de juin) de SES élèves de
 * Terminale, dans SA matière seulement, en lecture seule — pour situer chaque élève avant le bac.
 */
export function teacherOfficialRows(data, classes, subjects) {
  return classes.filter((c) => /^Terminale/.test(c)).map((cls) => {
    const parts = EXAMS[EXAMS[bacKindOf(cls)].first].parts.filter((p) => subjects.includes(foldS(p.subject)));
    return { cls, parts, students: (CLASSES[cls] ?? []).map((st) => ({ st, marks: parts.map((p) => data.official?.[st]?.[p.id] ?? null) })) };
  }).filter((x) => x.parts.length);
}
function TeacherOfficialTab({ data }) {
  const rows = teacherOfficialRows(data, myClasses(), mySubjects());
  const show = (v) => (v == null ? '—' : v === 'ABS' ? 'Abs.' : String(v).replace('.', ','));
  return (
    <div className="space-y-5">
      {rows.map(({ cls, parts, students }) => (
        <Card key={cls} title={`${cls} — notes officielles de 1re`} subtitle="Relevé de juin, dans votre matière seulement · consultation">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th className="py-2 pr-2">Élève</th>{parts.map((p) => <th key={p.id} className="px-2 text-center">{p.label}<span className="block font-normal">coef. {p.coef}</span></th>)}</tr></thead>
              <tbody>{students.map(({ st, marks }) => (
                <tr key={st} className="border-b border-slate-100 last:border-0"><td className="py-1.5 pr-2">{st}</td>{marks.map((m, i) => <td key={parts[i].id} className="px-2 text-center tabular-nums">{show(m)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      ))}
      <p className="text-xs text-slate-500">Les notes des autres matières et la projection au bac restent réservées à la Direction et au secrétariat.</p>
    </div>
  );
}

const TABS = [['entry', 'Saisie des notes'], ['official', 'Notes de 1re (relevés officiels)'], ['transcripts', 'Relevés de notes'], ['projection', 'Projection au bac']];
export default function MockExamsModule({ role }) {
  const [data, setData] = useState(loadMockExams);
  // professeur : sa saisie, et les notes officielles de 1re dans sa matière s'il a des Terminales
  const tabs = role === 'ENSEIGNANT' ? [TABS[0], ...(teacherOfficialRows(data, myClasses(), mySubjects()).length ? [['official-mine', 'Notes officielles de 1re']] : [])] : TABS;
  const [tab, setTab] = useState('entry');
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-navy-500">{siteName()} · classes d'examen</p>
        <h1 className="text-2xl font-semibold text-navy-900">Examens blancs</h1>
        <p className="text-sm text-slate-500">Brevet blanc (3e), épreuves de 1re blanches, bac blanc (Terminale) : toutes les épreuves des candidats libres, avec les coefficients de l'examen.</p>
      </div>
      {tabs.length > 1 && (
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1" role="tablist">
          {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${tab === id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>{label}</button>)}
        </div>
      )}
      {tab === 'entry' && <EntryTab data={data} setData={setData} role={role} />}
      {tab === 'transcripts' && <TranscriptsTab data={data} setData={setData} role={role} />}
      {tab === 'official' && <OfficialTab data={data} setData={setData} />}
      {tab === 'official-mine' && role === 'ENSEIGNANT' && <TeacherOfficialTab data={data} />}
      {tab === 'projection' && <ProjectionTab data={data} setData={setData} />}
    </div>
  );
}
