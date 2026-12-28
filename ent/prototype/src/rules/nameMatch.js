// Noms écrits autrement dans un fichier de caisse (« Yanis » / « Yannis ») : élèves les plus ressemblants, à confirmer.
const words = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) { const next = [i]; for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
const like = (a, b) => 1 - distance(a, b) / Math.max(a.length, b.length);
/** Ressemblance de 0 à 1 : chaque mot du fichier avec le mot le plus proche du nom de l'élève. */
export function nameScore(name, student) {
  const a = words(name); const b = words(student);
  if (!a.length || !b.length) return 0;
  return a.reduce((s, w) => s + Math.max(...b.map((x) => like(w, x))), 0) / a.length;
}
/** { best, sorted } : élèves triés par ressemblance ; best seulement si un seul élève ressemble nettement. */
export function closest(name, students) {
  const scored = students.map((s) => [s, nameScore(name, s)]).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'fr'));
  const sure = scored.length && scored[0][1] >= 0.85 && (scored.length === 1 || scored[0][1] - scored[1][1] >= 0.1);
  return { best: sure ? scored[0][0] : '', sorted: scored.map(([s]) => s) };
}
