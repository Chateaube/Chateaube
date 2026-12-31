import { sameSubject } from './timetableImport.js';
// Rapprochement d'une liste « NOM Prénoms » avec les professeurs de l'emploi du temps (création groupée des comptes).
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** « DUPONT Valentin Tilleul » → { last: 'DUPONT', first: 'Valentin Tilleul' } (nom en majuscules en tête). */
export function splitName(line) {
  const words = String(line).trim().split(/\s+/).filter(Boolean);
  const caps = []; while (words.length > 1 && words[0] === words[0].toUpperCase() && /[A-Z]/.test(words[0])) caps.push(words.shift());
  return caps.length ? { last: caps.join(' '), first: words.join(' ') } : { last: words.pop() ?? '', first: words.join(' ') };
}

/** Rapproche une ligne d'un professeur de l'emploi du temps ; renvoie le prénom d'usage et les services. */
export function matchTeacher(line, list) {
  // « (Mme Lavande) » en fin de ligne : nom de l'emploi du temps donné explicitement
  const hint = /\(([^)]+)\)\s*$/.exec(line)?.[1]?.trim();
  const { last, first } = splitName(String(line).replace(/\([^)]*\)\s*$/, ''));
  if (hint) {
    const n = [...new Set(list.map((a) => a.name))].find((x) => fold(x) === fold(hint) || fold(x.replace(/^(m\.|mme|mlle)\s*/i, '')) === fold(hint.replace(/^(m\.|mme|mlle)\s*/i, '')));
    if (n) {
      const usual = n.replace(/^(m\.|mme|mlle)\s*/i, '');
      const services = list.filter((a) => a.name === n).flatMap((a) => (a.subjects ?? []).map((s) => ({ subject: s, classes: a.classes ?? [], hours: '' })));
      return { teacher: n, civility: /^mme/i.test(n) ? 'Madame' : 'Monsieur', last, first, usual, services };
    }
  }
  const names = [...new Set(list.map((a) => a.name))];
  for (const n of names) {
    const civ = /^mme/i.test(n) ? 'Madame' : 'Monsieur';
    const key = fold(n.replace(/^(m\.|mme|mlle)\s*/i, ''));
    const firstWords = first.split(/\s+/);
    const byFirst = firstWords.find((w) => fold(w) === key) ?? (key.length >= 4 ? firstWords.find((w) => fold(w).startsWith(key)) && key.replace(/^./, (c) => c.toUpperCase()) && n.replace(/^(m\.|mme|mlle)\s*/i, '') : undefined);
    if (byFirst || fold(last) === key) {
      const services = list.filter((a) => a.name === n).flatMap((a) => (a.subjects ?? []).map((s) => ({ subject: s, classes: a.classes ?? [], hours: '' })));
      return { teacher: n, civility: civ, last, first, usual: byFirst ?? firstWords[0], services };
    }
  }
  return { teacher: null, last, first, usual: first.split(/\s+/)[0] ?? '', services: [] };
}


/**
 * Enseignements d'un professeur : l'emploi du temps fait foi (matières et classes réellement enseignées, même si
 * l'onglet 3 en oublie) ; les matières de l'onglet 3 absentes de l'emploi du temps (ex. Mercatique, faite pendant
 * le MSGN) sont gardées avec les classes de leur ligne.
 */
export function refineByTimetable(services, teacher, slots = []) {
  const mine = slots.filter((s) => s.teacherId === teacher && !MODULE.test(s.subject));
  const out = [];
  const add = (subject, classes) => {
    const ex = out.find((o) => sameSubject(o.subject, subject) || sameSubject(subject, o.subject));
    if (ex) ex.classes = [...new Set([...ex.classes, ...classes])]; else out.push({ subject, classes: [...new Set(classes)], hours: '' });
  };
  mine.forEach((s) => add(s.subject, [s.cls]));
  services.forEach((sv) => {
    // enseignement scientifique : ses classes de l'onglet 3 sont gardées (en 1re, la partie physique-chimie n'a pas de créneau fixe)
    if (ES.test(sv.subject) || !mine.some((s) => sameSubject(s.subject, sv.subject) || sameSubject(sv.subject, s.subject))) add(sv.subject, sv.classes ?? []);
  });
  return withScienceShare(out, teacher, slots);
}
const ES = /enseignement scientifique/i;
/**
 * Enseignement scientifique partagé : la partie physique-chimie se fait pendant une heure de physique-chimie, sans
 * créneau propre (1re générale). Le professeur de physique-chimie d'une classe qui a de l'enseignement scientifique à
 * l'emploi du temps (avec un autre professeur) le reçoit donc aussi : notes partagées, une seule ligne au bulletin.
 */
export function withScienceShare(services, teacher, slots = []) {
  const out = services.map((x) => ({ ...x, classes: [...(x.classes ?? [])] }));
  const pcClasses = slots.filter((s) => s.teacherId === teacher && /physique/i.test(s.subject) && !ES.test(s.subject)).map((s) => s.cls);
  [...new Set(pcClasses)].forEach((cls) => {
    const esHere = slots.some((s) => s.cls === cls && ES.test(s.subject));
    if (!esHere) return;
    const es = out.find((x) => ES.test(x.subject));
    if (!es) out.push({ subject: 'Enseignement scientifique', classes: [cls], hours: '' });
    else if (!es.classes.includes(cls)) es.classes.push(cls);
  });
  return out;
}
// modules sans note (faits quand la classe en a besoin) : pas un enseignement à noter
const MODULE = /parcours d.?ouverture|vie de classe/i;
/** Professeurs de l'emploi du temps vus comme des lignes « Nom | Matière | Classes » (s'ajoutent à l'onglet 3). */
export function timetableAssignments(slots = []) {
  const by = {};
  slots.filter((s) => s.teacherId && s.teacherId !== 'À désigner' && !MODULE.test(s.subject)).forEach((s) => { const k = `${s.teacherId}|${s.subject}`; (by[k] ??= { name: s.teacherId, subjects: [s.subject], classes: [] }).classes.push(s.cls); });
  return Object.values(by).map((a) => ({ ...a, classes: [...new Set(a.classes)] }));
}
