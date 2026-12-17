// Un carnet range les notes par « classe|matière » (ex. « 5e|Physique-Chimie »). Une spécialité n'existe qu'en
// 1re et Terminale générales : une fiche qui portait par erreur « Spécialité Physique-Chimie » en 5e a laissé des
// notes sous « 5e|Spécialité Physique-Chimie ». À la lecture, elles sont reprises sous « 5e|Physique-Chimie »
// (la matière de la liste des classes), sans rien écraser.
import { subjectForClass } from './timetableImport.js';
import { activeSite } from '../site.js';

const KEY = /^([^|]+)\|([^:|]+)(:.*)?$/;
const isEmpty = (v) => v == null || (Array.isArray(v) ? !v.length : typeof v === 'object' && !Object.keys(v).length);

/** Réunit deux valeurs : listes (par id), fiches (champ par champ) ; la première garde la priorité. */
export function mergeKeep(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) { const ids = new Set(a.map((x) => x?.id ?? JSON.stringify(x))); return [...a, ...b.filter((x) => !ids.has(x?.id ?? JSON.stringify(x)))]; }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const out = { ...b }; Object.entries(a).forEach(([k, v]) => { out[k] = k in b ? mergeKeep(v, b[k]) : v; }); return out;
  }
  return isEmpty(a) ? b : a;
}
/** Liste des classes envoyée avant la correction : « Spécialité X » ramenée à X hors 1re et Terminale générales. */
export function normalizeRosterSubjects(roster) {
  if (!roster?.services) return roster;
  const services = Object.fromEntries(Object.entries(roster.services).map(([id, list]) => {
    const regroup = {};
    (list ?? []).forEach((sv) => (sv.classes ?? []).forEach((c) => { const sub = subjectForClass(sv.subject, c); const cur = (regroup[sub] ??= []); if (!cur.includes(c)) cur.push(c); }));
    return [id, Object.entries(regroup).map(([subject, classes]) => ({ ...(list.find((x) => x.subject === subject) ?? {}), subject, classes }))];
  }));
  const timetable = roster.timetable?.map((sl) => ({ ...sl, subject: subjectForClass(sl.subject, sl.cls) }));
  return { ...roster, services, ...(timetable ? { timetable } : {}) };
}

/** Fiches des agents : une « Spécialité X » donnée à une classe hors 1re/Terminale générales devient X pour cette classe. */
export function normalizeFiches(fiches = {}) {
  let changed = false;
  const out = Object.fromEntries(Object.entries(fiches).map(([id, f]) => {
    if (!Array.isArray(f?.services)) return [id, f];
    const by = new Map();
    f.services.forEach((sv) => (sv.classes ?? []).forEach((c) => {
      const sub = subjectForClass(sv.subject, c); if (sub !== sv.subject) changed = true;
      const cur = by.get(sub) ?? { ...sv, subject: sub, classes: [] }; if (!cur.classes.includes(c)) cur.classes.push(c); by.set(sub, cur);
    }));
    f.services.filter((sv) => !(sv.classes ?? []).length).forEach((sv) => { if (!by.has(sv.subject)) by.set(sv.subject, sv); });
    return [id, { ...f, services: [...by.values()] }];
  }));
  return changed ? out : fiches;
}

/**
 * Tana : droit et économie sont deux matières, aussi en Terminale STMG. Une version précédente rangeait à la lecture
 * les devoirs de « Droit » sous « Économie » (partie Droit) : ils retournent sous « Droit », avec leurs notes ;
 * un devoir déjà présent sous « Droit » (même date, même intitulé) n'est pas recopié, rien n'est écrasé.
 */
export function splitTanaDroit(carnet) {
  const evs = carnet?.evaluations; if (!evs) return carnet;
  let out = null;
  Object.keys(evs).forEach((k) => {
    const m = /^(.*stmg.*)\|[ÉE]conomie$/i.exec(k); if (!m || !/^(terminale|tle)/i.test(m[1])) return;
    const moved = (evs[k] ?? []).filter((e) => e?.part === 'DROIT'); if (!moved.length) return;
    out ??= { ...carnet, evaluations: { ...evs }, grades: { ...(carnet.grades ?? {}) } };
    const dk = `${m[1]}|Droit`;
    const dEvs = [...(out.evaluations[dk] ?? [])];
    const same = (a, b) => a.date === b.date && String(a.title ?? '').trim().toLowerCase() === String(b.title ?? '').trim().toLowerCase();
    const target = {}; // id du devoir sous Économie → id sous Droit
    moved.forEach((e) => {
      const ex = dEvs.find((d) => same(d, e));
      if (ex) target[e.id] = ex.id;
      else { const { part, ...rest } = e; dEvs.push(rest); target[e.id] = e.id; }
    });
    out.evaluations[k] = out.evaluations[k].filter((e) => e?.part !== 'DROIT');
    out.evaluations[dk] = dEvs;
    const eg = { ...(out.grades[k] ?? {}) }; const dg = { ...(out.grades[dk] ?? {}) };
    Object.entries(eg).forEach(([who, byEv]) => {
      if (!byEv || typeof byEv !== 'object') return;
      const keep = {}; let d = dg[who] ? { ...dg[who] } : null;
      Object.entries(byEv).forEach(([id, v]) => {
        if (!(id in target)) { keep[id] = v; return; }
        d ??= {};
        if (d[target[id]] == null || d[target[id]] === '') d[target[id]] = v;
      });
      eg[who] = keep; if (d) dg[who] = d;
    });
    out.grades[k] = eg; out.grades[dk] = dg;
    // compétences : celles de Droit, recopiées sous Économie à la lecture, en sont retirées
    const dc = out.myComps?.[dk]; const ec = out.myComps?.[k];
    if (Array.isArray(dc) && Array.isArray(ec) && dc.length) {
      const set = new Set(dc.map((c) => JSON.stringify(c)));
      const rest = ec.filter((c) => !set.has(JSON.stringify(c)));
      if (rest.length && rest.length !== ec.length) out.myComps = { ...out.myComps, [k]: rest };
    }
  });
  return out ?? carnet;
}

export function fixSpecialtyKeys(carnet, site = activeSite()) {
  if (!carnet || typeof carnet !== 'object') return carnet;
  if (site === 'TANA') carnet = splitTanaDroit(carnet);
  let changed = false;
  const out = { ...carnet };
  Object.entries(carnet).forEach(([field, map]) => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return;
    let next = null;
    Object.keys(map).forEach((k) => {
      const m = KEY.exec(k); if (!m) return;
      const sub = subjectForClass(m[2], m[1], site); if (sub === m[2]) return;
      const nk = `${m[1]}|${sub}${m[3] ?? ''}`;
      next ??= { ...map };
      // les deux existent (saisies sous les deux noms) : réunies, rien n'est écrasé
      // devoirs venus de « Droit » seul : partie Droit (4 devoirs de droit + 4 d'économie en Terminale STMG)
      const moved = field === 'evaluations' && Array.isArray(map[k]) && /^droit$/i.test(m[2].trim()) ? map[k].map((e) => (e.part ? e : { ...e, part: 'DROIT' })) : map[k];
      next[nk] = isEmpty(next[nk]) ? moved : mergeKeep(next[nk], moved); delete next[k];
    });
    if (next) { out[field] = next; changed = true; }
  });
  return changed ? out : carnet;
}
