// Appréciation générale du conseil de classe : le secrétariat ou la CPE peut la taper d'après les notes de la
// Directrice, puis la Direction valide, corrige ou renvoie avec une remarque. Seule une appréciation
// validée par la Direction va sur le bulletin.
export const GA_STATUS = {
  BROUILLON: ['slate', 'brouillon'],
  A_VALIDER: ['amber', 'à valider'],
  A_REVOIR: ['red', 'à revoir'],
  VALIDEE: ['green', 'validée'],
};

/**
 * Modifier le texte. Toute modification d'un texte validé le repasse en brouillon (à revalider) ;
 * la Direction qui corrige un texte « à valider » le laisse à valider jusqu'à son clic sur Valider.
 */
export function saveText(entry, text, role) {
  if (!['DIRECTION', 'BUREAU', 'VIE_SCOLAIRE'].includes(role)) throw new Error('Réservé à la Direction, au secrétariat et à la CPE.');
  const keep = role === 'DIRECTION' && entry?.status === 'A_VALIDER';
  return { ...entry, text, status: keep ? 'A_VALIDER' : 'BROUILLON', note: entry?.note ?? '', by: role };
}
/**
 * Décision du conseil (encouragements, avertissement…) : saisie avec l'appréciation générale, validée avec
 * elle par la Direction.
 */
export function saveDecision(entry, decision, role) {
  if (!['DIRECTION', 'BUREAU'].includes(role)) throw new Error('Réservé à la Direction et au secrétariat.');
  // la Direction qui choisit la mention ne remet pas en cause l'appréciation déjà validée ; venant du secrétariat,
  // elle repasse en brouillon pour être revue par la Direction
  const keep = role === 'DIRECTION' && ['A_VALIDER', 'VALIDEE'].includes(entry?.status);
  return { ...entry, decision, status: keep ? entry.status : 'BROUILLON', note: entry?.note ?? '' };
}
/** Le secrétariat ou la CPE envoie à la Direction. */
export function submit(entry, role) {
  if (!['BUREAU', 'VIE_SCOLAIRE'].includes(role)) throw new Error('Envoi réservé au secrétariat et à la CPE.');
  if (!entry?.text?.trim()) throw new Error('Appréciation vide.');
  return { ...entry, status: 'A_VALIDER' };
}
/** La Direction valide (éventuellement après correction). */
export function validate(entry, role, text = entry?.text) {
  if (role !== 'DIRECTION') throw new Error('Seule la Direction valide.');
  if (!text?.trim()) throw new Error('Appréciation vide.');
  return { ...entry, text, status: 'VALIDEE', note: '' };
}
/** La Direction renvoie au secrétariat avec une remarque. */
export function sendBack(entry, role, note) {
  if (role !== 'DIRECTION') throw new Error('Seule la Direction renvoie.');
  if (!note?.trim()) throw new Error('Remarque obligatoire.');
  return { ...entry, status: 'A_REVOIR', note };
}
export const onBulletin = (entry) => (entry?.status === 'VALIDEE' ? entry.text : '');

/*
 * Correction des appréciations générales par fichier Excel (Direction) : le texte corrigé remplace directement
 * l'appréciation et la valide — pas de version « corrigée » gardée à part comme pour les professeurs.
 * Une cellule vide ou un texte identique ne change rien (jamais d'effacement).
 */
export const GA_HEAD = ['Clé (ne pas modifier)', 'Classe', 'Élève', 'État', 'Appréciation générale (à corriger ici)'];
export function gaSheetRows(students, ga) {
  return [GA_HEAD, ...students.map(({ key, cls, student }) => [key, cls, student, GA_STATUS[ga[key]?.status]?.[1] ?? 'vide', ga[key]?.text ?? ''])];
}
export function gaCorrections(rows, ga) {
  const out = [];
  for (const r of rows) {
    const key = String(r[GA_HEAD[0]] ?? '').trim(); const text = String(r[GA_HEAD[4]] ?? '').replace(/\s+/g, ' ').trim();
    const m = /^conseil:(.+?)\|(.+)$/.exec(key);
    if (!m || m[1] === 'resume' || !text) continue;
    const entry = ga[key] ?? {};
    if (text === (entry.text ?? '').trim() && entry.status === 'VALIDEE') continue;
    out.push({ key, cls: m[1], student: m[2], entry: validate(entry, 'DIRECTION', text) });
  }
  return out;
}
