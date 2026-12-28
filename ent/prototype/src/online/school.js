// Portail des élèves en ligne : ce que la Direction publie pour eux (« ecole ») et la fiche de chaque élève
// (« eleve:<id> »). Rien d'autre n'est lisible par un élève : ni les notes (17 décembre), ni les autres élèves.
import { fetchDoc, saveDoc } from './docs.js';
import { featureMode } from '../features.js';
import { setRemoteImport } from '../importStore.js';
import { writeStored } from '../persist.js';
import { setSheetOwner } from '../components/OrientationSheet.jsx';

/** Ce qui part pour les élèves : emploi du temps, changements, calendrier, événements (sauf ceux de l'équipe). */
export function buildSchool({ timetable = [], changes = [], calendar = null, events = [] }) {
  return {
    timetable: timetable.map(({ id, weekday, start, end, cls, subject, part, teacherId, room, week }) => ({ id, weekday, start, end, cls, subject, ...(part ? { part } : {}), teacherId, room: room ?? '', ...(week ? { week } : {}) })),
    changes,
    calendar,
    // heure réservée au personnel : les élèves ne reçoivent que la date
    events: events.filter((e) => e.agenda !== 'EQUIPE').map((e) => (e.staffTime ? (({ start, end, ...x }) => ({ ...x, allDay: true }))(e) : e)),
    sentAt: new Date().toISOString(),
  };
}

let me = null; let school = null; let news = null;
export const currentNews = () => news;
export const currentStudent = () => me;
export const currentSchool = () => school;

/** Au démarrage d'un compte élève : sa fiche, puis l'emploi du temps et le calendrier de l'école. */
export async function loadStudentContext(accountId) {
  const [mine, ecole, orient, vie] = await Promise.all([fetchDoc(`eleve:${accountId}`), fetchDoc('ecole'), fetchDoc(`orientation:${accountId}`), fetchDoc('ecole-vie').catch(() => null)]);
  news = vie?.value ?? null;
  me = mine?.value ? { id: accountId, ...mine.value } : null;
  school = ecole?.value ?? null;
  if (me) setRemoteImport({ students: [{ cls: me.cls, lastName: me.lastName, firstName: me.firstName, specialties: me.specialties ?? [] }], timetable: school?.timetable ?? [], importedAt: school?.sentAt ?? 'x' });
  if (me) setSheetOwner(`${me.lastName} ${me.firstName}`.trim(), accountId, orient?.value?.sheet ?? null);
  // agenda : événements et changements de cours publiés (cet appareil seulement)
  if (school) {
    writeStored('ent-s-evenements', school.events ?? []);
    try { localStorage.setItem('ent-changements-edt-v1', JSON.stringify(school.changes ?? [])); } catch { /* rien */ }
  }
  return { me, school };
}

/** Compte parent (mise à jour 270) : la fiche de chacun de ses enfants, l'emploi du temps et le calendrier. */
let kids = [];
export const currentChildren = () => kids;
export async function loadParentContext(accountId) {
  const [link, ecole, vie] = await Promise.all([fetchDoc(`parent:${accountId}`), fetchDoc('ecole'), fetchDoc('ecole-vie').catch(() => null)]);
  const ids = Array.isArray(link?.value?.children) ? link.value.children : [];
  const docs = await Promise.all(ids.map((id) => fetchDoc(`eleve:${id}`).catch(() => null)));
  kids = ids.map((id, i) => (docs[i]?.value ? { id, ...docs[i].value, statement: link.value.fees?.[id] ?? null } : null)).filter(Boolean);
  news = vie?.value ?? null;
  school = ecole?.value ?? null;
  setRemoteImport({ students: kids.map((k) => ({ cls: k.cls, lastName: k.lastName, firstName: k.firstName, specialties: k.specialties ?? [] })), timetable: school?.timetable ?? [], importedAt: school?.sentAt ?? 'x' });
  if (school) {
    writeStored('ent-s-evenements', school.events ?? []);
    try { localStorage.setItem('ent-changements-edt-v1', JSON.stringify(school.changes ?? [])); } catch { /* rien */ }
  }
  return { kids, school };
}

/** Personnel (hors Direction) : emploi du temps, changements et événements publiés, pour l'agenda. */
export async function loadSchoolForStaff(students = []) {
  const ecole = await fetchDoc('ecole').catch(() => null);
  school = ecole?.value ?? null;
  if (!school) return null;
  setRemoteImport({ students, timetable: school.timetable ?? [], importedAt: school.sentAt ?? 'x' });
  writeStored('ent-s-evenements', school.events ?? []);
  try { localStorage.setItem('ent-changements-edt-v1', JSON.stringify(school.changes ?? [])); } catch { /* rien */ }
  return school;
}

/* Rubriques des professeurs réglées par la Direction (Droits d'accès → Rubriques de l'école) : publiées dans
 * « ecole », que les professeurs lisent (leurs propres réglages restent ceux de l'appareil). */
export const TEACHER_FEATURES = ['appel', 'cahier-textes'];
export const schoolFeatures = (settings) => Object.fromEntries(TEACHER_FEATURES.map((id) => [id, featureMode(settings, id)]));
export const withSchoolFeatures = (s) => (school?.features ? { ...s, features: { ...(s.features ?? {}), ...school.features } } : s);
/** Direction : met à jour les rubriques publiées si elles ont changé (rien si l'école n'a pas encore été envoyée). */
export async function syncSchoolFeatures(settings) {
  const doc = await fetchDoc('ecole'); if (!doc?.value) return false;
  const features = schoolFeatures(settings);
  if (JSON.stringify(doc.value.features ?? {}) === JSON.stringify(features)) return false;
  saveDoc('ecole', 'ECOLE', null, { ...doc.value, features }, { delay: 0 });
  return true;
}
