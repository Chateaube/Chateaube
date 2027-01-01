// Documents partagés en ligne (table ent_doc) : la liste des classes publiée par la Direction (« roster ») et
// le carnet de notes de chaque professeur. Toute écriture est d'abord gardée sur l'appareil (« en attente »)
// puis envoyée ; en cas d'échec (pas de réseau), elle repart toute seule dès que possible. Rien n'est perdu
// tant que l'appareil n'a pas confirmé l'envoi.
import { activeCarnets } from '../rules/tanaLink.js';
import { supabase, ONLINE } from './client.js';
import { siteLocalKeys, activeSite } from '../site.js';
import { merge3 } from './shared.js';
import { fixSpecialtyKeys, normalizeRosterSubjects } from '../rules/carnetSpecialty.js';

const PENDING = (key) => `ent-pending-${key}`;
const listeners = new Set();
const state = {}; // key → { status: 'saved' | 'pending' | 'error', at }

export const syncState = (key) => state[key] ?? null;
export function onSync(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = (key, s) => { state[key] = s; listeners.forEach((fn) => fn(key, s)); };

// Tana : notes, conseils, bulletins… rangés à part, avec les données partagées du site (« partage:TANA:doc:… »,
// règles de 90_sites.sql : Direction, secrétariat et vie scolaire de Tana). Tamatave : documents habituels.
const TANA_DOC = 'partage:TANA:doc:';
const onTana = () => activeSite() === 'TANA';
export const serverKey = (key) => (onTana() ? TANA_DOC + key : key);
const KIND_PREFIX = { CARNET: 'carnet:', CONSEIL: 'conseil:', ORIENTATION: 'orientation:', ELEVE: 'eleve:', PRISE: 'prise:' };

/** Lit un document sur le serveur ; null s'il n'existe pas ; lève une erreur si le serveur ne répond pas. */
export async function fetchDoc(key) {
  const { data, error } = await supabase.from('ent_doc').select('value, updated_at').eq('key', serverKey(key)).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { value: key.startsWith('carnet:') ? fixSpecialtyKeys(data.value) : key === 'roster' ? normalizeRosterSubjects(data.value) : data.value, at: data.updated_at } : null;
}

/** Tous les documents d'un type (Direction, secrétariat : tous les carnets). */
export async function fetchDocs(kind) {
  if (onTana()) {
    const pre = KIND_PREFIX[kind] ?? `${kind.toLowerCase()}:`;
    const { data, error } = await supabase.from('ent_doc').select('key, value, updated_at').eq('kind', 'PARTAGE').like('key', `${TANA_DOC}${pre}%`);
    if (error) throw new Error(error.message);
    const rows = (data ?? []).map((d) => { const key = d.key.slice(TANA_DOC.length); return { ...d, key, owner: kind === 'CARNET' ? key.slice(pre.length) : null }; });
    if (kind !== 'CARNET') return rows;
    const { data: ro } = await supabase.from('ent_doc').select('links:value->links').eq('key', `${TANA_DOC}roster`).maybeSingle();
    return activeCarnets(rows, ro?.links).map((d) => ({ ...d, value: fixSpecialtyKeys(d.value) }));
  }
  const { data, error } = await supabase.from('ent_doc').select('key, owner, value, updated_at').eq('kind', kind);
  if (error) throw new Error(error.message);
  return kind === 'CARNET' ? (data ?? []).map((d) => ({ ...d, value: fixSpecialtyKeys(d.value) })) : data ?? [];
}

/** Écriture gardée en attente sur l'appareil (si elle n'est pas encore confirmée). */
export function pendingOf(key) {
  try { return JSON.parse(localStorage.getItem(PENDING(key))) ?? null; } catch { return null; }
}
const keepPending = (key, doc) => { try { localStorage.setItem(PENDING(key), JSON.stringify(doc)); return true; } catch { return false; } };
const dropPending = (key, stamp) => { try { if (pendingOf(key)?.stamp === stamp) localStorage.removeItem(PENDING(key)); } catch { /* rien */ } };

// Carnets : dernière version connue de cet appareil (lue au chargement, puis envoyée). À l'envoi, on fusionne
// avec ce qui est sur le serveur : si la Direction saisit « à la place » d'un professeur pendant que lui saisit
// aussi, les notes des deux sont gardées (avant : le dernier qui enregistrait remplaçait tout le carnet).
const bases = {};
export const setBase = (key, value) => { bases[key] = value; };
const timers = {};
const inflight = {};
/** Enregistre : tout de suite sur l'appareil, puis sur le serveur (regroupé : une seconde après la dernière frappe). */
export function saveDoc(key, kind, owner, value, { delay = 1000 } = {}) {
  const doc = { key, kind, owner, value, stamp: Date.now() };
  keepPending(key, doc);
  emit(key, { status: 'pending', at: null });
  clearTimeout(timers[key]);
  timers[key] = setTimeout(() => push(key), delay);
}

// ligne du serveur : à Tana, rangée avec les données partagées du site
const row = (doc, value) => (onTana() ? { key: serverKey(doc.key), kind: 'PARTAGE', owner: null, value } : { key: doc.key, kind: doc.kind, owner: doc.owner, value });
/** Ligne prête pour ent_doc (écriture directe) : à Tana, rangée avec les données du site. */
export const docRow = (key, kind, owner, value) => row({ key, kind, owner }, value);
async function push(key) {
  const doc = pendingOf(key);
  if (!doc || !ONLINE) return;
  if (inflight[key]) { timers[key] = setTimeout(() => push(key), 800); return; }
  inflight[key] = true;
  try {
    if (key in bases) {
      // fusion avec la version du serveur, écrite seulement si personne n'a écrit entre-temps (sinon on recommence)
      let done = false;
      for (let attempt = 0; attempt < 5 && !done; attempt += 1) {
        const cur = await fetchDoc(key);
        const value = cur ? merge3(bases[key], doc.value, cur.value) : doc.value;
        const q = cur
          ? supabase.from('ent_doc').update({ value }).eq('key', serverKey(key)).eq('updated_at', cur.at).select('key')
          : supabase.from('ent_doc').insert(row(doc, value)).select('key');
        const { data, error } = await q;
        if (error && !/duplicate|23505/i.test(`${error.code} ${error.message}`)) throw new Error(error.message);
        done = !error && data?.length > 0;
      }
      if (!done) throw new Error('le carnet change sans arrêt sur le serveur ; nouvel essai');
      bases[key] = doc.value; // la prochaine saisie de cet appareil part de ce qu'il a envoyé
    } else {
      const { error } = await supabase.from('ent_doc').upsert(row(doc, doc.value));
      if (error) throw new Error(error.message);
    }
    dropPending(key, doc.stamp);
    emit(key, { status: pendingOf(key) ? 'pending' : 'saved', at: new Date() });
    if (pendingOf(key)) timers[key] = setTimeout(() => push(key), 300);
  } catch (e) {
    emit(key, { status: 'error', at: null, message: e.message });
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => push(key), 15000); // nouvel essai dans 15 secondes
  } finally { inflight[key] = false; }
}

/** Renvoie tout ce qui attend sur cet appareil (au démarrage, au retour du réseau). */
export function flushAll() {
  try { return Promise.all(siteLocalKeys().filter((k) => k.startsWith('ent-pending-')).map((k) => push(k.slice('ent-pending-'.length)))); } catch { return Promise.resolve(); }
}
export const hasPending = () => { try { return siteLocalKeys().some((k) => k.startsWith('ent-pending-')); } catch { return false; } };

if (typeof window !== 'undefined' && ONLINE) {
  window.addEventListener('online', flushAll);
  setInterval(flushAll, 60000);
  window.addEventListener('beforeunload', (e) => { if (hasPending()) { e.preventDefault(); e.returnValue = ''; } });
}
