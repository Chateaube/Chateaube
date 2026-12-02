// Liste des élèves verrouillée par la Direction : plus aucune modification des fiches (inscription, fusion, départ,
// suppression, réinscription, codes INE, import des élèves) tant qu'elle n'est pas déverrouillée.
// Partagé entre les postes de l'équipe (online/shared.js, groupe EQUIPE).
export const STUDENT_LOCK_KEY = 'ent-eleves-verrou-v1';
export const loadStudentLock = () => { try { return JSON.parse(localStorage.getItem(STUDENT_LOCK_KEY)); } catch { return null; } };
export const saveStudentLock = (v) => { try { if (v) localStorage.setItem(STUDENT_LOCK_KEY, JSON.stringify(v)); else localStorage.removeItem(STUDENT_LOCK_KEY); } catch { /* stockage indisponible */ } };
