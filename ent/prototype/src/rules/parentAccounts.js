// Comptes des parents (mise à jour 270) : un compte par responsable, relié à ses enfants (fiche « parent:<id> »).
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const validEmail = (e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e);

/** Responsables d'un élève (onglet 2 du modèle) : prénom, nom, e-mail ; deux au plus, avec un nom. */
export function guardianPeople(student) {
  return (student?.guardians ?? []).map((g) => {
    let first = String(g.firstName ?? '').trim(); let last = String(g.lastName ?? '').trim();
    if (!first && !last && g.name) { const parts = String(g.name).trim().split(/\s+/); last = parts[0] ?? ''; first = parts.slice(1).join(' '); }
    const email = String(g.email ?? '').trim().toLowerCase();
    return { first, last, email: validEmail(email) ? email : '', relation: g.relation ?? '' };
  }).filter((g) => g.first && g.last).slice(0, 2);
}

/** Compte parent déjà créé pour ce responsable (même e-mail, sinon même nom et prénom) — frères et sœurs. */
export function findParent(parents = [], g) {
  return parents.find((p) => g.email && String(p.email ?? '').toLowerCase() === g.email)
    ?? parents.find((p) => fold(`${p.last_name} ${p.first_name}`) === fold(`${g.last} ${g.first}`)) ?? null;
}

/** Enfants d'un parent après ajout (ou retrait) d'un enfant. */
export function withChild(children = [], childId, on = true) {
  const set = new Set(children); if (on) set.add(childId); else set.delete(childId);
  return [...set];
}
