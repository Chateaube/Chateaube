// Enseignements de l'année (professeur, matières, classes) : liste importée par l'école, sinon ceux de l'emploi du
// temps. Les vrais noms viennent toujours de la base, après connexion : jamais du code (le dépôt est public).
import { loadImport } from './importStore.js';
import { demoOr } from './demoData.js';
import { ASSIGNMENTS } from './data/staffAssignments.js';
import { timetableAssignments } from './rules/teacherMatch.js';

/** Liste importée par l'école ; vide si elle n'existe pas (exemples inventés dans la démonstration). */
export const importedAssignments = () => { const l = loadImport()?.assignments; return l?.length ? l : demoOr(ASSIGNMENTS, []); };
/** La même, complétée par l'emploi du temps quand l'école n'a pas importé de liste. */
export const schoolAssignments = () => { const l = importedAssignments(); return l.length ? l : timetableAssignments(loadImport()?.timetable ?? []); };
/** Pour les listes de matières seulement (aucun nom affiché) : sans import, les matières habituelles. */
export const subjectSource = () => { const l = schoolAssignments(); return l.length ? l : ASSIGNMENTS; };
