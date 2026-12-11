// Un carnet range les notes par « classe|matière » (ex. « 5e|Physique-Chimie »). Une spécialité n'existe qu'en
// 1re et Terminale générales : une fiche qui portait par erreur « Spécialité Physique-Chimie » en 5e a laissé des
// notes sous « 5e|Spécialité Physique-Chimie ». À la lecture, elles sont reprises sous « 5e|Physique-Chimie »
// (la matière de la liste des classes), sans rien écraser.
import { subjectForClass } from './timetableImport.js';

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

export function fixSpecialtyKeys(carnet) {
  if (!carnet || typeof carnet !== 'object') return carnet;
  let changed = false;
  const out = { ...carnet };
  Object.entries(carnet).forEach(([field, map]) => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return;
    let next = null;
    Object.keys(map).forEach((k) => {
      const m = KEY.exec(k); if (!m) return;
      const sub = subjectForClass(m[2], m[1]); if (sub === m[2]) return;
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
