// Démonstration (claude.ai, hors ligne) : un élève fictif pour voir le portail des élèves tel qu'il est en ligne.
const ev = (title, date, mark, classAvg, scale = 20, coef = 1) => ({ title, date, mark, scale, coef, classAvg });
const subj = (subject, teacher, avg, classAvg, evals) => ({ subject, teacher, avg, classAvg, evals });

export const DEMO_STUDENT = {
  id: 'demo-eleve', lastName: 'RAKOTOARISOA', firstName: 'Aina', usualName: '', cls: '1re STMG', specialties: [],
  notes: {
    term: '1er trimestre', general: 12.84, classGeneral: 11.9, partial: false, publishedAt: '2026-12-17T08:00:00+03:00',
    subjects: [
      subj('Français', 'Mme Exemple', 12.5, 11.2, [ev('Commentaire', '2026-10-02', '11', 10.4), ev('Dissertation', '2026-11-13', '14', 12)]),
      subj('Mathématiques', 'M. Exemple', 13.75, 12.1, [ev('DS 1', '2026-09-25', '12', 11.5), ev('Interrogation', '2026-10-16', '8', 6.9, 10), ev('DS 2', '2026-11-20', '14', 12.8, 20, 2)]),
      subj('Anglais', 'Mme Exemple', 15, 13.4, [ev('Oral', '2026-10-09', '15', 13), ev('Compréhension écrite', '2026-11-06', '15', 13.8)]),
      subj('Management', 'M. Exemple', 10.5, 11.6, [ev('Étude de cas', '2026-10-23', '10,5', 11.6)]),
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
