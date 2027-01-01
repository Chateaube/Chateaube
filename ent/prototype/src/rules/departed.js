// Professeur parti en cours d'année (compte désactivé) : ses classes restent dans la liste, marquées « left », pour que
// ses notes et ses appréciations restent sur les bulletins. Son remplaçant a la classe normalement, sans partage.

/** Liste des classes vue pour un trimestre (carnets déjà réduits à ce trimestre) : une classe remplacée suit celui qui a noté. */
export function rosterForTerm(roster, carnets = {}) {
  const left = roster?.left;
  if (!left || !Object.keys(left).length) return roster;
  const holders = {};
  Object.entries(roster.services ?? {}).forEach(([id, l]) => l.forEach((s) => s.classes.forEach((c) => (holders[`${c}|${s.subject}`] ??= []).push(id))));
  const wrote = (id, key) => {
    const c = carnets[id] ?? {};
    return Boolean(c.evaluations?.[key]?.length || Object.entries(c.comments ?? {}).some(([k, v]) => k.startsWith(`${key}:`) && String(v?.text ?? v ?? '').trim()));
  };
  const keeps = (id, key) => {
    const all = holders[key] ?? []; const now = all.filter((x) => !left[x]); const gone = all.filter((x) => left[x]);
    if (!now.length || !gone.length) return true; // pas encore remplacé, ou personne n'est parti
    return left[id] ? wrote(id, key) : wrote(id, key) || !gone.some((x) => wrote(x, key));
  };
  const services = Object.fromEntries(Object.entries(roster.services).map(([id, l]) => [id, l.map((s) => ({ ...s, classes: s.classes.filter((c) => keeps(id, `${c}|${s.subject}`)) })).filter((s) => s.classes.length)]));
  const has = (id, key) => (services[id] ?? []).some((s) => s.classes.some((c) => `${c}|${s.subject}` === key));
  const claims = Object.fromEntries(Object.entries(roster.claims ?? {}).map(([id, v]) => [id, Object.fromEntries(Object.entries(v ?? {}).filter(([k]) => !k.startsWith('app:') || !holders[k.slice(4)] || has(id, k.slice(4))))]));
  const writers = Object.fromEntries(Object.entries(roster.writers ?? {}).filter(([key, id]) => !holders[key] || has(id, key)));
  return { ...roster, services, claims, writers };
}
