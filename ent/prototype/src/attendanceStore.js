// Absences et retards des élèves, partagés entre l'appel, la vie scolaire et le portail des familles
// (démonstration : gardés dans ce navigateur ; en production, table attendance + attendance_request).
import { ATTENDANCE } from './data/schoollife.js';
import { releveLates } from './rules/absenceCarry.js';
import { applyNotices } from './rules/parentNotice.js';

const KEY = 'ent-absences-eleves-v1';
export function loadAttendance() { try { return JSON.parse(localStorage.getItem(KEY)) ?? ATTENDANCE; } catch { return ATTENDANCE; } }
export function saveAttendance(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }

/** Retards pour les colles du passeport : ceux saisis dans l'ENT + ceux du relevé papier du 1er trimestre. */
export function latesForColles() { return [...loadAttendance(), ...releveLates()]; }

/** Envoi automatique aux parents (8 h, 14 h, 17 h) : renvoie les lignes qui viennent d'être signalées ([] : rien à faire). */
export function autoNotifyParents(now = new Date()) {
  const before = loadAttendance();
  const next = applyNotices(before, now);
  if (!next) return [];
  saveAttendance(next);
  try { window.dispatchEvent(new CustomEvent('ent-attendance')); } catch { /* hors navigateur */ }
  const was = new Set(before.filter((r) => r.notified).map((r) => r.id));
  return next.filter((r) => r.notified && !was.has(r.id));
}
