// E-mails aux parents (Brevo, par la fonction du serveur) : ce qui part, calculé ici sans rien envoyer.
import { validEmail } from './signatures.js';

const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/** Adresses des responsables d'un élève (fiche élève), deux au plus, et sa classe. */
export function guardianEmails(name, profiles = []) {
  const p = profiles.find((x) => fold(`${x.lastName} ${x.firstName}`) === fold(name));
  const emails = [...new Set((p?.guardians ?? []).map((g) => String(g?.email ?? '').trim().toLowerCase()).filter(validEmail))].slice(0, 2);
  return { emails, cls: p?.cls ?? '' };
}

/**
 * Absences et retards à envoyer : regroupés par élève, seulement ceux des 3 derniers jours (jamais l'historique),
 * jamais les lignes du relevé papier. Renvoie [{ student, items: [{ id, date, kind, slot, justified }] }].
 */
export function absencesByStudent(rows = [], today) {
  const from = new Date(`${today}T12:00:00Z`); from.setUTCDate(from.getUTCDate() - 3);
  const min = from.toISOString().slice(0, 10);
  const by = new Map();
  rows.filter((r) => !r.paper && r.id && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) && r.date >= min && r.date <= today && ['ABSENCE', 'RETARD'].includes(r.kind))
    .forEach((r) => { const k = fold(r.student); if (!by.has(k)) by.set(k, { student: r.student, items: [] }); by.get(k).items.push({ id: String(r.id), date: r.date, kind: r.kind, slot: String(r.slot ?? ''), justified: Boolean(r.justified) }); });
  return [...by.values()];
}
