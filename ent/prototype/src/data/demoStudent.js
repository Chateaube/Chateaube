// Démonstration (claude.ai, hors ligne) : un élève fictif pour voir le portail des élèves tel qu'il est en ligne.
const ev = (title, date, mark, classAvg, scale = 20, coef = 1) => ({ title, date, mark, scale, coef, classAvg });
const subj = (subject, teacher, avg, classAvg, evals) => ({ subject, teacher, avg, classAvg, evals });

export const DEMO_STUDENT = {
  id: 'demo-eleve', lastName: 'RAKOTOARISOA', firstName: 'Aina', usualName: '', cls: 'Terminale STMG', specialties: [],
  notes: {
    term: '1er trimestre', general: 12.84, classGeneral: 11.9, partial: false, publishedAt: '2026-12-17T08:00:00+03:00',
    subjects: [
      subj('Philosophie', 'Mme Exemple', 12.5, 11.2, [ev('Explication de texte', '2026-10-02', '11', 10.4), ev('Dissertation', '2026-11-13', '14', 12)]),
      subj('Mathématiques', 'M. Exemple', 13.75, 12.1, [ev('DS 1', '2026-09-25', '12', 11.5), ev('Interrogation', '2026-10-16', '8', 6.9, 10), ev('DS 2', '2026-11-20', '14', 12.8, 20, 2)]),
      subj('Anglais', 'Mme Exemple', 15, 13.4, [ev('Oral', '2026-10-09', '15', 13), ev('Compréhension écrite', '2026-11-06', '15', 13.8)]),
      subj('Management', 'M. Exemple', 10.5, 11.6, [ev('Étude de cas', '2026-10-23', '10,5', 11.6)]),
    ],
  },
  bac: {
    acquiredAverage: 12.1, acquiredCoef: 40, total: 100, needed: { 10: 8.6, 12: 11.93, 14: 15.27, 16: 18.6 },
    blancTitle: 'Bac blanc de janvier', blancAverage: 10.8, projectedBlanc: 11.32, classAverage: 12.6, projectedClass: 12.4,
    parts: [
      { label: 'Philosophie', coef: 4, blanc: 9, classe: 12.5 }, { label: 'Management, sciences de gestion et numérique — mercatique', coef: 16, blanc: 11, classe: 10.5 },
      { label: 'Droit et économie', coef: 16, blanc: 10.5, classe: 13 }, { label: 'Grand oral', coef: 12, blanc: 12, classe: null },
      { label: 'Histoire-géographie', coef: 3, blanc: 9.5, classe: 12 }, { label: 'Enseignement moral et civique', coef: 1, blanc: 14, classe: 15 },
      { label: 'Mathématiques', coef: 3, blanc: 8, classe: 13.75 }, { label: 'Langue vivante A (anglais)', coef: 3, blanc: 13, classe: 15 },
      { label: 'Langue vivante B (espagnol)', coef: 3, blanc: 11, classe: 12 }, { label: 'Éducation physique et sportive', coef: 6, blanc: null, classe: 14 },
    ],
  },
  notesLive: {
    term: '2e trimestre', publishedAt: '2026-12-08T10:00:00+03:00',
    bySubject: {
      'Mathématiques|demo': subj('Mathématiques', 'M. Exemple', 14, 11.8, [ev('DS 1', '2026-12-04', '14', 11.8)]),
      'Anglais|demo': subj('Anglais', 'Mme Exemple', 16, 12.5, [ev('Quiz vocabulaire', '2026-12-03', '8', 6.3, 10)]),
    },
  },
};
