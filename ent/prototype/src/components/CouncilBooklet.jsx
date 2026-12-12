import React from 'react';
import { fmtAvg, COUNCIL_DECISIONS, inGeneral } from '../rules/grading.js';
import { COUNCIL_FLAGS } from '../data/grades.js';
import { loadObjects } from '../objectsStore.js';
import { objectOf } from '../rules/discipline.js';
import { sectorsOf } from '../rules/orientationSectors.js';
import { shortLabel } from '../rules/onlineCouncil.js';
import { termAbsences } from '../absencesNow.js';
import { readStored } from '../persist.js';
import { loadEngagements, loadCatalogue } from '../engagementsStore.js';
import { engagementLabels } from '../rules/engagements.js';
import { loadProfiles, profileKey } from '../profilesStore.js';
import { MEASURES } from '../rules/discipline.js';
import { bulletinTermAt } from '../rules/terms.js';
import { sheetKind } from '../rules/orientationSheet.js';
import { loadSheets } from './OrientationSheet.jsx';
import { summary as orientationSummary } from './CouncilOrientation.jsx';
import { loadMockExams } from '../mockExamStore.js';
import { EXAMS, isBac, examResult, partMark, blancPartsFor, situationOf, bacKindOf, dispensedOf, bacCoefFor } from '../rules/mockExam.js';
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// Livret de bord du conseil de classe (pour la Cheffe d'établissement), A4 portrait, mise en page sobre :
// noir et gris, filets fins ; le rouge seulement pour l'essentiel (moyenne sous 10, avertissement, absences
// non justifiées). Page de garde et sommaire, puis par classe une synthèse (grille, relevés d'examen, bilan)
// et les fiches des élèves à la suite ; en dernière page, le pointage des professeurs présents aux conseils.
const DECISION = Object.fromEntries(COUNCIL_DECISIONS.map((d) => [d.id, d.label]));
const FLAG = Object.fromEntries(COUNCIL_FLAGS.map((f) => [f.id, f]));
const KIND = Object.fromEntries(MEASURES.map((m) => [m.id, m.kind]));
const LINE = '#cbd5e1';
const PRINT = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', color: '#0f172a', fontFamily: 'Arial, Helvetica, sans-serif' };
const arrow = (now, before) => (now == null || before == null ? '' : now - before >= 0.5 ? '↑' : now - before <= -0.5 ? '↓' : '=');
const diff = (now, before) => (now == null || before == null ? '' : `${now - before >= 0 ? '+' : ''}${fmtAvg(Math.round((now - before) * 10) / 10)}`);
const td = { border: `1px solid ${LINE}`, padding: '2px 3px', textAlign: 'center' };
const TD = td;
// mise en page sobre (livret, grille de la classe) : encre, gris, un seul rouge
// engagements de l'année (délégués, BDE, clubs…), saisis dans Engagements : libellés accordés
const sexOfStudent = (name) => { const x = loadProfiles().find((p) => profileKey(p) === name)?.sex ?? ''; return /^f/i.test(x) ? 'F' : /^(m|g|h)/i.test(x) ? 'M' : ''; };
const engagementsOf = (name) => engagementLabels(loadEngagements()[name] ?? [], sexOfStudent(name), loadCatalogue());
/** « délégué(e) » / « suppléant(e) » pour la grille des professeurs, sinon ''. */
const delegateOf = (name) => { const ids = loadEngagements()[name] ?? []; const x = sexOfStudent(name); const e = x === 'F' ? 'e' : x === 'M' ? '' : '(e)';
  return ids.includes('DELEGUE') ? `délégué${e}` : ids.includes('SUPPLEANT') ? `suppléant${e}` : ''; };
const INK = '#1a1a1a'; const MUTED = '#666'; const HAIR = '#d9dee6'; const ALERT = '#b3261e'; const ACCENT = '#1e3a5f'; const TINT = '#eef2f7'; const GOOD = '#1f6b3a';
const SERIF = 'Georgia, "Times New Roman", serif';
// tons estompés (pastilles et cadres arrondis) : couleur douce, jamais vive
const P_RED = ['#9f3a33', '#f9e8e6']; const P_GREEN = ['#2f6847', '#e6f1ea']; const P_AMBER = ['#7d5c18', '#f8efdb']; const P_BLUE = ['#1e3a5f', '#e8eef6']; const P_GREY = ['#555', '#f1f3f6'];
const EXACT = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' };
const pill = ([fg, bg], extra = {}) => ({ display: 'inline-block', background: bg, color: fg, borderRadius: 999, padding: '0 6px', lineHeight: 1.5, whiteSpace: 'nowrap', ...EXACT, ...extra });
const BOX = { border: `1px solid ${HAIR}`, borderRadius: 8, ...EXACT };
const toneOf = (v) => (v == null ? null : v < 10 ? P_RED : v >= 14 ? P_GREEN : null);
/** Note dans une pastille douce (rouge sous 10, vert dès 14), sinon telle quelle. */
const Mark = ({ v, bold = false, text, tight = false }) => { const t = toneOf(v); const x = text ?? (v == null ? '' : fmtAvg(v)); return t ? <span style={pill(t, { fontWeight: 700, ...(tight ? { padding: '0 3px' } : {}) })}>{x}</span> : <span style={bold ? { fontWeight: 700 } : {}}>{x}</span>; };
const decisionTone = (id) => (/AVERT/.test(id ?? '') ? P_RED : id ? P_GREEN : P_GREY);
const cell = { borderBottom: `1px solid ${HAIR}`, padding: '2px 3px', textAlign: 'center' };
const headCell = { ...cell, background: TINT, borderBottom: `1px solid ${HAIR}`, fontWeight: 700, color: ACCENT, fontSize: '0.92em', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' };
const low = (v) => (v != null && v < 10 ? { color: ALERT, fontWeight: 700 } : {});
const H2 = ({ children }) => <p style={{ margin: '10px 0 4px' }}><span style={pill(P_BLUE, { fontSize: 8.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '1px 9px' })}>{children}</span></p>;

/** Vie scolaire du trimestre (absences, retards, punitions, sanctions) : une fonction par livret. */
function lifeOf() {
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const sanctions = (readStored('ent-s-sanctions') ?? []).filter((m) => !m.cancelled && m.date >= t.start && m.date <= t.stop);
  const objects = (loadObjects() ?? []).filter((o) => o.action !== 'AVERTISSEMENT' && String(o.at ?? '').slice(0, 10) >= t.start && String(o.at ?? '').slice(0, 10) <= t.stop);
  return (name) => {
    const a = termAbsences(name); const mine = sanctions.filter((m) => m.student === name);
    const objs = objects.filter((o) => o.student === name);
    return { ...a, colles: mine.filter((m) => m.measure === 'RETENUE').length,
      punitions: mine.filter((m) => KIND[m.measure] !== 'SANCTION' && m.measure !== 'RETENUE').length, sanctions: mine.filter((m) => KIND[m.measure] === 'SANCTION').length,
      objects: Object.entries(objs.reduce((o, x) => ({ ...o, [objectOf(x)]: (o[objectOf(x)] ?? 0) + 1 }), {})) };
  };
}

const BAC_SHORT = { PHI: 'PHILO', SPE1: 'Spé 1', SPE2: 'Spé 2', GO: 'Grand oral', LVA: 'LVA', LVB: 'LVB', MSGN: 'MSGN', DE: 'DRT - ECO', MA: 'MATHS' };
const FIRST_SHORT = { FR_E: 'FRS écrit', FR_O: 'FRS oral', MA_EA: 'MATHS anticipées', SPE_AB: 'Spé abandonnée', SGN: 'SGN', MA: 'MATHS', HG: 'H-G', EMC: 'EMC', ES: 'ES', LVA: 'LVA', LVB: 'LVB' };
const SPE_NAMES = { MATHS: 'MATHS', PC: 'PC', SVT: 'SVT', SES: 'SES' };
/** Terminale : relevé officiel des épreuves de 1re (épreuves anticipées et de fin de 1re), saisi dans Examens blancs. */
function FirstResultsGrid({ cls, rows, printName = (n) => n }) {
  if (!/^(Terminale|Tle)/i.test(cls)) return null;
  const data = loadMockExams(); const kind = bacKindOf(cls); const first = EXAMS[EXAMS[kind].first];
  const keyOf = (name) => Object.keys(data.official ?? {}).find((k) => fold(k) === fold(name));
  return (
    <>
      <H2>Relevé des notes du bac de 1re</H2>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 8 }}>
        <thead><tr>{['Élève', ...first.parts.map((p) => `${FIRST_SHORT[p.id] ?? shortLabel(p.label, cls)} (${p.coef})`), 'Moyenne'].map((h) => <th key={h} style={headCell}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => {
          const k = keyOf(r.name); const m = k ? data.official[k] : null;
          const out = dispensedOf(situationOf(data.situations, k));
          const res = m ? examResult(first.parts.filter((p) => !out.includes(p.id)), m) : null;
          return (
            <tr key={r.name}>
              <td style={{ ...cell, textAlign: 'left', whiteSpace: 'nowrap' }}>{printName(r.name)}</td>
              {first.parts.map((p) => { const v = m && !out.includes(p.id) ? partMark(p, m) : null; return <td key={p.id} style={cell}>{out.includes(p.id) ? 'disp.' : v == null ? '' : <Mark v={Number(v)} />}</td>; })}
              <td style={cell}>{res?.average == null ? (m ? '' : 'non saisi') : <Mark v={res.average} bold />}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </>
  );
}

/** Terminale : grille du dernier bac blanc de la classe (notes par épreuve, moyenne sur les coefficients). */
function BacBlancGrid({ cls, rows, specs = {}, printName = (n) => n }) {
  const data = loadMockExams();
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const s = (data.sessions ?? []).filter((x) => x.cls === cls && isBac(x.kind) && (!x.date || (x.date >= t.start && x.date <= t.stop))).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
  if (!s) return null;
  // spécialités : une colonne par spécialité suivie dans la classe (Math, PC, SVT…) au lieu de « Spé 1 / Spé 2 »
  const speCodes = [...new Set(rows.flatMap((r) => (specs[r.name] ?? []).slice(0, 2)))].sort((a, b) => Object.keys(SPE_NAMES).indexOf(a) - Object.keys(SPE_NAMES).indexOf(b));
  const parts = EXAMS[s.kind].parts.filter((p) => !(s.skip ?? []).includes(p.id)).flatMap((p) => {
    if (!speCodes.length || p.id !== 'SPE1') return speCodes.length && p.id === 'SPE2' ? [] : [p];
    const spe1 = EXAMS[s.kind].parts.find((x) => x.id === 'SPE1'); const spe2 = EXAMS[s.kind].parts.find((x) => x.id === 'SPE2');
    return speCodes.map((code) => ({ id: `SPE_${code}`, coef: spe1.coef, label: SPE_NAMES[code] ?? code, short: SPE_NAMES[code] ?? code,
      of: (name) => { const i = (specs[name] ?? []).indexOf(code); return i === 0 ? spe1 : i === 1 ? spe2 : null; } }));
  });
  const markOf = (p, m, name) => { const q = p.of ? p.of(name) : p; return q && m ? partMark(q, m) : null; };
  const keyOf = (name) => Object.keys(s.marks ?? {}).find((k) => fold(k) === fold(name));
  return (
    <>
      <H2>{s.title || 'Bac blanc'}{s.date ? ` · ${String(s.date).split('-').reverse().join('/')}` : ''}</H2>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 8 }}>
        <thead><tr>{['Élève', ...parts.map((p) => `${p.short ?? BAC_SHORT[p.id] ?? shortLabel(p.label, cls)} (${p.coef})`), 'Moyenne'].map((h) => <th key={h} style={headCell}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => {
          const k = keyOf(r.name); const m = k ? s.marks[k] : null;
          const res = m ? examResult(blancPartsFor(s.kind, situationOf(data.situations, k)), m, s.skip ?? []) : null;
          return (
            <tr key={r.name}>
              <td style={{ ...cell, textAlign: 'left', whiteSpace: 'nowrap' }}>{printName(r.name)}</td>
              {parts.map((p) => { const v = markOf(p, m, r.name); return <td key={p.id} style={cell}>{v == null ? '' : <Mark v={Number(v)} />}</td>; })}
              <td style={cell}>{res?.average == null ? '' : <Mark v={res.average} bold />}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </>
  );
}

/** Ligne « Coef. bac » sous les matières (1re et Terminale) : repère, la moyenne générale reste non pondérée. */
function CoefRow({ coefs, fontSize, tail, lead = 0, label = 'coef. bac' }) {
  const c = { ...cell, color: MUTED, fontStyle: 'italic', fontSize: fontSize - 1 };
  return (
    <tr>
      {Array.from({ length: lead }, (_, i) => <td key={`l${i}`} style={c} />)}
      <td style={{ ...c, textAlign: 'left' }}>{label}</td>{coefs.map((x, i) => <td key={i} style={c}>{x ?? ''}</td>)}<td style={c} />{Array.from({ length: tail }, (_, i) => <td key={i} style={c} />)}
    </tr>
  );
}

/** Grille de la classe (synthèse du livret et « la classe sur une page ») : sobre, le rouge sous 10. */
function ClassGrid({ cls, rows, subjects, classAvg, generalStats, prev, entries = [], printName = (n) => n, life, fontSize = 8 }) {
  const evals = (s) => entries.filter((e) => e.subject === s).map((e) => e.count);
  const coefs = subjects.map((s) => bacCoefFor(cls, s));
  const sub = { ...cell, color: MUTED, fontSize: fontSize - 1 };
  return (
    <table style={{ borderCollapse: 'collapse', width: '100%', fontSize }}>
      <thead>
        <tr>{['Élève', ...subjects.map((s) => `${shortLabel(s, cls)}${inGeneral(s) ? '' : '*'}`), 'Moy. G.', ...(prev ? ['Évol.'] : []), 'Abs.', 'Ret.'].map((h, i) => <th key={h} style={{ ...headCell, textAlign: i ? 'center' : 'left' }}>{h}</th>)}</tr>
        {coefs.some((c) => c != null) && <CoefRow coefs={coefs} fontSize={fontSize} tail={2 + (prev ? 1 : 0)} />}
        {entries.length > 0 && <tr><td style={{ ...sub, textAlign: 'left' }}>évaluations</td>{subjects.map((s) => <td key={s} style={sub}>{evals(s).join('+')}</td>)}<td style={sub} />{prev && <td style={sub} />}<td style={sub} /><td style={sub} /></tr>}
      </thead>
      <tbody>
        {rows.map((r) => {
          const a = life(r.name); const p = prev?.[r.name]; const drop = p?.general != null && r.general != null && r.general - p.general <= -1;
          return (
            <tr key={r.name}>
              <td style={{ ...cell, textAlign: 'left', whiteSpace: 'nowrap', fontWeight: 600 }}>{printName(r.name)}</td>
              {subjects.map((s) => <td key={s} style={cell}>{r.avgs[s] === undefined ? '' : <Mark v={r.avgs[s]} />}</td>)}
              <td style={{ ...cell, borderLeft: `1px solid ${HAIR}` }}><Mark v={r.general} bold /></td>
              {prev && <td style={{ ...cell, color: drop ? ALERT : MUTED }}>{arrow(r.general, p?.general)} {diff(r.general, p?.general)}</td>}
              <td style={{ ...cell, ...(a.unjustified >= 4 ? { color: ALERT, fontWeight: 700 } : {}) }}>{(a.justified + a.unjustified) || ''}</td>
              <td style={cell}>{a.late || ''}</td>
            </tr>
          );
        })}
        <tr style={{ fontWeight: 700 }}><td style={{ ...cell, textAlign: 'left', borderTop: `1px solid ${ACCENT}` }}>Moyenne de classe</td>{subjects.map((s) => <td key={s} style={{ ...cell, borderTop: `1px solid ${ACCENT}` }}>{fmtAvg(classAvg[s].avg)}</td>)}<td style={{ ...cell, borderTop: `1px solid ${ACCENT}` }}>{fmtAvg(generalStats.avg)}</td>{prev && <td style={{ ...cell, borderTop: `1px solid ${ACCENT}` }} />}<td style={{ ...cell, borderTop: `1px solid ${ACCENT}` }} /><td style={{ ...cell, borderTop: `1px solid ${ACCENT}` }} /></tr>
      </tbody>
    </table>
  );
}
const LEGEND = 'Pastille rose : moyenne sous 10, baisse d\'un point ou plus, 4 demi-journées non justifiées ou plus · pastille verte : 14 et plus · * hors moyenne générale · Abs. : demi-journées d\'absence.';

/** Page de garde (impression de tous les livrets) : titre et sommaire des classes. */
export function BookletCover({ termLabel, year = '2026-2027', classes = [] }) {
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const th = { ...headCell, padding: '4px 6px' }; const tc = { ...cell, padding: '4px 6px' };
  return (
    <section style={{ ...PRINT, pageBreakAfter: 'always', minHeight: '265mm', display: 'flex', flexDirection: 'column', color: INK }}>
      <div style={{ borderTop: `6px solid ${ACCENT}`, paddingTop: 6 }}><p style={{ fontSize: 10, letterSpacing: '0.25em', textTransform: 'uppercase', color: ACCENT, fontWeight: 700 }}>Lycée Chateaubriand</p></div>
      <div style={{ marginTop: '50mm' }}>
        <p style={{ fontFamily: SERIF, fontSize: 36, lineHeight: 1.1, color: ACCENT }}>Conseils de classe</p>
        <p style={{ fontFamily: SERIF, fontSize: 16, fontStyle: 'italic', marginTop: 6, color: MUTED }}>Livret de bord de la Cheffe d'établissement</p>
        <div style={{ width: '30mm', borderTop: `2px solid ${ACCENT}`, margin: '9mm 0 5mm' }} />
        <p style={{ fontSize: 12 }}>{termLabel} · année scolaire {year}</p>
        {t.council && <p style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>Séances du {t.council}</p>}
      </div>
      <div style={{ marginTop: '22mm' }}>
        <H2>Sommaire</H2>
        <div style={{ ...BOX, overflow: 'hidden' }}><table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 10 }}>
          <thead><tr>{['Classe', 'Élèves', 'Moyenne', 'Sous 10', 'Félic., compl., encour.', 'Avertissements'].map((h, i) => <th key={h} style={{ ...th, textAlign: i ? 'center' : 'left' }}>{h}</th>)}</tr></thead>
          <tbody>{classes.map((c) => (
            <tr key={c.cls}><td style={{ ...tc, textAlign: 'left', fontWeight: 700 }}>{c.cls}</td><td style={tc}>{c.n}</td><td style={tc}><Mark v={c.avg} /></td>
              <td style={tc}>{c.low || '—'}</td><td style={tc}>{c.good || '—'}</td><td style={tc}>{c.warn ? <span style={pill(P_RED, { fontWeight: 700 })}>{c.warn}</span> : '—'}</td></tr>
          ))}</tbody>
        </table></div>
      </div>
      <div style={{ marginTop: 'auto', borderTop: `1px solid ${HAIR}`, paddingTop: 4, fontSize: 8.5, color: MUTED, display: 'flex', justifyContent: 'space-between' }}>
        <span>Mme Francine RATSIMBAZAFY, Cheffe d'établissement</span><span>Document interne de séance · imprimé le {new Date().toLocaleDateString('fr-FR')}</span>
      </div>
    </section>
  );
}

/** Dernière page : pointage des professeurs présents, une colonne par séance (ex. vendredi midi, vendredi soir, samedi matin). */
export const COUNCIL_SESSIONS = ['Vendredi midi', 'Vendredi soir', 'Samedi matin'];
const SHORT_CLASS = (c) => String(c).replace(/^Terminale\s+STMG$/i, 'Tle T').replace(/^Terminale\s+G[ée]n[ée]rale$/i, 'Tle G').replace(/^1re\s+STMG$/i, '1e T').replace(/^1re\s+G[ée]n[ée]rale$/i, '1e G');
export function TeacherAttendance({ termLabel, teachers = [], sessions = COUNCIL_SESSIONS }) {
  // lignes assez hautes pour signer, la page remplie (environ 235 mm de tableau)
  const blank = Math.max(2, 14 - teachers.length);
  const h = Math.max(30, Math.min(56, Math.floor(880 / (teachers.length + blank))));
  const th = { ...headCell, padding: '5px 6px' }; const tc = { ...cell, padding: '0 6px', height: h };
  return (
    <section style={{ ...PRINT, pageBreakBefore: 'always', color: INK, fontSize: 10 }}>
      <div style={{ borderTop: `6px solid ${ACCENT}`, paddingTop: 6 }}><p style={{ fontSize: 10, letterSpacing: '0.25em', textTransform: 'uppercase', color: ACCENT, fontWeight: 700 }}>Lycée Chateaubriand</p></div>
      <p style={{ fontFamily: SERIF, fontSize: 20, marginTop: 6, color: ACCENT }}>Présence des professeurs aux conseils de classe</p>
      <p style={{ color: MUTED, marginBottom: 8 }}>{termLabel}</p>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead><tr><th style={{ ...th, textAlign: 'left', width: '22%' }}>Professeur</th><th style={{ ...th, textAlign: 'left' }}>Classes</th>{sessions.map((x) => <th key={x} style={{ ...th, width: '17%' }}>{x}</th>)}</tr></thead>
        <tbody>{teachers.map((t) => (
          <tr key={t.name}><td style={{ ...tc, textAlign: 'left', fontWeight: 700 }}>{t.name}</td><td style={{ ...tc, textAlign: 'left', color: MUTED }}>{t.classes.map(SHORT_CLASS).join(', ')}</td>
            {sessions.map((x) => <td key={x} style={{ ...tc, borderLeft: `1px solid ${HAIR}` }} />)}</tr>
        ))}
          {Array.from({ length: blank }, (_, i) => <tr key={`v${i}`}><td style={tc} /><td style={tc} />{sessions.map((x) => <td key={x} style={{ ...tc, borderLeft: `1px solid ${HAIR}` }} />)}</tr>)}
        </tbody>
      </table>
    </section>
  );
}

export default function CouncilBooklet({ cls, termLabel, rows, subjects, classAvg, generalStats, entries, decisionOf, gaOf, prev = null, prevLabel = '', bare = false, printName, specs = {} }) {
  const kind = sheetKind(cls); const sheets = kind ? loadSheets() : {};
  const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const life = lifeOf();
  const gen = rows.map((r) => r.general).filter((v) => v != null);
  const count = (re) => rows.filter((r) => re.test(decisionOf(r) ?? '')).length;
  const under = gen.filter((v) => v < 10).length; const warns = count(/AVERT/);
  const facts = [[rows.length, 'élèves'], [fmtAvg(generalStats.avg), 'moyenne de classe', low(generalStats.avg)], [under, 'sous 10', under ? { color: ALERT } : {}],
    [count(/FELICITATIONS|COMPLIMENTS|ENCOURAGEMENTS/), 'félic., compl., encour.'], [warns, warns > 1 ? 'avertissements' : 'avertissement', warns ? { color: ALERT } : {}]];
  return (
    <div className={bare ? '' : 'council-booklet hidden'}><div style={{ ...PRINT, color: INK, fontSize: 9, ...(bare ? { pageBreakBefore: 'always' } : {}) }}>
      <section style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: `2px solid ${ACCENT}`, paddingBottom: 3 }}>
          <span style={{ fontFamily: SERIF, fontSize: 22, color: ACCENT }}>{cls}</span>
          <span style={{ fontSize: 9, color: MUTED }}>{termLabel}{t.council ? ` · conseil du ${t.council}` : ''}</span>
        </div>
        <p style={{ marginTop: 5, fontSize: 10, background: TINT, padding: '5px 10px', borderRadius: 8, ...EXACT }}>{facts.map(([v, l, st], i) => <span key={l}>{i > 0 && <span style={{ color: HAIR, margin: '0 8px' }}>|</span>}<b style={st}>{v}</b> <span style={{ color: MUTED }}>{l}</span></span>)}</p>
        {(() => { const d = rows.map((r) => [r.name, delegateOf(r.name)]).filter(([, x]) => x); return d.length > 0 && <p style={{ marginTop: 3, fontSize: 9.5 }}><span style={{ color: MUTED }}>Délégués :</span> {d.map(([n, x]) => `${printName(n)} (${x})`).join(', ')}</p>; })()}
        <H2>La classe</H2>
        <ClassGrid cls={cls} rows={rows} subjects={subjects} classAvg={classAvg} generalStats={generalStats} prev={prev} entries={entries} printName={printName} life={life} />
        <p style={{ fontSize: 7.5, color: MUTED, marginTop: 2 }}>{LEGEND}</p>
        <FirstResultsGrid cls={cls} rows={rows} printName={printName} />
        <BacBlancGrid cls={cls} rows={rows} specs={specs} printName={printName} />
        <H2>Bilan de la classe</H2>
        <div style={{ ...BOX, height: 120, background: `repeating-linear-gradient(#fff 0 23px, ${HAIR} 23px 24px)` }} />
      </section>
      {rows.map((r) => {
        const l = life(r.name); const g = gaOf(r.name); const d = r.proposal; const p = prev?.[r.name];
        const counted = subjects.filter(inGeneral);
        const strong = counted.filter((s) => r.avgs[s] != null && (r.avgs[s] >= 14 || (classAvg[s].avg != null && r.avgs[s] >= classAvg[s].avg + 2)));
        const weak = counted.filter((s) => r.avgs[s] != null && r.avgs[s] < 10);
        const drop = p?.general != null && r.general != null && r.general - p.general <= -1;
        const lifeBits = [[`absences : ${l.justified + l.unjustified} ½ j.${l.unjustified ? ` (dont ${l.unjustified} non justifiée${l.unjustified > 1 ? 's' : ''})` : ''}`, l.unjustified >= 4], [`retards : ${l.late}`, false],
          ...(l.colles ? [[`${l.colles} colle${l.colles > 1 ? 's' : ''}`, false]] : []), ...l.objects.map(([o, n]) => [`${n} ${o.toLowerCase()}${n > 1 ? 's' : ''} confisqué${n > 1 ? 's' : ''}`, false]),
          ...(l.punitions ? [[`${l.punitions} autre${l.punitions > 1 ? 's' : ''} punition${l.punitions > 1 ? 's' : ''}`, false]] : []), ...(l.sanctions ? [[`${l.sanctions} sanction${l.sanctions > 1 ? 's' : ''}`, true]] : [])];
        // propositions des professeurs, par matière (ex. « Encouragements : Math, Fra »)
        const byFlag = Object.entries(r.flags.filter((f) => f.flag).reduce((o, f) => ({ ...o, [f.flag]: [...(o[f.flag] ?? []), shortLabel(f.subject, cls)] }), {}));
        const notes = r.flags.filter((f) => !f.flag);
        const label = { color: MUTED };
        return (
          <section key={r.name} style={{ ...BOX, background: '#fbfcfe', padding: '5px 8px 7px', margin: '6px 0', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0 10px' }}>
              <b style={{ fontSize: 11, color: ACCENT }}>{r.name}</b>
              <span>Moy. G. <Mark v={r.general} bold /> <span style={label}>(classe {fmtAvg(generalStats.avg)})</span></span>
              {p?.general != null && <span style={drop ? pill(P_RED) : { color: MUTED }}>{prevLabel} : {fmtAvg(p.general)} {arrow(r.general, p.general)} {diff(r.general, p.general)}</span>}
              {d && <span style={pill(decisionTone(d), { marginLeft: 'auto', fontStyle: 'italic' })}>Proposition : {DECISION[d]}</span>}
            </div>
            <div style={{ lineHeight: 1.5, marginTop: 2 }}>
              <p><span style={label}>Points forts :</span> {strong.length ? strong.map((x) => <span key={x} style={pill(P_GREEN, { marginRight: 3 })}>{shortLabel(x, cls)}</span>) : '—'}<span style={{ color: HAIR, margin: '0 8px' }}>|</span><span style={label}>À travailler :</span> {weak.length ? weak.map((x) => <span key={x} style={pill(P_RED, { marginRight: 3 })}>{shortLabel(x, cls)}</span>) : '—'}</p>
              {kind && <p><span style={label}>Orientation :</span> {!sheets[r.name] ? <i style={label}>fiche pas encore remplie</i> : kind === '2DE' ? orientationSummary(kind, sheets[r.name]) : sectorsOf(sheets[r.name].intentions) || <i style={label}>vœux pas encore envoyés</i>}</p>}
              {byFlag.map(([id, who]) => <p key={id}><span style={pill(FLAG[id]?.tone === 'red' ? P_RED : FLAG[id]?.tone === 'green' ? P_GREEN : P_AMBER, { fontWeight: 600 })}>{FLAG[id]?.label ?? id}</span> {who.join(', ')}</p>)}
              {notes.length > 0 && <p><span style={label}>Remarques :</span> {notes.map((f) => `${shortLabel(f.subject, cls)} : ${f.note}`).join(' / ')}</p>}
              {engagementsOf(r.name).length > 0 && <p><span style={label}>Engagements :</span> {engagementsOf(r.name).map((x) => <span key={x} style={pill(P_BLUE, { marginRight: 3 })}>{x}</span>)}</p>}
              <p><span style={label}>Vie scolaire :</span> {lifeBits.map(([x, alert], i) => <span key={x}>{i > 0 && (alert ? ' ' : ', ')}<span style={alert ? pill(P_RED, { fontWeight: 700 }) : {}}>{x}</span></span>)}</p>
            </div>
            <p style={{ marginTop: 3, display: 'flex', flexWrap: 'wrap', gap: '0 14px', fontSize: 8.5 }}>
              {COUNCIL_DECISIONS.filter((x) => x.id).map((x) => <span key={x.id} style={{ whiteSpace: 'nowrap' }}>{g.decision === x.id ? '☒' : '☐'} {x.label.replace('Avertissement', 'Avert.')}</span>)}
            </p>
            <div style={{ marginTop: 3, ...BOX, borderRadius: 6, padding: '2px 6px', minHeight: g.status === 'VALIDEE' ? 36 : 116, background: g.status === 'VALIDEE' ? '#fff' : `repeating-linear-gradient(#fff 0 23px, ${HAIR} 23px 24px)` }}>
              <span style={{ fontSize: 7.5, color: MUTED }}>Appréciation générale</span>
              {g.status === 'VALIDEE' ? <p style={{ fontSize: 9.5 }}>{g.text}</p> : g.text ? <p style={label}>(brouillon) {g.text}</p> : null}
            </div>
          </section>
        );
      })}
    </div></div>
  );
}

/** Grille du bureau (« la classe sur une page », paysage) : tout le livret de bord en un tableau —
 *  notes, VdC, moyenne, évolution, absences J / NJ, retards, punitions et sanctions, propositions et remarques
 *  des professeurs, proposition ou décision du conseil ; puis les relevés d'examen et le bilan. */
const FLAG_SHORT = { EXEMPLAIRE: 'Exemplaire', ENCOURAGEMENTS: 'Encour.', BAVARD: 'Bavard', MANQUE_TRAVAIL: 'Manque trav.', AVERT_TRAVAIL: 'Avert. trav.', AVERT_COMPORTEMENT: 'Avert. cond.' };
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const shortRole = (d) => d.replace(/^délégué/, 'dél.').replace(/^suppléant/, 'supp.').replace(/\(e\)|e$/, '');
/** Note d'une matière : en couleur seulement si elle compte dans la moyenne générale. */
const SubMark = ({ v, counted = true }) => (v == null ? '' : counted ? <Mark tight v={v} /> : fmtAvg(v));
export function ClassOnePage({ cls, termLabel, rows, subjects, classAvg, generalStats, decisionOf, entries = [], vdcOf = null, specs = {}, prev = null, printName = (n) => n }) {
  const life = lifeOf(); const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  const td = { ...TD, border: '1px solid #555' };
  const vdc = vdcOf && /^(6e|5e|4e|3e)/.test(cls) ? (n) => { const v = vdcOf(n); return v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v); } : null;
  const vdcAll = vdc ? rows.map((r) => vdc(r.name)).filter((v) => v != null) : [];
  const vdcClass = vdcAll.length ? Math.round((vdcAll.reduce((a, v) => a + v, 0) / vdcAll.length) * 10) / 10 : null;
  const subs = [...subjects.filter(inGeneral), ...subjects.filter((x) => !inGeneral(x) && !/vie de classe|parcours d.?ouverture/i.test(x))];
  const coefs = subs.map((x) => bacCoefFor(cls, x));
  const evals = (x) => entries.filter((e) => e.subject === x).map((e) => e.count).join('+');
  const gen = rows.map((r) => r.general).filter((v) => v != null); const under = gen.filter((v) => v < 10).length;
  // colonnes vides pour toute la classe retirées ; punitions et remarques réunies en une colonne
  const discOf = (a) => [a.colles && plural(a.colles, 'colle'), a.punitions && plural(a.punitions, 'punition'), a.objects?.length && plural(a.objects.reduce((k, [, c]) => k + c, 0), 'objet'), a.sanctions && plural(a.sanctions, 'sanction')].filter(Boolean);
  const hasRem = rows.some((r) => r.flags.some((f) => f.flag || f.note) || discOf(life(r.name)).length);
  const hasDec = rows.some((r) => decisionOf(r));
  const tail = (vdc ? 1 : 0) + 1 + (prev ? 1 : 0) + 3 + (hasRem ? 1 : 0) + (hasDec ? 1 : 0);
  const head = { ...td, borderColor: '#555', background: '#f1f1f1', fontSize: 7.5, letterSpacing: '-0.01em', ...EXACT };
  // lignes de même hauteur (remarques sur 2 lignes au plus) tant que la classe tient sur la page
  const EQUAL = rows.length <= 24;
  const small = { ...td, color: MUTED, fontStyle: 'italic', fontSize: 8 };
  // colonnes égales : notes de même largeur, Abs. J / NJ / Ret. de même largeur
  const marks = subs.length + (vdc ? 1 : 0) + 1 + (prev ? 1 : 0);
  const W = { no: 2.5, name: 11, abs: 3, rem: hasRem ? 20 : 0, dec: hasDec ? 7 : 0 };
  const markW = (100 - W.no - W.name - 3 * W.abs - W.rem - W.dec) / marks;
  return (
    <div className="council-onepage hidden"><div style={{ ...PRINT, fontSize: 8.5 }}>
      <div style={{ border: '1.5px solid #000', padding: '5px 12px', borderRadius: 10, marginBottom: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b style={{ fontSize: 15 }}>Conseil de classe · {cls}</b>
        <span>{termLabel}{t.council ? ` · ${t.council}` : ''} · {rows.length} élèves · moyenne de la classe <b>{fmtAvg(generalStats.avg)}</b> · {under} sous 10</span>
      </div>
      <div style={{ ...BOX, overflow: 'hidden' }}><table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed' }}>
        <colgroup><col style={{ width: `${W.no}%` }} /><col style={{ width: `${W.name}%` }} />{Array.from({ length: marks }, (_, k) => <col key={`m${k}`} style={{ width: `${markW}%` }} />)}
          {[0, 1, 2].map((k) => <col key={`a${k}`} style={{ width: `${W.abs}%` }} />)}{hasRem && <col style={{ width: `${W.rem}%` }} />}{hasDec && <col style={{ width: `${W.dec}%` }} />}</colgroup>
        <thead>
          <tr>{['N°', 'Élève'].map((h) => <th key={h} style={head}>{h}</th>)}{subs.map((x) => <th key={x} style={head}>{shortLabel(x, cls)}{inGeneral(x) ? '' : '*'}</th>)}{vdc && <th style={head}>VdC*</th>}
            {['Moy. G.', ...(prev ? ['Évol.'] : []), 'Abs. J', 'Abs. NJ', 'Ret.', ...(hasRem ? ['Remarques, punitions'] : []), ...(hasDec ? ['Conseil'] : [])].map((h) => <th key={h} style={head}>{h}</th>)}</tr>
          {coefs.some((c) => c != null) && <tr><td style={small} /><td style={{ ...small, textAlign: 'left' }}>coef. bac</td>{coefs.map((c, k) => <td key={k} style={small}>{c ?? ''}</td>)}{Array.from({ length: tail }, (_, k) => <td key={`t${k}`} style={small} />)}</tr>}
          {entries.length > 0 && <tr><td style={small} /><td style={{ ...small, textAlign: 'left' }}>évaluations</td>{subs.map((x) => <td key={x} style={small}>{evals(x)}</td>)}{Array.from({ length: tail }, (_, k) => <td key={`t${k}`} style={small} />)}</tr>}
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const a = life(r.name); const p = prev?.[r.name]; const d = decisionOf(r);
            const disc = discOf(a);
            const byFlag = Object.entries(r.flags.filter((f) => f.flag).reduce((o, f) => ({ ...o, [f.flag]: [...(o[f.flag] ?? []), shortLabel(f.subject, cls)] }), {}));
            const notes = r.flags.filter((f) => !f.flag && f.note);
            return (
              <tr key={r.name} style={{ background: r.general != null && r.general < 10 ? '#fcf4f3' : '#fff', ...(EQUAL ? { height: 26 } : {}), ...EXACT }}>
                <td style={td}>{i + 1}</td>
                <td style={{ ...td, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 600 }}>{printName(r.name)}{delegateOf(r.name) && <span style={{ fontWeight: 400, fontStyle: 'italic' }}> ({shortRole(delegateOf(r.name))})</span>}</td>
                {subs.map((x) => <td key={x} style={td}><SubMark v={r.avgs[x]} counted={inGeneral(x)} /></td>)}
                {vdc && <td style={td}><SubMark v={vdc(r.name)} counted={false} /></td>}
                <td style={td}><Mark tight v={r.general} bold /></td>
                {prev && <td style={td}>{p?.general != null && r.general != null && <span style={pill(r.general - p.general >= 0.5 ? P_GREEN : r.general - p.general <= -0.5 ? P_RED : P_GREY, { fontWeight: 600, padding: '0 2px' })}>{arrow(r.general, p?.general)} {diff(r.general, p?.general)}</span>}</td>}
                <td style={td}>{a.justified || ''}</td>
                <td style={td}>{a.unjustified ? (a.unjustified >= 4 ? <span style={pill(P_RED, { fontWeight: 700 })}>{a.unjustified}</span> : a.unjustified) : ''}</td>
                <td style={td}>{a.late || ''}</td>
                {hasRem && <td style={{ ...td, textAlign: 'left', fontSize: 7.5, lineHeight: 1.25, padding: '1px 3px' }}><div style={EQUAL ? { maxHeight: '2.5em', overflow: 'hidden' } : {}}>
                  {disc.map((x) => <span key={x} style={{ marginRight: 4, ...(/sanction/.test(x) ? pill(P_RED, { fontWeight: 700, lineHeight: 1.25 }) : {}) }}>{x}</span>)}
                  {byFlag.map(([id, who]) => <span key={id} style={{ marginRight: 4 }}><span style={pill(FLAG[id]?.tone === 'red' ? P_RED : FLAG[id]?.tone === 'green' ? P_GREEN : P_AMBER, { fontWeight: 600, lineHeight: 1.25 })}>{FLAG_SHORT[id] ?? FLAG[id]?.label ?? id}</span> {who.join(', ')}</span>)}
                  {notes.length > 0 && <span>{notes.map((f) => `${shortLabel(f.subject, cls)} : ${f.note}`).join(' / ')}</span>}
                </div></td>}
                {hasDec && <td style={{ ...td, fontSize: 8 }}>{d ? <span style={pill(decisionTone(d), { fontStyle: 'italic' })}>{(DECISION[d] ?? d).replace('Avertissement', 'Avert.')}</span> : ''}</td>}
              </tr>
            );
          })}
          <tr style={{ background: '#f1f1f1', fontWeight: 700, ...EXACT }}><td style={td} /><td style={{ ...td, textAlign: 'left' }}>Moyenne de classe</td>{subs.map((x) => <td key={x} style={td}>{fmtAvg(classAvg[x].avg)}</td>)}{vdc && <td style={td}>{fmtAvg(vdcClass)}</td>}<td style={td}>{fmtAvg(generalStats.avg)}</td>{Array.from({ length: tail - (vdc ? 1 : 0) - 1 }, (_, k) => <td key={k} style={td} />)}</tr>
        </tbody>
      </table></div>
      <p style={{ marginTop: 3, fontSize: 7.5 }}>Rose : sous 10 · vert : 14 et plus · * hors moyenne générale · Abs. J / NJ : demi-journées justifiées / non justifiées · absences et retards provisoires.</p>
      <FirstResultsGrid cls={cls} rows={rows} printName={printName} />
      <BacBlancGrid cls={cls} rows={rows} specs={specs} printName={printName} />
    </div></div>
  );
}

/** Grille imprimée pour les professeurs au conseil (paysage, en couleurs) : matières comptées dans la moyenne
 *  générale, moyenne générale, évolution, absences et retards,, et les matières hors moyenne (arts plastiques, musique…) marquées *.
 *  Sans orientation, vie scolaire détaillée ni appréciations (elles restent dans le livret de la Direction). */
export function TeacherGrid({ cls, termLabel, rows, subjects, classAvg, generalStats, prev = null, printName = (n) => n, vdcOf = null }) {
  // lisible : police simple, taille selon le nombre d'élèves, lignes qui remplissent la page ;
  // à droite, une colonne sans cadre pour les notes personnelles du professeur
  const n = rows.length;
  const FS = n <= 14 ? 12 : n <= 19 ? 11 : n <= 25 ? 10 : 9;
  // toutes les lignes de la même hauteur : remarques sur 2 lignes au plus (1 seule pour les grandes classes)
  const LINES = n <= 20 ? 2 : 1; const RFS = FS - 1;
  const ROW = Math.max(Math.ceil(LINES * RFS * 1.25 + 6), Math.min(34, Math.floor(470 / (n + 2))));
  const td = { ...TD, border: '1px solid #555', padding: '2px 4px' };
  const free = { border: 0, background: '#fff' };
  const life = lifeOf(); const t = bulletinTermAt(new Date().toISOString().slice(0, 10));
  // matières notées : celles de la moyenne générale, puis celles hors moyenne (arts plastiques, musique, CHN…) marquées *
  // (vie de classe et parcours d'ouverture : appréciation seulement, pas de colonne)
  // collège : vie de classe (note seule, saisie par la Direction au conseil) en dernière colonne
  const vdc = vdcOf && /^(6e|5e|4e|3e)/.test(cls) ? (n) => { const v = vdcOf(n); return v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v); } : null;
  const vdcAll = vdc ? rows.map((r) => vdc(r.name)).filter((v) => v != null) : [];
  const vdcClass = vdcAll.length ? Math.round((vdcAll.reduce((a, v) => a + v, 0) / vdcAll.length) * 10) / 10 : null;
  const counted = [...subjects.filter(inGeneral), ...subjects.filter((x) => !inGeneral(x) && !/vie de classe|parcours d.?ouverture/i.test(x))];
  // Terminale : à côté de chaque matière, la note officielle de l'épreuve de 1re de la même matière (pas les autres),
  // avec son coefficient de 1re ; sous la matière, le coefficient attendu en Terminale
  const isTle = /^(Terminale|Tle)/i.test(cls);
  const kind = isTle ? bacKindOf(cls) : null;
  const firstParts = kind && EXAMS[kind]?.first ? EXAMS[EXAMS[kind].first].parts.filter((p) => !['Français', 'Spécialité'].includes(p.subject)) : [];
  const bare = (x) => fold(x).replace(/^(SPECIALITE|SPE) /, '');
  const firstFor = (sub) => firstParts.filter((p) => bare(p.subject) === bare(sub));
  const cols = counted.flatMap((sub) => [{ sub }, ...firstFor(sub).map((p) => ({ sub, p }))]);
  const exams = isTle ? loadMockExams() : null;
  const officialOf = (name) => { const k = Object.keys(exams?.official ?? {}).find((x) => fold(x) === fold(name)); return k ? { m: exams.official[k], out: dispensedOf(situationOf(exams.situations, k)) } : null; };
  const coefs = cols.map((c) => (c.p ? `1re : ${c.p.coef}` : bacCoefFor(cls, c.sub)));
  const FIRST = { background: '#f7f7f7', ...EXACT };
  const hasRem = rows.some((r) => r.flags.some((f) => f.flag || f.note));
  // colonnes égales : toutes les notes de même largeur, Abs. J, Abs. NJ et Ret. de même largeur
  const marks = cols.length + (vdc ? 1 : 0) + 1 + (prev ? 1 : 0);
  const W = { no: 2.5, name: 11, abs: 3, rem: hasRem ? 13 : 0, free: 7 };
  const markW = (100 - W.no - W.name - 3 * W.abs - W.rem - W.free) / marks;
  return (
    <div className="council-print hidden"><div style={{ ...PRINT, fontSize: FS }}>
      <div style={{ border: '1.5px solid #000', color: '#000', padding: '6px 12px', borderRadius: 10, marginBottom: 6, ...EXACT, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b style={{ fontSize: FS + 6 }}>Conseil de classe · {cls}</b><span>{termLabel}{t.council ? ` · ${t.council}` : ''} · {rows.length} élèves · moyenne de la classe {fmtAvg(generalStats.avg)}</span>
      </div>
      <div><table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed' }}>
        <colgroup><col style={{ width: `${W.no}%` }} /><col style={{ width: `${W.name}%` }} />{Array.from({ length: marks }, (_, k) => <col key={`m${k}`} style={{ width: `${markW}%` }} />)}
          {[0, 1, 2].map((k) => <col key={`a${k}`} style={{ width: `${W.abs}%` }} />)}{hasRem && <col style={{ width: `${W.rem}%` }} />}<col style={{ width: `${W.free}%` }} /></colgroup>
        <thead>
          <tr style={{ background: '#f1f1f1', color: '#000', fontSize: FS - 3, letterSpacing: '-0.01em', ...EXACT }}>{['N°', 'Élève'].map((h) => <th key={h} style={{ ...td, borderColor: '#555' }}>{h}</th>)}{cols.map((c) => <th key={c.p ? `${c.sub}|${c.p.id}` : c.sub} style={{ ...td, borderColor: '#555', ...(c.p ? { ...FIRST, fontWeight: 400, fontStyle: 'italic', fontSize: '0.9em' } : { whiteSpace: 'nowrap' }) }}>{c.p ? <>{FIRST_SHORT[c.p.id] ?? shortLabel(c.p.subject, cls)}<br />bac 1re</> : `${shortLabel(c.sub, cls)}${inGeneral(c.sub) ? '' : '*'}`}</th>)}{vdc && <th style={{ ...td, borderColor: '#555' }}>VdC*</th>}{['Moy. G.', ...(prev ? ['Évol.'] : []), 'Abs. J', 'Abs. NJ', 'Ret.', ...(hasRem ? ['Remarques des professeurs'] : [])].map((h) => <th key={h} style={{ ...td, borderColor: '#555'}}>{h}</th>)}<th style={free} /></tr>
          {coefs.some((c) => c != null) && <CoefRow coefs={vdc ? [...coefs, null] : coefs} fontSize={FS} lead={1} tail={4 + (hasRem ? 1 : 0) + (prev ? 1 : 0)} label={isTle ? 'coef. Tle (bac 1re)' : 'coef. bac'} />}
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const a = life(r.name); const p = prev?.[r.name]; const off = isTle ? officialOf(r.name) : null;
            return (
              <tr key={r.name} style={{ background: r.general != null && r.general < 10 ? '#fcf4f3' : '#fff', height: ROW }}>
                <td style={td}>{i + 1}</td>
                <td style={{ ...td, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 600 }}>{printName(r.name)}{delegateOf(r.name) && <span style={{ fontWeight: 400, fontStyle: 'italic', color: '#000' }}> ({shortRole(delegateOf(r.name))})</span>}</td>
                {cols.map((c) => { if (!c.p) return <td key={c.sub} style={td}><SubMark v={r.avgs[c.sub]} counted={inGeneral(c.sub)} /></td>;
                  const v = off && !off.out.includes(c.p.id) ? partMark(c.p, off.m) : null;
                  return <td key={`${c.sub}|${c.p.id}`} style={{ ...td, ...FIRST }}>{off?.out.includes(c.p.id) ? 'disp.' : v == null ? '' : <Mark tight v={Number(v)} />}</td>; })}
                {vdc && <td style={td}><SubMark v={vdc(r.name)} counted={false} /></td>}
                <td style={td}><Mark tight v={r.general} bold /></td>
                {prev && <td style={td}>{p?.general != null && r.general != null && <span style={pill(r.general - p.general >= 0.5 ? P_GREEN : r.general - p.general <= -0.5 ? P_RED : P_GREY, { fontWeight: 600, padding: '0 2px', fontSize: '0.85em' })}>{arrow(r.general, p?.general)} {diff(r.general, p?.general)}</span>}</td>}
                <td style={td}>{a.justified || ''}</td>
                <td style={td}>{a.unjustified || ''}</td>
                <td style={td}>{a.late || ''}</td>
                {hasRem && <td style={{ ...td, textAlign: 'left', fontSize: RFS, lineHeight: 1.25, padding: '1px 4px' }}><div style={{ maxHeight: `${LINES * 1.25}em`, overflow: 'hidden', ...(LINES === 1 ? { whiteSpace: 'nowrap', textOverflow: 'ellipsis' } : {}) }}>{(() => {
                  // sans dire qui l'a écrit : ni matière ni professeur
                  const n = r.flags.filter((f) => f.flag).reduce((o, f) => ({ ...o, [f.flag]: (o[f.flag] ?? 0) + 1 }), {});
                  const notes = [...new Set(r.flags.filter((f) => !f.flag && f.note).map((f) => f.note.trim()))];
                  return <>{Object.entries(n).map(([id, k]) => <span key={id} style={pill(FLAG[id]?.tone === 'red' ? P_RED : FLAG[id]?.tone === 'green' ? P_GREEN : P_AMBER, { fontWeight: 600, marginRight: 3, lineHeight: 1.25 })}>{FLAG_SHORT[id] ?? FLAG[id]?.label ?? id}{k > 1 ? ` ×${k}` : ''}</span>)}{notes.join(' / ')}</>;
                })()}</div></td>}
                <td style={free} />
              </tr>
            );
          })}
          <tr style={{ background: '#f1f1f1', fontWeight: 700, ...EXACT }}><td style={td} /><td style={{ ...td, textAlign: 'left' }}>Moyenne de classe</td>{cols.map((c) => <td key={c.p ? `${c.sub}|${c.p.id}` : c.sub} style={c.p ? { ...td, ...FIRST } : td}>{c.p ? '' : fmtAvg(classAvg[c.sub].avg)}</td>)}{vdc && <td style={td}>{fmtAvg(vdcClass)}</td>}<td style={td}>{fmtAvg(generalStats.avg)}</td>{prev && <td style={td} />}<td style={td} /><td style={td} /><td style={td} />{hasRem && <td style={td} />}<td style={free} /></tr>
        </tbody>
      </table></div>
      <p style={{ marginTop: 4, fontSize: FS - 2, color: '#000' }}>Rose : sous 10 · vert : 14 et plus · * hors moyenne générale · Abs. J / NJ : demi-journées justifiées / non justifiées · absences et retards provisoires{firstParts.length > 0 && cols.some((c) => c.p) ? ' · bac 1re : note de l\'épreuve passée en 1re' : ''}.</p>
    </div></div>
  );
}
