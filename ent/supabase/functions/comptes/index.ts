// Fonction « comptes » (Supabase Edge Function) : la Direction crée les comptes du personnel, remet un
// code provisoire, désactive ou réactive un compte. Elle tourne sur le serveur de Supabase avec la clé
// secrète (jamais dans l'application) et vérifie à chaque appel que la personne connectée est la Direction.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ROLES = ['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE', 'PROFESSEUR', 'ELEVE']; // ELEVE : comptes du portail élève (créés par la Direction)
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// code provisoire lisible : sans 0/O, 1/l/I
const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint32Array(8)); let c = ''; r.forEach((n) => { c += a[n % a.length]; }); return /\d/.test(c) && /[a-z]/.test(c) ? c : newCode(); };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const body = await req.json();
    // « Code oublié » (sans être connecté) : le lien part à l'adresse du compte, qui n'est jamais montrée ; même
    // réponse que l'identifiant existe ou non (on ne révèle rien)
    if (body.action === 'forgot') {
      const login = String(body.login ?? '').trim().toLowerCase();
      const { data: u } = login ? await admin.from('app_user').select('email, is_active, auth_uid').eq('login', login).maybeSingle() : { data: null };
      if (u?.is_active && u.auth_uid && u.email && !/\.invalid$/.test(u.email)) {
        const pub = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
        const to = String(body.redirectTo ?? '');
        await pub.auth.resetPasswordForEmail(u.email, /^https:\/\//.test(to) ? { redirectTo: to } : undefined);
      }
      return reply({ ok: true });
    }
    // qui appelle ?
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return reply({ error: 'Connexion requise.' }, 401);
    const { data: me } = await admin.from('app_user').select('id, user_role(role)').eq('auth_uid', user.id).eq('is_active', true).maybeSingle();
    // Certificat de scolarité signé, envoyé par e-mail (Direction et secrétariat) avec Brevo. La clé Brevo et
    // l'adresse d'envoi sont dans les secrets de Supabase (BREVO_API_KEY, MAIL_FROM, MAIL_REPLY_TO), jamais
    // dans l'application. Seul un PDF part, avec un texte fixe : rien d'autre ne peut être envoyé par ici.
    if (body.action === 'certificat') {
      if (!me?.user_role?.some((r: { role: string }) => r.role === 'DIRECTION' || r.role === 'BUREAU')) return reply({ error: 'Réservé à la Direction et au secrétariat.' }, 403);
      const apiKey = Deno.env.get('BREVO_API_KEY'); const from = Deno.env.get('MAIL_FROM'); const replyTo = Deno.env.get('MAIL_REPLY_TO');
      if (!apiKey || !from) return reply({ error: 'L\'envoi par e-mail n\'est pas encore réglé (Brevo, secrets de Supabase).' }, 503);
      const to = String(body.to ?? '').trim().toLowerCase();
      if (!/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/.test(to) || to.length > 120) return reply({ error: 'Adresse e-mail invalide.' }, 400);
      const pdf = String(body.pdf ?? '');
      if (!pdf.startsWith('JVBERi0') || pdf.length > 3_000_000 || !/^[A-Za-z0-9+/=]+$/.test(pdf)) return reply({ error: 'Fichier PDF invalide.' }, 400);
      const student = String(body.student ?? '').replace(/[^\p{L}\p{N} '\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const code = String(body.code ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 20);
      const file = `certificat-scolarite-${fold(student) || 'eleve'}.pdf`;
      const html = `<p>Bonjour,</p><p>Veuillez trouver ci-joint le certificat de scolarité de <strong>${student}</strong>, signé numériquement par la Direction.</p>`
        + (code ? `<p>Code de vérification : <strong>${code}</strong> (l'établissement peut confirmer l'authenticité du document avec ce code).</p>` : '')
        + `<p>${replyTo ? 'Pour toute question, répondez simplement à ce message.' : 'Pour toute question, contactez le secrétariat.'}</p><p>Lycée Chateaubriand</p>`;
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: from, name: 'Lycée Chateaubriand' }, to: [{ email: to }], ...(replyTo ? { replyTo: { email: replyTo } } : {}),
          subject: `Certificat de scolarité — ${student}`, htmlContent: html, attachment: [{ content: pdf, name: file }] }),
      });
      if (!r.ok) return reply({ error: r.status === 401 ? 'Clé Brevo refusée : vérifiez BREVO_API_KEY.' : 'Brevo n\'a pas accepté l\'envoi (adresse d\'envoi ou domaine pas encore validés ?).' }, 502);
      return reply({ ok: true });
    }
    if (!me?.user_role?.some((r: { role: string }) => r.role === 'DIRECTION')) return reply({ error: 'Réservé à la Direction.' }, 403);

    if (body.action === 'create') {
      const first = String(body.first ?? '').trim(); const last = String(body.last ?? '').trim().toUpperCase();
      const role = String(body.role ?? ''); const email = String(body.email ?? '').trim().toLowerCase();
      if (!first || !last || !ROLES.includes(role)) return reply({ error: 'Prénom, nom et fonction obligatoires.' }, 400);
      if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return reply({ error: 'Adresse e-mail invalide.' }, 400);
      // identifiant (le même pour tous, voir rules/logins.js) : 2 premières lettres du nom, un point, le premier
      // prénom — « am.fara » ; homonyme : une lettre du nom de plus (« amb.fara »…), puis un chiffre
      // prénom d'usage (ex. « Fortuna ») s'il est donné, sinon le premier prénom
      // prénom d'usage en entier (« Ny Soa » → nysoa, pour éviter que tous les « Ny » se ressemblent)
      const f = fold(String(body.usual ?? '').trim()) || fold(first.split(/\s+/)[0]) || 'x'; const l = fold(last) || 'x';
      const { data: taken } = await admin.from('app_user').select('login').like('login', `%.${f}%`);
      const used = new Set((taken ?? []).map((t: { login: string }) => t.login));
      let login = '';
      for (let n = Math.min(2, l.length); n <= l.length && !login; n++) if (!used.has(`${l.slice(0, n)}.${f}`)) login = `${l.slice(0, n)}.${f}`;
      for (let i = 2; !login; i++) if (!used.has(`${l}.${f}${i}`)) login = `${l}.${f}${i}`;
      const code = newCode();
      const authEmail = email || `${login}@sans-email.ent-chateaubriand.invalid`;
      const created = await admin.auth.admin.createUser({ email: authEmail, password: code, email_confirm: true });
      if (created.error) return reply({ error: /already|registered|exists/i.test(created.error.message) ? 'Cette adresse e-mail a déjà un compte.' : 'Création impossible pour le moment.' }, 400);
      const { data: person, error } = await admin.from('app_user').insert({ email: authEmail, first_name: first, last_name: last, auth_provider: 'PASSWORD', auth_uid: created.data.user.id, login, must_change_code: true }).select('id').single();
      if (error) { await admin.auth.admin.deleteUser(created.data.user.id); return reply({ error: 'Création impossible : cette personne existe peut-être déjà.' }, 400); }
      // site du compte (90_sites.sql) : Tana pour l'Économe et le BVS de Tana ; sinon Tamatave (la Direction : les deux)
      const siteCode = role === 'DIRECTION' ? null : (body.site === 'TANA' ? 'TANA' : 'TMV');
      const { data: site } = siteCode ? await admin.from('site').select('id').eq('code', siteCode).maybeSingle() : { data: null };
      await admin.from('user_role').insert({ user_id: person.id, role, title: body.title || null, ...(site?.id ? { site_id: site.id } : {}) });
      return reply({ id: person.id, login, code });
    }
    if (body.action === 'reset' || body.action === 'active') {
      const { data: target } = await admin.from('app_user').select('id, auth_uid, login').eq('id', body.userId).maybeSingle();
      if (!target?.auth_uid) return reply({ error: 'Compte introuvable.' }, 404);
      if (body.action === 'reset') {
        const code = newCode();
        const r = await admin.auth.admin.updateUserById(target.auth_uid, { password: code });
        if (r.error) return reply({ error: 'Le code n\'a pas pu être remis.' }, 400);
        await admin.from('app_user').update({ must_change_code: true }).eq('id', target.id);
        return reply({ login: target.login, code });
      }
      if (target.id === me.id && !body.active) return reply({ error: 'Vous ne pouvez pas désactiver votre propre compte.' }, 400);
      await admin.auth.admin.updateUserById(target.auth_uid, { ban_duration: body.active ? 'none' : '876000h' });
      await admin.from('app_user').update({ is_active: Boolean(body.active) }).eq('id', target.id);
      return reply({ ok: true });
    }
    // suppression définitive : seulement un compte ÉLÈVE (jamais un compte du personnel)
    if (body.action === 'delete') {
      const { data: target } = await admin.from('app_user').select('id, auth_uid, user_role(role)').eq('id', body.userId).maybeSingle();
      if (!target) return reply({ error: 'Compte introuvable.' }, 404);
      const roles = (target.user_role ?? []).map((r: { role: string }) => r.role);
      if (!roles.length || roles.some((r: string) => r !== 'ELEVE')) return reply({ error: 'Seuls les comptes élèves peuvent être supprimés ici.' }, 400);
      await admin.from('ent_doc').delete().eq('owner', target.id);
      await admin.from('user_role').delete().eq('user_id', target.id);
      const { error } = await admin.from('app_user').delete().eq('id', target.id);
      if (error) return reply({ error: 'Suppression impossible : ce compte est utilisé ailleurs.' }, 400);
      if (target.auth_uid) await admin.auth.admin.deleteUser(target.auth_uid);
      return reply({ ok: true });
    }
    // adresse e-mail d'un compte (pour recevoir le lien « choisir mon code ») : jamais un compte de la Direction
    if (body.action === 'email') {
      const email = String(body.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return reply({ error: 'Adresse e-mail invalide.' }, 400);
      const { data: target } = await admin.from('app_user').select('id, auth_uid, user_role(role)').eq('id', body.userId).maybeSingle();
      if (!target?.auth_uid) return reply({ error: 'Compte introuvable.' }, 404);
      if ((target.user_role ?? []).some((r: { role: string }) => r.role === 'DIRECTION') && target.id !== me.id) return reply({ error: 'L\'adresse d\'un compte de la Direction se change par la personne elle-même.' }, 400);
      const r = await admin.auth.admin.updateUserById(target.auth_uid, { email, email_confirm: true });
      if (r.error) return reply({ error: /already|registered|exists/i.test(r.error.message) ? 'Cette adresse e-mail a déjà un compte.' : 'Adresse non enregistrée.' }, 400);
      await admin.from('app_user').update({ email }).eq('id', target.id);
      return reply({ ok: true });
    }
    return reply({ error: 'Action inconnue.' }, 400);
  } catch (_e) {
    return reply({ error: 'Erreur du serveur. Réessayez.' }, 500);
  }
});
