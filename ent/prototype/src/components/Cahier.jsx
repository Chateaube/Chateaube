import React from 'react';
// Images en relief (mêmes que DÉCLIC, plus la colonne de l'école et le calendrier) et cahiers illustrés.
const FILES = import.meta.glob('../assets/3d/*.webp', { eager: true, import: 'default', query: '?inline' });
const src = (n) => FILES[`../assets/3d/${n}.webp`];
export const Relief = ({ name, className = '' }) => <img src={src(name)} alt="" className={`rel ${className}`} />;
// rubrique du menu : [base, foncé, image]
export const TEINTES = {
  accueil: ['#8FA3E3', '#1B2E9A', 'colonne'], messages: ['#9DB8E0', '#294C86', 'bulles'],
  eleves: ['#84B7BA', '#1F5458', 'cartable'], 'vie-scolaire': ['#D9B48F', '#694321', 'chrono'],
  notes: ['#D8A6B8', '#6F2F49', 'plume'], 'mock-exams': ['#E2C27C', '#6E4E12', 'cible'], professeurs: ['#8FA9D3', '#2C4678', 'livre'],
  communication: ['#92BA9C', '#2C5A40', 'megaphone'], accounting: ['#E3A78F', '#7C3B25', 'pieces'],
  materiel: ['#96AFC9', '#294563', 'equerre'], staff: ['#B3B78A', '#4C5226', 'balance'], reglages: ['#8FBBAE', '#235446', 'boussole'],
  ecole: ['#E3A78F', '#7C3B25', 'trophee'], agenda: ['#E2C27C', '#6E4E12', 'calendrier'], ressources: ['#B3B78A', '#4C5226', 'ampoule'], bibliotheque: ['#96AFC9', '#294563', 'journal'],
};
// écrans seuls (sans onglets) : ils prennent la couverture de leur famille
const FAMILLE = {
  dashboard: 'accueil', bureau: 'accueil', 'cpe-home': 'accueil', journee: 'accueil', teacher: 'accueil', signatures: 'accueil',
  vs: 'vie-scolaire', discipline: 'vie-scolaire', care: 'vie-scolaire', 'cpe-colles': 'vie-scolaire', 'cpe-objets': 'vie-scolaire',
  bulletins: 'notes', council: 'notes', grades: 'notes', 'grade-sheets': 'notes', 'my-grades': 'notes', 'notes-recues': 'notes', 'oversight-grades': 'notes',
  timetable: 'professeurs', 'tt-changes': 'professeurs', hours: 'professeurs', 'class-timetable': 'professeurs', programs: 'professeurs', 'new-programs': 'professeurs', homework: 'professeurs', 'oversight-homework': 'professeurs',
  news: 'communication', 'school-life': 'ecole', agenda: 'agenda', feedback: 'messages', resources: 'ressources', 'teacher-guide': 'reglages',
  books: 'bibliotheque', library: 'bibliotheque', 'books-cpe': 'bibliotheque', manuals: 'bibliotheque', booking: 'agenda', inventory: 'materiel',
  settings: 'reglages', access: 'reglages', import: 'reglages', 'student-file': 'eleves', mandates: 'eleves', followup: 'eleves', 'eleves-portail': 'eleves', faq: 'eleves',
};
export const teinte = (id) => TEINTES[id] ?? TEINTES[FAMILLE[id]] ?? TEINTES.accueil;
export function Cahier({ id, t = teinte(id), nom, note, onClick, i = 0, n = 1 }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="cah" style={{ '--cb': t[0], '--cd': t[1], '--i': i, '--n': n }}>
      <span className="cah-c"><Relief name={t[2]} /><span className="cah-e"><b>{nom}</b>{note && <small>{note}</small>}</span></span>
    </Tag>
  );
}
