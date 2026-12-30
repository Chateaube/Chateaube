import { supabase } from './client.js';

// ENT en réaménagement, le temps d'une modification (mise à jour 280) : la base refuse tout compte hors Direction (erreur ENT_FERME) ;
// ici, on lit l'état pour afficher la page « L'ENT est en réaménagement » à la place de l'application.
const lire = (d) => ({ closed: d?.closed === true, reopen: typeof d?.reopen === 'string' ? d.reopen : null });

/** État annoncé par le serveur ; `installed: false` si la mise à jour 280 manque ; sans réponse, null. */
export async function fermeture() {
  try {
    // réseau lent : on n'attend pas plus de 5 secondes (le serveur refuse de toute façon les comptes hors Direction)
    const { data, error } = await Promise.race([supabase.rpc('ent_fermeture_etat'), new Promise((r) => { setTimeout(() => r({ error: { code: 'LENT' } }), 5000); })]);
    if (error) return error.code === 'PGRST202' ? { closed: false, reopen: null, installed: false } : null;
    return { ...lire(data), installed: data !== null };
  } catch { return null; }
}

/** Fermer ou rouvrir (Direction seulement, vérifié par le serveur). */
export async function reglerFermeture(closed, reopen = null) {
  const { data, error } = await supabase.rpc('ent_fermeture_regler', { p_closed: closed, p_reopen: closed && reopen ? reopen : null });
  if (error) throw new Error(error.message);
  const f = { ...lire(data), installed: true };
  try { window.dispatchEvent(new CustomEvent('ent-fermeture', { detail: f })); } catch { /* hors navigateur */ }
  return f;
}
