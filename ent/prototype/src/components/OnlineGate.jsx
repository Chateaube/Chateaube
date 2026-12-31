import React, { useEffect, useState } from 'react';
import { supabase, signIn, forgotCode, loadAccount, setCode, signOut, codeErrors, espaceKey } from '../online/client.js';
import { saveMe, loadMe } from '../identity.js';
import { loadRoster } from '../online/roster.js';
import { startShared, GROUPS_OF, sharedPending } from '../online/shared.js';
import { fermeture } from '../online/fermeture.js';
import { annonce } from '../rules/fermeture.js';
import { preferLocalImport } from '../importStore.js';
import { loadRemoteCarnet } from '../gradebookStore.js';
import { flushAll, hasPending } from '../online/docs.js';
import { loadStudentContext, loadSchoolForStaff, loadParentContext } from '../online/school.js';
import { startNews } from '../online/schoolNews.js';
import { startTermNotes } from '../online/autoNotes.js';
import pillar from '../assets/pilier.png';
import { Tuile } from './Cahier.jsx';
import Chantier from './Chantier.jsx';
import Ouverture, { lancerOuverture, finOuverture, ouvertureEnCours } from './Ouverture.jsx';
import { setAllowedSites, activeSite, wipeDevice } from '../site.js';

// Version en ligne : rien ne s'affiche sans connexion. Identifiant + code ; « code oublié » envoie un lien à
// l'adresse du compte ; à la première connexion (code provisoire remis par la Direction), on choisit son code.
const field = 'pg-champ mt-1 w-full px-3 py-2.5 text-base focus:outline-none focus:ring-4 focus:ring-[#00159D]/15';
/** Champ de code avec l'œil : afficher ou masquer ce qu'on tape. */
function CodeInput({ value, onChange, autoComplete }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input type={shown ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${field} pr-12`} />
      <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Masquer le code' : 'Afficher le code'} aria-pressed={shown} className="absolute bottom-0 right-0 flex h-[46px] w-11 items-center justify-center text-slate-500 hover:text-navy-700">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{shown && <path d="M3 3l18 18" />}</svg>
      </button>
    </span>
  );
}

// Page de garde : à gauche l'école et ses quatre espaces (cahiers), à droite la connexion ; sur téléphone, la connexion d'abord.
const PROFILS = [
  ['Administration', ['#8FA3E3', '#1B2E9A', 'colonne'], 'Gérer l\'école'], ['Professeurs', ['#D8A6B8', '#6F2F49', 'plume'], 'Notes et cours'],
  ['Élèves', ['#84B7BA', '#1F5458', 'cartable'], 'Notes, documents'], ['Parents', ['#E2C27C', '#6E4E12', 'calendrier'], 'Suivre son enfant'],
];
function Shell({ title, chantier = false, onMention, children }) {
  const mention = `© ${new Date().getFullYear()} Lycée Chateaubriand, Tamatave et Tananarive`;
  return (
    <div className="pg">
      <header className="pg-h">
        <a href="../" className="pg-m"><img src={pillar} alt="" />Lycée Chateaubriand</a>
        <a href="../" className="pg-r">Retour au site</a>
      </header>
      <div className="pg-c">
        <div className="pg-a">
          <div>
            <p className="pg-t">{chantier ? <>L'ENT est en <em>refonte</em></> : <>Accédez à votre <em>espace</em></>}</p>
            <p className="pg-i">{chantier ? 'Quelques améliorations, et il revient.' : 'Un seul identifiant et un seul code, remis par l\'école.'}</p>
          </div>
          {chantier ? <Chantier /> : <div className="tus" aria-label="Espaces disponibles">
            {PROFILS.map(([nom, t, note]) => <Tuile key={nom} t={t} nom={nom} note={note} />)}
          </div>}
        </div>
        <div className="verre pg-f" aria-label="Connexion">
          <h1 >{title}</h1>
          {children}
        </div>
      </div>
      <footer className="pg-p">{onMention ? <button type="button" className="pg-mention" onClick={onMention}>{mention}</button> : <span>{mention}</span>}<a href="../">chateaubriand.pro</a></footer>
    </div>
  );
}

// arrivée depuis l'intranet du site de l'école : « ?espace=eleves » → titre de l'espace (une seule connexion derrière)
const ESPACES = { administration: 'Espace administration', professeurs: 'Espace professeurs', eleves: 'Espace élèves', parents: 'Espace parents' }; // anciens liens
const espace = (() => { try { return new URLSearchParams(window.location.search).get('espace'); } catch { return null; } })();

// Page d'accueil du site (chateaubriand.pro) : son formulaire « Connexion » passe l'identifiant et le code par
// sessionStorage (même site, même onglet), lus une seule fois ici puis effacés ; « Code oublié ? » ouvre ?oubli.
const takeHandoff = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(HANDOFF) ?? 'null'); sessionStorage.removeItem(HANDOFF);
    return v && typeof v.login === 'string' && typeof v.code === 'string' && Date.now() - Number(v.at) < 60_000 ? v : null;
  } catch { return null; }
};
const HANDOFF = 'ent-connexion-accueil';
const wantsForgot = (() => { try { return new URLSearchParams(window.location.search).has('oubli'); } catch { return false; } })();

function Login({ onDone }) {
  const [login, setLogin] = useState(''); const [code, setCodeValue] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [forgot, setForgot] = useState(wantsForgot); const [sent, setSent] = useState(false);
  const submit = async (l, c) => { setBusy(true); setErr(''); try { await signIn(l, c); onDone(); } catch (x) { setErr(x.message); } setBusy(false); };
  useEffect(() => { const h = takeHandoff(); if (h) { setLogin(h.login); setCodeValue(h.code); submit(h.login, h.code); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (forgot) return (
    <Shell title="Code oublié">
      {sent ? <p role="status" className="text-sm text-slate-700">Si cet identifiant a une adresse e-mail, un lien vient d'y être envoyé : ouvrez-le pour choisir un nouveau code. Sans adresse e-mail, demandez un nouveau code à la Direction.</p> : (
        <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); await forgotCode(login).catch(() => {}); setBusy(false); setSent(true); }}>
          <label className="block text-sm font-medium text-slate-700">Identifiant<input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" className={field} /></label>
          <button disabled={!login.trim() || busy} className="acc-bouton">Recevoir un lien</button>
        </form>
      )}
      <button type="button" onClick={() => { setForgot(false); setSent(false); }} className="acc-lien">Retour à la connexion</button>
    </Shell>
  );
  return (
    <Shell title={ESPACES[espace] ?? 'Connexion'}>
      <form onSubmit={(e) => { e.preventDefault(); submit(login, code); }}>
        <label className="block text-sm font-medium text-slate-700">Identifiant<input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" className={field} /></label>
        <label className="mt-3 block text-sm font-medium text-slate-700">Code<CodeInput value={code} onChange={setCodeValue} autoComplete="current-password" /></label>
        {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
        <button disabled={!login.trim() || !code || busy} className="acc-bouton">{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
      <button type="button" onClick={() => setForgot(true)} className="acc-lien">Code oublié ?</button>
      <p className="mt-2 text-center text-xs text-slate-500">Identifiant ou code perdu ? Adressez-vous à la Direction.</p>
    </Shell>
  );
}

// ENT en refonte (mise à jour 280) : la même page de garde, avec l'animation et l'annonce à la place de la connexion.
// Accès de la Direction : discret, par la mention « © » du bas de page (ou par la connexion du site public).
// Des saisies attendent sur cet appareil : on ne propose pas d'y connecter quelqu'un d'autre, elles seraient effacées.
function Maintenance({ reopen, session, onDirection }) {
  const attente = session && (sharedPending() || hasPending());
  return (
    <Shell chantier title={annonce(reopen)} onMention={attente ? undefined : onDirection}>
      <p role="status" className="text-sm text-slate-700">L'ENT est en refonte : la connexion est en pause. Vos données sont conservées.</p>
      <a href="../" className="acc-bouton flex items-center justify-center no-underline">Voir le site</a>
      {attente && <p className="mt-3 text-sm text-slate-700">Des saisies attendent sur cet appareil : elles partiront au retour de l'ENT. Ne videz pas le navigateur.</p>}
    </Shell>
  );
}

function NewCode({ first, onDone }) {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const errs = codeErrors(a, b);
  return (
    <Shell title={first ? 'Choisissez votre code' : 'Nouveau code'}>
      {first && <p className="mb-3 text-sm text-slate-600">Le code reçu de la Direction est provisoire. Choisissez le vôtre : il restera personnel.</p>}
      <form onSubmit={async (e) => { e.preventDefault(); if (errs.length) return; setBusy(true); setErr(''); try { await setCode(a); onDone(); } catch (x) { setErr(x.message); } setBusy(false); }}>
        <label className="block text-sm font-medium text-slate-700">Nouveau code<CodeInput value={a} onChange={setA} autoComplete="new-password" /></label>
        <label className="mt-3 block text-sm font-medium text-slate-700">Encore une fois<CodeInput value={b} onChange={setB} autoComplete="new-password" /></label>
        {/* exigences toujours visibles, cochées au fur et à mesure */}
        <ul className="mt-3 space-y-1 text-sm" aria-label="Exigences du code">
          {[['Au moins 8 caractères', a.length >= 8], ['Des lettres et des chiffres', /[A-Za-z]/.test(a) && /\d/.test(a)], ['Les deux saisies identiques', Boolean(a) && a === b]].map(([t, ok]) => (
            <li key={t} className={`flex items-center gap-2 ${ok ? 'text-emerald-700' : 'text-slate-600'}`}><span aria-hidden="true" className="w-4 text-center">{ok ? '✓' : '○'}</span>{t}{ok && <span className="sr-only"> : respecté</span>}</li>
          ))}
        </ul>
        {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
        <button disabled={errs.length > 0 || busy} className="acc-bouton">Enregistrer mon code</button>
      </form>
      {/* pas son compte (essai d'un code, appareil prêté) : revenir à la connexion sans rien changer */}
      <button type="button" onClick={() => signOut().finally(() => { try { window.location.hash = ''; } catch { /* rien */ } window.location.reload(); })} className="acc-lien">Annuler et revenir à la connexion</button>
    </Shell>
  );
}

export default function OnlineGate({ children }) {
  const [state, setState] = useState({ step: 'loading' });
  // ouverture animée après une connexion réussie : 'joue' (couvre le chargement), 'fond' (l'écran est là, elle s'efface), null
  const [ouv, setOuv] = useState(() => (ouvertureEnCours() !== null ? 'joue' : null));
  const entrer = () => { lancerOuverture(); setOuv(ouvertureEnCours() !== null ? 'joue' : null); setState({ step: 'loading' }); refresh(); };
  const ouvre = ouv && ['loading', 'in'].includes(state.step);
  useEffect(() => { if (ouv && !ouvre) { finOuverture(); setOuv(null); } }, [ouv, ouvre]); // compte à compléter, erreur : pas d'animation
  useEffect(() => { if (ouv !== 'fond') return undefined; const t = setTimeout(() => setOuv(null), 600); return () => clearTimeout(t); }, [ouv]);
  const refresh = async () => {
    const [{ data: { session } }, ferme] = await Promise.all([supabase.auth.getSession(), fermeture()]);
    if (!session) {
      // fermé : l'annonce d'abord, sauf si un identifiant arrive de la page d'accueil du site (peut-être la Direction)
      let vient = wantsForgot; try { vient = vient || Boolean(sessionStorage.getItem(HANDOFF)); } catch { /* rien */ }
      setState(ferme?.closed && !vient ? { step: 'ferme', reopen: ferme.reopen } : { step: 'login' }); return;
    }
    try { sessionStorage.removeItem(HANDOFF); } catch { /* déjà connecté : rien à reprendre de la page d'accueil */ }
    let acc = await loadAccount().catch((e) => ({ failed: true, message: e?.message }));
    // fermé : le serveur refuse tout compte hors Direction
    if (/ENT_FERME/.test(acc?.message ?? '') || (ferme?.closed && acc?.role && acc.role !== 'DIRECTION')) { setState({ step: 'ferme', reopen: ferme?.reopen ?? null, session: true }); return; }
    if (acc?.failed) { setState({ step: 'failed', message: acc.message }); return; }
    if (!acc || acc.orphan) { setState({ step: 'orphan' }); return; }
    if (acc.mustChange) { setState({ step: 'first', acc }); return; }
    if (!acc.profile) { setState({ step: 'norole', acc }); return; }
    // plusieurs rôles : l'espace choisi la dernière fois (secrétariat ou professeur…), sinon le rôle principal
    try { const w = localStorage.getItem(espaceKey(acc.id)); if (w && acc.profiles?.includes(w)) acc = { ...acc, profile: w }; } catch { /* rien */ }
    if (setAllowedSites(acc.sites)) return; // appareil sur un site interdit : il repart sur le bon site
    supabase.rpc('ent_seen').then(() => {}, () => {});
    // l'application signe les saisies de ce nom, avec ce profil (voir identity.js) ; si la personne de cet
    // appareil change, on recharge une fois pour que tous les écrans repartent de la bonne identité
    const prev = loadMe(); const next = { role: acc.profile, name: acc.name, login: acc.login, id: acc.id, title: acc.title ?? '', profiles: acc.profiles ?? [acc.profile] };
    saveMe(next);
    if ((prev?.id !== next.id || prev?.role !== next.role) && !sessionStorage.getItem('ent-me-reload')) {
      sessionStorage.setItem('ent-me-reload', '1'); window.location.reload(); return;
    }
    sessionStorage.removeItem('ent-me-reload');
    // personnel hors Direction : classes publiées par la Direction ; professeur : son carnet de notes.
    // Si le serveur ne répond pas, on n'ouvre pas (sinon un carnet vide pourrait remplacer le vrai).
    if (acc.profile === 'ELEVE') {
      try { await loadStudentContext(acc.id); } catch (e) { setState({ step: 'failed', message: e?.message, sync: true }); return; }
    } else if (acc.profile === 'PARENT') {
      // parent : la fiche de ses enfants (mise à jour 270) ; sans elle, l'accueil reste celui des documents de l'école
      try { await loadParentContext(acc.id); } catch { /* mise à jour 270 pas encore installée */ }
    } else if (acc.profile === 'ENSEIGNANT' || (acc.profile !== 'DIRECTION' && activeSite() === 'TMV')) {
      // professeur de Tana aussi : la liste des classes et son carnet de Tana (mise à jour 240)
      try {
        const roster = await loadRoster();
        await loadSchoolForStaff(roster?.students ?? []); // agenda : emploi du temps et événements publiés
        if (acc.profile === 'ENSEIGNANT') await loadRemoteCarnet(acc.id);
      } catch (e) { setState({ step: 'failed', message: e?.message, sync: true }); return; }
    }
    // Direction, secrétariat, vie scolaire : données partagées (caisse, élèves, vie scolaire…) reçues avant l'ouverture.
    // Sans réseau, on ouvre quand même avec ce que l'appareil contient : tout repartira au retour du réseau.
    if (GROUPS_OF[acc.profile]) { try { await startShared(acc.profile); } catch { /* hors ligne : données de l'appareil */ } preferLocalImport(); }
    // portail des élèves : vie de l'école (Direction), fiches des élèves avec engagements et vie scolaire (équipe)
    if (['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE'].includes(acc.profile) && activeSite() === 'TMV') startNews(acc.profile);
    if (acc.profile === 'DIRECTION' && activeSite() === 'TMV') startTermNotes(); // notes validées → comptes des élèves (trimestre des bulletins)
    flushAll();
    setState({ step: 'in', acc });
  };
  useEffect(() => {
    refresh();
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setState({ step: 'recovery' }); });
    return () => data.subscription.unsubscribe();
  }, []);
  // ENT fermé ou rouvert pendant qu'il est affiché : vérifié chaque minute et au retour sur la page (la Direction n'est pas concernée)
  const suivi = state.step === 'ferme' || (state.step === 'in' && state.acc?.role !== 'DIRECTION') ? state.step : null;
  useEffect(() => {
    if (!suivi) return undefined;
    let vivant = true;
    const voir = async () => {
      if (document.visibilityState !== 'visible') return;
      const f = await fermeture();
      if (!vivant || !f) return;
      if (suivi === 'in' && f.closed) setState({ step: 'ferme', reopen: f.reopen, session: true });
      if (suivi === 'ferme') { if (!f.closed) refresh(); else setState((s) => (s.step === 'ferme' && s.reopen !== f.reopen ? { ...s, reopen: f.reopen } : s)); }
    };
    const t = setInterval(voir, 60_000); document.addEventListener('visibilitychange', voir);
    return () => { vivant = false; clearInterval(t); document.removeEventListener('visibilitychange', voir); };
  }, [suivi]); // eslint-disable-line react-hooks/exhaustive-deps
  // même forme dans les deux cas : l'application n'est pas remontée quand l'animation s'efface
  if (ouvre || state.step === 'in') return <>{(!ouvre || ouv === 'fond') && children}{ouvre && <Ouverture key="ouverture" pret={state.step === 'in'} efface={ouv === 'fond'} onEnd={() => setOuv('fond')} />}</>;
  if (state.step === 'loading') return <Shell title="Connexion…"><p className="text-sm text-slate-600">Un instant.</p></Shell>;
  if (state.step === 'ferme') return <Maintenance reopen={state.reopen} session={state.session} onDirection={() => { if (state.session) signOut().catch(() => {}).finally(() => { wipeDevice(); setState({ step: 'login' }); }); else setState({ step: 'login' }); }} />;
  if (state.step === 'login') return <Login onDone={entrer} />;
  if (state.step === 'first') return <NewCode first onDone={entrer} />;
  if (state.step === 'recovery') return <NewCode onDone={() => { window.location.hash = ''; entrer(); }} />;
  if (state.step === 'failed') return (
    <Shell title="Connexion à la base impossible">
      <p className="text-sm text-slate-700">{state.sync ? 'Vos classes et vos notes n\'ont pas pu être chargées (réseau lent ou coupé). Rien n\'est perdu : les notes déjà envoyées sont sur le serveur, celles en attente restent sur cet appareil.' : 'Votre compte n\'a pas pu être lu pour l\'instant (réseau lent ou service momentanément indisponible). Vos données ne sont pas touchées.'}</p>
      <button type="button" onClick={() => { setState({ step: 'loading' }); refresh(); }} className="acc-bouton">Réessayer</button>
      {state.message && <p className="mt-3 text-[11px] text-slate-400">Détail technique : {state.message}</p>}
    </Shell>
  );
  if (state.step === 'orphan' || state.step === 'norole') return (
    <Shell title="Compte incomplet">
      <p className="text-sm text-slate-700">Ce compte n'est pas encore relié à une fonction dans l'ENT. Demandez à la Direction de le compléter.</p>
      <button type="button" onClick={() => signOut().finally(() => { wipeDevice(); refresh(); })} className="acc-bouton">Se déconnecter</button>
    </Shell>
  );
  return null;
}
