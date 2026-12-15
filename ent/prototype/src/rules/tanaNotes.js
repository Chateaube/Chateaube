// Tana : reprise des fiches de notes du trimestre remplies sur papier ou sur ordinateur (une fiche par classe ×
// matière, avec sa page d'appréciations). Construit la liste des classes (comptes « tana-… » par professeur) et
// les carnets, sans jamais remplacer une note, une appréciation ou des compétences déjà présentes.
import { readFiche, readAppreciations, mergeFiche } from './gradeFiche.js';
import { specialtyOf } from '../online/roster.js';

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const clean = (v) => String(v ?? '').trim();
const nameOf = (s) => `${s.lastName} ${s.firstName ?? ''}`.trim();

/** Titre « Fiche de notes — <classe> · <matière> · <professeur> · <trimestre> » (sinon le nom du fichier). */
export function parseFicheTitle(title, fileName = '') {
  const parts = clean(title).split(/\s+—\s+/)[1]?.split(/\s+·\s+/).map(clean) ?? [];
  if (parts.length >= 3) return { cls: parts[0], subject: parts[1], teacher: parts[2] };
  const m = clean(fileName).replace(/^.*\//, '').replace(/\.xlsx$/i, '').split(/\s+-\s+/);
  return m.length >= 3 ? { cls: m[m.length - 2], subject: m[m.length - 1], teacher: '' } : null;
}

/** Compte d'un professeur de Tana : « tana-mme-exemple ». */
export const tanaTeacherId = (teacher) => `tana-${fold(teacher).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'inconnu'}`;

/** « Compétences travaillées … : 1. X.  2. Y. » → ['X', 'Y'] (cases restées vides ignorées). */
export function parseComps(line) {
  const s = clean(line).replace(/^[^:]*:\s*/, '');
  return [...s.matchAll(/(?:^|\s)\d\.\s*(.*?)(?=\s+\d\.\s|$)/g)].map((m) => clean(m[1]).replace(/\.$/, '').trim())
    .filter((t) => t && !/^[_\s.]+$/.test(t));
}

/**
 * fiches : [{ fileName, notes: lignes, app: lignes }] ; students : élèves de l'import de Tana ;
 * roster : liste déjà publiée (ou null) ; carnets : { compte: carnet déjà en ligne }.
 * Renvoie { roster, carnets (seulement ceux qui changent), report }.
 */
export function buildTanaNotes({ fiches = [], students = [], roster = null, carnets = {}, newId } = {}) {
  const report = { fiches: 0, evaluations: 0, grades: 0, kept: 0, comments: 0, comps: 0, errors: [], unknown: [] };
  const byClass = {};
  students.forEach((s) => (byClass[s.cls] ??= new Map()).set(fold(nameOf(s)), s));
  const spe = new Map(); // élève → spécialités vues dans les fiches
  const services = Object.fromEntries(Object.entries(roster?.services ?? {}).map(([k, v]) => [k, v.map((s) => ({ ...s, classes: [...s.classes] }))]));
  const names = { ...(roster?.names ?? {}) };
  const out = {};
  let n = 0; const stamp = Date.now().toString(36);
  const makeId = newId ?? (() => `t${stamp}${(n += 1)}`);
  const carnetOf = (tid) => (out[tid] ??= structuredClone(carnets[tid] ?? {}));
  fiches.forEach(({ fileName, notes = [], app = [] }) => {
    const label = clean(fileName).replace(/^.*\//, '').replace(/\.xlsx$/i, '');
    const title = notes.map((r) => clean(r?.[0])).find((t) => t.startsWith('Fiche de notes'));
    const info = parseFicheTitle(title, fileName);
    if (!info || !byClass[info.cls]) { report.errors.push(`${label} : classe introuvable dans l'import des élèves.`); return; }
    const head = notes.findIndex((r) => clean(r?.[0]) === 'N°' && clean(r?.[1]) === 'Élève');
    const listed = (head < 0 ? [] : notes.slice(head + 1)).map((r) => clean(r?.[1])).filter((n) => n && n !== 'Classe');
    // noms de la fiche → noms exacts de l'import (accents et espaces près)
    const map = new Map(); const keyed = [];
    listed.forEach((n) => { const st = byClass[info.cls].get(fold(n)); if (st) { map.set(n, nameOf(st)); keyed.push(st); } else report.unknown.push(`${label} : ${n}`); });
    const rename = (rows) => rows.map((r) => (r && map.has(clean(r[1])) ? [r[0], map.get(clean(r[1])), ...r.slice(2)] : r));
    const roster2 = keyed.map(nameOf);
    const fiche = readFiche(rename(notes), { students: roster2, eps: /^eps$|education physique/i.test(fold(info.subject)) });
    fiche.errors.forEach((e) => report.errors.push(`${label} : ${e}`));
    const code = specialtyOf(info.subject, info.cls);
    if (code) keyed.forEach((st) => { const k = `${st.cls}|${nameOf(st)}`; spe.set(k, [...new Set([...(spe.get(k) ?? []), code])]); });
    const tid = tanaTeacherId(info.teacher || `${info.cls} ${info.subject}`);
    if (!names[tid]) names[tid] = info.teacher || '';
    const list = (services[tid] ??= []);
    const svc = list.find((s) => s.subject === info.subject);
    if (!svc) list.push({ subject: info.subject, classes: [info.cls] }); else if (!svc.classes.includes(info.cls)) svc.classes.push(info.cls);
    const sid = `${info.cls}|${info.subject}`;
    const c = carnetOf(tid);
    const merged = mergeFiche({ evaluations: c.evaluations?.[sid] ?? [], grades: c.grades?.[sid] ?? {} }, fiche, () => makeId());
    c.evaluations = { ...(c.evaluations ?? {}), [sid]: merged.evaluations };
    c.grades = { ...(c.grades ?? {}), [sid]: merged.grades };
    report.evaluations += merged.added; report.grades += merged.filled; report.kept += merged.kept;
    const apps = readAppreciations(rename(app), { students: roster2 });
    Object.entries(apps?.comments ?? {}).forEach(([who, text]) => {
      const k = `${sid}:${who}`;
      if (clean(c.comments?.[k]?.text)) return; // appréciation déjà écrite : gardée
      c.comments = { ...(c.comments ?? {}), [k]: { text, validated: true } }; report.comments += 1;
    });
    const comps = parseComps(app.map((r) => clean(r?.[0])).find((t) => t.startsWith('Compétences travaillées')));
    if (comps.length && !(c.myComps?.[sid] ?? []).length) { c.myComps = { ...(c.myComps ?? {}), [sid]: comps }; report.comps += 1; }
    if (c.validated?.[sid] === undefined) c.validated = { ...(c.validated ?? {}), [sid]: true }; // fiche rendue = notes arrêtées
    report.fiches += 1;
  });
  const prevStudents = new Map((roster?.students ?? []).map((s) => [`${s.cls}|${nameOf(s)}`, s]));
  const nextStudents = students.filter((s) => s.cls && s.lastName).map((s) => {
    const k = `${s.cls}|${nameOf(s)}`;
    const specialties = [...new Set([...(s.specialties ?? []), ...(prevStudents.get(k)?.specialties ?? []), ...(spe.get(k) ?? [])])];
    return { cls: s.cls, ...(s.number ? { number: s.number } : {}), lastName: s.lastName, firstName: s.firstName ?? '', usualName: s.usualName ?? '', specialties };
  });
  // élèves déjà publiés mais absents de l'import : gardés (jamais d'effacement)
  const seen = new Set(nextStudents.map((s) => `${s.cls}|${nameOf(s)}`));
  prevStudents.forEach((s, k) => { if (!seen.has(k)) nextStudents.push(s); });
  return {
    roster: { ...(roster ?? {}), students: nextStudents, services, names, firsts: roster?.firsts ?? {}, owners: roster?.owners ?? {}, writers: roster?.writers ?? {}, sentAt: new Date().toISOString() },
    carnets: out, report,
  };
}
