// Mode en ligne : la version installable est reliée au projet Supabase de l'école (voir .env.app).
// Le prototype de démonstration (claude.ai) n'a pas ces réglages et reste hors ligne, avec ses exemples.
import { createClient } from '@supabase/supabase-js';

const ENV = import.meta.env ?? {}; // absent hors de Vite (tests sous Node)
const URL = ENV.VITE_SUPABASE_URL;
const KEY = ENV.VITE_SUPABASE_KEY;
export const ONLINE = Boolean(URL && KEY);
// nom de la fonction serveur des comptes dans Supabase (« comptes » par défaut)
export const FN_COMPTES = ENV.VITE_FN_COMPTES || 'comptes';
export const supabase = ONLINE ? createClient(URL, KEY, { auth: { persistSession: true, storageKey: 'ent-auth', detectSessionInUrl: true } }) : null;

// rôle de la base → profil de l'application
const PROFILE_OF = { DIRECTION: 'DIRECTION', BUREAU: 'BUREAU', VIE_SCOLAIRE: 'VIE_SCOLAIRE', PROFESSEUR: 'ENSEIGNANT', PARENT: 'PARENT', ELEVE: 'ELEVE' };
const RANK = ['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE', 'PROFESSEUR', 'PARENT', 'ELEVE'];

/** Message de blocage après plusieurs codes faux. */
export const blockedText = (min) => `Trop de codes faux avec cet identifiant : réessayez dans ${min} minute${min > 1 ? 's' : ''}, ou demandez un nouveau code à la Direction.`;

/** Connexion par identifiant + code ; message unique en cas d'échec (on ne dit pas lequel des deux est faux). */
export async function signIn(login, code) {
  const fail = new Error('Identifiant ou code incorrect.');
  const l = login.trim().toLowerCase();
  // le serveur ne donne l'adresse du compte que si le code est juste (100_connexion.sql) ; codes faux sur un même
  // identifiant : 3 → 1 minute de blocage, 4 → 5 minutes, 5 → bloqué jusqu'au nouveau code donné par la Direction
  // (140_connexion_progressive.sql ; Direction : 15 minutes).
  let { data: email, error } = await supabase.rpc('ent_login_check', { p_login: l, p_code: code });
  const tooMany = String(email ?? '').match(/^TROP_ESSAIS\s*(\d+)?/) ?? (error && String(error.message ?? '').match(/TROP_ESSAIS\s*(\d+)?/));
  if (email === 'BLOQUE' || (error && /BLOQUE/.test(error.message ?? ''))) throw new Error('Identifiant bloqué après 5 codes faux : demandez un nouveau code à la Direction.');
  if (tooMany) throw new Error(blockedText(tooMany[1] ? Number(tooMany[1]) : 15));
  // fonction absente du serveur (mise à jour 100 pas installée) : ancienne méthode
  if (error && error.code === 'PGRST202') ({ data: email, error } = await supabase.rpc('ent_login_email', { p_login: l }));
  if (error) {
    // réseau coupé : message simple ; erreur du serveur : son code, pour que la Direction puisse la signaler
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false || /fetch|network/i.test(error.message ?? '');
    throw new Error(offline ? 'Pas de connexion internet : vérifiez le réseau et réessayez.' : `Connexion impossible pour le moment (erreur du serveur ${error.code ?? ''} : ${String(error.message ?? '').slice(0, 80)}). Signalez-la à la Direction.`);
  }
  if (!email) throw fail;
  const res = await supabase.auth.signInWithPassword({ email, password: code });
  if (res.error) throw fail;
}

/** « Code oublié » : lien envoyé à l'adresse du compte (même réponse si l'identifiant est inconnu). */
export async function forgotCode(login) {
  const l = login.trim().toLowerCase(); const redirectTo = window.location.href.split('#')[0];
  // par la fonction des comptes : l'adresse n'est jamais renvoyée au navigateur
  const { data, error } = await supabase.functions.invoke(FN_COMPTES, { body: { action: 'forgot', login: l, redirectTo } });
  if (!error && data?.ok) return;
  // fonction pas encore mise à jour : ancienne méthode (tant que 100_connexion.sql n'est pas lancé)
  const { data: email } = await supabase.rpc('ent_login_email', { p_login: l });
  if (email && !/\.invalid$/.test(email)) await supabase.auth.resetPasswordForEmail(email, { redirectTo });
}

/** Espace choisi sur cet appareil par une personne qui a plusieurs rôles. */
export const espaceKey = (id) => `ent-espace:${id}`;
/** La personne connectée : identité, rôle principal, code à changer ? */
export async function loadAccount() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase.from('app_user').select('id, first_name, last_name, login, must_change_code, user_role(role, title)').eq('auth_uid', user.id).maybeSingle();
  if (error) return { failed: true, message: error.message }; // base injoignable ou refus : ce n'est pas un compte incomplet
  if (!data) return { orphan: true, email: user.email };
  const roles = (data.user_role ?? []).map((r) => r.role).sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b));
  // sites permis (90_sites.sql) ; avant cette mise à jour du serveur : Tamatave seulement
  const sites = await supabase.rpc('ent_my_sites').then(({ data: s, error: e }) => (e || !Array.isArray(s) ? ['TMV'] : s), () => ['TMV']);
  return {
    sites,
    id: data.id, login: data.login, name: `${data.first_name} ${data.last_name}`.trim(), mustChange: data.must_change_code,
    role: roles[0] ?? null, profile: PROFILE_OF[roles[0]] ?? null, title: data.user_role?.find((r) => r.role === roles[0])?.title ?? null,
    // plusieurs rôles (ex. secrétariat et professeur) : la personne choisit son espace (espaceKey)
    profiles: [...new Set(roles.map((r) => PROFILE_OF[r]).filter(Boolean))],
  };
}

/** Nouveau code (première connexion ou lien « code oublié »). */
export async function setCode(code) {
  const { error } = await supabase.auth.updateUser({ password: code });
  if (error) throw new Error(/weak|short|least/i.test(error.message) ? 'Code trop simple : au moins 8 caractères, avec des lettres et des chiffres.' : 'Le code n\'a pas pu être changé. Réessayez.');
  await supabase.rpc('ent_code_changed');
}

export const signOut = () => supabase.auth.signOut();

/** Règle du code : 8 caractères au moins, lettres et chiffres. */
export const codeErrors = (code, again) => [
  ...(code.length < 8 ? ['Au moins 8 caractères.'] : []),
  ...(!/[A-Za-z]/.test(code) || !/\d/.test(code) ? ['Des lettres et des chiffres.'] : []),
  ...(again !== undefined && code !== again ? ['Les deux saisies ne sont pas identiques.'] : []),
];
