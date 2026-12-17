// Certificats de scolarité demandés en ligne par les élèves (mise à jour 220 du serveur : documents « DEMANDE »).
// L'élève crée la demande (à retirer au secrétariat, ou par e-mail) ; la Direction et le secrétariat du site la
// voient, le premier qui clique « Je m'en occupe » la prend ; l'élève suit où elle en est.
import { supabase, ONLINE } from './client.js';
import { activeSite } from '../site.js';

export const STATUS_TEXT = {
  NOUVELLE: 'Envoyée, en attente',
  EN_COURS: 'Prise en charge par le secrétariat',
  PRETE: 'Prêt : à retirer au secrétariat',
  REMISE: 'Remis',
  ENVOYEE: 'Envoyé par e-mail',
  REFUSEE: 'Non retenue',
};
export const OPEN = ['NOUVELLE', 'EN_COURS'];
const prefix = () => (activeSite() === 'TANA' ? 'partage:TANA:' : '');
const CACHE = 'ent-demandes-eleves-cache'; // copie locale (cet appareil) pour les notifications

/** Valeur d'une nouvelle demande (vérifiée ici ; le serveur refuse le reste). */
export function newCertRequest({ me, delivery, email = '', reason = '', now = new Date().toISOString() }) {
  return {
    type: 'CERTIFICAT', status: 'NOUVELLE', createdAt: now,
    lastName: String(me.lastName ?? '').slice(0, 80), firstName: String(me.firstName ?? '').slice(0, 80), cls: String(me.cls ?? '').slice(0, 40),
    delivery: delivery === 'EMAIL' ? 'EMAIL' : 'PAPIER',
    email: delivery === 'EMAIL' ? String(email).trim().slice(0, 120) : '',
    reason: String(reason).trim().slice(0, 200),
  };
}

/** Élève : envoie la demande. Renvoie { error } (message lisible) ou {}. */
export async function sendCertRequest(accountId, value) {
  if (!ONLINE) return { error: 'Démonstration : rien n\'est envoyé.' };
  const key = `${prefix()}demande:${accountId}:${Date.now().toString(36)}`;
  const { error } = await supabase.from('ent_doc').insert({ key, kind: 'DEMANDE', owner: accountId, value });
  if (!error) return {};
  return { error: /row-level|policy|violates/i.test(error.message) ? 'Tu as déjà 3 demandes en cours : attends qu\'elles soient traitées.' : /kind_check/.test(error.message) ? 'Pas encore ouvert : la Direction doit installer la mise à jour 220.' : 'Envoi impossible pour l\'instant. Réessaie plus tard.' };
}

/** Élève : ses demandes ; personnel : celles de son site (le serveur filtre). Les plus récentes d'abord. */
export async function loadCertRequests() {
  if (!ONLINE) return [];
  const { data, error } = await supabase.from('ent_doc').select('key, owner, value, updated_at').eq('kind', 'DEMANDE').like('key', `${prefix()}demande:%`);
  if (error) return [];
  // « at » : version du serveur (pour ne pas écraser le changement d'un collègue) ; « createdAt » : date de la demande
  const list = (data ?? []).map((d) => ({ ...d.value, key: d.key, owner: d.owner, at: d.updated_at })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  try { localStorage.setItem(CACHE, JSON.stringify(list.filter((r) => OPEN.includes(r.status)).map((r) => ({ key: r.key, status: r.status, takenBy: r.takenBy ?? null })))); } catch { /* rien */ }
  return list;
}

/** Demandes ouvertes connues de cet appareil (dernière lecture) : pour les notifications. */
export function cachedOpenRequests() {
  try { return JSON.parse(localStorage.getItem(CACHE)) ?? []; } catch { return []; }
}

/**
 * Personnel : fait avancer une demande, seulement si personne ne l'a changée entre-temps (le premier qui
 * s'en occupe la garde). Renvoie true si c'est enregistré.
 */
export async function updateCertRequest(r, patch) {
  if (!ONLINE) return false;
  const { key, owner, at, ...value } = r;
  const { data, error } = await supabase.from('ent_doc').update({ value: { ...value, ...patch } }).eq('key', key).eq('updated_at', at).select('key');
  return !error && (data ?? []).length === 1;
}

/** « Je m'en occupe » : seulement si la demande est encore nouvelle. */
export const takeCertRequest = (r, by) => (r.status === 'NOUVELLE' ? updateCertRequest(r, { status: 'EN_COURS', takenBy: by, takenAt: new Date().toISOString() }) : Promise.resolve(false));
