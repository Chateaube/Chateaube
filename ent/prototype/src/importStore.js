// Données importées (élèves, enseignements) : gardées UNIQUEMENT dans le navigateur de la personne
// qui les importe (localStorage). Elles ne sont ni publiées ni envoyées : chaque testeur importe
// son propre fichier, et « Effacer » les supprime.
const KEY = 'ent-import-v1';
// Si le navigateur refuse l'enregistrement (aperçu intégré, navigation privée, place insuffisante), les données
// restent en mémoire le temps de la visite : l'essai fonctionne, mais tout disparaît en rechargeant la page.
let memory = null;
export let importStorage = 'LOCAL'; // 'LOCAL' : gardé dans le navigateur ; 'MEMORY' : seulement jusqu'au rechargement

// Lecture gardée en mémoire : l'import (élèves, paiements, emploi du temps…) pèse plusieurs centaines de Ko et
// était relu et décodé à chaque affichage, souvent des dizaines de fois par écran (lenteur en changeant d'écran).
// On ne le décode à nouveau que si le texte enregistré a changé.
let parsed = { raw: null, value: null };
export function loadImport() {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== parsed.raw) parsed = { raw, value: raw === null ? null : JSON.parse(raw) ?? null };
    return parsed.value;
  } catch { return null; }
}
/** Enregistre ; renvoie 'LOCAL' ou 'MEMORY' (jamais d'échec silencieux). */
export function saveImport(data) {
  const value = { ...data, importedAt: data.importedAt ?? new Date().toISOString() }; // l'heure du 1er import fixe l'expiration
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
    if (localStorage.getItem(KEY) === null) throw new Error('stockage refusé');
    memory = null; importStorage = 'LOCAL'; return 'LOCAL';
  } catch { memory = value; importStorage = 'MEMORY'; return 'MEMORY'; }
}
/** Version en ligne (personnel hors Direction) : classes publiées par la Direction, gardées en mémoire seulement. */
export function setRemoteImport(data) { memory = data; importStorage = 'MEMORY'; }
/** Élèves partagés en ligne (Direction, secrétariat, vie scolaire) : l'import complet reçu du serveur passe avant la liste publiée. */
export function preferLocalImport() { try { if (localStorage.getItem(KEY)) { memory = null; importStorage = 'LOCAL'; } } catch { /* rien */ } }
export function clearImport() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* stockage indisponible */ }
}

/** Élèves à jour : les fiches modifiées dans l'ENT (prénom d'usage, sexe, spécialités…) passent avant l'import. */
/** Même identifiant deux fois (élève importé deux fois) : le second reçoit « ~2 », comme dans les fiches (profilesStore). */
export function uniqueIds(list) {
  const seen = new Set();
  return list.map((p, i) => {
    let id = p.id ?? `f${i}`;
    if (seen.has(id)) { let k = 2; while (seen.has(`${id}~${k}`)) k += 1; id = `${id}~${k}`; }
    seen.add(id);
    return id === p.id ? p : { ...p, id };
  });
}

let studentsMemo = { imp: null, value: [] };
export function currentStudents() {
  const imp = loadImport();
  if (!imp?.students?.length) return [];
  if (studentsMemo.imp === imp) return [...studentsMemo.value];
  studentsMemo = { imp, value: computeStudents(imp) };
  return [...studentsMemo.value];
}
function computeStudents(imp) {
  if (!imp.profiles?.length) return imp.students;
  const byId = new Map(uniqueIds(imp.profiles).map((p) => [p.id, p]));
  // élève parti (leftOn) ou fiche en double (duplicateOf) : retirés des classes, des carnets et de l'appel
  const students = uniqueIds(imp.students);
  const imported = new Set(students.map((s) => s.id));
  // élèves inscrits directement dans l'ENT (fiche créée après l'import) : envoyés aussi aux professeurs
  const added = [...byId.values()].filter((p) => !imported.has(p.id));
  return [...students.map((s) => { const p = byId.get(s.id); return p ? { ...s, ...p, cls: p.cls || s.cls } : s; }), ...added]
    .filter((s) => !s.leftOn && !s.duplicateOf && !s.deleted);
}
