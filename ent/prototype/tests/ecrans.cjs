// Contrôle de tous les écrans, à lancer avant chaque mise en ligne : npm run build:app && npm run check:ecrans
// Ouvre l'application construite (ent/index.html) avec un faux serveur Supabase et des élèves FICTIFS, pour les
// quatre profils (Direction, secrétariat, vie scolaire, professeur) ; parcourt chaque rubrique et chaque onglet ;
// signale un écran en erreur, une erreur JavaScript, un écran vide ou un exemple de la démonstration (noms fictifs,
// « 13 octobre »…) qui apparaîtrait sur le vrai site. Code de sortie 1 s'il y a un problème.
// Aucune donnée réelle : les élèves ci-dessous sont inventés.
const { chromium } = require('playwright');
const SB = 'https://kznhazemmybzjlwbqfrc.supabase.co'; const server = new Map(); let clock = 0; const leaks = []; const ferme = { closed: false, reopen: null };
server.set('partage:gestion:ent-s-depenses', { key: 'partage:gestion:ent-s-depenses', kind: 'PARTAGE', value: [{ id: 'tmv1', label: 'DEPENSE TAMATAVE', amount: 1000, date: '2026-11-10', status: 'PAYE', category: 'Autre' }], at: 't0' });
server.set('demande:e1:1', { key: 'demande:e1:1', kind: 'DEMANDE', value: { type: 'CERTIFICAT', status: 'NOUVELLE', createdAt: '2026-12-15T08:00:00Z', lastName: 'ESSAI', firstName: 'Camille', cls: '1re Générale', delivery: 'EMAIL', email: 'essai@exemple.com', reason: '' }, at: 't0' });
async function ctxFor(b, who, { sortie = false, codeFaux = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const now = Math.floor(Date.now() / 1000);
  if (!sortie) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('x-init')) { sessionStorage.setItem('x-init', '1'); localStorage.setItem('ent-auth', JSON.stringify(s)); } },
    { access_token: 'x', refresh_token: 'y', expires_at: now + 36000, expires_in: 36000, token_type: 'bearer', user: { id: 'a0', aud: 'authenticated' } });
  const sites = who.sites;
  await ctx.route(`${SB}/**`, async (route) => {
    const r = route.request(); const u = new URL(r.url()); const p = u.pathname; const obj = /object/.test(r.headers()['accept'] ?? '');
    const json = (v) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(v) });
    if (p === '/rest/v1/rpc/ent_login_check') return json(codeFaux ? null : 'essai@exemple.test');
    if (p === '/auth/v1/token') return json({ access_token: 'x', refresh_token: 'y', expires_at: now + 36000, expires_in: 36000, token_type: 'bearer', user: { id: 'a0', aud: 'authenticated' } });
    if (p === '/auth/v1/user') return json({ id: 'a0' });
    if (p === '/rest/v1/rpc/ent_my_sites') return json(sites);
    if (p === '/rest/v1/rpc/ent_fermeture_etat') return json(ferme);
    if (p === '/rest/v1/rpc/ent_fermeture_regler' && who.role === 'DIRECTION') { const q = JSON.parse(r.postData()); ferme.closed = q.p_closed; ferme.reopen = q.p_reopen; return json(ferme); }
    if (ferme.closed && who.role !== 'DIRECTION' && !p.startsWith('/auth/')) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'P0001', message: 'ENT_FERME' }) });
    if (p.startsWith('/rest/v1/rpc/')) return json(null);
    if (p === '/rest/v1/app_user') { const row = { id: who.id, first_name: who.name, last_name: 'X', login: 'x', must_change_code: false, user_role: [{ role: who.role, title: who.title }] }; return json(obj ? row : [row]); }
    const vis = (d) => d.kind !== 'PARTAGE' || (d.key.startsWith('partage:TANA:') ? sites.includes('TANA') : sites.includes('TMV'));
    if (p === '/rest/v1/ent_doc' && r.method() === 'GET') {
      const k = u.searchParams.get('key'); const kind = u.searchParams.get('kind');
      if (!sites.includes('TMV') && (k === 'eq.roster' || kind === 'eq.ROSTER' || kind === 'eq.CARNET')) leaks.push(`${who.name} a demandé ${k ?? kind} (Tamatave)`);
      if (kind) return json([...server.values()].filter((d) => `eq.${d.kind}` === kind && vis(d)).map((d) => ({ ...d, owner: null, updated_at: d.at ?? 'x' })));
      const d = server.get(k?.slice(3)); if (d && vis(d)) return json(obj ? { value: d.value, updated_at: 'x' } : [{ value: d.value, updated_at: 'x' }]);
      return obj ? route.fulfill({ status: 406, body: '{}' }) : json([]);
    }
    if (p === '/rest/v1/ent_doc' && r.method() === 'POST') {
      const d = JSON.parse(r.postData()); const list = Array.isArray(d) ? d : [d];
      for (const x of list) if (!vis(x) || (x.kind === 'PARTAGE' && !x.key.startsWith(sites.includes('TMV') && !who.dir ? 'partage:' : 'partage:'))) {}
      const bad = list.filter((x) => x.kind === 'PARTAGE' && !vis(x)); if (bad.length) { console.log('REFUS', who.name, bad.map((x) => x.key)); return route.fulfill({ status: 403, body: '{}' }); }
      const upsert = /merge-duplicates/.test(r.headers()['prefer'] ?? '');
      if (!upsert && list.some((x) => server.has(x.key))) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: '23505', message: 'duplicate key' }) });
      const out = list.map((x) => { const row = { ...x, at: `t${++clock}` }; server.set(x.key, row); return { key: x.key, updated_at: row.at }; });
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(out) });
    }
    if (p === '/rest/v1/ent_doc' && r.method() === 'PATCH') {
      const k = u.searchParams.get('key')?.slice(3); const at = u.searchParams.get('updated_at')?.slice(3); const cur = server.get(k);
      if (!cur || cur.at !== at) return json([]);
      const row = { ...cur, ...JSON.parse(r.postData()), at: `t${++clock}` }; server.set(k, row); return json([{ key: k, updated_at: row.at }]);
    }
    return json([]);
  });
  return ctx;
}
async function accept(m) {
  for (let k = 0; k < 6 && await m.getByRole('button', { name: /à lire/ }).count(); k++) { await m.getByRole('button', { name: /à lire/ }).first().click(); await m.waitForTimeout(100); }
  if (await m.getByText(/je m.engage/).count()) { await m.getByText(/je m.engage/).click(); await m.getByRole('button', { name: 'Continuer' }).click(); await m.waitForTimeout(400); }
}

const IMP = { importedAt: '2026-11-01T00:00:00Z',
  students: [
    { id: '6E-001', number: '6E-001', cls: '6e', lastName: 'RABE', firstName: 'Fy Test', sex: 'F', birthDate: '2014-03-02', guardians: [{ name: 'RABE Papa', phone: '+261340000001', relation: 'Père' }] },
    { id: '3E-001', number: '3E-001', cls: '3e', lastName: 'ZAFY', firstName: 'Lova Test', sex: 'M', birthDate: '2011-05-04', guardians: [] },
    { id: '1ESTMG-001', number: '1ESTMG-001', cls: '1re STMG', lastName: 'SOA', firstName: 'Mamy Test', sex: 'M', birthDate: '2009-01-01', guardians: [] },
    { id: 'TLESTMG-001', number: 'TLESTMG-001', cls: 'Terminale STMG', lastName: 'NAIVO', firstName: 'Kanto Test', sex: 'F', birthDate: '2008-02-02', guardians: [] },
    { id: 'TLEG-001', number: 'TLEG-001', cls: 'Terminale Générale', lastName: 'VOLA', firstName: 'Tiana Test', sex: 'F', birthDate: '2008-06-02', guardians: [], specialties: ['MATHS', 'SVT'] }],
  assignments: [{ name: 'Prof TEST', subjects: ['Mathématiques'], classes: ['6e', '3e'] }],
  timetable: [{ id: 's1', weekday: 1, start: '07:00', end: '09:00', cls: '6e', subject: 'Mathématiques', teacherId: 'Prof TEST', room: 'A1' }],
  payments: { paid: { 'RABE FY TEST': ['INSCRIPTION'] }, movements: [{ id: 'rep1', date: '2026-11-03', time: '08:00', dir: 'IN', nature: 'Encaissement famille', journal: 'ECOLAGE', label: 'Écolage Novembre — RABE Fy Test', method: 'Espèces', amount: 370000, student: 'RABE FY TEST' }] } };
server.set('partage:equipe:ent-import-v1', { key: 'partage:equipe:ent-import-v1', kind: 'PARTAGE', value: (({ payments, ...r }) => r)(IMP), at: 't1' });
server.set('partage:gestion:ent-import-v1#paiements', { key: 'partage:gestion:ent-import-v1#paiements', kind: 'PARTAGE', value: IMP.payments, at: 't1' });
server.set('roster', { key: 'roster', kind: 'ROSTER', value: { students: IMP.students.map(({ cls, lastName, firstName, specialties }) => ({ cls, lastName, firstName, specialties: specialties ?? [] })), services: { p1: [{ subject: 'Mathématiques', classes: ['6e', '3e'] }] }, names: { p1: 'Prof TEST' }, firsts: { p1: 'M. Test' }, timetable: IMP.timetable, sentAt: '2026-11-10' } });
server.set('partage:TANA:doc:roster', { key: 'partage:TANA:doc:roster', kind: 'PARTAGE', value: { students: [{ cls: '2de', lastName: 'ESSAI', firstName: 'Tana Test', specialties: [] }], services: { p2: [{ subject: 'Mathématiques', classes: ['2de'] }] }, names: { p2: 'M. ProfTana' }, firsts: {}, owners: {}, writers: {} } });
server.set('ecole', { key: 'ecole', kind: 'ECOLE', value: { timetable: IMP.timetable, changes: [], calendar: null, events: [], features: { appel: 'TOUS', 'cahier-textes': 'AUCUN' }, sentAt: '2026-11-10' } });
const BAD = [/13 octobre|13\/10\/2026|2026-10-13/, /\bundefined\b/, /\bNaN\b/, /\[object Object\]/, /Ranaivo|RAKOTOARISOA Aina|Mme Hanta|Mme Soa|RAZAFY Kanto|RASOA Lova|M\. Be\b/, /Prototype|données fictives|exemples fictifs/i, /en cours de création/];
(async () => {
  const b = await chromium.launch(); const report = [];
  const who = [
    { id: 'p0', name: 'Marguerite', role: 'DIRECTION', title: 'Directrice adjointe', sites: ['TMV', 'TANA'] },
    { id: 'b1', name: 'Christophe', role: 'BUREAU', title: '', sites: ['TMV'] },
    { id: 'c1', name: 'Cpe', role: 'VIE_SCOLAIRE', title: '', sites: ['TMV'] },
    { id: 'p1', name: 'Prof', role: 'PROFESSEUR', title: '', sites: ['TMV'] },
    { id: 'p2', name: 'ProfTana', role: 'PROFESSEUR', title: '', sites: ['TANA'] }, // professeur de Tana : rien de Tamatave
  ];
  // contrôle en parallèle : QUI=p0 (un seul profil), PART=1/4 (une rubrique sur quatre, à partir de la 1re)
  const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number);
  for (const w of who.filter((x) => !process.env.QUI || x.id === process.env.QUI)) {
    const ctx = await ctxFor(b, w); const m = await ctx.newPage(); const errs = [];
    m.on('pageerror', (e) => errs.push(e.message)); m.on('console', (c) => { if (c.type() === 'error' && !/Failed to load resource|favicon/.test(c.text())) errs.push(`console: ${c.text().slice(0, 150)}`); });
    await m.goto(`file://${require('path').resolve(__dirname, '../../index.html')}`); await m.locator('.tb-n').first().waitFor({ state: 'attached', timeout: 20000 }).catch(() => {}); await m.waitForTimeout(2500); await accept(m);
    // menu du haut : rubriques posées dans la barre, puis celles de chaque groupe déplié
    const menu = await m.locator('.tb-n > div > button[data-nav]').evaluateAll((l) => l.map((x) => [null, x.dataset.nav]));
    for (const g of await m.locator('.tb-n [data-groupe]').evaluateAll((l) => l.map((x) => x.dataset.groupe))) {
      const btn = m.locator(`.tb-n [data-groupe="${g}"]`); await btn.click(); await m.waitForTimeout(100);
      menu.push(...await m.locator('.mn button[data-nav]').evaluateAll((l, gr) => l.map((x) => [gr, x.dataset.nav]), g)); await btn.click();
    }
    const labels = menu.filter((_, i) => i % parts === part - 1);
    for (const [groupe, label] of labels) {
      const before = errs.length;
      try { if (groupe) await m.locator(`.tb-n [data-groupe="${groupe}"]`).click({ timeout: 3000 }); await m.locator(`.tb-n button[data-nav="${label}"]`).first().click({ timeout: 3000 }); } catch { report.push(`${w.role} › ${label} : rubrique impossible à ouvrir`); continue; }
      await m.waitForTimeout(700);
      const guide = m.getByRole('button', { name: /^J'ai compris/ }); if (await guide.count()) { await guide.first().click(); await m.waitForTimeout(200); } // mode d'emploi des notes, montré une fois
      // onglets de l'écran : chacun est ouvert à son tour (caisse de la Direction : dépliés d'abord)
      const more = m.getByRole('button', { name: /^Outils détaillés/ }); if (await more.count()) { await more.click(); await m.waitForTimeout(200); }
      const tabs = await m.locator('main [role=tab]').allTextContents().catch(() => []);
      for (const tab of [...new Set(tabs.map((t) => t.trim()).filter(Boolean))]) {
        const b2 = errs.length;
        try { await m.locator('main [role=tab]').filter({ hasText: tab }).first().click({ timeout: 2000 }); } catch { continue; }
        await m.waitForTimeout(500);
        const t2 = await m.locator('main').innerText().catch(() => '');
        const h2 = BAD.map((re) => (t2.match(re) ?? [])[0]).filter(Boolean);
        const c2 = /n'a pas pu s'afficher|Une erreur est survenue|Erreur inattendue|Cet écran rencontre un problème/i.test(t2);
        if (h2.length || c2 || errs.length > b2) report.push(`${w.role} › ${label} › ${tab} : ${[...h2, c2 ? 'ÉCRAN EN ERREUR' : '', ...errs.slice(b2)].filter(Boolean).join(' | ').slice(0, 300)}`);
      }
      const main = await m.locator('main').innerText().catch(() => '');
      const hits = BAD.map((re) => (main.match(re) ?? [])[0]).filter(Boolean);
      const crash = /n'a pas pu s'afficher|Une erreur est survenue|Erreur inattendue|Cet écran rencontre un problème/i.test(main);
      if (hits.length || crash || errs.length > before || main.trim().length < 40) report.push(`${w.role} › ${label} : ${[...hits, crash ? 'ÉCRAN EN ERREUR' : '', main.trim().length < 40 ? 'écran presque vide' : '', ...errs.slice(before)].filter(Boolean).join(' | ').slice(0, 300)}`);
    }
    if (!labels.length) report.push(`${w.role} : aucune rubrique ouverte (écran bloqué avant le menu)`);
    report.push(`— ${w.role} : ${labels.length} rubriques parcourues`);
    await ctx.close();
  }
  // connexion : l'ouverture animée se joue, couvre le chargement (et le rechargement de l'application), puis laisse la place à l'accueil
  // depuis le site public : le formulaire de l'accueil passe la main à l'ENT, qui connecte, joue l'ouverture puis s'ouvre
  if (!process.env.QUI || process.env.QUI === 'ouverture') for (const codeFaux of [false, true]) {
    const racine = require('path').resolve(__dirname, '../../..'); const fs = require('fs');
    const srv = require('http').createServer((q, r) => { let f = racine + decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); });
    await new Promise((ok) => srv.listen(0, ok)); const ctx = await ctxFor(b, who[0], { sortie: true, codeFaux }); const m = await ctx.newPage(); const errs = []; m.on('pageerror', (e) => errs.push(e.message));
    await m.goto(`http://localhost:${srv.address().port}/`); if (await m.locator('.actu').count() < 1) report.push('SITE : aucune actualité affichée');
    await m.fill('#identifiant', 'essai'); await m.fill('#code', 'essai1234'); await m.click('#form-connexion button[type=submit]');
    if (codeFaux) { await m.locator('.pg-f [role=alert]').waitFor({ timeout: 6000 }).catch(() => report.push('SITE : code faux sans message')); if (await m.locator('.ouv').count()) report.push('SITE : ouverture jouée malgré un code faux'); }
    else { await m.locator('.ouv canvas').first().waitFor({ timeout: 6000 }).catch(() => report.push('SITE : la connexion ne lance pas l\'ouverture')); await m.locator('.ouv-p').click({ timeout: 2000 }).catch(() => {}); await m.locator('main .tete').waitFor({ timeout: 9000 }).catch(() => report.push('SITE : l\'ENT ne s\'ouvre pas')); }
    if (errs.length) report.push(`SITE : ${errs.join(' | ').slice(0, 200)}`);
    await ctx.close(); srv.closeAllConnections?.(); srv.close();
  }
  if (!process.env.QUI || process.env.QUI === 'ouverture') for (const mode of ['entière', 'passée', 'code faux', 'calme']) {
    const w = who[0]; const ctx = await ctxFor(b, w, { sortie: true, codeFaux: mode === 'code faux' }); const m = await ctx.newPage(); const errs = []; m.on('pageerror', (e) => errs.push(e.message));
    if (mode === 'calme') await m.emulateMedia({ reducedMotion: 'reduce' });
    await m.goto(`file://${require('path').resolve(__dirname, '../../index.html')}`); await m.locator('.pg-f form').waitFor();
    if (await m.locator('.ouv').count()) report.push('OUVERTURE : jouée sans connexion');
    await m.locator('.pg-f input').nth(0).fill('essai'); await m.locator('.pg-f input').nth(1).fill('essai1234'); await m.locator('.pg-f .acc-bouton').click(); const t0 = Date.now();
    if (mode === 'code faux') { await m.waitForTimeout(1200); if (await m.locator('.ouv').count() || !(await m.locator('.pg-f [role=alert]').count())) report.push('OUVERTURE : jouée malgré un code faux'); await ctx.close(); continue; }
    if (mode !== 'calme') { await m.locator('.ouv canvas').first().waitFor({ timeout: 4000 }).catch(() => report.push(`OUVERTURE ${mode} : ne démarre pas`)); await m.waitForTimeout(2500); if (!(await m.locator('.ouv').count())) report.push(`OUVERTURE ${mode} : coupée trop tôt`); }
    if (mode === 'passée') await m.locator('.ouv-p').click();
    await m.locator('main').waitFor({ timeout: 15000 }).catch(() => report.push(`OUVERTURE ${mode} : l'accueil ne s'ouvre pas`)); const s = (Date.now() - t0) / 1000; await m.waitForTimeout(900);
    if (await m.locator('.ouv').count()) report.push(`OUVERTURE ${mode} : reste à l'écran`);
    if ((mode === 'entière' && (s < 8 || s > 12)) || (mode !== 'entière' && s > 6)) report.push(`OUVERTURE ${mode} : durée ${s.toFixed(1)} s`);
    await m.reload(); await m.waitForTimeout(1500); if (await m.locator('.ouv').count()) report.push(`OUVERTURE ${mode} : rejouée au rechargement`);
    if (errs.length) report.push(`OUVERTURE ${mode} : ${errs.join(' | ').slice(0, 200)}`);
    report.push(`— ouverture ${mode} : ${s.toFixed(1)} s`); await ctx.close();
  }
  // ENT fermé : annonce pour tous sauf la Direction, saisie en attente gardée puis envoyée à la réouverture
  if (!process.env.QUI || process.env.QUI === 'ferme') {
    const url = `file://${require('path').resolve(__dirname, '../../index.html')}`; const revient = (m) => m.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const vu = (m, sel, quoi) => m.locator(sel).first().waitFor({ timeout: 20000 }).catch(() => report.push(`REFONTE : ${quoi}`)); const annonce = '.pg-t:has-text("en refonte")';
    const ouvre = async (w, o) => { const ctx = await ctxFor(b, w, o); const m = await ctx.newPage(); m.on('pageerror', (e) => report.push(`REFONTE ${w.role} : ${e.message}`)); await m.goto(url); return m; };
    const d = await ouvre(who[0]); const s = await ouvre(who[1]); const p = await ouvre(who[3]);
    for (const m of [d, s, p]) { await m.waitForTimeout(1500); await accept(m); await vu(m, 'main', 'application pas ouverte au départ'); }
    // la Direction ferme avec le bouton des Paramètres
for (const g of await d.locator('.tb-n [data-groupe]').evaluateAll((l) => l.map((x) => x.dataset.groupe))) {
      const nb = await d.locator(`.tb-n [data-groupe="${g}"]`).click().then(() => d.locator('.mn button[data-nav]').count()); await d.keyboard.press('Escape');
      for (let i = 0; i < nb && !(await d.getByRole('tab', { name: /^Paramètres/ }).count()); i += 1) { await d.locator(`.tb-n [data-groupe="${g}"]`).click(); await d.locator('.mn button[data-nav]').nth(i).click(); await d.waitForTimeout(400); }
      if (await d.getByRole('tab', { name: /^Paramètres/ }).count()) { await d.getByRole('tab', { name: /^Paramètres/ }).first().click(); await d.waitForTimeout(500); break; }
    }
    await d.locator('main input[type=date]').first().fill('2099-01-05', { timeout: 5000 }).catch(() => report.push('REFONTE : réglage introuvable dans Paramètres')); if (process.env.VUES) await d.screenshot({ path: `${process.env.VUES}/f-param.png` });
    await d.getByRole('button', { name: 'Mettre en refonte' }).click({ timeout: 5000 }).catch(() => {}); await d.waitForTimeout(400); if (process.env.VUES) await d.screenshot({ path: `${process.env.VUES}/f-confirme.png` });
    await d.locator('[role=dialog] button, [role=alertdialog] button').last().click(); await d.waitForTimeout(600);
    if (!ferme.closed || ferme.reopen !== '2099-01-05') report.push('REFONTE : le bouton ne ferme pas');
    // secrétariat : saisie faite juste après la fermeture, puis annonce ; professeur : annonce
    await s.evaluate(() => localStorage.setItem('ent-s-depenses', JSON.stringify([...JSON.parse(localStorage.getItem('ent-s-depenses') ?? '[]'), { id: 'attente', label: 'ESSAI', amount: 1, date: '2026-11-11', status: 'PAYE', category: 'Autre' }]))); await s.waitForTimeout(2500);
    const garde = () => s.evaluate(() => (localStorage.getItem('ent-sync-dirty') ?? '').includes('ent-s-depenses') && (localStorage.getItem('ent-s-depenses') ?? '').includes('attente'));
    if (!(await garde())) report.push('REFONTE : la saisie en attente est perdue');
    await revient(s); await revient(p); await vu(s, annonce, 'le secrétariat reste dans l\'ENT'); await vu(p, annonce, 'le professeur reste dans l\'ENT');
    if (!/saisies attendent/.test(await s.locator('.pg-f').innerText())) report.push('REFONTE : pas de message sur la saisie en attente');
    if (!/lundi 5 janvier 2099/.test(await p.locator('.pg-f').innerText())) report.push('REFONTE : date non annoncée');
    // sans connexion : annonce, puis accès Direction ; compte non Direction qui se connecte : annonce
    const v = await ouvre(who[0], { sortie: true }); await vu(v, annonce, 'page de connexion sans annonce'); if (process.env.VUES) { await v.screenshot({ path: `${process.env.VUES}/f-page.png` }); await v.setViewportSize({ width: 390, height: 780 }); await v.screenshot({ path: `${process.env.VUES}/f-page-tel.png` }); await v.setViewportSize({ width: 1280, height: 900 }); }
    const q = await ouvre(who[3], { sortie: true }); await vu(q, annonce, 'page de connexion sans annonce');
    for (const m of [v, q]) { await m.locator('.pg-mention').click(); await m.locator('.pg-f input').nth(0).fill('essai'); await m.locator('.pg-f input').nth(1).fill('essai1234'); await m.locator('.pg-f .acc-bouton').click(); }
    await vu(q, annonce, 'un professeur entre par l\'accès de la Direction'); await vu(v, 'main .tete', 'la Direction ne peut pas entrer');
    // rappel sur l'accueil, réouverture
    await vu(v, 'main >> text=L\'ENT est en refonte.', 'pas de rappel sur l\'accueil'); await v.waitForTimeout(900); await accept(v); if (process.env.VUES) await v.screenshot({ path: `${process.env.VUES}/f-rappel.png` });
    if (!(await garde())) report.push('REFONTE : la saisie en attente est perdue pendant la fermeture');
    await v.getByRole('button', { name: 'Rouvrir à tous' }).first().click(); await v.waitForTimeout(300); await v.locator('[role=dialog] button, [role=alertdialog] button').last().click(); await v.waitForTimeout(500);
    if (ferme.closed) report.push('REFONTE : le bouton ne rouvre pas');
    await revient(s); await revient(p); await vu(s, 'main', 'le secrétariat ne revient pas'); await vu(p, 'main', 'le professeur ne revient pas'); await revient(s); await s.waitForTimeout(2500);
    if (!JSON.stringify(server.get('partage:gestion:ent-s-depenses')?.value).includes('attente')) report.push('REFONTE : la saisie en attente n\'est pas partie à la réouverture');
    report.push('— fermeture : parcours complet');
  }
  // agenda : examens blancs sur plusieurs jours, puis modifier et supprimer
  if (!process.env.QUI || process.env.QUI === 'agenda') {
    const ctx = await ctxFor(b, who[0]); const m = await ctx.newPage(); m.setDefaultTimeout(8000); m.on('pageerror', (e) => report.push(`AGENDA : ${e.message}`));
    await m.goto(`file://${require('path').resolve(__dirname, '../../index.html')}`); await m.locator('.tb-n').first().waitFor({ state: 'attached' }); await m.waitForTimeout(2500); await accept(m);
    const j = (n) => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); }; let deb = 1; while (new Date(`${j(deb)}T12:00:00Z`).getUTCDay() !== 1) deb += 1; // lundi prochain
    try {
      await m.getByRole('button', { name: 'Agenda ›' }).click(); await m.getByRole('button', { name: '＋ Événement' }).click();
      await m.getByLabel('Titre').fill('Bac blanc ESSAI'); await m.getByLabel('Du', { exact: true }).fill(j(deb)); await m.getByLabel('Au (si plusieurs jours)').fill(j(deb + 4)); await m.getByLabel('Chaque jour, de').fill('07:30'); await m.getByLabel('à', { exact: true }).fill('11:30');
      await m.getByLabel('Agenda', { exact: true }).selectOption('EXAMENS'); await m.getByRole('button', { name: 'Terminale STMG' }).click(); await m.waitForTimeout(500); if (process.env.VUES) await m.screenshot({ path: `${process.env.VUES}/ag-form.png` });
      await m.getByRole('button', { name: 'Ajouter', exact: true }).click(); await m.waitForTimeout(400);
      if (await m.getByRole('button', { name: 'Modifier : Bac blanc ESSAI' }).count() !== 5) report.push('AGENDA : la période n\'apparaît pas chaque jour'); if (process.env.VUES) await m.screenshot({ path: `${process.env.VUES}/ag-liste.png`, fullPage: true });
      await m.getByRole('button', { name: 'Modifier : Bac blanc ESSAI' }).first().click(); await m.getByLabel('Au (si plusieurs jours)').fill(j(deb + 2)); await m.getByRole('button', { name: 'Enregistrer', exact: true }).click(); await m.waitForTimeout(400);
      if (await m.getByRole('button', { name: 'Modifier : Bac blanc ESSAI' }).count() !== 3) report.push('AGENDA : la modification n\'est pas prise');
      await m.waitForTimeout(3000); const e = [...server.values()].find((d) => /ent-s-evenements/.test(d.key))?.value?.find((x) => x.title === 'Bac blanc ESSAI'); if (e?.end !== j(deb + 2) || e?.dayStart !== '07:30') report.push('AGENDA : pas enregistré sur le serveur');
      await m.getByRole('button', { name: 'Supprimer : Bac blanc ESSAI' }).first().click(); await m.locator('[role=dialog] button, [role=alertdialog] button').last().click(); await m.waitForTimeout(400);
      if (await m.getByRole('button', { name: 'Modifier : Bac blanc ESSAI' }).count()) report.push('AGENDA : pas supprimé');
    } catch (e) { report.push(`AGENDA : ${e.message.split('\n')[0]}`); if (process.env.VUES) await m.screenshot({ path: `${process.env.VUES}/ag-erreur.png` }); }
    report.push('— agenda : période, modification, suppression'); await ctx.close();
  }
  leaks.forEach((l) => report.push(`FUITE : ${l}`));
  console.log(report.join('\n')); await b.close();
  const problems = report.filter((l) => !l.startsWith('— '));
  console.log(problems.length ? `\n${problems.length} problème(s) : à corriger avant de publier.` : '\nAucun problème : tous les écrans s\'ouvrent, sans exemple fictif.');
  process.exit(problems.length ? 1 : 0);
})();
