// Notes des élèves en continu (2e trimestre et suivants) : dès qu'un professeur valide un devoir, la note part
// sur le compte de l'élève (champ notesLive de sa fiche eleve:<compte>). Seule la Direction peut écrire ces fiches :
// le calcul tourne donc sur l'appareil de la Direction, à l'ouverture de l'ENT puis toutes les 10 minutes.
import { supabase } from './client.js';
import { fetchDocs } from './docs.js';
import { fetchRoster } from './roster.js';
import { TERMS, termById, termOfDate, carnetForTerm } from '../rules/terms.js';
import { buildClassNotes, sameStudent, studentName } from '../rules/studentNotes.js';

const same = (a, b) => JSON.stringify({ ...a, publishedAt: 0 }) === JSON.stringify({ ...b, publishedAt: 0 });

export async function publishLiveNotes(today = new Date().toISOString().slice(0, 10)) {
  const term = termById(termOfDate(today));
  if (term.id === TERMS[0].id) return 0; // 1er trimestre : publication à la main (carte « 3. Notes des élèves »)
  const [carnets, rosterDoc, docs] = await Promise.all([fetchDocs('CARNET'), fetchRoster(), fetchDocs('ELEVE')]);
  const roster = rosterDoc?.value; if (!roster) return 0;
  const byOwner = Object.fromEntries(carnets.map((c) => [c.owner, carnetForTerm(c.value, term.id)]));
  const students = roster.students ?? []; const cache = {};
  let n = 0;
  for (const d of docs) {
    const st = students.find((x) => sameStudent(d.value, x)); if (!st) continue;
    const notes = (cache[st.cls] ??= buildClassNotes({ cls: st.cls, students, roster, carnets: byOwner, termLabel: term.label, lockedOnly: true }))[studentName(st)] ?? null;
    if (!notes?.subjects?.length || (d.value?.notesLive && same(d.value.notesLive, notes))) continue;
    const { error } = await supabase.from('ent_doc').update({ value: { ...d.value, notesLive: { ...notes, publishedAt: new Date().toISOString() } } }).eq('key', d.key);
    if (!error) n += 1;
  }
  return n;
}

let timer = null;
export function startLiveNotes() {
  if (timer) return;
  const run = () => publishLiveNotes().catch(() => {}); // hors ligne : on réessaie au tour suivant
  run(); timer = setInterval(run, 10 * 60 * 1000);
}
