// Enseignements 2026-2027 à Tamatave (noms INVENTÉS, pour la démonstration) : une ligne par
// professeur et par matière, écrite comme l'école l'écrit ; classes et matières sont lues avec les mêmes
// règles que l'emploi du temps (rules/timetableImport.js). L'enseignement scientifique (1re et Tle générales)
// est partagé : M. Cèdre et Mme Verveine, un seul carnet de notes et une seule moyenne. En Terminale, une heure
// par professeur chaque semaine ; en 1re, la partie physique-chimie se fait pendant une heure de physique-chimie.
// Les vrais professeurs viennent de l'import de l'école (assignments.js), jamais d'ici : le dépôt est public.
import { normalizeClass, normalizeSubject } from '../rules/timetableImport.js';

export const ASSIGNMENT_LINES = [
  ['Mme Camomille', 'Français', '6e - 5e - 4e - 3e'],
  ['Mme Pervenche', 'Français', '2nde - 1e STMG - 1e G'],
  ['M. Chêne', 'Anglais', '6e - 5e - 4e'],
  ['Mme Orchidée', 'Anglais', '3e - 2nde - 1e STMG - Tle STMG - 1e G - Tle G'],
  ['Mme Jacinthe', 'Espagnol', '6e - 5e - 4e - 3e - 2nde - 1e STMG - Tle STMG - 1e G - Tle G'],
  ['M. Olivier', 'Espagnol', '6e - 5e - 4e - 3e - 2nde - 1e STMG - Tle STMG - 1e G - Tle G'],
  ['Mme Pivoine', 'Histoire-Géographie', '4e - 3e - 2nde - 1e STMG - Tle STMG - 1e G - Tle G'],
  ['Mme Bruyère', 'Histoire-Géographie', '6e - 5e'],
  ['Mme Pivoine', 'EMC', '4e - 3e - 2nde - 1e STMG - Tle STMG - 1e G - Tle G'],
  ['Mme Bruyère', 'EMC', '6e - 5e'],
  ['M. Érable', 'Mathématiques', '6e - 5e - 4e - 3e'],
  ['M. Frêne', 'Mathématiques', 'Tle STMG'],
  ['M. Frêne', 'Spé Mathématiques', '1e G - Tle G'],
  ['M. Cèdre', 'Physique-Chimie', '3e - 2nde - 1e G - Tle G'],
  ['M. Cèdre', 'Enseignement Scientifique', '1e G - Tle G'],
  ['Mme Mimosa', 'SVT', '6e - 5e - 4e - 3e - 2nde'],
  ['Mme Verveine', 'Enseignement Scientifique', '1e G - Tle G'],
  ['Mme Verveine', 'Spé SVT', '1e G - Tle G'],
  ['Mme Capucine', 'SES', '2nde'],
  ['Mme Capucine', 'Economie', '1e STMG - Tle STMG'],
  ['Mme Capucine', 'Droit', '1e STMG - Tle STMG'],
  ['Mme Capucine', 'Management', '1e STMG'],
  ['M. Acacia', 'Technologie', '5e - 4e - 3e'],
  ['M. Acacia', 'SNT', '2nde'],
  ['M. Acacia', 'Maths', '2nde - 1e STMG'],
  ['M. Tilleul', 'SGN', '1e STMG'],
  ['M. Tilleul', 'MSGN', 'Tle STMG'],
  ['Mme Églantine', 'EPS', '6e - 5e - 3e - 1e STMG - 1e G'],
  ['Mme Dahlia', 'EPS', '4e - 2nde - Tle G - Tle STMG'],
  ['Mme Lavande', 'Mandarin', '6e - 5e - 4e'],
  ['M. Cyprès', 'Philosophie', 'Tle G - Tle STMG'],
  ['Mme Violette', 'Arts plastiques', '6e - 5e - 4e'],
  ['Mme Marguerite', "Parcours d'ouverture", '3e - 2nde'],
];

/** Une entrée par professeur et par matière : { name, subjects: [matière], classes: [...] }. */
export const ASSIGNMENTS = ASSIGNMENT_LINES.map(([name, subject, classes]) => ({
  name, subjects: [normalizeSubject(subject).subject], classes: classes.split(/\s*-\s*/).map((c) => normalizeClass(c) ?? c),
  ...(/enseignement scientifique/i.test(subject) ? { shared: true } : {}),
}));

/** Professeurs d'une matière dans une classe (deux pour un enseignement partagé, ex. enseignement scientifique). */
export const teachersOf = (subject, cls, list = ASSIGNMENTS) => list.filter((a) => a.subjects.includes(subject) && a.classes.includes(cls)).map((a) => a.name);
/** Toutes les matières et classes d'un professeur (plusieurs lignes possibles). */
export const teacherSummary = (name, list = ASSIGNMENTS) => list.filter((a) => a.name === name).map((a) => `${a.subjects.join(', ')} (${a.classes.join(', ')})`).join(' · ');
