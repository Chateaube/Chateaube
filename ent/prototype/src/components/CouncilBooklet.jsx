import React from 'react';
import { fmtAvg, COUNCIL_DECISIONS, inGeneral } from '../rules/grading.js';
import { shortLabel } from '../rules/onlineCouncil.js';
import { termAbsences } from '../absencesNow.js';
import { readStored } from '../persist.js';
import { MEASURES } from '../rules/discipline.js';
import { bulletinTermAt } from '../rules/terms.js';
import { sheetKind } from '../rules/orientationSheet.js';
import { loadSheets } from './OrientationSheet.jsx';
import { summary as orientationSummary } from './CouncilOrientation.jsx';
import { loadMockExams } from '../mockExamStore.js';
import { EXAMS, isBac, examResult, partMark, blancPartsFor, situationOf } from '../rules/mockExam.js';
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// Livret de bord du conseil de classe (pour la cheffe d'établissement), imprimé en A4 portrait, en couleurs :
// page de garde (tous les livrets), puis pour chaque classe une page de synthèse (chiffres clés, grille de la
// classe en couleurs, élèves à regarder, bilan) et les fiches des élèves à la suite, sans blanc : moyennes,
// évolution, points forts et à travailler, orientation, avis, vie scolaire, décision à cocher, appréciation générale.
const DECISION = Object.fromEntries(COUNCIL_DECISIONS.map((d) => [d.id, d.label]));
const KIND = Object.fromEntries(MEASURES.map((m) => [m.id, m.kind]));
const NAVY = '#1e3a5f'; const LINE = '#cbd5e1'; const SOFT = '#eef2f8';
const GREEN = ['#047857', '#d1fae5']; const RED = ['#b91c1c', '#fee2e2']; const AMBER = ['#92400e', '#fef3c7'];
const PRINT = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', color: '#0f172a', fontFamily: 'Arial, Helvetica, sans-serif' };
const tone = (v) => (v == null ? null : v < 10 ? RED : v >= 14 ? GREEN : null);
const shade = (v) => { const t = tone(v); return t ? { background: t[1], color: t[0], fontWeight: 700 } : {}; };
const arrow = (now, before) => (now == null || before == null ? '' : now - before >= 0.5 ? '↑' : now - before <= -0.5 ? '↓' : '=');
const diff = (now, before) => (now == null || before == null ? '' : `${now - before >= 0 ? '+' : ''}${fmtAvg(Math.round((now - before) * 10) / 10)}`);
const evoColor = (now, before) => (now == null || before == null ? '#475569' : now - before >= 0.5 ? GREEN[0] : now - before <= -0.5 ? RED[0] : '#475569');
const decTone = (id) => (!id ? null : /AVERT/.test(id) ? RED : GREEN);
const td = { border: `1px solid ${LINE}`, padding: '2px 3px', textAlign: 'center' };
const pill = (t, text) => <span style={{ display: 'inline-block', padding: '1px 7px', borderRadius: 9, background: t?.[1] ?? SOFT, color: t?.[0] ?? NAVY, fontWeight: 700, marginLeft: 6 }}>{text}</span>;
const H2 = ({ children }) => <p style={{ fontSize: 11, fontWeight: 700, color: NAVY, borderBottom: `2px solid ${NAVY}`, margin: '8px 0 4px' }}>{children}</p>;
const BANDS = [['16 et +', (v) => v >= 16, GREEN], ['14 à 16', (v) => v >= 14 && v < 16, GREEN], ['10 à 14', (v) => v >= 10 && v < 14, null], ['8 à 10', (v) => v >= 8 && v < 10, AMBER], ['moins de 8', (v) => v < 8, RED]];

/** Vie scolaire du trimestre (absences, retards, punitions, sanctions) : une fonction par livret. */
function lifeOf() {
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const sanctions = (readStored('ent-s-sanctions') ?? []).filter((m) => !m.cancelled && m.date >= t.start && m.date <= t.stop);
  return (name) => {
    const a = termAbsences(name); const mine = sanctions.filter((m) => m.student === name);
    return { ...a, punitions: mine.filter((m) => KIND[m.measure] !== 'SANCTION').length, sanctions: mine.filter((m) => KIND[m.measure] === 'SANCTION').length };
  };
}

const BAC_SHORT = { PHI: 'Philo', SPE1: 'Spé 1', SPE2: 'Spé 2', GO: 'Grand oral', LVA: 'LVA', LVB: 'LVB' };
/** Terminale : grille du dernier bac blanc de la classe (notes par épreuve, moyenne sur les coefficients). */
function BacBlancGrid({ cls, rows, printName = (n) => n }) {
  const data = loadMockExams();
  const s = (data.sessions ?? []).filter((x) => x.cls === cls && isBac(x.kind)).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
  if (!s) return null;
  const parts = EXAMS[s.kind].parts.filter((p) => !(s.skip ?? []).includes(p.id));
  const keyOf = (name) => Object.keys(s.marks ?? {}).find((k) => fold(k) === fold(name));
  return (
    <>
      <H2>{s.title || 'Bac blanc'}{s.date ? ` · ${String(s.date).split('-').reverse().join('/')}` : ''}</H2>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 8 }}>
        <thead><tr style={{ background: NAVY, color: '#fff' }}>{['Élève', ...parts.map((p) => `${BAC_SHORT[p.id] ?? shortLabel(p.label)} (${p.coef})`), 'Moyenne'].map((h) => <th key={h} style={{ ...td, borderColor: NAVY }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => {
          const k = keyOf(r.name); const m = k ? s.marks[k] : null;
          const res = m ? examResult(blancPartsFor(s.kind, situationOf(data.situations, k)), m, s.skip ?? []) : null;
          return (
            <tr key={r.name} style={{ background: i % 2 ? '#f8fafc' : '#fff' }}>
              <td style={{ ...td, textAlign: 'left', whiteSpace: 'nowrap' }}>{printName(r.name)}</td>
              {parts.map((p) => { const v = m ? partMark(p, m) : null; return <td key={p.id} style={{ ...td, ...shade(v == null ? null : Number(v)) }}>{v == null ? '' : fmtAvg(Number(v))}</td>; })}
              <td style={{ ...td, fontWeight: 700, ...shade(res?.average) }}>{res?.average == null ? '' : fmtAvg(res.average)}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </>
  );
}

/** Grille de la classe en couleurs (synthèse du livret, et « la classe sur une page »). */
function ClassGrid({ rows, subjects, classAvg, generalStats, decisionOf, prev, printName = (n) => n, life, fontSize = 8 }) {
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize }}>
      <thead><tr style={{ background: NAVY, color: '#fff' }}>{['Élève', ...subjects.map((s) => `${shortLabel(s)}${inGeneral(s) ? '' : '*'}`), 'Moy. G.', ...(prev ? ['Évol.'] : []), 'Abs. NJ', 'Ret.', 'Proposition'].map((h) => <th key={h} style={{ ...td, borderColor: NAVY }}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => {
          const a = life(r.name); const p = prev?.[r.name]; const d = decisionOf(r);
          return (
            <tr key={r.name} style={{ background: r.general != null && r.general < 10 ? RED[1] : i % 2 ? '#f8fafc' : '#fff' }}>
              <td style={{ ...td, textAlign: 'left', whiteSpace: 'nowrap', fontWeight: 600 }}>{printName(r.name)}</td>
              {subjects.map((s) => <td key={s} style={{ ...td, ...shade(r.avgs[s]) }}>{r.avgs[s] === undefined ? '' : fmtAvg(r.avgs[s])}</td>)}
              <td style={{ ...td, fontWeight: 700, ...shade(r.general) }}>{fmtAvg(r.general)}</td>
              {prev && <td style={{ ...td, color: evoColor(r.general, p?.general), fontWeight: 700 }}>{arrow(r.general, p?.general)} {diff(r.general, p?.general)}</td>}
              <td style={{ ...td, ...(a.unjustified >= 4 ? { color: RED[0], fontWeight: 700 } : {}) }}>{a.unjustified || ''}</td>
              <td style={td}>{a.late || ''}</td>
              <td style={{ ...td, textAlign: 'left', color: decTone(d)?.[0], fontWeight: d ? 700 : 400 }}>{d ? DECISION[d] : ''}</td>
            </tr>
          );
        })}
        <tr style={{ background: SOFT, fontWeight: 700 }}><td style={{ ...td, textAlign: 'left' }}>Moyenne de classe</td>{subjects.map((s) => <td key={s} style={td}>{fmtAvg(classAvg[s].avg)}</td>)}<td style={td}>{fmtAvg(generalStats.avg)}</td>{prev && <td style={td} />}<td style={td} /><td style={td} /><td style={td} /></tr>
      </tbody>
    </table>
  );
}

/** Page de garde (impression de tous les livrets) : titre et sommaire des classes. */
export function BookletCover({ termLabel, year = '2026-2027', classes = [] }) {
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  return (
    <section style={{ ...PRINT, pageBreakAfter: 'always', minHeight: '260mm', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: NAVY, color: '#fff', padding: '28mm 14mm 18mm', borderRadius: 6 }}>
        <p style={{ fontSize: 14, letterSpacing: 2 }}>LYCÉE CHATEAUBRIAND</p>
        <p style={{ fontSize: 30, fontWeight: 700, marginTop: 10, lineHeight: 1.15 }}>Livret de bord<br />des conseils de classe</p>
        <p style={{ fontSize: 16, marginTop: 12 }}>{termLabel} · année {year}</p>
        {t.council && <p style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>Conseils du {t.council}</p>}
      </div>
      <p style={{ fontSize: 13, fontWeight: 700, color: NAVY, margin: '12mm 0 4mm' }}>Sommaire</p>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 11 }}>
        <thead><tr style={{ background: SOFT, color: NAVY }}>{['Classe', 'Élèves', 'Moyenne de classe', 'Sous 10', 'Félicitations, compliments, encouragements', 'Avertissements'].map((h) => <th key={h} style={{ ...td, padding: 5 }}>{h}</th>)}</tr></thead>
        <tbody>{classes.map((c) => (
          <tr key={c.cls}><td style={{ ...td, padding: 5, textAlign: 'left', fontWeight: 700 }}>{c.cls}</td><td style={td}>{c.n}</td><td style={{ ...td, ...shade(c.avg) }}>{fmtAvg(c.avg)}</td>
            <td style={{ ...td, color: c.low ? RED[0] : undefined, fontWeight: c.low ? 700 : 400 }}>{c.low}</td><td style={{ ...td, color: GREEN[0] }}>{c.good || ''}</td><td style={{ ...td, color: RED[0] }}>{c.warn || ''}</td></tr>
        ))}</tbody>
      </table>
      <p style={{ marginTop: 'auto', fontSize: 10, color: '#475569' }}>Document de séance, à usage interne · Mme Francine RATSIMBAZAFY, Cheffe d'établissement · imprimé le {new Date().toLocaleDateString('fr-FR')}</p>
    </section>
  );
}

export default function CouncilBooklet({ cls, termLabel, rows, subjects, classAvg, generalStats, entries, decisionOf, gaOf, flagLine, prev = null, prevLabel = '', bare = false, printName }) {
  const kind = sheetKind(cls); const sheets = kind ? loadSheets() : {};
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const life = lifeOf();
  const gen = rows.map((r) => r.general).filter((v) => v != null);
  const count = (re) => rows.filter((r) => re.test(decisionOf(r) ?? '')).length;
  const alerts = rows.map((r) => ({ r, l: life(r.name) })).filter(({ r, l }) => (r.general != null && r.general < 8) || l.unjustified >= 4 || l.sanctions > 0);
  const tiles = [['Élèves', rows.length, null], ['Moyenne de classe', fmtAvg(generalStats.avg), tone(generalStats.avg)], ['Sous 10', gen.filter((v) => v < 10).length, gen.some((v) => v < 10) ? RED : null],
    ['Félic. · compl. · encour.', count(/FELICITATIONS|COMPLIMENTS|ENCOURAGEMENTS/), GREEN], ['Avertissements', count(/AVERT/), count(/AVERT/) ? RED : null]];
  return (
    <div className={bare ? '' : 'council-booklet hidden'}><div style={{ ...PRINT, fontSize: 9, ...(bare ? { pageBreakBefore: 'always' } : {}) }}>
      <section style={{ marginBottom: 6 }}>
        <div style={{ background: NAVY, color: '#fff', padding: '6px 10px', borderRadius: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{cls}</span>
          <span style={{ fontSize: 10 }}>Livret de bord · {termLabel}{t.council ? ` · conseil du ${t.council}` : ''}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          {tiles.map(([l, v, c]) => <div key={l} style={{ flex: 1, background: c?.[1] ?? SOFT, color: c?.[0] ?? NAVY, borderRadius: 5, padding: '5px 6px', textAlign: 'center' }}><div style={{ fontSize: 16, fontWeight: 700 }}>{v}</div><div style={{ fontSize: 8 }}>{l}</div></div>)}
        </div>
        <div style={{ display: 'flex', marginTop: 6, borderRadius: 4, overflow: 'hidden', fontSize: 8 }}>
          {BANDS.map(([l, f, c]) => { const n = gen.filter(f).length; return n ? <div key={l} style={{ flex: n, background: c?.[1] ?? SOFT, color: c?.[0] ?? NAVY, padding: '3px 4px', textAlign: 'center', fontWeight: 700 }}>{l} : {n}</div> : null; })}
        </div>
        <H2>La classe en un coup d'œil</H2>
        <ClassGrid rows={rows} subjects={subjects} classAvg={classAvg} generalStats={generalStats} decisionOf={decisionOf} prev={prev} printName={printName} life={life} />
        <p style={{ fontSize: 7.5, color: '#475569', marginTop: 2 }}>Rouge : sous 10 · vert : 14 et plus · ligne rosée : moyenne générale sous 10 · * hors moyenne générale (arts plastiques, musique, LV3, vie de classe, parcours d'ouverture).</p>
        <BacBlancGrid cls={cls} rows={rows} printName={printName} />
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <H2>À regarder en séance</H2>
            {alerts.length ? alerts.map(({ r, l }) => <p key={r.name} style={{ color: RED[0] }}>• <b>{r.name}</b> : {[r.general != null && r.general < 8 ? `moyenne ${fmtAvg(r.general)}` : '', l.unjustified >= 4 ? `${l.unjustified} demi-journées non justifiées` : '', l.sanctions ? `${l.sanctions} sanction(s)` : ''].filter(Boolean).join(', ')}</p>) : <p>Rien de particulier.</p>}
          </div>
          <div style={{ flex: 1 }}>
            <H2>Bilan de la classe</H2>
            <div style={{ border: `1px solid ${LINE}`, borderRadius: 4, height: 70, background: 'repeating-linear-gradient(#fff 0 17px, #e2e8f0 17px 18px)' }} />
          </div>
        </div>
      </section>
      {rows.map((r) => {
        const l = life(r.name); const g = gaOf(r.name); const d = r.proposal; const p = prev?.[r.name];
        const counted = subjects.filter(inGeneral);
        const strong = counted.filter((s) => r.avgs[s] != null && (r.avgs[s] >= 14 || (classAvg[s].avg != null && r.avgs[s] >= classAvg[s].avg + 2)));
        const weak = counted.filter((s) => r.avgs[s] != null && r.avgs[s] < 10);
        const lifeBits = [[`${l.justified} ½ j. justifiée(s)`, null], [`${l.unjustified} ½ j. non justifiée(s)`, l.unjustified ? AMBER : null], [`${l.late} retard(s)`, l.late >= 3 ? AMBER : null],
          ...(l.punitions ? [[`${l.punitions} punition(s)`, AMBER]] : []), ...(l.sanctions ? [[`${l.sanctions} sanction(s)`, RED]] : [])];
        return (
          <section key={r.name} style={{ border: `1px solid ${LINE}`, borderLeft: `4px solid ${tone(r.general)?.[0] ?? NAVY}`, borderRadius: 4, marginBottom: 5, pageBreakInside: 'avoid', breakInside: 'avoid' }}>
            <div style={{ background: SOFT, padding: '3px 6px', display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ fontSize: 11, color: NAVY }}>{r.name}</b>
              {pill(tone(r.general), `Moy. G. ${fmtAvg(r.general)}`)}
              <span style={{ marginLeft: 6, color: '#475569' }}>classe {fmtAvg(generalStats.avg)}</span>
              {p?.general != null && <span style={{ marginLeft: 8, color: evoColor(r.general, p.general), fontWeight: 700 }}>{prevLabel} {fmtAvg(p.general)} {arrow(r.general, p.general)} {diff(r.general, p.general)}</span>}
              {d && <span style={{ marginLeft: 'auto' }}>{pill(decTone(d), `Proposition : ${DECISION[d]}`)}</span>}
            </div>
            <div style={{ padding: '3px 6px' }}>
              <div style={{ display: 'flex', gap: 10, marginTop: 3 }}>
                <div style={{ flex: 1, lineHeight: 1.45 }}>
                  <p><b style={{ color: GREEN[0] }}>Points forts :</b> {strong.length ? strong.map(shortLabel).join(', ') : '—'}</p>
                  <p><b style={{ color: RED[0] }}>À travailler :</b> {weak.length ? weak.map(shortLabel).join(', ') : '—'}</p>
                  {kind && <p><b style={{ color: NAVY }}>Orientation :</b> {sheets[r.name] ? orientationSummary(kind, sheets[r.name]) : <i style={{ color: '#64748b' }}>fiche pas encore remplie</i>}</p>}
                  {r.flags.length > 0 && <p><b style={{ color: NAVY }}>Avis des enseignants :</b> {r.flags.map(flagLine).join(' / ')}</p>}
                  <p style={{ marginTop: 2 }}>{lifeBits.map(([x, c]) => <span key={x} style={{ display: 'inline-block', marginRight: 4, padding: '0 5px', borderRadius: 7, background: c?.[1] ?? SOFT, color: c?.[0] ?? '#334155' }}>{x}</span>)}</p>
                </div>
                <div style={{ width: '50%' }}>
                  <p style={{ fontSize: 8 }}>{COUNCIL_DECISIONS.filter((x) => x.id).map((x) => <span key={x.id} style={{ display: 'inline-block', marginRight: 6, color: decTone(x.id)[0] }}>{g.decision === x.id ? '☒' : '☐'} {x.label.replace('Avertissement', 'Avert.')}</span>)}</p>
                  <div style={{ border: `1px solid ${LINE}`, borderRadius: 4, minHeight: 62, padding: '2px 4px', marginTop: 2, background: g.status === 'VALIDEE' ? '#fff' : 'repeating-linear-gradient(#fff 0 14px, #e2e8f0 14px 15px)' }}>
                    <span style={{ fontSize: 7.5, color: '#64748b' }}>Appréciation générale</span>
                    {g.status === 'VALIDEE' ? <p>{g.text}</p> : g.text ? <p style={{ color: '#64748b' }}>(brouillon) {g.text}</p> : null}
                  </div>
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div></div>
  );
}

/** La classe sur une page (à imprimer en paysage ou projeter en séance). */
export function ClassOnePage({ cls, termLabel, rows, subjects, classAvg, generalStats, decisionOf, prev = null, printName = (n) => n }) {
  const life = lifeOf();
  return (
    <div className="council-onepage hidden"><div style={{ ...PRINT, fontSize: 9 }}>
      <div style={{ background: NAVY, color: '#fff', padding: '5px 10px', borderRadius: 5, marginBottom: 5, display: 'flex', justifyContent: 'space-between' }}>
        <b style={{ fontSize: 15 }}>{cls}</b><span>{termLabel} · moyenne de la classe {fmtAvg(generalStats.avg)} · {rows.length} élèves</span>
      </div>
      <ClassGrid rows={rows} subjects={subjects} classAvg={classAvg} generalStats={generalStats} decisionOf={decisionOf} prev={prev} printName={printName} life={life} fontSize={9} />
      <p style={{ marginTop: 4, fontSize: 8, color: '#475569' }}>Rouge : sous 10 · vert : 14 et plus · ligne rosée : moyenne générale sous 10 · * hors moyenne générale.</p>
    </div></div>
  );
}
