import React from 'react';
import { fmtAvg, COUNCIL_DECISIONS, inGeneral } from '../rules/grading.js';
import { shortLabel } from '../rules/onlineCouncil.js';
import { sl } from '../rules/officialLabels.js';
import { termAbsences } from '../absencesNow.js';
import { readStored } from '../persist.js';
import { MEASURES } from '../rules/discipline.js';
import { bulletinTermAt } from '../rules/terms.js';

// Livret de bord du conseil de classe (pour la cheffe d'établissement) : une page de synthèse de la classe, puis
// une fiche par élève (trois par page) : moyennes, points forts et à travailler, avis des enseignants, vie scolaire,
// proposition et décision à cocher, cadre pour l'appréciation générale. Imprimé seulement (A4 portrait).
const DECISION = Object.fromEntries(COUNCIL_DECISIONS.map((d) => [d.id, d.label]));
const KIND = Object.fromEntries(MEASURES.map((m) => [m.id, m.kind]));
const B = '1px solid #000';
const cell = { border: B, padding: '1px 3px', textAlign: 'center' };
const box = (on) => (on ? '☒' : '☐');
const BANDS = [['16 et plus', (v) => v >= 16], ['14 à 16', (v) => v >= 14 && v < 16], ['10 à 14', (v) => v >= 10 && v < 14], ['8 à 10', (v) => v >= 8 && v < 10], ['moins de 8', (v) => v < 8]];

export default function CouncilBooklet({ cls, termLabel, rows, subjects, classAvg, generalStats, entries, decisionOf, gaOf, flagLine }) {
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const sanctions = (readStored('ent-s-sanctions') ?? []).filter((m) => !m.cancelled && m.date >= t.start && m.date <= t.stop);
  const life = (name) => {
    const a = termAbsences(name); const mine = sanctions.filter((m) => m.student === name);
    return { ...a, punitions: mine.filter((m) => KIND[m.measure] !== 'SANCTION').length, sanctions: mine.filter((m) => KIND[m.measure] === 'SANCTION').length };
  };
  const gen = rows.map((r) => r.general).filter((v) => v != null);
  const pending = entries.filter((e) => !e.validated);
  const props = COUNCIL_DECISIONS.filter((d) => d.id).map((d) => [d.label, rows.filter((r) => decisionOf(r) === d.id).length]).filter(([, n]) => n);
  const alerts = rows.map((r) => ({ r, l: life(r.name) })).filter(({ r, l }) => (r.general != null && r.general < 8) || l.unjustified >= 4 || l.sanctions > 0);
  return (
    <div className="council-booklet hidden"><div style={{ fontSize: 10, color: '#000' }}>
      <section style={{ pageBreakAfter: 'always' }}>
        <h1 style={{ fontSize: 16, fontWeight: 700 }}>Livret de bord du conseil de classe — {cls}</h1>
        <p>{termLabel}{t.council ? ` · conseil du ${t.council}` : ''} · {rows.length} élèves · imprimé le {new Date().toLocaleDateString('fr-FR')}</p>
        <h2 style={{ fontSize: 12, fontWeight: 700, marginTop: 10 }}>La classe</h2>
        <p>Moyenne générale de la classe : <b>{fmtAvg(generalStats.avg)}</b> (de {fmtAvg(generalStats.min)} à {fmtAvg(generalStats.max)}) — hors arts plastiques, musique, LV3, vie de classe et parcours d'ouverture.</p>
        <table style={{ borderCollapse: 'collapse', marginTop: 4, fontSize: 10 }}><tbody><tr>{BANDS.map(([l]) => <td key={l} style={cell}>{l}</td>)}</tr>
          <tr>{BANDS.map(([l, f]) => <td key={l} style={{ ...cell, fontWeight: 700 }}>{gen.filter(f).length}</td>)}</tr></tbody></table>
        <h2 style={{ fontSize: 12, fontWeight: 700, marginTop: 10 }}>Moyennes de la classe par matière</h2>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 10 }}><tbody>
          {subjects.map((s) => <tr key={s}><td style={{ ...cell, textAlign: 'left' }}>{sl(s, cls)}{inGeneral(s) ? '' : ' (hors moyenne)'}</td><td style={cell}>{fmtAvg(classAvg[s].avg)}</td><td style={cell}>{classAvg[s].min == null ? '' : `${fmtAvg(classAvg[s].min)} – ${fmtAvg(classAvg[s].max)}`}</td></tr>)}
        </tbody></table>
        {props.length > 0 && <p style={{ marginTop: 8 }}>Propositions : {props.map(([l, n]) => `${l} : ${n}`).join(' · ')}</p>}
        {pending.length > 0 && <p style={{ marginTop: 8 }}><b>Notes non validées :</b> {pending.map((e) => `${sl(e.subject, cls)} (${e.teacher}, ${e.count}/${e.min} notes)`).join(' · ')}</p>}
        <h2 style={{ fontSize: 12, fontWeight: 700, marginTop: 10 }}>À regarder en séance</h2>
        {alerts.length ? <ul style={{ paddingLeft: 14, listStyle: 'disc' }}>{alerts.map(({ r, l }) => <li key={r.name}>{r.name} : {[r.general != null && r.general < 8 ? `moyenne ${fmtAvg(r.general)}` : '', l.unjustified >= 4 ? `${l.unjustified} demi-journées non justifiées` : '', l.sanctions ? `${l.sanctions} sanction(s)` : ''].filter(Boolean).join(', ')}</li>)}</ul> : <p>Rien de particulier.</p>}
        <h2 style={{ fontSize: 12, fontWeight: 700, marginTop: 10 }}>Bilan de la classe (à écrire en séance)</h2>
        <div style={{ border: B, height: 90 }} />
      </section>
      {rows.map((r, i) => {
        const l = life(r.name); const g = gaOf(r.name); const d = r.proposal;
        const strong = subjects.filter((s) => r.avgs[s] != null && (r.avgs[s] >= 14 || (classAvg[s].avg != null && r.avgs[s] >= classAvg[s].avg + 2)));
        const weak = subjects.filter((s) => r.avgs[s] != null && r.avgs[s] < 10);
        const mine = subjects.filter((s) => r.avgs[s] !== undefined);
        return (
          <section key={r.name} style={{ border: B, padding: 6, marginBottom: 6, pageBreakInside: 'avoid', ...(i % 3 === 2 ? { pageBreakAfter: 'always' } : {}) }}>
            <p style={{ fontSize: 12 }}><b>{r.name}</b> — moyenne générale <b>{fmtAvg(r.general)}</b> (classe {fmtAvg(generalStats.avg)}){d ? ` — proposition : ${DECISION[d]}` : ''}</p>
            <table style={{ borderCollapse: 'collapse', width: '100%', marginTop: 3, fontSize: 8.5 }}><tbody>
              <tr><td style={{ ...cell, textAlign: 'left' }}>Matière</td>{mine.map((s) => <td key={s} style={cell}>{shortLabel(s)}</td>)}</tr>
              <tr><td style={{ ...cell, textAlign: 'left' }}>Élève</td>{mine.map((s) => <td key={s} style={{ ...cell, fontWeight: 700 }}>{fmtAvg(r.avgs[s])}</td>)}</tr>
              <tr><td style={{ ...cell, textAlign: 'left' }}>Classe</td>{mine.map((s) => <td key={s} style={cell}>{fmtAvg(classAvg[s].avg)}</td>)}</tr>
            </tbody></table>
            <p style={{ marginTop: 3 }}><b>Points forts :</b> {strong.length ? strong.map((s) => sl(s, cls)).join(', ') : '—'} · <b>À travailler :</b> {weak.length ? weak.map((s) => sl(s, cls)).join(', ') : '—'}</p>
            <p><b>Avis des enseignants :</b> {r.flags.length ? r.flags.map(flagLine).join(' / ') : '—'}</p>
            <p><b>Vie scolaire :</b> {l.justified} demi-j. justifiée(s), {l.unjustified} non justifiée(s), {l.late} retard(s){l.punitions ? `, ${l.punitions} punition(s)` : ''}{l.sanctions ? `, ${l.sanctions} sanction(s)` : ''}</p>
            <p style={{ marginTop: 3 }}><b>Décision :</b> {COUNCIL_DECISIONS.filter((x) => x.id).map((x) => `${box(g.decision === x.id)} ${x.label}`).join('   ')}</p>
            <p style={{ marginTop: 3 }}><b>Appréciation générale :</b></p>
            <div style={{ border: B, minHeight: 46, padding: 3 }}>{g.status === 'VALIDEE' ? g.text : (g.text ? <span style={{ color: '#555' }}>(brouillon) {g.text}</span> : '')}</div>
          </section>
        );
      })}
    </div></div>
  );
}
