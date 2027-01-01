// Classes envoyées aux professeurs : calcul (sans réseau), partagé par le bouton de « Notes reçues »
// et par l'envoi automatique (Direction). Les fiches des agents ne perdent jamais une matière ou une classe :
// l'emploi du temps ne fait qu'ajouter.
import { buildRoster } from '../online/roster.js';
import { matchTeacher, refineByTimetable, timetableAssignments, withScienceShare } from './teacherMatch.js';
import { sameSubject, subjectForClass } from './timetableImport.js';
import { foldName } from './names.js';

/**
 * staff : [{ id, name, first, line, prof }] ; students : élèves à jour ; slots : emploi du temps ;
 * assignments : onglet 3 de l'import ; arrivals : Map id → date d'entrée ; prev : liste déjà envoyée.
 * Renvoie { roster, fiches (fusionnées), changedFiches, added, unmatched }.
 */
export function computeRoster({ staff = [], students = [], fiches = {}, slots = [], assignments = [], arrivals = new Map(), prev = null, recompute = false, departed = [] }) {
  const sources = [...assignments, ...timetableAssignments(slots)];
  const matched = new Set(); const added = []; const auto = {};
  staff.forEach((t) => {
    const m = matchTeacher(t.line, sources);
    if (!m.teacher || !m.services.length) return;
    matched.add(m.teacher);
    const current = (fiches[t.id]?.services ?? []).filter((x) => x.subject && x.classes?.length);
    const same = (a, b) => sameSubject(a, b) || sameSubject(b, a);
    let next;
    if (recompute || !current.length) next = refineByTimetable(m.services, m.teacher, slots);
    else {
      // fiche déjà remplie : on ajoute seulement ce que l'emploi du temps montre en plus (jamais de retrait)
      next = current.map((x) => ({ ...x, classes: [...x.classes] }));
      slots.filter((sl) => sl.teacherId === m.teacher && !/parcours d.?ouverture|vie de classe/i.test(sl.subject)).forEach((sl) => {
        // une spécialité ne vaut qu'en 1re et Terminale générales : un cours de 5e ne s'y rattache pas
        const ex = next.find((x) => same(x.subject, sl.subject) && subjectForClass(x.subject, sl.cls) === x.subject);
        if (!ex) next.push({ subject: subjectForClass(sl.subject, sl.cls), classes: [sl.cls], hours: '' }); else if (!ex.classes.includes(sl.cls)) ex.classes.push(sl.cls);
      });
      // enseignement scientifique : classes de l'onglet 3 et partie physique-chimie sans créneau (1re générale)
      m.services.filter((sv) => /enseignement scientifique/i.test(sv.subject)).forEach((sv) => {
        const ex = next.find((x) => same(x.subject, sv.subject));
        if (!ex) next.push({ subject: sv.subject, classes: [...(sv.classes ?? [])], hours: '' }); else (sv.classes ?? []).forEach((c) => { if (!ex.classes.includes(c)) ex.classes.push(c); });
      });
      next = withScienceShare(next, m.teacher, slots);
    }
    const pairs = (list) => list.flatMap((x) => x.classes.map((c) => `${x.subject} ${c}`));
    const before = new Set(pairs(current)); const gained = pairs(next).filter((p) => !before.has(p));
    if (gained.length || recompute) { auto[t.id] = { ...(fiches[t.id] ?? {}), services: next }; if (gained.length) added.push(`${t.name} : ${gained.join(', ')}`); }
  });
  const unmatched = [...new Set(timetableAssignments(slots).map((a) => a.name))].filter((n) => !matched.has(n));
  const merged = { ...fiches, ...auto };
  const sendTo = staff.filter((t) => t.prof || merged[t.id]?.services?.length);
  // élève arrivé en cours d'année : le professeur se voit proposer « NN » pour les devoirs faits avant son arrivée
  // nom réécrit seulement en majuscules / accents : les professeurs gardent l'écriture déjà envoyée (leurs notes y sont rangées)
  const sent = new Map((prev?.students ?? []).map((x) => [`${x.cls}|${foldName(`${x.lastName} ${x.firstName ?? ''}`)}`, x]));
  const withArrival = students.map((st) => {
    const old = sent.get(`${st.cls}|${foldName(`${st.lastName} ${st.firstName ?? ''}`)}`);
    return { ...st, ...(old ? { lastName: old.lastName, firstName: old.firstName ?? '' } : {}), arrivedOn: arrivals.get(st.id) ?? (st.enteredOn > '2026-09-05' ? st.enteredOn : '') };
  });
  // emploi du temps complet : chaque professeur voit celui des classes qu'il a en cours (rattrapages)
  const timetable = slots.map(({ id, weekday, cls, subject, part, teacherId, start, end, room, week }) => ({ id, weekday, cls, subject: subjectForClass(subject, cls), ...(part ? { part } : {}), teacherId, start, end, room: room ?? '', ...(week ? { week } : {}) }));
  const roster = { ...buildRoster({ students: withArrival, fiches: merged, teachers: sendTo }), timetable, owners: prev?.owners ?? {}, writers: prev?.writers ?? {}, reopen: prev?.reopen ?? {} };
  // compte désactivé (départ) : ses classes restent, marquées « left » → ses notes restent sur les bulletins (rules/departed.js)
  const left = {};
  departed.forEach((t) => {
    if (roster.services[t.id] || !prev?.services?.[t.id]?.length) return;
    left[t.id] = true; roster.services[t.id] = prev.services[t.id]; roster.names[t.id] = prev.names?.[t.id] ?? t.name;
    const first = t.first || prev.firsts?.[t.id]; if (first) roster.firsts[t.id] = first;
  });
  if (Object.keys(left).length) roster.left = left;
  return { roster, fiches: merged, changedFiches: Object.keys(auto).length > 0, added, unmatched };
}

/** Professeur sur le bulletin : civilité + prénom d'usage (« Mme Camomille »), d'après sa fiche. */
export function teacherLabel(fiche, u) {
  const civ = { Madame: 'Mme', Monsieur: 'M.', Mademoiselle: 'Mlle' }[fiche?.civility] ?? '';
  const first = (fiche?.usual || String(fiche?.first || u?.first_name || '').trim().split(/\s+/)[0] || '').trim();
  return `${civ} ${first}`.trim();
}

const studentKey = (s) => `${s.cls}|${s.lastName}|${s.firstName ?? ''}`;
const pairsOf = (r) => Object.entries(r?.services ?? {}).flatMap(([id, list]) => list.flatMap((s) => s.classes.map((c) => `${id}|${c}|${s.subject}`)));

/** Ce qui changerait pour les professeurs : élèves et classes retirés (à confirmer), le reste part seul. */
export function rosterDiff(prev, next) {
  if (!prev) return { same: false, removedStudents: [], removedClasses: [] };
  const keyOf = (r) => JSON.stringify([r.students, r.services, r.names, r.firsts, r.timetable, r.left]);
  const nextStudents = new Set((next.students ?? []).map(studentKey));
  const nextPairs = new Set(pairsOf(next));
  const removedStudents = (prev.students ?? []).filter((s) => !nextStudents.has(studentKey(s))).map((s) => `${s.lastName} ${s.firstName ?? ''} (${s.cls})`.replace(/\s+\(/, ' ('));
  const removedClasses = pairsOf(prev).filter((p) => !nextPairs.has(p)).map((p) => { const [id, cls, subject] = p.split('|'); return `${prev.names?.[id] ?? id} : ${subject} en ${cls}`; });
  const prevStudents = new Set((prev.students ?? []).map(studentKey)); const prevPairs = new Set(pairsOf(prev));
  const addedStudents = (next.students ?? []).filter((s) => !prevStudents.has(studentKey(s))).map((s) => `${s.lastName} ${s.firstName ?? ''} (${s.cls})`.replace(/\s+\(/, ' ('));
  const addedClasses = pairsOf(next).filter((p) => !prevPairs.has(p)).map((p) => { const [id, cls, subject] = p.split('|'); return `${next.names?.[id] ?? id} : ${subject} en ${cls}`; });
  return { same: keyOf(prev) === keyOf(next), removedStudents, removedClasses, addedStudents, addedClasses };
}
