// Emploi du temps en vigueur : celui importé (Importer et sauvegarder, gardé dans ce navigateur comme les
// élèves), sinon celui de la démonstration.
import { TIMETABLE } from './data/timetable.js';
import { loadImport } from './importStore.js';
import { demoOr } from './demoData.js';

import { subjectForClass } from './rules/timetableImport.js';

// emploi du temps importé avant la correction des spécialités : « Spé PC » en 3e redevient « Physique-Chimie »
// (une spécialité n'existe qu'en 1re et Terminale générales) ; calculé une fois par version de l'emploi du temps
let memo = { src: null, out: null };
export const fixTimetable = (tt) => (Array.isArray(tt) && tt.some((sl) => subjectForClass(sl.subject, sl.cls) !== sl.subject) ? tt.map((sl) => ({ ...sl, subject: subjectForClass(sl.subject, sl.cls) })) : tt);
export const importedTimetable = () => { const tt = loadImport()?.timetable ?? null; if (tt !== memo.src) memo = { src: tt, out: fixTimetable(tt) }; return memo.out; };
export const loadTimetable = () => importedTimetable() ?? demoOr(TIMETABLE, []); // en ligne sans import : aucun cours fictif
