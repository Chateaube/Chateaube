// Notes des élèves en continu (2e trimestre et suivants) : dès qu'un professeur valide un devoir, ses notes partent
// sur le compte de chaque élève concerné (fiche eleve:<compte>, partie notesLive), sans attendre la Direction.
// Le professeur passe par la fonction du serveur ent_publish_notes (mise à jour 170), qui vérifie qu'il n'écrit
// que sa matière, dans ses classes. Seuls les devoirs validés partent ; une matière part même si les autres
// professeurs n'ont pas encore validé.
import { supabase } from './client.js';
import { fetchDoc, fetchDocs, saveDoc } from './docs.js';
import { buildCouncil, rosterClasses, councilSummaryKey } from '../rules/onlineCouncil.js';
import { termCarnets } from '../termView.js';
import { TERM } from '../data/grades.js';
import { currentRoster, servicesFor } from './roster.js';
import { TERMS, termById, termOfDate, carnetForTerm, bulletinTermAt } from '../rules/terms.js';
import { buildClassNotes, sameStudent, studentName, inBulletinOrder } from '../rules/studentNotes.js';
import { savedBulletinOrder } from '../bulletinOrderStore.js';
import { isUngraded } from '../rules/grading.js';

const sent = {}; // service → ce qui a déjà été envoyé (on n'envoie que ce qui change)
let timer = null;

/** Ce qui part pour une matière d'un professeur : { nom de l'élève: notes de la matière | null }. */
export function subjectNotes({ roster, accountId, carnet, service, termLabel }) {
  const mine = { ...roster, services: { [accountId]: roster?.services?.[accountId] ?? [] } };
  const all = buildClassNotes({ cls: service.cls, students: roster?.students ?? [], roster: mine, carnets: { [accountId]: carnet }, termLabel, lockedOnly: true });
  return Object.fromEntries(service.students.map((name) => [name, all[name]?.subjects?.find((x) => x.subject === service.subject) ?? null]));
}

async function sync(accountId, carnet, today) {
  const term = termById(termOfDate(today));
  const roster = currentRoster();
  if (term.id === TERMS[0].id || !roster) return; // 1er trimestre : publication par la Direction
  const c = carnetForTerm(carnet, term.id);
  let docs = null;
  for (const sv of servicesFor(roster, accountId)) {
    if (isUngraded(sv)) continue;
    const per = subjectNotes({ roster, accountId, carnet: c, service: sv, termLabel: term.label });
    const sig = `${term.id}:${JSON.stringify(per)}`;
    if (sent[sv.id] === sig) continue;
    docs ??= await fetchDocs('ELEVE');
    const items = Object.entries(per).map(([name, notes]) => {
      const st = (roster.students ?? []).find((x) => `${x.lastName} ${x.firstName}`.trim() === name && x.cls === sv.cls);
      const d = st && docs.find((x) => sameStudent(x.value, st));
      return d ? { key: d.key, notes } : null;
    }).filter(Boolean);
    if (!items.length) { sent[sv.id] = sig; continue; }
    const { error } = await supabase.rpc('ent_publish_notes', { p_term: term.label, p_subject: sv.subject, p_items: items });
    if (!error) sent[sv.id] = sig; // sinon (hors ligne, mise à jour 170 pas encore installée) : nouvel essai à la prochaine saisie
  }
}

/** Appelée à chaque enregistrement du carnet d'un professeur (regroupée : une fois toutes les 3 secondes au plus). */
export function queueLiveNotes(accountId, carnet, today = new Date().toISOString().slice(0, 10)) {
  clearTimeout(timer);
  timer = setTimeout(() => { sync(accountId, carnet, today).catch(() => {}); }, 3000);
}

/** Notes lues par l'élève : la fiche garde une partie par matière (et par professeur). */
export function liveNotesView(nl, order = []) {
  // ordre du bulletin : celui des notes publiées par la Direction s'il est connu, sinon l'ordre de l'école
  const subjects = inBulletinOrder(Object.values(nl?.bySubject ?? {}).filter((x) => x && (x.evals?.length || x.avg != null)), order);
  return subjects.length ? { term: nl.term, subjects, partial: true, general: null, classGeneral: null, publishedAt: nl.publishedAt } : null;
}

/*
 * Notes du trimestre des bulletins (1er trimestre…) : republiées toutes seules par l'appareil de la Direction,
 * à l'ouverture de l'ENT puis toutes les 10 minutes, dès qu'un professeur valide une matière. Seulement si la
 * Direction a déjà ouvert les notes (bouton « Ouvrir les notes ») : « Retirer les notes » arrête tout.
 * Matières validées seulement ; seules les fiches qui changent sont réécrites.
 */
const sameNotes = (a, b) => JSON.stringify({ ...(a ?? {}), publishedAt: 0 }) === JSON.stringify({ ...(b ?? {}), publishedAt: 0 });
const pause = () => new Promise((r) => setTimeout(r, 0)); // laisse l'écran respirer (téléphone) entre deux classes
export async function republishTermNotes(today = new Date().toISOString().slice(0, 10), pre = null) {
  const term = bulletinTermAt(today);
  const [carnets, rosterDoc, docs] = await Promise.all([pre?.carnets ?? fetchDocs('CARNET'), pre?.rosterDoc ?? fetchDoc('roster'), fetchDocs('ELEVE')]);
  if (!docs.some((d) => d.value?.notes)) return 0; // notes pas encore ouvertes (ou retirées) : rien
  const roster = rosterDoc?.value; if (!roster) return 0;
  const byOwner = Object.fromEntries(carnets.map((c) => [c.owner, carnetForTerm(c.value, term.id)]));
  const students = roster.students ?? []; const cache = {};
  let n = 0;
  for (const d of docs) {
    const st = students.find((x) => sameStudent(d.value, x)); if (!st) continue;
    if (!cache[st.cls]) await pause();
    const notes = (cache[st.cls] ??= buildClassNotes({ cls: st.cls, students, roster, carnets: byOwner, termLabel: term.label, onlyValidated: true, subjectOrder: savedBulletinOrder() }))[studentName(st)] ?? null;
    if (!notes?.subjects?.length || sameNotes(d.value?.notes, notes)) continue;
    const { error } = await supabase.from('ent_doc').update({ value: { ...d.value, notes: { ...notes, publishedAt: new Date().toISOString() } } }).eq('key', d.key);
    if (!error) n += 1;
  }
  return n;
}
let termTimer = null;
/*
 * Pour la CPE (appréciations générales) : par classe, la moyenne générale et la moyenne de vie de classe de chaque
 * élève, calculées sur l'appareil de la Direction comme dans la grille du conseil. Rien d'autre : ni les notes, ni
 * les autres matières. Une fiche « conseil:resume|<classe> », réécrite seulement si elle change.
 */
const summarySent = {};
export async function publishCouncilSummaries(pre = null) {
  const [carnets, rosterDoc] = await Promise.all([pre?.carnets ?? fetchDocs('CARNET'), pre?.rosterDoc ?? fetchDoc('roster')]);
  const roster = rosterDoc?.value; if (!roster) return 0;
  const byOwner = Object.fromEntries(termCarnets(carnets).map((c) => [c.owner, c.value]));
  let n = 0;
  for (const cls of rosterClasses(roster)) {
    await pause();
    const { rows, subjects } = buildCouncil({ cls, roster, carnets: byOwner });
    const vdc = subjects.find((sub) => /vie de classe/i.test(sub));
    const value = { cls, term: TERM.label, rows: rows.map((r) => ({ name: r.name, general: r.general ?? null, vdc: vdc ? r.avgs[vdc] ?? null : null })) };
    const sig = JSON.stringify(value);
    if (summarySent[`${TERM.id}|${cls}`] === sig) continue;
    saveDoc(councilSummaryKey(cls), 'CONSEIL', null, { ...value, at: new Date().toISOString() }, { delay: 0 });
    summarySent[`${TERM.id}|${cls}`] = sig; n += 1;
  }
  return n;
}

/** Ordre des matières du bulletin, recopié dans la fiche de l'école : les élèves voient leurs notes dans le même ordre. */
export async function syncSchoolOrder() {
  const order = savedBulletinOrder(); if (!order.length) return false;
  const doc = await fetchDoc('ecole'); if (!doc?.value) return false; // fiche de l'école pas encore envoyée
  if (JSON.stringify(doc.value.subjectOrder ?? []) === JSON.stringify(order)) return false;
  const { error } = await supabase.from('ent_doc').upsert({ key: 'ecole', kind: 'ECOLE', owner: null, value: { ...doc.value, subjectOrder: order } });
  return !error;
}

export function startTermNotes() {
  if (termTimer) return;
  // Travail lourd (tous les carnets, toutes les classes) : carnets téléchargés une seule fois pour les deux calculs,
  // jamais au moment où l'ENT s'ouvre, jamais quand l'onglet est caché, et moins souvent sur téléphone.
  const phone = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches;
  let busy = false;
  const run = async () => {
    if (busy || (typeof document !== 'undefined' && document.hidden)) return;
    busy = true;
    try {
      const [carnets, rosterDoc] = await Promise.all([fetchDocs('CARNET'), fetchDoc('roster')]);
      await publishCouncilSummaries({ carnets, rosterDoc }).catch(() => {});
      await republishTermNotes(undefined, { carnets, rosterDoc }).catch(() => {});
      await syncSchoolOrder().catch(() => {});
    } catch { /* hors ligne : nouvel essai au tour suivant */ } finally { busy = false; }
  };
  setTimeout(run, phone ? 3 * 60 * 1000 : 45 * 1000);
  termTimer = setInterval(run, (phone ? 30 : 10) * 60 * 1000);
}
