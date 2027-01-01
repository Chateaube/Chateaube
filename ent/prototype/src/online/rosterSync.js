// Envoi automatique des classes aux professeurs (Direction, en ligne) : dès qu'un élève, une fiche d'agent
// ou l'emploi du temps change, la liste est recalculée et envoyée seule. Si elle retirerait un élève ou une
// classe à un professeur, rien ne part : la Direction confirme d'abord (les notes ne sont jamais effacées).
import { supabase } from './client.js';
import { fetchDoc } from './docs.js';
import { loadImport, saveImport, currentStudents } from '../importStore.js';
import { fixTimetable } from '../timetableStore.js';
import { normalizeFiches } from '../rules/carnetSpecialty.js';
import { readStored, writeStored } from '../persist.js';
import { computeRoster, rosterDiff, teacherLabel } from '../rules/rosterCompute.js';
import { CASH_ACCOUNTS } from '../components/CollectPayment.jsx';
import { activeSite } from '../site.js';

let pending = null; // { roster, fiches, diff }
export const pendingRoster = () => pending;
const tell = () => { try { window.dispatchEvent(new CustomEvent('ent-roster', { detail: pending })); } catch { /* hors navigateur */ } };

/** Recalcule et envoie si besoin. Renvoie 'same' | 'sent' | 'pending' | 'skip' | 'error'. */
export async function syncRoster({ confirm = false } = {}) {
  // la liste « roster » du serveur est celle de Tamatave : depuis Tana, rien n'est jamais envoyé (ni comparé)
  if (activeSite() !== 'TMV') { if (pending) { pending = null; tell(); } return 'skip'; }
  if (confirm && pending) return upload(pending.roster, pending.fiches, true);
  const students = currentStudents();
  if (!students.length) return 'skip'; // pas de liste d'élèves sur cet appareil : on ne touche à rien
  const [{ data: users, error }, doc] = await Promise.all([
    supabase.from('app_user').select('id, first_name, last_name, is_active, user_role(role)'),
    fetchDoc('roster').catch(() => undefined),
  ]);
  if (error || !users || doc === undefined) return 'error';
  const prev = doc?.value ?? null;
  // données d'avant la correction des spécialités : corrigées une fois pour toutes (emploi du temps, fiches)
  const imp0 = loadImport();
  if (imp0?.timetable && fixTimetable(imp0.timetable) !== imp0.timetable) saveImport({ ...imp0, timetable: fixTimetable(imp0.timetable) });
  const raw = readStored('ent-s-fiches-agents') ?? {}; const fiches = normalizeFiches(raw);
  if (fiches !== raw) writeStored('ent-s-fiches-agents', fiches);
  const isStaff = (u) => (u.user_role ?? []).some((r) => !['ELEVE', 'PARENT'].includes(r.role));
  const staff = users.filter((u) => u.is_active && isStaff(u)).map((u) => ({ id: u.id, name: `${u.first_name} ${u.last_name}`.trim(), first: teacherLabel(fiches[u.id], u), line: `${u.last_name} ${u.first_name}`.trim(), prof: (u.user_role ?? []).some((r) => r.role === 'PROFESSEUR') }));
  const departed = users.filter((u) => !u.is_active && isStaff(u)).map((u) => ({ id: u.id, name: `${u.first_name} ${u.last_name}`.trim(), first: teacherLabel(fiches[u.id], u) }));
  const arrivals = new Map([...CASH_ACCOUNTS].filter((a) => a.enrolledOn > '2026-09-01').map((a) => [a.id, a.enrolledOn]));
  const imp = loadImport();
  const { roster, fiches: merged, changedFiches } = computeRoster({ staff, students, fiches, slots: imp?.timetable ?? [], assignments: imp?.assignments ?? [], arrivals, prev, departed });
  const diff = rosterDiff(prev, roster);
  if (diff.same) { if (pending) { pending = null; tell(); } return 'same'; }
  // garde-fou : une liste soudain presque vide (appareil sans import complet) n'est jamais envoyée seule
  const tooSmall = prev?.students?.length >= 20 && roster.students.length * 2 < prev.students.length;
  if (diff.removedStudents.length || diff.removedClasses.length || tooSmall) {
    pending = { roster, fiches: changedFiches ? merged : null, diff: { ...diff, tooSmall } }; tell(); return 'pending';
  }
  return upload(roster, changedFiches ? merged : null, false);
}

async function upload(roster, fiches, confirmed) {
  const { error } = await supabase.from('ent_doc').upsert({ key: 'roster', kind: 'ROSTER', owner: null, value: { ...roster, sentAt: new Date().toISOString() } });
  if (error) return 'error';
  if (fiches) writeStored('ent-s-fiches-agents', fiches);
  if (confirmed || pending) { pending = null; tell(); }
  return 'sent';
}

/** Écarte les changements en attente (la Direction ne veut pas les envoyer pour l'instant). */
export function dismissPending() { if (pending) pending = { ...pending, hidden: true }; tell(); }
