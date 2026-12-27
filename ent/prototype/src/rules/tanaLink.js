// Tana : un professeur reçoit un compte. Ses notes du 1er trimestre, reprises des fiches, sont rangées sous un
// nom provisoire (« tana-… ») : on les relie à son compte, pour qu'il retrouve ses classes et ses notes.
// Rien n'est effacé : le carnet est copié sur le compte, la liste des classes garde la trace (« links »).

const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);
const renameKey = (o, from, to) => (plain(o) && from in o ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== to).map(([k, v]) => [k === from ? to : k, v])) : o);
const swapValue = (o, from, to) => (plain(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === from ? to : v])) : o);

/** Liste des classes de Tana : le professeur provisoire `from` devient le compte `to`. */
export function relinkRoster(roster, from, to) {
  if (!roster || !from || !to || from === to) return roster;
  const services = { ...(roster.services ?? {}) };
  const merged = [...(services[to] ?? []).map((s) => ({ ...s, classes: [...s.classes] }))];
  (services[from] ?? []).forEach((s) => {
    const cur = merged.find((x) => x.subject === s.subject);
    if (cur) s.classes.forEach((c) => { if (!cur.classes.includes(c)) cur.classes.push(c); });
    else merged.push({ ...s, classes: [...s.classes] });
  });
  delete services[from];
  if (merged.length) services[to] = merged;
  const names = { ...(roster.names ?? {}) };
  if (names[from] && !names[to]) names[to] = names[from];
  delete names[from];
  const links = Object.fromEntries(Object.entries({ ...(roster.links ?? {}), [from]: to }).map(([k, v]) => [k, v === from ? to : v]));
  return { ...roster, services, names, firsts: renameKey(roster.firsts, from, to), reopen: renameKey(roster.reopen, from, to),
    owners: swapValue(roster.owners, from, to), writers: swapValue(roster.writers, from, to), links };
}

/**
 * Carnet du compte = carnet provisoire + ce que le professeur a déjà saisi sur son compte. Champs par matière
 * (evaluations, grades, comments…) : une matière saisie des deux côtés n'est jamais écrasée → null (à voir).
 */
export function mergeCarnets(from = {}, to = {}) {
  const out = structuredClone(to ?? {});
  for (const [field, val] of Object.entries(from ?? {})) {
    if (!plain(val)) { if (out[field] === undefined) out[field] = structuredClone(val); continue; }
    const cur = plain(out[field]) ? out[field] : {};
    for (const [k, v] of Object.entries(val)) {
      if (k in cur && JSON.stringify(cur[k]) !== JSON.stringify(v)) return null;
      cur[k] = structuredClone(v);
    }
    out[field] = cur;
  }
  return out;
}

/** Professeurs provisoires de la liste de Tana (notes reprises des fiches, pas encore reliés à un compte). */
export const unlinkedTeachers = (roster) => Object.keys(roster?.services ?? {}).filter((id) => id.startsWith('tana-'))
  .map((id) => ({ id, name: roster.names?.[id] || id.replace(/^tana-(p-)?/, '').replace(/-/g, ' '), subjects: [...new Set((roster.services[id] ?? []).map((s) => s.subject))],
    classes: [...new Set((roster.services[id] ?? []).flatMap((s) => s.classes))] }));
