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

/** Professeurs de Tana sans compte : liste des classes et fiches réunies, une ligne par personne. */
export function tanaTeachers(roster, fiches) {
  const links = roster?.links ?? {};
  const ids = [...new Set([...Object.keys(roster?.services ?? {}), ...Object.keys(fiches ?? {})])].filter((id) => id.startsWith('tana-') && !links[id]);
  return ids.map((id) => {
    const f = fiches?.[id] ?? {}; const notes = Boolean(roster?.services?.[id]);
    const label = roster?.names?.[id] || '';
    const usual = String(f.usual || label.replace(/^(m\.|mme|mlle|mr)\s*/i, '') || f.first || f.last || id.replace(/^tana-(p-)?/, '').replace(/-/g, ' ')).trim();
    const civ = f.civility === 'Madame' ? 'Mme ' : f.civility === 'Monsieur' ? 'M. ' : '';
    const services = notes ? roster.services[id] : f.services ?? [];
    return { id, name: label || `${civ}${usual}`, usual, first: f.first ?? '', last: f.last ?? '', notes, services, subjects: [...new Set(services.map((s) => s.subject))] };
  }).sort((a, b) => Number(b.notes) - Number(a.notes) || a.usual.localeCompare(b.usual, 'fr'));
}

/** Fiche provisoire → fiche du compte : ce qui est déjà rempli sur la fiche du compte est gardé, jamais vidé. */
export function mergeFiches(fiches, from, to, who = {}) {
  const { [from]: old = {}, ...rest } = fiches ?? {};
  const filled = Object.fromEntries(Object.entries(rest[to] ?? {}).filter(([, v]) => (Array.isArray(v) ? v.length : v !== '' && v != null)));
  return { ...rest, [to]: { ...old, ...who, role: 'PROFESSEUR', title: 'Professeur', site: 'TANA', ...filled } };
}

/** Carnets à lire : l'ancien carnet provisoire d'un professeur relié reste gardé, mais ne compte plus (sinon tout serait en double). */
export const activeCarnets = (rows, links) => (plain(links) ? rows.filter((r) => !links[r.owner]) : rows);
