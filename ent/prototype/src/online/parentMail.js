// Envoi des e-mails aux parents par la fonction du serveur (texte écrit par le serveur, Brevo).
import { supabase, ONLINE, FN_COMPTES } from './client.js';
import { loadProfiles } from '../profilesStore.js';
import { guardianEmails, absencesByStudent } from '../rules/parentMail.js';
import { today } from '../clock.js';
import { activeSite } from '../site.js';

/** Appelle la fonction ; renvoie {} ou { error } (message lisible). */
export async function sendParentMail(body) {
  if (!ONLINE) return { error: 'Démonstration : rien n\'est envoyé.' };
  const { data, error } = await supabase.functions.invoke(FN_COMPTES, { body: { ...body, site: activeSite() } });
  let msg = data?.error;
  if (error && !msg) { try { msg = (await error.context?.json())?.error; } catch { /* rien */ } }
  return error || data?.error ? { error: msg ?? 'Envoi impossible pour l\'instant.' } : { already: Boolean(data?.already) };
}

/** Absences et retards que l'ENT vient de signaler aux familles (8 h, 14 h, 17 h) : un e-mail par élève. */
export async function mailAbsences(rows) {
  if (!ONLINE || !rows?.length) return 0;
  const profiles = loadProfiles(); let n = 0;
  for (const g of absencesByStudent(rows, today())) {
    const { emails, cls } = guardianEmails(g.student, profiles);
    if (!emails.length) continue;
    const r = await sendParentMail({ action: 'absences', to: emails, student: g.student, cls, items: g.items });
    if (r.error && /pas encore réglé|mise à jour 2[39]0/.test(r.error)) return n; // Brevo pas encore réglé : on s'arrête là
    if (!r.error && !r.already) n += 1;
  }
  return n;
}
