// Absences et retards d'un élève pour le trimestre des bulletins et du conseil : 1er trimestre = reprise du relevé
// papier ; ensuite = ce qui est saisi dans l'ENT ce trimestre-là (appel des professeurs, billets, retards constatés).
import { absenceTotals } from './rules/absenceCarry.js';
import { countedFor } from './rules/absenceTicket.js';
import { loadAttendance } from './attendanceStore.js';
import { bulletinTermAt } from './rules/terms.js';

export function termAbsences(name, today = new Date().toISOString().slice(0, 10)) {
  const t = bulletinTermAt(today);
  return t.id === 'T1' ? absenceTotals(name) : absenceTotals(name, countedFor(name, loadAttendance(), t), { students: {} });
}
