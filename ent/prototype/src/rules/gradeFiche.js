// Fiche de notes Excel (6 devoirs) : même fichier pour imprimer et remplir à la main, ou remplir sur ordinateur,
// puis réimporter dans le carnet du professeur (lui-même, ou la Direction qui saisit à sa place).
// Rien n'est écrasé : une note déjà saisie dans l'ENT reste ; seules les cases vides sont complétées.
import { normalizeGrade, EPS_ONLY_CODES } from './gradeInput.js';

export const FICHE_DEVOIRS = 6;
const FIRST_COL = 2; // colonnes A (N°) et B (élève), puis les devoirs
const LABELS = ['Date (JJ/MM)', 'Intitulé', 'Type (DS, oral…)', 'Coefficient', 'Noté sur'];
const CODE = 'Code fiche :';

/** Lignes du classeur (format de xlsx.js) pour une classe × matière. students : [{ num, name }] dans l'ordre voulu. */
export function ficheSheet({ cls, subject, teacher = '', term = '', serviceId, students }) {
  const cols = Array.from({ length: FICHE_DEVOIRS }, (_, i) => i);
  const empty = cols.map(() => ({ v: '', s: 'cell' }));
  // fiche par classe (matière à écrire à la main) : code « classe| », réimportable dans n'importe quelle matière de la classe
  const title = subject ? `Fiche de notes — ${cls} · ${subject}${teacher ? ` · ${teacher}` : ''}${term ? ` · ${term}` : ''}`
    : `Fiche de notes — ${cls} · Matière : ____________ · Professeur : ____________${term ? ` · ${term}` : ''}`;
  return {
    name: `${cls}${subject ? ` ${subject}` : ''}`.slice(0, 31),
    widths: [6, 44, ...cols.map(() => 13)],
    rowHeight: Math.max(14, Math.min(22, Math.floor(520 / (students.length + 10)))), // une page A4 paysage par classe
    rows: [
      [{ v: title, s: 'title' }],
      [{ v: 'À remplir à la main ou sur ordinateur. Codes : ABS (absent, ne compte pas), ABS0 (absent, compte 0), NR (non rendu), NR0 (non rendu, compte 0), NN (non noté), DISP et INAP en EPS seulement.', s: 'muted' }],
      [{ v: `${CODE} ${serviceId ?? `${cls}|`} — ne pas modifier les colonnes A et B ni l'ordre des élèves.`, s: 'muted' }],
      [{ v: 'Devoir', s: 'head' }, { v: '', s: 'head' }, ...cols.map((i) => ({ v: i + 1, s: 'head' }))],
      ...LABELS.map((l) => [{ v: '', s: 'name' }, { v: l, s: 'name' }, ...empty]),
      [{ v: 'N°', s: 'head' }, { v: 'Élève', s: 'head' }, ...cols.map(() => ({ v: 'Note', s: 'head' }))],
      ...students.map((st) => [{ v: st.num ?? '', s: 'cell' }, { v: st.name, s: 'name' }, ...empty]),
    ],
  };
}

const clean = (v) => String(v ?? '').trim();
/** Date d'une case : nombre Excel, JJ/MM ou JJ/MM/AAAA ; année de l'année scolaire 2026-2027 si absente. */
export function ficheDate(v) {
  const s = clean(v);
  if (!s) return '';
  if (/^\d{5}(\.\d+)?$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(s)) * 864e5); return d.toISOString().slice(0, 10); }
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (!m) return null;
  const day = Number(m[1]); const mon = Number(m[2]);
  let year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : (mon >= 8 ? 2026 : 2027);
  if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Lecture d'une fiche remplie. rows : lignes de la feuille (readXlsx). students : noms complets attendus (clés des notes).
 * Renvoie { serviceId, evaluations: [{ col, title, type, date, coef, scale }], grades: { élève: { col: note } }, errors: [] }.
 */
export function readFiche(rows, { students, eps = false, term = null, types = [] } = {}) {
  const errors = [];
  const codeRow = rows.find((r) => clean(r?.[0]).startsWith(CODE));
  const serviceId = codeRow ? clean(codeRow[0]).slice(CODE.length).split(' — ')[0].trim() : '';
  const at = (label) => rows.find((r) => clean(r?.[1]) === label) ?? [];
  const [dates, titles, kinds, coefs, scales] = LABELS.map(at);
  const head = rows.findIndex((r) => clean(r?.[0]) === 'N°' && clean(r?.[1]) === 'Élève');
  const body = head < 0 ? [] : rows.slice(head + 1).filter((r) => clean(r?.[1]));
  const known = new Set(students);
  const evaluations = [];
  const grades = {};
  for (let i = 0; i < FICHE_DEVOIRS; i += 1) {
    const c = FIRST_COL + i;
    const marks = body.filter((r) => clean(r[c]));
    if (!marks.length) continue; // devoir sans aucune note : ignoré
    const n = i + 1;
    const date = ficheDate(dates[c]);
    if (!date) { errors.push(`Devoir ${n} : date manquante ou illisible (JJ/MM).`); continue; }
    if (term && (date < term.start || date > term.stop)) { errors.push(`Devoir ${n} : le ${date.split('-').reverse().join('/')} n'est pas dans le trimestre choisi.`); continue; }
    const scale = Number(clean(scales[c]).replace(',', '.')) || 20;
    const coef = Number(clean(coefs[c]).replace(',', '.')) || 1;
    const t = clean(kinds[c]);
    const type = types.find((x) => x.toLowerCase() === t.toLowerCase()) ?? (/^ds|devoir surv/i.test(t) ? 'DS' : /^interro/i.test(t) ? 'Interrogation' : /^oral/i.test(t) ? 'Oral' : /^dm|maison/i.test(t) ? 'Devoir maison' : /^tp/i.test(t) ? 'TP' : t ? 'Autre' : (types[0] ?? 'DS'));
    evaluations.push({ col: c, title: clean(titles[c]) || `Devoir ${n}`, type, date, coef, scale });
    marks.forEach((r) => {
      const who = clean(r[1]);
      if (!known.has(who)) { errors.push(`Devoir ${n} : « ${who} » n'est pas dans la classe.`); return; }
      const g = normalizeGrade(clean(r[c]), { max: scale });
      if (g.state !== 'valid') { errors.push(`Devoir ${n}, ${who} : « ${clean(r[c])} » n'est pas une note valide.`); return; }
      if (!eps && EPS_ONLY_CODES.includes(g.status)) { errors.push(`Devoir ${n}, ${who} : ${g.display} est réservé à l'EPS.`); return; }
      (grades[who] ??= {})[c] = g.display;
    });
  }
  if (head < 0) errors.push('Liste des élèves introuvable : utilisez la fiche téléchargée depuis l\'ENT, sans changer les colonnes.');
  return { serviceId, evaluations, grades, errors };
}

/**
 * Ajoute la fiche au carnet : devoir déjà présent (même date et même intitulé) → on complète ses cases vides ;
 * sinon nouveau devoir. Jamais une note existante remplacée. Renvoie { evaluations, grades, added, filled, kept }.
 */
export function mergeFiche({ evaluations, grades }, fiche, newId = (i) => `x${Date.now()}${i}`) {
  const evs = [...evaluations];
  const out = Object.fromEntries(Object.entries(grades ?? {}).map(([k, v]) => [k, { ...v }]));
  let added = 0; let filled = 0; let kept = 0;
  fiche.evaluations.forEach((e, i) => {
    let ev = evs.find((x) => x.date === e.date && String(x.title ?? '').trim().toLowerCase() === e.title.toLowerCase());
    if (!ev) {
      ev = { id: newId(i), type: e.type, title: e.title, date: e.date, publishOn: e.date, coef: e.coef, scale: e.scale, normalize: true, remarksEnabled: false, comment: null, themes: [], competencies: [] };
      evs.push(ev); added += 1;
    }
    Object.entries(fiche.grades).forEach(([who, byCol]) => {
      const v = byCol[e.col];
      if (v === undefined) return;
      if (clean(out[who]?.[ev.id])) { if (clean(out[who][ev.id]) !== v) kept += 1; return; }
      out[who] = { ...(out[who] ?? {}), [ev.id]: v }; filled += 1;
    });
  });
  return { evaluations: evs, grades: out, added, filled, kept };
}
