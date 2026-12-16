// Absences et retards d'un élève pour le trimestre choisi (bulletins, conseil) : 1er trimestre = reprise du relevé
// papier ; ensuite = ce qui est saisi dans l'ENT ce trimestre-là (appel des professeurs, billets, retards constatés).
import { absenceTotals } from './rules/absenceCarry.js';
import { countedFor } from './rules/absenceTicket.js';
import { loadAttendance } from './attendanceStore.js';
import { termById } from './rules/terms.js';
import { TERM } from './termState.js';

export function termAbsences(name, termId = TERM.id) {
  const t = termById(termId);
  return t.id === 'T1' ? absenceTotals(name) : absenceTotals(name, countedFor(name, loadAttendance(), t), { students: {} });
}
