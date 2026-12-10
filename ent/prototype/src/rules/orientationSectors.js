// Orientation post-bac : secteurs seulement (pas les formations précises ni les villes), pour le livret
// de bord du conseil de classe, lu devant toute l'équipe.
const SECTORS = [
  ['Santé', /m[ée]decin|sant[ée]|infirmi|pharma|dentaire|kin[ée]|sage.?femme|param[ée]dical|pass\b|l\.?as\b/],
  ['Informatique et numérique', /informati|num[ée]rique|d[ée]velopp|r[ée]seau|cyber|data|\bia\b|intelligence artificielle|\bsio\b|\bmiage\b/],
  ['Ingénierie et sciences', /ing[ée]ni|mpsi|pcsi|mp2i|ptsi|bcpst|\btsi\b|math|physique|chimie|biolog|scien(ce|tifique)|\bbut\b.*(gmp|ge2i|mesures)|[ée]lectroni|m[ée]cani|g[ée]nie|polytech|insa/],
  ['Droit et sciences politiques', /droit|juris|avocat|notari|sciences? ?po|politique|\biep\b/],
  ['Commerce, gestion et management', /commerce|commercial|\becg\b|\bect\b|gestion|management|marketing|mercatique|vente|\bnego|business|\bmco\b|\bndrc\b|\bgea\b|\btc\b|ressources humaines|\brh\b|logistique|transport/],
  ['Économie, banque et finance', /[ée]conom|banque|finance|comptab|audit|assurance|\bcg\b|actuari/],
  ['Communication, arts et design', /communication|journalis|m[ée]dia|art|design|graphi|audiovisuel|cin[ée]ma|mode|musique|architect/],
  ['Langues, lettres et sciences humaines', /langue|\blea\b|\bllcer\b|lettre|philo|histoire|g[ée]ograph|psycholog|sociolog|anthropolog/],
  ['Enseignement et social', /enseign|professeur|[ée]ducat|\binspe\b|social|[ée]ducateur/],
  ['Tourisme, hôtellerie et restauration', /touris|h[ôo]tel|restaura|cuisine/],
  ['Sport', /sport|staps/],
  ['Armée et sécurité', /arm[ée]e|militaire|police|gendarm|s[ée]curit[ée]/],
  ['Agriculture et environnement', /agri|agro|environnement|v[ée]t[ée]rinaire|[ée]colog/],
];
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Secteur d'une formation écrite librement par l'élève (« Autre » si rien ne correspond). */
export function sectorOf(name) {
  const f = fold(name);
  if (!f.trim()) return null;
  return SECTORS.find(([, re]) => re.test(f))?.[0] ?? 'Autre';
}

/** Secteurs des vœux (intentions de la fiche de Terminale), sans doublon, dans l'ordre des vœux. */
export function sectorsOf(intentions) {
  if (!intentions) return '';
  if (intentions.gapYear) return 'Année sabbatique';
  const names = (intentions.formations ?? []).map((x) => x?.name).concat(intentions.wishes ?? []);
  return [...new Set(names.map(sectorOf).filter(Boolean))].join(' · ');
}
