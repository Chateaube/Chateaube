// Un carnet range les notes par « classe|matière » (ex. « 5e|Physique-Chimie »). Une spécialité n'existe qu'en
// 1re et Terminale générales : une fiche qui portait par erreur « Spécialité Physique-Chimie » en 5e a laissé des
// notes sous « 5e|Spécialité Physique-Chimie ». À la lecture, elles sont reprises sous « 5e|Physique-Chimie »
// (la matière de la liste des classes), sans rien écraser.
import { subjectForClass } from './timetableImport.js';

const KEY = /^([^|]+)\|(Spécialité [^:]+)(:.*)?$/;
const isEmpty = (v) => v == null || (Array.isArray(v) ? !v.length : typeof v === 'object' && !Object.keys(v).length);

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
      if (isEmpty(next[nk])) { next[nk] = map[k]; delete next[k]; }
    });
    if (next) { out[field] = next; changed = true; }
  });
  return changed ? out : carnet;
}
