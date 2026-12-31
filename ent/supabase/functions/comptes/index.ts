// Fonction « comptes » (Supabase Edge Function) : la Direction crée les comptes du personnel, remet un
// code provisoire, désactive ou réactive un compte. Elle tourne sur le serveur de Supabase avec la clé
// secrète (jamais dans l'application) et vérifie à chaque appel que la personne connectée est la Direction.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ROLES = ['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE', 'PROFESSEUR', 'ELEVE', 'PARENT']; // ELEVE, PARENT : portails élève et parents (créés par la Direction)
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// code provisoire lisible : sans 0/O, 1/l/I
const newCode = (): string => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint32Array(8)); let c = ''; r.forEach((n) => { c += a[n % a.length]; }); return /\d/.test(c) && /[a-z]/.test(c) ? c : newCode(); };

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
        await pub.auth.resetPasswordForEmail(u.email, /^https:\/\/(www\.)?chateaubriand\.pro\//.test(to) ? { redirectTo: to } : undefined);
      }
      return reply({ ok: true });
    }
    // qui appelle ?
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return reply({ error: 'Connexion requise.' }, 401);
    const { data: me } = await admin.from('app_user').select('id, user_role(role, site_id)').eq('auth_uid', user.id).eq('is_active', true).maybeSingle();
    // site demandé, vérifié ici : un compte de Tana n'envoie rien au nom de Tamatave, et inversement (la Direction : les deux)
    const siteOf = body.site === 'TANA' ? 'TANA' : 'TMV';
    const { data: siteRow } = await admin.from('site').select('id').eq('code', siteOf).maybeSingle();
    const hasRole = (...roles: string[]) => (me?.user_role ?? []).some((r: { role: string; site_id: string | null }) => roles.includes(r.role) && (r.site_id === null || (!!siteRow && r.site_id === siteRow.id)));
    // un e-mail ne part qu'à une adresse déjà écrite dans l'ENT du même site (fiche élève, demande…) : mise à jour 290
    const knownMail = async (mail: string) => { const { data, error } = await admin.rpc('ent_email_connu', { p_site: siteOf, p_email: mail }); return error ? null : data === true; };
    const NO_290 = 'Contrôle des adresses absent : installez la mise à jour 290.';
    const UNKNOWN = 'Cette adresse n\'est pas dans l\'ENT. Enregistrez-la d\'abord dans la fiche de l\'élève, attendez une minute, puis réessayez.';
    // Coordonnées publiques du site concerné (les mêmes que siteBrand.js), au bas de chaque e-mail.
    const SCHOOL = {
      TMV: { address: '27 Rue Nationale, 501 Tamatave', phone: '+261 34 51 227 78', mail: 'chateaubetamatave@gmail.com' },
      TANA: { address: 'Lot II R 5 Betongolo, 101 Tananarive', phone: '+261 34 16 982 87', mail: 'chateaube@yahoo.fr' },
    };
    const school = body.site === 'TANA' ? SCHOOL.TANA : SCHOOL.TMV;
    const footer = (service: string) => `<hr style="border:0;border-top:1px solid #ddd"><p style="color:#666;font-size:12px"><strong>Ceci est un message automatique, merci de ne pas y répondre.</strong><br>`
      + `Pour toute question, contactez ${service} comme d'habitude :<br>– au bureau : ${school.address}<br>– par téléphone : ${school.phone}<br>– par e-mail : <a href="mailto:${school.mail}">${school.mail}</a></p>`;
    // si une famille répond quand même, son message arrive à l'école du bon site
    const replyTo = body.site === 'TANA' ? SCHOOL.TANA.mail : (Deno.env.get('MAIL_REPLY_TO') || SCHOOL.TMV.mail);
    // Copie cachée (Cci) de chaque e-mail pour la Direction : secret MAIL_COPY, sinon l'adresse de réponse, sinon celle de Tamatave.
    const copyTo = (Deno.env.get('MAIL_COPY') || Deno.env.get('MAIL_REPLY_TO') || SCHOOL.TMV.mail).trim().toLowerCase();
    const bcc = (to: string[]) => (copyTo && !to.includes(copyTo) ? { bcc: [{ email: copyTo }] } : {});
    // Certificat de scolarité signé, envoyé par e-mail (Direction et secrétariat) avec Brevo. La clé Brevo et
    // l'adresse d'envoi sont dans les secrets de Supabase (BREVO_API_KEY, MAIL_FROM, MAIL_REPLY_TO), jamais
    // dans l'application. Seul un PDF part, avec un texte fixe : rien d'autre ne peut être envoyé par ici.
    if (body.action === 'certificat') {
      if (!hasRole('DIRECTION', 'BUREAU')) return reply({ error: 'Réservé à la Direction et au secrétariat.' }, 403);
      const apiKey = Deno.env.get('BREVO_API_KEY'); const from = Deno.env.get('MAIL_FROM');
      if (!apiKey || !from) return reply({ error: 'L\'envoi par e-mail n\'est pas encore réglé (Brevo, secrets de Supabase).' }, 503);
      const to = String(body.to ?? '').trim().toLowerCase();
      if (!/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/.test(to) || to.length > 120) return reply({ error: 'Adresse e-mail invalide.' }, 400);
      const known = await knownMail(to);
      if (known === null) return reply({ error: NO_290 }, 503);
      if (!known) return reply({ error: UNKNOWN }, 400);
      const pdf = String(body.pdf ?? '');
      if (!pdf.startsWith('JVBERi0') || pdf.length > 3_000_000 || !/^[A-Za-z0-9+/=]+$/.test(pdf)) return reply({ error: 'Fichier PDF invalide.' }, 400);
      const student = String(body.student ?? '').replace(/[^\p{L}\p{N} '\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const code = String(body.code ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 20);
      const file = `certificat-scolarite-${fold(student) || 'eleve'}.pdf`;
      const html = `<p>Bonjour,</p><p>Veuillez trouver ci-joint le certificat de scolarité de <strong>${student}</strong>, signé numériquement par la Direction.</p>`
        + (code ? `<p>Code de vérification : <strong>${code}</strong> (l'établissement peut confirmer l'authenticité du document avec ce code).</p>` : '')
        + `<p>Cordialement,</p><p>La Direction — Lycée Chateaubriand</p>${footer('le secrétariat')}`;
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: from, name: 'Lycée Chateaubriand' }, to: [{ email: to }], ...bcc([to]), replyTo: { email: replyTo },
          subject: `Certificat de scolarité — ${student}`, htmlContent: html, attachment: [{ content: pdf, name: file }] }),
      });
      if (!r.ok) return reply({ error: r.status === 401 ? 'Clé Brevo refusée : vérifiez BREVO_API_KEY.' : 'Brevo n\'a pas accepté l\'envoi (adresse d\'envoi ou domaine pas encore validés ?).' }, 502);
      return reply({ ok: true });
    }
    // E-mails aux parents (relances d'impayés, absences et retards) : le texte est écrit ici, à partir de données
    // vérifiées ; l'application ne peut pas envoyer autre chose. Journal ent_mail_log (mise à jour 230) : un même
    // message ne part jamais deux fois.
    if (body.action === 'relance' || body.action === 'absences') {
      const allowed = body.action === 'relance' ? ['DIRECTION', 'BUREAU'] : ['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE'];
      if (!hasRole(...allowed)) return reply({ error: 'Non autorisé.' }, 403);
      const apiKey = Deno.env.get('BREVO_API_KEY'); const from = Deno.env.get('MAIL_FROM');
      if (!apiKey || !from) return reply({ error: 'L\'envoi par e-mail n\'est pas encore réglé (Brevo, secrets de Supabase).' }, 503);
      const asked = [...new Set<string>((Array.isArray(body.to) ? body.to : []).map((x: unknown) => String(x ?? '').trim().toLowerCase()))]
        .filter((x) => /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/.test(x) && x.length <= 120).slice(0, 2);
      if (!asked.length) return reply({ error: 'Aucune adresse e-mail valide.' }, 400);
      const to: string[] = [];
      for (const x of asked) { const k = await knownMail(x); if (k === null) return reply({ error: NO_290 }, 503); if (k) to.push(x); }
      if (!to.length) return reply({ error: UNKNOWN }, 400);
      const clean = (v: unknown, n = 80) => String(v ?? '').replace(/[^\p{L}\p{N} '’,.:()+\-–/]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
      const student = clean(body.student); const cls = clean(body.cls, 40);
      if (!student) return reply({ error: 'Élève manquant.' }, 400);
      const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
      const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
      const longDate = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
      let subject = ''; let paras: string[] = []; let keys: string[] = []; let logged: string[] = [];
      if (body.action === 'relance') {
        const amount = Math.round(Number(body.amount));
        if (!(amount > 0 && amount < 1e9)) return reply({ error: 'Montant invalide.' }, 400);
        const months = (Array.isArray(body.months) ? body.months : []).map((m: unknown) => clean(m, 30)).filter(Boolean).slice(0, 12);
        const day = new Date().toISOString().slice(0, 10);
        keys = [`rel:${clean(body.id, 60)}:${day}`];
        subject = `Frais de scolarité — ${student}`;
        paras = ['Madame, Monsieur,',
          `Sauf erreur de notre part, les frais de scolarité de <strong>${student}</strong>${cls ? ` (${cls})` : ''}${months.length ? ` (${months.join(', ')})` : ''} restent dus, pour un montant de <strong>${new Intl.NumberFormat('fr-FR').format(amount).replace(/\u202f/g, ' ')} Ar</strong>.`,
          'Nous vous remercions de bien vouloir régulariser cette situation au secrétariat dans les meilleurs délais.',
          ...(body.stage === 'AVERTISSEMENT' ? ['Sans règlement de votre part, nous serons contraints de suspendre l\'accueil de votre enfant, conformément au règlement financier de l\'établissement.'] : []),
          'Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.', 'Nous restons à votre disposition pour en parler.', 'Cordialement,', 'La Direction — Lycée Chateaubriand'];
      } else {
        const items = (Array.isArray(body.items) ? body.items : []).slice(0, 20).map((x: Record<string, unknown>) => ({
          id: clean(x?.id, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(String(x?.date)) ? String(x.date) : '', kind: x?.kind === 'RETARD' ? 'RETARD' : 'ABSENCE', slot: clean(x?.slot, 40), justified: x?.justified === true,
        })).filter((x: { id: string; date: string }) => x.id && x.date);
        if (!items.length) return reply({ error: 'Rien à envoyer.' }, 400);
        keys = items.map((x: { id: string }) => `abs:${x.id}`);
        // seulement ce qui n'est pas déjà parti
        const { data: fresh, error: le } = await admin.from('ent_mail_log').upsert(keys.map((key) => ({ key })), { onConflict: 'key', ignoreDuplicates: true }).select('key');
        if (le) return reply({ error: 'Journal des envois absent : installez la mise à jour 230.' }, 503);
        const ok = new Set((fresh ?? []).map((r: { key: string }) => r.key));
        const todo = items.filter((x: { id: string }) => ok.has(`abs:${x.id}`));
        if (!todo.length) return reply({ ok: true, already: true });
        logged = todo.map((x: { id: string }) => `abs:${x.id}`); keys = [];
        subject = `Vie scolaire — ${student}`;
        paras = ['Madame, Monsieur,', `Nous vous informons des absences et retards de <strong>${student}</strong>${cls ? ` (${cls})` : ''} :`,
          `<ul>${todo.map((x: { kind: string; date: string; slot: string; justified: boolean }) => `<li>${x.kind === 'RETARD' ? 'Retard' : 'Absence'} le ${longDate(x.date)}${x.slot ? `, ${x.slot}` : ''}${x.justified ? (x.kind === 'RETARD' ? ' (justifié)' : ' (justifiée)') : ''}</li>`).join('')}</ul>`,
          'Merci de justifier toute absence auprès de la vie scolaire.', 'Cordialement,', 'La vie scolaire — Lycée Chateaubriand'];
      }
      if (keys.length) {
        const { data: fresh, error: le } = await admin.from('ent_mail_log').upsert(keys.map((key) => ({ key })), { onConflict: 'key', ignoreDuplicates: true }).select('key');
        if (le) return reply({ error: 'Journal des envois absent : installez la mise à jour 230.' }, 503);
        if (!(fresh ?? []).length) return reply({ ok: true, already: true });
        logged = keys;
      }
      const html = paras.map((p) => (p.startsWith('<ul>') ? p : `<p>${p}</p>`)).join('')
        + footer(body.action === 'relance' ? 'le secrétariat' : 'la vie scolaire');
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: from, name: 'Lycée Chateaubriand' }, to: to.map((email) => ({ email })), ...bcc(to), replyTo: { email: replyTo }, subject, htmlContent: html }),
      });
      if (!r.ok) {
        // envoi refusé : on libère le journal pour pouvoir réessayer
        await admin.from('ent_mail_log').delete().in('key', logged);
        return reply({ error: r.status === 401 ? 'Clé Brevo refusée : vérifiez BREVO_API_KEY.' : 'Brevo n\'a pas accepté l\'envoi.' }, 502);
      }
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
      // prénom d'usage  s'il est donné, sinon le premier prénom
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
      if (!roles.length || roles.some((r: string) => r !== 'ELEVE' && r !== 'PARENT')) return reply({ error: 'Seuls les comptes élèves et parents peuvent être supprimés ici.' }, 400);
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
