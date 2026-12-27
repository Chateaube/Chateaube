// Cahier de textes en ligne (mise à jour 260) : un document par classe, « devoirs:<classe> ».
// Le professeur y écrit ses séances (signées de son compte, « uid ») ; l'élève lit celui de sa classe.
import { fetchDoc, saveDoc, setBase } from './docs.js';

export const homeworkKey = (cls) => `devoirs:${cls}`;

/** Séances de la classe (liste vide si rien n'est encore écrit). */
export async function loadClassHomework(cls) {
  const doc = await fetchDoc(homeworkKey(cls));
  const list = Array.isArray(doc?.value) ? doc.value : [];
  setBase(homeworkKey(cls), list); // à l'envoi : fusion avec ce que les collègues ont écrit entre-temps
  return list;
}

/** Enregistre la liste de la classe (fusionnée avec le serveur à l'envoi). */
export const saveClassHomework = (cls, list) => saveDoc(homeworkKey(cls), 'DEVOIRS', null, list, { delay: 0 });

/** Pour l'élève : travail à faire à partir d'aujourd'hui (par date de remise), puis les dernières séances. */
export function homeworkView(list = [], today) {
  const todo = list.filter((e) => e.todo && e.due && e.due >= today).sort((a, b) => a.due.localeCompare(b.due) || String(a.subject).localeCompare(String(b.subject)));
  const recent = list.filter((e) => e.date && e.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  return { todo, recent };
}
