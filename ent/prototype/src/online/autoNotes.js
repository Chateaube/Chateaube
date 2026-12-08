// Notes des élèves en continu (2e trimestre et suivants) : dès qu'un professeur valide un devoir, ses notes partent
// sur le compte de chaque élève concerné (fiche eleve:<compte>, partie notesLive), sans attendre la Direction.
// Le professeur passe par la fonction du serveur ent_publish_notes (mise à jour 170), qui vérifie qu'il n'écrit
// que sa matière, dans ses classes. Seuls les devoirs validés partent ; une matière part même si les autres
// professeurs n'ont pas encore validé.
import { supabase } from './client.js';
import { fetchDocs } from './docs.js';
import { currentRoster, servicesFor } from './roster.js';
import { TERMS, termById, termOfDate, carnetForTerm } from '../rules/terms.js';
import { buildClassNotes, sameStudent } from '../rules/studentNotes.js';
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
export function liveNotesView(nl) {
  const subjects = Object.values(nl?.bySubject ?? {}).filter((x) => x && (x.evals?.length || x.avg != null)).sort((a, b) => a.subject.localeCompare(b.subject, 'fr'));
  return subjects.length ? { term: nl.term, subjects, partial: true, general: null, classGeneral: null, publishedAt: nl.publishedAt } : null;
}
